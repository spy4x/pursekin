import type postgres from "postgres"
import { ACCOUNT_RESTORE_DAYS } from "@domain/accounts"

/** What one purge run did. */
export interface PurgeAccountsResult {
  /** Accounts removed for good. */
  removed: number
}

/**
 * Removes for good every account deleted more than {@link ACCOUNT_RESTORE_DAYS} days before `now`.
 * Its audit rows stay. An account deleted exactly on the boundary stays until the next run.
 *
 * An account that an entry or a transfer still names, live or deleted, stays too: undoing an import
 * deletes the accounts it created while its entries can still be restored. The foreign keys refuse
 * such a delete, and one refusal would stop the cleanup of every household. The account goes in a
 * later run, once nothing names it.
 *
 * `now` is a parameter so a test sets the clock. The worker passes the current time.
 */
export async function purgeDeletedAccounts(
  sql: postgres.Sql,
  now: Date = new Date(),
): Promise<PurgeAccountsResult> {
  const removed = await sql`
    DELETE FROM accounts
    WHERE deleted_at < ${now}::timestamptz - make_interval(days => ${ACCOUNT_RESTORE_DAYS})
      AND NOT EXISTS (SELECT 1 FROM transactions WHERE transactions.account_id = accounts.id)
      AND NOT EXISTS (
        SELECT 1 FROM transfers
        WHERE transfers.from_account_id = accounts.id OR transfers.to_account_id = accounts.id
      )
    RETURNING id
  `
  return { removed: removed.length }
}
