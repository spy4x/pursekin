import { type GoalExportEntry, goalExportProblems, parseGoalExportEntry } from "@domain/goals"
import { portable } from "@server/groups/portable.ts"
import { amountCell } from "@server/money/spreadsheet-amount.ts"
import type { CsvDecimal } from "@spy4x/platform/universal/csv"
import { uuidV7 } from "@spy4x/platform/universal/uuid"

/** A row of `goals.csv`: what a person reads, in their words. */
interface GoalSpreadsheetRow {
  name: string
  target: CsvDecimal | string
  saved: CsvDecimal | string
  currency: string
  targetDate: string
  reached: string
}

/**
 * Savings goals in a household's export file: every live goal with its name, target and saved
 * amounts, currency, target date and when it was written. Deleted goals stay behind. A goal names
 * no other entity, so it can be written in any order. On import each goal gets a new id and the
 * importer as its author. A file holds at most `GOAL_MAX_PER_GROUP` goals, the household's own cap,
 * so the whole list goes in one statement, and so does `goals.csv`: the live goals in the goals
 * screen's order, both amounts in the goal's currency, and whether saved has met the target.
 */
export const goalPortable = portable<GoalExportEntry, GoalSpreadsheetRow>({
  kind: `goals`,
  one: `goal`,
  other: `goals`,
  parse: parseGoalExportEntry,
  check: goalExportProblems,
  async *read(sql, groupId) {
    const rows = await sql<
      (Omit<GoalExportEntry, `targetAmount` | `savedAmount`> & {
        targetAmount: string
        savedAmount: string
      })[]
    >`
      SELECT id, name, target_amount::text AS target_amount, saved_amount::text AS saved_amount,
        currency, to_char(target_date, 'YYYY-MM-DD') AS target_date, created_at, updated_at
      FROM goals WHERE group_id = ${groupId} AND deleted_at IS NULL
      ORDER BY created_at, id
    `
    yield rows.map((row) => ({
      ...row,
      targetAmount: Number(row.targetAmount),
      savedAmount: Number(row.savedAmount),
    }))
  },
  csv: {
    columns: [
      { key: `name`, header: `GoalSpreadsheet.name` },
      { key: `target`, header: `GoalSpreadsheet.target` },
      { key: `saved`, header: `GoalSpreadsheet.saved` },
      { key: `currency`, header: `GoalSpreadsheet.currency` },
      { key: `targetDate`, header: `GoalSpreadsheet.targetDate` },
      { key: `reached`, header: `GoalSpreadsheet.reached` },
    ],
    async *read(sql, groupId, { t }) {
      const rows = await sql<
        {
          name: string
          targetAmount: string
          savedAmount: string
          currency: string
          targetDate: string | null
          reached: boolean
        }[]
      >`
        SELECT name, target_amount::text AS target_amount, saved_amount::text AS saved_amount,
          currency, to_char(target_date, 'YYYY-MM-DD') AS target_date,
          saved_amount >= target_amount AS reached
        FROM goals WHERE group_id = ${groupId} AND deleted_at IS NULL
        ORDER BY created_at, id
      `
      yield rows.map((row) => ({
        name: row.name,
        target: amountCell(row.targetAmount, row.currency),
        saved: amountCell(row.savedAmount, row.currency),
        currency: row.currency,
        targetDate: row.targetDate ?? ``,
        reached: t(row.reached ? `GroupSpreadsheets.yes` : `GroupSpreadsheets.no`),
      }))
    },
  },
  async write(sql, goals, context) {
    const ids = new Map<string, string>()
    if (goals.length === 0) return ids
    const rows = goals.map((goal) => {
      const id = uuidV7()
      ids.set(goal.id, id)
      return {
        id,
        group_id: context.groupId,
        name: goal.name,
        target_amount: goal.targetAmount,
        saved_amount: goal.savedAmount,
        currency: goal.currency,
        target_date: goal.targetDate,
        version: 1,
        change_sequence: context.changeSequence,
        created_by_user_id: context.actorId,
        updated_by_user_id: context.actorId,
        created_at: goal.createdAt,
        updated_at: goal.updatedAt,
      }
    })
    await sql`INSERT INTO goals ${sql(rows)}`
    return ids
  },
})
