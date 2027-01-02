/**
 * How the bank statement kind reads a file (`docs/imports.md`, "The bank statement kind"): its
 * format by content, a CSV through a built-in profile, the household's saved format for its header
 * or the person's answer to {@link MAP_COLUMNS}, then the balance check; and the saved formats
 * themselves. Every refusal is in words that name lines, never the file's text, since the admin
 * panel shows why an import failed.
 *
 * @module
 */
import type postgres from "postgres"
import { type } from "arktype"
import { IMPORT_INPUT_PAYLOAD_MAX_BYTES, ImportError, ImportStatus } from "@domain/imports"
import {
  BANK_STATEMENT_IMPORT_KIND,
  type ColumnQuestion,
  MAP_COLUMNS,
  PICK_QIF_DATE_ORDER,
  type QifDateOrderQuestion,
} from "@domain/transactions"
import {
  type BalanceFailure,
  builtInProfiles,
  detectFormat,
  foldHeader,
  guessProfileAndDates,
  matchProfile,
  type ParsedStatement,
  readStatement,
  StatementError,
  type StatementFormat,
  type StatementProfile,
  statementProfile,
  type StatementRow,
  verifyStatement,
} from "@spy4x/bank-statements"
import {
  CSV_DELIMITERS,
  type CsvDelimiter,
  decodeTextFile,
  parseCsv,
  sniffCsv,
  type TextFileEncoding,
} from "@spy4x/platform/universal/csv"
import { detectNumberFormat, NEGATIVE_STYLES } from "@spy4x/platform/universal/money"
import { err, ok, type Result } from "@spy4x/platform/universal/result"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  DATE_PATTERNS,
  type DatePattern,
  detectDatePatterns,
  parseDateWithPattern,
} from "@spy4x/time/date"
import { encodeHex } from "@std/encoding/hex"
import {
  type ImportNeedsInput,
  type ImportReadContext,
  needsInput,
} from "@server/imports/import-kind.ts"
import type { StatementOptions } from "./statement-import.ts"
import { aiReadPrompt, maskedSampleOf } from "./statement-ai-read.ts"

/**
 * QIF names no currency, and the read job does not know the account yet. Its amounts are read in
 * a currency with four decimals, the most ISO 4217 has, so nothing is lost; the check reads them
 * again in the account's currency and refuses digits that currency lacks.
 */
const QIF_READ_CURRENCY = `CLF`

/** The most lines a refusal names. */
const LINES_NAMED = 10

export { MAP_COLUMNS }

/** A 0-based column in an answer, as text: below 1,000, as a statement profile takes. */
const COLUMN = /^(0|[1-9][0-9]{0,2})$/

/** How many characters of a CSV file the question and the header key read. */
const SAMPLE_CHARACTERS = 65_536

/** The upload options of an answer to {@link MAP_COLUMNS}, all optional, as `readOptions` takes them. */
export const COLUMN_OPTIONS = {
  /** The SHA-256 of a CSV's folded header row, in lower-case hex. */
  "headerKey?": /^[0-9a-f]{64}$/,
  "dateColumn?": COLUMN,
  "datePattern?": type.enumerated(...DATE_PATTERNS),
  "amountColumn?": COLUMN,
  "debitColumn?": COLUMN,
  "creditColumn?": COLUMN,
  "currencyColumn?": COLUMN,
  "payeeColumn?": COLUMN,
  "memoColumn?": COLUMN,
  "balanceColumn?": COLUMN,
  "decimalMark?": `'.' | ','`,
  /** The 1-based line of the header, when it is not the asked one; at most 99,999. */
  "headerLine?": /^[1-9][0-9]{0,4}$/,
  /** The field delimiter, when it is not the asked layout's; the AI read sets it. */
  "delimiter?": type.enumerated(...CSV_DELIMITERS),
  /** The digit grouping of the amounts, `''` for none, when not detected; the AI read sets it. */
  "group?": type.enumerated(``, `,`, `.`, ` `, `'`),
  /** `ai` when the columns came from the AI read (`statement.aiSend`), not from the person. */
  "learnedBy?": `'ai'`,
} as const

const columnAnswer = type(COLUMN_OPTIONS)

/** The option keys of an answer to {@link MAP_COLUMNS}. */
export const COLUMN_KEYS = [
  `headerKey`,
  `dateColumn`,
  `datePattern`,
  `amountColumn`,
  `debitColumn`,
  `creditColumn`,
  `currencyColumn`,
  `payeeColumn`,
  `memoColumn`,
  `balanceColumn`,
  `decimalMark`,
  `headerLine`,
  `delimiter`,
  `group`,
  `learnedBy`,
] as const

/** Which column of a CSV holds what, as a person answered {@link MAP_COLUMNS}. Columns are 0-based. */
export interface ColumnMapping {
  /** The header key of the file it answers; a file with another header never reads by it. */
  headerKey: string
  date: number
  datePattern: DatePattern
  amount: { column: number } | { debit: number; credit: number }
  currency?: number
  payee?: number
  memo?: number
  balance?: number
  /** The decimal mark of the amounts; detected from the rows when left out. */
  decimalMark?: `.` | `,`
  /** The 1-based line of the header; the asked layout's when left out. */
  headerLine?: number
  /** The field delimiter; the asked layout's when left out. */
  delimiter?: CsvDelimiter
  /** The digit grouping of the amounts, `''` for none; detected from the rows when left out. */
  group?: StatementProfile[`numberFormat`][`group`]
  /** The columns came from the AI read; the saved format says so. */
  learnedByAi?: true
}

/** The built-in profile whose header `text`, a decoded CSV, matches in full, else `null`. */
function builtInProfile(text: string): StatementProfile | null {
  return matchProfile(text, builtInProfiles).find((match) => match.score === 1)?.profile ?? null
}

/**
 * Reads a statement file: its format by content; a CSV through the built-in profile whose header
 * it matches in full, when that reads every line, else through the household's saved format or the
 * person's answer for its header ({@link csvProfile}), else the read asks for its columns; then the
 * balance check. Lines that the person's answer cannot read stay in the statement's `rowErrors`,
 * which the import lists for the person to leave out; any other unread line refuses the file or asks
 * again. The question names `aiProvider`, the server's AI provider, `null` for none.
 */
export async function readStatementFile(
  bytes: Uint8Array,
  context: ImportReadContext,
  aiProvider: string | null = null,
): Promise<Result<{ statement: ParsedStatement }, string> | ImportNeedsInput> {
  const format = detectFormat(bytes)
  if (format === `pdf`) {
    return err(`PDF statements cannot be imported yet. ${FORMATS}`)
  }
  if (format === `unknown`) return err(`The file is not a bank statement. ${FORMATS}`)
  const options = context.options as StatementOptions | null
  const read = (profile?: StatementProfile): Result<ParsedStatement, string> => {
    try {
      return ok(readStatement(bytes, {
        profile,
        currency: QIF_READ_CURRENCY,
        datePattern: format === `qif` ? options?.datePattern : undefined,
        maxBytes: BANK_STATEMENT_IMPORT_KIND.maxBytes,
        maxRows: BANK_STATEMENT_IMPORT_KIND.maxRows,
      }))
    } catch (error) {
      if (error instanceof StatementError) return err(statementProblem(error, format))
      throw error
    }
  }
  let parsed: Result<ParsedStatement, string> | null
  let answered = false
  let askAgain: ((problem: string) => Result<never, string> | ImportNeedsInput) | undefined
  if (format === `csv`) {
    const known = builtInProfile(decodeTextFile(bytes).text)
    parsed = known && read(known)
    if (!parsed || (parsed.ok && parsed.value.rowErrors.length > 0)) {
      const chosen = await csvProfile(bytes, context, aiProvider)
      if (`needsInput` in chosen || !chosen.ok) return chosen
      const { profile } = chosen.value
      askAgain = chosen.value.askAgain
      answered = !askAgain
      // The question asks a currency column now, so a built-in layout's currency still counts
      // only when the answer did not pick one.
      const sameHeader = known?.headerLine === profile.headerLine &&
        known.delimiter === profile.delimiter
      parsed = read(
        sameHeader && `code` in profile.currency
          ? { ...profile, currency: known.currency }
          : profile,
      )
    }
  } else parsed = read()
  if (!parsed.ok) return parsed
  const statement = parsed.value
  const leavesOut = answered &&
    !statement.rowErrors.some((error) => mayHoldEntry(error.reason))
  const failures = (leavesOut ? runsBetweenErrors(statement) : [statement]).flatMap((run) => {
    const verification = verifyStatement(run)
    return verification.status === `failed` ? verification.failures : []
  })
  if (failures.length > 0) {
    const problem = balanceProblem(failures)
    return askAgain ? askAgain(problem) : err(problem)
  }
  if (statement.rows.length === 0) return err(`The statement has no entries to import.`)
  if (format === `qif` && !options?.datePattern && (statement.datePatterns?.length ?? 0) > 1) {
    const question = qifDateOrderQuestion(bytes, statement.datePatterns!)
    if (question) return question
  }
  return ok({ statement })
}

/**
 * Whether a CSV line unread for `reason`, in the library's words, may hold an entry rather than a
 * total: a broken quote can swallow the lines after it, and a date or an amount that reads in
 * another format says the answer's format is wrong. Such a line is never left out.
 */
function mayHoldEntry(reason: string): boolean {
  if (reason.startsWith(`csv: `)) return true
  const [, field, quoted] = /^(date|amount|debit|credit|balance) (".*") is not /.exec(reason) ?? []
  if (!field) return false
  const cell = JSON.parse(quoted)
  return (field === `date` ? detectDatePatterns([cell]) : detectNumberFormat([cell])).length > 0
}

/**
 * A CSV `statement` split at its unread lines. An unread line may have moved the balance, so only
 * the rows between two of them must add up.
 */
function runsBetweenErrors(statement: ParsedStatement): ParsedStatement[] {
  const runs: StatementRow[][] = [[]]
  let next = 0
  for (const row of statement.rows) {
    for (; statement.rowErrors[next]?.line < row.line; next++) runs.push([])
    runs[runs.length - 1].push(row)
  }
  return runs.map((rows) => ({ ...statement, rows, rowErrors: [] }))
}

/** The formats the kind reads, for a refusal. */
const FORMATS = `Use a CSV, OFX, QIF, CAMT.053 or MT940 export from the bank.`

/** What a column choice reads of a CSV: its header row and the rows after it, in the sample. */
export interface CsvLayout {
  header: string[]
  /** The rows after the header in the file's first {@link SAMPLE_CHARACTERS}. */
  rows: string[][]
  delimiter: CsvDelimiter
  /** The 1-based line of the header. */
  headerLine: number
  encoding: TextFileEncoding
}

/** Distinct readings among `fits`, keeping the first pattern for each reading sequence. */
function rivalDatePatterns(dates: readonly string[], fits: readonly DatePattern[]): DatePattern[] {
  const seen = new Set<string>()
  const rivals: DatePattern[] = []
  for (const pattern of fits) {
    const reading = dates.map((cell) => parseDateWithPattern(cell, pattern)).join(`|`)
    if (seen.has(reading)) continue
    seen.add(reading)
    rivals.push(pattern)
  }
  return rivals
}

/**
 * The layout of a CSV file, read from its first {@link SAMPLE_CHARACTERS}: the delimiter and header
 * line `guessProfileAndDates` finds, else those of the built-in profile with its header, or the
 * sniffed delimiter and line 1 when there is neither, and that guess, a built-in one with the date
 * order of the rows' dates when its own does not fit them; the header on `line` instead when
 * given, and the given `delimiter` over both. Without a profile the delimiter is sniffed from the
 * header line on, so the lines above it (a title, an account block) never outvote the table. `null`
 * when the sample is no CSV `parseCsv` reads, or has no `line`.
 */
function csvLayout(
  bytes: Uint8Array,
  currency: string,
  line?: number,
  given?: CsvDelimiter,
): { layout: CsvLayout; guess: StatementProfile | null; datePatterns?: DatePattern[] } | null {
  // Decoded whole, since a cut inside a letter would make the sample look like another encoding.
  const decoded = decodeTextFile(bytes)
  const cut = decoded.text.length > SAMPLE_CHARACTERS
  let text = decoded.text.slice(0, SAMPLE_CHARACTERS)
  // A sample cut inside a line ends at the last whole one.
  if (cut) text = text.slice(0, text.lastIndexOf(`\n`) + 1)
  const guessed = guessProfileAndDates(text, currency)
  const known = guessed ? null : builtInProfile(text)
  let guess = guessed?.profile ?? known
  let datePatterns = guessed?.datePatterns
  const headerLine = line ?? guess?.headerLine ?? 1
  const below = text.split(`\n`).slice(headerLine - 1).join(`\n`)
  const table = cut ? wholeRows(below) : below
  const delimiter = given ?? guess?.delimiter ?? sniffCsv(table).delimiter
  const parsed = parseCsv(table, { delimiter })
  if (!parsed.ok || parsed.value.length === 0) return null
  const [header, ...rows] = parsed.value
  if (known) {
    const { column, pattern } = known.date
    const dates = rows.map((row) => row[column] ?? ``)
      .filter((cell) => detectDatePatterns([cell]).length > 0)
    const fits = detectDatePatterns(dates)
    // The layout's own order wins when it fits: days of 12 or lower read in another one too.
    if (fits.length > 0 && !fits.includes(pattern)) {
      const rivals = rivalDatePatterns(dates, fits)
      if (rivals.length > 1) datePatterns = rivals
      guess = { ...known, date: { column, pattern: rivals[0] } }
    }
  }
  return {
    layout: { header, rows, delimiter, headerLine, encoding: decoded.encoding },
    guess,
    ...(datePatterns && datePatterns.length > 1 ? { datePatterns } : {}),
  }
}

/** `table` up to its last line break outside a quoted cell, so it ends with a whole row. */
function wholeRows(table: string): string {
  let end = 0
  let quoted = false
  for (let at = 0; at < table.length; at++) {
    if (table[at] === `"`) quoted = !quoted
    else if (table[at] === `\n` && !quoted) end = at + 1
  }
  return table.slice(0, end)
}

/**
 * The header key of a CSV: the SHA-256 of its header cells after `foldHeader` (case, width and
 * spacing ignored) and its delimiter, as JSON so no cell can run into the next.
 */
async function headerKeyOf(layout: CsvLayout): Promise<string> {
  const text = JSON.stringify([layout.delimiter, ...layout.header.map(foldHeader)])
  const digest = await crypto.subtle.digest(`SHA-256`, new TextEncoder().encode(text))
  return encodeHex(new Uint8Array(digest))
}

/**
 * The profile for a CSV that no built-in profile reads whole: the person's answer when it names this
 * header, else the household's saved format for its header, else the question {@link MAP_COLUMNS}.
 * A saved format reads in the import account's currency, since it was made for an account's, and
 * comes with `askAgain`, the question with it as the guess, for a read it fails. Only the import's
 * own household's formats are looked at.
 */
async function csvProfile(
  bytes: Uint8Array,
  context: ImportReadContext,
  aiProvider: string | null,
): Promise<
  | Result<{
    profile: StatementProfile
    askAgain?: (problem: string) => Result<never, string> | ImportNeedsInput
  }, string>
  | ImportNeedsInput
> {
  const options = context.options as StatementOptions | null
  if (!options) return err(`Choose the account the statement belongs to.`)
  const found = csvLayout(bytes, options.currency)
  if (!found) return err(`The file is not a valid CSV statement.`)
  const { layout, guess } = found
  const headerKey = await headerKeyOf(layout)
  if (options.columns?.headerKey === headerKey) {
    const answered = answeredLayout(bytes, layout, options.columns, options.currency)
    if (!answered.ok) return answered
    return ok({ profile: statementFormat(options.columns, answered.value, options.currency) })
  }
  const [saved] = await context.tx<{ profile: unknown }[]>`
    SELECT profile FROM statement_formats
    WHERE group_id = ${context.groupId} AND header_key = ${headerKey}
  `
  const stored = saved ? statementProfile(saved.profile) : null
  if (stored && !(stored instanceof type.errors)) {
    // A format answered with a header below the key's line keeps that line; one whose header is
    // the key's follows it, wherever this file has it.
    const folded = layout.header.map(foldHeader)
    const ownLine = stored.fingerprint.headers.length !== folded.length ||
      stored.fingerprint.headers.some((cell, index) => cell !== folded[index])
    const profile = {
      ...stored,
      headerLine: ownLine ? stored.headerLine : layout.headerLine,
      currency: `column` in stored.currency ? stored.currency : { code: options.currency },
    }
    return ok({
      profile,
      askAgain: (problem) => columnQuestion(layout, headerKey, profile, aiProvider, problem),
    })
  }
  return columnQuestion(layout, headerKey, guess, aiProvider, undefined, found.datePatterns)
}

/**
 * The layout an answer reads: the asked `layout`, or the sample read again with the header on the
 * answer's line and the answer's delimiter. Refused in words when the file has no such line or a
 * chosen column is past it.
 */
function answeredLayout(
  bytes: Uint8Array,
  layout: CsvLayout,
  columns: ColumnMapping,
  currency: string,
): Result<CsvLayout, string> {
  const line = columns.headerLine ?? layout.headerLine
  const same = line === layout.headerLine && (columns.delimiter ?? layout.delimiter) ===
      layout.delimiter
  const chosen = same ? layout : csvLayout(bytes, currency, line, columns.delimiter)?.layout
  if (!chosen) return err(`The chosen header line is past the end of the file.`)
  if (columnsOf(columns).some((column) => column >= chosen.header.length)) {
    return err(`A chosen column is past the end of the chosen header line.`)
  }
  return ok(chosen)
}

/**
 * The question {@link MAP_COLUMNS}: the header key, the header's line and cells, as many of the
 * first rows as keep the payload within {@link IMPORT_INPUT_PAYLOAD_MAX_BYTES} as JSON, and a
 * guess as an answer (`guessProfile`'s, or the saved format's), or `null`; with `problem`, the
 * words why the saved format failed; with `aiProvider`, the server's AI provider, so the page
 * offers the AI read. Only cells of the file, which the uploader already has. A header that alone
 * is past the cap is refused in words.
 */
function columnQuestion(
  layout: CsvLayout,
  headerKey: string,
  guess: StatementProfile | null,
  aiProvider: string | null,
  problem?: string,
  datePatterns?: DatePattern[],
): Result<never, string> | ImportNeedsInput {
  const ambiguous = datePatterns && datePatterns.length > 1 ? datePatterns : undefined
  const guessed = guess && answerOf(guess, headerKey)
  if (ambiguous && guessed) delete guessed.datePattern
  const payload: ColumnQuestion & { rows: string[][] } = {
    headerKey,
    headerLine: layout.headerLine,
    header: layout.header,
    rows: [],
    guess: guessed,
    ...(ambiguous ? { datePatterns: ambiguous } : {}),
    ...(problem ? { problem } : {}),
    ...(aiProvider ? { aiProvider } : {}),
  }
  const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength
  let size = bytes(payload)
  if (size > IMPORT_INPUT_PAYLOAD_MAX_BYTES) {
    return err(
      `This CSV file's header is too long to choose its columns. ` +
        `Export the statement as OFX, QIF, CAMT.053 or MT940 if the bank offers one.`,
    )
  }
  for (const row of layout.rows) {
    // Each row adds its JSON and, after the first, a comma.
    const added = bytes(row) + (payload.rows.length > 0 ? 1 : 0)
    if (size + added > IMPORT_INPUT_PAYLOAD_MAX_BYTES) break
    payload.rows.push(row)
    size += added
  }
  return needsInput(MAP_COLUMNS, payload)
}

/** A guessed or proposed profile as the option keys of an answer to {@link MAP_COLUMNS}. */
export function answerOf(guess: StatementProfile, headerKey: string): Record<string, string> {
  const answer: Record<string, string> = {
    headerKey,
    dateColumn: String(guess.date.column),
    datePattern: guess.date.pattern,
  }
  if (`column` in guess.amount) answer.amountColumn = String(guess.amount.column)
  else {
    answer.debitColumn = String(guess.amount.debit)
    answer.creditColumn = String(guess.amount.credit)
  }
  const optional = [
    [`currencyColumn`, `column` in guess.currency ? guess.currency.column : undefined],
    [`payeeColumn`, guess.payee],
    [`memoColumn`, guess.description],
    [`balanceColumn`, guess.balance],
  ] as const
  for (const [key, column] of optional) if (column !== undefined) answer[key] = String(column)
  answer.decimalMark = guess.numberFormat.decimal
  answer.headerLine = String(guess.headerLine)
  answer.delimiter = guess.delimiter
  answer.group = guess.numberFormat.group
  return answer
}

/**
 * The statement profile of a column choice for a CSV of `layout`, in `currency`: the amounts'
 * number format is the chosen decimal mark with the chosen group when the choice names one, else
 * the first `detectNumberFormat` finds in the sample's amount and balance cells with that mark,
 * else that mark with no grouping. A cell that is no amount, as in a total line, does not count.
 */
export function statementFormat(
  columns: ColumnMapping,
  layout: CsvLayout,
  currency: string,
): StatementProfile {
  const numeric = [
    ...(`column` in columns.amount
      ? [columns.amount.column]
      : [columns.amount.debit, columns.amount.credit]),
    ...(columns.balance === undefined ? [] : [columns.balance]),
  ]
  const cells = numeric.flatMap((column) => layout.rows.map((row) => row[column] ?? ``))
    .filter((cell) => detectNumberFormat([cell]).length > 0)
  const numberFormat = columns.group !== undefined
    ? { decimal: columns.decimalMark ?? `.`, group: columns.group }
    : detectNumberFormat(cells).find((format) =>
      columns.decimalMark === undefined || format.decimal === columns.decimalMark
    ) ?? { decimal: columns.decimalMark ?? `.`, group: `` }
  const profile: StatementProfile = {
    id: uuidV7(),
    name: `Columns chosen in Pursekin`,
    encoding: layout.encoding,
    delimiter: layout.delimiter,
    headerLine: layout.headerLine,
    date: { column: columns.date, pattern: columns.datePattern },
    amount: columns.amount,
    numberFormat,
    negatives: [...NEGATIVE_STYLES],
    currency: columns.currency !== undefined ? { column: columns.currency } : { code: currency },
    fingerprint: {
      headers: layout.header.map(foldHeader),
      columns: layout.header.length,
      delimiter: layout.delimiter,
    },
  }
  if (columns.payee !== undefined) profile.payee = columns.payee
  if (columns.memo !== undefined) profile.description = columns.memo
  if (columns.balance !== undefined) profile.balance = columns.balance
  return profile
}

/** Every column `columns` names. */
function columnsOf(columns: ColumnMapping): number[] {
  return [
    columns.date,
    ...(`column` in columns.amount
      ? [columns.amount.column]
      : [columns.amount.debit, columns.amount.credit]),
    ...[columns.currency, columns.payee, columns.memo, columns.balance].filter((column) =>
      column !== undefined
    ),
  ]
}

/**
 * The column choice in checked options, `null` when they name no column. All or nothing: a choice
 * needs the header key, the date column and pattern, and either an amount column or a debit and a
 * credit column; each column is named once.
 */
export function columnMapping(parsed: typeof columnAnswer.infer): ColumnMapping | null {
  if (!COLUMN_KEYS.some((key) => parsed[key] !== undefined)) return null
  const { headerKey, dateColumn, datePattern, amountColumn, debitColumn, creditColumn } = parsed
  const amount = amountColumn !== undefined && debitColumn === undefined &&
      creditColumn === undefined
    ? { column: Number(amountColumn) }
    : amountColumn === undefined && debitColumn !== undefined && creditColumn !== undefined
    ? { debit: Number(debitColumn), credit: Number(creditColumn) }
    : null
  if (headerKey === undefined || dateColumn === undefined || datePattern === undefined || !amount) {
    throw new ImportError(
      `INVALID_REQUEST`,
      `Choose the date column, its date order, and an amount column or a debit and a credit column`,
    )
  }
  const columns: ColumnMapping = { headerKey, date: Number(dateColumn), datePattern, amount }
  if (parsed.currencyColumn !== undefined) columns.currency = Number(parsed.currencyColumn)
  if (parsed.payeeColumn !== undefined) columns.payee = Number(parsed.payeeColumn)
  if (parsed.memoColumn !== undefined) columns.memo = Number(parsed.memoColumn)
  if (parsed.balanceColumn !== undefined) columns.balance = Number(parsed.balanceColumn)
  if (parsed.decimalMark !== undefined) columns.decimalMark = parsed.decimalMark
  if (parsed.headerLine !== undefined) columns.headerLine = Number(parsed.headerLine)
  if (parsed.delimiter !== undefined) columns.delimiter = parsed.delimiter
  if (parsed.group !== undefined) columns.group = parsed.group
  if (parsed.learnedBy === `ai`) columns.learnedByAi = true
  if (columns.group !== undefined && columns.group === (columns.decimalMark ?? `.`)) {
    throw new ImportError(`INVALID_REQUEST`, `The digit group cannot be the decimal mark`)
  }
  const named = columnsOf(columns)
  if (new Set(named).size !== named.length) {
    throw new ImportError(`INVALID_REQUEST`, `Each column can be chosen once`)
  }
  return columns
}

/**
 * Refuses a column choice no import of the household asks for: one in `NEEDS_INPUT` for
 * {@link MAP_COLUMNS} with the same header key. Every column must lie within its header, unless
 * the choice names another header line or a delimiter, which the question does not carry: the
 * read checks them, as {@link answeredLayout} does. The options context names no import, so the
 * header key finds it; another household's never counts.
 */
export async function assertColumnsAsked(
  tx: postgres.TransactionSql,
  groupId: string,
  columns: ColumnMapping,
): Promise<void> {
  const [asked] = await tx<{ width: number; line: string | null }[]>`
    SELECT jsonb_array_length(input_payload->'header') AS width,
      input_payload->>'headerLine' AS line
    FROM imports
    WHERE group_id = ${groupId} AND kind = ${BANK_STATEMENT_IMPORT_KIND.id}
      AND status = ${ImportStatus.NEEDS_INPUT} AND input_reason = ${MAP_COLUMNS}
      AND input_payload->>'headerKey' = ${columns.headerKey}
    LIMIT 1
  `
  if (!asked) {
    throw new ImportError(`INVALID_REQUEST`, `No statement of the household asks for these columns`)
  }
  const otherLine = columns.headerLine !== undefined && String(columns.headerLine) !== asked.line
  if (
    !otherLine && columns.delimiter === undefined &&
    columnsOf(columns).some((column) => column >= asked.width)
  ) {
    throw new ImportError(`INVALID_REQUEST`, `A chosen column is not in the file`)
  }
}

/**
 * Orders `patterns` in {@link DATE_PATTERNS} order (day-first before month-first); any pattern not
 * in {@link DATE_PATTERNS} is appended in input order.
 */
function orderDatePatterns(patterns: readonly DatePattern[]): DatePattern[] {
  const rank = new Map<string, number>(DATE_PATTERNS.map((pattern, index) => [pattern, index]))
  const known: DatePattern[] = []
  const unknown: DatePattern[] = []
  const seen = new Set<string>()
  for (const pattern of patterns) {
    if (seen.has(pattern)) continue
    seen.add(pattern)
    if (rank.has(pattern)) known.push(pattern)
    else unknown.push(pattern)
  }
  known.sort((a, b) => rank.get(a)! - rank.get(b)!)
  return [...known, ...unknown]
}

/**
 * Collects the first trimmed `D` line of each transaction record in a QIF file, skipping
 * `!Account` blocks until `^`.
 */
function qifRawDates(text: string): string[] {
  const dates: string[] = []
  let skipping = false
  let currentDate: string | null = null
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.trim()
    if (line === ``) continue
    if (line.startsWith(`!`)) {
      if (line.toLowerCase() === `!account`) skipping = true
      continue
    }
    if (line === `^`) {
      if (!skipping && currentDate) dates.push(currentDate)
      skipping = false
      currentDate = null
      continue
    }
    if (skipping) continue
    if (line[0] === `D` && currentDate === null) currentDate = line.slice(1).trim()
  }
  if (!skipping && currentDate) dates.push(currentDate)
  return dates
}

/**
 * Builds the {@link PICK_QIF_DATE_ORDER} question from a QIF file and the rival patterns returned
 * by `parseQif`. Picks the first raw `D` line where every pattern produces a valid ISO date and at
 * least two distinct dates (skipping symmetric dates like `04/04/2026`); falls back to the first
 * raw line where at least two patterns parse to distinct dates.
 */
function qifDateOrderQuestion(
  bytes: Uint8Array,
  patterns: readonly DatePattern[],
): ImportNeedsInput | null {
  const ordered = orderDatePatterns(patterns)
  const rawDates = qifRawDates(decodeTextFile(bytes).text)
  let fallback: QifDateOrderQuestion | null = null
  for (const sample of rawDates) {
    const normalized = sample.replaceAll(`'`, `/`).replaceAll(` `, ``)
    const parsed = ordered.map((pattern) => ({
      pattern,
      date: parseDateWithPattern(normalized, pattern),
    }))
    const valid = parsed.filter((
      item,
    ): item is { pattern: DatePattern; date: string } => item.date !== null)
    const distinct = new Set(valid.map((item) => item.date)).size
    if (valid.length === ordered.length && distinct >= 2) {
      return needsInput(PICK_QIF_DATE_ORDER, { sample, candidates: valid })
    }
    if (fallback === null && distinct >= 2) {
      fallback = { sample, candidates: valid }
    }
  }
  return fallback ? needsInput(PICK_QIF_DATE_ORDER, fallback) : null
}

/**
 * Refuses a QIF date order when no waiting import of the household asks for one, or when the
 * chosen pattern is not among the candidates offered by any waiting import.
 */
export async function assertDateOrderAsked(
  tx: postgres.TransactionSql,
  groupId: string,
  datePattern: DatePattern,
): Promise<void> {
  const rows = await tx<{ offered: boolean }[]>`
    SELECT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(input_payload->'candidates') = 'array'
          THEN input_payload->'candidates'
          ELSE '[]'::jsonb
        END
      ) AS candidate
      WHERE candidate->>'pattern' = ${datePattern}
    ) AS offered
    FROM imports
    WHERE group_id = ${groupId} AND kind = ${BANK_STATEMENT_IMPORT_KIND.id}
      AND status = ${ImportStatus.NEEDS_INPUT} AND input_reason = ${PICK_QIF_DATE_ORDER}
  `
  if (rows.length === 0) {
    throw new ImportError(
      `INVALID_REQUEST`,
      `No statement of the household asks for a date order`,
    )
  }
  if (!rows.some((row) => row.offered)) {
    throw new ImportError(
      `INVALID_REQUEST`,
      `Choose one of the date orders offered for this file`,
    )
  }
}

/**
 * Saves the import's column choice as the household's format for its header, in the save's
 * transaction: one row per household and header, the last save's profile kept. Built again from
 * the stored file, as the read built it; a choice made for another header saves nothing. The
 * saving member, `actorId`, becomes the format's author, for their data export.
 */
export async function saveFormat(
  tx: postgres.TransactionSql,
  importId: string,
  groupId: string,
  options: StatementOptions,
  actorId: number,
): Promise<void> {
  const [stored] = await tx<{ file: Uint8Array | null }[]>`
    SELECT file FROM imports WHERE id = ${importId} AND group_id = ${groupId}
  `
  const file = stored?.file
  const found = file ? csvLayout(file, options.currency) : null
  if (!file || !found || !options.columns) return
  if (await headerKeyOf(found.layout) !== options.columns.headerKey) return
  const answered = answeredLayout(file, found.layout, options.columns, options.currency)
  if (!answered.ok) return
  const profile = statementFormat(options.columns, answered.value, options.currency)
  const learnedByAi = options.columns.learnedByAi === true
  // What was sent, made again by the function that made it, so no row text is stored.
  const sent = learnedByAi ? await aiReadPrompt(file, options.currency) : null
  const maskedSample = sent === null ? null : maskedSampleOf(sent)
  await tx`
    INSERT INTO statement_formats
      (id, group_id, header_key, profile, updated_by_user_id, learned_by_ai, masked_sample)
    VALUES (${uuidV7()}, ${groupId}, ${options.columns.headerKey},
      ${tx.json(profile as unknown as postgres.JSONValue)}, ${actorId}, ${learnedByAi},
      ${maskedSample})
    ON CONFLICT (group_id, header_key) DO UPDATE
    SET profile = EXCLUDED.profile, updated_by_user_id = EXCLUDED.updated_by_user_id,
      learned_by_ai = EXCLUDED.learned_by_ai, masked_sample = EXCLUDED.masked_sample,
      updated_at = CURRENT_TIMESTAMP
  `
}

/** Why a whole file was refused, in words that quote nothing from it. */
function statementProblem(error: StatementError, format: StatementFormat): string {
  switch (error.code) {
    case `too-large`:
      return `The statement holds more than ${BANK_STATEMENT_IMPORT_KIND.maxRows} entries ` +
        `or is too deeply nested. Split it into smaller files.`
    case `forbidden`:
      return `The file declares XML entities, which Pursekin does not read.`
    case `malformed`:
      return `The file is not a valid ${FORMAT_NAMES[format]} statement.`
    case `unsupported`:
      return `Pursekin cannot read this ${FORMAT_NAMES[format]} statement: it may hold several ` +
        `accounts or investments. Export one bank account at a time.`
  }
}

const FORMAT_NAMES: Record<StatementFormat, string> = {
  ofx: `OFX`,
  qif: `QIF`,
  camt053: `CAMT.053`,
  mt940: `MT940`,
  csv: `CSV`,
  pdf: `PDF`,
  unknown: `bank`,
}

/** A failed balance check in words: the lines that do not read or do not add up. */
function balanceProblem(failures: readonly BalanceFailure[]): string {
  const unread = failures.filter((failure) => failure.type === `row-error`)
  const wrong = unread.length > 0 ? unread : failures
  const lines = [...new Set(wrong.map((failure) => failure.line))].sort((a, b) => a - b)
  const named = lines.slice(0, LINES_NAMED).join(`, `) +
    (lines.length > LINES_NAMED ? ` and ${lines.length - LINES_NAMED} more` : ``)
  const where = lines.length === 1 ? `line ${named}` : `lines ${named}`
  return unread.length > 0
    ? `The statement could not be read on ${where}.`
    : `The statement's balances do not add up on ${where}. ` +
      `Check that the file is the bank's own export, unchanged.`
}
