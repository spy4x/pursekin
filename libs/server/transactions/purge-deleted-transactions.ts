import type postgres from "postgres"
import { ImportStatus } from "@domain/imports"
import { TRANSACTION_RESTORE_DAYS } from "@domain/transactions"

/** What one purge run did. */
export interface PurgeTransactionsResult {
  /** Entries removed for good. */
  removed: number
}

/**
 * Removes for good every entry deleted more than {@link TRANSACTION_RESTORE_DAYS} days before
 * `now`, except entries replaced by a transfer from a committed import while that transfer is still
 * live (or unlinked legacy rows). An entry deleted exactly on the boundary stays until the next
 * run. The worker runs it before the accounts' purge, since an account's row cannot go while an
 * entry names it.
 *
 * `now` is a parameter so a test sets the clock. The worker passes the current time.
 */
export async function purgeDeletedTransactions(
  sql: postgres.Sql,
  now: Date = new Date(),
): Promise<PurgeTransactionsResult> {
  const removed = await sql`
    DELETE FROM transactions
    WHERE deleted_at < ${now}::timestamptz - make_interval(days => ${TRANSACTION_RESTORE_DAYS})
      AND NOT (
        replaced_by_import_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM imports
          WHERE imports.id = transactions.replaced_by_import_id
            AND imports.status = ${ImportStatus.COMMITTED}
        )
        AND (
          replaced_by_transfer_id IS NULL
          OR EXISTS (
            SELECT 1 FROM transfers
            WHERE transfers.id = transactions.replaced_by_transfer_id
              AND transfers.deleted_at IS NULL
          )
        )
      )
    RETURNING id
  `
  return { removed: removed.length }
}
