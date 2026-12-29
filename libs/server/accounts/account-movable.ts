import type postgres from "postgres"
import { ACCOUNT_MAX_PER_GROUP, AccountError } from "@domain/accounts"
import { assertRoomFor } from "@domain/billing"
import type { MovableAggregate, MoveAllContext } from "@server/groups/movable.ts"

/**
 * Which `accounts` rows a move takes: every live one, and a deleted one that an entry or a transfer
 * names, live or deleted. Those rows all move, before the accounts do, and must find their account
 * in the target. Undoing an import leaves such accounts.
 */
export function accountMoves(sql: postgres.Sql | postgres.TransactionSql) {
  return sql`(
    accounts.deleted_at IS NULL
    OR EXISTS (SELECT 1 FROM transactions WHERE transactions.account_id = accounts.id)
    OR EXISTS (
      SELECT 1 FROM transfers
      WHERE transfers.from_account_id = accounts.id OR transfers.to_account_id = accounts.id
    )
  )`
}

/**
 * Moves the source household's accounts that {@link accountMoves} names into the target, in the
 * move's transaction, and returns how many live ones moved. Each keeps its id, its aliases, its
 * creator and its history; its version grows by one and it is stamped with the target's change. A
 * deleted one stays deleted, and comes back there when an entry or a transfer that names it is
 * restored. Every other deleted account stays behind and goes with the source household.
 *
 * The target keeps its own default: when it has one, the moved accounts arrive without the flag.
 * The target's caps, Pursekin's own (`ACCOUNT_MAX_PER_GROUP`) and its plan's `maxAccounts`, are
 * counted after the move, under the lock on the target that an `account.create` there waits for. A
 * move that would pass one is refused whole, with `ACCOUNT_LIMIT_REACHED` or the plan's
 * `PLAN_LIMIT_REACHED`, and the caller's transaction takes everything back.
 */
export async function moveAllAccountRows(
  transaction: postgres.TransactionSql,
  context: Pick<
    MoveAllContext,
    "fromGroupId" | "toGroupId" | "actorId" | "changeSequence" | "allowances" | "targetRole"
  >,
): Promise<number> {
  const { fromGroupId, toGroupId } = context
  const moved = await transaction<{ live: boolean }[]>`
    UPDATE accounts
    SET group_id = ${toGroupId},
        is_default = is_default AND NOT EXISTS (
          SELECT 1 FROM accounts target WHERE target.group_id = ${toGroupId} AND target.is_default
        ),
        version = version + 1,
        updated_by_user_id = ${context.actorId},
        updated_at = CURRENT_TIMESTAMP,
        change_sequence = ${context.changeSequence}::bigint
    WHERE group_id = ${fromGroupId} AND ${accountMoves(transaction)}
    RETURNING deleted_at IS NULL AS live
  `
  const live = moved.filter((row) => row.live).length
  if (live > 0) {
    const [{ count }] = await transaction<{ count: number }[]>`
      SELECT count(*)::int AS count FROM accounts
      WHERE group_id = ${toGroupId} AND deleted_at IS NULL
    `
    if (count > ACCOUNT_MAX_PER_GROUP) {
      throw new AccountError(
        "ACCOUNT_LIMIT_REACHED",
        `The other household has no room for these accounts: it can hold ${ACCOUNT_MAX_PER_GROUP}`,
      )
    }
    // Every account in the target counts, so the room left is checked as if the last one moved
    // alone: `count - 1` must be below the cap.
    assertRoomFor(
      "maxAccounts",
      context.allowances.maxAccounts ?? null,
      count - 1,
      context.targetRole,
    )
  }
  return live
}

/** Accounts in "move all of a group's data". See {@link moveAllAccountRows}. */
export const accountMovable: MovableAggregate = {
  kind: "accounts",
  moveAll: (transaction, context) => moveAllAccountRows(transaction, context),
}
