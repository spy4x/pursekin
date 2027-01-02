/**
 * The Clipper's entry form between the screen and the API: the first value, from the page's read
 * or blank, and the check before a save. The quick entry's rules, as the app's editor keeps them.
 *
 * @module
 */
import type { PurchaseDraft, PurchaseRepeat } from "@spy4x/bank-statements/purchase"
import { hasUnsafeTextCharacters } from "@spy4x/platform/universal/text"
import { RruleFreq } from "@spy4x/time/rrule"
import {
  categoryFitsKind,
  type EntryFormReferences,
  TRANSACTION_MEMO_MAX_LENGTH,
  TransactionKind,
} from "@domain/transactions"
import {
  newRecurringValue,
  type RecurringEditorValue,
  recurringErrors,
  recurringRequest,
} from "@ui/recurring/recurring-parts.tsx"
import type {
  TransactionEditorErrors,
  TransactionEditorValue,
} from "@ui/transactions/transaction-editor-screen.tsx"
import type {
  TransactionAccount,
  TransactionCategory,
} from "@ui/transactions/transaction-parts.tsx"
import { partsPayload } from "../../spa/src/state/transaction-parts.ts"
import type { EntryFields, RuleFields } from "./api.ts"
import type { Kept } from "./browser.ts"

/**
 * The household's live accounts and categories, as the form offers them, and its time zone; lists
 * kept without one have none.
 */
export interface EntryLists {
  timeZone?: string
  accounts: readonly TransactionAccount[]
  categories: readonly TransactionCategory[]
}

/** A form with nothing to fix. */
export const NO_ENTRY_ERRORS: TransactionEditorErrors = {
  amount: null,
  currency: null,
  accountAmount: null,
  account: null,
  category: null,
  date: null,
  memo: null,
  parts: null,
  form: null,
  noRate: false,
  plan: null,
}

/** What the form knows of the household's accounts and categories, for `entryChange`. */
export function entryReferences(lists: EntryLists): EntryFormReferences {
  return {
    accountCurrency: (id) => lists.accounts.find((account) => account.id === id)?.currency,
    categoryKind: (id) => lists.categories.find((category) => category.id === id)?.kind,
  }
}

/**
 * The form's first value: an expense from the page's read when there is one, else blank, dated
 * `today`. The account and category are the ones saved with last while they are live and the
 * category fits an expense, else the first live account and no category.
 */
export function draftValue(
  input: EntryLists & {
    draft: PurchaseDraft | null
    kept: Kept
    today: string
  },
): TransactionEditorValue {
  const live = <T extends { id: string; archived: boolean }>(list: readonly T[], id?: string) =>
    list.find((item) => !item.archived && (id === undefined || item.id === id))
  const account = live(input.accounts, input.kept.accountId) ?? live(input.accounts)
  const category = input.kept.categoryId === undefined
    ? undefined
    : live(input.categories, input.kept.categoryId)
  const { draft } = input
  return {
    kind: TransactionKind.EXPENSE,
    amount: draft?.total ?? null,
    currency: draft?.currency ?? account?.currency ?? null,
    accountAmount: null,
    accountId: account?.id ?? null,
    categoryId: category && categoryFitsKind(TransactionKind.EXPENSE, category.kind)
      ? category.id
      : null,
    date: draft?.date ?? input.today,
    memo: draft?.merchant ?? ``,
    tagIds: [],
    parts: [],
  }
}

const FREQUENCIES: Record<PurchaseRepeat, RruleFreq> = {
  week: RruleFreq.Weekly,
  month: RruleFreq.Monthly,
  year: RruleFreq.Yearly,
}

/** The form's entry repeating `every` week, month or year, from its own date and with no end. */
export function repeatValue(
  value: TransactionEditorValue,
  every: PurchaseRepeat,
): RecurringEditorValue {
  return { ...newRecurringValue(value, value.date), freq: FREQUENCIES[every] }
}

/**
 * What a save sends, or what to fix first: the entry, or with `every` the rule that adds it each
 * week, month or year. The account's amount is required when the currency is not the account's, as
 * the token API asks.
 */
export function entryFields(
  value: TransactionEditorValue,
  lists: EntryLists & { today: string },
  every: PurchaseRepeat | null = null,
): { fields: EntryFields | RuleFields } | { errors: TransactionEditorErrors } {
  const references = entryReferences(lists)
  const fits = (id: string | null) => {
    const kind = id === null ? undefined : references.categoryKind(id)
    return kind !== undefined && categoryFitsKind(value.kind, kind)
  }
  const memo = value.memo.trim()
  const accountCurrency = value.accountId === null
    ? undefined
    : references.accountCurrency(value.accountId)
  const converted = value.currency !== null && accountCurrency !== undefined &&
    value.currency !== accountCurrency
  const rule = every && {
    ...repeatValue(value, every),
    accountAmount: converted ? value.accountAmount : null,
  }
  const errors: TransactionEditorErrors = {
    ...NO_ENTRY_ERRORS,
    amount: value.amount === null || value.amount <= 0
      ? `TransactionMessages.amountRequired`
      : null,
    currency: value.currency === null ? `TransactionMessages.currencyRequired` : null,
    account: accountCurrency === undefined ? `TransactionMessages.accountRequired` : null,
    category: fits(value.categoryId) ? null : `TransactionMessages.categoryRequired`,
    accountAmount: converted && !value.accountAmount ? `TransactionMessages.amountRequired` : null,
    memo: memo.length > TRANSACTION_MEMO_MAX_LENGTH
      ? {
        key: `TransactionMessages.memoTooLong`,
        values: { max: TRANSACTION_MEMO_MAX_LENGTH, count: memo.length },
      }
      : hasUnsafeTextCharacters(memo)
      ? `TransactionMessages.memoUnsafe`
      : null,
    date: rule && recurringErrors(rule, lists, { today: lists.today }).startDate,
    parts: rule && value.parts.length > 0
      ? `Clipper.repeatSplit`
      : value.parts.some((part, at) => !fits(at === 0 ? value.categoryId : part.categoryId))
      ? `TransactionMessages.categoryRequired`
      : value.parts.some((part) => !part.amount)
      ? `TransactionMessages.amountRequired`
      : null,
  }
  if (Object.values(errors).some(Boolean)) return { errors }
  if (rule) return { fields: recurringRequest(rule) }
  return {
    fields: {
      accountId: value.accountId!,
      categoryId: value.categoryId!,
      kind: value.kind,
      amount: value.amount!,
      currency: value.currency!,
      ...(converted ? { accountAmount: value.accountAmount! } : {}),
      date: value.date,
      memo,
      ...(value.parts.length === 0 ? {} : { parts: partsPayload(value.parts, value.categoryId!) }),
    },
  }
}
