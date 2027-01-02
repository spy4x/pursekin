import type postgres from "postgres"
import type { MovableAggregate, MoveAllContext } from "@server/groups/movable.ts"
import { equalCategories, mergeEqualCategoryRows } from "./category-merge.ts"
import { assertHouseholdCategoryRoom } from "./category-room.ts"

/**
 * Moves the categories of the source household that the target lacks, archived ones included, in
 * the move's transaction, and returns how many moved. Each keeps its id and its history; its
 * version grows by one and it is stamped with the target's change. Parents and children move in one
 * statement, so the foreign key on `(group_id, parent_id)` sees them arrive together. A child of a
 * category the target has too goes under the target's.
 *
 * The ones the target has too stay for `category-merge.ts`, which runs next. The target's caps,
 * Pursekin's own and its plan's `maxCategories`, count its live categories after the move; a move
 * that passes one is refused whole.
 */
export async function moveAllCategoryRows(
  transaction: postgres.TransactionSql,
  context: Pick<
    MoveAllContext,
    "fromGroupId" | "toGroupId" | "actorId" | "changeSequence" | "allowances" | "targetRole"
  >,
): Promise<number> {
  const equal = await equalCategories(transaction, context)
  const ours = equal.map((pair) => pair.ours.id)
  const theirs = equal.map((pair) => pair.theirs.id)
  const moved = await transaction`
    UPDATE categories
    SET group_id = ${context.toGroupId},
        parent_id = COALESCE(
          (
            SELECT pairs.theirs FROM unnest(${ours}::uuid[], ${theirs}::uuid[]) AS pairs(ours, theirs)
            WHERE pairs.ours = categories.parent_id
          ),
          parent_id
        ),
        version = version + 1,
        updated_by_user_id = ${context.actorId},
        updated_at = CURRENT_TIMESTAMP,
        change_sequence = ${context.changeSequence}::bigint
    WHERE group_id = ${context.fromGroupId} AND id <> ALL(${ours}::uuid[])
  `
  if (moved.count > 0) await assertHouseholdCategoryRoom(transaction, context)
  return moved.count
}

/** Categories in "move all of a group's data". See {@link moveAllCategoryRows}. */
export const categoryMovable: MovableAggregate = {
  kind: "categories",
  moveAll: (transaction, context) => moveAllCategoryRows(transaction, context),
}

/** Equal categories in "move all of a group's data". See {@link mergeEqualCategoryRows}. */
export const categoryMergeMovable: MovableAggregate = {
  kind: "categoriesMerged",
  moveAll: (transaction, context) => mergeEqualCategoryRows(transaction, context),
}
