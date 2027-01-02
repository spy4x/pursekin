import type postgres from "postgres"
import { crossRate, type ExchangeRate } from "@spy4x/platform/universal/money"
import {
  type CoinPrice,
  DEFAULT_BASE_CURRENCY,
  ECB_BASE,
  type HouseholdRateReader,
  RATE_SOURCES,
  type RateLookup,
} from "@domain/money"
import type { EntryRateLookup } from "@domain/transactions"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { readCoinPrices } from "./coin-prices.ts"
import { asPool } from "../db/as-pool.ts"

/** A rate as a source may send it: a plain decimal above zero, nothing else. */
const PLAIN_POSITIVE_DECIMAL = /^(?=.*[1-9])\d+(\.\d+)?$/
const CODE = /^[A-Z][A-Z0-9]{1,11}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
/** Rows per statement: seven values each, under the 65,534 one statement can carry. */
const INSERT_ROWS = 5000

/**
 * Why a rate is refused before it is stored, or `null` when it may be. A rate is a plain decimal
 * string above zero for two different codes on a calendar date; `0`, a negative, `NaN` or an
 * exponent is refused, so no total is ever made with it.
 */
export function rateProblem(rate: ExchangeRate): string | null {
  if (typeof rate.rate !== `string` || !PLAIN_POSITIVE_DECIMAL.test(rate.rate)) {
    return `the rate is not a decimal above zero`
  }
  if (!CODE.test(rate.base) || !CODE.test(rate.quote) || rate.base === rate.quote) {
    return `the pair is not two currency codes`
  }
  if (!DATE.test(rate.date) || Number.isNaN(Date.parse(`${rate.date}T00:00:00Z`))) {
    return `the date is not a calendar date`
  }
  if (typeof rate.source !== `string` || rate.source.trim() === `` || rate.source.length > 40) {
    return `the source is not named`
  }
  return null
}

/** One stored rate from the euro: its currency, day, source and value. */
export interface StoredLeg {
  quote: string
  rateDate: string
  source: string
  rate: string
}

/** The sources in the order they win in on one day; any other comes after them. */
const SOURCE_ORDER: string[] = Object.values(RATE_SOURCES)

/**
 * The answer a pair's legs give: the stored leg when the euro is on one side, quoted from the
 * euro, else the cross rate of the two, dated the older of them and naming each source. No rate
 * when a leg the pair needs is missing. The euro's own leg is never read.
 */
function answerOf(base: string, quote: string, from?: StoredLeg, to?: StoredLeg): RateLookup {
  const noRate: RateLookup = { found: false, reason: `no-rate` }
  const rateOf = (leg: StoredLeg): ExchangeRate => ({
    base: ECB_BASE,
    quote: leg.quote,
    rate: leg.rate,
    date: leg.rateDate,
    source: leg.source,
  })
  if (base === ECB_BASE) return to ? { found: true, rate: rateOf(to) } : noRate
  if (quote === ECB_BASE) return from ? { found: true, rate: rateOf(from) } : noRate
  if (!from || !to) return noRate
  const crossed = crossRate(rateOf(from), rateOf(to))
  return crossed.ok ? { found: true, rate: crossed.value } : noRate
}

/**
 * Whether the two legs of a pair need a day their source has both on: each latest leg is from one
 * source, but from different days.
 */
function wantsOneDay(from?: StoredLeg, to?: StoredLeg): boolean {
  return !!from && !!to && from.source === to.source && from.rateDate !== to.rateDate
}

/**
 * Answers lookups from `legs` alone, as {@link PostgresRateRepository.lookup} answers them from
 * the table. `legs` must hold every stored leg of the run and, for each currency and source, the
 * latest one before it. `undefined` when the pair's legs are of one source but `legs` holds no
 * day with both, so the caller asks the table.
 */
export function runRates(legs: readonly StoredLeg[]) {
  const rank = (source: string) => (SOURCE_ORDER.indexOf(source) + 1) || SOURCE_ORDER.length + 1
  /** Each currency's legs by day, a day's winning source last. */
  const byQuote = new Map<string, { dates: string[]; legs: StoredLeg[] }>()
  const stored = new Map<string, StoredLeg>()
  const sorted = [...legs].sort((a, b) =>
    a.rateDate.localeCompare(b.rateDate) || rank(b.source) - rank(a.source)
  )
  for (const leg of sorted) {
    const own = byQuote.get(leg.quote) ?? { dates: [], legs: [] }
    byQuote.set(leg.quote, own)
    own.dates.push(leg.rateDate)
    own.legs.push(leg)
    stored.set(`${leg.quote} ${leg.source} ${leg.rateDate}`, leg)
  }
  const latest = (code: string, date: string): StoredLeg | undefined => {
    const own = byQuote.get(code)
    return own?.legs[latestAtOrBefore(own.dates, date)]
  }
  return (base: string, quote: string, date: string): RateLookup | undefined => {
    if (base === quote) {
      return { found: true, rate: { base, quote, rate: `1`, date, source: `same currency` } }
    }
    const from = latest(base, date)
    const to = latest(quote, date)
    if (!wantsOneDay(from, to)) return answerOf(base, quote, from, to)
    const own = byQuote.get(base)!
    for (let index = latestAtOrBefore(own.dates, date); index >= 0; index--) {
      const leg = own.legs[index]
      if (leg.source !== from!.source) continue
      const other = stored.get(`${quote} ${leg.source} ${leg.rateDate}`)
      if (other) return answerOf(base, quote, leg, other)
    }
    return undefined
  }
}

/** The index of the last of the ascending `sorted` that is on or before `date`; -1 for none. */
function latestAtOrBefore(sorted: readonly string[], date: string): number {
  let low = 0
  let high = sorted.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (sorted[middle] <= date) low = middle + 1
    else high = middle
  }
  return low - 1
}

/** One source's rates of one day, for the admin's table. */
export interface RateDayRow {
  date: string
  source: string
  currencies: number
  fetchedAt: Date
}

/** The last rates one source stored: when, and how many. */
export interface RateFetchRow {
  source: string
  fetchedAt: Date
  count: number
}

/** The first day of `date`'s month, `YYYY-MM-01`. */
export function monthOf(date: Date): string {
  return `${date.toISOString().slice(0, 7)}-01`
}

/**
 * Exchange rates in Postgres. Rows are only ever inserted: a rerun of a fetch adds nothing, and a
 * stored rate is never changed. Every read names the date and source of the rate it returns.
 */
export class PostgresRateRepository implements HouseholdRateReader {
  private readonly sql: postgres.Sql

  /** Takes the pool or a transaction handle; see {@link asPool}. */
  constructor(sql: postgres.Sql | postgres.TransactionSql) {
    this.sql = asPool(sql)
  }

  /**
   * Stores `rates`, all stamped `fetchedAt`, and returns how many rows were new. A rate that is not
   * a decimal above zero, or names no pair or date, is passed to `refuse` with why and never
   * stored. A rate already stored for its pair, day and source is left as it was.
   */
  async insert(
    rates: readonly ExchangeRate[],
    fetchedAt: Date,
    refuse: (rate: ExchangeRate, problem: string) => void,
  ): Promise<number> {
    const rows = []
    for (const rate of rates) {
      const problem = rateProblem(rate)
      if (problem) {
        refuse(rate, problem)
        continue
      }
      rows.push({
        id: uuidV7(),
        base: rate.base,
        quote: rate.quote,
        rate: rate.rate,
        rate_date: rate.date,
        source: rate.source,
        fetched_at: fetchedAt,
      })
    }
    if (rows.length === 0) return 0
    let stored = 0
    for (let start = 0; start < rows.length; start += INSERT_ROWS) {
      const inserted = await this.sql`
        INSERT INTO exchange_rates ${this.sql(rows.slice(start, start + INSERT_ROWS))}
        ON CONFLICT (base, quote, rate_date, source) DO NOTHING
        RETURNING id
      `
      stored += inserted.length
    }
    return stored
  }

  /**
   * The rate from `base` to `quote` on `date` (`YYYY-MM-DD`). Rates are stored against the euro,
   * and each currency's leg is its latest on or before `date` (R6), so a Saturday gets Friday's
   * rate and Friday's date; on a day more than one source has, the first of {@link RATE_SOURCES}
   * wins. Any other pair is a cross rate, rate(EUR to quote) / rate(EUR to base): two legs of one
   * source are taken from the latest day it has both (R7), and legs of two sources each from their
   * own latest, so a pair goes through the euro as the two currencies' totals do. No rate is
   * `{ found: false }`, never a rate of 0 or 1.
   */
  async lookup(base: string, quote: string, date: string): Promise<RateLookup> {
    if (base === quote) {
      return { found: true, rate: { base, quote, rate: `1`, date, source: `same currency` } }
    }
    const latest = await this.sql<StoredLeg[]>`
      SELECT DISTINCT ON (quote)
        quote, to_char(rate_date, 'YYYY-MM-DD') AS rate_date, source, rate::text AS rate
      FROM exchange_rates
      WHERE base = ${ECB_BASE}
        AND quote IN ${this.sql([base, quote].filter((code) => code !== ECB_BASE))}
        AND rate_date <= ${date}::date
      ORDER BY quote, rate_date DESC, array_position(${SOURCE_ORDER}::text[], source::text)
    `
    const from = latest.find((leg) => leg.quote === base)
    const to = latest.find((leg) => leg.quote === quote)
    if (wantsOneDay(from, to)) {
      const [day] = await this.sql<{ rateDate: string; baseRate: string; quoteRate: string }[]>`
        SELECT
          to_char(from_base.rate_date, 'YYYY-MM-DD') AS rate_date,
          from_base.rate::text AS base_rate,
          to_quote.rate::text AS quote_rate
        FROM exchange_rates AS from_base
        INNER JOIN exchange_rates AS to_quote
          ON to_quote.base = from_base.base
          AND to_quote.rate_date = from_base.rate_date
          AND to_quote.source = from_base.source
        WHERE from_base.base = ${ECB_BASE}
          AND from_base.source = ${from!.source}
          AND from_base.quote = ${base}
          AND to_quote.quote = ${quote}
          AND from_base.rate_date <= ${date}::date
        ORDER BY from_base.rate_date DESC
        LIMIT 1
      `
      if (day) {
        return answerOf(
          base,
          quote,
          { ...from!, rateDate: day.rateDate, rate: day.baseRate },
          { ...to!, rateDate: day.rateDate, rate: day.quoteRate },
        )
      }
    }
    return answerOf(base, quote, from, to)
  }

  /**
   * A lookup that answers exactly as {@link lookup} does, from one read of every stored euro rate
   * of `codes` and `quote` from `from` to `to`, so a run of months converts with a fixed number
   * of queries however many days it has. The read holds the latest rate of each currency and
   * source before the run too. A date outside the run, a pair the run did not read, or two legs of
   * one source with no day in common in the read, is asked of {@link lookup}.
   */
  async lookupRun(
    codes: readonly string[],
    quote: string,
    from: string,
    to: string,
  ): Promise<EntryRateLookup> {
    const read = [...new Set([...codes, quote])].filter((code) => code !== ECB_BASE)
    const legs = read.length === 0 ? [] : await this.sql<StoredLeg[]>`
      SELECT quote, to_char(rate_date, 'YYYY-MM-DD') AS rate_date, source, rate::text AS rate
      FROM exchange_rates
      WHERE base = ${ECB_BASE}
        AND quote IN ${this.sql(read)}
        AND rate_date BETWEEN ${from}::date AND ${to}::date
      UNION ALL
      (
        SELECT DISTINCT ON (quote, source)
          quote, to_char(rate_date, 'YYYY-MM-DD'), source, rate::text
        FROM exchange_rates
        WHERE base = ${ECB_BASE} AND quote IN ${this.sql(read)} AND rate_date < ${from}::date
        ORDER BY quote, source, exchange_rates.rate_date DESC
      )
    `
    const inRun = runRates(legs)
    const asTable = new Map<string, Promise<RateLookup>>()
    const covered = new Set([ECB_BASE, ...read])
    const answer = async (base: string, asked: string, date: string): Promise<RateLookup> => {
      if (date < from || date > to || !covered.has(base) || !covered.has(asked)) {
        return await this.lookup(base, asked, date)
      }
      const found = inRun(base, asked, date)
      if (found !== undefined) return found
      const key = `${base}:${asked}:${date}`
      if (!asTable.has(key)) asTable.set(key, this.lookup(base, asked, date))
      return await asTable.get(key)!
    }
    return async (base, asked, date) => {
      const lookup = await answer(base, asked, date)
      return lookup.found ? lookup.rate : null
    }
  }

  /** The first day any rate is stored for, or `null` with none. */
  async oldestDate(): Promise<string | null> {
    const [row] = await this.sql<{ oldest: string | null }[]>`
      SELECT to_char(min(rate_date), 'YYYY-MM-DD') AS oldest FROM exchange_rates
    `
    return row.oldest
  }

  /**
   * The latest free rate of each of `currencies` against the euro, with its date and source: the
   * ECB's or the blend's, never a fallback rate, which may not leave the server. The public demo's
   * sample rates, recorded ones under the demo's label, count too, so a demo household converts
   * before the daily job has run; on one day the first of {@link RATE_SOURCES} wins.
   */
  async latestServedRates(currencies: readonly string[]): Promise<ExchangeRate[]> {
    const quotes = [...new Set(currencies)].filter((code) => code !== ECB_BASE)
    if (quotes.length === 0) return []
    return await this.sql<ExchangeRate[]>`
      SELECT DISTINCT ON (quote)
        base, quote, rate::text AS rate, to_char(rate_date, 'YYYY-MM-DD') AS date, source
      FROM exchange_rates
      WHERE base = ${ECB_BASE}
        AND source IN (${RATE_SOURCES.ecb}, ${RATE_SOURCES.blend}, ${RATE_SOURCES.demo})
        AND quote IN ${this.sql(quotes)}
      ORDER BY quote, rate_date DESC, array_position(${SOURCE_ORDER}::text[], source::text)
    `
  }

  /** Every stored coin price, by coin, without the time it was fetched. */
  async coinPrices(): Promise<CoinPrice[]> {
    return (await readCoinPrices(this.sql)).map(({ coin, price, date }) => ({ coin, price, date }))
  }

  /** Every currency with a rate from any source in the 7 days before the latest one, and the euro. */
  async ratedCurrencies(): Promise<string[]> {
    const rows = await this.sql<{ quote: string }[]>`
      SELECT DISTINCT quote FROM exchange_rates
      WHERE base = ${ECB_BASE}
        AND rate_date > (SELECT max(rate_date) FROM exchange_rates) - 7
      ORDER BY quote
    `
    return [...new Set([ECB_BASE, ...rows.map((row) => row.quote)])].sort()
  }

  /**
   * The main currencies households use: each saved one of a group that is not deleted, and the
   * default, which every unsaved group has.
   */
  async currenciesInUse(): Promise<string[]> {
    const rows = await this.sql<{ code: string }[]>`
      SELECT DISTINCT household_settings.base_currency AS code
      FROM household_settings
      INNER JOIN groups ON groups.id = household_settings.group_id
      WHERE groups.deleted_at IS NULL
    `
    return [...new Set([DEFAULT_BASE_CURRENCY, ...rows.map((row) => row.code)])].sort()
  }

  /**
   * Counts one call to `source` in `month` (`YYYY-MM-01`) unless the month already holds `cap`
   * calls, in one statement, so two runs side by side never pass the cap together. `true` when the
   * call was counted and may be made; `false` at the cap, when no call may be made.
   */
  async reserveCall(source: string, month: string, cap: number): Promise<boolean> {
    const rows = await this.sql`
      INSERT INTO rate_source_calls (source, month, calls)
      SELECT ${source}, ${month}::date, 1 WHERE ${cap}::int > 0
      ON CONFLICT (source, month) DO UPDATE SET calls = rate_source_calls.calls + 1
      WHERE rate_source_calls.calls < ${cap}::int
      RETURNING calls
    `
    return rows.length === 1
  }

  /** The calls counted to `source` in `month` (`YYYY-MM-01`). */
  async callsIn(source: string, month: string): Promise<number> {
    const [row] = await this.sql<{ calls: number }[]>`
      SELECT calls FROM rate_source_calls WHERE source = ${source} AND month = ${month}::date
    `
    return row?.calls ?? 0
  }

  /** The last time each source stored rates, and how many it stored then. */
  async lastFetches(): Promise<RateFetchRow[]> {
    return await this.sql<RateFetchRow[]>`
      SELECT DISTINCT ON (source) source, fetched_at, count(*)::int AS count
      FROM exchange_rates
      GROUP BY source, fetched_at
      ORDER BY source, fetched_at DESC
    `
  }

  /** Each source's rates per day, from `from` (`YYYY-MM-DD`) on, newest first. */
  async days(from: string): Promise<RateDayRow[]> {
    return await this.sql<RateDayRow[]>`
      SELECT
        to_char(rate_date, 'YYYY-MM-DD') AS date,
        source,
        count(*)::int AS currencies,
        max(fetched_at) AS fetched_at
      FROM exchange_rates
      WHERE rate_date >= ${from}::date
      GROUP BY rate_date, source
      ORDER BY rate_date DESC, source
    `
  }

  /** The newest day with an ECB rate, or `null` with none. */
  async latestEcbDate(): Promise<string | null> {
    const [row] = await this.sql<{ latest: string | null }[]>`
      SELECT to_char(max(rate_date), 'YYYY-MM-DD') AS latest
      FROM exchange_rates WHERE source = ${RATE_SOURCES.ecb}
    `
    return row.latest
  }

  /** The newest day with a blended rate, or `null` with none. */
  async latestBlendDate(): Promise<string | null> {
    const [row] = await this.sql<{ latest: string | null }[]>`
      SELECT to_char(max(rate_date), 'YYYY-MM-DD') AS latest
      FROM exchange_rates WHERE source = ${RATE_SOURCES.blend}
    `
    return row.latest
  }

  /** Which of `currencies` have no rate from any source on `date` or later. */
  async missingOn(currencies: readonly string[], date: string): Promise<string[]> {
    const quotes = currencies.filter((code) => code !== ECB_BASE)
    if (quotes.length === 0) return []
    const rows = await this.sql<{ quote: string }[]>`
      SELECT DISTINCT quote FROM exchange_rates
      WHERE base = ${ECB_BASE} AND rate_date >= ${date}::date AND quote IN ${this.sql(quotes)}
    `
    const rated = new Set(rows.map((row) => row.quote))
    return quotes.filter((code) => !rated.has(code)).sort()
  }
}
