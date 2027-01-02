import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { browser, changes, groupId, stamps } from "./device-copies-fixture.ts"

describe("repeating rule progress kept in IndexedDB", () => {
  it("keeps a repeating rule's progress, and refuses progress it cannot read", async () => {
    const { copyOf } = browser()
    const progress = { through: "2026-12-01", used: 6 }
    const row = {
      id: "r-1",
      groupId,
      accountId: "a-1",
      categoryId: "c-1",
      kind: 2,
      amount: 500,
      currency: "EUR",
      accountAmount: null,
      memo: "",
      rrule: "FREQ=WEEKLY;INTERVAL=1",
      startDate: "2026-12-01",
      endDate: null,
      count: 12,
      skippedDates: [],
      madeThrough: "2026-12-01",
      pausedReason: null,
      progress,
      ...stamps,
      deletedAt: null,
    }
    const page = (after: number, through: number, rows: unknown[]) => ({
      ...(changes(after, through) as object),
      upserts: { recurring_rules: rows },
    })
    const copy = copyOf(7, [
      page(0, 1, [row, { ...row, id: "r-2", progress: null }]),
      page(1, 2, [{ ...row, id: "r-3", progress: { through: "2026-12-01", used: "6" } }]),
    ])
    await copy.pull(groupId)

    await expect(copy.pull(groupId)).rejects.toThrow("progress")

    const held = await copy.recurringRules.readRules(groupId)
    expect(held.map((rule) => [rule.id, rule.progress]).sort()).toEqual([
      ["r-1", progress],
      ["r-2", null],
    ])
  })
})
