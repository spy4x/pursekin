import type postgres from "postgres"
import type { MovableAggregate, MoveAllContext } from "@server/groups/movable.ts"

/**
 * Moves the source household's saved statement formats into the target in the move's transaction
 * and returns how many moved. Each keeps its id, its header key, its profile and its author. A
 * header the target already saved keeps the target's format: the source's row for it is dropped,
 * since the source is emptied and one household keeps one format per header.
 */
export async function moveAllStatementFormatRows(
  transaction: postgres.TransactionSql,
  context: Pick<MoveAllContext, "fromGroupId" | "toGroupId">,
): Promise<number> {
  const { fromGroupId, toGroupId } = context
  await transaction`
    DELETE FROM statement_formats AS source
    USING statement_formats AS target
    WHERE source.group_id = ${fromGroupId} AND target.group_id = ${toGroupId}
      AND target.header_key = source.header_key
  `
  const moved = await transaction`
    UPDATE statement_formats SET group_id = ${toGroupId} WHERE group_id = ${fromGroupId}
  `
  return moved.count
}

/**
 * Saved statement formats in "move all of a group's data". See
 * {@link moveAllStatementFormatRows}.
 */
export const statementFormatMovable: MovableAggregate = {
  kind: "statementFormats",
  moveAll: (transaction, context) => moveAllStatementFormatRows(transaction, context),
}
