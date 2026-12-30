import { daysOf } from "@domain/groups"
import { CategoryKind } from "@domain/categories"
import { convertAmount } from "@domain/money"
import { type ExchangeRate } from "@spy4x/platform/universal/money"
import { endOfMonth, shiftMonth, startOfMonth } from "@spy4x/time/date"
import { newer } from "./internal.ts"
import { type EntryRateLookup } from "./fields.ts"

/**
 * A period's money for a household, in its base currency's smallest unit (legacy §4 item 2): what
 * came in, what went out per category, and the difference. Amounts are `null` only when a sum is
 * past `Number.MAX_SAFE_INTEGER` (`tooLarge`), since a number that large could no longer be exact.
 */
export interface Ledger {
  currency: string
  from: string
  to: string
  /** Income entries in income categories. A refund is not income. */
  income: number | null
  /** Expenses less refunds, in every expense category. */
  spending: number | null
  /** `income - spending`. */
  net: number | null
  /**
   * Each expense category with entries in the period, with its spending: its own entries less its
   * refunds, a parent's including its children's (R13). Most spending first. `converted` when any
   * of its rows counted, a child's included, needed a rate.
   */
  categories: { categoryId: string; spending: number; converted: boolean }[]
  /** The income twin of {@link categories}: each income category with entries, most income first. */
  incomeCategories: { categoryId: string; income: number; converted: boolean }[]
  /** The currencies left out for lack of a rate, by code (R8): both lists below, together. */
  leftOut: string[]
  /** The currencies whose income entries were left out for lack of a rate, by code. */
  incomeLeftOut: string[]
  /** The currencies whose expenses or refunds were left out for lack of a rate, by code. */
  spendingLeftOut: string[]
  /**
   * The newest date of a rate the sums used (R6), or `null` when every counted entry was in
   * `currency` and nothing needed a rate.
   */
  rateDate: string | null
  /** {@link rateDate} of the income entries alone: whether income is converted, and how lately. */
  incomeRateDate: string | null
  /** {@link rateDate} of the expenses and refunds alone. */
  spendingRateDate: string | null
  tooLarge: boolean
}

/**
 * The live entries of one category on one day in one currency, summed: what the ledger converts.
 * `amount` is signed, as stored.
 */
export interface LedgerRow {
  categoryId: string
  currency: string
  date: string
  amount: number
}

/** A category as the ledger sorts it: its kind and its parent. */
export interface LedgerCategory {
  id: string
  kind: CategoryKind
  parentId: string | null
}

/**
 * Sums `rows` into a {@link Ledger} in `currency`. Each row is converted with the rate of its date
 * (R6), rounded once to the base currency's smallest unit (`convertMoney`), and the integers are
 * added. Rows of one day, category and currency share one rate, so they come summed and are
 * converted once. A row in a currency with no rate that day is left out and its currency named,
 * never counted as 0 or at a rate of 1 (R8).
 *
 * An income row in an income category is income. Any row in an expense category is spending: an
 * expense adds to it, and an income there is a refund that lowers it and does not grow income.
 */
export async function summarizeLedger(
  rows: readonly LedgerRow[],
  categories: readonly LedgerCategory[],
  period: { currency: string; from: string; to: string },
  lookupRate: EntryRateLookup,
): Promise<Ledger> {
  const { currency } = period
  const byId = new Map(categories.map((category) => [category.id, category]))
  const rates = new Map<string, Promise<ExchangeRate | null>>()
  const rateOf = (code: string, date: string) => {
    const key = `${code}:${date}`
    if (!rates.has(key)) rates.set(key, lookupRate(code, currency, date))
    return rates.get(key)!
  }
  const incomeLeftOut = new Set<string>()
  const spendingLeftOut = new Set<string>()
  let incomeRateDate: string | null = null
  let spendingRateDate: string | null = null
  let tooLarge = false
  let income = 0n
  const spentByCategory = new Map<string, bigint>()
  const earnedByCategory = new Map<string, bigint>()
  const convertedCategories = new Set<string>()
  for (const row of rows) {
    const category = byId.get(row.categoryId)
    if (!category) continue
    const rate = row.currency === currency ? null : await rateOf(row.currency, row.date)
    const result = Number.isSafeInteger(row.amount)
      ? convertAmount(row.amount, row.currency, currency, rate)
      : { ok: false as const, error: "unsafe" as const }
    const isIncome = category.kind === CategoryKind.INCOME
    if (!result.ok) {
      if (result.error === "unsafe") tooLarge = true
      else (isIncome ? incomeLeftOut : spendingLeftOut).add(row.currency)
      continue
    }
    const value = isIncome ? BigInt(result.value) : -BigInt(result.value)
    if (isIncome) {
      incomeRateDate = newer(incomeRateDate, rate?.date ?? null)
      income += value
    } else spendingRateDate = newer(spendingRateDate, rate?.date ?? null)
    const sums = isIncome ? earnedByCategory : spentByCategory
    for (const id of new Set([category.id, category.parentId ?? category.id])) {
      sums.set(id, (sums.get(id) ?? 0n) + value)
      if (rate) convertedCategories.add(id)
    }
  }
  const topLevel = [...spentByCategory].filter(([id]) => byId.get(id)?.parentId === null)
  const spending = topLevel.reduce((sum, [, spent]) => sum + spent, 0n)
  const net = income - spending
  const limit = BigInt(Number.MAX_SAFE_INTEGER)
  if (
    [income, spending, net, ...spentByCategory.values(), ...earnedByCategory.values()].some((v) =>
      v > limit || v < -limit
    )
  ) {
    tooLarge = true
  }
  return {
    currency,
    from: period.from,
    to: period.to,
    income: tooLarge ? null : Number(income),
    spending: tooLarge ? null : Number(spending),
    net: tooLarge ? null : Number(net),
    categories: tooLarge ? [] : largestFirst(spentByCategory).map(([categoryId, spent]) => ({
      categoryId,
      spending: Number(spent),
      converted: convertedCategories.has(categoryId),
    })),
    incomeCategories: tooLarge
      ? []
      : largestFirst(earnedByCategory).map(([categoryId, earned]) => ({
        categoryId,
        income: Number(earned),
        converted: convertedCategories.has(categoryId),
      })),
    leftOut: [...new Set([...incomeLeftOut, ...spendingLeftOut])].sort(),
    incomeLeftOut: [...incomeLeftOut].sort(),
    spendingLeftOut: [...spendingLeftOut].sort(),
    rateDate: newer(incomeRateDate, spendingRateDate),
    incomeRateDate,
    spendingRateDate,
    tooLarge,
  }
}

/** The categories' sums, largest first, ties by id. */
function largestFirst(sums: ReadonlyMap<string, bigint>): [string, bigint][] {
  return [...sums].sort(([a, x], [b, y]) => (x === y ? a.localeCompare(b) : x > y ? -1 : 1))
}

/**
 * Sums `rows` into one {@link Ledger} per calendar month, from the month of `period.from` to the
 * month of `period.to`, oldest first. Each month reads exactly as {@link summarizeLedger} reads it
 * alone, so one database read of a run of months serves every month in it. `lookupRate` is asked
 * once per foreign currency and day of each month, so a run should pass a lookup that read the
 * run's rates at once, as the transaction repository does.
 */
export async function summarizeLedgerMonths(
  rows: readonly LedgerRow[],
  categories: readonly LedgerCategory[],
  period: { currency: string; from: string; to: string },
  lookupRate: EntryRateLookup,
): Promise<Ledger[]> {
  const byMonth = new Map<string, LedgerRow[]>()
  for (const row of rows) {
    const month = row.date.slice(0, 7)
    const monthRows = byMonth.get(month)
    if (monthRows) monthRows.push(row)
    else byMonth.set(month, [row])
  }
  const ledgers: Ledger[] = []
  for (let first = startOfMonth(period.from);; first = shiftMonth(first, 1)) {
    const last = endOfMonth(first)
    ledgers.push(
      await summarizeLedger(
        byMonth.get(first.slice(0, 7)) ?? [],
        categories,
        { currency: period.currency, from: first, to: last },
        lookupRate,
      ),
    )
    if (last >= period.to) return ledgers
  }
}

/**
 * Sums `rows` into one {@link Ledger} per calendar day from `period.from` to `period.to`, oldest
 * first, each exactly as {@link summarizeLedger} reads that day alone. A row is converted once, so
 * the days' spending added up equals the spending of the run read as one ledger.
 */
export async function summarizeLedgerDays(
  rows: readonly LedgerRow[],
  categories: readonly LedgerCategory[],
  period: { currency: string; from: string; to: string },
  lookupRate: EntryRateLookup,
): Promise<Ledger[]> {
  const byDay = Map.groupBy(rows, (row) => row.date)
  const ledgers: Ledger[] = []
  for (const day of daysOf(period)) {
    ledgers.push(
      await summarizeLedger(
        byDay.get(day) ?? [],
        categories,
        { currency: period.currency, from: day, to: day },
        lookupRate,
      ),
    )
  }
  return ledgers
}
