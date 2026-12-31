import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import type { Ledger } from "@domain/transactions"
import { createCategoryMonthStore, type Month } from "./category-month.ts"
import { memoryReads } from "./memory-reads.ts"

const HOME = "019a5b0e-1af5-7f04-8ae4-b1ee5d111001"
const WORK = "019a5b0e-1af5-7f04-8ae4-b1ee5d111002"
const NOVEMBER = { from: "2026-11-01", to: "2026-11-30" }
const DECEMBER = { from: "2026-12-01", to: "2026-12-31" }

const ledgerOf = (spending: number, month: Month = DECEMBER): Ledger => ({
  currency: "EUR",
  ...month,
  income: 0,
  spending,
  net: -spending,
  categories: [],
  incomeCategories: [],
  leftOut: [],
  incomeLeftOut: [],
  spendingLeftOut: [],
  rateDate: null,
  incomeRateDate: null,
  spendingRateDate: null,
  tooLarge: false,
})

const unreachable = () => Promise.reject(new TypeError("Failed to fetch"))

/** A fetch whose answers the test releases one by one, in any order. */
function deferredFetch() {
  const pending: { resolve(ledger: Ledger): void; reject(): void }[] = []
  return {
    pending,
    read: () =>
      new Promise<Ledger>((resolve, reject) =>
        pending.push({ resolve, reject: () => reject(new Error("offline")) })
      ),
  }
}

describe("the category month store", () => {
  it("asks for the household's month and reads it again on refresh", async () => {
    let spending = 100
    const asked: unknown[] = []
    const store = createCategoryMonthStore({
      read: (groupId, month) => {
        asked.push([groupId, month])
        return Promise.resolve(ledgerOf(spending))
      },
    })

    await store.open(HOME, DECEMBER)
    spending = 250
    await store.refresh()

    expect(asked).toEqual([[HOME, DECEMBER], [HOME, DECEMBER]])
    expect(store.ledger.value?.spending).toBe(250)
  })

  it("drops a late answer for the household or month that was open before", async () => {
    const server = deferredFetch()
    const store = createCategoryMonthStore(server)

    const opened = [
      store.open(HOME, DECEMBER),
      store.open(WORK, NOVEMBER),
      store.open(WORK, DECEMBER),
    ]
    server.pending[2].resolve(ledgerOf(3))
    server.pending[0].resolve(ledgerOf(1))
    server.pending[1].resolve(ledgerOf(2, NOVEMBER))
    await Promise.all(opened)

    expect(store.ledger.value?.spending).toBe(3)
  })

  it("forgets one month's total as soon as another month opens", async () => {
    const server = deferredFetch()
    const store = createCategoryMonthStore(server)
    const opened = store.open(HOME, NOVEMBER)
    server.pending[0].resolve(ledgerOf(1, NOVEMBER))
    await opened

    void store.open(HOME, DECEMBER)

    expect(store.ledger.value).toBeNull()
  })

  it("keeps the last total when a read fails", async () => {
    const server = deferredFetch()
    const store = createCategoryMonthStore(server)
    const opened = store.open(HOME, DECEMBER)
    server.pending[0].resolve(ledgerOf(100))
    await opened

    const again = store.refresh()
    server.pending[1].reject()
    await again

    expect(store.ledger.value?.spending).toBe(100)
  })

  it("shows the device's copy of this month with no network", async () => {
    const device = memoryReads()
    await createCategoryMonthStore({ read: () => Promise.resolve(ledgerOf(100)) }, device)
      .open(HOME, DECEMBER)

    const store = createCategoryMonthStore({ read: unreachable }, device)
    await store.open(HOME, DECEMBER)

    expect(store.ledger.value?.spending).toBe(100)
  })

  it("shows the device's copy while the server has not answered", async () => {
    const device = memoryReads()
    await createCategoryMonthStore({ read: () => Promise.resolve(ledgerOf(100)) }, device)
      .open(HOME, DECEMBER)
    const server = deferredFetch()
    const store = createCategoryMonthStore(server, device)

    const opened = store.open(HOME, DECEMBER)
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(store.ledger.value?.spending).toBe(100)
    server.pending[0].resolve(ledgerOf(250))
    await opened
  })

  it("never shows a device copy of another month", async () => {
    const device = memoryReads()
    await createCategoryMonthStore({ read: () => Promise.resolve(ledgerOf(1, NOVEMBER)) }, device)
      .open(HOME, NOVEMBER)
    const shown: unknown[] = []

    const store = createCategoryMonthStore({ read: unreachable }, device)
    const stop = store.ledger.subscribe((value) => shown.push(value))
    await store.open(HOME, DECEMBER)
    stop()

    expect(shown.filter((value) => value !== null)).toEqual([])
  })

  it("drops a copy that arrives after a reset", async () => {
    const device = memoryReads()
    await createCategoryMonthStore({ read: () => Promise.resolve(ledgerOf(100)) }, device)
      .open(HOME, DECEMBER)
    const store = createCategoryMonthStore({ read: unreachable }, device)

    const opened = store.open(HOME, DECEMBER)
    store.reset()
    await opened

    expect(store.ledger.value).toBeNull()
  })
})
