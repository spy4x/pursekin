import { type } from "arktype"
import { type GroupImportIssue, plainEntryProblem } from "@domain/groups"
import { CategoryKind } from "@domain/categories"
import { accountCurrencyCode } from "@domain/money"
import {
  hasUnsafeTextCharacters,
  hasUnstorableTextCharacters,
} from "@spy4x/platform/universal/text"
import { statementProfile } from "@spy4x/bank-statements"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { fieldErrors } from "@spy4x/validation"
import { TRANSACTION_AMOUNT_MAX, TRANSACTION_PARTS_MAX, TRANSACTION_TAG_MAX } from "./limits.ts"
import { TransactionKind } from "./transaction.ts"
import { TransactionError, type TransactionErrorCode } from "./errors.ts"
import { calendarDate, parseTransactionRequest } from "./schemas.ts"
import { partsRefusal, tooManyTags } from "./internal.ts"
import { assertEntryReferences, assertPartCategories } from "./fields.ts"

/** A stored amount: a whole number of the smallest unit, signed by the kind, never zero (R5). */
const signedAmount =
  `${-TRANSACTION_AMOUNT_MAX} <= number.integer <= ${TRANSACTION_AMOUNT_MAX}` as const

/**
 * One entry in a household's export file: what the server stored, both amounts and the conversion
 * flag included, so an import keeps them as they were and never converts again (R4). Its account,
 * category and tags are named by their ids in the same file. Never a person, a version or a deleted
 * entry.
 */
export const transactionExportEntrySchema = type({
  id: UUID_PATTERN,
  accountId: UUID_PATTERN,
  categoryId: UUID_PATTERN,
  kind: `1 <= number.integer <= 2`,
  accountAmount: signedAmount,
  amount: signedAmount,
  currency: accountCurrencyCode,
  converted: `boolean`,
  memo: `string`,
  date: calendarDate,
  // Optional, so a file written before entries had tags still reads.
  "tagIds?": type(UUID_PATTERN).array(),
  // The split of a split entry in position order; absent for an entry that is not split.
  "parts?": type({
    categoryId: UUID_PATTERN,
    amount: signedAmount,
    accountAmount: signedAmount,
    "+": `reject`,
  }).array(),
  createdAt: `string.date.iso.parse`,
  updatedAt: `string.date.iso.parse`,
  "+": `reject`,
})
export type TransactionExportEntry = typeof transactionExportEntrySchema.infer

/** What a refusal calls each field of an entry in a file. */
const TRANSACTION_EXPORT_LABELS = {
  id: `id`,
  accountId: `account`,
  categoryId: `category`,
  kind: `kind`,
  accountAmount: `account amount`,
  amount: `amount`,
  currency: `currency`,
  converted: `converted flag`,
  memo: `memo`,
  date: `date`,
  tagIds: `tags`,
  "tagIds[]": `tag id`,
  parts: `parts`,
  "parts[]": `part`,
  createdAt: `creation date`,
  updatedAt: `last change date`,
}

/**
 * Checks one entry of a file with the rules of a write: the memo's, and both amounts signed by the
 * kind, an expense below zero and an income above (R5). A split's parts are checked as a write
 * checks them ({@link transactionPartsProblem}, by the parse), each part's amount with the entry's sign, each
 * account amount with it or 0, and the account amounts adding up to the entry's. `parts: []` is
 * not split. Throws `TransactionError`.
 */
export function parseTransactionExportEntry(entry: unknown): TransactionExportEntry {
  // The schema checks every item of a list, so a huge `tagIds` or `parts` is refused before it runs.
  const { tagIds, parts: fileParts } = (entry ?? {}) as { tagIds?: unknown; parts?: unknown }
  if (Array.isArray(tagIds) && tagIds.length > TRANSACTION_TAG_MAX) throw tooManyTags()
  if (Array.isArray(fileParts) && fileParts.length > TRANSACTION_PARTS_MAX) {
    throw partsRefusal(`partsCount`)
  }
  const shape = transactionExportEntrySchema(entry)
  if (shape instanceof type.errors) {
    throw new TransactionError(
      `INVALID_REQUEST`,
      plainEntryProblem(shape, `entry`, TRANSACTION_EXPORT_LABELS),
      fieldErrors(shape),
    )
  }
  const parsed = parseTransactionRequest(
    transactionExportEntrySchema,
    entry,
  ) as TransactionExportEntry
  const sign = parsed.kind === TransactionKind.EXPENSE ? -1 : 1
  for (const field of [`amount`, `accountAmount`] as const) {
    if (Math.sign(parsed[field]) !== sign) {
      throw new TransactionError(
        `INVALID_REQUEST`,
        `the ${TRANSACTION_EXPORT_LABELS[field]} of ${
          sign < 0 ? `an expense must be below` : `an income must be above`
        } zero`,
        { [field]: { code: `sign` } },
      )
    }
  }
  const { parts } = parsed
  if (parts !== undefined && parts.length > 0) {
    const wrongSign = parts.some((part) =>
      Math.sign(part.amount) !== sign ||
      (part.accountAmount !== 0 && Math.sign(part.accountAmount) !== sign)
    )
    if (wrongSign) {
      throw new TransactionError(
        `INVALID_REQUEST`,
        `the amounts of a part must have the entry's sign, an account amount may also be zero`,
        { parts: { code: `sign` } },
      )
    }
    const accountSum = parts.reduce((total, part) => total + BigInt(part.accountAmount), 0n)
    if (accountSum !== BigInt(parsed.accountAmount)) throw partsRefusal(`partsSum`)
  }
  return parsed
}

/** What an entry of a file points at, by its id in the file; `null` when the file has none. */
export interface EntryFileReferences {
  account(fileId: string): { currency: string } | null
  category(fileId: string): { kind: CategoryKind } | null
}

/**
 * What is wrong between a file's entries and the accounts and categories it holds, by index: an
 * account or a category the file lacks, an expense in an income category (R12, as
 * {@link assertEntryReferences} refuses it), and an entry in its account's own currency whose two
 * amounts differ or that claims a conversion. Each part of a split gets its category checked like
 * the entry's ({@link assertPartCategories}, field `parts`), and in the account's own currency its
 * account amount must be its amount.
 */
export function transactionReferenceProblems(
  entries: readonly Pick<
    TransactionExportEntry,
    | `accountId`
    | `categoryId`
    | `kind`
    | `amount`
    | `accountAmount`
    | `currency`
    | `converted`
    | `parts`
  >[],
  references: EntryFileReferences,
): { index: number; problem: string; issue: GroupImportIssue }[] {
  const problems: { index: number; problem: string; issue: GroupImportIssue }[] = []
  entries.forEach((entry, index) => {
    const found = {
      account: references.account(entry.accountId),
      category: references.category(entry.categoryId),
    }
    try {
      assertEntryReferences(entry.kind, found)
      const ids = (entry.parts ?? []).map((part) => part.categoryId)
      const kinds = new Map<string, CategoryKind>()
      for (const id of ids) {
        const category = references.category(id)
        if (category !== null) kinds.set(id, category.kind)
      }
      assertPartCategories(entry.kind, ids, kinds)
    } catch (error) {
      if (!(error instanceof TransactionError)) throw error
      const [field, { code }] = Object.entries(error.fields ?? {})[0]
      problems.push({ index, problem: messageOfReference(error.code), issue: { code, field } })
      return
    }
    const sameCurrency = entry.currency === found.account!.currency
    if (sameCurrency && (entry.amount !== entry.accountAmount || entry.converted)) {
      problems.push({
        index,
        problem: `in the account's own currency, the account amount is the amount, unconverted`,
        issue: { code: `mismatch`, field: `accountAmount` },
      })
    } else if (sameCurrency && entry.parts?.some((part) => part.amount !== part.accountAmount)) {
      problems.push({
        index,
        problem: `in the account's own currency, each part's account amount is its amount`,
        issue: { code: `mismatch`, field: `parts` },
      })
    }
  })
  return problems
}

/** A file's words for a refusal of {@link assertEntryReferences}. */
export function messageOfReference(code: TransactionErrorCode): string {
  if (code === `ACCOUNT_NOT_FOUND`) return `its account is not among the file's accounts`
  if (code === `CATEGORY_NOT_FOUND`) return `its category is not among the file's categories`
  return `an expense needs an expense category`
}

/** The longest payee key payee memory keeps, in characters (`payee_memory.payee_key`). */
export const PAYEE_KEY_MAX_LENGTH = 200

/**
 * One payee a household's statement saves remembered, in its export file: the payee's key and the
 * category last chosen for it, named by its id in the same file. Never a person.
 */
export const payeeMemoryExportEntrySchema = type({
  id: UUID_PATTERN,
  payeeKey: `0 < string <= ${PAYEE_KEY_MAX_LENGTH}`,
  categoryId: UUID_PATTERN,
  createdAt: `string.date.iso.parse`,
  updatedAt: `string.date.iso.parse`,
  "+": `reject`,
})
export type PayeeMemoryExportEntry = typeof payeeMemoryExportEntrySchema.infer

/** What a refusal calls each field of a remembered payee in a file. */
const PAYEE_MEMORY_EXPORT_LABELS = {
  id: `id`,
  payeeKey: `payee`,
  categoryId: `category`,
  createdAt: `creation date`,
  updatedAt: `last change date`,
}

/** Checks one remembered payee of a file: its shape and a payee key without hidden characters. */
export function parsePayeeMemoryExportEntry(entry: unknown): PayeeMemoryExportEntry {
  const parsed = payeeMemoryExportEntrySchema(entry)
  if (parsed instanceof type.errors) {
    throw new TransactionError(
      `INVALID_REQUEST`,
      plainEntryProblem(parsed, `remembered payee`, PAYEE_MEMORY_EXPORT_LABELS),
      fieldErrors(parsed),
    )
  }
  if (hasUnsafeTextCharacters(parsed.payeeKey)) {
    throw new TransactionError(
      `INVALID_REQUEST`,
      `the payee holds control or invisible characters`,
      { payeeKey: { code: `unsafe` } },
    )
  }
  return parsed
}

/** A file's remembered payees named twice, by index: a household remembers each payee once. */
export function payeeMemoryExportProblems(
  entries: readonly Pick<PayeeMemoryExportEntry, `payeeKey`>[],
): { index: number; problem: string }[] {
  const seen = new Set<string>()
  const problems: { index: number; problem: string }[] = []
  entries.forEach((entry, index) => {
    if (seen.has(entry.payeeKey)) problems.push({ index, problem: `the payee is remembered twice` })
    seen.add(entry.payeeKey)
  })
  return problems
}

/** The longest masked sample `statement_formats.masked_sample` keeps, in characters. */
export const STATEMENT_FORMAT_MASKED_SAMPLE_MAX_LENGTH = 65_536

/**
 * One saved bank statement format of a household, in its export file: the header key (64 hex
 * characters), the parsed CSV profile, whether the AI read learned it and the masked sample it
 * sent. Never the member who saved it.
 */
export const statementFormatExportEntrySchema = type({
  id: UUID_PATTERN,
  headerKey: /^[0-9a-f]{64}$/,
  profile: statementProfile,
  "learnedByAi?": `boolean`,
  "maskedSample?": `string <= ${STATEMENT_FORMAT_MASKED_SAMPLE_MAX_LENGTH} | null`,
  createdAt: `string.date.iso.parse`,
  updatedAt: `string.date.iso.parse`,
  "+": `reject`,
})
export type StatementFormatExportEntry = typeof statementFormatExportEntrySchema.infer

/** What a refusal calls each field of a saved statement format in a file. */
const STATEMENT_FORMAT_EXPORT_LABELS = {
  id: `id`,
  headerKey: `header key`,
  profile: `format`,
  learnedByAi: `AI flag`,
  maskedSample: `masked sample`,
  createdAt: `creation date`,
  updatedAt: `last change date`,
}

/** Whether any string nested inside `value` holds characters Postgres cannot store (NUL, lone surrogates). */
function hasUnstorableStrings(value: unknown): boolean {
  if (typeof value === `string`) return hasUnstorableTextCharacters(value)
  if (Array.isArray(value)) return value.some(hasUnstorableStrings)
  if (value !== null && typeof value === `object`) {
    return Object.values(value).some(hasUnstorableStrings)
  }
  return false
}

/** Checks one saved statement format of a file: its shape, its profile and storable text. */
export function parseStatementFormatExportEntry(entry: unknown): StatementFormatExportEntry {
  const parsed = statementFormatExportEntrySchema(entry)
  if (parsed instanceof type.errors) {
    const problem = String(parsed[0].path[0]) === `profile` && parsed[0].path.length > 1
      ? `the format is not valid`
      : plainEntryProblem(parsed, `saved statement format`, STATEMENT_FORMAT_EXPORT_LABELS)
    throw new TransactionError(`INVALID_REQUEST`, problem, fieldErrors(parsed))
  }
  if (hasUnstorableStrings(parsed.profile)) {
    throw new TransactionError(
      `INVALID_REQUEST`,
      `the format holds characters that cannot be stored`,
      { profile: { code: `unsafe` } },
    )
  }
  if (typeof parsed.maskedSample === `string` && hasUnstorableTextCharacters(parsed.maskedSample)) {
    throw new TransactionError(
      `INVALID_REQUEST`,
      `the masked sample holds characters that cannot be stored`,
      { maskedSample: { code: `unsafe` } },
    )
  }
  return parsed
}

/** A file's saved statement formats with a repeated header, by index: one format per header. */
export function statementFormatExportProblems(
  entries: readonly Pick<StatementFormatExportEntry, `headerKey`>[],
): { index: number; problem: string; issue: GroupImportIssue }[] {
  const seen = new Set<string>()
  const problems: { index: number; problem: string; issue: GroupImportIssue }[] = []
  entries.forEach((entry, index) => {
    if (seen.has(entry.headerKey)) {
      problems.push({
        index,
        problem: `another saved statement format has the same header`,
        issue: { code: `duplicate`, field: `headerKey` },
      })
    }
    seen.add(entry.headerKey)
  })
  return problems
}
