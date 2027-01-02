import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { QueryBus } from "@spy4x/platform/cqrs"
import { LLM_PRESETS } from "@spy4x/integrations/llm"
import { drainMicrotasks, FakeClock, FakeSocket } from "@spy4x/realtime/testing"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { ApiTokenError } from "@domain/api-tokens"
import {
  ASK_QUESTION_MAX_LENGTH,
  AskAnswerQuery,
  type AskCategory,
  type AskCounter,
  type AskEntry,
  type AskSearchResult,
  type ResolvedAskPlan,
} from "@domain/ask"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import { UserMFAStatus } from "@domain/identity"
import type { GroupRoleLookup } from "@domain/notes"
import { TransactionKind } from "@domain/transactions"
import { readAiSetup } from "@server/money/ai-setup.ts"
import { createSessionGate } from "../../cqrs/session-gate.ts"
import { buildAuthData } from "../../_testing/fake-auth.ts"
import type { AppAuthState } from "../../services/sign-in.ts"
import {
  API_URL,
  mountRoute,
  sameOriginHeaders,
  WEB_APP_URL,
} from "../../_testing/mutation-requests.ts"
import { checkedError } from "../../_testing/api-error.ts"
import { createCallRoute } from "../../routes/call.ts"
import { Realtime, toRequestError } from "../../services/realtime.ts"
import { ASK_ANSWER_MAX_TOKENS, ASK_PLAN_MAX_TOKENS, createAskAnswerHandler } from "./handlers.ts"
import { createAskOperations } from "./operations.ts"

const groupId = `7b6d8d6c-1af5-4f04-8ae4-b1ee5d111002`
const CAR_ID = `7b6d8d6c-1af5-4f04-8ae4-b1ee5d111003`
const TX_ID = `7b6d8d6c-1af5-4f04-8ae4-b1ee5d111004`
const OWNER = 1
const ADMIN = 2
const EDITOR = 3
const VIEWER = 4
const STRANGER = 9
const SECRET = `test-test-test`

const CATEGORIES: AskCategory[] = [
  { id: CAR_ID, name: `Car`, parentId: null, kind: CategoryKind.EXPENSE },
]

const SAMPLE_ENTRY: AskEntry = {
  id: TX_ID,
  date: `2026-04-12`,
  kind: TransactionKind.EXPENSE,
  amount: -45_000,
  currency: `EUR`,
  categoryName: `Car`,
  accountName: `Checking`,
  memo: `Car insurance annual renewal`,
  parts: [],
  tags: [`insurance`],
}

const GOOD_PLAN = {
  terms: [`insurance`],
  categories: [`Car`],
  kind: `expense`,
  from: `2026-01-01`,
  to: `2026-12-31`,
}

const GOOD_ANSWER = {
  found: true,
  answer: `You paid 450.00 EUR for car insurance on 2026-04-12.`,
  sources: [`r1`],
}

function completion(content: string): Response {
  return Response.json({
    choices: [{ index: 0, message: { role: `assistant`, content }, finish_reason: `stop` }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  })
}

class MemoryAskCounter implements AskCounter {
  household = 0
  server = 0
  calls: { month: string; day: string }[] = []

  reserve(
    _groupId: string,
    month: string,
    day: string,
    caps: { perHousehold: number; server: number },
  ) {
    this.calls.push({ month, day })
    if (this.household >= caps.perHousehold) return Promise.resolve(`household` as const)
    if (this.server >= caps.server) return Promise.resolve(`server` as const)
    this.household++
    this.server++
    return Promise.resolve(`ok` as const)
  }
}

interface StackOptions {
  provider?: `openai` | `deepseek` | `gemini` | null
  aiAsk?: boolean
  caps?: { perHousehold?: string; server?: string }
  replies?: Array<() => Response | Promise<Response>>
  search?: (plan: ResolvedAskPlan, limit: number) => AskSearchResult
}

function stack(options: StackOptions = {}) {
  const members = new Map<string, GroupRole>([
    [`${groupId}:${OWNER}`, GroupRole.OWNER],
    [`${groupId}:${ADMIN}`, GroupRole.ADMIN],
    [`${groupId}:${EDITOR}`, GroupRole.EDITOR],
    [`${groupId}:${VIEWER}`, GroupRole.VIEWER],
  ])
  const groups: GroupRoleLookup = {
    roleOf: (group, user) => Promise.resolve(members.get(`${group}:${user}`) ?? null),
  }
  const sent: { url: string; body: Record<string, unknown> }[] = []
  const replies = options.replies ?? [
    () => completion(JSON.stringify(GOOD_PLAN)),
    () => completion(JSON.stringify(GOOD_ANSWER)),
  ]
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    sent.push({ url: request.url, body: await request.clone().json() })
    const next = replies[(sent.length - 1) % replies.length]
    return await next()
  }
  const provider = options.provider === undefined ? `deepseek` : options.provider
  const ai = provider === null ? null : readAiSetup(
    {
      get: (name) =>
        ({
          AI_PROVIDER: provider,
          AI_API_KEY: SECRET,
          AI_MODEL: `test-model`,
          AI_ASK_PER_HOUSEHOLD_MONTH: options.caps?.perHousehold ?? ``,
          AI_ASK_SERVER_MONTH: options.caps?.server ?? ``,
        })[name],
    },
    fetch,
  )
  const counter = new MemoryAskCounter()
  const logs: string[] = []
  const plans: ResolvedAskPlan[] = []
  let categoryReads = 0
  const search = options.search ?? (() => ({
    entries: [SAMPLE_ENTRY],
    matchedCount: 1,
    totals: [{ currency: `EUR`, count: 1, income: 0, expense: 45_000, net: -45_000 }],
  }))
  const handler = createAskAnswerHandler({
    groups,
    settings: { get: () => Promise.resolve({ aiAsk: options.aiAsk ?? true }) },
    ai,
    counter,
    source: {
      categories: () => {
        categoryReads++
        return Promise.resolve(CATEGORIES)
      },
      search: (_groupId, plan, limit) => {
        plans.push(plan)
        return Promise.resolve(search(plan, limit))
      },
    },
    timeZoneOf: () => Promise.resolve(`UTC`),
    language: () => Promise.resolve(null),
    log: (message) => logs.push(message),
    now: () => new Date(`2026-11-15T10:00:00.000Z`),
  })
  const queries = new QueryBus()
  queries.use(createSessionGate([]))
  queries.register(AskAnswerQuery, handler)
  const operations = createAskOperations({ answer: (query) => queries.execute(query) })
  return {
    operations,
    queries,
    members,
    sent,
    counter,
    logs,
    plans,
    categoryReads: () => categoryReads,
  }
}

type Stack = ReturnType<typeof stack>
type Answer =
  | { kind: `server.result`; payload: unknown }
  | { kind: `server.error`; code: string; message: string; details?: unknown }
  | undefined

interface Transport {
  ask(payload?: unknown): Promise<Answer>
  shutdown(): void
}

const authOf = (userId: number, operatorId?: number): AppAuthState => ({
  ...buildAuthData({ user: { id: userId }, session: { id: userId * 10, userId } }),
  ...(operatorId === undefined ? {} : { viewAs: { operatorId } }),
})

function socket(s: Stack, userId: number, operatorId?: number): Transport {
  const auth = authOf(userId, operatorId)
  const realtime = new Realtime({
    clock: new FakeClock(),
    entitledSession: () => Promise.resolve(auth),
    memberUserIds: () => Promise.resolve([]),
    operations: s.operations,
    log: () => {},
  })
  const ws = new FakeSocket(`wss://app.example.com/api/ws`)
  ws.openFromPeer()
  realtime.attach(ws, auth)
  let seq = 0
  return {
    ask: async (payload = { groupId, question: `What did we pay for car insurance?` }) => {
      const id = `request-${++seq}`
      ws.receive(JSON.stringify({ kind: `client.query`, name: `ask.answer`, payload, id }))
      let answer: Record<string, unknown> | undefined
      for (let drains = 0; !answer && drains < 20; drains++) {
        await drainMicrotasks()
        answer = ws.frames().find((candidate) =>
          (candidate as { requestId?: string }).requestId === id
        ) as Record<string, unknown> | undefined
      }
      if (!answer) return undefined
      const { requestId: _requestId, ...rest } = answer
      return rest as Answer
    },
    shutdown: () => realtime.shutdown(),
  }
}

function callRoute(s: Stack, userId: number, operatorId?: number): Transport {
  const app = mountRoute(
    `/call`,
    createCallRoute({
      operations: s.operations,
      mapError: toRequestError,
      log: () => {},
      expectedOrigin: WEB_APP_URL,
    }),
    authOf(userId, operatorId),
  )
  return {
    ask: async (payload = { groupId, question: `What did we pay for car insurance?` }) => {
      const response = await app.request(`${API_URL}/call/ask.answer`, {
        method: `POST`,
        headers: { ...sameOriginHeaders, "x-realtime-user": String(userId) },
        body: JSON.stringify(payload),
      })
      const body = await response.json()
      if (response.ok) return { kind: `server.result`, payload: body.result } as Answer
      return { kind: `server.error`, ...checkedError(body) } as Answer
    },
    shutdown: () => {},
  }
}

const TRANSPORTS = [[`the socket`, socket], [`the call route`, callRoute]] as const

for (const [via, open] of TRANSPORTS) {
  describe(`Ask Pursekin over ${via}`, () => {
    it(`answers from matching entries with source ids, totals and counts`, async () => {
      const s = stack()
      const as = open(s, VIEWER)
      const answer = await as.ask()
      expect(answer).toEqual({
        kind: `server.result`,
        payload: {
          status: `answered`,
          answer: GOOD_ANSWER.answer,
          sourceIds: [TX_ID],
          matchedCount: 1,
          sentCount: 1,
          totals: [{ currency: `EUR`, count: 1, income: 0, expense: 45_000, net: -45_000 }],
        },
      })
      expect(s.sent.length).toBe(2)
      expect(JSON.stringify(s.sent[1].body)).not.toContain(TX_ID)
      expect(s.counter.calls).toEqual([{ month: `2026-11-01`, day: `2026-11-15` }])
      as.shutdown()
    })

    it(`retries SQL once without words when category or period is present, and answers from those entries`, async () => {
      const s = stack({
        search: (plan) =>
          plan.terms.length > 0 ? { entries: [], matchedCount: 0, totals: [] } : {
            entries: [SAMPLE_ENTRY],
            matchedCount: 1,
            totals: [{ currency: `EUR`, count: 1, income: 0, expense: 45_000, net: -45_000 }],
          },
      })
      const as = open(s, OWNER)
      expect(await as.ask()).toMatchObject({
        kind: `server.result`,
        payload: { status: `answered`, sourceIds: [TX_ID] },
      })
      expect(s.plans.length).toBe(2)
      expect(s.plans[0].terms).toEqual([`insurance`])
      expect(s.plans[1].terms).toEqual([])
      expect(s.plans[1].categoryIds).toEqual([CAR_ID])
      expect(s.sent.length).toBe(2)
      as.shutdown()
    })

    it(`returns not-found without a second model call when retry or direct search finds nothing`, async () => {
      const withRetry = stack({
        search: () => ({ entries: [], matchedCount: 0, totals: [] }),
      })
      const asRetry = open(withRetry, OWNER)
      expect(await asRetry.ask()).toEqual({
        kind: `server.result`,
        payload: { status: `not-found`, matchedCount: 0, sentCount: 0, totals: [] },
      })
      expect(withRetry.plans.length).toBe(2)
      expect(withRetry.sent.length).toBe(1)
      asRetry.shutdown()

      const withoutRetry = stack({
        replies: [
          () =>
            completion(JSON.stringify({
              terms: [`yacht`],
              categories: [],
              kind: null,
              from: null,
              to: null,
            })),
        ],
        search: () => ({ entries: [], matchedCount: 0, totals: [] }),
      })
      const asNoRetry = open(withoutRetry, OWNER)
      expect(await asNoRetry.ask()).toEqual({
        kind: `server.result`,
        payload: { status: `not-found`, matchedCount: 0, sentCount: 0, totals: [] },
      })
      expect(withoutRetry.plans.length).toBe(1)
      expect(withoutRetry.sent.length).toBe(1)
      asNoRetry.shutdown()
    })

    it(`returns not-found when the model says found:false or cites only invented aliases`, async () => {
      for (
        const reply of [
          { found: false, answer: `Not in the records.`, sources: [] },
          { found: true, answer: `Invented.`, sources: [`r99`] },
        ]
      ) {
        const s = stack({
          replies: [
            () => completion(JSON.stringify(GOOD_PLAN)),
            () => completion(JSON.stringify(reply)),
          ],
        })
        const as = open(s, OWNER)
        expect(await as.ask()).toEqual({
          kind: `server.result`,
          payload: {
            status: `not-found`,
            matchedCount: 1,
            sentCount: 1,
            totals: [{ currency: `EUR`, count: 1, income: 0, expense: 45_000, net: -45_000 }],
          },
        })
        as.shutdown()
      }
    })

    it(`refuses strangers, removed members, view-as operators, missing provider and aiAsk off without reading, counting or sending`, async () => {
      const removed = stack()
      removed.members.delete(`${groupId}:${ADMIN}`)
      for (const user of [STRANGER, ADMIN]) {
        const as = open(removed, user)
        expect(await as.ask()).toMatchObject({ kind: `server.error`, code: `not_found` })
        as.shutdown()
      }
      expect([
        removed.categoryReads(),
        removed.plans.length,
        removed.counter.calls.length,
        removed.sent.length,
      ])
        .toEqual([0, 0, 0, 0])

      const viewAs = stack()
      const op = open(viewAs, OWNER, STRANGER)
      expect(await op.ask()).toMatchObject({
        kind: `server.error`,
        code: `forbidden`,
        details: { code: `VIEW_ONLY` },
      })
      op.shutdown()
      expect([
        viewAs.categoryReads(),
        viewAs.plans.length,
        viewAs.counter.calls.length,
        viewAs.sent.length,
      ])
        .toEqual([0, 0, 0, 0])

      const noAi = stack({ provider: null })
      const asNoAi = open(noAi, OWNER)
      expect(await asNoAi.ask()).toMatchObject({
        kind: `server.error`,
        code: `forbidden`,
        details: { code: `AI_UNAVAILABLE` },
      })
      asNoAi.shutdown()
      expect([noAi.categoryReads(), noAi.plans.length, noAi.counter.calls.length, noAi.sent.length])
        .toEqual([0, 0, 0, 0])

      const off = stack({ aiAsk: false })
      const asOff = open(off, OWNER)
      expect(await asOff.ask()).toMatchObject({
        kind: `server.error`,
        code: `forbidden`,
        details: { code: `AI_OFF` },
      })
      asOff.shutdown()
      expect([off.categoryReads(), off.plans.length, off.counter.calls.length, off.sent.length])
        .toEqual([0, 0, 0, 0])
    })

    it(`allows viewer, editor, admin and owner`, async () => {
      const s = stack()
      for (const user of [VIEWER, EDITOR, ADMIN, OWNER]) {
        const as = open(s, user)
        expect(await as.ask()).toMatchObject({
          kind: `server.result`,
          payload: { status: `answered` },
        })
        as.shutdown()
      }
      expect(s.counter.household).toBe(4)
    })

    it(`refuses invalid payloads before reading, counting or sending`, async () => {
      const s = stack()
      const as = open(s, OWNER)
      for (
        const payload of [
          { groupId, question: `   ` },
          { groupId, question: `q`.repeat(ASK_QUESTION_MAX_LENGTH + 1) },
          { groupId, question: `ok?`, extra: true },
          { groupId: `bad`, question: `ok?` },
        ]
      ) {
        expect(await as.ask(payload)).toMatchObject({ kind: `server.error`, code: `bad_request` })
      }
      as.shutdown()
      expect([s.categoryReads(), s.plans.length, s.counter.calls.length, s.sent.length])
        .toEqual([0, 0, 0, 0])
    })

    it(`enforces household and server caps before the first model call`, async () => {
      const hh = stack({ caps: { perHousehold: `1` } })
      const owner = open(hh, OWNER)
      const admin = open(hh, ADMIN)
      const race = await Promise.all([owner.ask(), admin.ask()])
      expect(race.map((item) => item?.kind).sort()).toEqual([`server.error`, `server.result`])
      expect(race.find((item) => item?.kind === `server.error`)).toMatchObject({
        code: `forbidden`,
        details: { code: `HOUSEHOLD_LIMIT` },
      })
      expect(hh.sent.length).toBe(2)
      owner.shutdown()
      admin.shutdown()

      const srv = stack({ caps: { server: `0` } })
      const asSrv = open(srv, OWNER)
      expect(await asSrv.ask()).toMatchObject({
        kind: `server.error`,
        code: `forbidden`,
        details: { code: `SERVER_LIMIT` },
      })
      expect(srv.sent.length).toBe(0)
      asSrv.shutdown()
    })

    it(`answers PROVIDER_FAILED on call 1 or call 2 failures, keeps the count, never retries and leaks no reply or secret`, async () => {
      const cases: [string, Array<() => Response>, number, string][] = [
        [
          `call 1 HTTP 500`,
          [() => new Response(`upstream ${SECRET}`, { status: 500 })],
          1,
          `unavailable`,
        ],
        [
          `call 1 invalid JSON`,
          [() => completion(`not json ${SECRET}`)],
          1,
          `invalid-reply`,
        ],
        [
          `call 2 HTTP 500`,
          [
            () => completion(JSON.stringify(GOOD_PLAN)),
            () => new Response(`upstream ${SECRET}`, { status: 500 }),
          ],
          2,
          `unavailable`,
        ],
        [
          `call 2 invalid JSON`,
          [
            () => completion(JSON.stringify(GOOD_PLAN)),
            () => completion(`not json ${SECRET}`),
          ],
          2,
          `invalid-reply`,
        ],
      ]
      for (const [label, replies, expectedSent, code] of cases) {
        const s = stack({ replies })
        const as = open(s, OWNER)
        const answer = await as.ask()
        expect(answer, label).toMatchObject({
          kind: `server.error`,
          code: `conflict`,
          details: { code: `PROVIDER_FAILED` },
        })
        expect(JSON.stringify(answer), label).not.toContain(SECRET)
        expect(s.sent.length, label).toBe(expectedSent)
        expect(s.counter.household, label).toBe(1)
        expect(s.logs, label).toContain(`ask.answer: the AI provider call failed (${code})`)
        expect(s.logs.join(` `), label).not.toContain(SECRET)
        as.shutdown()
      }
    })

    it(`caps sentCount below matchedCount when 200 long entries exceed the cited-answer byte budget`, async () => {
      const entries: AskEntry[] = Array.from({ length: 200 }, (_, index) => ({
        ...SAMPLE_ENTRY,
        id: `0190f3a0-0000-7000-8000-${String(index + 1).padStart(12, `0`)}`,
        memo: `m`.repeat(500),
      }))
      const s = stack({
        search: () => ({
          entries,
          matchedCount: 205,
          totals: [{
            currency: `EUR`,
            count: 205,
            income: 0,
            expense: 205 * 45_000,
            net: -205 * 45_000,
          }],
        }),
      })
      const as = open(s, OWNER)
      const answer = await as.ask({ groupId, question: `q`.repeat(ASK_QUESTION_MAX_LENGTH) })
      expect(answer).toMatchObject({ kind: `server.result`, payload: { status: `answered` } })
      const payload =
        (answer as { payload: { matchedCount: number; sentCount: number; totals: unknown } })
          .payload
      expect(payload.matchedCount).toBe(205)
      expect(payload.sentCount).toBeGreaterThan(0)
      expect(payload.sentCount).toBeLessThan(200)
      expect(payload.totals).toEqual([
        { currency: `EUR`, count: 205, income: 0, expense: 205 * 45_000, net: -205 * 45_000 },
      ])
      as.shutdown()
    })
  })
}

describe(`Ask Pursekin provider presets and API token refusal`, () => {
  for (
    const [provider, field] of [
      [`openai`, `max_completion_tokens`],
      [`deepseek`, `max_tokens`],
    ] as const
  ) {
    it(`sends ${provider} the configured plan and answer token caps`, async () => {
      const s = stack({ provider })
      const as = socket(s, OWNER)
      expect(await as.ask()).toMatchObject({ kind: `server.result` })
      expect(s.sent.map((call) => call.url)).toEqual([
        `${LLM_PRESETS[provider].baseUrl}/chat/completions`,
        `${LLM_PRESETS[provider].baseUrl}/chat/completions`,
      ])
      expect(s.sent[0].body[field]).toBe(ASK_PLAN_MAX_TOKENS)
      expect(s.sent[1].body[field]).toBe(ASK_ANSWER_MAX_TOKENS)
      as.shutdown()
    })
  }

  it(`refuses an API token with TOKEN_SCOPE and sends nothing`, async () => {
    const s = stack()
    const token = {
      userId: OWNER,
      userMfa: UserMFAStatus.NOT_CONFIGURED,
      sessionSecondFactor: SecondFactorStatus.Completed,
      token: { tokenId: `token-1`, groupId, canWrite: true },
    }
    let caught: unknown = null
    try {
      await s.queries.execute(
        new AskAnswerQuery({ actor: token, groupId, question: `What did we pay?` }),
      )
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ApiTokenError)
    expect((caught as ApiTokenError).code).toBe(`TOKEN_SCOPE`)
    expect([s.categoryReads(), s.plans.length, s.counter.calls.length, s.sent.length])
      .toEqual([0, 0, 0, 0])
  })
})
