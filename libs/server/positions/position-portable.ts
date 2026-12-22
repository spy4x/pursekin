import { GROUP_IMPORT_PROBLEMS_MAX, GroupImportError } from "@domain/groups"
import {
  normalizeQuantity,
  parsePositionExportEntry,
  type PositionExportEntry,
  positionExportProblems,
  positionReferenceProblems,
} from "@domain/positions"
import { portable } from "@server/groups/portable.ts"
import { amountCell } from "@server/money/spreadsheet-amount.ts"
import type { CsvDecimal } from "@spy4x/platform/universal/csv"
import { uuidV7 } from "@spy4x/platform/universal/uuid"

/** Rows one read or one write statement holds: well under Postgres's 65,535 parameters a write. */
const PAGE = 1_000

/** A row of `positions.csv`: what a person reads, in their words. */
interface PositionSpreadsheetRow {
  account: string
  ticker: string
  exchange: string
  quantity: string
  currency: string
  averageCost: CsvDecimal | string
}

/**
 * Investment positions in a household's export file: every live position of a live account, with
 * its ticker, exchange, quantity (exact text, no trailing zeros), currency, average cost and
 * dates. Deleted positions, and those of a deleted account, stay behind. On import each position
 * gets a new id and names the new id of its account, which the registry writes before it; a
 * position whose account the file lacks, a holding twice, or an account past
 * `POSITION_MAX_PER_ACCOUNT` refuses the whole import. Positions have no plan cap. An account holds
 * at most `POSITION_MAX_PER_ACCOUNT` positions, so the file's size is that times the accounts a
 * household may have. Both the file and `positions.csv` read in keyset pages after the last id;
 * the spreadsheet has the account's name, and the average cost as an amount in the currency.
 */
export const positionPortable = portable<PositionExportEntry, PositionSpreadsheetRow>({
  kind: `positions`,
  one: `position`,
  other: `positions`,
  parse: parsePositionExportEntry,
  check: positionExportProblems,
  async *read(sql, groupId) {
    let after: string | null = null
    while (true) {
      const rows: (Omit<PositionExportEntry, `averageCost`> & { averageCost: string | null })[] =
        await sql`
          SELECT positions.id, positions.account_id, positions.ticker, positions.exchange,
            positions.quantity::text AS quantity, positions.currency,
            positions.average_cost::text AS average_cost, positions.created_at,
            positions.updated_at
          FROM account_positions AS positions
          JOIN accounts ON accounts.group_id = positions.group_id
            AND accounts.id = positions.account_id AND accounts.deleted_at IS NULL
          WHERE positions.group_id = ${groupId} AND positions.deleted_at IS NULL
            AND (${after}::uuid IS NULL OR positions.id > ${after}::uuid)
          ORDER BY positions.id
          LIMIT ${PAGE}
        `
      if (rows.length > 0) {
        yield rows.map((row) => ({
          ...row,
          quantity: normalizeQuantity(row.quantity),
          averageCost: row.averageCost === null ? null : Number(row.averageCost),
        }))
      }
      if (rows.length < PAGE) return
      after = rows[rows.length - 1].id
    }
  },
  csv: {
    columns: [
      { key: `account`, header: `PositionSpreadsheet.account` },
      { key: `ticker`, header: `PositionSpreadsheet.ticker` },
      { key: `exchange`, header: `PositionSpreadsheet.exchange` },
      { key: `quantity`, header: `PositionSpreadsheet.quantity` },
      { key: `currency`, header: `PositionSpreadsheet.currency` },
      { key: `averageCost`, header: `PositionSpreadsheet.averageCost` },
    ],
    async *read(sql, groupId) {
      let after: string | null = null
      while (true) {
        const rows: {
          id: string
          account: string
          ticker: string
          exchange: string | null
          quantity: string
          currency: string
          averageCost: string | null
        }[] = await sql`
          SELECT positions.id, accounts.name AS account, positions.ticker, positions.exchange,
            positions.quantity::text AS quantity, positions.currency,
            positions.average_cost::text AS average_cost
          FROM account_positions AS positions
          JOIN accounts ON accounts.group_id = positions.group_id
            AND accounts.id = positions.account_id AND accounts.deleted_at IS NULL
          WHERE positions.group_id = ${groupId} AND positions.deleted_at IS NULL
            AND (${after}::uuid IS NULL OR positions.id > ${after}::uuid)
          ORDER BY positions.id
          LIMIT ${PAGE}
        `
        if (rows.length > 0) {
          yield rows.map((row) => ({
            account: row.account,
            ticker: row.ticker,
            exchange: row.exchange ?? ``,
            quantity: normalizeQuantity(row.quantity),
            currency: row.currency,
            averageCost: amountCell(row.averageCost, row.currency),
          }))
        }
        if (rows.length < PAGE) return
        after = rows[rows.length - 1].id
      }
    },
  },
  async write(sql, positions, context) {
    const ids = new Map<string, string>()
    if (positions.length === 0) return ids
    const newAccount = (fileId: string) => context.newIdOf(`accounts`, fileId)
    const problems = positionReferenceProblems(positions, {
      account: (fileId) => newAccount(fileId) !== undefined,
    })
    if (problems.length > 0) {
      throw new GroupImportError(
        problems.slice(0, GROUP_IMPORT_PROBLEMS_MAX).map(({ index, problem, issue }) => ({
          kind: `invalid`,
          where: `Position ${index + 1}`,
          problem,
          place: { part: `positions`, index: index + 1 },
          issue,
        })),
        problems.length,
      )
    }
    const rows = positions.map((position) => {
      const id = uuidV7()
      ids.set(position.id, id)
      return {
        id,
        group_id: context.groupId,
        account_id: newAccount(position.accountId)!,
        ticker: position.ticker,
        exchange: position.exchange,
        quantity: position.quantity,
        currency: position.currency,
        average_cost: position.averageCost,
        version: 1,
        change_sequence: context.changeSequence,
        created_by_user_id: context.actorId,
        updated_by_user_id: context.actorId,
        created_at: position.createdAt,
        updated_at: position.updatedAt,
      }
    })
    for (let start = 0; start < rows.length; start += PAGE) {
      await sql`INSERT INTO account_positions ${sql(rows.slice(start, start + PAGE))}`
    }
    return ids
  },
})
