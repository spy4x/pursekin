import { type } from "arktype"
import { type Query } from "@spy4x/platform/cqrs"
import { type Actor } from "@domain/identity"
import { canRead, type WidgetDefinition } from "@domain/groups"
import { isValidTimeZone } from "@spy4x/time/tz"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { shiftMonth, startOfMonth } from "@spy4x/time/date"
import { TransactionError } from "./errors.ts"
import { calendarDate, parseTransactionRequest } from "./schemas.ts"
import { newer } from "./internal.ts"
import { type Ledger } from "./ledger.ts"

/*
 * The money widgets on the household overview: Net, Income and Spending for the range, each with
 * the period of the same length before it, and "Where did the money go?", the range's spending by
 * category with no comparison. Every member sees them, as every member reads the
 * entries. They show the household's own figures, so the operator's group page draws none of them
 * (`operatorView: "never"`, product.md §5).
 */

/** The money widgets' ids. A saved layout keeps them: never rename one. */
export const MONEY_WIDGET_IDS = {
  net: "money.net",
  income: "money.income",
  spending: "money.spending",
  categories: "money.categories",
  month: "money.month",
} as const

/**
 * The one query operation the three money widgets share: each reads the same two ledgers and draws
 * its own figure from them, so no widget sums on its own.
 */
export const MONEY_WIDGET_OPERATION = "transaction.widget.ledger"

/** The money widgets, in their default order: Net is the answer, Income and Spending explain it. */
export const MONEY_WIDGETS: readonly WidgetDefinition[] = [
  moneyWidget(MONEY_WIDGET_IDS.net, "MoneyWidgets.netTitle"),
  moneyWidget(MONEY_WIDGET_IDS.income, "MoneyWidgets.incomeTitle"),
  moneyWidget(MONEY_WIDGET_IDS.spending, "MoneyWidgets.spendingTitle"),
]

function moneyWidget(id: string, titleKey: string): WidgetDefinition {
  return {
    id,
    titleKey,
    size: "stat",
    canView: canRead,
    operation: MONEY_WIDGET_OPERATION,
    operatorView: "never",
  }
}

/** A ledger as a money widget gets it: its sums, without the categories it does not draw. */
export type LedgerFigures = Omit<Ledger, "categories" | "incomeCategories">

/**
 * A money widget's answer: the range's ledger, and the ledger of the period before it. `previous`
 * is `null` when the household has no entry dated on or before that period's first day, so a
 * comparison would set the range against a period it had not started recording.
 */
export interface MoneyWidgetResult {
  current: LedgerFigures
  previous: LedgerFigures | null
}

/** The money widget payload: the overview's widget payload, as every widget gets it. */
export const transactionWidgetPayloadSchema = type({
  groupId: UUID_PATTERN,
  from: calendarDate,
  to: calendarDate,
  timeZone: "string <= 64",
  "+": "reject",
})

/** What the money widget query carries. */
export interface TransactionWidgetPayload {
  actor: Actor
  groupId: string
  from: string
  to: string
  /**
   * The zone the page cut "today" in, the household's. Checked and otherwise unused: an entry's
   * own calendar date decides its day (R14), so the sums do not depend on it.
   */
  timeZone: string
}

/**
 * A money widget payload as the handler needs it. Throws `TransactionError("INVALID_REQUEST")` for
 * a payload that fails the schema, a range that does not run forward or is longer than a year, and
 * a zone the runtime does not know.
 */
export function parseTransactionWidgetRequest(
  value: unknown,
): Omit<TransactionWidgetPayload, "actor"> {
  const request = parseTransactionRequest(transactionWidgetPayloadSchema, value)
  if (!isValidTimeZone(request.timeZone)) {
    throw new TransactionError("INVALID_REQUEST", "The time zone is unknown", {
      timeZone: { code: "timeZone" },
    })
  }
  return request
}

/** Net, Income and Spending: the range's ledger and the previous period's. */
export class TransactionWidgetQuery implements Query<TransactionWidgetPayload, MoneyWidgetResult> {
  __resultType?: MoneyWidgetResult
  constructor(public data: TransactionWidgetPayload) {}
}

/** The query operation of "Where did the money go?": the range's ledger, by category. */
export const CATEGORY_WIDGET_OPERATION = "transaction.widget.categories"

/** How many categories "Where did the money go?" names before "and N more". */
export const CATEGORY_WIDGET_TOP = 5

/**
 * "Where did the money go?", full width: a ranked row per category. It comes after the budgets
 * widget, so it has its own list.
 */
export const CATEGORY_WIDGETS: readonly WidgetDefinition[] = [{
  id: MONEY_WIDGET_IDS.categories,
  titleKey: "MoneyWidgets.categoriesTitle",
  size: "full",
  canView: canRead,
  operation: CATEGORY_WIDGET_OPERATION,
  operatorView: "never",
}]

/** One row of "Where did the money go?": a top-level category and its spending. */
export interface CategoryWidgetRow {
  categoryId: string
  name: string
  /** Above zero: its spending with its children's, refunds taken off, as the ledger reads it. */
  spending: number
  /** Whether any of its rows, a child's included, needed a rate. */
  converted: boolean
}

/**
 * "Where did the money go?" for the range: the ledger's top-level categories that spent, most
 * first, and their sum.
 */
export interface CategoryWidgetResult {
  currency: string
  /**
   * The shares' denominator: the spending of every top-level category that spent, listed or in
   * `more`. A net-refunded category is not in it, so it can be above the ledger's `spending`.
   * `null` only when `tooLarge`.
   */
  total: number | null
  /** Whether any spending in {@link total} needed a rate. */
  converted: boolean
  /** At most {@link CATEGORY_WIDGET_TOP} rows, in the ledger's order. */
  top: CategoryWidgetRow[]
  /** How many more top-level categories spent in the range. */
  more: number
  spendingLeftOut: string[]
  spendingRateDate: string | null
  tooLarge: boolean
}

/**
 * The ledger's categories as "Where did the money go?" lists them: top-level ones only, since a
 * parent's figure already holds its children's and shares must not count twice, and only those
 * that spent. Names come from `categories`, the household's own, archived ones included; a
 * category it lacks is not listed.
 */
export function categoryWidgetResult(
  ledger: Ledger,
  categories: readonly { id: string; name: string; parentId: string | null }[],
): CategoryWidgetResult {
  const byId = new Map(categories.map((category) => [category.id, category]))
  const listed = ledger.categories.flatMap(({ categoryId, spending, converted }) => {
    const category = byId.get(categoryId)
    return category && category.parentId === null && spending > 0
      ? [{ categoryId, name: category.name, spending, converted }]
      : []
  })
  const sum = listed.reduce((total, row) => total + BigInt(row.spending), 0n)
  const tooLarge = ledger.tooLarge || sum > BigInt(Number.MAX_SAFE_INTEGER)
  return {
    currency: ledger.currency,
    total: tooLarge ? null : Number(sum),
    converted: listed.some((row) => row.converted),
    top: listed.slice(0, CATEGORY_WIDGET_TOP),
    more: Math.max(listed.length - CATEGORY_WIDGET_TOP, 0),
    spendingLeftOut: ledger.spendingLeftOut,
    spendingRateDate: ledger.spendingRateDate,
    tooLarge,
  }
}

/** "Where did the money go?": the range's ledger by top-level category, named. */
export class TransactionCategoryWidgetQuery
  implements Query<TransactionWidgetPayload, CategoryWidgetResult> {
  __resultType?: CategoryWidgetResult
  constructor(public data: TransactionWidgetPayload) {}
}

/** The query operation of "Spending so far": this month's running spending against last month's. */
export const MONTH_WIDGET_OPERATION = "transaction.widget.month"

/**
 * "Spending so far", full width: this month's spending day by day against last month's. It comes
 * right after Net, Income and Spending, so it has its own list.
 */
export const MONTH_WIDGETS: readonly WidgetDefinition[] = [{
  id: MONEY_WIDGET_IDS.month,
  titleKey: "MoneyWidgets.monthTitle",
  size: "full",
  canView: canRead,
  operation: MONTH_WIDGET_OPERATION,
  operatorView: "never",
}]

/** The day of last month that today is set against, and last month's running total on it. */
export interface MonthWidgetComparison {
  date: string
  amount: number
  /** Whether today's day number is past last month's length, so `date` is its last day. */
  wholeMonth: boolean
}

/**
 * "Spending so far": the household's spending since the first of its current month, added up day
 * by day, and last month's the same way. It ignores the overview's range. Every value is the sum of
 * the days' ledgers, so the last one equals the Spending widget's figure for the first of the month
 * to today. With `tooLarge`, the lists are empty and nothing is compared.
 */
export interface MonthWidgetResult {
  currency: string
  /** Today in the household's zone. */
  today: string
  /** This month's days, from the first to {@link today}. */
  days: string[]
  /** The running total on each of {@link days}; below zero when refunds outweigh spending. */
  current: number[]
  /** Every day of last month. */
  previousDays: string[]
  /**
   * The running total on each of {@link previousDays}; `null` when the household's first entry is
   * dated this month, so it had not started recording last month.
   */
  previous: number[] | null
  /** `null` when {@link previous} is. */
  compare: MonthWidgetComparison | null
  /** Whether any counted spending needed a rate. */
  converted: boolean
  /** The currencies left out of either drawn month for lack of a rate, by code. */
  spendingLeftOut: string[]
  /** The newest rate date either drawn month used. */
  spendingRateDate: string | null
  tooLarge: boolean
}

/** The days "Spending so far" reads: from the first of last month to `today`. */
export function monthWidgetDays(today: string): { from: string; monthStart: string; to: string } {
  const monthStart = startOfMonth(today)
  return { from: shiftMonth(monthStart, -1), monthStart, to: today }
}

/**
 * "Spending so far" from one ledger per day of {@link monthWidgetDays}. `previous` says whether
 * the household recorded before this month; without it last month is neither drawn nor counted in
 * the left-out currencies and rate date. Today is compared with the same day number of last month,
 * or with its whole total when last month is shorter.
 */
export function monthWidgetResult(
  ledgers: readonly Ledger[],
  options: { currency: string; today: string; previous: boolean },
): MonthWidgetResult {
  const { monthStart } = monthWidgetDays(options.today)
  const thisMonth = ledgers.filter((ledger) => ledger.from >= monthStart)
  const lastMonth = ledgers.filter((ledger) => ledger.from < monthStart)
  const drawn = options.previous ? ledgers : thisMonth
  const limit = BigInt(Number.MAX_SAFE_INTEGER)
  let tooLarge = drawn.some((ledger) => ledger.tooLarge || ledger.spending === null)
  const running = (month: readonly Ledger[]) => {
    let sum = 0n
    return month.map((ledger) => {
      sum += BigInt(ledger.spending ?? 0)
      if (sum > limit || sum < -limit) tooLarge = true
      return Number(sum)
    })
  }
  const current = running(thisMonth)
  const before = options.previous ? running(lastMonth) : null
  const spendingRateDate = drawn.reduce<string | null>(
    (date, ledger) => newer(date, ledger.spendingRateDate),
    null,
  )
  const day = Number(options.today.slice(8))
  const wholeMonth = day > lastMonth.length
  const at = wholeMonth ? lastMonth.length - 1 : day - 1
  return {
    currency: options.currency,
    today: options.today,
    days: thisMonth.map((ledger) => ledger.from),
    current: tooLarge ? [] : current,
    previousDays: lastMonth.map((ledger) => ledger.from),
    previous: tooLarge ? null : before,
    compare: tooLarge || !before
      ? null
      : { date: lastMonth[at].from, amount: before[at], wholeMonth },
    converted: spendingRateDate !== null,
    spendingLeftOut: [...new Set(drawn.flatMap((ledger) => ledger.spendingLeftOut))].sort(),
    spendingRateDate,
    tooLarge,
  }
}

/** "Spending so far": this month's running spending against last month's. */
export class TransactionMonthWidgetQuery
  implements Query<TransactionWidgetPayload, MonthWidgetResult> {
  __resultType?: MonthWidgetResult
  constructor(public data: TransactionWidgetPayload) {}
}
