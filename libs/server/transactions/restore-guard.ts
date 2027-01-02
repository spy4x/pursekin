import type postgres from "postgres"
import { TransactionError } from "@domain/transactions"

/**
 * Locks a deleted transaction row and refuses to restore it while the statement transfer that
 * replaced it is still live (or, for legacy rows without `replaced_by_transfer_id`, while a live
 * transfer from `replaced_by_import_id` matches the entry's account and signed amount).
 *
 * Returns the row's `accountId` when the entry may be restored.
 */
export async function lockRestorableTransaction(
  transaction: postgres.TransactionSql,
  groupId: string,
  id: string,
): Promise<string> {
  const [existing] = await transaction<{
    accountId: string
    accountAmount: string
    replacedByImportId: string | null
    replacedByTransferId: string | null
  }[]>`
    SELECT account_id::text AS "accountId", account_amount::text AS "accountAmount",
      replaced_by_import_id::text AS "replacedByImportId",
      replaced_by_transfer_id::text AS "replacedByTransferId"
    FROM transactions
    WHERE id = ${id} AND group_id = ${groupId} AND deleted_at IS NOT NULL
    FOR UPDATE
  `
  if (!existing) throw new TransactionError("TRANSACTION_NOT_FOUND", "Transaction not found")
  if (existing.replacedByTransferId !== null) {
    const [liveTransfer] = await transaction<{ id: string }[]>`
      SELECT id FROM transfers
      WHERE id = ${existing.replacedByTransferId} AND group_id = ${groupId}
        AND deleted_at IS NULL
    `
    if (liveTransfer) {
      throw new TransactionError(
        "REPLACED_BY_TRANSFER",
        "This entry was replaced by a transfer; delete the transfer or undo the import first",
      )
    }
  } else if (existing.replacedByImportId !== null) {
    const amount = BigInt(existing.accountAmount)
    const [legacyTransfer] = amount < 0n
      ? await transaction<{ id: string }[]>`
        SELECT id FROM transfers
        WHERE group_id = ${groupId}
          AND import_batch_id = ${existing.replacedByImportId}
          AND deleted_at IS NULL
          AND from_account_id = ${existing.accountId}
          AND sent_amount = ${(-amount).toString()}::bigint
        LIMIT 1
      `
      : await transaction<{ id: string }[]>`
        SELECT id FROM transfers
        WHERE group_id = ${groupId}
          AND import_batch_id = ${existing.replacedByImportId}
          AND deleted_at IS NULL
          AND to_account_id = ${existing.accountId}
          AND received_amount = ${amount.toString()}::bigint
        LIMIT 1
      `
    if (legacyTransfer) {
      throw new TransactionError(
        "REPLACED_BY_TRANSFER",
        "This entry was replaced by a transfer; delete the transfer or undo the import first",
      )
    }
  }
  return existing.accountId
}
