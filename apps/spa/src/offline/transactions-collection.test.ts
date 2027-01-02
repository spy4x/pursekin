import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { ConnectionLostError, RealtimeRequestError } from "@spy4x/realtime"
import type { CallPort } from "@spy4x/realtime/calls"
import { createCollections, type ReferenceRemoved } from "@spy4x/realtime/collections"
import { createMemoryOutboxStore } from "@spy4x/realtime/outbox"
import { TRANSACTION_TAG_MAX, TransactionKind } from "@domain/transactions"
import {
  createTransactionsStore,
  type TransactionItem,
  type TransactionsDependencies,
} from "../state/transactions.ts"
import type { TagItem } from "../state/tags.ts"
import { createMemoryTagsCache } from "./tags-cache.ts"
import type { TagPayload } from "./tags-cache.ts"
import { tagsCollection } from "./tags-collection.ts"
import { createMemoryTransactionsCache } from "./transactions-cache.ts"
import type { TransactionPayload, TransactionsCache } from "./transactions-cache.ts"
import { deviceCopy } from "./device-copy.ts"
import { createMemoryChangesCopy } from "./memory-changes.ts"
import {
  goneReference,
  offlineTransactions,
  REFERENCE_GONE,
  transactionsCollection,
} from "./transactions-collection.ts"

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

/**
 * The entries of user 1 on one memory device, over a server the test plays. `cache` is the device's
 * copy of the entries: one in memory unless the test passes its own.
 */
function harness(cache: TransactionsCache = createMemoryTransactionsCache()) {
  const sent: Sent[] = []
  const removed: ReferenceRemoved[] = []
  const state = {
    online: true,
    server: (call: Sent): unknown =>
      call.name.startsWith("tag.")
        ? { tag: tag(String(call.payload.id)) }
        : { transaction: entry(String(call.payload.id)) },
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
    // The tags are the entries' parent, so they are registered first.
    collections: [tags, definition],
    calls,
    canSend: () => state.online,
    now: () => "2026-11-12T09:00:00.000Z",
    onReferenceRemoved: (event) => removed.push(event),
  })
  const transactions = collections.get(definition)
  const restored: string[] = []
  const online: TransactionsDependencies = {
    fetchList: () => Promise.reject(new Error("the layer reads the copy")),
    fetchDeleted: () => Promise.resolve([]),
    create: () => Promise.reject(new Error("the layer queues it")),
    update: () => Promise.reject(new Error("the layer queues it")),
    delete: () => Promise.reject(new Error("the layer queues it")),
    restore(input) {
      restored.push(input.id)
      return Promise.resolve({ transaction: entry(input.id, { version: 3 }) })
    },
    newId: () => "unused",
  }
  const layer = {
    copy: { pull: (): Promise<void> => Promise.resolve(), drop: () => cache.clear() },
    transactionsCache: cache,
    transactions,
  }
  const dependencies = offlineTransactions(online, () => layer)
  return {
    copy: layer.copy,
    online,
    sent,
    removed,
    state,
    cache,
    collections,
    tags: collections.get(tags),
    transactions,
    dependencies,
    restored,
  }
}

function tag(id: string): TagItem {
  return {
    id,
    groupId,
    name: id,
    color: "#4b5563",
    version: 1,
    changeSequence: "1",
    createdByUserId: 1,
    updatedByUserId: 1,
    createdAt: "2026-11-10T08:00:00.000Z",
    updatedAt: "2026-11-10T08:00:00.000Z",
  }
}

function refused(code: string) {
  return new RealtimeRequestError("conflict", "refused", { code })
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

describe("the entries kept in memory", () => {
  it("reads them latest date first", async () => {
    const cache = createMemoryTransactionsCache()
    await cache.put(entry("newer", { date: "2026-11-02" }))
    await cache.put(entry("older", { date: "2026-11-01" }))

    expect((await cache.read(groupId)).map((item) => item.id)).toEqual(["newer", "older"])
  })
})

describe("opening the entries", () => {
  const references = { accountCurrency: () => undefined, categoryKind: () => undefined }

  it("shows saved entries during a slow pull and replaces them when it finishes", async () => {
    const { dependencies, cache, copy } = harness()
    await cache.put(entry("saved"))
    const started = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    copy.pull = async () => {
      started.resolve()
      await release.promise
      await cache.put(entry("saved", { memo: "Tea" }))
    }
    const store = createTransactionsStore(dependencies, references)
    const opening = store.open(groupId)
    await started.promise
    expect(store.transactions.value.map((row) => row.memo)).toEqual(["Coffee"])
    expect(store.loaded.value).toBe(false)
    release.resolve()
    await opening
    expect(store.transactions.value.map((row) => row.memo)).toEqual(["Tea"])
    expect(store.loaded.value).toBe(true)
  })

  it("keeps saved entries offline and clears them on refusal", async () => {
    const { dependencies, cache, copy } = harness()
    await cache.put(entry("saved"))
    const store = createTransactionsStore(dependencies, references)
    copy.pull = () => Promise.reject(new ConnectionLostError("offline"))
    await store.open(groupId)
    expect(store.transactions.value.map((row) => row.id)).toEqual(["saved"])
    expect(store.listError.value).toBeNull()
    copy.pull = () => Promise.reject(new RealtimeRequestError("forbidden", "gone"))
    await store.refresh()
    expect(store.transactions.value).toEqual([])
    expect(store.listError.value).not.toBeNull()
    expect(await cache.read(groupId)).toEqual([])
  })

  it("reads the first entries with an empty copy or without a device layer", async () => {
    const { dependencies, cache, copy, online } = harness()
    copy.pull = () => cache.put(entry("first"))
    online.fetchList = () => Promise.resolve([entry("first")])
    for (const source of [dependencies, offlineTransactions(online, () => null)]) {
      const store = createTransactionsStore(source, references)
      const opening = store.open(groupId)
      expect(store.loading.value).toBe(true)
      expect(store.loaded.value).toBe(false)
      await opening
      expect(store.transactions.value.map((row) => row.id)).toEqual(["first"])
    }
  })
})

describe("the entries queue", () => {
  it("sends only what the server reads: the account's currency stays on the device", async () => {
    const { dependencies, sent } = harness()

    await dependencies.create(typed)

    expect(sent).toEqual([{
      name: "transaction.create",
      payload: {
        groupId,
        id: "t-new",
        accountId: "a-usd",
        categoryId: "c-food",
        kind: TransactionKind.EXPENSE,
        amount: 450,
        currency: "EUR",
        memo: "Coffee",
        date: "2026-11-12",
        tagIds: [],
      },
    }])
  })

  it("sends a stated account amount, the person's own rate", async () => {
    const { dependencies, sent } = harness()

    await dependencies.create({ ...typed, accountAmount: 500 })

    expect(sent[0].payload.accountAmount).toBe(500)
  })

  it("shows an expense in another currency, queued offline, as converted once back online", async () => {
    const { dependencies, state } = harness()
    state.online = false

    const { transaction } = await dependencies.create(typed)

    expect(transaction).toMatchObject({
      version: 0,
      amount: -450,
      accountAmount: 0,
      converted: true,
      createdByUserId: 1,
    })
  })

  it("shows an income queued in the account's own currency with both amounts the same", async () => {
    const { dependencies, state } = harness()
    state.online = false

    const { transaction } = await dependencies.create({
      ...typed,
      kind: TransactionKind.INCOME,
      currency: "USD",
    })

    expect(transaction).toMatchObject({ amount: 450, accountAmount: 450, converted: false })
  })

  it("keeps the converted amount of an offline edit that changes only the memo", async () => {
    const { dependencies, state, cache } = harness()
    await cache.put(entry("t-1"))
    state.online = false

    const { transaction } = await dependencies.update({
      ...typed,
      id: "t-1",
      date: "2026-11-10",
      memo: "Espresso",
      version: 1,
    })

    expect(transaction).toMatchObject({ memo: "Espresso", accountAmount: -488, converted: true })
  })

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

  it("answers a refused write with the server's code and queues nothing", async () => {
    const { dependencies, state, transactions } = harness()
    state.server = () => {
      throw refused("NO_RATE")
    }

    const failure = await dependencies.create(typed).catch((error) => error)

    expect((failure as RealtimeRequestError).details).toEqual({ code: "NO_RATE" })
    expect(transactions.outbox.entries()).toEqual([])
  })

  it("takes back a delete still on the device without asking the server", async () => {
    const { dependencies, state, cache, restored } = harness()
    await cache.put(entry("t-1"))
    state.online = false
    await dependencies.delete({ groupId, id: "t-1", version: 1 })
    expect(await dependencies.fetchList(groupId)).toEqual([])

    const { transaction } = await dependencies.restore({ groupId, id: "t-1" })

    expect(transaction.id).toBe("t-1")
    expect(restored).toEqual([])
    expect((await dependencies.fetchList(groupId)).map((row) => row.id)).toEqual(["t-1"])
  })

  it("restores a delete the server already has through the server", async () => {
    const { dependencies, restored, cache } = harness()

    await dependencies.restore({ groupId, id: "t-9" })

    expect(restored).toEqual(["t-9"])
    expect((await cache.read(groupId)).map((row) => row.id)).toEqual(["t-9"])
  })

  for (const reference of ["account", "category"] as const) {
    const code = reference === "account" ? "ACCOUNT_NOT_FOUND" : "CATEGORY_NOT_FOUND"

    it(`keeps an offline entry whose ${reference} was deleted as a conflict, sent once`, async () => {
      const { dependencies, state, transactions, sent } = harness()
      state.online = false
      await dependencies.create(typed)
      state.online = true
      state.server = () => {
        throw new RealtimeRequestError("not_found", "Account not found", { code })
      }

      await transactions.outbox.flush()
      await transactions.outbox.flush()

      const [queued] = transactions.outbox.entries()
      expect(queued).toMatchObject({ status: "conflict", entityId: "t-new" })
      expect(queued.conflict?.message).toBe(REFERENCE_GONE[reference])
      expect(goneReference(queued)).toBe(reference)
      expect(sent.filter((call) => call.payload.id === "t-new").length).toBe(1)
      expect((await dependencies.fetchList(groupId)).map((row) => row.id)).toEqual(["t-new"])
    })
  }

  it("sends a conflicted entry again with the account picked instead, and clears it", async () => {
    const { dependencies, state, transactions, sent } = harness()
    state.online = false
    await dependencies.create(typed)
    state.online = true
    state.server = () => {
      throw new RealtimeRequestError("not_found", "Account not found", {
        code: "ACCOUNT_NOT_FOUND",
      })
    }
    await transactions.outbox.flush()
    state.server = (call) => ({
      transaction: entry(String(call.payload.id), { accountId: "a-eur" }),
    })

    const { transaction } = await dependencies.update({
      ...typed,
      accountId: "a-eur",
      accountCurrency: "EUR",
      version: 0,
    })

    expect(sent.at(-1)).toMatchObject({
      name: "transaction.create",
      payload: { id: "t-new", accountId: "a-eur" },
    })
    expect(transactions.outbox.entries()).toEqual([])
    expect(transaction.accountId).toBe("a-eur")
  })

  it("keeps the server's words, and no gone reference, for any other refusal", async () => {
    const { dependencies, state, transactions } = harness()
    state.online = false
    await dependencies.create(typed)
    state.online = true
    state.server = () => {
      throw new RealtimeRequestError("conflict", "No rate for that day", { code: "NO_RATE" })
    }

    await transactions.outbox.flush()

    const [queued] = transactions.outbox.entries()
    expect(queued.conflict?.message).toBe("No rate for that day")
    expect(goneReference(queued)).toBe(null)
  })
})

describe("an entry's split", () => {
  const parts = [{ categoryId: "c-food", amount: 300 }, { categoryId: "c-fun", amount: 150 }]

  it("sends the parts with a create, and none when the entry is not split", async () => {
    const { dependencies, sent } = harness()

    await dependencies.create({ ...typed, parts })
    await dependencies.create({ ...typed, id: "t-plain" })

    expect(sent[0].payload.parts).toEqual(parts)
    expect("parts" in sent[1].payload).toBe(false)
  })

  it("sends an empty list with an edit that removes the split", async () => {
    const { dependencies, sent, cache } = harness()
    await cache.put(entry("t-1"))

    await dependencies.update({ ...typed, id: "t-1", version: 1, parts: [] })

    expect(sent[0].payload.parts).toEqual([])
  })

  it("shows a split expense queued offline with signed parts and their share of the account", async () => {
    const { dependencies, state } = harness()
    state.online = false

    const { transaction } = await dependencies.create({
      ...typed,
      currency: "USD",
      parts,
    })

    expect(transaction.parts).toEqual([
      { categoryId: "c-food", amount: -300, accountAmount: -300 },
      { categoryId: "c-fun", amount: -150, accountAmount: -150 },
    ])
  })

  it("shows an offline edit's parts, and keeps the stored ones when the edit names none", async () => {
    const { dependencies, state, cache } = harness()
    const stored = [{ categoryId: "c-food", amount: -450, accountAmount: -488 }]
    await cache.put(entry("t-1", { parts: stored }))
    state.online = false
    const edit = { ...typed, id: "t-1", date: "2026-11-10", version: 1 }

    const kept = await dependencies.update(edit)
    expect(kept.transaction.parts).toEqual(stored)

    const replaced = await dependencies.update({ ...edit, parts })
    expect(replaced.transaction.parts?.map((part) => part.amount)).toEqual([-300, -150])
  })
})

describe("an entry's tags", () => {
  it("sends the picked tags with a create, and with an edit made offline once back online", async () => {
    const { dependencies, state, cache, collections, sent } = harness()
    await dependencies.create({ ...typed, tagIds: ["tag-trip"] })
    await cache.put(entry("t-1"))
    state.online = false

    const { transaction } = await dependencies.update({
      ...typed,
      id: "t-1",
      date: "2026-11-10",
      tagIds: ["tag-trip", "tag-work"],
      version: 1,
    })
    state.online = true
    await collections.flush()

    expect(transaction.tagIds).toEqual(["tag-trip", "tag-work"])
    expect(sent.map((call) => [call.name, call.payload.tagIds])).toEqual([
      ["transaction.create", ["tag-trip"]],
      ["transaction.update", ["tag-trip", "tag-work"]],
    ])
  })

  it("sends a write queued before entries had tags without tagIds, so the entry keeps its own", async () => {
    const { transactions, dependencies, cache, state, collections, sent } = harness()
    await cache.put(entry("t-1", { tagIds: ["tag-trip"] }))
    state.online = false
    const queuedBeforeTags: TransactionPayload = {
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
      payload: queuedBeforeTags,
      version: 1,
    })
    const [shown] = await dependencies.fetchList(groupId)
    state.online = true
    await collections.flush()

    expect(shown).toMatchObject({ memo: "Espresso", tagIds: ["tag-trip"] })
    expect(sent).toHaveLength(1)
    expect("parts" in sent[0].payload).toBe(false)
    expect("tagIds" in sent[0].payload).toBe(false)
  })

  it("is sent after a tag created offline, and waits for the person while that tag is refused", async () => {
    const { dependencies, tags, state, collections, sent } = harness()
    state.online = false
    await dependencies.create({ ...typed, tagIds: ["tag-new"] })
    await tags.outbox.submit({
      kind: "create",
      entityId: "tag-new",
      payload: { groupId, name: "Trip", color: "#b91c1c" },
    })
    state.online = true
    state.server = (call) => {
      if (call.name === "tag.create") throw refused("TAG_NAME_TAKEN")
      return { transaction: entry(String(call.payload.id)) }
    }
    sent.length = 0

    await collections.flush()

    expect(sent.map((call) => [call.name, call.payload.id])).toEqual([["tag.create", "tag-new"]])
    expect(collections.waiting().map((w) => [w.collection, w.entityId, w.onPerson])).toEqual([
      ["transactions", "t-new", true],
    ])
  })

  it("loses a tag that will never exist, says which entries lost it, and sends them without it", async () => {
    const { dependencies, tags, state, collections, sent, removed } = harness()
    state.online = false
    await tags.outbox.submit({
      kind: "create",
      entityId: "tag-new",
      payload: { groupId, name: "Trip", color: "#b91c1c" },
    })
    await dependencies.create({ ...typed, tagIds: ["tag-new", "tag-kept"] })

    expect(await tags.outbox.withdraw("tag-new")).toBe(true)
    state.online = true
    sent.length = 0
    await collections.flush()

    expect(removed.map((event) => event.children)).toEqual([[{
      collection: "transactions",
      entityId: "t-new",
    }]])
    expect(sent.map((call) => [call.name, call.payload.tagIds])).toEqual([
      ["transaction.create", ["tag-kept"]],
    ])
  })
})

describe("an offline edit of an entry naming a tag the device does not hold yet", () => {
  /**
   * Edits entry `t-1` with `tagIds` on a device whose copy holds `stored` as `t-1` (none: the entry
   * is not in the copy) and the tags `held`, and answers the tag ids the server was sent.
   */
  async function sentTagIds(
    tagIds: string[] | undefined,
    stored: string[] | undefined,
    held: string[] = [],
  ): Promise<unknown> {
    const changes = createMemoryChangesCopy()
    const copy = deviceCopy({
      copy: changes,
      fetch: () => Promise.reject(new TypeError("Failed to fetch")),
    })
    await changes.replace(groupId, {
      notes: [],
      tags: held.map(tag),
      transactions: stored === undefined ? [] : [entry("t-1", { tagIds: stored })],
      transfers: [],
      recurring_rules: [],
    }, 1)
    const { dependencies, sent } = harness(copy.transactions)
    await dependencies.update({
      ...typed,
      id: "t-1",
      // The store always names the tags; the queue also takes an update that names none.
      tagIds: tagIds as string[],
      version: 1,
    })
    const update = sent.find((call) => call.name === "transaction.update")
    if (!update) throw new Error("the update was not sent")
    return update.payload.tagIds
  }

  it("names no tags when the edit names none", async () => {
    expect(await sentTagIds(undefined, ["x"])).toBeUndefined()
  })

  it("sends the picked tags as they are when the copy hides none", async () => {
    expect(await sentTagIds(["a"], ["a"], ["a"])).toEqual(["a"])
  })

  it("keeps a tag the device does not hold yet next to the picked ones", async () => {
    expect(await sentTagIds(["a"], ["a", "x"], ["a"])).toEqual(["a", "x"])
  })

  it("keeps a tag the device does not hold yet when every shown tag was taken off", async () => {
    expect(await sentTagIds([], ["a", "x"], ["a"])).toEqual(["x"])
  })

  it("names a kept tag once when the edit already names it", async () => {
    expect(await sentTagIds(["a", "x"], ["a", "x"], ["a"])).toEqual(["a", "x"])
  })

  it("sends the picked tags as they are for an entry the copy does not hold", async () => {
    expect(await sentTagIds(["a"], undefined, ["a"])).toEqual(["a"])
  })

  it("keeps the picked tags, and drops a hidden one, when an entry would go over its tag limit", async () => {
    const picked = Array.from({ length: TRANSACTION_TAG_MAX }, (_, i) => `t-${i}`)
    expect(await sentTagIds(picked, [...picked, "x"], picked)).toEqual(picked)
  })
})

describe("one entry read by id, offline", () => {
  /** A device whose copy holds `rows`, with no connection. */
  async function offline(...rows: TransactionItem[]) {
    const run = harness()
    for (const row of rows) await run.cache.put(row)
    run.state.online = false
    const edit = (id: string) => run.dependencies.update({ ...typed, id, memo: "New", version: 1 })
    const remove = async (id: string) => {
      await run.dependencies.delete({ groupId, id, version: 1 })
      return run.transactions.outbox.entries().find((queued) => queued.entityId === id)?.payload
    }
    return { ...run, edit, remove }
  }
  const missing = "The transaction is not in the local store"

  it("gives the stored row when nothing is queued", async () => {
    const { remove } = await offline(entry("t-1"))

    expect(await remove("t-1")).toMatchObject({ accountId: "a-usd", amount: 450, memo: "Coffee" })
  })

  it("gives the stored row with the queued edit applied", async () => {
    const { edit } = await offline(entry("t-1"))

    expect((await edit("t-1")).transaction).toMatchObject({ memo: "New", version: 1 })
  })

  it("gives nothing for a row with a queued delete", async () => {
    const { edit, remove } = await offline(entry("t-1"))
    await remove("t-1")

    await expect(edit("t-1")).rejects.toThrow(missing)
  })

  it("gives the queued create of an entry the copy does not hold, at version 0", async () => {
    const { dependencies } = await offline()

    const { transaction } = await dependencies.create(typed)

    expect(transaction).toMatchObject({ id: "t-new", version: 0 })
  })

  it("gives nothing when only another entry's create is queued", async () => {
    const { dependencies, edit } = await offline()
    await dependencies.create(typed)

    await expect(edit("t-1")).rejects.toThrow(missing)
  })

  it("gives nothing for an unknown id, and a delete of it queues empty fields", async () => {
    const { edit, remove } = await offline()

    await expect(edit("t-1")).rejects.toThrow(missing)
    expect(await remove("t-2")).toMatchObject({ accountId: "", amount: 0, memo: "", date: "" })
  })

  it("gives nothing for a row the copy holds in another household", async () => {
    const { edit } = await offline(entry("t-1", { groupId: "g-2" }))

    await expect(edit("t-1")).rejects.toThrow(missing)
  })

  it("reads no whole kind to create, edit, delete or undo", async () => {
    const memory = createMemoryChangesCopy()
    const reads: string[] = []
    const copy = deviceCopy({
      copy: { ...memory, read: (kind, group) => (reads.push(kind), memory.read(kind, group)) },
      fetch: () => Promise.reject(new TypeError("Failed to fetch")),
    })
    await memory.replace(groupId, {
      notes: [],
      tags: [tag("a")],
      transactions: [entry("t-1")],
      transfers: [],
      recurring_rules: [],
    }, 1)
    const { dependencies, state, restored } = harness(copy.transactions)

    await dependencies.create({ ...typed, tagIds: ["a"] })
    state.online = false
    await dependencies.update({ ...typed, id: "t-1", tagIds: ["a"], version: 1 })
    await dependencies.delete({ groupId, id: "t-1", version: 1 })
    await dependencies.restore({ groupId, id: "t-1" })

    expect(restored).toEqual([])
    expect(reads).toEqual([])
  })
})
