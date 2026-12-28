/**
 * The Clipper's queue of saved drafts over a fake server and a memory store: what stays on the
 * device, what is sent once, and what is refused. The real IndexedDB is proven in a browser.
 */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import {
  createMemoryOutboxStore,
  createPromiseLock,
  type OutboxStore,
} from "@spy4x/realtime/outbox"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { TransactionKind } from "@domain/transactions"
import { type Connection, type EntryFields, tokenApi } from "./api.ts"
import {
  createEntryQueue,
  type DraftPayload,
  isRepeatingDraft,
  type QueuePorts,
  refusalOf,
} from "./entry-queue.ts"

const CONNECTION: Connection = {
  server: `https://app.example.com`,
  token: `tpl_secret-token-value`,
  groupId: `01a16904-e753-72b4-aff2-62493acda61b`,
}

/** How the fake server takes the next save: `ok` is the default. */
type Answer = `ok` | `down` | `lost` | `portal` | [status: number, reason: string]

/** A server that keeps one row per id, and the store, lock and network of one device. */
function device(...answers: Answer[]) {
  const rows = new Map<string, unknown>()
  const sent: { id: string; key: string; group: string; path: string }[] = []
  const network = { online: true }
  const fetcher = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    sent.push({
      id: body.id,
      key: (init.headers as Record<string, string>)[`idempotency-key`],
      group: url.split(`/`)[6],
      path: url.split(`/`)[7],
    })
    const answer = answers.shift() ?? `ok`
    if (answer === `down`) throw new TypeError(`Failed to fetch`)
    if (answer === `portal`) return new Response(`<html>Sign in</html>`)
    if (Array.isArray(answer)) {
      const [status, reason] = answer
      return Response.json({ error: { code: `x`, message: `m`, reason } }, { status })
    }
    rows.set(body.id, body)
    if (answer === `lost`) throw new TypeError(`Failed to fetch`)
    const kind = url.endsWith(`/recurring-rules`) ? `rule` : `transaction`
    return await Promise.resolve(Response.json({ [kind]: { id: body.id } }, { status: 201 }))
  }) as typeof fetch
  const store = createMemoryOutboxStore<DraftPayload, { version: number }>()
  const ports: QueuePorts = {
    store,
    lock: createPromiseLock(),
    canSend: () => network.online,
    fetcher,
    deleteStore: () => Promise.resolve(),
  }
  return { rows, sent, network, store, ports, open: () => createEntryQueue(CONNECTION, ports) }
}

function draft(memo = `Bookshop`): DraftPayload & { fields: EntryFields } {
  const fields = {
    accountId: `a`,
    categoryId: `c`,
    kind: TransactionKind.EXPENSE,
    amount: 1250,
    currency: `USD`,
    date: `2026-12-20`,
    memo,
  }
  return {
    fields,
    value: { ...fields, accountAmount: null, tagIds: [], parts: [] },
  }
}

/** The draft with its monthly repeat on, which sends a rule instead of an entry. */
function repeating(): DraftPayload {
  const { fields: _fields, value } = draft()
  const { date, accountAmount: _none, tagIds: _tags, parts: _parts, ...shared } = value
  return {
    fields: {
      ...shared,
      amount: 1250,
      currency: `USD`,
      accountId: `a`,
      categoryId: `c`,
      rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=20`,
      startDate: date,
    },
    value,
    repeat: { every: `month`, on: true },
  }
}

describe(`entry queue of repeating entries`, () => {
  it(`resends a rule whose answer was lost under the same id and key, and adds one`, async () => {
    const { rows, sent, open } = device(`lost`)
    const id = uuidV7()
    expect(await open().save(id, repeating())).toEqual({ kind: `kept`, reason: `offline` })

    await open().flush()

    expect(sent.map((call) => call.path)).toEqual([`recurring-rules`, `recurring-rules`])
    expect(sent[1]).toEqual(sent[0])
    expect([...rows.keys()]).toEqual([id])
  })

  it(`counts a rule the household already has as sent`, async () => {
    const { open, store } = device([409, `ID_ALREADY_EXISTS`])

    expect(await open().save(uuidV7(), repeating())).toEqual({ kind: `sent` })
    expect(await store.readOutbox()).toEqual([])
  })

  it(`sends a rule kept offline as a rule, with its switch still in the draft`, async () => {
    const { sent, network, store, open } = device()
    network.online = false
    expect(await open().save(uuidV7(), repeating())).toEqual({ kind: `kept`, reason: `offline` })
    expect((await store.readOutbox())[0].payload.repeat).toEqual({ every: `month`, on: true })

    network.online = true
    await open().flush()

    expect(sent.map((call) => call.path)).toEqual([`recurring-rules`])
  })

  it(`sends a refused rule saved again as an entry under a fresh key, and the reverse`, async () => {
    for (const [first, second] of [[repeating(), draft()], [draft(), repeating()]]) {
      const { rows, sent, open } = device([402, `PLAN_LIMIT_REACHED`])
      const queue = open()
      const id = uuidV7()
      expect((await queue.save(id, first)).kind).toBe(`refused`)

      expect(await queue.save(id, second)).toEqual({ kind: `sent` })

      expect(sent.map((call) => call.path)).toEqual(
        first.repeat ? [`recurring-rules`, `entries`] : [`entries`, `recurring-rules`],
      )
      expect(sent[1].key).not.toBe(sent[0].key)
      expect(rows.size).toBe(1)
    }
  })

  it(`identifies repeating drafts by rrule`, async () => {
    const { network, open, store } = device()
    network.online = false
    const queue = open()
    await queue.save(uuidV7(), repeating())
    await queue.save(uuidV7(), draft())
    const [repeatDraft, singleDraft] = await store.readOutbox()
    expect(isRepeatingDraft(repeatDraft)).toBe(true)
    expect(isRepeatingDraft(singleDraft)).toBe(false)
  })

  it(`uses Clipper.repeatPlanLimit when a repeating save hits the plan limit, online or offline`, async () => {
    const online = device([402, `PLAN_LIMIT_REACHED`])
    expect(await online.open().save(uuidV7(), repeating())).toEqual({
      kind: `refused`,
      message: `Clipper.repeatPlanLimit`,
    })

    const offline = device([402, `PLAN_LIMIT_REACHED`])
    offline.network.online = false
    const queue = offline.open()
    expect(await queue.save(uuidV7(), repeating())).toEqual({ kind: `kept`, reason: `offline` })
    offline.network.online = true
    await queue.flush()
    const [refused] = await offline.store.readOutbox()
    expect(refused.status).toBe(`conflict`)
    expect(refusalOf(refused)).toBe(`Clipper.repeatPlanLimit`)
  })

  it(`uses Clipper.planLimit for a single plan limit and keeps the original reason for a repeating non-plan refusal`, async () => {
    const single = device([402, `PLAN_LIMIT_REACHED`])
    expect(await single.open().save(uuidV7(), draft())).toEqual({
      kind: `refused`,
      message: `Clipper.planLimit`,
    })

    const other = device([404, `ACCOUNT_NOT_FOUND`])
    expect(await other.open().save(uuidV7(), repeating())).toMatchObject({
      kind: `refused`,
      message: { error: { reason: `ACCOUNT_NOT_FOUND` } },
    })
  })
})

describe(`entry queue`, () => {
  it(`sends an online draft at once and keeps nothing`, async () => {
    const { rows, open, store } = device()
    const id = uuidV7()

    expect(await open().save(id, draft())).toEqual({ kind: `sent` })

    expect([...rows.keys()]).toEqual([id])
    expect(await store.readOutbox()).toEqual([])
  })

  it(`adds a draft saved offline once when the connection returns`, async () => {
    const { rows, sent, network, open, store } = device()
    const queue = open()
    network.online = false

    expect(await queue.save(uuidV7(), draft())).toEqual({ kind: `kept`, reason: `offline` })
    expect(sent).toEqual([])
    network.online = true
    await queue.flush()
    await queue.flush()

    expect(rows.size).toBe(1)
    expect(sent.length).toBe(1)
    expect(await store.readOutbox()).toEqual([])
  })

  it(`resends a lost answer under the same id and key after the popup is reopened`, async () => {
    const { rows, sent, open } = device(`lost`)
    expect(await open().save(uuidV7(), draft())).toEqual({ kind: `kept`, reason: `offline` })

    await open().flush()

    expect(sent.length).toBe(2)
    expect(sent[1]).toEqual(sent[0])
    expect(rows.size).toBe(1)
  })

  it(`sends one entry for a double press, and two drafts in order`, async () => {
    const { sent, network, open } = device()
    const queue = open()
    const [first, second] = [uuidV7(), uuidV7()]

    await Promise.all([queue.save(first, draft()), queue.save(first, draft())])
    expect(sent.map((call) => call.id)).toEqual([first])

    network.online = false
    await queue.save(second, draft())
    await queue.save(first, draft())
    network.online = true
    await Promise.all([queue.flush(), queue.flush()])

    expect(sent.map((call) => call.id)).toEqual([first, second, first])
    expect(sent[1].key).not.toBe(sent[2].key)
  })

  const kept: [string, Answer, `offline` | `server`][] = [
    [`no answer`, `down`, `offline`],
    [`a page that is not the API's`, `portal`, `offline`],
    [`a send still in progress`, [409, `IDEMPOTENCY_IN_PROGRESS`], `server`],
    [`a rate limit`, [429, `RATE_LIMITED`], `server`],
    [`a server error`, [500, `INTERNAL_ERROR`], `server`],
  ]
  for (const [what, answer, reason] of kept) {
    it(`keeps a draft after ${what} and sends it later`, async () => {
      const { rows, open, store } = device(answer)
      const queue = open()

      expect(await queue.save(uuidV7(), draft())).toEqual({ kind: `kept`, reason })
      expect((await store.readOutbox()).map((entry) => entry.status)).toEqual([`pending`])
      await queue.flush()

      expect(rows.size).toBe(1)
    })
  }

  const connection: [number, string][] = [
    [401, `TOKEN_INVALID`],
    [403, `TOKEN_SCOPE`],
    [404, `GROUP_NOT_FOUND`],
    [403, `ROLE_INSUFFICIENT`],
  ]
  for (const [status, reason] of connection) {
    it(`keeps a draft refused with ${reason} and says why`, async () => {
      const { open, store } = device([status, reason])

      const outcome = await open().save(uuidV7(), draft())

      expect(outcome).toMatchObject({
        kind: `blocked`,
        message: reason === `GROUP_NOT_FOUND` ? `Clipper.groupNotFound` : { error: { reason } },
      })
      expect((await store.readOutbox()).map((entry) => entry.status)).toEqual([`pending`])
    })
  }

  it(`counts an id that is taken as sent`, async () => {
    const { open, store } = device([409, `ID_ALREADY_EXISTS`])

    expect(await open().save(uuidV7(), draft())).toEqual({ kind: `sent` })
    expect(await store.readOutbox()).toEqual([])
  })

  it(`queues nothing for a draft refused while the person looks at it`, async () => {
    const { open, store } = device([402, `PLAN_LIMIT_REACHED`])

    const outcome = await open().save(uuidV7(), draft())

    expect(outcome).toMatchObject({
      kind: `refused`,
      message: `Clipper.planLimit`,
    })
    expect(await store.readOutbox()).toEqual([])
  })

  it(`keeps a draft refused later with its reason, and sends the one after it`, async () => {
    const { rows, network, open, store } = device([404, `ACCOUNT_NOT_FOUND`])
    const queue = open()
    const [first, second] = [uuidV7(), uuidV7()]
    network.online = false
    await queue.save(first, draft())
    await queue.save(second, draft())
    network.online = true

    await queue.flush()

    expect([...rows.keys()]).toEqual([second])
    const [refused] = await store.readOutbox()
    expect(refused.status).toBe(`conflict`)
    expect(refusalOf(refused)).toMatchObject({ error: { reason: `ACCOUNT_NOT_FOUND` } })
  })

  it(`sends a corrected refused draft under the same id, or refuses it again`, async () => {
    const { rows, sent, network, open, store } = device(
      [404, `ACCOUNT_NOT_FOUND`],
      [404, `CATEGORY_NOT_FOUND`],
    )
    const queue = open()
    const id = uuidV7()
    network.online = false
    await queue.save(id, draft())
    network.online = true
    await queue.flush()

    expect(await queue.save(id, draft(`Again`))).toMatchObject({
      kind: `refused`,
      message: { error: { reason: `CATEGORY_NOT_FOUND` } },
    })
    expect(await queue.save(id, draft(`Right`))).toEqual({ kind: `sent` })

    expect([...rows.keys()]).toEqual([id])
    expect(new Set(sent.map((call) => call.key)).size).toBe(3)
    expect(await store.readOutbox()).toEqual([])
  })

  it(`drops a refused draft on Delete`, async () => {
    const { network, open, store } = device([404, `ACCOUNT_NOT_FOUND`])
    const queue = open()
    network.online = false
    await queue.save(uuidV7(), draft())
    network.online = true
    await queue.flush()

    await queue.remove((await store.readOutbox())[0])

    expect(await store.readOutbox()).toEqual([])
  })

  it(`refuses a draft the server answers with an error three times, not forever`, async () => {
    const error: Answer = [500, `INTERNAL_ERROR`]
    const { open, store } = device(error, error, error)
    const queue = open()

    await queue.save(uuidV7(), draft())
    await queue.flush()
    await queue.flush()

    const [refused] = await store.readOutbox()
    expect(refused.status).toBe(`conflict`)
    expect(refusalOf(refused)).toBe(`Code.internal`)
  })

  it(`fails a save when the device's storage fails, rather than calling it kept`, async () => {
    const { ports, sent } = device()
    const broken: OutboxStore<DraftPayload, { version: number }> = {
      readOutbox: () => Promise.reject(new Error(`cannot open`)),
      putEntry: () => Promise.reject(new Error(`cannot open`)),
      removeEntry: () => Promise.reject(new Error(`cannot open`)),
    }
    const queue = createEntryQueue(CONNECTION, { ...ports, store: broken })

    await expect(queue.save(uuidV7(), draft())).rejects.toThrow(`cannot open`)
    expect(sent).toEqual([])
  })

  it(`never writes the token to the queue`, async () => {
    const { network, open, store } = device([404, `ACCOUNT_NOT_FOUND`])
    const queue = open()
    network.online = false
    await queue.save(uuidV7(), draft())
    network.online = true
    await queue.flush()

    expect(JSON.stringify(await store.readOutbox())).not.toContain(CONNECTION.token)
  })

  it(`names its storage for the server and the household`, () => {
    const names: string[] = []
    const locks = {
      request: <T>(name: string, work: () => Promise<T>) => (names.push(name), work()),
    }
    const { ports } = device()

    void createEntryQueue(CONNECTION, { ...ports, lock: undefined, locks }).flush()

    expect(names).toEqual([`clipper:${CONNECTION.server}:${CONNECTION.groupId}`])
  })

  it(`deletes the storage once a send in flight has settled, and writes nothing after`, async () => {
    const { ports, network } = device()
    const order: string[] = []
    const answer = Promise.withResolvers<Response>()
    const queue = createEntryQueue(CONNECTION, {
      ...ports,
      fetcher: (() => answer.promise) as typeof fetch,
      deleteStore: () => Promise.resolve(void order.push(`deleted`)),
    })
    network.online = false
    await queue.save(uuidV7(), draft())
    network.online = true
    const sending = queue.flush().then(() => order.push(`sent`))
    await new Promise((resolve) => setTimeout(resolve, 0))

    const destroyed = queue.destroy()
    expect(order).toEqual([])
    const [{ entityId: id }] = await ports.store!.readOutbox()
    answer.resolve(Response.json({ transaction: { id } }))
    await Promise.all([sending, destroyed])

    expect(order[0]).toBe(`deleted`)
    expect(await queue.reload()).toEqual([])
  })

  it(`deletes empty storage only, checking under the same lock as the deletion`, async () => {
    const { ports, store } = device()
    let deleted = 0
    const queue = createEntryQueue(CONNECTION, {
      ...ports,
      deleteStore: () => Promise.resolve(void deleted++),
    })
    // Another Clipper holds the lock and is still writing its draft.
    const writing = ports.lock!(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
      await store.putEntry({ entityId: uuidV7(), status: `pending` } as never)
    })

    expect(await queue.destroyIfEmpty()).toBe(`waiting`)
    await writing

    expect(deleted).toBe(0)
  })

  it(`says it cannot read the storage, and deletes nothing`, async () => {
    const { ports, store } = device()
    let deleted = 0
    store.readOutbox = () => Promise.reject(new Error(`cannot open`))
    const queue = createEntryQueue(CONNECTION, {
      ...ports,
      deleteStore: () => Promise.resolve(void deleted++),
    })

    expect(await queue.destroyIfEmpty()).toBe(`unreadable`)
    expect(deleted).toBe(0)
  })

  for (const state of [`empty`, `waiting`, `unreadable`] as const) {
    it(`finds its storage ${state} on a check, and deletes nothing`, async () => {
      const { ports, store, network, open } = device()
      let deleted = 0
      ports.deleteStore = () => Promise.resolve(void deleted++)
      network.online = false
      if (state === `waiting`) await open().save(uuidV7(), draft())
      if (state === `unreadable`) store.readOutbox = () => Promise.reject(new Error(`cannot open`))

      expect(await open().inspect()).toBe(state)
      expect(deleted).toBe(0)
    })
  }

  it(`refuses a save after the storage was deleted, writing nothing`, async () => {
    const { open, store, sent } = device()
    const queue = open()

    expect(await queue.destroyIfEmpty()).toBe(`deleted`)

    await expect(queue.save(uuidV7(), draft())).rejects.toThrow(`deleted`)
    expect(await store.readOutbox()).toEqual([])
    expect(sent).toEqual([])
  })

  it(`stays usable when the storage cannot be deleted`, async () => {
    const { ports } = device()
    const queue = createEntryQueue(CONNECTION, {
      ...ports,
      deleteStore: () => Promise.reject(new Error(`blocked`)),
    })

    await expect(queue.destroyIfEmpty()).rejects.toThrow(`blocked`)

    expect(await queue.save(uuidV7(), draft())).toEqual({ kind: `sent` })
  })

  it(`sends nothing for a reopened draft that another Clipper already corrected`, async () => {
    const { rows, sent, network, open } = device([404, `ACCOUNT_NOT_FOUND`])
    const [first, second] = [open(), open()]
    const id = uuidV7()
    network.online = false
    await first.save(id, draft())
    network.online = true
    await first.flush()

    expect(await first.save(id, draft(`Right`), true)).toEqual({ kind: `sent` })
    expect(await second.save(id, draft(`Stale`), true)).toEqual({
      kind: `refused`,
      message: `Reason.ID_ALREADY_EXISTS`,
    })

    expect(sent.length).toBe(2)
    expect(rows.get(id)).toMatchObject({ memo: `Right` })
  })

  it(`keeps a later refusal's known reason or field rule, never the server's text`, async () => {
    const secret = `server free text`
    const { ports, network, store } = device()
    const refuse = (reason: string, fields?: unknown) =>
      createEntryQueue(CONNECTION, {
        ...ports,
        fetcher: (() =>
          Promise.resolve(
            Response.json({ error: { code: `x`, message: secret, reason, fields } }, {
              status: 402,
            }),
          )) as typeof fetch,
      })
    const later = async (queue: ReturnType<typeof refuse>) => {
      network.online = false
      await queue.save(uuidV7(), draft())
      network.online = true
      await queue.flush()
      return (await store.readOutbox()).at(-1)!
    }

    const named = await later(refuse(`PLAN_LIMIT_REACHED`))
    const field = await later(
      refuse(secret, { memo: { code: `maxLength`, message: secret, values: { rule: 500 } } }),
    )
    const hostile = await later(
      refuse(secret, { [secret]: { code: `maxLength`, values: { rule: secret } } }),
    )
    const padded = { rule: 0, exclusive: true, [secret]: 1 }
    const extra = await later(refuse(secret, { amount: { code: `min`, values: padded } }))
    const malformed = await later(refuse(secret, { memo: { code: secret, values: null } }))
    const unknown = await later(refuse(secret))

    expect(refusalOf(named)).toBe(`Clipper.planLimit`)
    expect(refusalOf(field)).toEqual({ key: `Field.maxLength`, values: { rule: 500, count: 500 } })
    expect(refusalOf(hostile)).toEqual({ key: `Field.invalid` })
    expect(refusalOf(extra)).toEqual({ key: `Field.minExclusive`, values: { rule: 0, count: 0 } })
    expect(refusalOf(malformed)).toEqual({ key: `Field.invalid` })
    expect(refusalOf(unknown)).toBe(`Code.bad_request`)
    expect(JSON.stringify(await store.readOutbox())).not.toContain(secret)
  })

  it(`reports a connection refusal on an earlier queued draft when saving a new one`, async () => {
    const { network, open } = device([401, `TOKEN_INVALID`])
    const queue = open()
    network.online = false
    await queue.save(uuidV7(), draft(`First`))
    network.online = true

    const outcome = await queue.save(uuidV7(), draft(`Second`))

    expect(outcome).toMatchObject({
      kind: `blocked`,
      message: { error: { reason: `TOKEN_INVALID` } },
    })
  })

  it(`reports a server error on an earlier queued draft when saving a new one`, async () => {
    const { network, open } = device([500, `INTERNAL_ERROR`])
    const queue = open()
    network.online = false
    await queue.save(uuidV7(), draft(`First`))
    network.online = true

    const outcome = await queue.save(uuidV7(), draft(`Second`))

    expect(outcome).toEqual({ kind: `kept`, reason: `server` })
  })
})

describe(`tokenApi timeout`, () => {
  it(`puts a deadline on every call but the page read`, async () => {
    const signals: (AbortSignal | null | undefined)[] = []
    const fetcher = ((_url: string, init: RequestInit) => {
      signals.push(init.signal)
      return Promise.resolve(
        Response.json({ accounts: [], categories: [], status: `read`, transaction: { id: `e1` } }),
      )
    }) as typeof fetch
    const api = tokenApi(CONNECTION, fetcher)

    await api.probe()
    await api.accounts()
    await api.categories()
    await api.addEntry(`e1`, draft().fields, uuidV7())
    await api.read(`page`)

    expect(signals.map(Boolean)).toEqual([true, true, true, true, false])
  })
})
