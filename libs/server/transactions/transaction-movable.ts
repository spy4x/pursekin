import type postgres from "postgres"
import { assertRoomFor } from "@domain/billing"
import { groupAttachmentUsage } from "@server/attachments/postgres-attachment-repository.ts"
import { attachmentKinds } from "@server/attachments/registry.ts"
import type { MovableAggregate, MoveAllContext } from "@server/groups/movable.ts"
import { NOTES_ON } from "@server/notes/setup.ts"
import { assertRoomForPlanTransactions } from "./plan-count.ts"

/**
 * Moves every entry of the source household into the target, deleted ones included, in the move's
 * transaction, and returns how many moved. Each keeps its id, its amounts, its currency, its
 * conversion flag and its history; its version grows by one and it is stamped with the target's
 * change.
 *
 * An entry goes wherever its account and category go. The accounts' move takes every account an
 * entry names, also a deleted one, as undoing an import leaves; the categories' move takes all of
 * them. A deleted entry moves too, as it would otherwise name an account in the other household,
 * and stays restorable there for the rest of its days.
 *
 * Entries, accounts and categories move in separate statements, so this one defers the entries'
 * account and category keys to the move's commit (migration `2026_12_16_0009`) and must run before
 * the accounts and categories move. The target's plan cap, `maxTransactions`, counts its live
 * entries and live transfers together after the move ({@link assertRoomForPlanTransactions}); a
 * move that passes it is refused whole with `PLAN_LIMIT_REACHED`. Receipts travel with their
 * entries, so a move that takes any also checks the target's `maxAttachments` and
 * `storageBytes`, over every kind's files.
 */
export async function moveAllTransactionRows(
  transaction: postgres.TransactionSql,
  context: Pick<
    MoveAllContext,
    "fromGroupId" | "toGroupId" | "actorId" | "changeSequence" | "allowances" | "targetRole"
  >,
): Promise<number> {
  const { fromGroupId, toGroupId } = context
  await transaction`
    SET CONSTRAINTS transactions_account_fkey, transactions_category_fkey,
      transaction_parts_category_fkey DEFERRED
  `
  const [receipt] = await transaction`
    SELECT 1 FROM transaction_attachments a
    JOIN transactions t ON t.id = a.transaction_id
    WHERE t.group_id = ${fromGroupId}
    LIMIT 1
  `
  await transaction`UPDATE transaction_parts SET group_id = ${toGroupId} WHERE group_id = ${fromGroupId}`
  const moved = await transaction<{ live: boolean }[]>`
    UPDATE transactions
    SET group_id = ${toGroupId},
        version = version + 1,
        updated_by_user_id = ${context.actorId},
        updated_at = CURRENT_TIMESTAMP,
        change_sequence = ${context.changeSequence}::bigint
    WHERE group_id = ${fromGroupId}
    RETURNING deleted_at IS NULL AS live
  `
  if (moved.some((row) => row.live)) await assertRoomForPlanTransactions(transaction, context)
  if (receipt) await assertRoomForFiles(transaction, context)
  return moved.length
}

/** Refuses the move when the target's files, the moved receipts included, pass a cap. */
async function assertRoomForFiles(
  transaction: postgres.TransactionSql,
  { toGroupId, allowances, targetRole }: Pick<
    MoveAllContext,
    "toGroupId" | "allowances" | "targetRole"
  >,
): Promise<void> {
  const usage = await groupAttachmentUsage(transaction, attachmentKinds(NOTES_ON), toGroupId)
  assertRoomFor("maxAttachments", allowances.maxAttachments ?? null, usage.files - 1, targetRole)
  assertRoomFor("storageBytes", allowances.storageBytes ?? null, usage.bytes - 1, targetRole)
}

/** Entries in "move all of a group's data". See {@link moveAllTransactionRows}. */
export const transactionMovable: MovableAggregate = {
  kind: "transactions",
  moveAll: (transaction, context) => moveAllTransactionRows(transaction, context),
}
