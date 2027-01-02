import type postgres from "postgres"
import { accountMoves } from "@server/accounts/account-movable.ts"
import type { MovableAggregate, MoveAllContext } from "@server/groups/movable.ts"

/**
 * Moves the positions of every account the move takes ({@link accountMoves}) into the target, in the
 * move's transaction, and returns how many live positions moved. Each keeps its id, its fields and
 * its author; a live one's version grows by one and it is stamped with the target's change. A
 * deleted position moves with its account, untouched, as its account's rows do. The positions of an
 * account that stays behind stay with it.
 *
 * Positions and accounts move in separate statements, so this one defers the positions' account
 * key to the move's commit (`account_positions_account_fkey`). It must run before the accounts
 * move, since it finds the accounts in the source household. No cap is checked: a position stays on
 * its own account, which keeps its live count, and the account cap is the accounts' own check.
 */
export async function moveAllPositionRows(
  transaction: postgres.TransactionSql,
  context: Pick<MoveAllContext, "fromGroupId" | "toGroupId" | "actorId" | "changeSequence">,
): Promise<number> {
  await transaction`SET CONSTRAINTS account_positions_account_fkey DEFERRED`
  const moved = await transaction<{ live: boolean }[]>`
    UPDATE account_positions
    SET group_id = ${context.toGroupId},
        version = CASE WHEN deleted_at IS NULL THEN version + 1 ELSE version END,
        updated_by_user_id = CASE
          WHEN deleted_at IS NULL THEN ${context.actorId}::int ELSE updated_by_user_id END,
        updated_at = CASE WHEN deleted_at IS NULL THEN CURRENT_TIMESTAMP ELSE updated_at END,
        change_sequence = CASE
          WHEN deleted_at IS NULL THEN ${context.changeSequence}::bigint ELSE change_sequence END
    WHERE group_id = ${context.fromGroupId}
      AND account_id IN (
        SELECT id FROM accounts
        WHERE group_id = ${context.fromGroupId} AND ${accountMoves(transaction)}
      )
    RETURNING deleted_at IS NULL AS live
  `
  return moved.filter((row) => row.live).length
}

/** Investment positions in "move all of a group's data". See {@link moveAllPositionRows}. */
export const positionMovable: MovableAggregate = {
  kind: "positions",
  moveAll: (transaction, context) => moveAllPositionRows(transaction, context),
}
