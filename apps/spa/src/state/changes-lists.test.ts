/** The transactions and transfers read from the changes pull, on a page that keeps no device copy. */
import { expect } from "@std/expect"
import { afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import { configureModules, startModules, stopChanges } from "../modules.ts"
import { globals, visiblePage } from "../modules-fakes.ts"
import { onlineTransactions } from "./transactions.ts"
import { onlineTransfers } from "./transfers.ts"

const groupId = `7b6d8d6c-1af5-4f04-8ae4-b1ee5d111002`
const LISTS = [
  { kind: `transactions`, fetchList: onlineTransactions.fetchList },
  { kind: `transfers`, fetchList: onlineTransfers.fetchList },
]

const refusal = (code: string, status: number) =>
  Response.json({ error: { code, message: `Refused` } }, { status })
const page = (kind: string, id: string, date: string, through: number, more: boolean) =>
  Response.json({
    result: {
      status: `changes`,
      through,
      more,
      upserts: { [kind]: [{ id, date, createdAt: date }] },
    },
  })

/** The server answering `group.changes` with `answers` in turn, and the `after` of each request. */
function serve(answers: Response[]): number[] {
  const asked: number[] = []
  globalThis.fetch = ((_url: string, init: RequestInit) => {
    asked.push(JSON.parse(String(init.body)).after)
    return Promise.resolve(answers.shift()!)
  }) as typeof fetch
  return asked
}

const rawPage = (result: Record<string, unknown>) => Response.json({ result })

describe(`a list read from the changes pull`, () => {
  const realFetch = globalThis.fetch
  let time: FakeTime

  beforeEach(() => {
    time = new FakeTime()
    visiblePage()
    configureModules({ realtime: false, offline: false })
    startModules(7, { pull: () => {}, check: () => Promise.resolve() })
  })
  afterEach(() => {
    stopChanges()
    configureModules({})
    globalThis.fetch = realFetch
    delete globals.document
    time.restore()
  })

  for (const { kind, fetchList } of LISTS) {
    it(`reads a page of ${kind} again when the server was busy, and keeps the earlier page`, async () => {
      const asked = serve([
        page(kind, `new`, `2026-12-02`, 5, true),
        refusal(`rate_limited`, 429),
        page(kind, `old`, `2026-12-01`, 9, false),
      ])

      const list = fetchList(groupId)
      await time.tickAsync(1_500)

      expect((await list).map((row) => row.id)).toEqual([`new`, `old`])
      expect(asked).toEqual([0, 5, 5])
    })

    it(`throws any other refusal of ${kind} at once`, async () => {
      const asked = serve([refusal(`forbidden`, 403)])

      await expect(fetchList(groupId)).rejects.toMatchObject({ code: `forbidden` })
      expect(asked).toEqual([0])
    })
  }

  it(`replaces an earlier transaction edited between pages without duplicating it`, async () => {
    const asked = serve([
      rawPage({
        status: `changes`,
        through: 5,
        more: true,
        upserts: {
          transactions: [{ id: `tx-1`, date: `2026-12-01`, createdAt: `2026-12-01`, memo: `Old` }],
        },
      }),
      rawPage({
        status: `changes`,
        through: 9,
        more: false,
        upserts: {
          transactions: [
            { id: `tx-1`, date: `2026-12-03`, createdAt: `2026-12-01`, memo: `New` },
            { id: `tx-2`, date: `2026-12-02`, createdAt: `2026-12-02`, memo: `Other` },
          ],
        },
      }),
    ])

    const list = await onlineTransactions.fetchList(groupId)

    expect(asked).toEqual([0, 5])
    expect(list.map((row) => [row.id, row.memo])).toEqual([[`tx-1`, `New`], [`tx-2`, `Other`]])
  })

  it(`removes an earlier transaction deleted via a transactions tombstone on a later page`, async () => {
    serve([
      rawPage({
        status: `changes`,
        through: 5,
        more: true,
        upserts: {
          transactions: [
            { id: `tx-1`, date: `2026-12-02`, createdAt: `2026-12-02` },
            { id: `tx-2`, date: `2026-12-01`, createdAt: `2026-12-01` },
          ],
        },
      }),
      rawPage({
        status: `changes`,
        through: 9,
        more: false,
        tombstones: [{ kind: `transactions`, id: `tx-1` }],
        upserts: { transactions: [] },
      }),
    ])

    const list = await onlineTransactions.fetchList(groupId)

    expect(list.map((row) => row.id)).toEqual([`tx-2`])
  })

  it(`keeps a transaction when a later page has a tombstone for another kind with the same id`, async () => {
    serve([
      rawPage({
        status: `changes`,
        through: 5,
        more: true,
        upserts: {
          transactions: [{ id: `tx-1`, date: `2026-12-02`, createdAt: `2026-12-02` }],
        },
      }),
      rawPage({
        status: `changes`,
        through: 9,
        more: false,
        tombstones: [{ kind: `transfers`, id: `tx-1` }],
        upserts: { transactions: [] },
      }),
    ])

    const list = await onlineTransactions.fetchList(groupId)

    expect(list.map((row) => row.id)).toEqual([`tx-1`])
  })

  it(`keeps a transaction when the same page has both its tombstone and its upsert`, async () => {
    serve([
      rawPage({
        status: `changes`,
        through: 5,
        more: false,
        tombstones: [{ kind: `transactions`, id: `tx-1` }],
        upserts: {
          transactions: [{ id: `tx-1`, date: `2026-12-02`, createdAt: `2026-12-01`, memo: `Kept` }],
        },
      }),
    ])

    const list = await onlineTransactions.fetchList(groupId)

    expect(list.map((row) => [row.id, row.memo])).toEqual([[`tx-1`, `Kept`]])
  })

  it(`restarts from cursor 0 when a later page reports too-old and drops stale rows`, async () => {
    const asked = serve([
      rawPage({
        status: `changes`,
        through: 5,
        more: true,
        upserts: {
          transactions: [{ id: `stale`, date: `2026-12-02`, createdAt: `2026-12-02` }],
        },
      }),
      rawPage({ status: `too-old`, current: 12 }),
      rawPage({
        status: `changes`,
        through: 12,
        more: false,
        upserts: {
          transactions: [{ id: `fresh`, date: `2026-12-01`, createdAt: `2026-12-01` }],
        },
      }),
    ])

    const list = await onlineTransactions.fetchList(groupId)

    expect(asked).toEqual([0, 5, 0])
    expect(list.map((row) => row.id)).toEqual([`fresh`])
  })

  it(`rejects when an expired cursor stays too-old on retry or happens on page 1`, async () => {
    const askedRetry = serve([
      rawPage({
        status: `changes`,
        through: 5,
        more: true,
        upserts: {
          transactions: [{ id: `partial`, date: `2026-12-02`, createdAt: `2026-12-02` }],
        },
      }),
      rawPage({ status: `too-old`, current: 12 }),
      rawPage({ status: `too-old`, current: 15 }),
    ])
    await expect(onlineTransactions.fetchList(groupId)).rejects.toThrow()
    expect(askedRetry).toEqual([0, 5, 0])

    const askedFirst = serve([rawPage({ status: `too-old`, current: 10 })])
    await expect(onlineTransactions.fetchList(groupId)).rejects.toThrow()
    expect(askedFirst).toEqual([0])
  })

  it(`rejects on a non-changes status or a non-advancing cursor`, async () => {
    serve([rawPage({ status: `unexpected` })])
    await expect(onlineTransactions.fetchList(groupId)).rejects.toThrow()

    serve([
      rawPage({
        status: `changes`,
        through: 5,
        more: true,
        upserts: { transactions: [{ id: `a`, date: `2026-12-02`, createdAt: `2026-12-02` }] },
      }),
      rawPage({ status: `changes`, through: 5, more: true, upserts: { transactions: [] } }),
    ])
    await expect(onlineTransactions.fetchList(groupId)).rejects.toThrow()

    serve([
      rawPage({
        status: `changes`,
        more: true,
        upserts: { transactions: [{ id: `a`, date: `2026-12-02`, createdAt: `2026-12-02` }] },
      }),
    ])
    await expect(onlineTransactions.fetchList(groupId)).rejects.toThrow()
  })
})
