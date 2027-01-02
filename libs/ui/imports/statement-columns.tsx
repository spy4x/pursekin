/**
 * The bank statement kind's answer to the question {@link MAP_COLUMNS} (`docs/imports.md`, "The
 * bank statement kind"): which column of an unknown CSV holds the date, the amount or money out and
 * money in, the currency, the payee, the memo and the balance, with the file's date order and
 * number format, and a preview of the first rows read the way the server will read them. The page
 * around it, with "Read again", is the generic one (`NeedsInput` in `import-screen.tsx`).
 *
 * @module
 */
import type { JSX } from "preact"
import { useState } from "preact/hooks"
import { type } from "arktype"
import { useFormat } from "@spy4x/preact-ui/format"
import {
  type ColumnMap,
  type ImportField,
  ImportMapper,
  type ImportPreviewRow,
  type ImportSetting,
} from "@spy4x/preact-ui/import-mapper"
import type { Translator } from "@spy4x/platform/universal/i18n"
import {
  detectNumberFormat,
  formatMoney,
  isCurrencyCode,
  NEGATIVE_STYLES,
  type NumberFormatGuess,
  parseAmount,
} from "@spy4x/platform/universal/money"
import {
  DATE_PATTERNS,
  type DatePattern,
  detectDatePatterns,
  parseDateWithPattern,
} from "@spy4x/time/date"
import { amountDecimals } from "@domain/money"
import {
  type ColumnQuestion,
  columnQuestionSchema,
  MAP_COLUMNS,
  PICK_QIF_DATE_ORDER,
} from "@domain/transactions"
import { useAppText } from "../shell/i18n.ts"
import { StatementAiRead } from "./statement-ai-read.tsx"
import {
  qifDateOrderInitial,
  qifDateOrderQuestionOf,
  qifDateOrderReady,
  QifDateOrderStep,
} from "./statement-date-order.tsx"
import type { ImportKindInput, ImportOptions } from "./import-kinds.ts"
import type { StatementImportData } from "./statement-import.tsx"

/** The upload's options the answer keeps, since it replaces the stored options. */
const UPLOAD_KEYS = [`accountId`, `expenseCategoryId`, `incomeCategoryId`] as const

/**
 * The option keys of an answer: `COLUMN_KEYS` in `libs/server/transactions/statement-file.ts`
 * without `headerLine`, `delimiter`, `group` and `learnedBy`. The screen answers on the header line
 * and delimiter the server asked about, so its preview of `rows` reads what the server will read.
 */
const ANSWER_KEYS = [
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
] as const

/** The option keys that name a column, each of which a column may fill only once. */
const COLUMN_FIELDS = [
  `dateColumn`,
  `amountColumn`,
  `debitColumn`,
  `creditColumn`,
  `currencyColumn`,
  `payeeColumn`,
  `memoColumn`,
  `balanceColumn`,
] as const

/** The amount's column keys when amounts are in one column, and in two. */
const ONE_COLUMN = [`amountColumn`] as const
const TWO_COLUMNS = [`debitColumn`, `creditColumn`] as const

/** How many of the question's rows the preview reads. */
const PREVIEW_ROWS = 10

/** Isolates a file's text inside a sentence, so it keeps its order in a right-to-left one. */
const isolated = (text: string) => `⁨${text}⁩`

/** The question's payload, `null` when it is not one the page can draw. */
function questionOf(reason: string, payload: unknown): ColumnQuestion | null {
  if (reason !== MAP_COLUMNS) return null
  const question = columnQuestionSchema(payload)
  return question instanceof type.errors ? null : question
}

/**
 * The answer before the person touched it: the upload's account and categories from the stored
 * options `saved`, since the answer replaces them, then the header key and the server's guess;
 * without a guess, the first date order, a point for decimals and no column.
 */
export function columnsInitial(saved: unknown, reason: string, payload: unknown): ImportOptions {
  const value: ImportOptions = {}
  const stored = typeof saved === `object` && saved !== null ? saved as Record<string, unknown> : {}
  for (const key of UPLOAD_KEYS) {
    if (typeof stored[key] === `string`) value[key] = stored[key]
  }
  const question = questionOf(reason, payload)
  if (!question) return value
  value.datePattern = DATE_PATTERNS[0]
  value.decimalMark = `.`
  for (const key of ANSWER_KEYS) {
    const guessed = question.guess?.[key]
    if (guessed !== undefined) value[key] = guessed
  }
  if (
    (question.datePatterns && question.datePatterns.length > 1) ||
    (question.guess?.dateColumn !== undefined && question.guess.datePattern === undefined)
  ) {
    value.datePattern = ``
  }
  value.headerKey = question.headerKey
  return value
}

/**
 * Whether the answer can be sent: a date column and its order, and an amount column or both a
 * money out and a money in column, each column chosen once.
 */
export function columnsReady(value: ImportOptions): boolean {
  const two = TWO_COLUMNS.some((key) => value[key] !== undefined)
  if (two && value.amountColumn !== undefined) return false
  const required = [
    value.headerKey,
    value.datePattern,
    value.dateColumn,
    ...(two ? TWO_COLUMNS : ONE_COLUMN).map((key) => value[key]),
  ]
  if (required.some((part) => !part)) return false
  const chosen = COLUMN_FIELDS.map((key) => value[key]).filter((column) => column !== undefined)
  return new Set(chosen).size === chosen.length
}

/**
 * A date order as its option reads: 31 December 2026 written in it. The 31st tells day from month,
 * so each pattern reads differently, and the label stays short enough for the settings' grid.
 */
export function datePatternLabel(pattern: DatePattern): string {
  const example = pattern.replace(`YYYY`, `2026`).replace(`YY`, `26`).replace(`MM`, `12`)
    .replace(`DD`, `31`)
  // Digits and dots read left to right in any language.
  return `⁦${example}⁩`
}

/**
 * The amounts' number format, as `statementFormat` on the server picks it: the first format
 * `detectNumberFormat` finds in the amount and balance cells with the chosen decimal mark, else
 * that mark with no grouping. A cell that is no amount, as in a total line, does not count.
 */
function numberFormatOf(question: ColumnQuestion, value: ImportOptions): NumberFormatGuess {
  const decimal = value.decimalMark === `,` ? `,` : `.`
  const columns = [...ONE_COLUMN, ...TWO_COLUMNS, `balanceColumn` as const]
    .map((key) => value[key])
    .filter((column) => column !== undefined)
    .map(Number)
  const cells = columns.flatMap((column) => question.rows.map((row) => row[column] ?? ``))
    .filter((cell) => detectNumberFormat([cell]).length > 0)
  return detectNumberFormat(cells).find((format) => format.decimal === decimal) ??
    { decimal, group: `` }
}

/** How the preview writes a day and an amount in the person's format. */
export interface PreviewFormat {
  /** A `YYYY-MM-DD` day. */
  day(iso: string): string
  /** An amount in the account currency's smallest unit, signed. */
  money(amount: number): string
}

/**
 * The first rows as the server will read them with `value`, line by line: each chosen column's
 * cell, the date and amounts written in `format`, and why a row would not read. Without the
 * account's `currency`, amounts show as the file writes them.
 */
export function previewRows(
  t: Translator<string>,
  question: ColumnQuestion,
  value: ImportOptions,
  currency: string | null,
  format: PreviewFormat,
): ImportPreviewRow[] {
  const numberFormat = numberFormatOf(question, value)
  const read = (text: string) =>
    currency === null
      ? null
      : parseAmount(text, currency, numberFormat, { negatives: [...NEGATIVE_STYLES] })
  const headerLine = question.headerLine ?? 1
  const rows: ImportPreviewRow[] = []
  for (const [index, cells] of question.rows.entries()) {
    if (rows.length === PREVIEW_ROWS) break
    if (cells.every((cell) => cell.trim() === ``)) continue
    const cell = (key: string) =>
      value[key] === undefined ? `` : (cells[Number(value[key])] ?? ``).trim()
    const values: Record<string, string> = {}
    const errors: string[] = []
    const badAmount = (text: string) =>
      errors.push(t.t(`ImportStatement.rowBadAmount`, { value: isolated(text) }))
    for (const key of [`payeeColumn`, `memoColumn`]) values[key] = cell(key)
    if (value.dateColumn !== undefined) {
      const text = cell(`dateColumn`)
      if (!value.datePattern) {
        values.dateColumn = text
      } else {
        const day = parseDateWithPattern(text, value.datePattern as DatePattern)
        values.dateColumn = day ? format.day(day) : text
        if (!day) errors.push(t.t(`ImportStatement.rowBadDate`, { value: isolated(text) }))
      }
    }
    if (value.amountColumn !== undefined) {
      const text = cell(`amountColumn`)
      const amount = read(text)
      values.amountColumn = amount?.ok ? format.money(amount.value) : text
      if (amount && !amount.ok) badAmount(text)
    }
    if (value.debitColumn !== undefined && value.creditColumn !== undefined) {
      // As the statement reader does: either sign takes money out of a money out column.
      const out = cell(`debitColumn`)
      const into = cell(`creditColumn`)
      const debit = out ? read(out) : null
      const credit = into ? read(into) : null
      values.debitColumn = debit?.ok && out ? format.money(-Math.abs(debit.value)) : out
      values.creditColumn = credit?.ok && into ? format.money(Math.abs(credit.value)) : into
      if (debit && !debit.ok) badAmount(out)
      else if (credit && !credit.ok) badAmount(into)
      else if (!out && !into) errors.push(t.t(`ImportStatement.rowNoAmount`))
      else if (debit?.ok && credit?.ok && debit.value !== 0 && credit.value !== 0) {
        errors.push(t.t(`ImportStatement.rowBothAmounts`))
      }
    }
    if (value.currencyColumn !== undefined) {
      const text = cell(`currencyColumn`)
      values.currencyColumn = text
      if (text !== ``) {
        if (!isCurrencyCode(text)) {
          errors.push(t.t(`ImportStatement.rowBadCurrency`, { value: isolated(text) }))
        } else if (currency !== null && text !== currency) {
          errors.push(
            t.t(`ImportReason.accountCurrency`, {
              held: isolated(currency),
              stated: isolated(text),
            }),
          )
        }
      }
    }
    if (value.balanceColumn !== undefined) {
      const text = cell(`balanceColumn`)
      const balance = text ? read(text) : null
      values.balanceColumn = balance?.ok ? format.money(balance.value) : text
      if (balance && !balance.ok) badAmount(text)
    }
    rows.push({ line: headerLine + index + 1, values, errors })
  }
  return rows
}

/** Date patterns fitting non-empty cells in `column`, one per distinct reading sequence. */
function rivalDatePatterns(rows: readonly (readonly string[])[], column: number): DatePattern[] {
  const cells = rows.map((row) => (row[column] ?? ``).trim()).filter((cell) => cell !== ``)
  const seen = new Set<string>()
  const rivals: DatePattern[] = []
  for (const pattern of detectDatePatterns(cells)) {
    const reading = cells.map((cell) => parseDateWithPattern(cell, pattern)).join(`|`)
    if (seen.has(reading)) continue
    seen.add(reading)
    rivals.push(pattern)
  }
  return rivals
}

/** First non-empty cell in `column` read differently by `rivals`, or `null` if none does. */
function distinguishingDateCell(
  rows: readonly (readonly string[])[],
  column: number,
  rivals: readonly DatePattern[],
): string | null {
  const cells = rows.map((row) => (row[column] ?? ``).trim()).filter((cell) => cell !== ``)
  return cells.find((cell) => {
    const parsed = rivals.map((pattern) => parseDateWithPattern(cell, pattern))
    return parsed.every((day) => day !== null) && new Set(parsed).size > 1
  }) ?? null
}

/** The currency of the import's account: the account's own, else the one the server stored. */
function currencyOf(data: StatementImportData): string | null {
  const saved = typeof data.saved === `object` && data.saved !== null
    ? data.saved as Record<string, unknown>
    : {}
  const account = data.accounts.find((candidate) => candidate.id === saved.accountId)
  return account?.currency ?? (typeof saved.currency === `string` ? saved.currency : null)
}

interface ColumnsFormProps {
  data: StatementImportData
  question: ColumnQuestion
  value: ImportOptions
  onChange(value: ImportOptions): void
  disabled: boolean
}

/**
 * The column choice: the file settings, a select per field and the preview. Switching "Amounts
 * are" keeps each choice's columns aside, so switching back restores them, and only the shown
 * choice's columns are in the value sent.
 */
function ColumnsForm({ data, question, value, onChange, disabled }: ColumnsFormProps): JSX.Element {
  const t = useAppText()
  const format = useFormat()
  const [two, setTwo] = useState(() => TWO_COLUMNS.some((key) => value[key] !== undefined))
  const [aside, setAside] = useState<ImportOptions>({})
  const currency = currencyOf(data)
  const utc = format.utc()
  const fields: ImportField[] = [
    { key: `dateColumn`, label: t.t(`ImportStatement.fieldDate`), required: true },
    ...(two
      ? [
        {
          key: `debitColumn`,
          label: t.t(`ImportStatement.fieldMoneyOut`),
          required: true,
          numeric: true,
        },
        {
          key: `creditColumn`,
          label: t.t(`ImportStatement.fieldMoneyIn`),
          required: true,
          numeric: true,
        },
      ]
      : [
        {
          key: `amountColumn`,
          label: t.t(`ImportStatement.fieldAmount`),
          required: true,
          numeric: true,
        },
      ]),
    { key: `currencyColumn`, label: t.t(`ImportStatement.fieldCurrency`) },
    { key: `payeeColumn`, label: t.t(`ImportStatement.fieldPayee`) },
    { key: `memoColumn`, label: t.t(`ImportStatement.fieldMemo`) },
    { key: `balanceColumn`, label: t.t(`ImportStatement.fieldBalance`), numeric: true },
  ]
  const map: ColumnMap = Object.fromEntries(
    fields.map((
      field,
    ) => [field.key, value[field.key] === undefined ? null : Number(value[field.key])]),
  )
  const dateRivals: DatePattern[] = value.dateColumn === undefined
    ? []
    : question.datePatterns && question.datePatterns.length > 1 &&
        value.dateColumn === question.guess?.dateColumn
    ? question.datePatterns
    : rivalDatePatterns(question.rows, Number(value.dateColumn))
  const ambiguous = dateRivals.length > 1 && value.dateColumn !== undefined &&
    (!value.datePattern || dateRivals.includes(value.datePattern as DatePattern))
  const sampleCell = ambiguous
    ? distinguishingDateCell(question.rows, Number(value.dateColumn), dateRivals)
    : null
  const datePatternSetting: ImportSetting = ambiguous
    ? {
      key: `datePattern`,
      label: t.t(`ImportStatement.dateOrder`),
      value: value.datePattern ?? ``,
      options: [
        ...(!value.datePattern
          ? [{ value: ``, label: t.t(`ImportStatement.chooseDateOrder`) }]
          : []),
        ...dateRivals.map((pattern) => ({
          value: pattern,
          label: sampleCell === null
            ? datePatternLabel(pattern)
            : utc.date(`${parseDateWithPattern(sampleCell, pattern)!}T00:00:00Z`, `long`),
        })),
      ],
      ...(!value.datePattern
        ? {
          error: sampleCell === null
            ? t.t(`ImportStatement.chooseDateOrder`)
            : t.t(`ImportStatement.dateOrderAmbiguous`, { value: isolated(sampleCell) }),
        }
        : {}),
    }
    : {
      key: `datePattern`,
      label: t.t(`ImportStatement.dateOrder`),
      value: value.datePattern || DATE_PATTERNS[0],
      options: DATE_PATTERNS.map((pattern) => ({
        value: pattern,
        label: datePatternLabel(pattern),
      })),
    }
  const settings: ImportSetting[] = [
    {
      key: `amounts`,
      label: t.t(`ImportStatement.amountsIn`),
      value: two ? `two` : `one`,
      options: [
        { value: `one`, label: t.t(`ImportStatement.amountsOne`) },
        { value: `two`, label: t.t(`ImportStatement.amountsTwo`) },
      ],
    },
    datePatternSetting,
    {
      key: `decimalMark`,
      label: t.t(`ImportStatement.numberFormat`),
      value: value.decimalMark ?? `.`,
      options: [
        // The examples say it in any language; isolated, as digits read left to right.
        { value: `.`, label: `⁦1,234.56⁩` },
        { value: `,`, label: `⁦1.234,56⁩` },
      ],
    },
  ]

  const choose = (key: string, column: number | null) => {
    const next = { ...value }
    if (column === null) delete next[key]
    else next[key] = String(column)
    // A date column with rival readings requires picking one; otherwise take the only fit.
    if (key === `dateColumn`) {
      if (column === null) {
        if (!next.datePattern) next.datePattern = DATE_PATTERNS[0]
      } else {
        const rivals = rivalDatePatterns(question.rows, column)
        if (rivals.length > 1) {
          next.datePattern = ``
        } else if (rivals.length === 1 && !rivals.includes(next.datePattern as DatePattern)) {
          next.datePattern = rivals[0]
        } else if (rivals.length === 0 && !next.datePattern) {
          next.datePattern = DATE_PATTERNS[0]
        }
      }
    }
    onChange(next)
  }

  const set = (key: string, setting: string) => {
    if (key !== `amounts`) return onChange({ ...value, [key]: setting })
    const toTwo = setting === `two`
    if (toTwo === two) return
    const next = { ...value, ...aside }
    const kept: ImportOptions = {}
    for (const leaving of toTwo ? ONE_COLUMN : TWO_COLUMNS) {
      if (next[leaving] !== undefined) kept[leaving] = next[leaving]
      delete next[leaving]
    }
    setAside(kept)
    setTwo(toTwo)
    onChange(next)
  }

  return (
    <fieldset disabled={disabled} class="min-w-0" data-e2e="statement-columns">
      <ImportMapper
        id="statement-columns"
        header={question.header}
        sample={question.rows}
        fields={fields}
        value={map}
        onChange={choose}
        settings={settings}
        onSettingsChange={set}
        preview={previewRows(t, question, value, currency, {
          day: (iso) => utc.date(`${iso}T00:00:00Z`),
          money: (amount) =>
            formatMoney(amount, currency!, format.locale, { decimals: amountDecimals(currency!) }),
        })}
      />
    </fieldset>
  )
}

/**
 * The AI read's step, when the question names the server's AI provider and the app can ask it,
 * above the column choice. A refused reply's guess replaces the choice: the form is drawn anew, so
 * "Amounts are" follows the guess.
 */
function ColumnsStep(props: ColumnsFormProps): JSX.Element {
  const { data, question, onChange, disabled } = props
  const [drawn, setDrawn] = useState(0)
  const [override, setOverride] = useState<{ base: ColumnQuestion; active: ColumnQuestion } | null>(
    null,
  )
  const activeQuestion = override?.base === question ? override.active : question
  const guess = (guess: Record<string, string>) => {
    const nextQuestion = { ...question, guess }
    if (guess.dateColumn !== question.guess?.dateColumn || guess.datePattern !== undefined) {
      delete nextQuestion.datePatterns
    }
    setOverride({ base: question, active: nextQuestion })
    onChange(columnsInitial(data.saved, MAP_COLUMNS, nextQuestion))
    setDrawn((count) => count + 1)
  }
  return (
    <>
      {question.aiProvider && data.ai && (
        <StatementAiRead
          ai={data.ai}
          provider={question.aiProvider}
          disabled={disabled}
          onGuess={guess}
        />
      )}
      <ColumnsForm key={drawn} {...props} question={activeQuestion} />
    </>
  )
}

/** The statement kind's answer to what its read asked, with the household's `data`. */
export function statementColumnsInput(data: StatementImportData): ImportKindInput {
  return {
    describe: (t, reason) =>
      reason === PICK_QIF_DATE_ORDER
        ? t.t(`ImportStatement.describeQifDateOrder`)
        : reason === MAP_COLUMNS
        ? t.t(`ImportStatement.describeColumns`)
        : t.t(`Import.needsInputCode`, { reason }),
    initial: (reason, payload) =>
      reason === PICK_QIF_DATE_ORDER
        ? qifDateOrderInitial(data.saved)
        : columnsInitial(data.saved, reason, payload),
    render({ reason, payload, value, onChange, disabled }) {
      if (reason === PICK_QIF_DATE_ORDER) {
        const question = qifDateOrderQuestionOf(reason, payload)
        if (!question) return null
        return (
          <QifDateOrderStep
            question={question}
            value={value}
            onChange={onChange}
            disabled={disabled}
          />
        )
      }
      const question = questionOf(reason, payload)
      if (!question) return null
      return (
        <ColumnsStep
          data={data}
          question={question}
          value={value}
          onChange={onChange}
          disabled={disabled}
        />
      )
    },
    ready: (value) =>
      value.headerKey !== undefined ? columnsReady(value) : qifDateOrderReady(value),
  }
}
