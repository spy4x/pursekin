/**
 * Pursekin's bank statement import kind (`docs/imports.md`, "The bank statement kind"): a member
 * uploads a statement for one of the household's accounts, the read job parses it with
 * `@spy4x/bank-statements` and checks its balances, the check marks the rows saved before, and
 * the save writes the rest as one batch that one undo removes: entries, and a transfer for each row
 * that the person accepted as the other side of an entry in another of the household's accounts.
 * A CSV in a layout no built-in profile reads asks for its columns once; the save keeps the answer
 * as the household's format for that header.
 *
 * @module
 */

import type postgres from "postgres"
import { type } from "arktype"
import { assertRoomFor } from "@domain/billing"
import { CategoryKind } from "@domain/categories"
import { canMutateNotes } from "@domain/groups"
import { IMPORT_INPUT_PAYLOAD_MAX_BYTES, ImportError, ImportStatus } from "@domain/imports"
import {
  BANK_STATEMENT_IMPORT_KIND,
  categoryFitsKind,
  TRANSACTION_BANK_REFERENCE_MAX_LENGTH,
  TRANSACTION_MEMO_MAX_LENGTH,
  TransactionKind,
} from "@domain/transactions"
import {
  type BalanceFailure,
  builtInProfiles,
  detectFormat,
  foldHeader,
  guessProfile,
  matchProfile,
  type ParsedStatement,
  readStatement,
  StatementError,
  type StatementFormat,
  type StatementProfile,
  statementProfile,
  verifyStatement,
} from "@spy4x/bank-statements"
import {
  type CsvDelimiter,
  decodeTextFile,
  parseCsv,
  sniffCsv,
  type TextFileEncoding,
} from "@spy4x/platform/universal/csv"
import {
  currencyDecimals,
  detectNumberFormat,
  isCurrencyCode,
  moneyDecimalString,
  NEGATIVE_STYLES,
  parseAmount,
} from "@spy4x/platform/universal/money"
import { err, ok, type Result } from "@spy4x/platform/universal/result"
import { hasUnsafeTextCharacters } from "@spy4x/platform/universal/text"
import { UUID_PATTERN, uuidV7 } from "@spy4x/platform/universal/uuid"
import { DATE_PATTERNS, type DatePattern, parseIsoDate } from "@spy4x/time/date"
import { encodeHex } from "@std/encoding/hex"
import { recordTombstones } from "@server/groups/group-changes.ts"
import {
  cellOf,
  importKind,
  type ImportNeedsInput,
  type ImportReadContext,
  type ImportReview,
  type ImportRow,
  needsInput,
} from "@server/imports/import-kind.ts"
import { memoryKey, rememberedCategories, rememberPayees } from "./payee-memory.ts"
import { countPlanTransactions } from "./plan-count.ts"

/** The columns every statement reads into, whatever its format, and the mapping they take. */
export const COLUMNS = [`Date`, `Amount`, `Currency`, `Payee`, `Memo`, `Reference`]
export const MAPPING = { date: 0, amount: 1, currency: 2, payee: 3, memo: 4, reference: 5 }

/**
 * QIF names no currency, and the read job does not know the account yet. Its amounts are read in
 * a currency with four decimals, the most ISO 4217 has, so nothing is lost; the check reads them
 * again in the account's currency and refuses digits that currency lacks.
 */
const QIF_READ_CURRENCY = `CLF`

/** Rows one statement writes: well under Postgres's 65,535 parameters at sixteen columns a row. */
const WRITE_BATCH = 1_000

/** How far apart, in days, a statement row and a transfer side may be to match. */
const TRANSFER_MATCH_DAYS = 3

/** The most lines a refusal names. */
const LINES_NAMED = 10

/** Why a review leaves a row out, in words. */
export const SKIP_SAVED_BEFORE = `Saved before`
export const SKIP_TRANSFER = `Matches a transfer`

/** The reason a read asks the person which column holds what (`docs/imports.md`). */
export const MAP_COLUMNS = `map-columns`

/** A 0-based column in an answer, as text: below 1,000, as a statement profile takes. */
const COLUMN = /^(0|[1-9][0-9]{0,2})$/

/** A header key: the SHA-256 of a CSV's folded header row, in lower-case hex. */
const HEADER_KEY = /^[0-9a-f]{64}$/

/** How much of a CSV file the question and the header key read. */
const SAMPLE_BYTES = 65_536

const optionsSchema = type({
  accountId: UUID_PATTERN,
  expenseCategoryId: UUID_PATTERN,
  incomeCategoryId: UUID_PATTERN,
  "headerKey?": HEADER_KEY,
  "dateColumn?": COLUMN,
  "datePattern?": type.enumerated(...DATE_PATTERNS),
  "amountColumn?": COLUMN,
  "debitColumn?": COLUMN,
  "creditColumn?": COLUMN,
  "payeeColumn?": COLUMN,
  "memoColumn?": COLUMN,
  "balanceColumn?": COLUMN,
  "decimalMark?": `'.' | ','`,
  "+": `reject`,
})

/** The option keys of an answer to {@link MAP_COLUMNS}. */
const COLUMN_KEYS = [
  `headerKey`,
  `dateColumn`,
  `datePattern`,
  `amountColumn`,
  `debitColumn`,
  `creditColumn`,
  `payeeColumn`,
  `memoColumn`,
  `balanceColumn`,
  `decimalMark`,
] as const

/** Which column of a CSV holds what, as a person answered {@link MAP_COLUMNS}. Columns are 0-based. */
export interface ColumnMapping {
  /** The header key of the file it answers; a file with another header never reads by it. */
  headerKey: string
  date: number
  datePattern: DatePattern
  amount: { column: number } | { debit: number; credit: number }
  payee?: number
  memo?: number
  balance?: number
  /** The decimal mark of the amounts; detected from the rows when left out. */
  decimalMark?: `.` | `,`
}

/** What `readOptions` stores: the account, its currency, the category of each sign, the columns. */
export interface StatementOptions {
  accountId: string
  currency: string
  expenseCategoryId: string
  incomeCategoryId: string
  /** The person's answer to {@link MAP_COLUMNS}, absent until they give one. */
  columns?: ColumnMapping
}

/** One checked row, as `commit` writes it. */
export interface StatementValue {
  date: string
  /** Signed, in the account currency's smallest unit: money in is positive. Never zero. */
  amount: number
  memo: string
  reference: string | null
  /** The row's payee on one line, `""` for none: the payee memory's key comes from it. */
  payee: string
}

/** The bank statement import kind. See the module doc. */
export const statementImportKind = importKind<StatementValue>({
  id: BANK_STATEMENT_IMPORT_KIND.id,
  label: `Entries`,
  accept: BANK_STATEMENT_IMPORT_KIND.accept,
  maxBytes: BANK_STATEMENT_IMPORT_KIND.maxBytes,
  fields: [
    { key: `date`, label: `Date`, required: true },
    { key: `amount`, label: `Amount`, required: true },
    { key: `currency`, label: `Currency` },
    { key: `payee`, label: `Payee` },
    { key: `memo`, label: `Memo` },
    { key: `reference`, label: `Reference` },
    { key: `category`, label: `Category`, choice: true },
    { key: `transfer`, label: `Transfer`, choice: true },
  ],
  canCreate: canMutateNotes,
  async read(bytes, context) {
    const read = await readStatementFile(bytes, context)
    if (`needsInput` in read || !read.ok) return read
    const { statement } = read.value
    const rows: ImportRow[] = statement.rows.map((row) => [
      row.date,
      moneyDecimalString(row.amount, currencyDecimals(row.currency)),
      statement.format === `qif` ? `` : row.currency,
      row.payee ?? ``,
      row.memo ?? ``,
      row.reference ?? ``,
    ])
    return ok({ columns: [...COLUMNS], rows, mapping: { ...MAPPING } })
  },
  check(row, mapping, options) {
    const { currency } = options as StatementOptions
    const problems: string[] = []
    const date = cellOf(row, mapping, `date`)
    if (!isCalendarDate(date)) problems.push(`The date is not a date like 2026-01-31.`)
    const stated = cellOf(row, mapping, `currency`)
    let amount = 0
    if (stated !== `` && stated !== currency) {
      problems.push(`The statement is in ${stated}, but the account is in ${currency}.`)
    } else {
      const parsed = parseAmount(cellOf(row, mapping, `amount`), currency, {
        decimal: `.`,
        group: ``,
      })
      if (!parsed.ok) problems.push(`The amount is not a sum in ${currency}.`)
      else if (parsed.value === 0) problems.push(`An entry of zero cannot be saved.`)
      else amount = parsed.value
    }
    const payee = oneLine(cellOf(row, mapping, `payee`))
    const memo = Array.from(
      [payee, cellOf(row, mapping, `memo`)]
        .map(oneLine).filter((part) => part !== ``).join(` · `),
    ).slice(0, TRANSACTION_MEMO_MAX_LENGTH).join(``).trim()
    if (hasUnsafeTextCharacters(memo)) {
      problems.push(`The payee or memo holds control or invisible characters.`)
    }
    const reference = oneLine(cellOf(row, mapping, `reference`))
    if (Array.from(reference).length > TRANSACTION_BANK_REFERENCE_MAX_LENGTH) {
      problems.push(
        `The reference is longer than ${TRANSACTION_BANK_REFERENCE_MAX_LENGTH} characters.`,
      )
    } else if (hasUnsafeTextCharacters(reference)) {
      problems.push(`The reference holds control or invisible characters.`)
    }
    if (problems.length > 0) return err(problems)
    return ok({ date, amount, memo, reference: reference === `` ? null : reference, payee })
  },
  async readOptions(tx, raw, context) {
    const parsed = optionsSchema(raw)
    if (parsed instanceof type.errors) {
      throw new ImportError(
        `INVALID_REQUEST`,
        COLUMN_KEYS.some((key) => key in raw)
          ? `Choose the account, the categories, and valid columns`
          : `Choose the account and the categories for expenses and income`,
      )
    }
    const columns = columnMapping(parsed)
    const [account] = await tx<{ currency: string }[]>`
      SELECT currency FROM accounts
      WHERE id = ${parsed.accountId} AND group_id = ${context.groupId} AND deleted_at IS NULL
    `
    if (!account) throw new ImportError(`ITEM_NOT_FOUND`, `Account not found`)
    if (!isCurrencyCode(account.currency)) {
      throw new ImportError(
        `INVALID_REQUEST`,
        `A bank statement goes into an account in a national currency, not ${account.currency}`,
      )
    }
    const kinds = await categoryKinds(tx, context.groupId, [
      parsed.expenseCategoryId,
      parsed.incomeCategoryId,
    ])
    const expense = kinds.get(parsed.expenseCategoryId)?.kind
    const income = kinds.get(parsed.incomeCategoryId)?.kind
    if (expense === undefined || income === undefined) {
      throw new ImportError(`ITEM_NOT_FOUND`, `Category not found`)
    }
    if (expense !== CategoryKind.EXPENSE) {
      throw new ImportError(`INVALID_REQUEST`, `Expenses need an expense category`)
    }
    if (income !== CategoryKind.INCOME) {
      throw new ImportError(`INVALID_REQUEST`, `Income needs an income category`)
    }
    if (columns) await assertColumnsAsked(tx, context.groupId, columns)
    return {
      accountId: parsed.accountId,
      currency: account.currency,
      expenseCategoryId: parsed.expenseCategoryId,
      incomeCategoryId: parsed.incomeCategoryId,
      ...(columns ? { columns } : {}),
    } satisfies StatementOptions
  },
  async review(tx, values, context) {
    return await reviewStatement(tx, values, context.groupId, context.options as StatementOptions)
  },
  async commit(tx, values, context) {
    const options = context.options as StatementOptions
    const [account] = await tx<{ currency: string }[]>`
      SELECT currency FROM accounts
      WHERE id = ${options.accountId} AND group_id = ${context.groupId} AND deleted_at IS NULL
    `
    if (!account) throw new ImportError(`ITEM_NOT_FOUND`, `Account not found`)
    if (account.currency !== options.currency) {
      throw new ImportError(
        `IMPORT_REFUSED`,
        `The account's currency changed to ${account.currency} since the upload`,
      )
    }
    if (options.columns) await saveFormat(tx, context.importId, context.groupId, options)
    const others = await chosenCounterparts(tx, values, context.choices, context.groupId, options)
    const categoryIds = values.map((value, index) =>
      context.choices[index]?.category ||
      (value.amount < 0 ? options.expenseCategoryId : options.incomeCategoryId)
    )
    const kinds = await categoryKinds(tx, context.groupId, [...new Set(categoryIds)])
    // A row saved with a category choice teaches the household's payee memory; the last row of a
    // payee wins. Every category is checked below, before anything is written.
    const remembered = new Map<string, string>()
    const transfers: Record<string, unknown>[] = []
    const ids: string[] = []
    const rows = values.flatMap((value, index) => {
      const other = others[index]
      // A transfer has no category: the row's choice is ignored, never checked.
      if (other !== null) {
        const sides = transferSides(value, other, options.accountId)
        const id = uuidV7()
        ids.push(id)
        transfers.push({
          id,
          group_id: context.groupId,
          from_account_id: sides.from,
          to_account_id: sides.to,
          sent_amount: Math.abs(value.amount),
          received_amount: Math.abs(value.amount),
          converted: false,
          memo: value.memo,
          date: sides.date,
          change_sequence: context.changeSequence,
          created_by_user_id: context.actorId,
          updated_by_user_id: context.actorId,
          import_batch_id: context.importId,
        })
        return []
      }
      const kind = value.amount < 0 ? TransactionKind.EXPENSE : TransactionKind.INCOME
      const category = kinds.get(categoryIds[index])
      if (category === undefined) throw new ImportError(`ITEM_NOT_FOUND`, `Category not found`)
      if (!categoryFitsKind(kind, category.kind)) {
        throw new ImportError(`INVALID_REQUEST`, `An expense needs an expense category`)
      }
      const key = memoryKey(value.payee)
      // An archived category is saved on the entry but never remembered: the review would never
      // suggest it, and it would replace the payee's live choice.
      if (context.choices[index]?.category && key !== `` && !category.archived) {
        remembered.set(key, categoryIds[index])
      }
      const id = uuidV7()
      ids.push(id)
      return [{
        id,
        group_id: context.groupId,
        account_id: options.accountId,
        category_id: categoryIds[index],
        kind,
        account_amount: value.amount,
        amount: value.amount,
        currency: options.currency,
        converted: false,
        memo: value.memo,
        date: value.date,
        change_sequence: context.changeSequence,
        created_by_user_id: context.actorId,
        updated_by_user_id: context.actorId,
        bank_reference: value.reference,
        import_batch_id: context.importId,
      }]
    })
    for (let start = 0; start < rows.length; start += WRITE_BATCH) {
      await tx`INSERT INTO transactions ${tx(rows.slice(start, start + WRITE_BATCH))}`
    }
    for (let start = 0; start < transfers.length; start += WRITE_BATCH) {
      await tx`INSERT INTO transfers ${tx(transfers.slice(start, start + WRITE_BATCH))}`
    }
    // As the entry's delete does, for many at once: each entry a transfer replaced goes to the
    // deleted list with its version grown by one and its tombstone, marked so the undo restores it.
    const replaced = others.flatMap((other) => other === null ? [] : [other.id])
    for (let start = 0; start < replaced.length; start += WRITE_BATCH) {
      const gone = await tx<{ id: string }[]>`
        UPDATE transactions
        SET deleted_at = CURRENT_TIMESTAMP,
            version = version + 1,
            updated_by_user_id = ${context.actorId},
            updated_at = CURRENT_TIMESTAMP,
            change_sequence = ${context.changeSequence}::bigint,
            replaced_by_import_id = ${context.importId}
        WHERE group_id = ${context.groupId} AND deleted_at IS NULL
          AND id IN ${tx(replaced.slice(start, start + WRITE_BATCH))}
        RETURNING id
      `
      await recordTombstones(
        tx,
        context.groupId,
        `transactions`,
        gone.map((row) => row.id),
        context.changeSequence,
      )
    }
    await rememberPayees(tx, context.groupId, context.actorId, remembered)
    // A household whose plan lapsed has no room: it keeps reading, but adds nothing. The plan counts
    // live entries and transfers together, so a transfer that replaced an entry counts once.
    const cap = context.allowances.maxTransactions
    if (cap !== null && ids.length > 0) {
      const used = await countPlanTransactions(tx, context.groupId) - 1
      assertRoomFor(`maxTransactions`, cap, used, context.role)
    }
    return ids
  },
  async undo(tx, ids, context) {
    // As the entry's delete does, for many at once: each live entry of this batch goes to the
    // deleted list with its version grown by one and its tombstone, stamped with the undo's change.
    for (let start = 0; start < ids.length; start += WRITE_BATCH) {
      const batch = ids.slice(start, start + WRITE_BATCH)
      const gone = await tx<{ id: string }[]>`
        UPDATE transactions
        SET deleted_at = CURRENT_TIMESTAMP,
            version = version + 1,
            updated_by_user_id = ${context.actorId},
            updated_at = CURRENT_TIMESTAMP,
            change_sequence = ${context.changeSequence}::bigint
        WHERE group_id = ${context.groupId} AND import_batch_id = ${context.importId}
          AND deleted_at IS NULL AND id IN ${tx(batch)}
        RETURNING id
      `
      await recordTombstones(
        tx,
        context.groupId,
        `transactions`,
        gone.map((row) => row.id),
        context.changeSequence,
      )
      const transfers = await tx<{ id: string }[]>`
        UPDATE transfers
        SET deleted_at = CURRENT_TIMESTAMP,
            version = version + 1,
            updated_by_user_id = ${context.actorId},
            updated_at = CURRENT_TIMESTAMP,
            change_sequence = ${context.changeSequence}::bigint
        WHERE group_id = ${context.groupId} AND import_batch_id = ${context.importId}
          AND deleted_at IS NULL AND id IN ${tx(batch)}
        RETURNING id
      `
      await recordTombstones(
        tx,
        context.groupId,
        `transfers`,
        transfers.map((row) => row.id),
        context.changeSequence,
      )
    }
    // As the entry's restore does: each entry a transfer of this batch replaced comes back from the
    // deleted list, stamped with the undo's change so devices put it back over its tombstone. One
    // purged since is gone for good, and one saved by an import undone since stays deleted.
    await tx`
      UPDATE transactions
      SET deleted_at = NULL,
          version = version + 1,
          updated_by_user_id = ${context.actorId},
          updated_at = CURRENT_TIMESTAMP,
          change_sequence = ${context.changeSequence}::bigint,
          replaced_by_import_id = NULL
      WHERE group_id = ${context.groupId} AND replaced_by_import_id = ${context.importId}
        AND deleted_at IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM imports
          WHERE imports.id = transactions.import_batch_id AND imports.status = ${ImportStatus.UNDONE}
        )
    `
  },
})

/**
 * Reads a statement file: its format by content; a CSV through the built-in profile whose header
 * it matches in full, else through the household's saved format or the person's answer for its
 * header ({@link csvProfile}), else the read asks for its columns; then the balance check. Every
 * refusal is in words that name lines, never the file's text, since the admin panel shows why an
 * import failed.
 */
async function readStatementFile(
  bytes: Uint8Array,
  context: ImportReadContext,
): Promise<Result<{ statement: ParsedStatement }, string> | ImportNeedsInput> {
  const format = detectFormat(bytes)
  if (format === `pdf`) {
    return err(`PDF statements cannot be imported yet. ${FORMATS}`)
  }
  if (format === `unknown`) return err(`The file is not a bank statement. ${FORMATS}`)
  let profile
  if (format === `csv`) {
    const sample = decodeTextFile(bytes.subarray(0, SAMPLE_BYTES)).text
    profile = matchProfile(sample, builtInProfiles).find((match) => match.score === 1)?.profile
    if (!profile) {
      const chosen = await csvProfile(bytes, context)
      if (`needsInput` in chosen || !chosen.ok) return chosen
      profile = chosen.value
    }
  }
  let statement: ParsedStatement
  try {
    statement = readStatement(bytes, {
      profile,
      currency: QIF_READ_CURRENCY,
      maxBytes: BANK_STATEMENT_IMPORT_KIND.maxBytes,
      maxRows: BANK_STATEMENT_IMPORT_KIND.maxRows,
    })
  } catch (error) {
    if (error instanceof StatementError) return err(statementProblem(error, format))
    throw error
  }
  const verification = verifyStatement(statement)
  if (verification.status === `failed`) return err(balanceProblem(verification.failures))
  if (statement.rows.length === 0) return err(`The statement has no entries to import.`)
  return ok({ statement })
}

/** The formats the kind reads, for a refusal. */
const FORMATS = `Use a CSV, OFX, QIF, CAMT.053 or MT940 export from the bank.`

/** What a column choice reads of a CSV: its header row and the rows after it, in the sample. */
export interface CsvLayout {
  header: string[]
  /** The rows after the header in the file's first {@link SAMPLE_BYTES}. */
  rows: string[][]
  delimiter: CsvDelimiter
  /** The 1-based line of the header. */
  headerLine: number
  encoding: TextFileEncoding
}

/**
 * The layout of a CSV file, read from its first {@link SAMPLE_BYTES}: the delimiter and header
 * line `guessProfile` finds, or the sniffed delimiter and line 1 when it finds no profile, and
 * that guess. `null` when the sample is no CSV `parseCsv` reads.
 */
function csvLayout(
  bytes: Uint8Array,
  currency: string,
): { layout: CsvLayout; guess: StatementProfile | null } | null {
  const decoded = decodeTextFile(bytes.subarray(0, SAMPLE_BYTES))
  // A sample cut inside a line ends at the last whole one.
  const text = bytes.length > SAMPLE_BYTES
    ? decoded.text.slice(0, decoded.text.lastIndexOf(`\n`) + 1)
    : decoded.text
  const guess = guessProfile(text, currency)
  const delimiter = guess?.delimiter ?? sniffCsv(text).delimiter
  const headerLine = guess?.headerLine ?? 1
  const parsed = parseCsv(text.split(`\n`).slice(headerLine - 1).join(`\n`), { delimiter })
  if (!parsed.ok || parsed.value.length === 0) return null
  const [header, ...rows] = parsed.value
  return { layout: { header, rows, delimiter, headerLine, encoding: decoded.encoding }, guess }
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
 * The profile a CSV no built-in profile reads goes through: the household's saved format for its
 * header, else the person's answer when it names this header, else the question
 * {@link MAP_COLUMNS}. A saved format reads in the import account's currency, since it was made
 * for an account's. Only the import's own household's formats are looked at.
 */
async function csvProfile(
  bytes: Uint8Array,
  context: ImportReadContext,
): Promise<Result<StatementProfile, string> | ImportNeedsInput> {
  const options = context.options as StatementOptions | null
  if (!options) return err(`Choose the account the statement belongs to.`)
  const found = csvLayout(bytes, options.currency)
  if (!found) return err(`The file is not a valid CSV statement.`)
  const { layout, guess } = found
  const headerKey = await headerKeyOf(layout)
  const [saved] = await context.tx<{ profile: unknown }[]>`
    SELECT profile FROM statement_formats
    WHERE group_id = ${context.groupId} AND header_key = ${headerKey}
  `
  const profile = saved ? statementProfile(saved.profile) : null
  if (profile && !(profile instanceof type.errors)) {
    return ok({ ...profile, headerLine: layout.headerLine, currency: { code: options.currency } })
  }
  if (options.columns?.headerKey === headerKey) {
    return ok(statementFormat(options.columns, layout, options.currency))
  }
  return columnQuestion(layout, headerKey, guess)
}

/**
 * The question {@link MAP_COLUMNS}: the header key, the header's cells, as many of the first rows
 * as keep the payload within {@link IMPORT_INPUT_PAYLOAD_MAX_BYTES} as JSON, and `guessProfile`'s
 * guess as an answer, or `null`. Only cells of the file, which the uploader already has. A header
 * that alone is past the cap is refused in words.
 */
function columnQuestion(
  layout: CsvLayout,
  headerKey: string,
  guess: StatementProfile | null,
): Result<never, string> | ImportNeedsInput {
  const payload = {
    headerKey,
    header: layout.header,
    rows: [] as string[][],
    guess: guess && answerOf(guess, headerKey),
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

/** A guessed profile as the option keys of an answer to {@link MAP_COLUMNS}. */
function answerOf(guess: StatementProfile, headerKey: string): Record<string, string> {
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
    [`payeeColumn`, guess.payee],
    [`memoColumn`, guess.description],
    [`balanceColumn`, guess.balance],
  ] as const
  for (const [key, column] of optional) if (column !== undefined) answer[key] = String(column)
  answer.decimalMark = guess.numberFormat.decimal
  return answer
}

/**
 * The statement profile of a column choice for a CSV of `layout`, in `currency`: the amounts'
 * number format is the first `detectNumberFormat` finds in the sample's amount and balance cells
 * with the chosen decimal mark, else that mark with no grouping.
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
  const numberFormat =
    detectNumberFormat(cells).find((format) =>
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
    currency: { code: currency },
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
    ...[columns.payee, columns.memo, columns.balance].filter((column) => column !== undefined),
  ]
}

/**
 * The column choice in checked options, `null` when they name no column. All or nothing: a choice
 * needs the header key, the date column and pattern, and either an amount column or a debit and a
 * credit column; each column is named once.
 */
function columnMapping(parsed: typeof optionsSchema.infer): ColumnMapping | null {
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
  if (parsed.payeeColumn !== undefined) columns.payee = Number(parsed.payeeColumn)
  if (parsed.memoColumn !== undefined) columns.memo = Number(parsed.memoColumn)
  if (parsed.balanceColumn !== undefined) columns.balance = Number(parsed.balanceColumn)
  if (parsed.decimalMark !== undefined) columns.decimalMark = parsed.decimalMark
  const named = columnsOf(columns)
  if (new Set(named).size !== named.length) {
    throw new ImportError(`INVALID_REQUEST`, `Each column can be chosen once`)
  }
  return columns
}

/**
 * Refuses a column choice no import of the household asks for: one in `NEEDS_INPUT` for
 * {@link MAP_COLUMNS} with the same header key, which every column must lie within. The options
 * context names no import, so the header key finds it; another household's never counts.
 */
async function assertColumnsAsked(
  tx: postgres.TransactionSql,
  groupId: string,
  columns: ColumnMapping,
): Promise<void> {
  const [asked] = await tx<{ width: number }[]>`
    SELECT jsonb_array_length(input_payload->'header') AS width FROM imports
    WHERE group_id = ${groupId} AND kind = ${BANK_STATEMENT_IMPORT_KIND.id}
      AND status = ${ImportStatus.NEEDS_INPUT} AND input_reason = ${MAP_COLUMNS}
      AND input_payload->>'headerKey' = ${columns.headerKey}
    LIMIT 1
  `
  if (!asked) {
    throw new ImportError(`INVALID_REQUEST`, `No statement of the household asks for these columns`)
  }
  if (columnsOf(columns).some((column) => column >= asked.width)) {
    throw new ImportError(`INVALID_REQUEST`, `A chosen column is not in the file`)
  }
}

/**
 * Saves the import's column choice as the household's format for its header, in the save's
 * transaction: one row per household and header, the last save's profile kept. Built again from
 * the stored file, as the read built it; a choice made for another header saves nothing.
 */
async function saveFormat(
  tx: postgres.TransactionSql,
  importId: string,
  groupId: string,
  options: StatementOptions,
): Promise<void> {
  const [stored] = await tx<{ file: Uint8Array | null }[]>`
    SELECT file FROM imports WHERE id = ${importId} AND group_id = ${groupId}
  `
  const found = stored?.file ? csvLayout(stored.file, options.currency) : null
  if (!found || !options.columns) return
  if (await headerKeyOf(found.layout) !== options.columns.headerKey) return
  const profile = statementFormat(options.columns, found.layout, options.currency)
  await tx`
    INSERT INTO statement_formats (id, group_id, header_key, profile)
    VALUES (${uuidV7()}, ${groupId}, ${options.columns.headerKey},
      ${tx.json(profile as unknown as postgres.JSONValue)})
    ON CONFLICT (group_id, header_key) DO UPDATE
    SET profile = EXCLUDED.profile, updated_at = CURRENT_TIMESTAMP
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

/** Text from a statement on one line: line breaks and runs of spaces become one space. */
export function oneLine(text: string): string {
  return text.replace(/\s+/g, ` `).trim()
}

export function isCalendarDate(text: string): boolean {
  try {
    parseIsoDate(text)
    return true
  } catch {
    return false
  }
}

/**
 * The kind of each category of `ids` in the household, and whether it is archived. Archived ones
 * count, as for any entry; payee memory never learns one.
 */
async function categoryKinds(
  tx: postgres.TransactionSql,
  groupId: string,
  ids: readonly string[],
): Promise<Map<string, { kind: CategoryKind; archived: boolean }>> {
  const valid = ids.filter((id) => UUID_PATTERN.test(id))
  if (valid.length === 0) return new Map()
  const rows = await tx<{ id: string; kind: CategoryKind; archived: boolean }[]>`
    SELECT id, kind, archived_at IS NOT NULL AS archived
    FROM categories WHERE group_id = ${groupId} AND id IN ${tx(valid)}
  `
  return new Map(rows.map((row) => [row.id, { kind: row.kind, archived: row.archived }]))
}

/**
 * Marks the rows a save leaves out, in file order. A row is saved before when a live entry in the
 * account matches it: by bank reference first, then by date, amount and memo, where a row with a
 * reference only matches an entry without one (typed by hand, or brought back from an export). Each
 * stored entry matches one row only, so two equal rows in one file (two coffees on a day) are both
 * saved the first time and both skipped the next. A row left after that is skipped when it matches
 * a side of a live transfer of the account, the same amount within three days; each side matches
 * one row, and each row takes the nearest side still free. That skip is a guess, since an expense
 * may equal an unrelated transfer, so the review marks it overridable and the person may keep the
 * row; "Saved before" is final. A row left to save, or one the person may keep, gets the category
 * the household's payee memory holds for its payee as a suggestion, when that category fits the
 * row's sign. A row left to save also gets, as its `transfer`, the entry it is likely the other
 * side of: in another live account of the same currency, the opposite amount within three days,
 * each entry proposed for one row, each row taking the nearest still free.
 */
async function reviewStatement(
  tx: postgres.TransactionSql,
  values: readonly StatementValue[],
  groupId: string,
  options: StatementOptions,
): Promise<ImportReview[]> {
  const dates = values.map((value) => value.date).sort()
  const from = dates[0]
  const to = dates[dates.length - 1]
  const references = [
    ...new Set(values.flatMap((value) => value.reference === null ? [] : [value.reference])),
  ]
  const entries = await tx<{ key: string; reference: string | null }[]>`
    SELECT to_char(date, 'YYYY-MM-DD') || '|' || account_amount::text || '|' || memo AS key,
      bank_reference AS reference
    FROM transactions
    WHERE group_id = ${groupId} AND account_id = ${options.accountId} AND deleted_at IS NULL
      AND (bank_reference = ANY(${references}::text[]) OR date BETWEEN ${from}::date AND ${to}::date)
  `
  // Entries with a reference, keyed by it, and the date-amount-memo keys of the rest of each kind.
  const keysOfReference = new Map<string, string[]>()
  const referenced = new Counter()
  const unreferenced = new Counter()
  for (const entry of entries) {
    if (entry.reference === null) {
      unreferenced.add(entry.key)
      continue
    }
    referenced.add(entry.key)
    const keys = keysOfReference.get(entry.reference) ?? []
    keys.push(entry.key)
    keysOfReference.set(entry.reference, keys)
  }
  const skips: (string | null)[] = values.map((value) => {
    if (value.reference === null) return null
    const key = keysOfReference.get(value.reference)?.pop()
    if (key === undefined) return null
    // The entry this row matched by its reference matches no other row by its date and memo.
    referenced.take(key)
    return SKIP_SAVED_BEFORE
  })
  values.forEach((value, index) => {
    if (skips[index] !== null) return
    const key = keyOf(value)
    // A row with a reference never matches an entry with another one: that is another payment.
    // It may match an entry without one, typed by hand or brought back from an export.
    const saved = value.reference === null
      ? referenced.take(key) || unreferenced.take(key)
      : unreferenced.take(key)
    if (saved) skips[index] = SKIP_SAVED_BEFORE
  })
  const sides = await tx<{ day: number; amount: string }[]>`
    SELECT (date - DATE '1970-01-01') AS day,
      (CASE WHEN from_account_id = ${options.accountId} THEN -sent_amount
        ELSE received_amount END)::text AS amount
    FROM transfers
    WHERE group_id = ${groupId} AND deleted_at IS NULL
      AND (from_account_id = ${options.accountId} OR to_account_id = ${options.accountId})
      AND date BETWEEN ${from}::date - ${TRANSFER_MATCH_DAYS}::int
        AND ${to}::date + ${TRANSFER_MATCH_DAYS}::int
  `
  const sidesOfAmount = groupByAmount(sides)
  values.forEach((value, index) => {
    if (skips[index] !== null) return
    const side = takeNearest(sidesOfAmount.get(String(value.amount)), dayOf(value.date))
    if (side) skips[index] = SKIP_TRANSFER
  })
  // A row left is proposed as a transfer when another live account of the household in the same
  // currency has a live entry of the opposite amount within three days: the other side, which that
  // account's statement or a person saved as an entry. One query for the whole file.
  const left = values.filter((_, index) => skips[index] === null)
  const opposite = [...new Set(left.map((value) => String(-value.amount)))]
  const candidates = left.length === 0
    ? []
    : await tx<{ id: string; day: number; amount: string }[]>`
    SELECT transactions.id, (transactions.date - DATE '1970-01-01') AS day,
      transactions.account_amount::text AS amount
    FROM transactions
    JOIN accounts ON accounts.id = transactions.account_id AND accounts.group_id = transactions.group_id
    WHERE transactions.group_id = ${groupId} AND transactions.deleted_at IS NULL
      AND transactions.account_id <> ${options.accountId}
      AND accounts.deleted_at IS NULL AND accounts.currency = ${options.currency}
      AND transactions.account_amount = ANY(${opposite}::bigint[])
      AND transactions.date BETWEEN ${from}::date - ${TRANSFER_MATCH_DAYS}::int
        AND ${to}::date + ${TRANSFER_MATCH_DAYS}::int
    ORDER BY transactions.date, transactions.id
  `
  const candidatesOfAmount = groupByAmount(candidates)
  const transfers = values.map((value, index) =>
    skips[index] === null
      ? takeNearest(candidatesOfAmount.get(String(-value.amount)), dayOf(value.date))?.id
      : undefined
  )
  const keys = values.map((value) => memoryKey(value.payee))
  const memory = await rememberedCategories(tx, groupId, keys)
  return skips.map((skip, index) => {
    const category = memory.get(keys[index])
    const kind = values[index].amount < 0 ? TransactionKind.EXPENSE : TransactionKind.INCOME
    const overridable = skip === SKIP_TRANSFER
    const suggestions: Record<string, string> = {}
    if ((skip === null || overridable) && category && categoryFitsKind(kind, category.kind)) {
      suggestions.category = category.id
    }
    const transfer = transfers[index]
    if (transfer) suggestions.transfer = transfer
    return { skip, suggestions, overridable }
  })
}

/** A date like 2026-01-31 as days since 1970-01-01, as the review's queries answer them. */
function dayOf(date: string): number {
  return parseIsoDate(date) / 86_400_000
}

/** Each of `items`, by its amount, in their order. */
function groupByAmount<T extends { amount: string }>(items: readonly T[]): Map<string, T[]> {
  const byAmount = new Map<string, T[]>()
  for (const item of items) byAmount.set(item.amount, [...byAmount.get(item.amount) ?? [], item])
  return byAmount
}

/**
 * Takes out of `items` the one nearest to `day`, at most {@link TRANSFER_MATCH_DAYS} days away,
 * and answers it; the first of equally near ones. `undefined` when none is that near.
 */
export function takeNearest<T extends { day: number }>(
  items: T[] | undefined,
  day: number,
): T | undefined {
  if (!items) return undefined
  let nearest = -1
  for (let at = 0; at < items.length; at++) {
    const distance = Math.abs(items[at].day - day)
    if (
      distance <= TRANSFER_MATCH_DAYS &&
      (nearest === -1 || distance < Math.abs(items[nearest].day - day))
    ) nearest = at
  }
  return nearest === -1 ? undefined : items.splice(nearest, 1)[0]
}

/** An entry of another account chosen as a row's other side, as the save reads it. */
export interface Counterpart {
  id: string
  /** Its account. */
  account: string
  date: string
  /** What moved in its account, signed, in that account's currency's smallest unit. */
  amount: number
  /** Its account's currency. */
  currency: string
  /** Whether its account is live. */
  open: boolean
}

/**
 * Whether `other` can be the other side of `value` saved into the import's account: a live entry
 * of another live account in the same currency, of the opposite amount, at most
 * {@link TRANSFER_MATCH_DAYS} days apart. The same rules the review proposes by.
 */
export function counterpartFits(
  value: StatementValue,
  other: Counterpart,
  options: Pick<StatementOptions, "accountId" | "currency">,
): boolean {
  return other.account !== options.accountId && other.open &&
    other.currency === options.currency && other.amount === -value.amount &&
    Math.abs(dayOf(other.date) - dayOf(value.date)) <= TRANSFER_MATCH_DAYS
}

/**
 * The transfer a row and its other side become: from the account the money left, to the one it
 * reached, dated on the sending side.
 */
export function transferSides(
  value: StatementValue,
  other: Pick<Counterpart, "account" | "date">,
  accountId: string,
): { from: string; to: string; date: string } {
  return value.amount < 0
    ? { from: accountId, to: other.account, date: value.date }
    : { from: other.account, to: accountId, date: other.date }
}

/**
 * The entry each value's `transfer` choice names, or `null` for a row saved as an entry. Whatever
 * the choices name is checked again, as any value from outside: a malformed id or one entry named
 * by two rows is `INVALID_REQUEST`, an id that is no live entry of the household `ITEM_NOT_FOUND`,
 * and an entry that does not fit its row ({@link counterpartFits}) `INVALID_REQUEST`.
 */
async function chosenCounterparts(
  tx: postgres.TransactionSql,
  values: readonly StatementValue[],
  choices: readonly Readonly<Record<string, string>>[],
  groupId: string,
  options: StatementOptions,
): Promise<(Counterpart | null)[]> {
  const chosen = values.map((_, index) => choices[index]?.transfer ?? ``)
  const ids = chosen.filter((id) => id !== ``)
  if (ids.length === 0) return chosen.map(() => null)
  if (!ids.every((id) => UUID_PATTERN.test(id))) {
    throw new ImportError(`INVALID_REQUEST`, `A transfer must name an entry`)
  }
  if (new Set(ids).size !== ids.length) {
    throw new ImportError(`INVALID_REQUEST`, `One entry cannot be the other side of two rows`)
  }
  const found = new Map<string, Counterpart>()
  for (let start = 0; start < ids.length; start += WRITE_BATCH) {
    const rows = await tx<(Omit<Counterpart, "amount"> & { amount: string })[]>`
      SELECT transactions.id, transactions.account_id AS account,
        to_char(transactions.date, 'YYYY-MM-DD') AS date,
        transactions.account_amount::text AS amount, accounts.currency,
        accounts.deleted_at IS NULL AS open
      FROM transactions
      JOIN accounts ON accounts.id = transactions.account_id
        AND accounts.group_id = transactions.group_id
      WHERE transactions.group_id = ${groupId} AND transactions.deleted_at IS NULL
        AND transactions.id IN ${tx(ids.slice(start, start + WRITE_BATCH))}
      FOR UPDATE OF transactions
    `
    for (const row of rows) found.set(row.id, { ...row, amount: Number(row.amount) })
  }
  return chosen.map((id, index) => {
    if (id === ``) return null
    const other = found.get(id)
    if (!other) throw new ImportError(`ITEM_NOT_FOUND`, `Entry not found`)
    if (!counterpartFits(values[index], other, options)) {
      throw new ImportError(
        `INVALID_REQUEST`,
        `The entry chosen as a transfer does not match its row`,
      )
    }
    return other
  })
}

/** A row's date, amount and memo, as the review's query keys a stored entry. */
function keyOf(value: StatementValue): string {
  return `${value.date}|${value.amount}|${value.memo}`
}

/** How many of each key are left to match. */
export class Counter {
  private readonly counts = new Map<string, number>()

  add(key: string): void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1)
  }

  /** Takes one `key`, answering whether one was left. */
  take(key: string): boolean {
    const count = this.counts.get(key) ?? 0
    if (count === 0) return false
    this.counts.set(key, count - 1)
    return true
  }
}
