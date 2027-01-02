import type { OutboxEntry } from "@spy4x/realtime/outbox"
import type { TransactionKind } from "@domain/transactions"
import type { TransactionItem } from "../state/transactions.ts"
import { databasePrefix } from "./notes-cache.ts"
import { type AggregateCache, createMemoryCache } from "./aggregate-cache.ts"
import { byDate } from "../state/transaction-order.ts"

/** What the person entered in a queued entry write: the outbox's payload. */
export interface TransactionPayload {
  groupId: string
  accountId: string
  categoryId: string
  kind: TransactionKind
  /** What was paid, positive, in `currency`'s smallest unit. */
  amount: number
  currency: string
  /**
   * What moved in the account, positive, when the person stated it (a manual rate); `null` keeps
   * the stored amount when unchanged (also how pre-deploy queued writes encode an omitted field).
   */
  accountAmount: number | null
  /**
   * Set on an update that explicitly clears the manual rate so the server converts at the date's
   * rate. Separate from `accountAmount: null` so pre-deploy queued updates stay omitted.
   */
  clearAccountAmount?: true
  memo: string
  date: string
  /**
   * The whole set of the entry's tags. Missing on a write queued before entries had tags: the
   * create then carries none and the update keeps the entry's own.
   */
  tagIds?: string[]
  /** The split, positive; `[]` on an update removes it, and missing leaves the stored one. */
  parts?: { categoryId: string; amount: number }[]
  /**
   * The account's currency when the write was queued. It stays on the device: the row a queued
   * entry shows as needs it to tell a converted entry from one in the account's own currency.
   */
  accountCurrency: string
}

/** One queued entry write, as the outbox from `@spy4x/realtime/outbox` keeps it. */
export type TransactionEntry = OutboxEntry<TransactionPayload, TransactionItem>

/** The entries the server sent, kept on this device; `read` gives a group's, latest date first. */
export interface TransactionsCache extends AggregateCache<TransactionItem> {
  /** The tags the stored entry names that `read` leaves out, as `NotesCache`'s. */
  hiddenTagIds(groupId: string, transactionId: string): Promise<string[]>
}

/** A memory cache that reads a group as the entries list is ordered, for entries and transfers. */
export function createDatedMemoryCache<
  Item extends { id: string; groupId: string; date: string; createdAt: string },
>(): AggregateCache<Item> {
  const cache = createMemoryCache<Item>()
  return { ...cache, read: async (groupId) => (await cache.read(groupId)).sort(byDate) }
}

/** A `TransactionsCache` in memory: the queue without an IndexedDB copy, and the tests. */
export const createMemoryTransactionsCache = (): TransactionsCache => ({
  ...createDatedMemoryCache<TransactionItem>(),
  // It holds no tags and leaves none out of a read.
  hiddenTagIds: () => Promise.resolve([]),
})

/** The name of the queue database of one user's entries. */
export function transactionsQueueDatabase(userId: number): string {
  return `${databasePrefix(userId)}:transactions-outbox`
}
