import type postgres from "postgres"
import { CATEGORY_ALIAS_MAX, parentsFirst, parseCategoryAliases } from "@domain/categories"
import type { CategoryKind } from "@domain/categories"
import type { MovableAggregate, MoveAllContext } from "@server/groups/movable.ts"
import { fold } from "@spy4x/platform/universal/text"
import { assertHouseholdCategoryRoom } from "./category-room.ts"

/** Every column that names a category by its id. Each belongs to a row that moved already. */
const REFERENCES = [
  ["transactions", "category_id"],
  ["transaction_parts", "category_id"],
  ["recurring_rules", "category_id"],
  ["budgets", "category_id"],
  ["budget_moves", "from_category_id"],
  ["budget_moves", "to_category_id"],
  ["payee_memory", "category_id"],
] as const

interface StoredCategory {
  id: string
  name: string
  kind: CategoryKind
  parentId: string | null
  archived: boolean
  aliases: string[]
}

/** Each category of the source household that the target has too, with the target's. */
export interface EqualCategory {
  ours: StoredCategory
  theirs: StoredCategory
}

/**
 * The source's categories that the target has too: the same name, compared folded as siblings are
 * (D3), of the same kind, and under parents that are equal themselves or both at the top level.
 * Archived ones count on both sides. Siblings never share a name, so no two of the source's equal
 * one of the target's.
 */
export async function equalCategories(
  transaction: postgres.TransactionSql,
  { fromGroupId, toGroupId }: Pick<MoveAllContext, "fromGroupId" | "toGroupId">,
): Promise<EqualCategory[]> {
  const read = (groupId: string) =>
    transaction<StoredCategory[]>`
      SELECT id, name, kind, parent_id, archived_at IS NOT NULL AS archived, aliases
      FROM categories WHERE group_id = ${groupId}
    `
  const place = (category: StoredCategory, parentId: string | null) =>
    JSON.stringify([parentId, category.kind, fold(category.name)])
  const target = new Map(
    (await read(toGroupId)).map((category) => [place(category, category.parentId), category]),
  )
  const equal = new Map<string, EqualCategory>()
  for (const ours of parentsFirst(await read(fromGroupId))) {
    const parentId = ours.parentId && equal.get(ours.parentId)?.theirs.id
    if (parentId === undefined) continue
    const theirs = target.get(place(ours, parentId))
    if (theirs) equal.set(ours.id, { ours, theirs })
  }
  return [...equal.values()]
}

/**
 * Joins each category of the source household that the target has too ({@link equalCategories}) to
 * the target's, in the move's transaction, and returns how many it joined. Whatever named the
 * source's category names the target's, and the source's row goes. The target's name, icon and
 * colour stay; it takes over the source's aliases while there is room, and it is in use when either
 * was, which counts against the target's caps as an unarchive does.
 *
 * It runs after every row that names a category and after the source's other categories moved, and
 * before the imports: one still waiting to be saved holds category ids in its options and choices.
 */
export async function mergeEqualCategoryRows(
  transaction: postgres.TransactionSql,
  context: Pick<
    MoveAllContext,
    "fromGroupId" | "toGroupId" | "actorId" | "changeSequence" | "allowances" | "targetRole"
  >,
): Promise<number> {
  const equal = await equalCategories(transaction, context)
  if (equal.length === 0) return 0
  const ours = equal.map((pair) => pair.ours.id)
  const theirs = equal.map((pair) => pair.theirs.id)
  for (const [table, column] of REFERENCES) {
    await transaction`
      UPDATE ${transaction(table)} SET ${transaction(column)} = pairs.theirs
      FROM unnest(${ours}::uuid[], ${theirs}::uuid[]) AS pairs(ours, theirs)
      WHERE ${transaction(table)}.${transaction(column)} = pairs.ours
    `
  }
  await renameInWaitingImports(transaction, context.fromGroupId, equal)
  await transaction`DELETE FROM categories WHERE id = ANY(${ours}::uuid[])`
  let revived = false
  for (const pair of equal) {
    const revive = pair.theirs.archived && !pair.ours.archived
    const aliases = parseCategoryAliases([...pair.theirs.aliases, ...pair.ours.aliases])
      .slice(0, CATEGORY_ALIAS_MAX)
    if (!revive && aliases.length === pair.theirs.aliases.length) continue
    revived ||= revive
    await transaction`
      UPDATE categories
      SET archived_at = ${revive ? null : transaction`archived_at`},
          aliases = ${aliases}::text[],
          version = version + 1,
          updated_by_user_id = ${context.actorId},
          updated_at = CURRENT_TIMESTAMP,
          change_sequence = ${context.changeSequence}::bigint
      WHERE id = ${pair.theirs.id}
    `
  }
  if (revived) await assertHouseholdCategoryRoom(transaction, context)
  return equal.length
}

/** Puts the target's category ids into the source's imports that are not saved yet. */
async function renameInWaitingImports(
  transaction: postgres.TransactionSql,
  groupId: string,
  equal: readonly EqualCategory[],
): Promise<void> {
  const imports = await transaction<{ id: string; options: string; choices: string }[]>`
    SELECT id, options::text AS options, choices::text AS choices FROM imports
    WHERE group_id = ${groupId} AND committed_at IS NULL
      AND (options IS NOT NULL OR choices IS NOT NULL)
  `
  const theirs = new Map(equal.map((pair) => [pair.ours.id, pair.theirs.id]))
  const renamed = (json: string | null) =>
    json?.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, (id) => theirs.get(id) ?? id) ??
      null
  for (const { id, options, choices } of imports) {
    await transaction`
      UPDATE imports
      SET options = ${renamed(options)}::text::jsonb, choices = ${renamed(choices)}::text::jsonb
      WHERE id = ${id}
    `
  }
}

/** Equal categories in "move all of a group's data". See {@link mergeEqualCategoryRows}. */
export const categoryMergeMovable: MovableAggregate = {
  kind: "categoriesMerged",
  moveAll: (transaction, context) => mergeEqualCategoryRows(transaction, context),
}
