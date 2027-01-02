import type postgres from "postgres"
import { BudgetMethod } from "@domain/budgets"
import { equalCategories } from "@server/categories/category-merge.ts"
import type { MovableAggregate, MoveAllContext } from "@server/groups/movable.ts"

/**
 * Makes room for the source's budget rows in the categories the target has too
 * (`equalCategories`), in the move's transaction, and returns in how many of them both households
 * had a limit for the same month. There the target's limit stays; in every other month the one
 * household's limit does.
 *
 * In a month of limits, a category's limit is its latest row at or before it, so a source row goes
 * when the target has a limit from an earlier month, and a target row that removes its limit takes
 * the source's, if that still runs. In a month the target budgets with envelopes, a row counts for
 * its own month only. The source's rows that stay move next, with `budget-movable.ts`, so this runs
 * before it.
 */
export async function makeRoomForBudgetRows(
  transaction: postgres.TransactionSql,
  context: Pick<MoveAllContext, "fromGroupId" | "toGroupId" | "actorId" | "changeSequence">,
): Promise<number> {
  const equal = await equalCategories(transaction, context)
  if (equal.length === 0) return 0
  const limitAt = (side: "ours" | "theirs") =>
    transaction`
      SELECT earlier.month, earlier.amount, earlier.currency FROM budgets AS earlier
      WHERE earlier.category_id = pairs.${transaction(side)}
        AND (earlier.month = budgets.month OR earlier.month < budgets.month AND method.carries)
      ORDER BY earlier.month DESC LIMIT 1
    `
  // Each step reads the rows as they were before the statement.
  const [{ kept }] = await transaction<{ kept: number }[]>`
    WITH months AS (
      SELECT budgets.id, pairs.ours AS category_id,
        budgets.category_id = pairs.ours AS is_ours,
        ours.amount AS our_amount, ours.currency AS our_currency, theirs.amount AS their_amount,
        theirs.month = budgets.month AS their_month
      FROM unnest(
        ${equal.map((pair) => pair.ours.id)}::uuid[],
        ${equal.map((pair) => pair.theirs.id)}::uuid[]
      ) AS pairs(ours, theirs)
      JOIN budgets ON budgets.category_id IN (pairs.ours, pairs.theirs)
      CROSS JOIN LATERAL (
        SELECT COALESCE((
          SELECT budget_methods.method FROM budget_methods
          WHERE budget_methods.group_id = ${context.toGroupId}
            AND budget_methods.month <= budgets.month
          ORDER BY budget_methods.month DESC LIMIT 1
        ), ${BudgetMethod.LIMITS}) = ${BudgetMethod.LIMITS} AS carries
      ) AS method
      LEFT JOIN LATERAL (${limitAt("ours")}) AS ours ON true
      LEFT JOIN LATERAL (${limitAt("theirs")}) AS theirs ON true
    ), dropped AS (
      DELETE FROM budgets USING months
      WHERE budgets.id = months.id AND months.is_ours
        AND (months.their_month OR months.their_amount IS NOT NULL)
    ), filled AS (
      UPDATE budgets
      SET amount = months.our_amount,
          currency = months.our_currency,
          version = version + 1,
          updated_by_user_id = ${context.actorId},
          updated_at = CURRENT_TIMESTAMP,
          change_sequence = ${context.changeSequence}::bigint
      FROM months
      WHERE budgets.id = months.id AND NOT months.is_ours
        AND budgets.amount IS NULL AND months.our_amount IS NOT NULL
    )
    SELECT count(DISTINCT category_id)::int AS kept FROM months
    WHERE our_amount IS NOT NULL AND their_amount IS NOT NULL
  `
  return kept
}

/** Limits both households had in "move all of a group's data". See {@link makeRoomForBudgetRows}. */
export const budgetMergeMovable: MovableAggregate = {
  kind: "limitsKept",
  moveAll: (transaction, context) => makeRoomForBudgetRows(transaction, context),
}
