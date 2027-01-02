import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { ConnectionLostError, RealtimeRequestError } from "@spy4x/realtime"
import { CategoryKind } from "@domain/categories"
import { TransactionKind } from "@domain/transactions"
import { entry } from "./transaction-fixtures.ts"
import {
  createTransactionsStore,
  type TransactionItem,
  type TransactionsDependencies,
} from "./transactions.ts"

const groupId = "g-1"
const blank = {
  kind: TransactionKind.EXPENSE,
  amount: null,
  currency: "USD",
  accountAmount: null,
  accountId: "a-usd",
  categoryId: "c-food",
  date: "2026-11-12",
  memo: "",
  tagIds: [] as string[],
  parts: [] as { categoryId: string | null; amount: number | null }[],
}

async function newEntry(overrides: Partial<TransactionsDependencies> = {}) {
  const calls: { name: string; input: object }[] = []
  let ids = 0
  const store = createTransactionsStore({
    fetchList: () => Promise.resolve([entry("t-1")]),
    fetchDeleted: () => Promise.resolve([]),
    create(input) {
      calls.push({ name: "create", input })
      return Promise.resolve({ transaction: entry(input.id, { memo: input.memo }) })
    },
    update(input) {
      calls.push({ name: "update", input })
      return Promise.resolve({ transaction: entry(input.id, { version: input.version + 1 }) })
    },
    delete: () => Promise.resolve(),
    restore: (input) => Promise.resolve({ transaction: entry(input.id, { version: 3 }) }),
    newId: () => `new-${++ids}`,
    ...overrides,
  }, {
    accountCurrency: (id) => (id === "a-usd" ? "USD" : "EUR"),
    categoryKind: (id) => (id === "c-food" ? CategoryKind.EXPENSE : CategoryKind.INCOME),
  })
  await store.open(groupId)
  store.startCreate(blank)
  store.change({ amount: 450 })
  return { store, calls }
}

describe("stale transaction save answers", () => {
  it("keeps the user's edit made while creating, while keeping the saved entry in the list", async () => {
    const answer = Promise.withResolvers<{ transaction: TransactionItem }>()
    const { store } = await newEntry({ create: () => answer.promise })
    store.change({ memo: "First" })

    const saving = store.save()
    store.change({ memo: "Second" })
    answer.resolve({ transaction: entry("new-1", { memo: "First" }) })

    expect(await saving).toMatchObject({ id: "new-1", memo: "First" })
    expect(store.byId.value.get("new-1")?.memo).toBe("First")
    expect(store.form.value?.memo).toBe("Second")
    expect(store.unsaved.value).toBe(true)
  })

  it("keeps a new draft and its draftId when an earlier create answers after startCreate", async () => {
    const answer = Promise.withResolvers<{ transaction: TransactionItem }>()
    let first = true
    const { store, calls } = await newEntry({
      create(input) {
        calls.push({ name: "create", input })
        if (first) {
          first = false
          return answer.promise
        }
        return Promise.resolve({ transaction: entry(input.id, { memo: input.memo }) })
      },
    })
    store.change({ memo: "First" })

    const saving = store.save()
    store.startCreate(blank)
    store.change({ amount: 900, memo: "Replacement" })
    answer.resolve({ transaction: entry("new-1", { memo: "First" }) })
    await saving

    expect(store.form.value?.memo).toBe("Replacement")
    await store.save()
    expect(calls[1].input).toMatchObject({ id: "new-2", memo: "Replacement" })
  })

  it("ignores a save error once the household switched", async () => {
    const answer = Promise.withResolvers<{ transaction: TransactionItem }>()
    let reads = 0
    const { store } = await newEntry({
      create: () => answer.promise,
      fetchList: () => {
        reads++
        return Promise.resolve([entry("t-1")])
      },
    })

    const saving = store.save()
    await store.open("g-2")
    const readsAfterSwitch = reads
    answer.reject(new RealtimeRequestError("conflict", "refused", { code: "VERSION_CONFLICT" }))

    expect(await saving).toBe(null)
    expect(reads).toBe(readsAfterSwitch)
    expect(store.formErrors.value.form).toBe(null)
    expect(store.groupId.value).toBe("g-2")
  })

  it("does not overwrite a newly typed edit when an earlier save fails", async () => {
    const answer = Promise.withResolvers<{ transaction: TransactionItem }>()
    const { store } = await newEntry({ create: () => answer.promise })
    store.change({ memo: "First" })

    const saving = store.save()
    store.change({ memo: "Second" })
    answer.reject(new ConnectionLostError("offline"))

    expect(await saving).toBe(null)
    expect(store.form.value?.memo).toBe("Second")
    expect(store.formErrors.value.form).toBe(null)
  })
})
