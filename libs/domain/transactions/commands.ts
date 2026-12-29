import { type } from "arktype"
import { type Command, type Query } from "@spy4x/platform/cqrs"
import { type Actor } from "@domain/identity"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { type Transaction, TransactionKind } from "./transaction.ts"
import { calendarDate } from "./schemas.ts"
import { type TransactionFields } from "./fields.ts"
import { type Ledger } from "./ledger.ts"

/** What every command carries besides its own fields. */
interface TransactionCommandBase {
  actor: Actor
  groupId: string
  id: string
  /** The request this came from. */
  requestId?: string
  /** Makes a retry of this command safe; see the idempotency middleware on the command bus. */
  idempotencyKey?: string
}

/** A create or an update as parsed: the date may still be left for the server to fill. */
export interface TransactionRequestFields extends Omit<TransactionFields, "date" | "memo"> {
  memo?: string
  date?: string
}

export interface TransactionCreatePayload
  extends TransactionCommandBase, TransactionRequestFields {}

export interface TransactionWriteResult {
  transaction: Transaction
  /** `false` when the same entry was already created by an earlier try of the same request. */
  created: boolean
}

export class TransactionCreateCommand
  implements Command<TransactionCreatePayload, TransactionWriteResult> {
  __resultType?: TransactionWriteResult
  /** The household's plan cap on entries (`maxTransactions`), set by the entitlement gate. */
  allowance?: number | null
  constructor(public data: TransactionCreatePayload) {}
}

export interface TransactionUpdatePayload extends TransactionCommandBase, TransactionFields {
  /** The version the person edited; an entry at any other version is not changed. */
  version: number
}

export class TransactionUpdateCommand
  implements Command<TransactionUpdatePayload, { transaction: Transaction }> {
  __resultType?: { transaction: Transaction }
  constructor(public data: TransactionUpdatePayload) {}
}

export interface TransactionDeletePayload extends TransactionCommandBase {
  version: number
}

/** Moves an entry to the trash for {@link TRANSACTION_RESTORE_DAYS} days. */
export class TransactionDeleteCommand
  implements Command<TransactionDeletePayload, { transaction: Transaction }> {
  __resultType?: { transaction: Transaction }
  constructor(public data: TransactionDeletePayload) {}
}

export type TransactionRestorePayload = TransactionCommandBase

/** Brings a deleted entry back; it counts against the household's plan again. */
export class TransactionRestoreCommand
  implements Command<TransactionRestorePayload, { transaction: Transaction }> {
  __resultType?: { transaction: Transaction }
  /** The household's plan cap on entries (`maxTransactions`), set by the entitlement gate. */
  allowance?: number | null
  /** Every cap of the household's plan, set by the gate: a restore may bring back an account too. */
  allowances?: Readonly<Record<string, number | null>>
  constructor(public data: TransactionRestorePayload) {}
}

export interface TransactionGetPayload {
  actor: Actor
  groupId: string
  id: string
}

export class TransactionGetQuery
  implements Query<TransactionGetPayload, { transaction: Transaction }> {
  __resultType?: { transaction: Transaction }
  constructor(public data: TransactionGetPayload) {}
}

/** Where a page of entries starts: after this `date` and `id`, newest first. */
export interface TransactionListPageKey {
  date: string
  id: string
}

/** The page key a list cursor carries: a calendar date and a UUID, nothing else. */
export const transactionListPageKeySchema = type({
  date: calendarDate,
  id: UUID_PATTERN,
  "+": "reject",
})

/** Which live entries a list holds. Every field left out matches every entry. */
export interface TransactionListFilters {
  /** The first calendar date listed, `YYYY-MM-DD`, included. */
  from?: string
  /** The last calendar date listed, `YYYY-MM-DD`, included. */
  to?: string
  accountId?: string
  categoryId?: string
  kind?: TransactionKind
}

export interface TransactionListPage {
  /** At most {@link TRANSACTION_LIST_MAX}; a repository clamps a larger one. */
  limit: number
  after?: TransactionListPageKey
}

export interface TransactionListResult {
  transactions: Transaction[]
  nextPageKey: TransactionListPageKey | null
}

export interface TransactionListPayload {
  actor: Actor
  groupId: string
  filters: TransactionListFilters
  page: TransactionListPage
}

/** The largest page of entries one read returns. */
export const TRANSACTION_LIST_MAX = 100

/**
 * A page of the household's live entries that match the filters, the newest date first and then
 * the larger id, so entries of one day keep the order they were made in, newest first. Every
 * member reads it; a stranger is told the household does not exist, and a period that ends before
 * it starts is `INVALID_REQUEST`.
 */
export class TransactionListQuery implements Query<TransactionListPayload, TransactionListResult> {
  __resultType?: TransactionListResult
  constructor(public data: TransactionListPayload) {}
}

export interface TransactionListDeletedPayload {
  actor: Actor
  groupId: string
}

/**
 * The household's deleted entries that can still be restored, the latest deleted first, at most
 * {@link TRANSACTION_DELETED_LIST_MAX}.
 */
export class TransactionListDeletedQuery
  implements Query<TransactionListDeletedPayload, { transactions: Transaction[] }> {
  __resultType?: { transactions: Transaction[] }
  constructor(public data: TransactionListDeletedPayload) {}
}

export interface TransactionLedgerPayload {
  actor: Actor
  groupId: string
  from: string
  to: string
}

export class TransactionLedgerQuery implements Query<TransactionLedgerPayload, { ledger: Ledger }> {
  __resultType?: { ledger: Ledger }
  constructor(public data: TransactionLedgerPayload) {}
}

export interface TransactionLatestPayload {
  actor: Actor
  groupId: string
  kind: TransactionKind
}

/**
 * The actor's own newest live entry of `kind` in the household, or `null`: what a new entry's
 * defaults follow ({@link entryDefaults}). Every member reads it; a stranger is told the household
 * does not exist.
 */
export class TransactionLatestQuery
  implements Query<TransactionLatestPayload, { transaction: Transaction | null }> {
  __resultType?: { transaction: Transaction | null }
  constructor(public data: TransactionLatestPayload) {}
}
