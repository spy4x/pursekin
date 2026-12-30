import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import type { CallPort } from "@spy4x/realtime/calls"
import { createCollections } from "@spy4x/realtime/collections"
import { createMemoryOutboxStore } from "@spy4x/realtime/outbox"
import { CategoryKind } from "@domain/categories"
import { TransactionKind } from "@domain/transactions"
import {
  createTransactionsStore,
  TRANSACTION_MESSAGES,
  type TransactionItem,
  type TransactionsDependencies,
} from "../state/transactions.ts"
import {
  createTransfersStore,
  TRANSFER_MESSAGES,
  type TransferItem,
  type TransfersDependencies,
} from "../state/transfers.ts"
import type { TagItem } from "../state/tags.ts"
import { deviceCopy } from "./device-copy.ts"
import { createChangesServer, createMemoryChangesCopy } from "./memory-changes.ts"
import type { TagPayload } from "./tags-cache.ts"
import { tagsCollection } from "./tags-collection.ts"
import type { TransactionPayload } from "./transactions-cache.ts"
import { offlineTransactions, transactionsCollection } from "./transactions-collection.ts"
import type { TransferPayload } from "./transfers-cache.ts"
import { offlineTransfers, transfersCollection } from "./transfers-collection.ts"

const groupId = "g-1"
const stamps = {
  groupId,
  changeSequence: "1",
  createdByUserId: 1,
  updatedByUserId: 1,
  createdAt: "2026-10-02T00:00:00.000Z",
  updatedAt: "2026-10-02T00:00:00.000Z",
  deletedAt: null,
}
const currencies: Record<string, string> = { "a-eur": "EUR", "a-usd": "USD", "a-cash": "EUR" }
const accountCurrency = (id: string) => currencies[id]
const references = { accountCurrency, categoryKind: () => CategoryKind.EXPENSE }

const entryTyped = {
  kind: TransactionKind.EXPENSE,
  amount: 450,
  currency: "EUR",
  accountAmount: null,
  accountId: "a-eur",
  categoryId: "c-food",
  date: "2026-10-02",
  memo: "Coffee",
  tagIds: [],
  parts: [],
}
const transferTyped = {
  fromAccountId: "a-eur",
  toAccountId: "a-cash",
  sentAmount: 1000,
  receivedAmount: null,
  date: "2026-10-02",
  memo: "Cash",
}

type Row = TransactionItem | TransferItem
type Sent = Record<string, unknown>

/** What the server computes on a write: the signs, and the amounts it converts at its own rate. */
function computed(kind: string, sent: Sent): Sent {
  if (kind === "transfer") {
    const across = accountCurrency(sent.fromAccountId as string) !==
      accountCurrency(sent.toAccountId as string)
    const sentAmount = sent.sentAmount as number
    return {
      receivedAmount: sent.receivedAmount ?? (across ? sentAmount * 2 : sentAmount),
      converted: across && sent.receivedAmount === undefined,
    }
  }
  const sign = sent.kind === TransactionKind.EXPENSE ? -1 : 1
  const across = sent.currency !== accountCurrency(sent.accountId as string)
  const amount = sent.amount as number
  return {
    amount: sign * amount,
    accountAmount: sign * ((sent.accountAmount as number) ?? (across ? amount * 2 : amount)),
    converted: across && sent.accountAmount === undefined,
    tagIds: sent.tagIds ?? [],
    parts: [],
  }
}

/**
 * A server that keeps versioned entries and transfers and refuses writes as the API does, and one
 * device of user 1 over it with the offline layer: `net.up` is whether the server is reachable.
 */
function device(held: { transactions?: TransactionItem[]; transfers?: TransferItem[] } = {}) {
  const server = createChangesServer(held)
  const net = { up: true }

  function answer(name: string, payload: Sent): unknown {
    const [kind, verb] = name.split(".")
    const table = kind === "transaction" ? "transactions" : "transfers"
    const rows: Row[] = server[table]
    const keep = (next: Row[]) => server[table] = next as TransactionItem[] & TransferItem[]
    const { id, version } = payload as { id: string; version?: number }
    const current = rows.find((row) => row.id === id)
    if (verb === "create") {
      const row = {
        ...stamps,
        ...payload,
        ...computed(kind, payload),
        version: 1,
      } as unknown as Row
      keep([...rows, row])
      return { [kind]: row }
    }
    if (verb !== "get" && !(Number(version) >= 1)) {
      throw new RealtimeRequestError("bad_request", "version must be at least 1")
    }
    if (!current) {
      const code = `${kind.toUpperCase()}_NOT_FOUND`
      throw new RealtimeRequestError("not_found", "Not found", { code })
    }
    if (verb === "get") return { [kind]: current }
    if (current.version !== version) {
      throw new RealtimeRequestError("conflict", "Changed", { code: "VERSION_CONFLICT" })
    }
    const next = verb === "delete" ? {} : { ...payload, ...computed(kind, payload) }
    const row = { ...current, ...next, version: current.version + 1 } as Row
    keep(rows.flatMap((each) => each.id !== id ? [each] : verb === "delete" ? [] : [row]))
    return { [kind]: row }
  }

  const calls: CallPort = {
    command: (name, payload) => Promise.resolve().then(() => answer(name, payload as Sent)),
    query: (name, payload) => Promise.resolve().then(() => answer(name, payload as Sent)),
  }
  const copy = deviceCopy({
    copy: createMemoryChangesCopy(),
    fetch: (group, after) =>
      net.up
        ? Promise.resolve(server.answer(group, after))
        : Promise.reject(new TypeError("Failed to fetch")),
  })
  const tagDefinition = tagsCollection({
    userId: 1,
    cache: copy.tags,
    store: createMemoryOutboxStore<TagPayload, TagItem>(),
  })
  const entryDefinition = transactionsCollection({
    userId: 1,
    cache: copy.transactions,
    store: createMemoryOutboxStore<TransactionPayload, TransactionItem>(),
  })
  const transferDefinition = transfersCollection({
    userId: 1,
    cache: copy.transfers,
    store: createMemoryOutboxStore<TransferPayload, TransferItem>(),
  })
  const collections = createCollections({
    collections: [tagDefinition, entryDefinition, transferDefinition],
    calls,
    canSend: () => net.up,
    now: () => "2026-10-03T00:00:00.000Z",
  })
  const layer = {
    copy,
    transactionsCache: copy.transactions,
    transactions: collections.get(entryDefinition),
    transfersCache: copy.transfers,
    transfers: collections.get(transferDefinition),
  }

  let ids = 0
  const write = <T>(name: string) => (input: object) =>
    calls.command(name, input as Sent) as Promise<T>
  const online = {
    fetchDeleted: () => Promise.resolve([]),
    restore: () => Promise.reject(new Error("the test restores nothing")),
    newId: () => `id-${++ids}`,
  }
  const transactions = offlineTransactions({
    ...online,
    fetchList: () => Promise.resolve(server.transactions),
    create: write("transaction.create"),
    update: write("transaction.update"),
    delete: write("transaction.delete"),
  } as TransactionsDependencies, () => layer)
  const transfers = offlineTransfers(
    {
      ...online,
      fetchList: () => Promise.resolve(server.transfers),
      create: write("transfer.create"),
      update: write("transfer.update"),
      delete: write("transfer.delete"),
    } as TransfersDependencies,
    () => layer,
    accountCurrency,
  )
  return {
    server,
    calls,
    net,
    layer,
    transactions,
    transfers,
    /** The server is reachable again and the queue has been sent. */
    async reconnect() {
      net.up = true
      await layer.transactions.outbox.flush()
      await layer.transfers.outbox.flush()
    },
    /** Another person changes every row, which this device has not read. */
    others() {
      const theirs = <T extends Row>(row: T) => ({
        ...row,
        memo: "Theirs",
        version: row.version + 1,
      })
      server.transactions = server.transactions.map(theirs)
      server.transfers = server.transfers.map(theirs)
    },
  }
}

const savedEntry: TransactionItem = {
  ...stamps,
  ...entryTyped,
  id: "t",
  accountId: "a-eur",
  categoryId: "c-food",
  amount: -450,
  accountAmount: -450,
  converted: false,
  version: 1,
}
const foreignEntry: TransactionItem = {
  ...savedEntry,
  currency: "USD",
  accountAmount: -900,
  converted: true,
}
const savedTransfer: TransferItem = {
  ...stamps,
  ...transferTyped,
  id: "x",
  receivedAmount: 1000,
  converted: false,
  version: 1,
}

/** An entry created offline, its form still open on it. */
async function entryCreatedOffline(typed = entryTyped) {
  const dev = device()
  const store = createTransactionsStore(dev.transactions, references)
  await store.open(groupId)
  dev.net.up = false
  store.startCreate(typed)
  const { id } = (await store.save())!
  return { dev, store, id }
}

/** A saved entry edited offline, its form still open on it. */
async function entryEditedOffline(saved = savedEntry, change = { amount: 450 }) {
  const dev = device({ transactions: [saved] })
  const store = createTransactionsStore(dev.transactions, references)
  await store.open(groupId)
  dev.net.up = false
  store.startEdit(saved.id)
  store.change({ ...change, memo: "First" })
  await store.save()
  return { dev, store, id: saved.id }
}

async function transferCreatedOffline() {
  const dev = device()
  const store = createTransfersStore(dev.transfers, references)
  await store.open(groupId)
  dev.net.up = false
  store.startCreate(transferTyped)
  const { id } = (await store.save())!
  return { dev, store, id }
}

async function transferEditedOffline() {
  const dev = device({ transfers: [savedTransfer] })
  const store = createTransfersStore(dev.transfers, references)
  await store.open(groupId)
  dev.net.up = false
  store.startEdit(savedTransfer.id)
  store.change({ memo: "First" })
  await store.save()
  return { dev, store, id: savedTransfer.id }
}

describe("saving an entry after its offline write was sent", () => {
  const origins = [
    ["created offline", () => entryCreatedOffline()],
    ["edited offline", () => entryEditedOffline()],
    [
      "created offline in a foreign currency",
      () => entryCreatedOffline({ ...entryTyped, currency: "USD" }),
    ],
    [
      "edited offline in a foreign currency",
      () => entryEditedOffline(foreignEntry, { amount: 500 }),
    ],
  ] as const
  for (const [origin, setUp] of origins) {
    it(`saves what was typed into an entry ${origin}`, async () => {
      const { dev, store } = await setUp()
      store.change({ memo: "Later" })
      await dev.reconnect()

      expect((await store.save())?.memo).toBe("Later")
      expect(dev.server.transactions.map((row) => row.memo)).toEqual(["Later"])
    })

    it(`deletes an entry ${origin}`, async () => {
      const { dev, store, id } = await setUp()
      await dev.reconnect()

      expect(await store.remove(id)).toBe(true)
      expect(dev.server.transactions).toEqual([])
    })
  }

  it("shows the conflict when another person changed the entry", async () => {
    const { dev, store } = await entryCreatedOffline()
    store.change({ memo: "Mine" })
    await dev.reconnect()
    dev.others()
    await store.refresh()

    expect(await store.save()).toBeNull()
    expect(store.formErrors.value.form).toBe(TRANSACTION_MESSAGES.conflict)
    expect(dev.server.transactions.map((row) => row.memo)).toEqual(["Theirs"])
  })

  // The device has pulled the other person's row, but the list still shows this person's.
  it("refuses to delete an entry that another person changed", async () => {
    const { dev, store, id } = await entryCreatedOffline()
    await dev.reconnect()
    dev.others()
    await dev.layer.copy.pull(groupId)

    expect(await store.remove(id)).toBe(false)
    expect(store.listError.value).toBe(TRANSACTION_MESSAGES.conflict)
    expect(dev.server.transactions.map((row) => row.memo)).toEqual(["Theirs"])
  })

  it("answers the sent row only once no write of the entry waits", async () => {
    const { dev, id } = await entryEditedOffline()
    expect(await dev.transactions.readSent?.(groupId, id)).toBeUndefined()
    await dev.reconnect()

    expect((await dev.transactions.readSent?.(groupId, id))?.version).toBe(2)
  })
})

describe("saving a transfer after its offline write was sent", () => {
  const origins = [["created", transferCreatedOffline], ["edited", transferEditedOffline]] as const
  for (const [origin, setUp] of origins) {
    it(`saves what was typed into a transfer ${origin} offline`, async () => {
      const { dev, store } = await setUp()
      store.change({ memo: "Later" })
      await dev.reconnect()

      expect((await store.save())?.memo).toBe("Later")
      expect(dev.server.transfers.map((row) => row.memo)).toEqual(["Later"])
    })

    it(`deletes a transfer ${origin} offline`, async () => {
      const { dev, store, id } = await setUp()
      await dev.reconnect()

      expect(await store.remove(id)).toBe(true)
      expect(dev.server.transfers).toEqual([])
    })
  }

  it("shows the conflict when another person changed the transfer", async () => {
    const { dev, store } = await transferCreatedOffline()
    store.change({ memo: "Mine" })
    await dev.reconnect()
    dev.others()
    await store.refresh()

    expect(await store.save()).toBeNull()
    expect(store.formErrors.value.form).toBe(TRANSFER_MESSAGES.conflict)
    expect(dev.server.transfers.map((row) => row.memo)).toEqual(["Theirs"])
  })

  it("refuses to delete a transfer that another person changed", async () => {
    const { dev, store, id } = await transferCreatedOffline()
    await dev.reconnect()
    dev.others()
    await dev.layer.copy.pull(groupId)

    expect(await store.remove(id)).toBe(false)
    expect(store.listError.value).toBe(TRANSFER_MESSAGES.conflict)
    expect(dev.server.transfers.map((row) => row.memo)).toEqual(["Theirs"])
  })

  it("answers the sent row only once no write of the transfer waits", async () => {
    const { dev, id } = await transferEditedOffline()
    expect(await dev.transfers.readSent?.(groupId, id)).toBeUndefined()
    await dev.reconnect()

    expect((await dev.transfers.readSent?.(groupId, id))?.version).toBe(2)
  })
})

describe("deleting a row the server refuses to delete while its offline edit is queued", () => {
  const kinds = [
    {
      kind: "entry",
      async open() {
        const { dev, store, id } = await entryEditedOffline()
        return {
          dev,
          store,
          id,
          messages: TRANSACTION_MESSAGES,
          outbox: dev.layer.transactions.outbox,
          listed: () => store.transactions.value.map((row) => row.memo),
        }
      },
    },
    {
      kind: "transfer",
      async open() {
        const { dev, store, id } = await transferEditedOffline()
        return {
          dev,
          store,
          id,
          messages: TRANSFER_MESSAGES,
          outbox: dev.layer.transfers.outbox,
          listed: () => store.transfers.value.map((row) => row.memo),
        }
      },
    },
  ]

  for (const { kind, open } of kinds) {
    it(`keeps a changed ${kind} visible for resolution without offering Undo`, async () => {
      const { dev, store, id, messages, outbox, listed } = await open()
      dev.others()
      dev.net.up = true

      expect(await store.remove(id)).toBe(false)
      expect(store.listError.value).toBe(messages.conflict)
      expect(store.undo.value).toBeNull()
      expect(listed()).toEqual(["Theirs"])
      expect(outbox.entries()[0]).toMatchObject({ kind: "delete", status: "conflict" })
      await outbox.useTheirs(outbox.entries()[0])
      await store.refresh()
      expect(listed()).toEqual(["Theirs"])
    })

    it(`says the ${kind} is gone when it disappeared while checking a refused delete`, async () => {
      const { dev, store, id, messages, outbox } = await open()
      dev.others()
      dev.net.up = true
      dev.calls.query = () => Promise.resolve({})

      expect(await store.remove(id)).toBe(false)
      expect(store.listError.value).toBe(messages.gone)
      expect(store.undo.value).toBeNull()
      expect(outbox.entries()[0].conflict?.reason).toBe("gone")
    })

    it(`reports a rejected ${kind} delete without claiming it changed`, async () => {
      const { dev, store, id, messages, outbox, listed } = await open()
      dev.net.up = true
      dev.calls.command = () => Promise.reject(new RealtimeRequestError("forbidden", "Denied"))

      expect(await store.remove(id)).toBe(false)
      expect(store.listError.value).toBe(messages.delete)
      expect(store.undo.value).toBeNull()
      expect(listed()).toEqual(["First"])
      expect(outbox.entries()[0].conflict?.message).toBe("Denied")
    })
  }
})
