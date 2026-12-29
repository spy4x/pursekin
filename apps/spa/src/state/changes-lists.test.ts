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
})
