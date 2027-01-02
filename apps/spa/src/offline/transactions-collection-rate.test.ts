import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { ConnectionLostError } from "@spy4x/realtime"
import type { CallPort } from "@spy4x/realtime/calls"
import { createCollections } from "@spy4x/realtime/collections"
import { createMemoryOutboxStore } from "@spy4x/realtime/outbox"
import { TransactionKind } from "@domain/transactions"
import type { TransactionItem, TransactionsDependencies } from "../state/transactions.ts"
import type { TagItem } from "../state/tags.ts"
import { createMemoryTagsCache, type TagPayload } from "./tags-cache.ts"
import { tagsCollection } from "./tags-collection.ts"
import { createMemoryTransactionsCache, type TransactionPayload } from "./transactions-cache.ts"
import { offlineTransactions, transactionsCollection } from "./transactions-collection.ts"

const groupId = "g-1"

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

interface Sent {
  name: string
  payload: Record<string, unknown>
}

function harness() {
  const cache = createMemoryTransactionsCache()
  const sent: Sent[] = []
  const state = {
    online: true,
    server: (call: Sent): unknown => ({ transaction: entry(String(call.payload.id)) }),
  }
  const calls: CallPort = {
    async command(name, payload) {
      const call = { name, payload: payload as Record<string, unknown> }
      sent.push(call)
      if (!state.online) throw new ConnectionLostError("the socket is not open")
      return await state.server(call)
    },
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
  const transactions = collections.get(definition)
  const online: TransactionsDependencies = {
    fetchList: () => Promise.reject(new Error("the layer reads the copy")),
    fetchDeleted: () => Promise.resolve([]),
    create: () => Promise.reject(new Error("the layer queues it")),
    update: () => Promise.reject(new Error("the layer queues it")),
    delete: () => Promise.reject(new Error("the layer queues it")),
    restore: () => Promise.reject(new Error("not used")),
    newId: () => "unused",
  }
  const layer = {
    copy: { pull: (): Promise<void> => Promise.resolve(), drop: () => cache.clear() },
    transactionsCache: cache,
    transactions,
  }
  const dependencies = offlineTransactions(online, () => layer)
  return { sent, state, cache, collections, transactions, dependencies }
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

describe("the entries queue manual exchange rate", () => {
  it("keeps the manual account amount and converted false on an offline memo edit with accountAmount omitted", async () => {
    const { dependencies, state, cache } = harness()
    await cache.put(entry("t-1", { accountAmount: -500, converted: false }))
    state.online = false

    const { transaction } = await dependencies.update({
      ...typed,
      id: "t-1",
      date: "2026-11-10",
      memo: "Espresso",
      version: 1,
    })

    expect(transaction).toMatchObject({ memo: "Espresso", accountAmount: -500, converted: false })
  })

  it("queues accountAmount null as waiting for conversion offline and sends null on sync", async () => {
    const { dependencies, state, cache, sent, transactions } = harness()
    await cache.put(entry("t-1", { accountAmount: -500, converted: false }))
    state.online = false

    const { transaction } = await dependencies.update({
      ...typed,
      id: "t-1",
      date: "2026-11-10",
      memo: "Coffee",
      accountAmount: null,
      version: 1,
    })

    expect(transaction).toMatchObject({ accountAmount: 0, converted: true })

    state.online = true
    state.server = (call) => ({
      transaction: entry("t-1", {
        accountAmount: -488,
        converted: true,
        version: 2,
        memo: String((call.payload as { memo: string }).memo),
      }),
    })
    await transactions.outbox.flush()

    expect(sent).toHaveLength(1)
    expect(sent[0].payload).toHaveProperty("accountAmount", null)
    const after = (await cache.read(groupId)).find((row) => row.id === "t-1")
    expect(after).toMatchObject({ accountAmount: -488, converted: true })
  })

  it("keeps stored accountAmount and converted on a pre-deploy queued update with accountAmount null", async () => {
    const { transactions, dependencies, cache, state, collections, sent } = harness()
    await cache.put(entry("t-1", { accountAmount: -488, converted: false }))
    state.online = false
    const preDeploy: TransactionPayload = {
      groupId,
      accountId: "a-usd",
      categoryId: "c-food",
      kind: TransactionKind.EXPENSE,
      amount: 450,
      currency: "EUR",
      accountAmount: null,
      memo: "Espresso",
      date: "2026-11-10",
      accountCurrency: "USD",
    }

    await transactions.outbox.submit({
      kind: "update",
      entityId: "t-1",
      payload: preDeploy,
      version: 1,
    })
    const [shown] = await dependencies.fetchList(groupId)
    state.online = true
    await collections.flush()

    expect(shown).toMatchObject({ memo: "Espresso", accountAmount: -488, converted: false })
    expect(sent).toHaveLength(1)
    expect("accountAmount" in sent[0].payload).toBe(false)
  })

  it("omits accountAmount on a queued create even when clearAccountAmount is true", async () => {
    const { transactions, state, collections, sent } = harness()
    state.online = false
    const queuedCreate: TransactionPayload = {
      groupId,
      accountId: "a-usd",
      categoryId: "c-food",
      kind: TransactionKind.EXPENSE,
      amount: 450,
      currency: "EUR",
      accountAmount: null,
      clearAccountAmount: true,
      memo: "Coffee",
      date: "2026-11-12",
      accountCurrency: "USD",
    }

    await transactions.outbox.submit({
      kind: "create",
      entityId: "t-new",
      payload: queuedCreate,
    })
    state.online = true
    await collections.flush()

    expect(sent).toHaveLength(1)
    expect(sent[0].name).toBe("transaction.create")
    expect("accountAmount" in sent[0].payload).toBe(false)
  })
})
