import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import { GroupRole } from "@domain/groups"
import type { Ledger } from "@domain/transactions"
import type { ExchangeRate } from "@spy4x/platform/universal/money"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { MemoryBudgetRepository } from "../../_testing/memory-budgets.ts"
import { budgetDependenciesFor } from "./dependencies.ts"

/**
 * What the api and the worker run the budget handlers on: each repository read gets the arguments
 * in order, and only the database that was passed in is read.
 */

const groupId = uuidV7()
const MEMBER = 2
const STRANGER = 9
const eurUsd: ExchangeRate = {
  base: "EUR",
  quote: "USD",
  rate: "1.1",
  date: "2026-11-16",
  source: "test",
}
const ledger: Ledger = {
  currency: "USD",
  from: "2026-11-01",
  to: "2026-11-30",
  income: 0,
  spending: 0,
  net: 0,
  categories: [],
  incomeCategories: [],
  leftOut: [],
  incomeLeftOut: [],
  spendingLeftOut: [],
  rateDate: null,
  incomeRateDate: null,
  spendingRateDate: null,
  tooLarge: false,
}

function fakeDb() {
  const calls: unknown[][] = []
  const record = <T>(result: T, ...call: unknown[]): Promise<T> => {
    calls.push(call)
    return Promise.resolve(result)
  }
  const run = () => Promise.resolve(eurUsd)
  const db = {
    budget: new MemoryBudgetRepository(new Map(), new Map()),
    group: {
      getForMember: (group: string, userId: number) =>
        record(
          group === groupId && userId === MEMBER ? { role: GroupRole.VIEWER } : null,
          "getForMember",
          group,
          userId,
        ),
    },
    householdSettings: { get: () => Promise.resolve({ baseCurrency: "USD" }) },
    transaction: {
      ledger: (group: string, currency: string, from: string, to: string) =>
        record(ledger, "ledger", group, currency, from, to),
      ledgerMonths: (group: string, currency: string, from: string, to: string) =>
        record([ledger], "ledgerMonths", group, currency, from, to),
    },
    rates: {
      lookup: (base: string, quote: string, date: string) =>
        record(
          base === eurUsd.base
            ? { found: true as const, rate: eurUsd }
            : { found: false as const, reason: "no-rate" as const },
          "lookup",
          base,
          quote,
          date,
        ),
      lookupRun: (codes: readonly string[], quote: string, from: string, to: string) =>
        record(run, "lookupRun", codes, quote, from, to),
    },
  }
  return { db, calls, run }
}

describe("budgetDependenciesFor", () => {
  it("answers a member's role and null for a stranger", async () => {
    const { groups } = budgetDependenciesFor(fakeDb().db)

    expect(await groups.roleOf(groupId, MEMBER)).toBe(GroupRole.VIEWER)
    expect(await groups.roleOf(groupId, STRANGER)).toBeNull()
  })

  it("answers the stored rate, and null when there is none", async () => {
    const { rate } = budgetDependenciesFor(fakeDb().db)

    expect(await rate("EUR", "USD", "2026-11-16")).toEqual(eurUsd)
    expect(await rate("GBP", "USD", "2026-11-16")).toBeNull()
  })

  it("passes every argument of the ledger reads and the rate run in order", async () => {
    const { db, calls, run } = fakeDb()
    const dependencies = budgetDependenciesFor(db)

    expect(await dependencies.ledger(groupId, "USD", "2026-11-01", "2026-11-30")).toBe(ledger)
    expect(await dependencies.ledgerMonths(groupId, "EUR", "2026-09-01", "2026-11-30"))
      .toEqual([ledger])
    expect(await dependencies.rateRun(["EUR"], "USD", "2026-10-01", "2026-10-31")).toBe(run)
    expect(calls).toEqual([
      ["ledger", groupId, "USD", "2026-11-01", "2026-11-30"],
      ["ledgerMonths", groupId, "EUR", "2026-09-01", "2026-11-30"],
      ["lookupRun", ["EUR"], "USD", "2026-10-01", "2026-10-31"],
    ])
  })

  it("reads the database passed in, and the role again at each call", async () => {
    const { db, calls } = fakeDb()
    const dependencies = budgetDependenciesFor(db)

    await dependencies.groups.roleOf(groupId, MEMBER)
    await dependencies.groups.roleOf(groupId, MEMBER)
    await dependencies.rate("EUR", "USD", "2026-11-16")

    expect(dependencies.budgets).toBe(db.budget)
    expect(dependencies.settings).toBe(db.householdSettings)
    expect(calls.map(([name]) => name)).toEqual(["getForMember", "getForMember", "lookup"])
  })

  it("reads the clock at each call", () => {
    const time = new FakeTime("2026-11-30T23:59:59.000Z")
    try {
      const { now } = budgetDependenciesFor(fakeDb().db)
      time.tick(1000)

      expect(now().toISOString()).toBe("2026-12-01T00:00:00.000Z")
    } finally {
      time.restore()
    }
  })
})
