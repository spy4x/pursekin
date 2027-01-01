import { type } from "arktype"
import { AccountKind } from "@domain/accounts"
import { canWrite } from "@domain/groups"
import { fieldReason, fieldReasons, ImportError, type ImportReason } from "@domain/imports"
import {
  parsePositionRequest,
  POSITION_IMPORT_KIND,
  POSITION_MAX_PER_ACCOUNT,
  PositionError,
  type PositionFields,
  positionFieldsSchema,
} from "@domain/positions"
import {
  type CsvParseError,
  decodeTextFile,
  parseCsv,
  sniffCsv,
} from "@spy4x/platform/universal/csv"
import { isCurrencyCode, parseAmount } from "@spy4x/platform/universal/money"
import { err, ok } from "@spy4x/platform/universal/result"
import { hasUnstorableTextCharacters } from "@spy4x/platform/universal/text"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { cellOf, importKind } from "@server/imports/import-kind.ts"
import { deletePositionRows, insertPositionRows } from "./postgres-position-repository.ts"

/** The most columns a positions file may have. */
export const POSITION_IMPORT_MAX_COLUMNS = 50

/** The longest cell, in characters: far past any ticker, exchange, number or currency. */
const MAX_CELL = 200

/** Header names, lower case, that guess each field's column. */
const HEADER_GUESSES: Record<string, RegExp> = {
  ticker: /^(symbol|ticker|code)$/,
  exchange: /^(exchange|market|listing exchange|venue)$/,
  quantity: /^(quantity|qty|shares|units|position)$/,
  averageCost:
    /^(average cost|avg cost|average price|avg price|avg\. price|cost price|cost basis per share)$/,
  currency: /^(currency|ccy)$/,
}

/** What `readOptions` stores: the account the positions go into and its currency. */
interface PositionOptions {
  accountId: string
  currency: string
}

const optionsSchema = type({ accountId: UUID_PATTERN, "+": `reject` })

/**
 * Pursekin's positions import kind: the holdings of one investment account from a broker's CSV,
 * one position per row (`docs/imports.md`, "The positions kind"). The review leaves out a row the
 * account already holds and a repeat of an earlier row of the file, so a second import of the same
 * file saves nothing; an existing position is never changed, since an update could not be undone.
 * Undo deletes the batch's positions.
 */
export const positionImportKind = importKind<PositionFields>({
  id: POSITION_IMPORT_KIND.id,
  label: `Positions`,
  accept: POSITION_IMPORT_KIND.accept,
  maxBytes: POSITION_IMPORT_KIND.maxBytes,
  fields: [
    { key: `ticker`, label: `Ticker`, required: true },
    { key: `exchange`, label: `Exchange` },
    { key: `quantity`, label: `Quantity`, required: true },
    { key: `averageCost`, label: `Average cost` },
    { key: `currency`, label: `Currency` },
  ],
  canCreate: canWrite,
  read(bytes) {
    const { text } = decodeTextFile(bytes)
    // A binary file named `.csv` decodes to text with NUL bytes, which Postgres cannot store.
    if (hasUnstorableTextCharacters(text)) return err(`The file is not a text file.`)
    const parsed = parseCsv(text, {
      delimiter: sniffCsv(text).delimiter,
      maxRows: POSITION_IMPORT_KIND.maxRows + 1,
      maxColumns: POSITION_IMPORT_MAX_COLUMNS,
      maxFieldLength: MAX_CELL,
    })
    if (!parsed.ok) return err(csvProblem(parsed.error))
    const all = parsed.value
    // Only a first row that names the ticker is a header; any other first row is a position.
    const named = (all[0] ?? []).some((cell) => HEADER_GUESSES.ticker.test(normalHeader(cell)))
    const columns = named ? all[0] : null
    const rows = columns ? all.slice(1) : all
    if (rows.length === 0) return err(`The file has no rows to import.`)
    if (rows.length > POSITION_IMPORT_KIND.maxRows) {
      return err(
        `The file has more than ${POSITION_IMPORT_KIND.maxRows} rows. Split it into smaller files.`,
      )
    }
    return ok({ columns, rows, mapping: guessMapping(columns, rows) })
  },
  check(row, mapping, options) {
    const ticker = cellOf(row, mapping, `ticker`).toUpperCase()
    const quantity = cellOf(row, mapping, `quantity`)
    const currency = cellOf(row, mapping, `currency`).toUpperCase() ||
      (options as PositionOptions).currency
    const cost = cellOf(row, mapping, `averageCost`)
    const problems: ImportReason[] = []
    if (ticker === ``) problems.push(fieldReason(`fieldEmpty`, `ticker`))
    if (quantity === ``) problems.push(fieldReason(`fieldEmpty`, `quantity`))
    let averageCost: number | null = null
    if (cost !== `` && isCurrencyCode(currency)) {
      const amount = parseAmount(plainNumber(cost), currency, { decimal: `.`, group: `` })
      if (amount.ok && amount.value >= 0) averageCost = amount.value
      else problems.push({ code: `amountInvalid`, values: { field: `averageCost`, currency } })
    }
    if (problems.length > 0) return err(problems)
    try {
      return ok(parsePositionRequest(positionFieldsSchema, {
        ticker,
        exchange: cellOf(row, mapping, `exchange`).toUpperCase() || null,
        quantity: plainNumber(quantity),
        currency,
        averageCost,
      }))
    } catch (error) {
      if (error instanceof PositionError) return err(fieldReasons(error.fields ?? {}))
      throw error
    }
  },
  async readOptions(tx, raw, context) {
    const parsed = optionsSchema(raw)
    if (parsed instanceof type.errors) {
      throw new ImportError(`INVALID_REQUEST`, `Choose an investment account`)
    }
    const [account] = await tx<{ currency: string; kind: number; archivedAt: Date | null }[]>`
      SELECT currency, kind, archived_at FROM accounts
      WHERE id = ${parsed.accountId} AND group_id = ${context.groupId} AND deleted_at IS NULL
    `
    if (!account) throw new ImportError(`ITEM_NOT_FOUND`, `Account not found`)
    if (account.kind !== AccountKind.INVESTMENT || account.archivedAt) {
      throw new ImportError(`INVALID_REQUEST`, `Choose a live investment account`)
    }
    return { accountId: parsed.accountId, currency: account.currency } satisfies PositionOptions
  },
  async review(tx, values, context) {
    const { accountId } = context.options as PositionOptions
    const held = await tx<{ ticker: string; exchange: string }[]>`
      SELECT ticker, COALESCE(exchange, '') AS exchange FROM account_positions
      WHERE account_id = ${accountId} AND group_id = ${context.groupId} AND deleted_at IS NULL
        AND ticker = ANY(${[...new Set(values.map((value) => value.ticker))]})
    `
    const seen = new Set(held.map(holdingKey))
    const listed = new Set<string>()
    return values.map((value) => {
      const key = holdingKey({ ticker: value.ticker, exchange: value.exchange ?? `` })
      if (seen.has(key)) return { skip: { code: `positionHeld` }, suggestions: {} }
      if (listed.has(key)) return { skip: { code: `listedTwice` }, suggestions: {} }
      listed.add(key)
      return { skip: null, suggestions: {} }
    })
  },
  async commit(tx, values, context) {
    const { accountId } = context.options as PositionOptions
    const [account] = await tx<{ kind: number; archivedAt: Date | null }[]>`
      SELECT kind, archived_at FROM accounts
      WHERE id = ${accountId} AND group_id = ${context.groupId} AND deleted_at IS NULL FOR SHARE
    `
    if (!account || account.kind !== AccountKind.INVESTMENT || account.archivedAt) {
      throw new ImportError(`INVALID_REQUEST`, `The account is no longer a live investment account`)
    }
    const ids = await insertPositionRows(tx, context, accountId, values)
    const [{ count }] = await tx<{ count: number }[]>`
      SELECT count(*)::int AS count FROM account_positions
      WHERE account_id = ${accountId} AND deleted_at IS NULL
    `
    if (count > POSITION_MAX_PER_ACCOUNT) {
      throw new ImportError(
        `IMPORT_REFUSED`,
        `An account can hold at most ${POSITION_MAX_PER_ACCOUNT} positions`,
      )
    }
    return ids
  },
  async undo(tx, ids, context) {
    await deletePositionRows(tx, context, ids)
  },
})

const holdingKey = (holding: { ticker: string; exchange: string }) =>
  `${holding.ticker}\u0000${holding.exchange}`

const normalHeader = (cell: string) => cell.trim().toLowerCase()

/**
 * Each field's column: a header cell named like it, else the ticker in the first column and the
 * quantity in the second, when the file has one.
 */
function guessMapping(columns: string[] | null, rows: readonly string[][]): Record<string, number> {
  if (columns) {
    const mapping: Record<string, number> = {}
    for (const [key, pattern] of Object.entries(HEADER_GUESSES)) {
      const index = columns.findIndex((cell) => pattern.test(normalHeader(cell)))
      if (index >= 0) mapping[key] = index
    }
    return mapping
  }
  return rows.some((row) => row.length > 1) ? { ticker: 0, quantity: 1 } : { ticker: 0 }
}

/**
 * A number as plain digits with a `.`: spaces, no-break spaces and `'` group; with both marks the
 * last is the decimal one; a lone `,` groups only as `1,234` or `1,234,567` and is the decimal mark
 * anywhere else (`12,5`). A `.` alone is always the decimal mark. Anything else is left for the
 * caller's own check to refuse.
 */
function plainNumber(text: string): string {
  const compact = text.replace(/[\s']/g, ``)
  const comma = compact.lastIndexOf(`,`)
  if (comma < 0) return compact
  const dot = compact.lastIndexOf(`.`)
  if (dot > comma) return compact.replaceAll(`,`, ``)
  if (dot >= 0) return compact.replaceAll(`.`, ``).replace(`,`, `.`)
  return /^[1-9]\d{0,2}(,\d{3})+$/.test(compact)
    ? compact.replaceAll(`,`, ``)
    : compact.replace(`,`, `.`)
}

/**
 * Why the CSV could not be read, in words, with the line a text editor shows. The notes kind keeps
 * its own copy, as Seed has it (`libs/server/notes/note-import.ts`).
 */
function csvProblem(problem: CsvParseError): string {
  switch (problem.type) {
    case `too-many-rows`:
      return `The file has more than ${POSITION_IMPORT_KIND.maxRows} rows. Split it into smaller files.`
    case `too-many-columns`:
      return `Line ${problem.line} has more than ${problem.maxColumns} columns.`
    case `field-too-long`:
      return `A cell on line ${problem.line} is longer than ${problem.maxFieldLength} characters.`
    case `unclosed-quote`:
      return `A quote on line ${problem.line} is never closed.`
    case `malformed`:
      return `Line ${problem.line} is not valid CSV.`
  }
}
