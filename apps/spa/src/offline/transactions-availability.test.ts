import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { ConnectionLostError } from "@spy4x/realtime"
import type { CallPort } from "@spy4x/realtime/calls"
import { createCollections } from "@spy4x/realtime/collections"
import { createMemoryOutboxStore } from "@spy4x/realtime/outbox"
import { TransactionKind } from "@domain/transactions"
import {
  createTransactionsStore,
  type TransactionItem,
  type TransactionsDependencies,
} from "../state/transactions.ts"
import type { TagItem } from "../state/tags.ts"
import { createMemoryTagsCache, type TagPayload } from "./tags-cache.ts"
import { tagsCollection } from "./tags-collection.ts"
import { createMemoryTransactionsCache, type TransactionPayload } from "./transactions-cache.ts"
import { offlineTransactions, transactionsCollection } from "./transactions-collection.ts"

const groupId = "g-1"
const references = { accountCurrency: () => undefined, categoryKind: () => undefined }

function entry(id: string, overrides: Partial<TransactionItem> = {}): TransactionItem {
  return {
    id,
    groupId,
    accountId: "a-usd",
    categoryId: "c-food",
    kind: TransactionKind.EXPENSE,
    accountAmount: -488,
    amount: -450,
    currency: "EUR",
    converted: true,
    memo: "Coffee",
    date: "2026-11-10",
    tagIds: [],
    version: 1,
    changeSequence: "1",
    createdByUserId: 1,
    updatedByUserId: 1,
    createdAt: "2026-11-10T08:00:00.000Z",
    updatedAt: "2026-11-10T08:00:00.000Z",
    deletedAt: null,
    ...overrides,
  }
}

const typed = {
  groupId,
  id: "t-new",
  accountId: "a-usd",
  categoryId: "c-food",
  kind: TransactionKind.EXPENSE,
  amount: 450,
  currency: "EUR",
  memo: "Coffee",
  date: "2026-11-12",
  accountCurrency: "USD",
  tagIds: [] as string[],
}

function harness() {
  const cache = createMemoryTransactionsCache()
  const state = { online: true }
  const calls: CallPort = {
    command: () =>
      state.online
        ? Promise.reject(new Error("unexpected command"))
        : Promise.reject(new ConnectionLostError("offline")),
    query: (name) => Promise.reject(new Error(`unexpected query ${name}`)),
  }
  const definition = transactionsCollection({
    userId: 1,
    cache,
    store: createMemoryOutboxStore<TransactionPayload, TransactionItem>(),
  })
  const tags = tagsCollection({
    userId: 1,
    cache: createMemoryTagsCache(),
    store: createMemoryOutboxStore<TagPayload, TagItem>(),
  })
  const collections = createCollections({
    collections: [tags, definition],
    calls,
    canSend: () => state.online,
    now: () => "2026-11-12T09:00:00.000Z",
  })
  const online: TransactionsDependencies = {
    fetchList: () => Promise.reject(new Error("the layer reads the copy")),
    fetchDeleted: () => Promise.resolve([]),
    create: () => Promise.reject(new Error("the layer queues it")),
    update: () => Promise.reject(new Error("the layer queues it")),
    delete: () => Promise.reject(new Error("the layer queues it")),
    restore: () => Promise.reject(new Error("unused")),
    newId: () => "unused",
  }
  const layer = {
    copy: {
      pull: (_id: string): Promise<void> => Promise.resolve(),
      drop: () => cache.clear(),
      cursor: (_id: string): Promise<number | undefined> => Promise.resolve(1),
    },
    transactionsCache: cache,
    transactions: collections.get(definition),
  }
  return {
    copy: layer.copy,
    cache,
    state,
    dependencies: offlineTransactions(online, () => layer),
  }
}

describe("offline copy availability for transactions", () => {
  it("marks a missing copy offline as unavailable, without an error", async () => {
    const { dependencies, copy } = harness()
    copy.pull = () => Promise.reject(new ConnectionLostError("offline"))
    copy.cursor = () => Promise.resolve(undefined)
    const store = createTransactionsStore(dependencies, references)

    await store.open(groupId)

    expect(store.transactions.value).toEqual([])
    expect(store.offlineUnavailable.value).toBe(true)
    expect(store.loaded.value).toBe(false)
    expect(store.listError.value).toBeNull()
  })

  it("treats a saved empty copy offline as loaded and available", async () => {
    const { dependencies, copy } = harness()
    copy.pull = () => Promise.reject(new ConnectionLostError("offline"))
    copy.cursor = () => Promise.resolve(5)
    const store = createTransactionsStore(dependencies, references)

    await store.open(groupId)

    expect(store.transactions.value).toEqual([])
    expect(store.offlineUnavailable.value).toBe(false)
    expect(store.loaded.value).toBe(true)
    expect(store.listError.value).toBeNull()
  })

  it("shows a queued entry on a missing copy offline as available", async () => {
    const { dependencies, copy, state } = harness()
    copy.pull = () => Promise.reject(new ConnectionLostError("offline"))
    copy.cursor = () => Promise.resolve(undefined)
    state.online = false
    await dependencies.create(typed)
    const store = createTransactionsStore(dependencies, references)

    await store.open(groupId)

    expect(store.transactions.value.map((row) => row.id)).toEqual(["t-new"])
    expect(store.offlineUnavailable.value).toBe(false)
    expect(store.loaded.value).toBe(true)
    expect(store.listError.value).toBeNull()
  })

  it("ignores a late unavailable signal after switching to another group", async () => {
    const { dependencies, copy } = harness()
    let releaseFirst!: () => void
    copy.pull = (id) =>
      id === "g-1"
        ? new Promise<void>((_, reject) => {
          releaseFirst = () => reject(new ConnectionLostError("offline"))
        })
        : Promise.resolve()
    copy.cursor = (id) => Promise.resolve(id === "g-1" ? undefined : 1)
    const store = createTransactionsStore(dependencies, references)

    const firstOpen = store.open("g-1")
    await store.open("g-2")
    releaseFirst()
    await firstOpen

    expect(store.groupId.value).toBe("g-2")
    expect(store.offlineUnavailable.value).toBe(false)
    expect(store.loaded.value).toBe(true)
  })

  it("recovers from a missing copy offline once back online", async () => {
    const { dependencies, copy, cache } = harness()
    copy.pull = () => Promise.reject(new ConnectionLostError("offline"))
    copy.cursor = () => Promise.resolve(undefined)
    const store = createTransactionsStore(dependencies, references)

    await store.open(groupId)
    expect(store.offlineUnavailable.value).toBe(true)
    expect(store.loaded.value).toBe(false)

    copy.pull = () => cache.put(entry("back"))
    copy.cursor = () => Promise.resolve(1)
    await store.refresh()

    expect(store.transactions.value.map((row) => row.id)).toEqual(["back"])
    expect(store.offlineUnavailable.value).toBe(false)
    expect(store.loaded.value).toBe(true)
  })
})
