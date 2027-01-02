import type { OutboxEntry } from "@spy4x/realtime/outbox"
import type { TransferItem } from "../state/transfers.ts"
import { databasePrefix } from "./notes-cache.ts"
import type { AggregateCache } from "./aggregate-cache.ts"
import { createDatedMemoryCache } from "./transactions-cache.ts"

/** What the person entered in a queued transfer write: the outbox's payload. */
export interface TransferPayload {
  groupId: string
  fromAccountId: string
  toAccountId: string
  /** What left the from account, above zero, in its currency's smallest unit. */
  sentAmount: number
  /**
   * What arrived, when the person stated it (across currencies); `null` keeps the stored amount
   * when unchanged (also how pre-deploy queued writes encode an omitted field).
   */
  receivedAmount: number | null
  /**
   * Set on an update that explicitly clears the manual rate so the server converts at the date's
   * rate. Separate from `receivedAmount: null` so pre-deploy queued updates stay omitted.
   */
  clearReceivedAmount?: true
  memo: string
  date: string
  /**
   * The two accounts' currencies when the write was queued. They stay on the device: the row a
   * queued transfer shows as needs them to tell a converted transfer from one in one currency.
   */
  fromCurrency: string
  toCurrency: string
}

/** One queued transfer write, as the outbox from `@spy4x/realtime/outbox` keeps it. */
export type TransferEntry = OutboxEntry<TransferPayload, TransferItem>

/** The transfers the server sent, kept on this device; `read` gives a group's, latest date first. */
export type TransfersCache = AggregateCache<TransferItem>

/** A `TransfersCache` in memory: the queue sent without a layer keeps no copy on the device. */
export const createMemoryTransfersCache = (): TransfersCache =>
  createDatedMemoryCache<TransferItem>()

/** The name of the queue database of one user's transfers. */
export function transfersQueueDatabase(userId: number): string {
  return `${databasePrefix(userId)}:transfers-outbox`
}
