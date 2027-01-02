import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import { entry } from "./transaction-fixtures.ts"
import { createTransactionsStore, type TransactionsDependencies } from "./transactions.ts"

const groupId = "g-1"
const ACCOUNTS = new Map([["a-usd", "USD"], ["a-eur", "EUR"]])
const CATEGORIES = new Map([["c-food", CategoryKind.EXPENSE]])

function harness(overrides: Partial<TransactionsDependencies> = {}, list = [entry("t-1")]) {
  const calls: { name: string; input: object }[] = []
  let ids = 0
  const dependencies: TransactionsDependencies = {
    fetchList: () => Promise.resolve(list),
    fetchDeleted: () => Promise.resolve([]),
    create(input) {
      calls.push({ name: "create", input })
      return Promise.resolve({ transaction: entry(input.id, { memo: input.memo }) })
    },
    update(input) {
      calls.push({ name: "update", input })
      return Promise.resolve({ transaction: entry(input.id, { version: input.version + 1 }) })
    },
    delete(input) {
      calls.push({ name: "delete", input })
      return Promise.resolve()
    },
    restore: (input) => Promise.resolve({ transaction: entry(input.id, { version: 3 }) }),
    newId: () => `new-${++ids}`,
    ...overrides,
  }
  const store = createTransactionsStore(dependencies, {
    accountCurrency: (id) => ACCOUNTS.get(id),
    categoryKind: (id) => CATEGORIES.get(id),
  })
  return { store, calls }
}

describe("clearing or keeping a manual exchange rate in the transaction editor", () => {
  it("sends accountAmount null when clearing a manual rate and reopens the form empty", async () => {
    const { store, calls } = harness(
      {
        update(input) {
          calls.push({ name: "update", input })
          return Promise.resolve({
            transaction: entry(input.id, {
              currency: input.currency,
              amount: -input.amount,
              accountAmount: input.accountAmount === null ? -488 : -(input.accountAmount ?? 488),
              converted: input.accountAmount === null,
              memo: input.memo,
              version: input.version + 1,
            }),
          })
        },
      },
      [entry("t-1", { currency: "EUR", amount: -450, accountAmount: -500, converted: false })],
    )
    await store.open(groupId)
    store.startEdit("t-1")
    store.change({ accountAmount: null })
    await store.save()

    expect(calls[0].input).toHaveProperty("accountAmount", null)
    expect(store.form.value?.accountAmount).toBe(null)
  })

  it("sends the stated manual accountAmount on a memo-only edit", async () => {
    const { store, calls } = harness({}, [
      entry("t-1", { currency: "EUR", amount: -450, accountAmount: -500, converted: false }),
    ])
    await store.open(groupId)
    store.startEdit("t-1")
    store.change({ memo: "Updated memo" })
    await store.save()

    expect(calls[0].input).toHaveProperty("accountAmount", 500)
  })

  it("omits accountAmount on a memo-only edit of a converted entry", async () => {
    const { store, calls } = harness({}, [
      entry("t-1", { currency: "EUR", amount: -450, accountAmount: -488, converted: true }),
    ])
    await store.open(groupId)
    store.startEdit("t-1")
    store.change({ memo: "Updated memo" })
    await store.save()

    expect(calls[0].input).not.toHaveProperty("accountAmount")
  })

  it("keeps sending accountAmount null on a second memo edit while offline after clearing", async () => {
    const { store, calls } = harness(
      {
        update(input) {
          calls.push({ name: "update", input })
          return Promise.resolve({
            transaction: entry(input.id, {
              currency: input.currency,
              amount: -input.amount,
              accountAmount: 0,
              converted: true,
              memo: input.memo,
              version: input.version,
            }),
          })
        },
      },
      [entry("t-1", { currency: "EUR", amount: -450, accountAmount: -500, converted: false })],
    )
    await store.open(groupId)
    store.startEdit("t-1")
    store.change({ accountAmount: null })
    await store.save()
    expect(calls[0].input).toHaveProperty("accountAmount", null)

    store.change({ memo: "Edited again offline" })
    await store.save()
    expect(calls[1].input).toHaveProperty("accountAmount", null)
  })
})
