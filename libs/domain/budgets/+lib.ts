import { type Type, type } from "arktype"
import type { Command, Query } from "@spy4x/platform/cqrs"
import type { Actor } from "@domain/identity"
import {
  canRead,
  canRename,
  canWrite,
  type GroupImportIssue,
  type GroupRole,
  OVERVIEW_RANGE_MAX_DAYS,
  overviewPeriods,
  plainEntryProblem,
  type WidgetDefinition,
} from "@domain/groups"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import {
  type EntryRateLookup,
  type Ledger,
  transactionWidgetPayloadSchema,
} from "@domain/transactions"
import { convertMoney, currencyCode } from "@spy4x/platform/universal/money"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { parseIsoDate, shiftMonth } from "@spy4x/time/date"
import { isoDateInTz, isValidTimeZone } from "@spy4x/time/tz"
import { type FieldErrors, fieldErrors } from "@spy4x/validation"

/**
 * Budgets: a household's monthly limit on an expense category, copied from the entries aggregate.
 * A row holds one category's amount from one month on; a month's limit is the latest row at or
 * before it, so changing November leaves October as it was. A row with no amount removes the
 * limit from its month on: nothing is deleted. Every member reads a household's budgets and an
 * editor or above sets them. `docs/aggregates.md` walks through the files.
 *
 * A household also picks its budgeting method ({@link BudgetMethod}) from a month on, the same
 * way: an admin or the owner switches it, and the switch starts in the household's current month,
 * so every past month keeps the method it had. Under envelopes the same rows are each month's
 * assignment to a category, exactly that month's and never carried forward, money moves between
 * envelopes ({@link BudgetMove}), and each envelope's balance rolls over
 * ({@link envelopeMonth}). Balances are computed from the ledger on every read, never stored.
 */

/** The largest limit, in the currency's smallest unit: it crosses JSON as an exact number. */
export const BUDGET_AMOUNT_MAX = Number.MAX_SAFE_INTEGER

/** The outbox event kind a budget change is recorded under, on the group's change log. */
export const BUDGET_EVENTS = {
  set: "budget.set",
  methodSet: "budget.method.set",
  move: "budget.move",
} as const

/** How a household budgets a month: the numbers are stored, so they never change. */
export enum BudgetMethod {
  /** A limit per category, the latest one carried forward; nothing rolls over. The default. */
  LIMITS = 1,
  /** Envelopes: money assigned each month, moved between envelopes, its balance rolled over. */
  ENVELOPES = 2,
}

/**
 * The most months an envelope read walks back. A run of envelope months longer than this is read
 * from this many months before the month asked for, with nothing carried into its first month, so
 * one read costs at most this many months of the ledger, whatever the household's history.
 */
export const ENVELOPE_RUN_MAX_MONTHS = 60

/** How full a month's bar is (R15): the numbers are stable, so a client may keep them. */
export enum BudgetBand {
  /** Below 80% of the limit. */
  GREEN = 1,
  /** From 80%. */
  YELLOW = 2,
  /** From 95%, up to and including the limit. */
  ORANGE = 3,
  /** Past the limit. */
  RED = 4,
}

/** Where a bar's limit came from. */
export enum BudgetLimitSource {
  /** The category's own limit. */
  OWN = 1,
  /** A parent without its own limit: the sum of its children's (R13). */
  CHILDREN = 2,
}

export type BudgetErrorCode =
  | "BUDGET_INCOME_CATEGORY"
  | "BUDGET_OVER_PARENT"
  | "BUDGET_UNDER_CHILDREN"
  | "CATEGORY_ARCHIVED"
  | "CATEGORY_NOT_FOUND"
  | "GROUP_NOT_FOUND"
  | "ID_ALREADY_EXISTS"
  | "INVALID_REQUEST"
  | "ROLE_INSUFFICIENT"
  | "VERSION_CONFLICT"

export class BudgetError extends Error {
  constructor(
    public readonly code: BudgetErrorCode,
    message: string,
    /** Each failed field's code and rule, when a schema or a rule refused the request. */
    public readonly fields?: FieldErrors,
  ) {
    super(message)
    this.name = "BudgetError"
  }
}

/**
 * A set named a version the month's row has moved past, or `null` while a row exists. It carries
 * the row's version now, `null` when the month has no row, so the client can reread it.
 */
export class BudgetVersionConflictError extends BudgetError {
  constructor(public readonly currentVersion: number | null) {
    super("VERSION_CONFLICT", "The budget was changed by someone else")
    this.name = "BudgetVersionConflictError"
  }
}

/**
 * A limit asked past a bound of R20: a subcategory's above what its parent's own limit leaves
 * (`BUDGET_OVER_PARENT`), or a parent's own below its subcategories' sum (`BUDGET_UNDER_CHILDREN`).
 * It carries that bound, so the dialog can name it.
 */
export class BudgetBoundError extends BudgetError {
  constructor(
    code: "BUDGET_OVER_PARENT" | "BUDGET_UNDER_CHILDREN",
    public readonly bound: BudgetBound,
  ) {
    super(
      code,
      code === "BUDGET_OVER_PARENT"
        ? "The limit is more than its parent category's limit leaves"
        : "The limit is less than its subcategories' limits",
    )
    this.name = "BudgetBoundError"
  }
}

/** One month's row of a category's budget, as the API returns it. */
export interface Budget {
  id: string
  groupId: string
  categoryId: string
  /** The month the row starts in, `YYYY-MM`. */
  month: string
  /** The limit in `currency`'s smallest unit; `null` removes the limit from this month on. */
  amount: number | null
  /** An ISO 4217 code; `null` exactly when `amount` is. */
  currency: string | null
  /** Starts at 1 and grows by one with every change; a set must name it. */
  version: number
  /** The group's change sequence this row was last written at, as a decimal string (BIGINT). */
  changeSequence: string
  createdByUserId: number | null
  updatedByUserId: number | null
  createdAt: Date
  updatedAt: Date
}

/** A household's budgeting method from one month on, as the API returns it. */
export interface BudgetMethodSetting {
  id: string
  groupId: string
  /** The month the method starts in, `YYYY-MM`. */
  month: string
  method: BudgetMethod
  /** Starts at 1 and grows by one with every change of this month's row; a switch must name it. */
  version: number
  /** The group's change sequence this row was last written at, as a decimal string (BIGINT). */
  changeSequence: string
  createdByUserId: number | null
  updatedByUserId: number | null
  createdAt: Date
  updatedAt: Date
}

/** Money moved from one envelope to another in one month. It is never edited or deleted. */
export interface BudgetMove {
  /** Made by the client, so a retried move finds the first one. */
  id: string
  groupId: string
  /** `YYYY-MM`. */
  month: string
  fromCategoryId: string
  toCategoryId: string
  /** Above zero, in `currency`'s smallest unit. */
  amount: number
  /** The household's main currency when the move was made. */
  currency: string
  changeSequence: string
  createdByUserId: number | null
  createdAt: Date
}

// #region Request schemas
/** A calendar month, `YYYY-MM`, from year 1: the day is always the 1st, so no range is taken. */
export const calendarMonth: Type<string> = type(`string`).narrow((value, ctx) => {
  if (!/^\d{4}-\d{2}$/.test(value) || value.startsWith(`0000`)) {
    return ctx.mustBe(`a month like 2026-11`)
  }
  try {
    parseIsoDate(`${value}-01`)
    return true
  } catch {
    return ctx.mustBe(`a month like 2026-11`)
  }
})

const groupIdField = { groupId: UUID_PATTERN } as const

/**
 * The `budget.set` payload. `amount` is a whole number of the currency's smallest unit above zero,
 * or `null` to remove the limit from `month` on. No `currency` is the household's base currency.
 * `expectedVersion` is `null` when the person saw no row for that month, else the row's version.
 */
export const budgetSetPayloadSchema = type({
  ...groupIdField,
  categoryId: UUID_PATTERN,
  month: calendarMonth,
  amount: type(`1 <= number.integer <= ${BUDGET_AMOUNT_MAX}`).or(`null`),
  "currency?": currencyCode,
  expectedVersion: type(`number.integer >= 1`).or(`null`),
  "+": "reject",
})

/**
 * The `budget.method.set` payload. It names no month: a switch always starts in the household's
 * current month. `expectedVersion` is `null` when that month has no method row of its own, else
 * its version, which the month read returns as `methodVersion`.
 */
export const budgetMethodSetPayloadSchema = type({
  ...groupIdField,
  method: type.enumerated(BudgetMethod.LIMITS, BudgetMethod.ENVELOPES),
  expectedVersion: type(`number.integer >= 1`).or(`null`),
  "+": "reject",
})

/**
 * The `budget.move` payload: `amount` of the household's main currency, in its smallest unit, from
 * one envelope to another in `month`. The client makes `id`, so a retry moves nothing twice.
 */
export const budgetMovePayloadSchema = type({
  id: UUID_PATTERN,
  ...groupIdField,
  month: calendarMonth,
  fromCategoryId: UUID_PATTERN,
  toCategoryId: UUID_PATTERN,
  amount: type(`1 <= number.integer <= ${BUDGET_AMOUNT_MAX}`),
  "+": "reject",
})

/** The `budget.assign.same` payload: the envelope month to fill from the month before it. */
export const budgetAssignSamePayloadSchema = type({
  ...groupIdField,
  month: calendarMonth,
  "+": "reject",
})

/** The `budget.month` payload: no month is the current one in the household's time zone. */
export const budgetMonthPayloadSchema = type({
  ...groupIdField,
  "month?": calendarMonth,
  "+": "reject",
})

/** The `household.budgetMessage` payload. */
export const budgetMessageReadPayloadSchema = type({ ...groupIdField, "+": "reject" })

/** The `household.setBudgetMessage` payload: the actor's own hour, `null` for off. */
export const budgetMessageSetPayloadSchema = type({
  ...groupIdField,
  hour: type(`0 <= number.integer <= 23`).or(`null`),
  "+": "reject",
})

/**
 * Validates `value` against `schema`, refuses a currency sent with no amount (a removed limit has
 * none) and a move into the envelope it comes from. Throws `BudgetError("INVALID_REQUEST")`.
 */
export function parseBudgetRequest<S extends Type<object>>(schema: S, value: unknown): S["infer"] {
  const result = schema(value)
  if (result instanceof type.errors) {
    throw new BudgetError("INVALID_REQUEST", result.summary, fieldErrors(result))
  }
  const parsed = result as S["infer"] & {
    amount?: number | null
    currency?: string
    fromCategoryId?: string
    toCategoryId?: string
  }
  if (parsed.amount === null && parsed.currency !== undefined) {
    throw new BudgetError("INVALID_REQUEST", "A removed limit has no currency", {
      currency: { code: "forbidden" },
    })
  }
  if (parsed.fromCategoryId !== undefined && parsed.fromCategoryId === parsed.toCategoryId) {
    throw new BudgetError("INVALID_REQUEST", "A move goes to another envelope", {
      toCategoryId: { code: "same" },
    })
  }
  return parsed
}
// #endregion Request schemas

// #region Authorization
/**
 * Throws unless `role` may read the household's budgets. `null` means the actor is not a member,
 * which answers "group not found" so a stranger cannot tell a household exists.
 */
export function assertCanReadBudgets(role: GroupRole | null): void {
  if (role === null || !canRead(role)) {
    throw new BudgetError("GROUP_NOT_FOUND", "Group not found")
  }
}

/** Throws unless `role` may set or remove a limit (R16). */
export function assertCanWriteBudgets(role: GroupRole | null): void {
  assertCanReadBudgets(role)
  if (!canWrite(role!)) {
    throw new BudgetError("ROLE_INSUFFICIENT", "Only an editor can change budgets")
  }
}

/**
 * Throws unless `role` may switch the household's budgeting method: an admin or the owner, the
 * rule that changes the main currency (`assertCanChangeHouseholdSettings`).
 */
export function assertCanSetBudgetMethod(role: GroupRole | null): void {
  assertCanReadBudgets(role)
  if (!canRename(role!)) {
    throw new BudgetError(
      "ROLE_INSUFFICIENT",
      "Only an admin or the owner can change how the household budgets",
    )
  }
}

/**
 * Checks the category a set names, read inside the household (R12, R17): another household's or
 * an unknown one is `CATEGORY_NOT_FOUND`, an income category carries no limit, and an archived one
 * takes no new amount but may have its limit removed or money moved out of it.
 */
export function assertBudgetCategory(
  category: { kind: CategoryKind; archived: boolean } | null,
  amount: number | null,
): void {
  if (category === null) {
    throw new BudgetError("CATEGORY_NOT_FOUND", "Category not found", {
      categoryId: { code: "notFound" },
    })
  }
  if (category.kind !== CategoryKind.EXPENSE) {
    throw new BudgetError("BUDGET_INCOME_CATEGORY", "Only an expense category has a budget", {
      categoryId: { code: "kindMismatch" },
    })
  }
  if (category.archived && amount !== null) {
    throw new BudgetError("CATEGORY_ARCHIVED", "An archived category takes no new limit", {
      categoryId: { code: "archived" },
    })
  }
}
// #endregion Authorization

// #region Commands and queries
export interface BudgetSetPayload {
  actor: Actor
  groupId: string
  categoryId: string
  month: string
  amount: number | null
  currency?: string
  expectedVersion: number | null
  /** The request this came from. */
  requestId?: string
  /** Makes a retry of this command safe; see the idempotency middleware on the command bus. */
  idempotencyKey?: string
}

/** Sets or removes a category's limit from a month on. */
export class BudgetSetCommand implements Command<BudgetSetPayload, { budget: Budget }> {
  __resultType?: { budget: Budget }
  constructor(public data: BudgetSetPayload) {}
}

export interface BudgetMethodSetPayload {
  actor: Actor
  groupId: string
  method: BudgetMethod
  expectedVersion: number | null
  requestId?: string
  idempotencyKey?: string
}

/** Switches the household's budgeting method from its current month on. */
export class BudgetMethodSetCommand
  implements Command<BudgetMethodSetPayload, { method: BudgetMethodSetting }> {
  __resultType?: { method: BudgetMethodSetting }
  constructor(public data: BudgetMethodSetPayload) {}
}

export interface BudgetMovePayload {
  actor: Actor
  id: string
  groupId: string
  month: string
  fromCategoryId: string
  toCategoryId: string
  amount: number
  requestId?: string
  idempotencyKey?: string
}

/** Moves money from one envelope to another in one month. */
export class BudgetMoveCommand implements Command<BudgetMovePayload, { move: BudgetMove }> {
  __resultType?: { move: BudgetMove }
  constructor(public data: BudgetMovePayload) {}
}

export interface BudgetAssignSamePayload {
  actor: Actor
  groupId: string
  month: string
  requestId?: string
  idempotencyKey?: string
}

/**
 * Fills each envelope of an envelope month that has no assignment with last month's amount and
 * currency; the result is the rows it wrote, none when nothing needed filling.
 */
export class BudgetAssignSameCommand
  implements Command<BudgetAssignSamePayload, { budgets: Budget[] }> {
  __resultType?: { budgets: Budget[] }
  constructor(public data: BudgetAssignSamePayload) {}
}

export interface BudgetMonthPayload {
  actor: Actor
  groupId: string
  month?: string
}

export class BudgetMonthQuery implements Query<BudgetMonthPayload, { budgets: BudgetMonth }> {
  __resultType?: { budgets: BudgetMonth }
  constructor(public data: BudgetMonthPayload) {}
}

/** A member's daily budget message choice: the hour (0-23) it comes from, `null` for off. */
export interface BudgetMessage {
  hour: number | null
}

export interface HouseholdBudgetMessagePayload {
  actor: Actor
  groupId: string
}

/** The actor's own daily budget message choice in a household. */
export class HouseholdBudgetMessageQuery
  implements Query<HouseholdBudgetMessagePayload, BudgetMessage> {
  __resultType?: BudgetMessage
  constructor(public data: HouseholdBudgetMessagePayload) {}
}

export interface HouseholdSetBudgetMessagePayload extends HouseholdBudgetMessagePayload {
  hour: number | null
}

/** Sets or clears the actor's own daily budget message; every member may. */
export class HouseholdSetBudgetMessageCommand
  implements Command<HouseholdSetBudgetMessagePayload, BudgetMessage> {
  __resultType?: BudgetMessage
  constructor(public data: HouseholdSetBudgetMessagePayload) {}
}
// #endregion Commands and queries

// #region Month
/** A limit as a bar compares with it. */
export interface BudgetLimit {
  amount: number
  currency: string
}

/** An expense category, as the month lists it. */
export interface BudgetCategory {
  id: string
  parentId: string | null
  /** An archived category gets no bar; it only takes its spending out of a parent's roll-up. */
  archived: boolean
}

/** One category's bar for one month. */
export interface BudgetRow {
  categoryId: string
  parentId: string | null
  /** `null` when neither the category nor, for a parent, its children have one. */
  limit: BudgetLimit | null
  source: BudgetLimitSource | null
  /**
   * The month's expenses less refunds in {@link currency}, or `null` past the safe range. A parent
   * includes all children unless its limit comes from them, then only live ones with limits (R13).
   */
  spending: number | null
  /** The limit's currency, or the household's base currency when there is no limit. */
  currency: string
  band: BudgetBand | null
  /** Spending as a whole percent of the limit, rounded down; `null` with no band. */
  percent: number | null
  /** Currencies left out for lack of a rate, in the spending or in a child's limit (R8). */
  leftOut: string[]
  /**
   * The newest date of a rate the row's figures used (R6), so a screen can say "about"; `null` when
   * nothing was converted. Converted spending gives its ledger's `spendingRateDate`, the newest
   * across the whole ledger's spending rather than this category's alone: an accepted
   * approximation. A limit summed from children in mixed currencies gives the newest rate it used.
   */
  rateDate: string | null
  /** The category's envelope, only in a month the household budgets with envelopes. */
  envelope?: BudgetEnvelope
  /**
   * The most the subcategory's limit may be this month (R20), only when its parent has a limit of
   * its own and the household budgets with limits.
   */
  allowance?: BudgetBound
}

/** A bound of R20 on a limit, in its parent's currency or in the asked limit's. */
export interface BudgetBound {
  amount: number
  currency: string
  /** Currencies of limits left out of the bound for lack of a rate (R8). */
  leftOut: string[]
}

/**
 * One envelope's month, in the household's main currency. A parent's sums its own envelope and its
 * children's (R13). Each figure is `null` only when a sum in the run is past the safe range.
 */
export interface BudgetEnvelope {
  /** The budget row of exactly this month; none, or one with no amount, is 0. */
  assigned: number | null
  movedIn: number | null
  movedOut: number | null
  /** Expenses less refunds (R15). */
  spent: number | null
  /** What last month left, when above zero, plus assigned and moved in, less moved out and spent. */
  available: number | null
}

/** A month of a household's budgets. */
export interface BudgetMonth {
  /** `YYYY-MM`. */
  month: string
  from: string
  to: string
  baseCurrency: string
  /** Each live expense category, every parent followed by its children. */
  rows: BudgetRow[]
  /** How the household budgets this month. */
  method: BudgetMethod
  /**
   * The version of the method row that starts in this month, `null` when it has none. Read for the
   * current month, it is what `budget.method.set` expects.
   */
  methodVersion: number | null
  /**
   * Under envelopes only: last month's ready to assign, plus this month's income, less what this
   * month assigned and what last month overspent, in the main currency. `null` past the safe range.
   */
  readyToAssign?: number | null
  /** Under envelopes only: currencies the envelope figures left out for lack of a rate (R8). */
  envelopeLeftOut?: string[]
  /**
   * Under envelopes only: those of {@link envelopeLeftOut} that what is available lacks. A currency
   * only an income lacks a rate for changes ready to assign alone, so it is not here. A copy saved
   * on the device before this field existed lacks it, and is read as {@link envelopeLeftOut}.
   */
  availableLeftOut?: string[]
  /**
   * Under envelopes only: each archived category whose envelope, with its children's, has a figure
   * other than zero this month, in the categories' order. Archiving never changes a month's
   * figures, so what such an envelope still holds stays in view; one that is all zeros is left out.
   *
   * An archived subcategory whose parent the month lists is listed here and also counted inside its
   * parent's envelope, so adding both counts it twice: sum with {@link topLevelEnvelopes}. When an
   * amount, a conversion or a ledger sum of the run is past the safe range, every figure is `null`,
   * so every archived envelope is listed, even an empty one.
   */
  archivedEnvelopes?: ArchivedEnvelope[]
  /**
   * Under envelopes only, when last month was an envelope month too: last month's assignments,
   * each category's own row with an amount, in its own currency, so a person can assign the same.
   */
  lastMonthAssignments?: BudgetAssignment[]
  /**
   * The newest of its rows' {@link BudgetRow.rateDate}, `null` when nothing was converted. Under
   * envelopes it also counts the envelope figures' conversions, {@link EnvelopeMonth.rateDate}.
   */
  rateDate: string | null
}

/** The latest of `dates`, ISO days, ignoring `null`; `null` when there is none. */
export function newestDate(dates: readonly (string | null)[]): string | null {
  return dates.reduce<string | null>(
    (newest, date) => date !== null && (newest === null || date > newest) ? date : newest,
    null,
  )
}

/** An archived category's envelope in an envelope month. */
export interface ArchivedEnvelope {
  categoryId: string
  /**
   * The category's parent when the month lists that parent, so its envelope already holds this
   * one; `null` for a top-level category or one whose parent is not listed. A copy saved before
   * this field existed lacks it, and is read as not top-level.
   */
  parentId: string | null
  envelope: BudgetEnvelope
}

/**
 * One figure of each envelope without its subcategories': a parent's envelope sums its own money
 * and its children's, archived ones included, while a move or an assignment changes only its own.
 * A category with no envelope holds 0; `null` when a figure is past the safe range.
 */
export function ownFigures(
  shown: BudgetMonth,
  field: keyof BudgetEnvelope,
): ReadonlyMap<string, number | null> {
  const held = [...shown.rows, ...shown.archivedEnvelopes ?? []].map((one) => ({
    categoryId: one.categoryId,
    parentId: one.parentId,
    total: one.envelope ? one.envelope[field] : 0,
  }))
  const own = new Map(held.map((one) => [one.categoryId, one.total]))
  for (const { parentId, total } of held) {
    const left = parentId === null ? undefined : own.get(parentId)
    if (parentId === null || left === undefined || left === null) continue
    const rest = total === null ? NaN : left - total
    own.set(parentId, Number.isSafeInteger(rest) ? rest : null)
  }
  return own
}

/**
 * The band and whole percent of `spending` against a `limit` above zero (R15). Integers only:
 * below 80% green, from 80% yellow, from 95% up to exactly 100% orange, past it red, so 100.01% is
 * red though it reports 100. Refunds past the spending read as 0%.
 */
export function budgetBand(spending: number, limit: number): { band: BudgetBand; percent: number } {
  const spent = BigInt(Math.max(spending, 0)) * 100n
  const cap = BigInt(limit)
  const band = spent < cap * 80n
    ? BudgetBand.GREEN
    : spent < cap * 95n
    ? BudgetBand.YELLOW
    : spent <= cap * 100n
    ? BudgetBand.ORANGE
    : BudgetBand.RED
  return { band, percent: Number(spent / cap) }
}

/** What {@link budgetMonth} reads besides the month's rows. */
export interface BudgetMonthReaders {
  /** The household's ledger for the month in `currency` (R15): one call per distinct currency. */
  ledger(currency: string): Promise<Ledger>
  rate: EntryRateLookup
}

/**
 * A parent's limit from its children's (R13). One shared currency is summed as it is. Mixed
 * currencies are each converted to `baseCurrency` at the rate of `rateDate`; a limit with no rate
 * is left out and named, never counted as zero. `null` when nothing could be counted or the sum is
 * past the safe range. `rateDate` in the result is the newest rate's date the limit used, `null`
 * with no limit or when nothing was converted.
 */
async function childrenLimit(
  limits: readonly BudgetLimit[],
  baseCurrency: string,
  rateDate: string,
  rate: EntryRateLookup,
): Promise<{ limit: BudgetLimit | null; leftOut: string[]; rateDate: string | null }> {
  const currencies = new Set(limits.map((limit) => limit.currency))
  const currency = currencies.size === 1 ? limits[0].currency : baseCurrency
  const summed = await limitsSum(limits, currency, rateDate, rate)
  const { sum, counted, leftOut } = summed
  const usable = counted > 0 && sum > 0n && sum <= BigInt(Number.MAX_SAFE_INTEGER)
  return usable
    ? { limit: { amount: Number(sum), currency }, leftOut, rateDate: summed.rateDate }
    : { limit: null, leftOut, rateDate: null }
}

/**
 * `limits` summed in `currency`, each other currency converted at the rate of `rateDate`; a limit
 * with no rate is left out and its currency named, never counted as zero (R8). `rateDate` in the
 * result is the newest date of a rate used, `null` when none was.
 */
async function limitsSum(
  limits: readonly BudgetLimit[],
  currency: string,
  rateDate: string,
  rate: EntryRateLookup,
): Promise<{ sum: bigint; counted: number; leftOut: string[]; rateDate: string | null }> {
  const leftOut = new Set<string>()
  let sum = 0n
  let counted = 0
  let newest: string | null = null
  for (const limit of limits) {
    const converted = await convertLimit(limit, currency, rateDate, rate)
    if (converted === null) {
      leftOut.add(limit.currency)
      continue
    }
    sum += BigInt(converted.amount)
    counted++
    newest = newestDate([newest, converted.rateDate])
  }
  return { sum, counted, leftOut: [...leftOut].sort(), rateDate: newest }
}

/**
 * `limit` in `currency` at the rate of `rateDate`, with the date of the rate used (`null` in its
 * own currency); `null` when there is no rate.
 */
async function convertLimit(
  limit: BudgetLimit,
  currency: string,
  rateDate: string,
  rate: EntryRateLookup,
): Promise<{ amount: number; rateDate: string | null } | null> {
  if (limit.currency === currency) return { amount: limit.amount, rateDate: null }
  const used = await rate(limit.currency, currency, rateDate)
  const converted = convertMoney(limit.amount, limit.currency, currency, used)
  return converted.ok && used ? { amount: converted.value, rateDate: used.date } : null
}

/**
 * A household's expense categories and the limits in effect in one month (`limitsAt`), with the
 * day whose rates convert them: the month's last day, or today while the month runs.
 */
export interface BudgetFamily {
  categories: readonly BudgetCategory[]
  limits: ReadonlyMap<string, BudgetLimit>
  rateDate: string
}

/** The live category's live children: the ones a month draws under it. */
function liveChildren(categories: readonly BudgetCategory[], id: string): BudgetCategory[] {
  return categories.filter((category) => !category.archived && category.parentId === id)
}

/**
 * The most a subcategory's limit may be in the month (R20): its parent's own limit less the limits
 * of the parent's other live subcategories, in the parent's currency, never below zero. Their
 * limits count, never their spending. `null` when the category has no live parent with a limit of
 * its own: a parent whose limit is its children's sum caps nothing.
 */
export async function budgetAllowance(
  categoryId: string,
  { categories, limits, rateDate }: BudgetFamily,
  rate: EntryRateLookup,
): Promise<BudgetBound | null> {
  const parentId = categories.find((category) => category.id === categoryId)?.parentId ?? null
  const parent = categories.find((category) => category.id === parentId && !category.archived)
  const parentLimit = parent ? limits.get(parent.id) : undefined
  if (!parent || !parentLimit) return null
  const siblings = liveChildren(categories, parent.id)
    .flatMap((sibling) => sibling.id === categoryId ? [] : limits.get(sibling.id) ?? [])
  const { sum, leftOut } = await limitsSum(siblings, parentLimit.currency, rateDate, rate)
  const left = BigInt(parentLimit.amount) - sum
  return { amount: left > 0n ? Number(left) : 0, currency: parentLimit.currency, leftOut }
}

/**
 * Refuses a limit past R20 before it is written: a subcategory's above its {@link budgetAllowance},
 * the asked amount converted to the parent's currency, and a parent's own below the sum of its live
 * subcategories' limits, converted to the asked currency. Only the month asked is checked. A
 * removal is never refused, nor an amount with no rate to its parent's currency, which cannot be
 * compared. An unknown or archived category passes, for the write to refuse it by its own code.
 */
export async function assertBudgetFits(
  input: BudgetFamily & { categoryId: string; limit: BudgetLimit | null },
  rate: EntryRateLookup,
): Promise<void> {
  const { categoryId, limit, categories, limits, rateDate } = input
  const category = categories.find((candidate) => candidate.id === categoryId)
  if (limit === null || !category || category.archived) return
  const allowance = await budgetAllowance(categoryId, input, rate)
  if (allowance) {
    const asked = await convertLimit(limit, allowance.currency, rateDate, rate)
    if (asked !== null && asked.amount > allowance.amount) {
      throw new BudgetBoundError("BUDGET_OVER_PARENT", allowance)
    }
  }
  const children = liveChildren(categories, categoryId).flatMap((child) =>
    limits.get(child.id) ?? []
  )
  if (children.length === 0) return
  const { sum, leftOut } = await limitsSum(children, limit.currency, rateDate, rate)
  if (BigInt(limit.amount) < sum) {
    throw new BudgetBoundError("BUDGET_UNDER_CHILDREN", {
      amount: Number(sum),
      currency: limit.currency,
      leftOut,
    })
  }
}

/**
 * One month of bars (R13, R15). `categories` are the household's expense categories in the order
 * to show them; only the live ones get a bar, each parent followed by its children, and a child
 * whose parent is not live stands on its own. `limits` holds each category's limit in effect that month. A bar with
 * no limit shows spending in `baseCurrency`. Spending comes from the household's ledger, read once
 * per currency the bars need, so refunds lower it and a parent's includes its children's; a
 * month's limit never carries what an earlier month left unspent. A parent without its own limit
 * compares with its live children's, converted at the rate of the month's last day, or of `today`
 * while the month runs. It counts its own spending and that of live children with limits.
 * A parent with its own limit, or with none, counts all its children's spending.
 */
export async function budgetMonth(
  input: {
    month: string
    from: string
    to: string
    today: string
    baseCurrency: string
    categories: readonly BudgetCategory[]
    limits: ReadonlyMap<string, BudgetLimit>
  },
  readers: BudgetMonthReaders,
): Promise<BudgetMonth> {
  const { baseCurrency, categories, limits } = input
  const rateDate = input.to < input.today ? input.to : input.today
  const live = categories.filter((category) => !category.archived)
  const listed = new Set(live.map((category) => category.id))
  const tops = live.filter((category) =>
    category.parentId === null || !listed.has(category.parentId)
  )
  const childrenOf = (id: string) => live.filter((category) => category.parentId === id)
  const ordered = tops.flatMap((top) => [top, ...childrenOf(top.id)])

  const bars = await Promise.all(ordered.map(async (category) => {
    const own = limits.get(category.id)
    if (own) {
      return { category, limit: own, source: BudgetLimitSource.OWN, leftOut: [], rateDate: null }
    }
    const childLimits = childrenOf(category.id).flatMap((child) => limits.get(child.id) ?? [])
    if (childLimits.length === 0) {
      return { category, limit: null, source: null, leftOut: [], rateDate: null }
    }
    const derived = await childrenLimit(childLimits, baseCurrency, rateDate, readers.rate)
    return { category, ...derived, source: BudgetLimitSource.CHILDREN }
  }))
  const allowances = await Promise.all(
    ordered.map((category) =>
      budgetAllowance(category.id, { categories, limits, rateDate }, readers.rate)
    ),
  )

  const currencies = [...new Set(bars.map((bar) => bar.limit?.currency ?? baseCurrency))]
  const ledgers = new Map(
    await Promise.all(
      currencies.map(async (currency) => [currency, await readers.ledger(currency)] as const),
    ),
  )
  const rows = bars.map(({ category, limit, source, leftOut, rateDate }, index): BudgetRow => {
    const currency = limit?.currency ?? baseCurrency
    const ledger = ledgers.get(currency)!
    const entryOf = (id: string) => ledger.categories.find((entry) => entry.categoryId === id)
    const spentIn = (id: string) => entryOf(id)?.spending ?? 0
    const excludedChildren = source === BudgetLimitSource.CHILDREN
      ? categories.filter((child) =>
        child.parentId === category.id && (child.archived || !limits.has(child.id))
      )
      : []
    const spending = ledger.tooLarge
      ? null
      : excludedChildren.reduce((sum, child) => sum - spentIn(child.id), spentIn(category.id))
    const band = limit && spending !== null ? budgetBand(spending, limit.amount) : null
    // The category's entry includes its children's, archived ones too, so it is converted whenever
    // an excluded child's subtracted spending was.
    const converted = spending !== null && entryOf(category.id)?.converted === true
    return {
      categoryId: category.id,
      parentId: category.parentId,
      limit,
      source,
      spending,
      currency,
      band: band?.band ?? null,
      percent: band?.percent ?? null,
      leftOut: [...new Set([...ledger.spendingLeftOut, ...leftOut])].sort(),
      rateDate: newestDate([rateDate, converted ? ledger.spendingRateDate : null]),
      ...(allowances[index] && { allowance: allowances[index] }),
    }
  })
  return {
    month: input.month,
    from: input.from,
    to: input.to,
    baseCurrency,
    rows,
    method: BudgetMethod.LIMITS,
    methodVersion: null,
    rateDate: newestDate(rows.map((row) => row.rateDate)),
  }
}

/** A method row as the month reads it. */
export interface BudgetMethodMonth {
  /** `YYYY-MM`. */
  month: string
  method: BudgetMethod
}

/** The method of `month` (`YYYY-MM`): the latest row at or before it; none is monthly limits. */
export function budgetMethodAt(rows: readonly BudgetMethodMonth[], month: string): BudgetMethod {
  return latestAtOrBefore(rows, month)?.method ?? BudgetMethod.LIMITS
}

/**
 * The first month (`YYYY-MM`) of the run of envelope months `month` is in, or `null` when `month`
 * is not an envelope month. The run starts at the latest switch to envelopes after a month of
 * limits, or at the first switch, and never more than {@link ENVELOPE_RUN_MAX_MONTHS} months back.
 */
export function envelopeRunStart(rows: readonly BudgetMethodMonth[], month: string): string | null {
  const earlier = rows.filter((row) => row.month <= month).sort((a, b) =>
    a.month < b.month ? 1 : -1
  )
  let start: string | null = null
  for (const row of earlier) {
    if (row.method !== BudgetMethod.ENVELOPES) break
    start = row.month
  }
  if (start === null) return null
  const earliest = shiftMonth(`${month}-01`, 1 - ENVELOPE_RUN_MAX_MONTHS).slice(0, 7)
  return start < earliest ? earliest : start
}

function latestAtOrBefore<T extends { month: string }>(
  rows: readonly T[],
  month: string,
): T | null {
  let latest: T | null = null
  for (const row of rows) {
    if (row.month <= month && (latest === null || row.month > latest.month)) latest = row
  }
  return latest
}

/** An amount in a currency, assigned to a category in a month (`YYYY-MM`). */
export interface BudgetAssignment {
  month: string
  categoryId: string
  amount: number
  currency: string
}

/** A month's moves into and out of one category in one currency, summed. */
export interface BudgetMoveTotal {
  /** `YYYY-MM`. */
  month: string
  categoryId: string
  currency: string
  movedIn: number
  movedOut: number
}

/** One month of an envelope run. */
export interface EnvelopeRunMonth {
  /** `YYYY-MM`. */
  month: string
  /** The household's ledger of the month in its main currency. */
  ledger: Ledger
  /** The day whose rate converts the month's assignments and moves. */
  rateDate: string
}

/** The envelopes of the last month of a run. */
export interface EnvelopeMonth {
  /** Each category's envelope, archived ones included, a parent's with its children's. */
  envelopes: Map<string, BudgetEnvelope>
  /** The archived categories whose envelope has a figure other than zero, in the given order. */
  archived: ArchivedEnvelope[]
  readyToAssign: number | null
  leftOut: string[]
  /** {@link BudgetMonth.availableLeftOut}. */
  availableLeftOut: string[]
  /**
   * The newest date of every rate the run's figures used: its months' income and spending, and
   * each converted assignment and move; `null` when nothing was converted.
   */
  rateDate: string | null
}

interface EnvelopeSums {
  assigned: bigint
  movedIn: bigint
  movedOut: bigint
  spent: bigint
  available: bigint
}

/**
 * The envelopes of the last month of `months`, a run of envelope months oldest first, computed
 * from the ledger and never stored. Each envelope is a category's own: a parent's own spending is
 * its ledger spending less its listed children's. Month by month, an envelope's available is what
 * it had last month, when above zero, plus what was assigned to it, plus moves in, less moves out,
 * less its spending. An overspent envelope shows its negative balance in its month, starts the
 * next one at zero, and the excess comes out of the next month's ready to assign: last month's,
 * plus income, less everything assigned, less last month's overspending. The run's first month
 * starts from zero.
 *
 * `categories` are every expense category, archived ones included, so archiving one changes no
 * month: its assignments still count against ready to assign and its balance still rolls over.
 *
 * Every figure is in `baseCurrency`. An assignment or a move in another currency is converted at
 * its month's `rateDate`; one with no rate is left out and its currency named, never counted at a
 * rate of 1 (R8). A sum past the safe range makes every figure `null`. Integers only. `rateDate`
 * in the result is the newest date of every rate the run used, earlier months included, since
 * they roll into the last month's figures.
 */
export async function envelopeMonth(
  input: {
    baseCurrency: string
    categories: readonly BudgetCategory[]
    months: readonly EnvelopeRunMonth[]
    assignments: readonly BudgetAssignment[]
    moves: readonly BudgetMoveTotal[]
  },
  rate: EntryRateLookup,
): Promise<EnvelopeMonth> {
  const { baseCurrency, categories } = input
  const listed = new Set(categories.map((category) => category.id))
  const childrenOf = new Map<string, string[]>()
  for (const category of categories) {
    if (category.parentId !== null && listed.has(category.parentId)) {
      childrenOf.set(category.parentId, [...childrenOf.get(category.parentId) ?? [], category.id])
    }
  }
  const availableLeftOut = new Set<string>()
  const incomeLeftOut = new Set<string>()
  let tooLarge = false
  let newest: string | null = null
  const toBase = async (amount: number, currency: string, rateDate: string): Promise<bigint> => {
    if (!Number.isSafeInteger(amount)) {
      tooLarge = true
      return 0n
    }
    if (currency === baseCurrency) return BigInt(amount)
    const used = await rate(currency, baseCurrency, rateDate)
    const converted = convertMoney(amount, currency, baseCurrency, used)
    if (converted.ok) {
      newest = newestDate([newest, used?.date ?? null])
      return BigInt(converted.value)
    }
    if (converted.error === "unsafe") tooLarge = true
    else availableLeftOut.add(currency)
    return 0n
  }

  let readyToAssign = 0n
  let overspent = 0n
  let carried = new Map<string, bigint>()
  let last = new Map<string, EnvelopeSums>()
  for (const { month, ledger, rateDate } of input.months) {
    if (ledger.tooLarge || ledger.income === null) tooLarge = true
    for (const code of ledger.spendingLeftOut) availableLeftOut.add(code)
    for (const code of ledger.incomeLeftOut) incomeLeftOut.add(code)
    newest = newestDate([newest, ledger.incomeRateDate, ledger.spendingRateDate])
    const ledgerSpent = new Map(
      ledger.categories.map((entry) => [entry.categoryId, BigInt(entry.spending)]),
    )
    const sums = new Map<string, EnvelopeSums>()
    for (const id of listed) {
      const children = childrenOf.get(id) ?? []
      const spent = children.reduce(
        (sum, child) => sum - (ledgerSpent.get(child) ?? 0n),
        ledgerSpent.get(id) ?? 0n,
      )
      sums.set(id, { assigned: 0n, movedIn: 0n, movedOut: 0n, spent, available: 0n })
    }
    for (const assignment of input.assignments) {
      const sum = assignment.month === month ? sums.get(assignment.categoryId) : undefined
      if (sum) sum.assigned += await toBase(assignment.amount, assignment.currency, rateDate)
    }
    for (const move of input.moves) {
      const sum = move.month === month ? sums.get(move.categoryId) : undefined
      if (!sum) continue
      sum.movedIn += await toBase(move.movedIn, move.currency, rateDate)
      sum.movedOut += await toBase(move.movedOut, move.currency, rateDate)
    }
    let assigned = 0n
    let overspentNow = 0n
    for (const [id, sum] of sums) {
      sum.available = (carried.get(id) ?? 0n) + sum.assigned + sum.movedIn - sum.movedOut -
        sum.spent
      assigned += sum.assigned
      if (sum.available < 0n) overspentNow -= sum.available
    }
    readyToAssign += BigInt(ledger.income ?? 0) - assigned - overspent
    overspent = overspentNow
    carried = new Map([...sums].map(([id, sum]) => [id, sum.available > 0n ? sum.available : 0n]))
    last = sums
  }

  const safe = (value: bigint): number | null =>
    tooLarge || value > BigInt(Number.MAX_SAFE_INTEGER) || value < -BigInt(Number.MAX_SAFE_INTEGER)
      ? null
      : Number(value)
  const envelopes = new Map<string, BudgetEnvelope>()
  for (const id of listed) {
    const parts = [id, ...childrenOf.get(id) ?? []].flatMap((part) => last.get(part) ?? [])
    const total = (field: keyof EnvelopeSums) => safe(parts.reduce((sum, p) => sum + p[field], 0n))
    envelopes.set(id, {
      assigned: total("assigned"),
      movedIn: total("movedIn"),
      movedOut: total("movedOut"),
      spent: total("spent"),
      available: total("available"),
    })
  }
  const archived = categories.flatMap((category) => {
    const envelope = category.archived ? envelopes.get(category.id) : undefined
    const parentId = category.parentId !== null && listed.has(category.parentId)
      ? category.parentId
      : null
    return envelope && Object.values(envelope).some((figure) => figure !== 0)
      ? [{ categoryId: category.id, parentId, envelope }]
      : []
  })
  return {
    envelopes,
    archived,
    readyToAssign: safe(readyToAssign),
    leftOut: [...new Set([...availableLeftOut, ...incomeLeftOut])].sort(),
    availableLeftOut: [...availableLeftOut].sort(),
    rateDate: newest,
  }
}
// #endregion Month

// #region Overview widget
/*
 * The budgets widget on the household overview: one calendar month's bars and a sentence
 * over them. Its figures are `budget.month`'s for that month, read through the same handler, so
 * the overview and the Budgets screen never disagree. Every member reads budgets, so every member
 * sees it; they are the household's own figures, so the operator's group page draws none of them.
 */

/** The budgets widget's id. A saved layout keeps it: never rename it. */
export const BUDGET_WIDGET_IDS = { month: "budgets.month" } as const

/** The query operation of the budgets widget: `budget.month`'s answer for the range's month. */
export const BUDGET_WIDGET_OPERATION = "budget.widget.month"

/** The budgets widget, full width: it draws a bar per budget. */
export const BUDGET_WIDGETS: readonly WidgetDefinition[] = [{
  id: BUDGET_WIDGET_IDS.month,
  titleKey: "BudgetWidgets.title",
  size: "full",
  canView: canRead,
  operation: BUDGET_WIDGET_OPERATION,
  operatorView: "never",
}]

/**
 * The month, `YYYY-MM`, the budgets widget shows for a range ending on `to`: the calendar month
 * holding the range's last day, but never later than the household's current month in `timeZone`
 * at `now`. "This year" on 16 November is November, and "Last month" is last month.
 */
export function budgetWidgetMonth(to: string, now: Date, timeZone: string): string {
  const today = isoDateInTz(now, timeZone)
  return (to < today ? to : today).slice(0, 7)
}

/** What the budgets widget query carries: the overview's widget payload, as every widget gets it. */
export interface BudgetWidgetPayload {
  actor: Actor
  groupId: string
  from: string
  to: string
  /** The zone the page cut "today" in. Checked and otherwise unused: the household's own decides. */
  timeZone: string
}

/**
 * A budgets widget payload as the handler needs it. Throws `BudgetError("INVALID_REQUEST")` for a
 * payload that fails the overview's widget schema, a range that does not run forward or is longer
 * than a year, and a zone the runtime does not know. Whatever the range, one month is read.
 */
export function parseBudgetWidgetRequest(value: unknown): Omit<BudgetWidgetPayload, "actor"> {
  const request = parseBudgetRequest(transactionWidgetPayloadSchema, value)
  if (overviewPeriods(request) === null) {
    throw new BudgetError(
      "INVALID_REQUEST",
      `A range runs forward and spans at most ${OVERVIEW_RANGE_MAX_DAYS} days`,
      { to: { code: "after", values: { rule: request.from } } },
    )
  }
  if (!isValidTimeZone(request.timeZone)) {
    throw new BudgetError("INVALID_REQUEST", "The time zone is unknown", {
      timeZone: { code: "timeZone" },
    })
  }
  return request
}

/** A category as the widget draws its bar: its name, icon and colour, and where it sits. */
export interface BudgetWidgetCategory {
  id: string
  name: string
  icon: CategoryIcon
  color: string
  parentId: string | null
}

/**
 * The budgets widget's answer: exactly what `budget.month` answers for the month, and the names
 * of its rows' and archived envelopes' categories, which the overview has no other way to read.
 */
export interface BudgetWidgetResult {
  budgets: BudgetMonth
  categories: BudgetWidgetCategory[]
}

/** The budgets of the month the range ends in, as the Budgets screen reads them. */
export class BudgetWidgetQuery implements Query<BudgetWidgetPayload, BudgetWidgetResult> {
  __resultType?: BudgetWidgetResult
  constructor(public data: BudgetWidgetPayload) {}
}

/** A budget past its limit, or an envelope below zero, by how much. */
export interface BudgetOver {
  categoryId: string
  /** Above zero, in the smallest unit of `currency`. */
  amount: number
  currency: string
}

/** How a month's budgets stand: what the widget's sentence says. */
export interface BudgetStanding {
  /** The budgets the sentence counts. */
  total: number
  onTrack: number
  /** The budgets that are over, the most over first. */
  over: BudgetOver[]
  /**
   * Currencies the counted figures left out for lack of a rate. The month names them for its whole
   * ledger, not per category, so no sentence can say which budget is on track.
   */
  leftOut: string[]
  /** A counted figure is past the safe range, so no sentence can be said either. */
  tooLarge: boolean
}

/**
 * The envelopes of an envelope month that no listed envelope holds: each live row whose parent is
 * not listed, then each archived envelope with `parentId` `null`. A parent's envelope already holds
 * its children's, so counting these counts every figure once. An archived envelope cached before
 * `parentId` existed lacks it and is left out.
 */
export function topLevelEnvelopes(
  month: BudgetMonth,
): { categoryId: string; envelope: BudgetEnvelope }[] {
  const archived = (month.archivedEnvelopes ?? []).filter((held) => held.parentId === null)
  const listed = new Set([...month.rows, ...archived].map((budget) => budget.categoryId))
  const live = month.rows.flatMap((row) =>
    row.envelope && (row.parentId === null || !listed.has(row.parentId))
      ? [{ categoryId: row.categoryId, envelope: row.envelope }]
      : []
  )
  return [...live, ...archived.map(({ categoryId, envelope }) => ({ categoryId, envelope }))]
}

/**
 * The envelopes an envelope month's budgets are: its {@link topLevelEnvelopes} that hold or moved
 * money this month, or were spent from. One that is idle, every figure 0, is not a budget. The
 * overview's sentence counts these and its card draws these, so both describe the same envelopes.
 */
export function countedEnvelopes(
  month: BudgetMonth,
): { categoryId: string; envelope: BudgetEnvelope }[] {
  return topLevelEnvelopes(month).filter(({ envelope }) => {
    const { assigned, movedIn, movedOut, spent, available } = envelope
    return [assigned, movedIn, movedOut, spent, available].some((figure) => figure !== 0)
  })
}

/** The currencies an envelope month's available money lacks, see {@link BudgetMonth.availableLeftOut}. */
const lackingAvailable = (month: BudgetMonth): readonly string[] =>
  month.availableLeftOut ?? month.envelopeLeftOut ?? []

/**
 * How `month`'s budgets stand. Under monthly limits a budget is a category's own limit: a parent
 * whose limit is its children's sum is not counted again, as its children are, unless it is over
 * while none of them is (spending on the parent itself). A budget is over when its spending is
 * past the limit (band red). Under envelopes a budget is a top-level envelope (a
 * parent's holds its children's) that holds or moved money this month, or was spent from; it is
 * over when what is available is below zero. An archived category's envelope counts the same way
 * when it is top-level, so archiving an overspent one hides nothing; a live category whose parent
 * is such an archived envelope is inside it and not counted again. An archived envelope with no
 * `parentId`, cached before it had one, is not counted. Every other budget is on track. The most
 * over comes first: by amount when every over one shares a currency, else by how far past its
 * limit it is.
 */
export function budgetStanding(month: BudgetMonth): BudgetStanding {
  const over: (BudgetOver & { limit: number })[] = []
  let total = 0
  let tooLarge = false
  const counted = month.method === BudgetMethod.ENVELOPES ? [...lackingAvailable(month)] : []
  if (month.method === BudgetMethod.ENVELOPES) {
    for (const { categoryId, envelope: { available } } of countedEnvelopes(month)) {
      total++
      if (available === null) tooLarge = true
      else if (available < 0) {
        over.push({ categoryId, amount: -available, currency: month.baseCurrency, limit: 0 })
      }
    }
  } else {
    const childOver = new Set(
      month.rows.flatMap((row) => row.band === BudgetBand.RED ? row.parentId ?? [] : []),
    )
    for (const row of month.rows) {
      // A parent's sum of its children's limits is counted only when nothing under it says so.
      const sumOver = row.source === BudgetLimitSource.CHILDREN && row.band === BudgetBand.RED &&
        !childOver.has(row.categoryId)
      if (row.limit === null || (row.source !== BudgetLimitSource.OWN && !sumOver)) continue
      total++
      counted.push(...row.leftOut)
      if (row.spending === null) tooLarge = true
      else if (row.band === BudgetBand.RED) {
        over.push({
          categoryId: row.categoryId,
          amount: row.spending - row.limit.amount,
          currency: row.currency,
          limit: row.limit.amount,
        })
      }
    }
  }
  const oneCurrency = new Set(over.map((item) => item.currency)).size <= 1
  // Past its limit by spending / limit; compared crosswise in integers, so no ratio is rounded.
  const byShare = (a: typeof over[number], b: typeof over[number]) => {
    const left = BigInt(a.amount + a.limit) * BigInt(b.limit)
    const right = BigInt(b.amount + b.limit) * BigInt(a.limit)
    return left === right ? 0 : left > right ? -1 : 1
  }
  over.sort(oneCurrency ? (a, b) => b.amount - a.amount : byShare)
  return {
    total,
    onTrack: total - over.length,
    over: over.map(({ limit: _limit, ...item }) => item),
    leftOut: [...new Set(counted)].sort(),
    tooLarge,
  }
}

/**
 * What is left to spend in `month`, in its base currency, negative when over: under envelopes the
 * sum of the counted envelopes' available money; under limits the sum of limit less spending over
 * the rows with a limit whose parent has none, so a parent and its children are never counted
 * twice, a limit in another currency converted at the rate of `today`. A skip says why no
 * honest figure exists: `none` with no budget, `leftOut` with a currency left out for lack of a
 * rate, `tooLarge` with a figure or the sum past the safe range.
 */
export async function budgetLeft(
  month: BudgetMonth,
  rate: EntryRateLookup,
  today: string,
): Promise<{ amount: number } | { skip: "none" | "leftOut" | "tooLarge" }> {
  const left: BudgetLimit[] = []
  if (month.method === BudgetMethod.ENVELOPES) {
    const counted = countedEnvelopes(month)
    if (counted.length === 0) return { skip: "none" }
    if (counted.some(({ envelope }) => envelope.available === null)) return { skip: "tooLarge" }
    if (lackingAvailable(month).length > 0) return { skip: "leftOut" }
    for (const { envelope: { available } } of counted) {
      if (available !== null) left.push({ amount: available, currency: month.baseCurrency })
    }
  } else {
    const limits = new Map(month.rows.map((row) => [row.categoryId, row.limit]))
    const counted = month.rows.filter((row) =>
      row.limit !== null && (row.parentId === null || !limits.get(row.parentId))
    )
    if (counted.length === 0) return { skip: "none" }
    if (counted.some((row) => row.spending === null)) return { skip: "tooLarge" }
    if (counted.some((row) => row.leftOut.length > 0)) return { skip: "leftOut" }
    for (const { limit, spending } of counted) {
      if (limit && spending !== null) {
        left.push({ amount: limit.amount - spending, currency: limit.currency })
      }
    }
  }
  const { sum, leftOut } = await limitsSum(left, month.baseCurrency, today, rate)
  if (leftOut.length > 0) return { skip: "leftOut" }
  const safe = BigInt(Number.MAX_SAFE_INTEGER)
  return sum > safe || sum < -safe ? { skip: "tooLarge" } : { amount: Number(sum) }
}
// #endregion Overview widget

// #region Ports
export interface BudgetSetInput {
  groupId: string
  categoryId: string
  month: string
  amount: number | null
  /** `null` exactly when `amount` is. */
  currency: string | null
  expectedVersion: number | null
  requestId?: string
}

export interface BudgetMethodSetInput {
  groupId: string
  /** The household's current month, `YYYY-MM`. */
  month: string
  method: BudgetMethod
  expectedVersion: number | null
  requestId?: string
}

export interface BudgetMoveInput {
  id: string
  groupId: string
  month: string
  fromCategoryId: string
  toCategoryId: string
  amount: number
  /** The household's main currency now. */
  currency: string
  requestId?: string
}

export interface BudgetAssignSameInput {
  groupId: string
  /** The envelope month to fill, `YYYY-MM`; the month before it is an envelope month too. */
  month: string
  requestId?: string
}

/**
 * Where budgets are kept. Each write checks the actor's role again on the locked membership row
 * (`lockActorRole`), checks what it names inside the household under that lock, writes and
 * records one change on the group, in one transaction.
 */
export interface BudgetRepository {
  /**
   * Writes the month's row. Throws the refusals of {@link assertBudgetCategory} and
   * {@link BudgetVersionConflictError}. A new row gets a version 7 id.
   */
  set(input: BudgetSetInput, actorId: number): Promise<Budget>
  /**
   * Writes the household's method row for `input.month` at the version named, an admin or the
   * owner only ({@link assertCanSetBudgetMethod}). Throws {@link BudgetVersionConflictError}.
   */
  setMethod(input: BudgetMethodSetInput, actorId: number): Promise<BudgetMethodSetting>
  /**
   * Stores a move, an editor or above only. Both categories pass {@link assertBudgetCategory},
   * From first, taking no new amount, so it may be archived; To as a new amount would. A retry
   * with the same id and fields returns the stored move and records nothing; the same id with
   * other fields, or another household's, is `ID_ALREADY_EXISTS`.
   */
  move(input: BudgetMoveInput, actorId: number): Promise<BudgetMove>
  /**
   * Gives each live expense category with an amount in the month before `input.month` and none in
   * `input.month` (no row, or a removal's) last month's amount and currency, an editor or above
   * only. Returns the rows written, each with its change recorded as a set does; none needing it
   * writes and records nothing, so a second run changes nothing.
   */
  assignSame(input: BudgetAssignSameInput, actorId: number): Promise<Budget[]>
  /** The household's method rows at or before `month` (`YYYY-MM`), oldest first. */
  methodsUpTo(groupId: string, month: string): Promise<BudgetMethodSetting[]>
  /** The budget rows with an amount whose month is from `from` to `to` (`YYYY-MM`), exactly. */
  assignmentsIn(groupId: string, from: string, to: string): Promise<BudgetAssignment[]>
  /** The moves from `from` to `to` (`YYYY-MM`), summed per month, category and currency. */
  moveTotalsIn(groupId: string, from: string, to: string): Promise<BudgetMoveTotal[]>
  /** Each category's latest row at or before `month` (`YYYY-MM`), rows with no amount included. */
  limitsAt(groupId: string, month: string): Promise<Budget[]>
  /** The household's expense categories, archived ones included, by name. */
  categories(groupId: string): Promise<BudgetCategory[]>
  /** The household's time zone, the one its months are cut in (R14). */
  timeZoneOf(groupId: string): Promise<string | null>
}

/** Where each member's daily budget message hour is kept; no row is off. */
export interface BudgetMessageRepository {
  get(groupId: string, userId: number): Promise<BudgetMessage>
  /**
   * Saves the hour and answers it as saved; `null` removes it. `null`, and nothing written, for a
   * save by a non-member.
   */
  set(groupId: string, userId: number, hour: number | null): Promise<BudgetMessage | null>
}
// #endregion Ports

// #region Export file
/**
 * One budget row in a household's export file: its category, by its id in the same file, the
 * month it starts in and its amount and currency, `null` together for a removed limit. Never a
 * person or a version.
 */
export const budgetExportEntrySchema = type({
  id: UUID_PATTERN,
  categoryId: UUID_PATTERN,
  month: calendarMonth,
  amount: type(`1 <= number.integer <= ${BUDGET_AMOUNT_MAX}`).or(`null`),
  currency: currencyCode.or(`null`),
  createdAt: `string.date.iso.parse`,
  updatedAt: `string.date.iso.parse`,
  "+": `reject`,
})
export type BudgetExportEntry = typeof budgetExportEntrySchema.infer

/** One budgeting method row in a household's export file: the method from its month on. */
export const budgetMethodExportEntrySchema = type({
  id: UUID_PATTERN,
  month: calendarMonth,
  method: type.enumerated(BudgetMethod.LIMITS, BudgetMethod.ENVELOPES),
  createdAt: `string.date.iso.parse`,
  updatedAt: `string.date.iso.parse`,
  "+": `reject`,
})
export type BudgetMethodExportEntry = typeof budgetMethodExportEntrySchema.infer

/**
 * One envelope move in a household's export file: money moved between two categories, by their
 * ids in the same file, in one month, in the currency it was made in. Never a person.
 */
export const budgetMoveExportEntrySchema = type({
  id: UUID_PATTERN,
  month: calendarMonth,
  fromCategoryId: UUID_PATTERN,
  toCategoryId: UUID_PATTERN,
  amount: type(`1 <= number.integer <= ${BUDGET_AMOUNT_MAX}`),
  currency: currencyCode,
  createdAt: `string.date.iso.parse`,
  "+": `reject`,
})
export type BudgetMoveExportEntry = typeof budgetMoveExportEntrySchema.infer

/** What a refusal calls each field of a budget file entry. */
const BUDGET_EXPORT_LABELS = {
  id: `id`,
  categoryId: `category`,
  fromCategoryId: `from category`,
  toCategoryId: `to category`,
  month: `month`,
  method: `method`,
  amount: `amount`,
  currency: `currency`,
  createdAt: `creation date`,
  updatedAt: `last change date`,
}

/** `schema`'s reading of `entry`, or `BudgetError("INVALID_REQUEST")` in plain words. */
function parseBudgetFileEntry<S extends Type<object>>(
  schema: S,
  noun: string,
  entry: unknown,
): S["infer"] {
  const shape = schema(entry)
  if (shape instanceof type.errors) {
    throw new BudgetError(
      `INVALID_REQUEST`,
      plainEntryProblem(shape, noun, BUDGET_EXPORT_LABELS),
      fieldErrors(shape),
    )
  }
  return shape as S["infer"]
}

/**
 * Checks one budget row of a file with the rules of a set: a whole amount above zero, or none,
 * with a currency exactly when it has an amount. Throws `BudgetError`.
 */
export function parseBudgetExportEntry(entry: unknown): BudgetExportEntry {
  const budget = parseBudgetFileEntry(budgetExportEntrySchema, `budget`, entry)
  if ((budget.amount === null) !== (budget.currency === null)) {
    throw new BudgetError(
      `INVALID_REQUEST`,
      `the currency must be there exactly when the amount is`,
      { currency: { code: `mismatch` } },
    )
  }
  return budget
}

/** Checks one budgeting method row of a file. Throws `BudgetError`. */
export function parseBudgetMethodExportEntry(entry: unknown): BudgetMethodExportEntry {
  return parseBudgetFileEntry(budgetMethodExportEntrySchema, `budget method`, entry)
}

/**
 * Checks one envelope move of a file with the rules of a move: an amount above zero, into another
 * envelope than it comes from. Throws `BudgetError`.
 */
export function parseBudgetMoveExportEntry(entry: unknown): BudgetMoveExportEntry {
  const move = parseBudgetFileEntry(budgetMoveExportEntrySchema, `budget move`, entry)
  if (move.fromCategoryId === move.toCategoryId) {
    throw new BudgetError(`INVALID_REQUEST`, `it moves money into the envelope it comes from`, {
      toCategoryId: { code: `same` },
    })
  }
  return move
}

/** A problem a file's budget entries have, by index, for the import's check. */
export interface BudgetFileProblem {
  index: number
  problem: string
  issue: GroupImportIssue
}

/**
 * What is wrong across a file's budget rows: a second row for the same category and month, which
 * a household cannot hold.
 */
export function budgetExportProblems(
  budgets: readonly Pick<BudgetExportEntry, `categoryId` | `month`>[],
): BudgetFileProblem[] {
  return repeats(budgets, (budget) => `${budget.categoryId} ${budget.month}`).map((index) => ({
    index,
    problem: `another budget in the file has the same category and month`,
    issue: { code: `duplicate`, field: `month` },
  }))
}

/**
 * What is wrong across a file's budgeting method rows: a second row for the same month, which a
 * household cannot hold.
 */
export function budgetMethodExportProblems(
  methods: readonly Pick<BudgetMethodExportEntry, `month`>[],
): BudgetFileProblem[] {
  return repeats(methods, (method) => method.month).map((index) => ({
    index,
    problem: `another budget method in the file has the same month`,
    issue: { code: `duplicate`, field: `month` },
  }))
}

/** The indexes of the entries whose key an earlier entry already had. */
function repeats<T>(entries: readonly T[], keyOf: (entry: T) => string): number[] {
  const seen = new Set<string>()
  const found: number[] = []
  entries.forEach((entry, index) => {
    const key = keyOf(entry)
    if (seen.has(key)) found.push(index)
    seen.add(key)
  })
  return found
}

/** The category a budget file entry names, by its id in the file; `null` when the file has none. */
export type BudgetFileCategory = (fileId: string) => { kind: CategoryKind } | null

/** What is wrong between a file's budget rows and its categories: one the file lacks, by index. */
export function budgetReferenceProblems(
  budgets: readonly Pick<BudgetExportEntry, `categoryId`>[],
  category: BudgetFileCategory,
): BudgetFileProblem[] {
  const problems: BudgetFileProblem[] = []
  budgets.forEach((budget, index) => {
    if (category(budget.categoryId) === null) {
      problems.push({
        index,
        problem: `its category is not among the file's categories`,
        issue: { code: `notFound`, field: `categoryId` },
      })
    }
  })
  return problems
}

/**
 * The rows all of whose categories are expense categories, the only kind a limit counts in. A
 * category with no entries may switch to income while limits name it, so the app itself makes
 * such rows; an import skips those limits instead of refusing the file, as the reads ignore them.
 * Envelope moves never pass through here: the read counts each side that is still an expense
 * category. A category the file lacks is a refusal of the reference checks, run before this.
 */
export function rowsInExpenseCategories<T>(
  rows: readonly T[],
  categoryIdsOf: (row: T) => readonly string[],
  category: BudgetFileCategory,
): T[] {
  return rows.filter((row) =>
    categoryIdsOf(row).every((id) => category(id)?.kind === CategoryKind.EXPENSE)
  )
}

/** What is wrong between a file's envelope moves and its categories: one the file lacks, by index. */
export function budgetMoveReferenceProblems(
  moves: readonly Pick<BudgetMoveExportEntry, `fromCategoryId` | `toCategoryId`>[],
  category: BudgetFileCategory,
): BudgetFileProblem[] {
  const problems: BudgetFileProblem[] = []
  moves.forEach((move, index) => {
    const field = category(move.fromCategoryId) === null
      ? `fromCategoryId`
      : category(move.toCategoryId) === null
      ? `toCategoryId`
      : null
    if (field !== null) {
      problems.push({
        index,
        problem: `its category is not among the file's categories`,
        issue: { code: `notFound`, field },
      })
    }
  })
  return problems
}
// #endregion Export file

// #region Admin
/** How many households the operator's budgets page lists, most categories with a limit first. */
export const ADMIN_BUDGETS_HOUSEHOLD_LIMIT = 20

/** One household of {@link AdminBudgetsOverview}: how it budgets this month, never with what. */
export interface AdminBudgetsHousehold {
  groupId: string
  groupName: string
  /** Live expense categories with a limit this month, as the household's budgets page counts. */
  categories: number
  /** The method in effect this month; a household that never switched uses monthly limits. */
  method: BudgetMethod
  /** `YYYY-MM-DD` in UTC, the latest change to its budgets or its method. */
  lastChangeDate: string
}

/**
 * What the operator's budgets page shows for the current calendar month in UTC: counts, methods and
 * days only. Never an amount, a currency, a move, a category name or a person: they say how much a
 * household plans to spend and on what.
 *
 * A category has a limit this month when it is a live expense category and, under monthly limits,
 * its latest row at or before the month has an amount, or, under envelopes, the row of exactly the
 * month has one: the same categories the household's own budgets page counts.
 */
export interface AdminBudgetsOverview {
  /** `YYYY-MM`, the month counted. */
  month: string
  /** Households with at least one category with a limit this month. */
  households: number
  /** Categories with a limit this month, across every household. */
  categories: number
  /** Households whose method this month is envelopes. */
  envelopeHouseholds: number
  /**
   * At most {@link ADMIN_BUDGETS_HOUSEHOLD_LIMIT} households that have ever set a budget or a
   * method: the most categories with a limit first, then by id.
   */
  topHouseholds: AdminBudgetsHousehold[]
}
// #endregion Admin
