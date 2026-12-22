/**
 * The Clipper's client of the token API, against a fake `fetch`: what each answer of the probe
 * means, a retried save that repeats its id and key, and a token that travels only in the
 * `Authorization` header.
 */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { isUuid } from "@spy4x/platform/universal/uuid"
import { ApiFailure, type Connection, tokenApi } from "./api.ts"

const CONNECTION: Connection = {
  server: `https://app.example.com`,
  token: `tpl_secret-token-value`,
  groupId: `01a16904-e753-72b4-aff2-62493acda61b`,
}

interface Sent {
  method: string
  url: string
  headers: Record<string, string>
  body: string
  credentials?: RequestCredentials
}

/** A `fetch` that records each request and answers with the next of `answers`. */
function fakeFetch(...answers: (Response | Error)[]) {
  const sent: Sent[] = []
  const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    sent.push({
      method: request.method,
      url: request.url,
      headers: Object.fromEntries(request.headers),
      body: await request.text(),
      credentials: init?.credentials,
    })
    const answer = answers.shift() ?? new Error(`no answer left`)
    if (answer instanceof Error) throw answer
    return answer
  }
  return { fetcher, sent }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": `application/json` },
  })
}

function refusal(status: number, reason: string): Response {
  return json(status, { error: { code: `x`, message: `m`, reason, requestId: `r` } })
}

const ENTRY = {
  accountId: `01a16904-e753-72b4-aff2-62493acda61c`,
  categoryId: `01a16904-e753-72b4-aff2-62493acda61d`,
  kind: 1,
  amount: 1250,
  currency: `USD`,
  date: `2026-12-03`,
  memo: `Bookshop Ltd`,
}

describe(`tokenApi probe`, () => {
  const cases: [string, Response | Error, string][] = [
    [`empty-text`, json(200, { status: `refused`, failure: `empty-text` }), `on`],
    [`AI_OFF`, refusal(403, `AI_OFF`), `off`],
    [`AI_UNAVAILABLE`, refusal(403, `AI_UNAVAILABLE`), `unavailable`],
  ]
  for (const [answer, response, state] of cases) {
    it(`reads ${answer} as AI ${state}, sending blank text`, async () => {
      const { fetcher, sent } = fakeFetch(response)

      expect(await tokenApi(CONNECTION, fetcher).probe()).toBe(state)
      expect(sent[0].method).toBe(`POST`)
      expect(sent[0].url).toBe(
        `https://app.example.com/api/v1/groups/${CONNECTION.groupId}/clips/read`,
      )
      expect(JSON.parse(sent[0].body)).toEqual({ text: `` })
    })
  }

  const refusals: [string, Response | Error, string][] = [
    [`a revoked token`, refusal(401, `TOKEN_INVALID`), `TOKEN_INVALID`],
    [`a read-only token`, refusal(403, `TOKEN_SCOPE`), `TOKEN_SCOPE`],
    [`a viewer`, refusal(403, `ROLE_INSUFFICIENT`), `ROLE_INSUFFICIENT`],
    [`a wrong group`, refusal(404, `GROUP_NOT_FOUND`), `GROUP_NOT_FOUND`],
    [`an answer without a reason`, json(502, {}), `UNREACHABLE`],
    [`no network`, new TypeError(`Failed to fetch`), `UNREACHABLE`],
  ]
  for (const [what, response, reason] of refusals) {
    it(`refuses ${what} as ${reason}, never quoting the token`, async () => {
      const { fetcher } = fakeFetch(response)

      const failure = await tokenApi(CONNECTION, fetcher).probe().catch((error) => error)

      expect(failure).toBeInstanceOf(ApiFailure)
      expect(failure.reason).toBe(reason)
      expect(String(failure.stack)).not.toContain(CONNECTION.token)
    })
  }

  it(`keeps the refusal's answer, field errors included, for the form to show`, async () => {
    const fields = { memo: { code: `too_long`, rule: `max 500` } }
    const body = { error: { code: `invalid`, message: `m`, reason: `INVALID_REQUEST`, fields } }
    const { fetcher } = fakeFetch(json(400, body))

    const failure = await tokenApi(CONNECTION, fetcher).probe().catch((error) => error)

    expect(failure.answer).toEqual({
      message: `m`,
      code: `invalid`,
      status: 400,
      reason: `INVALID_REQUEST`,
      fields,
    })
  })
})

describe(`tokenApi read`, () => {
  it(`answers the draft of a read page`, async () => {
    const draft = { merchant: `Bookshop`, total: 1250, currency: `USD`, date: null }
    const { fetcher, sent } = fakeFetch(json(200, { status: `read`, draft }))

    expect(await tokenApi(CONNECTION, fetcher).read(`Total $12.50`)).toEqual(draft)
    expect(JSON.parse(sent[0].body)).toEqual({ text: `Total $12.50` })
  })

  it(`answers null when the server read no purchase`, async () => {
    const { fetcher } = fakeFetch(json(200, { status: `refused`, failure: `no-purchase` }))

    expect(await tokenApi(CONNECTION, fetcher).read(`Hello`)).toBeNull()
  })
})

describe(`tokenApi lists`, () => {
  it(`maps the accounts and the categories as the editor lists them`, async () => {
    const { fetcher, sent } = fakeFetch(
      json(200, {
        accounts: [
          { id: `a1`, name: `Wallet`, currency: `JPY`, archivedAt: null, kind: 1 },
          { id: `a2`, name: `Old`, currency: `USD`, archivedAt: `2026-01-01T00:00:00Z` },
        ],
      }),
      json(200, {
        categories: [{ id: `c1`, name: `Food`, kind: 1, parentId: null, archivedAt: null }],
      }),
    )
    const api = tokenApi(CONNECTION, fetcher)

    expect(await api.accounts()).toEqual([
      { id: `a1`, name: `Wallet`, currency: `JPY`, archived: false },
      { id: `a2`, name: `Old`, currency: `USD`, archived: true },
    ])
    expect(await api.categories()).toEqual([
      { id: `c1`, name: `Food`, kind: 1, parentId: null, archived: false },
    ])
    expect(sent.map((request) => `${request.method} ${new URL(request.url).pathname}`)).toEqual([
      `GET /api/v1/groups/${CONNECTION.groupId}/accounts`,
      `GET /api/v1/groups/${CONNECTION.groupId}/categories`,
    ])
  })
})

describe(`tokenApi entrySave`, () => {
  it(`sends the same id and Idempotency-Key when a failed save is retried`, async () => {
    const created = json(201, { transaction: { id: `x` } })
    const { fetcher, sent } = fakeFetch(new TypeError(`Failed to fetch`), created)
    const save = tokenApi(CONNECTION, fetcher).entrySave()

    await expect(save(ENTRY)).rejects.toBeInstanceOf(ApiFailure)
    await save(ENTRY)

    const [first, retry] = sent.map((request) => ({
      id: JSON.parse(request.body).id,
      key: request.headers[`idempotency-key`],
    }))
    expect(isUuid(first.id) && isUuid(first.key)).toBe(true)
    expect(first.id).not.toBe(first.key)
    expect(retry).toEqual(first)
    expect(JSON.parse(sent[1].body)).toEqual({ ...ENTRY, id: first.id })
  })

  it(`sends one request for a second press while the first is in flight`, async () => {
    const { fetcher, sent } = fakeFetch(json(201, { transaction: { id: `x` } }))
    const save = tokenApi(CONNECTION, fetcher).entrySave()

    const [first, second] = await Promise.all([save(ENTRY), save(ENTRY)])

    expect(sent.length).toBe(1)
    expect(second).toBe(first)
  })

  it(`gives each draft its own id and key`, async () => {
    const { fetcher, sent } = fakeFetch(json(201, {}), json(201, {}))
    const api = tokenApi(CONNECTION, fetcher)

    await api.entrySave()(ENTRY)
    await api.entrySave()(ENTRY)

    expect(JSON.parse(sent[0].body).id).not.toBe(JSON.parse(sent[1].body).id)
    expect(sent[0].headers[`idempotency-key`]).not.toBe(sent[1].headers[`idempotency-key`])
  })
})

describe(`tokenApi token`, () => {
  it(`sends the token in the Authorization header only and no cookie, on every call`, async () => {
    const { fetcher, sent } = fakeFetch(
      json(200, { status: `refused`, failure: `empty-text` }),
      json(200, { status: `refused`, failure: `no-purchase` }),
      json(200, { accounts: [] }),
      json(200, { categories: [] }),
      json(201, {}),
    )
    const api = tokenApi(CONNECTION, fetcher)

    await api.probe()
    await api.read(`page`)
    await api.accounts()
    await api.categories()
    await api.entrySave()(ENTRY)

    expect(sent.length).toBe(5)
    for (const request of sent) {
      const { authorization, ...others } = request.headers
      expect(authorization).toBe(`Bearer ${CONNECTION.token}`)
      expect(request.credentials).toBe(`omit`)
      expect(request.url).not.toContain(CONNECTION.token)
      expect(request.body).not.toContain(CONNECTION.token)
      expect(JSON.stringify(others)).not.toContain(CONNECTION.token)
    }
  })
})
