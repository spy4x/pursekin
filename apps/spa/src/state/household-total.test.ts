import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import type { HouseholdTotal } from "@domain/accounts"
import { createHouseholdTotalStore } from "./household-total.ts"
import { memoryReads } from "./memory-reads.ts"

const HOME = "019a5b0e-1af5-7f04-8ae4-b1ee5d111001"
const WORK = "019a5b0e-1af5-7f04-8ae4-b1ee5d111002"

const totalOf = (amount: number): HouseholdTotal => ({
  amount,
  currency: "EUR",
  rateDate: null,
  coinPriceDate: null,
  priceDate: null,
  positionsLeftOut: 0,
  leftOut: [],
  tooLarge: false,
  assets: amount,
  debts: 0,
})

const unreachable = () => Promise.reject(new TypeError("Failed to fetch"))

/** A fetch whose answers the test releases one by one, in any order. */
function deferredFetch() {
  const pending: { groupId: string; resolve(total: HouseholdTotal): void; reject(): void }[] = []
  return {
    pending,
    read: (groupId: string) =>
      new Promise<HouseholdTotal>((resolve, reject) =>
        pending.push({ groupId, resolve, reject: () => reject(new Error("offline")) })
      ),
  }
}

describe("the household total store", () => {
  it("shows the open household's total once the server answers, and reads it again on refresh", async () => {
    let amount = 100
    const store = createHouseholdTotalStore({ read: () => Promise.resolve(totalOf(amount)) })

    await store.open(HOME)
    expect(store.total.value?.amount).toBe(100)
    amount = 250
    await store.refresh()

    expect(store.total.value?.amount).toBe(250)
  })

  it("drops a late answer for the household that was open before", async () => {
    const server = deferredFetch()
    const store = createHouseholdTotalStore(server)

    const first = store.open(HOME)
    const second = store.open(WORK)
    server.pending[1].resolve(totalOf(2))
    server.pending[0].resolve(totalOf(1))
    await Promise.all([first, second])

    expect(store.groupId.value).toBe(WORK)
    expect(store.total.value?.amount).toBe(2)
  })

  it("keeps the last total when a read fails, and marks the failure", async () => {
    const server = deferredFetch()
    const store = createHouseholdTotalStore(server)
    const opened = store.open(HOME)
    server.pending[0].resolve(totalOf(100))
    await opened

    const again = store.refresh()
    server.pending[1].reject()
    await again

    expect(store.total.value?.amount).toBe(100)
    expect(store.failed.value).toBe(true)
  })

  it("shows the saved total with no error when the server is unreachable", async () => {
    const device = memoryReads()
    await createHouseholdTotalStore({ read: () => Promise.resolve(totalOf(100)) }, device).open(
      HOME,
    )

    const store = createHouseholdTotalStore({ read: unreachable }, device)
    await store.open(HOME)

    expect(store.total.value?.amount).toBe(100)
    expect(store.failed.value).toBe(false)
  })

  it("says when the device's copy was saved, until the server answers again or the total is reset", async () => {
    const device = memoryReads(() => 1_000)
    let online = true
    const store = createHouseholdTotalStore({
      read: () => online ? Promise.resolve(totalOf(100)) : unreachable(),
    }, device)
    await store.open(HOME)
    expect(store.savedAt.value).toBeNull()

    online = false
    await store.refresh()
    expect(store.savedAt.value).toBe(1_000)

    online = true
    await store.refresh()
    expect(store.savedAt.value).toBeNull()

    online = false
    await store.refresh()
    store.reset()
    expect(store.savedAt.value).toBeNull()
  })

  it("paints the device's copy before the server answers", async () => {
    const device = memoryReads()
    await createHouseholdTotalStore({ read: () => Promise.resolve(totalOf(100)) }, device).open(
      HOME,
    )
    const server = deferredFetch()
    const store = createHouseholdTotalStore(server, device)

    const opened = store.open(HOME)
    await Promise.resolve()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.total.value?.amount).toBe(100)

    server.pending[0].resolve(totalOf(150))
    await opened
    expect(store.total.value?.amount).toBe(150)
  })

  it("shows nothing and marks the failure when the server is unreachable and no copy exists", async () => {
    const store = createHouseholdTotalStore({ read: unreachable }, memoryReads())
    await store.open(HOME)

    expect(store.total.value).toBeNull()
    expect(store.failed.value).toBe(true)
  })

  it("never shows one household's copy under another household", async () => {
    const device = memoryReads()
    await createHouseholdTotalStore({ read: () => Promise.resolve(totalOf(100)) }, device).open(
      WORK,
    )

    const store = createHouseholdTotalStore({ read: unreachable }, device)
    await store.open(HOME)

    expect(store.total.value).toBeNull()
    expect(store.failed.value).toBe(true)
  })

  it("drops a copy that arrives after the household was reset", async () => {
    const device = memoryReads()
    await createHouseholdTotalStore({ read: () => Promise.resolve(totalOf(100)) }, device).open(
      HOME,
    )
    const store = createHouseholdTotalStore({ read: unreachable }, device)

    const opened = store.open(HOME)
    store.reset()
    await opened

    expect(store.total.value).toBeNull()
    expect(store.failed.value).toBe(false)
  })
})
