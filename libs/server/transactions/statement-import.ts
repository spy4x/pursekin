/**
 * Pursekin's bank statement import kind (`docs/imports.md`, "The bank statement kind"): a member
 * uploads a statement for one of the household's accounts, the read job parses it with
 * `@spy4x/bank-statements` and checks its balances, the check marks the rows saved before, and
 * the save writes the rest as one batch that one undo removes: entries, and a transfer for each row
 * that the person accepted as the other side of an entry in another of the household's accounts.
 * A CSV in a layout no built-in profile reads asks for its columns; the save keeps the answer as
 * the household's format for that header, and asks again when that format fails a later file.
 *
 * @module
 */

import type postgres from "postgres"
import { type } from "arktype"
import { assertRoomFor } from "@domain/billing"
import { CategoryKind } from "@domain/categories"
import { canWrite } from "@domain/groups"
import { fieldReason, ImportError, type ImportReason, ImportStatus } from "@domain/imports"
import {
  BANK_STATEMENT_IMPORT_KIND,
  categoryFitsKind,
  TRANSACTION_BANK_REFERENCE_MAX_LENGTH,
  TRANSACTION_MEMO_MAX_LENGTH,
  TransactionKind,
  TRANSFER_MATCH_DAYS,
} from "@domain/transactions"
import {
  currencyDecimals,
  isCurrencyCode,
  moneyDecimalString,
  parseAmount,
} from "@spy4x/platform/universal/money"
import { err, ok } from "@spy4x/platform/universal/result"
import { hasUnsafeTextCharacters } from "@spy4x/platform/universal/text"
import { UUID_PATTERN, uuidV7 } from "@spy4x/platform/universal/uuid"
import { parseIsoDate } from "@spy4x/time/date"
import { recordTombstones } from "@server/groups/group-changes.ts"
import {
  cellOf,
  importKind,
  type ImportReview,
  type ImportRow,
} from "@server/imports/import-kind.ts"
import { oldestDateOf, tryRequestBackfillBefore } from "@server/money/rate-backfill.ts"
import { memoryKey, rememberedCategories, rememberPayees } from "./payee-memory.ts"
import { countPlanTransactions } from "./plan-count.ts"
import {
  assertColumnsAsked,
  COLUMN_KEYS,
  COLUMN_OPTIONS,
  type ColumnMapping,
  columnMapping,
  readStatementFile,
  saveFormat,
} from "./statement-file.ts"
import { Counter, entryLabel, skipMatchesEntry, transferMatcher } from "./statement-matching.ts"

export { Counter }

/** The columns every statement reads into, whatever its format, and the mapping they take. */
export const COLUMNS = [`Date`, `Amount`, `Currency`, `Payee`, `Memo`, `Reference`, `Line`]
export const MAPPING = { date: 0, amount: 1, currency: 2, payee: 3, memo: 4, reference: 5, line: 6 }

/** The date cell of a line the read could not read: the check refuses the row by its line. */
const UNREADABLE = `unreadable`

/** Rows one statement writes: well under Postgres's 65,535 parameters at twenty columns a row. */
const WRITE_BATCH = 1_000

/** Why a review leaves a row out. */
export const SKIP_SAVED_BEFORE: ImportReason = { code: `savedBefore` }
export const SKIP_TRANSFER: ImportReason = { code: `matchesTransfer` }

const optionsSchema = type({
  accountId: UUID_PATTERN,
  expenseCategoryId: UUID_PATTERN,
  incomeCategoryId: UUID_PATTERN,
  ...COLUMN_OPTIONS,
  "+": `reject`,
})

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

/**
 * The bank statement import kind. See the module doc. Its question for a CSV's columns names
 * `aiProvider`, the server's AI provider, so the page offers the AI read; `null` offers none.
 */
export const createStatementImportKind = (aiProvider: string | null = null) =>
  importKind<StatementValue>({
    id: BANK_STATEMENT_IMPORT_KIND.id,
    label: `Entries`,
    accept: BANK_STATEMENT_IMPORT_KIND.accept,
    maxBytes: BANK_STATEMENT_IMPORT_KIND.maxBytes,
    planLimits: BANK_STATEMENT_IMPORT_KIND.planLimits,
    fields: [
      { key: `date`, label: `Date`, required: true },
      { key: `amount`, label: `Amount`, required: true },
      { key: `currency`, label: `Currency` },
      { key: `payee`, label: `Payee` },
      { key: `memo`, label: `Memo` },
      { key: `reference`, label: `Reference` },
      { key: `line`, label: `Line` },
      { key: `category`, label: `Category`, choice: true },
      { key: `transfer`, label: `Transfer`, choice: true },
    ],
    canCreate: canWrite,
    async read(bytes, context) {
      const read = await readStatementFile(bytes, context, aiProvider)
      if (`needsInput` in read || !read.ok) return read
      const { statement } = read.value
      const rows: ImportRow[] = statement.rows.map((row) => [
        row.date,
        moneyDecimalString(row.amount, currencyDecimals(row.currency)),
        statement.format === `qif` ? `` : row.currency,
        row.payee ?? ``,
        row.memo ?? ``,
        row.reference ?? ``,
        String(row.line),
      ])
      for (const { line } of statement.rowErrors) {
        rows.push([UNREADABLE, ``, ``, ``, ``, ``, String(line)])
      }
      rows.sort((a, b) => Number(a[MAPPING.line]) - Number(b[MAPPING.line]))
      return ok({ columns: [...COLUMNS], rows, mapping: { ...MAPPING } })
    },
    check(row, mapping, options) {
      const { currency } = options as StatementOptions
      const problems: ImportReason[] = []
      const date = cellOf(row, mapping, `date`)
      if (date === UNREADABLE) return err([{ code: `lineUnreadable` }])
      if (!isCalendarDate(date)) problems.push({ code: `dateInvalid` })
      const stated = cellOf(row, mapping, `currency`)
      let amount = 0
      if (stated !== `` && stated !== currency) {
        problems.push({ code: `accountCurrency`, values: { held: currency, stated } })
      } else {
        const parsed = parseAmount(cellOf(row, mapping, `amount`), currency, {
          decimal: `.`,
          group: ``,
        })
        if (!parsed.ok) {
          problems.push({ code: `amountInvalid`, values: { field: `amount`, currency } })
        } else if (parsed.value === 0) problems.push({ code: `amountZero` })
        else amount = parsed.value
      }
      const payee = oneLine(cellOf(row, mapping, `payee`))
      const memo = Array.from(
        [payee, cellOf(row, mapping, `memo`)]
          .map(oneLine).filter((part) => part !== ``).join(` · `),
      ).slice(0, TRANSACTION_MEMO_MAX_LENGTH).join(``).trim()
      if (hasUnsafeTextCharacters(memo)) {
        const field = hasUnsafeTextCharacters(payee) ? `payee` : `memo`
        problems.push(fieldReason(`fieldUnsafe`, field))
      }
      const reference = oneLine(cellOf(row, mapping, `reference`))
      if (Array.from(reference).length > TRANSACTION_BANK_REFERENCE_MAX_LENGTH) {
        const max = TRANSACTION_BANK_REFERENCE_MAX_LENGTH
        problems.push(fieldReason(`fieldTooLong`, `reference`, max))
      } else if (hasUnsafeTextCharacters(reference)) {
        problems.push(fieldReason(`fieldUnsafe`, `reference`))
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
      if (options.columns) {
        await saveFormat(tx, context.importId, context.groupId, options, context.actorId)
      }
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
          bank_account_id: options.accountId,
          bank_date: value.date,
          bank_amount: value.amount,
          bank_memo: value.memo,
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
      const oldest = oldestDateOf(values.map((value) => value.date))
      if (oldest !== null) await tryRequestBackfillBefore(tx, oldest)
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

/** The bank statement import kind with no AI provider: what reads no file, or asks without one. */
export const statementImportKind = createStatementImportKind()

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
 * household matches it against the original bank row it kept (its account, date, amount and memo,
 * alongside any bank reference), or against its current fields when it has no stored bank row
 * (typed by hand or brought back from an export): by bank reference first, then by date, amount
 * and memo, where a row with a reference only matches an entry without one. Matching against the
 * original bank row lets a renamed, edited or moved entry still skip its row on re-import. Each
 * stored entry matches one row only, so two equal rows in one file (two coffees on a day) are both
 * saved the first time and both skipped the next. A row left after that is skipped when it matches
 * a side of a live transfer of the account, the same amount within three days; each side matches
 * one row, and each row takes the nearest side still free. That skip is a guess, since an expense
 * may equal an unrelated transfer, so the review marks it overridable and the person may keep the
 * row; "Saved before" is final. A row still left is then checked in Pass 3 for a likely match
 * against live typed or repeating entries in the same account with the same amount within three
 * days, excluding entries already consumed by Pass 1; each entry matches one row, taking the
 * nearest still free, and the review marks the skip overridable (`matchesEntry`). A row left to
 * save, or one the person may keep, gets the category the household's payee memory holds for its
 * payee as a suggestion, when that category fits the row's sign. A row left to save also gets, as
 * its `transfer`, the entry it is likely the other side of: in another live account of the same
 * currency, the opposite amount within three days, each entry proposed for one row, each row
 * taking the nearest still free.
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
  const entries = await tx<{ id: string; key: string; reference: string | null }[]>`
    SELECT
      id,
      CASE WHEN bank_account_id IS NOT NULL
        THEN to_char(bank_date, 'YYYY-MM-DD') || '|' || bank_amount::text || '|' || bank_memo
        ELSE to_char(date, 'YYYY-MM-DD') || '|' || account_amount::text || '|' || memo
      END AS key,
      bank_reference AS reference
    FROM transactions
    WHERE group_id = ${groupId} AND deleted_at IS NULL
      AND (
        (bank_reference = ANY(${references}::text[])
          AND (bank_account_id IS NULL OR bank_account_id = ${options.accountId}))
        OR (bank_account_id = ${options.accountId}
          AND bank_date BETWEEN ${from}::date AND ${to}::date)
        OR (bank_account_id IS NULL AND account_id = ${options.accountId}
          AND date BETWEEN ${from}::date AND ${to}::date)
      )
  `
  // Entries with a reference, keyed by it, and the date-amount-memo keys of the rest of each kind.
  const keysOfReference = new Map<string, string[]>()
  const referenced = new Counter()
  const unreferenced = new Map<string, string[]>()
  const matchedIds = new Set<string>()
  for (const entry of entries) {
    if (entry.reference === null) {
      const ids = unreferenced.get(entry.key) ?? []
      ids.push(entry.id)
      unreferenced.set(entry.key, ids)
      continue
    }
    referenced.add(entry.key)
    const keys = keysOfReference.get(entry.reference) ?? []
    keys.push(entry.key)
    keysOfReference.set(entry.reference, keys)
  }
  const takeUnreferenced = (key: string): boolean => {
    const id = unreferenced.get(key)?.pop()
    if (id === undefined) return false
    matchedIds.add(id)
    return true
  }
  const skips: (ImportReason | null)[] = values.map((value) => {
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
      ? referenced.take(key) || takeUnreferenced(key)
      : takeUnreferenced(key)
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
  const takeSide = transferMatcher(sides)
  values.forEach((value, index) => {
    if (skips[index] !== null) return
    const side = takeSide(String(value.amount), dayOf(value.date))
    if (side) skips[index] = SKIP_TRANSFER
  })
  // Pass 3: flag remaining rows likely matching a live typed or repeating entry in the same
  // account (not imported from a bank statement or history) with the same amount within 3 days.
  const unskippedAmounts = [
    ...new Set(
      values.flatMap((value, index) => skips[index] === null ? [String(value.amount)] : []),
    ),
  ]
  if (unskippedAmounts.length > 0) {
    const manual = await tx<{
      id: string
      day: number
      date: string
      amount: string
      memo: string
      category: string
    }[]>`
      SELECT transactions.id,
        (transactions.date - DATE '1970-01-01') AS day,
        to_char(transactions.date, 'YYYY-MM-DD') AS date,
        transactions.account_amount::text AS amount,
        transactions.memo,
        categories.name AS category
      FROM transactions
      JOIN categories ON categories.id = transactions.category_id
        AND categories.group_id = transactions.group_id
      WHERE transactions.group_id = ${groupId}
        AND transactions.account_id = ${options.accountId}
        AND transactions.deleted_at IS NULL
        AND transactions.import_batch_id IS NULL
        AND transactions.bank_account_id IS NULL
        AND transactions.bank_reference IS NULL
        AND transactions.account_amount = ANY(${unskippedAmounts}::bigint[])
        AND transactions.date BETWEEN ${from}::date - ${TRANSFER_MATCH_DAYS}::int
          AND ${to}::date + ${TRANSFER_MATCH_DAYS}::int
      ORDER BY transactions.date, transactions.id
    `
    const takeManual = transferMatcher(manual.filter((entry) => !matchedIds.has(entry.id)))
    for (let distance = 0; distance <= TRANSFER_MATCH_DAYS; distance++) {
      values.forEach((value, index) => {
        if (skips[index] !== null) return
        const match = takeManual(String(value.amount), dayOf(value.date), distance)
        if (match) {
          skips[index] = skipMatchesEntry(entryLabel(match.memo, match.category), match.date)
        }
      })
    }
  }
  // A row left is proposed as a transfer when another live account of the household in the same
  // currency has a live entry of the opposite amount within three days: the other side, which that
  // account's statement or a person saved as an entry. Give every amount a turn before repeats,
  // keeping date and id order within each amount. Only proposals share this limit, never skips.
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
    ORDER BY row_number() OVER (
      PARTITION BY transactions.account_amount ORDER BY transactions.date, transactions.id
    ), transactions.account_amount
    LIMIT ${BANK_STATEMENT_IMPORT_KIND.maxRows}
  `
  const takeCandidate = transferMatcher(candidates)
  const transfers = values.map((value, index) =>
    skips[index] === null ? takeCandidate(String(-value.amount), dayOf(value.date))?.id : undefined
  )
  const keys = values.map((value) => memoryKey(value.payee))
  const memory = await rememberedCategories(tx, groupId, keys)
  return skips.map((skip, index) => {
    const category = memory.get(keys[index])
    const kind = values[index].amount < 0 ? TransactionKind.EXPENSE : TransactionKind.INCOME
    const overridable = skip?.code === `matchesTransfer` || skip?.code === `matchesEntry`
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
