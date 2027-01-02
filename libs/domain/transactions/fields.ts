import { CategoryKind } from "@domain/categories"
import { balanceInCurrency, convertAmount } from "@domain/money"
import { type ExchangeRate } from "@spy4x/platform/universal/money"
import { type Transaction, TransactionKind, type TransactionPart } from "./transaction.ts"
import { TransactionError } from "./errors.ts"
import { transactionPartsProblem } from "./schemas.ts"
import { partsRefusal } from "./internal.ts"

/** The fields a person types into an entry, as a command carries them after parsing. */
export interface TransactionFields {
  accountId: string
  categoryId: string
  kind: TransactionKind
  /** What was paid, above zero; the server sets the sign (R5). */
  amount: number
  currency: string
  /** What moved in the account, above zero, for a manual rate; left out keeps it, `null` converts. */
  accountAmount?: number | null
  memo: string
  date: string
  /**
   * The household's tags the entry carries. Left out, a create carries none and an update keeps
   * the entry's tags; given, the set is replaced. Ids the household has no tag for are ignored.
   */
  tagIds?: string[]
  /**
   * The categories the entry is split across, positive amounts in request order. Left out,
   * a create is not split and an update keeps the stored parts; `[]` removes the split.
   */
  parts?: { categoryId: string; amount: number }[]
}

/** What a write reads about the entry's account and category, inside the household. */
export interface EntryReferences {
  /** The household's live account the entry names; `null` for another household's or a deleted one. */
  account: { currency: string } | null
  /** The household's category the entry names, archived ones included; `null` for another's. */
  category: { kind: CategoryKind } | null
}

/** What the server stores for an entry besides what the person typed (R18). */
export interface DerivedAmounts {
  accountAmount: number
  amount: number
  converted: boolean
}

/** The rate from `base` to `quote` on `date` or the latest earlier day; `null` for none. */
export type EntryRateLookup = (
  base: string,
  quote: string,
  date: string,
) => Promise<ExchangeRate | null>

/**
 * Whether a category of `category` may hold an entry of `kind` (R7): an expense needs an expense
 * category; an income takes an income category, or an expense one as a refund.
 */
export function categoryFitsKind(kind: TransactionKind, category: CategoryKind): boolean {
  return kind === TransactionKind.INCOME || category === CategoryKind.EXPENSE
}

/** What an entry form knows of the household's accounts and categories; `undefined` for none. */
export interface EntryFormReferences {
  accountCurrency(accountId: string): string | undefined
  categoryKind(categoryId: string): CategoryKind | undefined
}

/** A total or split amount, with its old value while the editor explains why it was cleared. */
export interface EntryAmountField {
  amount: number | null
  clearedAmount?: { amount: number; currency: string }
}

/** The fields of an entry form, a transaction's or a repeating entry's, that depend on each other. */
export interface EntryFormLinks extends EntryAmountField {
  parts?: EntryAmountField[]
  kind: TransactionKind
  accountId: string | null
  currency: string | null
  accountAmount: number | null
  categoryId: string | null
}

/**
 * Merges what the person changed into an entry form, keeping its fields consistent. A kind that
 * the chosen category no longer fits clears the category. A new account brings its currency,
 * unless the person had picked a currency other than the old account's. A new account drops the
 * stated account amount, which was in the old account's currency, and so does a currency that is
 * cleared or equal to the account's, since the form then hides that field.
 *
 * `saved` is what the form opened with. A new amount or currency drops its account amount, unless
 * the person typed another one since, because that amount was charged for the old values. Putting
 * the saved amount or currency back brings it back, when the other one and the account are the
 * saved ones too.
 */
export function entryChange<T extends EntryFormLinks>(
  current: T,
  next: Partial<NoInfer<T>>,
  references: EntryFormReferences,
  saved?: Pick<EntryFormLinks, "accountId" | "amount" | "currency" | "accountAmount">,
): T {
  const merged = { ...current, ...next }
  const categoryKind = merged.categoryId === null
    ? undefined
    : references.categoryKind(merged.categoryId)
  if (
    next.kind !== undefined && categoryKind !== undefined &&
    !categoryFitsKind(merged.kind, categoryKind)
  ) merged.categoryId = null
  if (
    next.accountId !== undefined && next.accountId !== current.accountId &&
    next.currency === undefined
  ) {
    const before = current.accountId === null
      ? undefined
      : references.accountCurrency(current.accountId)
    const after = next.accountId === null ? undefined : references.accountCurrency(next.accountId)
    if (after !== undefined && (current.currency === null || current.currency === before)) {
      merged.currency = after
    }
  }
  const accountCurrency = merged.accountId === null
    ? undefined
    : references.accountCurrency(merged.accountId)
  if (
    merged.currency === null || merged.currency === accountCurrency ||
    merged.accountId !== current.accountId
  ) merged.accountAmount = null

  if (next.amount !== undefined) delete merged.clearedAmount
  if (merged.currency !== current.currency) {
    const keep = (field: EntryAmountField) => {
      const amount = balanceInCurrency(field.amount, current.currency, merged.currency)
      if (amount === undefined) {
        field.clearedAmount = { amount: field.amount!, currency: current.currency! }
      } else delete field.clearedAmount
      field.amount = amount ?? null
    }
    if (next.amount === undefined) keep(merged)
    if (next.parts === undefined && current.parts) {
      merged.parts = current.parts.map((part) => {
        const copy = { ...part }
        keep(copy)
        return copy
      })
    }
  }
  if (
    saved && next.accountAmount === undefined &&
    (merged.amount !== current.amount || merged.currency !== current.currency) &&
    (merged.accountAmount === null || merged.accountAmount === saved.accountAmount)
  ) {
    const putBack = merged.amount === saved.amount && merged.currency === saved.currency &&
      merged.accountId === saved.accountId
    merged.accountAmount = putBack ? saved.accountAmount : null
  }
  return merged
}

/**
 * Checks what an entry points at (R12, R17): another household's account or category answers
 * `ACCOUNT_NOT_FOUND` or `CATEGORY_NOT_FOUND`, the same as an id that does not exist. An expense
 * takes an expense category; an income takes an income category, or an expense category as a
 * refund. Archived accounts and categories are accepted, so an old entry stays editable.
 */
export function assertEntryReferences(
  kind: TransactionKind,
  references: EntryReferences,
): asserts references is { account: { currency: string }; category: { kind: CategoryKind } } {
  if (references.account === null) {
    throw new TransactionError("ACCOUNT_NOT_FOUND", "Account not found", {
      accountId: { code: "notFound" },
    })
  }
  if (references.category === null) {
    throw new TransactionError("CATEGORY_NOT_FOUND", "Category not found", {
      categoryId: { code: "notFound" },
    })
  }
  if (!categoryFitsKind(kind, references.category.kind)) {
    throw new TransactionError("CATEGORY_KIND_MISMATCH", "An expense needs an expense category", {
      categoryId: { code: "kindMismatch" },
    })
  }
}

/**
 * Checks each part's category like the entry's ({@link assertEntryReferences}): `kinds` holds the
 * household's categories by id, so one it lacks is another household's or unknown. Throws
 * `CATEGORY_NOT_FOUND` or `CATEGORY_KIND_MISMATCH` on field `parts`.
 */
export function assertPartCategories(
  kind: TransactionKind,
  categoryIds: readonly string[],
  kinds: ReadonlyMap<string, CategoryKind>,
): void {
  for (const id of categoryIds) {
    const categoryKind = kinds.get(id)
    if (categoryKind === undefined) {
      throw new TransactionError("CATEGORY_NOT_FOUND", "Category not found", {
        parts: { code: "notFound" },
      })
    }
    if (!categoryFitsKind(kind, categoryKind)) {
      throw new TransactionError("CATEGORY_KIND_MISMATCH", "An expense needs an expense category", {
        parts: { code: "kindMismatch" },
      })
    }
  }
}

/**
 * The parts a write stores: `fields.parts` when given (`[]` removes the split), else the
 * `stored` entry's own, else none. Both are checked against the entry's new fields, by
 * {@link transactionPartsProblem} and then {@link assertPartCategories}, with `kindsOf` reading the
 * household's categories by id. Stored parts that no longer fit answer `partsStale`: the person
 * sent nothing wrong, so no part's own refusal is shown.
 */
export async function checkEntryParts(
  fields: Pick<TransactionFields, "kind" | "categoryId" | "amount" | "parts">,
  stored: readonly TransactionPart[],
  kindsOf: (categoryIds: string[]) => Promise<ReadonlyMap<string, CategoryKind>>,
): Promise<{ categoryId: string; amount: number }[]> {
  const stale = fields.parts === undefined
  const parts = fields.parts ??
    stored.map((part) => ({ categoryId: part.categoryId, amount: Math.abs(part.amount) }))
  if (parts.length === 0) return parts
  const problem = transactionPartsProblem(parts, fields.amount, fields.categoryId)
  if (problem !== null) throw partsRefusal(stale ? "partsStale" : problem)
  const ids = parts.map((part) => part.categoryId)
  try {
    assertPartCategories(fields.kind, ids, await kindsOf(ids))
  } catch (error) {
    throw stale ? partsRefusal("partsStale") : error
  }
  return parts
}

/**
 * The amounts known without looking up a rate: the own amount in the account's currency, a stated
 * manual account amount, or the stored amount when `accountAmount` is omitted (`undefined`) and
 * nothing that decides it changed. Returns `null` when conversion is needed (`null` explicitly
 * clears a manual rate, or the money or date changed, or there is no `previous`).
 */
export function knownAmounts(
  fields: Pick<
    TransactionFields,
    "accountId" | "kind" | "amount" | "currency" | "accountAmount" | "date"
  >,
  accountCurrency: string,
  previous:
    | Pick<
      Transaction,
      "accountId" | "amount" | "currency" | "date" | "accountAmount" | "converted"
    >
    | null,
): DerivedAmounts | null {
  const sign = fields.kind === TransactionKind.EXPENSE ? -1 : 1
  const amount = sign * fields.amount
  if (fields.currency === accountCurrency) {
    if (typeof fields.accountAmount === "number" && fields.accountAmount !== fields.amount) {
      throw new TransactionError(
        "INVALID_REQUEST",
        "In the account's own currency, the account amount is the amount",
        { accountAmount: { code: "mismatch" } },
      )
    }
    return { accountAmount: amount, amount, converted: false }
  }
  if (typeof fields.accountAmount === "number") {
    return { accountAmount: sign * fields.accountAmount, amount, converted: false }
  }
  if (
    fields.accountAmount === undefined && previous !== null &&
    previous.accountId === fields.accountId && Math.abs(previous.amount) === fields.amount &&
    previous.currency === fields.currency && previous.date === fields.date
  ) {
    return {
      accountAmount: sign * Math.abs(previous.accountAmount),
      amount,
      converted: previous.converted,
    }
  }
  return null
}

/**
 * The amounts the server stores (R4, R5, R18). The sign follows the kind, whatever was sent.
 *
 * - Both currencies the same: the account amount is the amount; a different stated account amount
 *   is refused.
 * - An account amount stated: a manual rate, stored as stated, not converted.
 * - None stated (`undefined`), and `previous` is the same entry with the same account, amount,
 *   currency and date: the stored account amount is kept, so an edit of the memo never reruns a
 *   rate (R4).
 * - `accountAmount: null` clears a manual rate and converts again at the entry's date.
 * - Otherwise the amount is converted with the rate of the entry's date (R6) and marked
 *   converted; no rate answers `NO_RATE`, so the form asks for the account amount.
 * - With `convert` off (an API token's write), no rate is looked up: a missing or cleared account
 *   amount is refused instead, so a token never learns a rate from what it stores.
 */
export async function deriveAmounts(
  fields: TransactionFields,
  accountCurrency: string,
  previous:
    | Pick<
      Transaction,
      "accountId" | "amount" | "currency" | "date" | "accountAmount" | "converted"
    >
    | null,
  lookupRate: EntryRateLookup,
  convert = true,
): Promise<DerivedAmounts> {
  const known = knownAmounts(fields, accountCurrency, previous)
  if (known !== null) return known
  const sign = fields.kind === TransactionKind.EXPENSE ? -1 : 1
  if (!convert) {
    throw new TransactionError(
      `INVALID_REQUEST`,
      `An amount in another currency than the account's needs the account amount`,
      { accountAmount: { code: `required` } },
    )
  }
  const rate = await lookupRate(fields.currency, accountCurrency, fields.date)
  const result = convertAmount(fields.amount, fields.currency, accountCurrency, rate)
  if (!result.ok && result.error === "unsafe") {
    throw new TransactionError("INVALID_REQUEST", "The converted amount is too large", {
      amount: { code: "tooLarge" },
    })
  }
  if (result.ok && result.value === 0) {
    throw new TransactionError("INVALID_REQUEST", "The converted amount rounds to zero", {
      accountAmount: { code: "required" },
    })
  }
  if (!result.ok) {
    throw new TransactionError(
      "NO_RATE",
      `No rate from ${fields.currency} to ${accountCurrency} on or before ${fields.date}`,
      { accountAmount: { code: "required" } },
    )
  }
  return { accountAmount: sign * result.value, amount: sign * fields.amount, converted: true }
}
// #endregion Server-derived fields

/** An account as {@link entryDefaults} weighs it; `archivedAt` is `null` while it is open. */
export interface DefaultableAccount {
  id: string
  isDefault: boolean
  archivedAt: unknown
}

/**
 * Which account a new entry starts in (R19): the person's last entry's, while that account is
 * still open; else the default account, else the first open one, else none. `last` is returned
 * only when it decided the account, so the caller copies its other fields (its category) only
 * then.
 */
export function entryDefaults<E extends { accountId: string }, A extends DefaultableAccount>(
  last: E | null,
  accounts: readonly A[],
): { last: E; account: A } | { last: null; account: A | null } {
  const open = accounts.filter((account) => account.archivedAt === null)
  const followed = last && open.find((account) => account.id === last.accountId)
  if (last && followed) return { last, account: followed }
  return { last: null, account: open.find((account) => account.isDefault) ?? open[0] ?? null }
}
