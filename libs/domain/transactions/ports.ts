import { type Transaction, TransactionKind } from "./transaction.ts"
import { type TransactionFields } from "./fields.ts"
import {
  type TransactionListFilters,
  type TransactionListPage,
  type TransactionListResult,
  type TransactionWriteResult,
} from "./commands.ts"
import { type Ledger } from "./ledger.ts"

interface TransactionInputBase {
  groupId: string
  id: string
  requestId?: string
}

/**
 * The household's plan cap on entries, as the entitlement gate read it; `null` is no cap. The write
 * counts again under the household's lock, so two requests cannot both take the last slot.
 */
interface TransactionAllowance {
  allowance: number | null
}

/**
 * `convert: false` for a write made with an API token: the server then looks up no rate, and an
 * amount in another currency than the account's must state the account amount ({@link
 * deriveAmounts}). Left out, the server converts.
 */
interface TransactionConversion {
  convert?: boolean
}

export interface TransactionCreateInput
  extends TransactionInputBase, TransactionFields, TransactionAllowance, TransactionConversion {}

export interface TransactionUpdateInput
  extends TransactionInputBase, TransactionFields, TransactionConversion {
  expectedVersion: number
}

export interface TransactionDeleteInput extends TransactionInputBase {
  expectedVersion: number
}

export interface TransactionRestoreInput extends TransactionInputBase, TransactionAllowance {
  /**
   * The household's plan cap on accounts, `null` for none: the restore also brings back a deleted
   * account that the entry names, as undoing an import leaves one.
   */
  accountAllowance: number | null
}

/**
 * Where entries are kept. Every write checks the actor's role again on the locked membership row
 * (`lockActorRole`), reads the account and category inside the household under that lock, derives
 * the stored amounts ({@link deriveAmounts}) and records one change on the group in its own
 * transaction. Every id is looked up inside its group, so another household's entry is
 * `TRANSACTION_NOT_FOUND`, the same as one that does not exist.
 */
export interface TransactionRepository {
  /** A live entry of the group; `null` for a deleted one or another group's. */
  get(groupId: string, id: string): Promise<Transaction | null>
  /**
   * A page of the group's live entries matching `filters`, ordered by date and then id, both
   * descending, starting after `page.after`. `nextPageKey` is set only when another entry follows.
   */
  list(
    groupId: string,
    filters: TransactionListFilters,
    page: TransactionListPage,
  ): Promise<TransactionListResult>
  /**
   * The household's deleted entries, the latest deleted first, at most `limit`. The worker purges
   * an entry {@link TRANSACTION_RESTORE_DAYS} days after its delete, so every one listed can be
   * restored.
   */
  listDeleted(groupId: string, limit: number): Promise<Transaction[]>
  /** How many live entries the household holds; the plan's `maxTransactions` adds transfers. */
  count(groupId: string): Promise<number>
  /** The household's time zone, the one its days are cut in (R14). */
  timeZoneOf(groupId: string): Promise<string | null>
  /** The date of the household's oldest live entry, or `null` when it has none. */
  firstDate(groupId: string): Promise<string | null>
  /** `userId`'s newest live entry of `kind` in the household, or `null`. */
  latest(groupId: string, userId: number, kind: TransactionKind): Promise<Transaction | null>
  /**
   * Throws `ID_ALREADY_EXISTS` when the id holds a different entry, the refusals of
   * {@link assertEntryReferences} and {@link deriveAmounts}, and a `PlanError` when the plan's
   * `allowance` is used up. A retry of a create that landed is answered with its entry.
   */
  create(input: TransactionCreateInput, actorId: number): Promise<TransactionWriteResult>
  /** Throws `TRANSACTION_NOT_FOUND`, {@link TransactionVersionConflictError} or a create's refusals. */
  update(input: TransactionUpdateInput, actorId: number): Promise<Transaction>
  /** Throws `TRANSACTION_NOT_FOUND` or {@link TransactionVersionConflictError}. */
  delete(input: TransactionDeleteInput, actorId: number): Promise<Transaction>
  /**
   * Brings back the entry, and its account when that is deleted. Throws `TRANSACTION_NOT_FOUND` for
   * an entry that is not deleted, a `PlanError`, or an account restore's refusals.
   */
  restore(input: TransactionRestoreInput, actorId: number): Promise<Transaction>
  /** The household's {@link Ledger} for `from` to `to`, both included, in `currency`. */
  ledger(groupId: string, currency: string, from: string, to: string): Promise<Ledger>
  /**
   * One {@link Ledger} per calendar month from `from` to `to` (the first and the last day of whole
   * months), in `currency`, from one read: {@link summarizeLedgerMonths}.
   */
  ledgerMonths(groupId: string, currency: string, from: string, to: string): Promise<Ledger[]>
  /**
   * One {@link Ledger} per day from `from` to `to`, in `currency`, from one read:
   * {@link summarizeLedgerDays}.
   */
  ledgerDays(groupId: string, currency: string, from: string, to: string): Promise<Ledger[]>
}
