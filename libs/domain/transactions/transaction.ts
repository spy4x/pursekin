/** Which way money moved. The numbers are stored, so they never change; transfers come later. */
export enum TransactionKind {
  EXPENSE = 1,
  INCOME = 2,
}

/** The outbox event kinds an entry change is recorded under, on the group's change log. */
export const TRANSACTION_EVENTS = {
  created: "transaction.created",
  updated: "transaction.updated",
  deleted: "transaction.deleted",
  restored: "transaction.restored",
} as const

/** One category's share of a split entry, signed like the entry's own amounts. */
export interface TransactionPart {
  categoryId: string
  /** In the entry's currency; the parts add up to the entry's `amount`. */
  amount: number
  /** In the account's currency; the parts add up to the entry's `accountAmount`. */
  accountAmount: number
}

/** One entry as the API returns it. */
export interface Transaction {
  id: string
  groupId: string
  accountId: string
  categoryId: string
  kind: TransactionKind
  /**
   * What moved in the account, in the account's currency's smallest unit: negative for an expense,
   * positive for an income (R5).
   */
  accountAmount: number
  /** What was paid, in `currency`'s smallest unit, with the same sign as `accountAmount`. */
  amount: number
  /** The currency paid in, an ISO 4217 code or a listed coin; the account's own if not converted. */
  currency: string
  /**
   * `true` when the server filled `accountAmount` from the rate of the entry's date; `false` when
   * the person stated it (a manual rate) or both currencies are the same.
   */
  converted: boolean
  memo: string
  /** The calendar date the money moved, `YYYY-MM-DD`, in the household's time zone (R14). */
  date: string
  /** The ids of the household's tags the entry carries, in id order. Only tags that exist appear. */
  tagIds: string[]
  /**
   * The categories the entry is split across, in position order; empty when it is not split. The
   * first is the entry's own `categoryId`.
   */
  parts: TransactionPart[]
  /** Starts at 1 and grows by one with every change; a change or delete must name it. */
  version: number
  /** The group's change sequence this entry was last written at, as a decimal string (BIGINT). */
  changeSequence: string
  createdByUserId: number | null
  updatedByUserId: number | null
  createdAt: Date
  updatedAt: Date
  /** `null` while live; set while the entry waits in the trash. */
  deletedAt: Date | null
}
