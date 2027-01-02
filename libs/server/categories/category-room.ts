import type postgres from "postgres"
import { assertRoomFor } from "@domain/billing"
import { assertCategoryRoom, CATEGORY_MAX_PER_GROUP, CategoryError } from "@domain/categories"
import type { MoveAllContext } from "@server/groups/movable.ts"

/**
 * Refuses a move that took the target household past its category caps, Pursekin's own or its
 * plan's `maxCategories`. Counted after the write, under the lock on the target that a
 * `category.create` there waits for; the caller's transaction takes everything back.
 */
export async function assertHouseholdCategoryRoom(
  transaction: postgres.TransactionSql,
  context: Pick<MoveAllContext, "toGroupId" | "allowances" | "targetRole">,
): Promise<void> {
  const [{ live, stored }] = await transaction<{ live: number; stored: number }[]>`
    SELECT count(*) FILTER (WHERE archived_at IS NULL)::int AS live, count(*)::int AS stored
    FROM categories WHERE group_id = ${context.toGroupId}
  `
  if (live > CATEGORY_MAX_PER_GROUP) {
    throw new CategoryError(
      "CATEGORY_LIMIT_REACHED",
      `The other household has no room for these categories: it can hold ${CATEGORY_MAX_PER_GROUP}`,
    )
  }
  assertCategoryRoom(live, stored)
  if (live > 0) {
    assertRoomFor(
      "maxCategories",
      context.allowances.maxCategories ?? null,
      live - 1,
      context.targetRole,
    )
  }
}
