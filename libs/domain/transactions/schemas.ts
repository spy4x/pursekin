import { type Type, type } from "arktype"
import { canRead, canWrite, type GroupRole } from "@domain/groups"
import { accountCurrencyCode } from "@domain/money"
import { hasUnsafeTextCharacters } from "@spy4x/platform/universal/text"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { parseIsoDate } from "@spy4x/time/date"
import { fieldErrors } from "@spy4x/validation"
import {
  LEDGER_MAX_DAYS,
  TRANSACTION_AMOUNT_MAX,
  TRANSACTION_MEMO_MAX_LENGTH,
  TRANSACTION_PARTS_MAX,
  TRANSACTION_TAG_MAX,
} from "./limits.ts"
import { TransactionError } from "./errors.ts"
import { partsRefusal, tooManyTags } from "./internal.ts"

/** A request amount: a whole number of the smallest unit above zero; the server sets the sign. */
const positiveAmount = `1 <= number.integer <= ${TRANSACTION_AMOUNT_MAX}` as const
/** A `YYYY-MM-DD` date the calendar has: `2026-02-30` is refused, not rolled into March. */
export const calendarDate: Type<string> = type(`string`).narrow((value, ctx) => {
  try {
    parseIsoDate(value)
    return true
  } catch {
    return ctx.mustBe(`a calendar date like 2026-11-30`)
  }
})
const versionField = { version: "number.integer >= 1" } as const
const groupIdField = { groupId: UUID_PATTERN } as const
const idField = { id: UUID_PATTERN } as const
/**
 * The entry's tags. Left out on an update, the tags stay; given, the set is replaced. Ids the
 * household has no tag for are ignored, as a note's are (`docs/aggregate-relations.md`).
 */
const tagIdsField = { "tagIds?": type(UUID_PATTERN).array() } as const
/**
 * The categories a split entry is shared across, in order. Left out on an update, the
 * stored parts stay, checked again against the new fields; `[]` removes the split. Amounts are
 * positive; the server sets the sign and shares the account amount.
 */
const partsField = {
  "parts?": type({ categoryId: UUID_PATTERN, amount: positiveAmount, "+": "reject" }).array(),
} as const
/**
 * What a person types into an entry: never its sign, group, author or conversion flag (R18).
 * `accountAmount` is stated only for a manual rate; left out, the server converts. The currency is
 * an ISO 4217 code or a listed coin, as an account's may be. A repeating rule's entry template
 * (`@domain/recurring`) takes the same fields.
 */
export const entryFields = {
  accountId: UUID_PATTERN,
  categoryId: UUID_PATTERN,
  kind: `1 <= number.integer <= 2`,
  amount: positiveAmount,
  currency: accountCurrencyCode,
  "accountAmount?": positiveAmount,
} as const

/**
 * The `transaction.create` payload: a client-made id, so a retry cannot add a second entry. No
 * memo is an empty one, and no date is today in the household's time zone.
 */
export const transactionCreatePayloadSchema = type({
  ...groupIdField,
  ...idField,
  ...entryFields,
  "memo?": "string",
  "date?": calendarDate,
  ...tagIdsField,
  ...partsField,
  "+": "reject",
})
/**
 * The `transaction.update` payload: every field again, and the version edited. The memo and the
 * date are required, so an edit that names neither cannot move the entry to today, convert it
 * again at today's rate or clear its memo.
 */
export const transactionUpdatePayloadSchema = type({
  ...groupIdField,
  ...idField,
  ...entryFields,
  "accountAmount?": `${positiveAmount} | null`,
  memo: "string",
  date: calendarDate,
  ...tagIdsField,
  ...partsField,
  ...versionField,
  "+": "reject",
})
/** The `transaction.delete` payload: the version the person saw when deleting. */
export const transactionDeletePayloadSchema = type({
  ...groupIdField,
  ...idField,
  ...versionField,
  "+": "reject",
})
/** The `transaction.restore` payload: nothing but a restore changes a deleted entry. */
export const transactionRestorePayloadSchema = type({ ...groupIdField, ...idField, "+": "reject" })
/** The `transaction.get` payload. */
export const transactionGetPayloadSchema = type({ ...groupIdField, ...idField, "+": "reject" })
/** The `transaction.listDeleted` payload: the household whose deleted entries are listed. */
export const transactionListDeletedPayloadSchema = type({ ...groupIdField, "+": "reject" })
/** The `transaction.ledger` payload: a period of whole days, both ends included. */
export const transactionLedgerPayloadSchema = type({
  ...groupIdField,
  from: calendarDate,
  to: calendarDate,
  "+": "reject",
})

/**
 * Validates `value` against `schema`, then trims the memo and checks its length in characters, so
 * an emoji counts as one, and refuses a memo with a control or an invisible character. A ledger
 * period that ends before it starts or is longer than {@link LEDGER_MAX_DAYS} is refused too.
 * Repeated tag ids collapse to one, and more than {@link TRANSACTION_TAG_MAX} distinct ones are
 * refused, before any write reads them. Throws `TransactionError("INVALID_REQUEST")`.
 */
export function parseTransactionRequest<S extends Type<object>>(
  schema: S,
  value: unknown,
): S["infer"] {
  const result = schema(value)
  if (result instanceof type.errors) {
    throw new TransactionError("INVALID_REQUEST", result.summary, fieldErrors(result))
  }
  const parsed = result as S["infer"] & {
    memo?: string
    from?: string
    to?: string
    tagIds?: string[]
    parts?: { categoryId: string; amount: number }[]
    amount?: number
    categoryId?: string
  }
  if (parsed.parts?.length) {
    const problem = transactionPartsProblem(parsed.parts, parsed.amount!, parsed.categoryId!)
    if (problem !== null) throw partsRefusal(problem)
  }
  if (parsed.tagIds !== undefined) {
    const tagIds = [...new Set(parsed.tagIds)]
    if (tagIds.length > TRANSACTION_TAG_MAX) throw tooManyTags()
    parsed.tagIds = tagIds
  }
  if (parsed.from !== undefined && parsed.to !== undefined) {
    const days = (parseIsoDate(parsed.to) - parseIsoDate(parsed.from)) / 86_400_000 + 1
    if (days < 1 || days > LEDGER_MAX_DAYS) {
      throw new TransactionError(
        "INVALID_REQUEST",
        `A period runs forward and spans at most ${LEDGER_MAX_DAYS} days`,
        { to: { code: "after", values: { rule: parsed.from } } },
      )
    }
  }
  if (parsed.memo === undefined) return parsed
  const memo = parsed.memo.trim()
  if (Array.from(memo).length > TRANSACTION_MEMO_MAX_LENGTH) {
    throw new TransactionError(
      "INVALID_REQUEST",
      `A memo holds at most ${TRANSACTION_MEMO_MAX_LENGTH} characters`,
      { memo: { code: "maxLength", values: { rule: TRANSACTION_MEMO_MAX_LENGTH } } },
    )
  }
  // A line break is the one control character a memo may hold: a person types it on purpose.
  if (hasUnsafeTextCharacters(memo.replaceAll("\n", " "))) {
    throw new TransactionError(
      "INVALID_REQUEST",
      "A memo must not contain control or invisible characters",
      { memo: { code: "unsafeCharacters" } },
    )
  }
  return { ...parsed, memo }
}

/** Why a split entry's parts are refused, or `null` when they are a valid split of the entry. */
export type TransactionPartsProblem =
  | "partsCount"
  | "partsDuplicate"
  | "partsSum"
  | "partsCategory"

/**
 * Checks a split against the entry it belongs to: 2 to {@link TRANSACTION_PARTS_MAX} parts,
 * no category twice, the amounts adding up to the entry's `amount` (summed as BigInt, so 20 parts
 * of the largest amount cannot overflow), and the first part naming the entry's `categoryId`.
 * `[]` is not a split and is not checked here.
 */
export function transactionPartsProblem(
  parts: readonly { categoryId: string; amount: number }[],
  amount: number,
  categoryId: string,
): TransactionPartsProblem | null {
  if (parts.length < 2 || parts.length > TRANSACTION_PARTS_MAX) return "partsCount"
  if (new Set(parts.map((part) => part.categoryId)).size !== parts.length) return "partsDuplicate"
  const sum = parts.reduce((total, part) => total + BigInt(Math.abs(part.amount)), 0n)
  if (sum !== BigInt(Math.abs(amount))) return "partsSum"
  if (parts[0].categoryId !== categoryId) return "partsCategory"
  return null
}

/**
 * Throws unless `role` may read the household's entries. `null` means the actor is not a member,
 * which answers "group not found" so a stranger cannot tell a household exists.
 */
export function assertCanReadTransactions(role: GroupRole | null): void {
  if (role === null || !canRead(role)) {
    throw new TransactionError("GROUP_NOT_FOUND", "Group not found")
  }
}

/** Throws unless `role` may add, change, delete or restore entries (R16). */
export function assertCanWriteTransactions(role: GroupRole | null): void {
  assertCanReadTransactions(role)
  if (!canWrite(role!)) {
    throw new TransactionError("ROLE_INSUFFICIENT", "Only an editor can change entries")
  }
}
