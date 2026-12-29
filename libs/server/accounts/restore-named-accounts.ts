import type postgres from "postgres"
import { PostgresAccountRepository } from "./postgres-account-repository.ts"

/**
 * Brings back the deleted ones of `accountIds`, the accounts a restored entry or transfer names, in
 * the restore's own transaction. An account anything names cannot be deleted by hand, but undoing
 * an import deletes the accounts it created together with their entries.
 *
 * Each goes through the account's own restore, so it is looked up inside the household, counts
 * against `ACCOUNT_MAX_PER_GROUP` and the plan's `accountAllowance`, and leaves its audit event. A
 * refusal takes the whole restore back.
 */
export async function restoreNamedAccounts(
  transaction: postgres.TransactionSql,
  input: { groupId: string; accountAllowance: number | null; requestId?: string },
  accountIds: string[],
  actorId: number,
): Promise<void> {
  const { groupId, accountAllowance: allowance, requestId } = input
  const deleted = await transaction<{ id: string }[]>`
    SELECT id FROM accounts
    WHERE group_id = ${groupId} AND id IN ${transaction(accountIds)} AND deleted_at IS NOT NULL
    ORDER BY id
  `
  const accounts = new PostgresAccountRepository(transaction)
  for (const { id } of deleted) {
    await accounts.restore({ groupId, id, allowance, requestId }, actorId)
  }
}
