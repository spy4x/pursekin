import { type } from "arktype"
import type { Command, Query } from "@spy4x/platform/cqrs"
import {
  convertMoney,
  currencyCode,
  currencyDecimals,
  type CustomCurrency,
  type ExchangeRate,
} from "@spy4x/platform/universal/money"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { type FieldErrors, fieldErrors } from "@spy4x/validation"
import type { Actor } from "@domain/identity"
import { assertCanEditDetails, GroupError, type GroupRole } from "@domain/groups"

/**
 * A household's main currency and the exchange rates its totals convert through. The main
 * currency is a Pursekin setting of a group, kept in its own table (`household_settings`) so the
 * group files stay Seed's. Rates are reference data the worker fetches each day; a household never
 * writes one. `docs/pursekin/exchange-rates.md` is the operator's guide.
 */

/** The main currency of a group nobody has chosen one for. */
export const DEFAULT_BASE_CURRENCY = "EUR"

/** The base every ECB rate is quoted in: one euro buys `rate` of the quote. */
export const ECB_BASE = "EUR"

/** The first day of the ECB's reference rates. Nothing earlier is fetched. */
export const ECB_FIRST_DATE = "1999-01-04"

/** A crypto coin Pursekin accepts as an account's currency, with its id at the price source. */
export interface Coin extends CustomCurrency {
  /** The coin's id at CoinGecko, the price source: `bitcoin`, `ethereum`. */
  coingeckoId: string
}

/**
 * The coins a crypto account may hold. Decimals are the coin's own, capped at 8, so every amount
 * stays a safe integer: ETH is stored at 8, not its chain's 18. A code is never an ISO 4217 code,
 * which ts-libs `currencyOptions` refuses (the test runs every row through it). Adding a coin is
 * one line here and the same code in the `accounts_currency_check` migration.
 */
export const COINS: readonly Coin[] = [
  { code: "BTC", name: "Bitcoin", decimals: 8, coingeckoId: "bitcoin" },
  { code: "ETH", name: "Ethereum", decimals: 8, coingeckoId: "ethereum" },
]

/** Whether `code` is a listed coin. */
export function isCoin(code: string): boolean {
  return COINS.some((coin) => coin.code === code)
}

/** A listed coin's code, for an arktype schema. */
export const coinCode = type.enumerated(...COINS.map((coin) => coin.code))

/** An ISO 4217 code or a listed coin: every currency an account may hold. */
export const accountCurrencyCode = currencyCode.or(coinCode)

/**
 * The decimals of any currency Pursekin accepts: a listed coin's own, else the ISO 4217 table's.
 * Every amount of an account is scaled and formatted with this, never with `Intl`'s guess, which
 * gives `BTC` two.
 */
export function amountDecimals(code: string): number {
  return COINS.find((coin) => coin.code === code)?.decimals ?? currencyDecimals(code)
}

/**
 * A form amount moved to currency `to`: the same amount the person sees, in `to`'s smallest
 * unit, so 12.00 USD (1200) is 12 JPY. `undefined` when `to` cannot hold it exactly (12.34 USD in
 * JPY) or it grows past the largest amount; rounding would change the amount without a word.
 * Without a currency the field shows nothing, so clearing the currency clears the amount too.
 */
export function balanceInCurrency(
  amount: number | null,
  from: string | null,
  to: string | null,
): number | null | undefined {
  if (to === null) return null
  if (amount === null || from === null) return amount
  const shift = amountDecimals(to) - amountDecimals(from)
  const scaled = shift >= 0 ? amount * 10 ** shift : amount / 10 ** -shift
  return Number.isSafeInteger(scaled) ? scaled : undefined
}

/**
 * `convertMoney` with each side's decimals from `amountDecimals`, so a coin is scaled by its own 8
 * decimals and not by `Intl`'s guess of 2, which would put 0.5 BTC a million times off.
 */
export function convertAmount(
  amount: number,
  from: string,
  to: string,
  rate: ExchangeRate | null,
): ReturnType<typeof convertMoney> {
  return convertMoney(amount, from, to, rate, {
    fromDecimals: amountDecimals(from),
    toDecimals: amountDecimals(to),
  })
}

/**
 * The sources a rate row names, as the ts-libs clients name themselves: the ECB through
 * Frankfurter, Frankfurter's blend of official sources for the currencies the ECB lacks, and the
 * optional fallback (exchangerate-api.com). Listed in the order they win in on one day. A fallback
 * rate never leaves the server: its provider's terms forbid serving it through an API. `demo` labels
 * the public demo's sample rates, which the nightly reset replaces, so a real rate is never stored
 * under their label.
 */
export const RATE_SOURCES = {
  ecb: "frankfurter:ECB",
  blend: "frankfurter",
  fallback: "exchangerate-api",
  demo: "demo",
} as const

/** CoinGecko, which prices the listed coins: its id as the ts-libs client names itself. */
export const COIN_PRICE_SOURCE = "coingecko"

/**
 * The most calls the daily job makes to CoinGecko in one calendar month: its Demo plan's monthly
 * limit. One call prices one coin.
 */
export const COIN_PRICE_MONTHLY_CAP = 10_000

/** Twelve Data, which prices the holdings: its id as the ts-libs client names itself. */
export const SECURITY_PRICE_SOURCE = "twelvedata"

/**
 * The most calls the daily job makes to Twelve Data in one calendar month: the free key's 800
 * credits a day for 30 days. One call prices one holding.
 */
export const SECURITY_PRICE_MONTHLY_CAP = 24_000

/**
 * The most Twelve Data calls one run of the daily job makes: the free key allows 8 a minute, and a
 * job's claim lasts 60 seconds with no renewal, so the job cannot wait for the next minute. The
 * holdings past it are asked on the next day's run, the oldest price first.
 */
export const SECURITY_PRICE_CALLS_PER_RUN = 8

/**
 * Today's price of a listed coin: one coin buys `price` euros (a plain decimal string), as of
 * 00:00 UTC on `date`. Only the latest price is kept, never a history.
 */
export interface CoinPrice {
  coin: string
  price: string
  date: string
}

/** The kinds of the outbox and audit rows a settings change writes. */
export const HOUSEHOLD_EVENTS = {
  /** The group's change log entry: other members' pages read the settings again. */
  settingsUpdated: "household.settings_updated",
  /** The activity row, with the old and the new currency. */
  mainCurrencyChanged: "household.main_currency_changed",
  /** The activity row of the AI review switch, with its old and new value. */
  aiReviewChanged: "household.ai_review_changed",
  /** The activity row of the Ask Pursekin switch, with its old and new value. */
  aiAskChanged: "household.ai_ask_changed",
} as const

/**
 * The rate a conversion uses, or why there is none. A found rate is that date's or the latest
 * earlier one (R6), with the date and source it is for. `rate` may be quoted either way round, as
 * `convertMoney` accepts. No rate is a typed answer a screen names, never `0` or `1`.
 */
export type RateLookup =
  | { found: true; rate: ExchangeRate }
  | { found: false; reason: "no-rate" }

/** A group's household settings as the API returns them. */
export interface HouseholdSettings {
  groupId: string
  baseCurrency: string
  /**
   * `0` while the group has the default and nobody saved; then 1 and up, growing by one with each
   * save. A save names the version it was made from.
   */
  version: number
  /** Whether a person saved the setting; the default does not count (the first step). */
  chosen: boolean
  /**
   * Whether the household lets the server send its review to the AI provider. Off by
   * default; nothing about the household is sent while it is off.
   */
  aiReview: boolean
  /**
   * Whether the household lets Ask Pursekin send matching entries (including memos, accounts,
   * categories, split parts and tags) to the AI provider. Off by default and separate from
   * {@link aiReview}.
   */
  aiAsk: boolean
  updatedAt: Date | null
}

/** The settings of a group nobody saved yet. */
export function defaultHouseholdSettings(groupId: string): HouseholdSettings {
  return {
    groupId,
    baseCurrency: DEFAULT_BASE_CURRENCY,
    version: 0,
    chosen: false,
    aiReview: false,
    aiAsk: false,
    updatedAt: null,
  }
}

/** The AI provider preset and custom host a household consents to when turning AI on. */
export interface AiConsentTarget {
  provider: string
  /** Custom host when `AI_BASE_URL` differs from the preset's origin, else `null`. */
  host: string | null
}

/**
 * What the settings section reads: the settings, the latest free rate of each currency the group
 * uses with its date, every currency this server has a daily rate for, and today's price of each
 * coin an account on this server holds. Fallback rates are never in `rates`; a currency only the
 * fallback covers is still in `ratedCurrencies`, which names codes, not rates.
 */
export interface HouseholdSettingsView {
  settings: HouseholdSettings
  rates: ExchangeRate[]
  ratedCurrencies: string[]
  coinPrices: CoinPrice[]
  /** Whether the server has an AI provider set (`AI_PROVIDER`), so the review can run at all. */
  aiAvailable: boolean
  /** The provider's preset name (`openai`, `deepseek`, `gemini`, `ollama`) or custom host, or `null` with none. */
  aiProvider: string | null
  /** Whether AI review was paused because the server's AI provider or host changed. */
  aiProviderChanged?: boolean
  /** Whether Ask Pursekin was paused because the server's AI provider or host changed. */
  aiAskProviderChanged?: boolean
}

export type HouseholdErrorCode =
  | "GROUP_NOT_FOUND"
  | "INVALID_REQUEST"
  | "ROLE_INSUFFICIENT"
  | "VERSION_CONFLICT"

export class HouseholdError extends Error {
  constructor(
    public readonly code: HouseholdErrorCode,
    message: string,
    /** Each failed field's code and rule, when a schema refused the request. */
    public readonly fields?: FieldErrors,
  ) {
    super(message)
    this.name = "HouseholdError"
  }
}

/**
 * A save named a version the settings moved past: another member saved first. It carries the
 * settings as they are now, so the dialog can say what the other member chose.
 */
export class HouseholdVersionConflictError extends HouseholdError {
  constructor(public readonly current: HouseholdSettings) {
    super("VERSION_CONFLICT", "The settings were changed by someone else")
    this.name = "HouseholdVersionConflictError"
  }
}

// #region Request schemas
const groupIdField = { groupId: UUID_PATTERN } as const

/** The `household.updateSettings` payload: the new main currency and the version it replaces. */
export const householdUpdateSettingsPayloadSchema = type({
  ...groupIdField,
  baseCurrency: currencyCode,
  version: "number.integer >= 0",
  /** The AI review switch; left out, it stays as it is, so an older client keeps working. */
  "aiReview?": "boolean",
  /** The Ask Pursekin switch; left out, it stays as it is. */
  "aiAsk?": "boolean",
  "+": "reject",
})

/** The `household.settings` payload. */
export const householdSettingsPayloadSchema = type({ ...groupIdField, "+": "reject" })

/**
 * How many days before a repeating expense falls due a member may ask to be reminded: on the day,
 * or 1, 3 or 7 days ahead. No choice, `null`, is off.
 */
export type BillReminderDays = 0 | 1 | 3 | 7

/** A member's bill reminder choice; off is `{ daysBefore: null, email: false }`. */
export interface BillReminder {
  daysBefore: BillReminderDays | null
  /** Each reminder comes by e-mail too, besides the inbox and the push. */
  email: boolean
}

/**
 * The `household.setBillReminder` payload: the actor's own choice, never another member's. A
 * missing `email` keeps the saved one, off on a new choice.
 */
export const householdSetBillReminderPayloadSchema = type({
  ...groupIdField,
  daysBefore: "0 | 1 | 3 | 7 | null",
  "email?": "boolean",
  "+": "reject",
})

/**
 * The longest bill reminder unsubscribe token the API reads. A signed-payload token holding the
 * largest user id is about 160 characters; the rest is headroom.
 */
export const BILL_REMINDER_TOKEN_MAX_LENGTH = 256

/**
 * Validates a `household.*` payload. A currency is one of the ISO 4217 table in ts-libs; anything
 * else is refused with `HouseholdError("INVALID_REQUEST")`.
 */
export function parseHouseholdRequest<
  S extends
    | typeof householdUpdateSettingsPayloadSchema
    | typeof householdSettingsPayloadSchema
    | typeof householdSetBillReminderPayloadSchema,
>(schema: S, value: unknown): S["infer"] {
  const result = schema(value)
  if (result instanceof type.errors) {
    throw new HouseholdError("INVALID_REQUEST", result.summary, fieldErrors(result))
  }
  return result as S["infer"]
}
// #endregion Request schemas

// #region Authorization
/**
 * Throws unless `role` may change the household settings: Seed's rule for a group's details, an
 * admin or the owner. A stranger is told the group does not exist.
 */
export function assertCanChangeHouseholdSettings(role: GroupRole | null): void {
  try {
    assertCanEditDetails(role)
  } catch (error) {
    if (error instanceof GroupError && error.code === "ROLE_INSUFFICIENT") {
      throw new HouseholdError(
        "ROLE_INSUFFICIENT",
        "Only an admin or the owner can change the main currency",
      )
    }
    if (error instanceof GroupError) throw new HouseholdError("GROUP_NOT_FOUND", "Group not found")
    throw error
  }
}

/** Throws `GROUP_NOT_FOUND` unless `role` is a member's: every member reads the settings. */
export function assertCanReadHouseholdSettings(role: GroupRole | null): void {
  if (role === null) throw new HouseholdError("GROUP_NOT_FOUND", "Group not found")
}
// #endregion Authorization

// #region Commands and queries
export interface HouseholdUpdateSettingsPayload {
  actor: Actor
  groupId: string
  baseCurrency: string
  /** The version the person saw; `0` for the default. */
  version: number
  /** The AI review switch; `undefined` keeps it as it is. */
  aiReview?: boolean
  /** The Ask Pursekin switch; `undefined` keeps it as it is. */
  aiAsk?: boolean
  requestId?: string
  idempotencyKey?: string
}

export class HouseholdUpdateSettingsCommand
  implements Command<HouseholdUpdateSettingsPayload, { settings: HouseholdSettings }> {
  __resultType?: { settings: HouseholdSettings }
  constructor(public data: HouseholdUpdateSettingsPayload) {}
}

export interface HouseholdSettingsPayload {
  actor: Actor
  groupId: string
}

export class HouseholdSettingsQuery
  implements Query<HouseholdSettingsPayload, HouseholdSettingsView> {
  __resultType?: HouseholdSettingsView
  constructor(public data: HouseholdSettingsPayload) {}
}

/** The actor's own bill reminder choice in a household; every member may change it. */
export class HouseholdBillReminderQuery implements Query<HouseholdSettingsPayload, BillReminder> {
  __resultType?: BillReminder
  constructor(public data: HouseholdSettingsPayload) {}
}

export interface HouseholdSetBillReminderPayload extends HouseholdSettingsPayload {
  daysBefore: BillReminderDays | null
  /** `undefined` keeps the saved choice. */
  email?: boolean
}

export class HouseholdSetBillReminderCommand
  implements Command<HouseholdSetBillReminderPayload, BillReminder> {
  __resultType?: BillReminder
  constructor(public data: HouseholdSetBillReminderPayload) {}
}
// #endregion Commands and queries

// #region Ports
export interface HouseholdSettingsUpdateInput {
  groupId: string
  baseCurrency: string
  expectedVersion: number
  /** `undefined` keeps the switch as it is. */
  aiReview?: boolean
  /** `undefined` keeps the Ask Pursekin switch as it is. */
  aiAsk?: boolean
  requestId?: string
}

/**
 * Where household settings are kept. A write locks the actor's membership row and checks the role
 * again in its transaction, then audits and records the change on the group.
 */
export interface HouseholdSettingsRepository {
  /** The group's settings, the default when nobody saved. */
  get(groupId: string): Promise<HouseholdSettings>
  /** Whether AI review is paused because the server's AI provider or host changed. */
  isAiProviderChanged?(groupId: string): Promise<boolean>
  /** Whether Ask Pursekin is paused because the server's AI provider or host changed. */
  isAiAskProviderChanged?(groupId: string): Promise<boolean>
  /**
   * Throws `GROUP_NOT_FOUND` for a removed member or a deleted group, `ROLE_INSUFFICIENT` for a
   * role below admin, and {@link HouseholdVersionConflictError} for a stale version.
   */
  update(input: HouseholdSettingsUpdateInput, actorId: number): Promise<HouseholdSettings>
}

/** Where each member's bill reminder choice is kept; no row is off. */
export interface BillReminderRepository {
  get(groupId: string, userId: number): Promise<BillReminder>
  /**
   * Saves the choice and answers it as saved; `daysBefore: null` removes it, e-mail too, and an
   * `email` left out keeps the saved one. `null`, and nothing written, for a save by a non-member.
   */
  set(
    groupId: string,
    userId: number,
    choice: { daysBefore: BillReminderDays | null; email?: boolean },
  ): Promise<BillReminder | null>
}

/** The rates a settings view needs, without the fallback's. */
export interface HouseholdRateReader {
  /** The latest free rate of each of `currencies` against the euro, with its date and source. */
  latestServedRates(currencies: readonly string[]): Promise<ExchangeRate[]>
  /** Every currency with a rate from any source in the last week, plus the euro. */
  ratedCurrencies(): Promise<string[]>
  /** Every stored coin price, by coin: one per coin, never a history. */
  coinPrices(): Promise<CoinPrice[]>
}
// #endregion Ports

// #region Group files
/**
 * The household settings in a group's export file: one entry, named by the exported group's id,
 * with the main currency and whether a person chose it. An import gives the new group the same.
 */
export const householdExportEntrySchema = type({
  id: UUID_PATTERN,
  baseCurrency: currencyCode,
  chosen: "boolean",
  /** The AI review switch; a file from before it has none, and the import keeps it off. */
  "aiReview?": "boolean",
  /** The Ask Pursekin switch; a file from before it has none, and the import keeps it off. */
  "aiAsk?": "boolean",
})
export type HouseholdExportEntry = typeof householdExportEntrySchema.infer

/** Checks one household entry of a file. Throws `INVALID_REQUEST` naming what is wrong. */
export function parseHouseholdExportEntry(entry: unknown): HouseholdExportEntry {
  const parsed = householdExportEntrySchema(entry)
  if (parsed instanceof type.errors) {
    throw new HouseholdError("INVALID_REQUEST", `household settings: ${parsed.summary}`)
  }
  return parsed
}
// #endregion Group files

// #region Reading the API's answer
const settingsShape = type({
  groupId: UUID_PATTERN,
  baseCurrency: currencyCode,
  version: "number.integer >= 0",
  chosen: "boolean",
  aiReview: "boolean",
  "aiAsk?": "boolean",
  updatedAt: "string.date.iso.parse | null",
})
const rateShape = type({
  base: "string",
  quote: "string",
  rate: /^\d+(\.\d+)?$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  source: "string",
})
const coinPriceShape = type({
  coin: "string",
  price: /^\d+(\.\d+)?$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
})
const viewShape = type({
  settings: settingsShape,
  rates: rateShape.array(),
  ratedCurrencies: "string[]",
  coinPrices: coinPriceShape.array(),
  aiAvailable: "boolean",
  aiProvider: "string | null",
  "aiProviderChanged?": "boolean",
  "aiAskProviderChanged?": "boolean",
})

/** The settings view the API sent, or `null` when it is not one (a client reads untrusted JSON). */
export function readHouseholdSettingsView(value: unknown): HouseholdSettingsView | null {
  const parsed = viewShape(value)
  if (parsed instanceof type.errors) return null
  return { ...parsed, settings: { ...parsed.settings, aiAsk: parsed.settings.aiAsk ?? false } }
}

/** The settings the API sent with a save or a conflict, or `null` when they are not. */
export function readHouseholdSettings(value: unknown): HouseholdSettings | null {
  const parsed = settingsShape(value)
  if (parsed instanceof type.errors) return null
  return { ...parsed, aiAsk: parsed.aiAsk ?? false }
}
// #endregion Reading the API's answer

/**
 * The admin's Exchange rates page (`GET /api/admin/rates`): the daily job's last run, each
 * source's last fetch, the main currencies in use with no rate on the latest rate day, the optional
 * fallback's calls this month, the last 7 days, the coin prices and the security prices' job
 * state. It names no household and counts none.
 */
export interface AdminRatesSnapshot {
  /** The daily job's last finished run, or `null` before the first. */
  lastRun: { at: string; failed: boolean } | null
  /** Each source's last fetch: when (ISO 8601) and how many rates it stored then. */
  fetches: { source: string; fetchedAt: string; count: number }[]
  /** The main currencies in use with no rate on `date`: the latest ECB day, else today. */
  missing: { date: string; currencies: string[] }
  /** The optional fallback's calls this month, or `null` while it is off. */
  fallback: { used: number; cap: number; resetsOn: string } | null
  /** The last 7 days, newest first; a day no source has rates for has no rows. */
  days: { date: string; rows: { source: string; currencies: number; fetchedAt: string }[] }[]
  /**
   * CoinGecko's coin prices: each stored price with its day and fetch time (ISO 8601), the listed
   * coins an account holds that have no price, and the calls this month against the monthly cap,
   * or `null` while coin prices are off (no CoinGecko key is set).
   */
  coins: {
    prices: { coin: string; price: string; date: string; fetchedAt: string }[]
    unpriced: string[]
    calls: { used: number; cap: number; resetsOn: string } | null
  }
  /**
   * Twelve Data's security prices, of the holdings a live position names: when the job last asked
   * it (ISO 8601, `null` for never), the newest close stored (`YYYY-MM-DD`), the holdings whose
   * last call failed with when (newest failure first, at most 20, `exchange` empty for none),
   * how many there are in all, and the calls this month against the monthly cap, or `null` while
   * security prices are off (no Twelve Data key is set).
   */
  securities: {
    lastAttemptAt: string | null
    latestDate: string | null
    failed: { ticker: string; exchange: string; failedAt: string }[]
    failedTotal: number
    calls: { used: number; cap: number; resetsOn: string } | null
  }
}
