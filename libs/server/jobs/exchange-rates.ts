import type postgres from "postgres"
import { currencies, type ExchangeRate } from "@spy4x/platform/universal/money"
import {
  COIN_PRICE_MONTHLY_CAP,
  ECB_BASE,
  SECURITY_PRICE_CALLS_PER_RUN,
  SECURITY_PRICE_MONTHLY_CAP,
} from "@domain/money"
import {
  coinsInUse,
  deleteCoinPricesExcept,
  readCoinPrices,
  storeCoinPrice,
} from "@server/money/coin-prices.ts"
import {
  monthOf,
  PostgresRateRepository,
  rateProblem,
} from "@server/money/postgres-rate-repository.ts"
import {
  closeBackfillRequest,
  openBackfillRequests,
  requestBackfillOfBlend,
  shiftDate,
} from "@server/money/rate-backfill.ts"
import type { RatesSetup } from "@server/money/rates-setup.ts"
import {
  recordSecurityAttempt,
  securitiesInUse,
  storeSecurityPrice,
} from "@server/money/security-prices.ts"
import type { JobHandler } from "./jobs.ts"

/** The daily job that stores the day's rates. It repeats at 16:00 UTC, after the ECB publishes. */
export const RATES_FETCH_JOB = `rates.fetch`

/** When {@link RATES_FETCH_JOB} runs, in UTC. */
export const RATES_FETCH_CRON = `0 16 * * *`

/** The hourly job that fills the open requests for past rates. */
export const RATES_BACKFILL_JOB = `rates.backfill`

/** When {@link RATES_BACKFILL_JOB} runs, in UTC: minute 41, which no other repeating job uses. */
export const RATES_BACKFILL_CRON = `41 * * * *`

/** What the rate jobs need. */
export interface RatesJobDeps {
  sql: postgres.Sql
  /** `null` when the worker has no rate setup (a test of other jobs): the job fetches nothing. */
  setup: RatesSetup | null
  /** Told about each refused rate or price and each call not made or failed. Never gets a key. */
  log: (line: string) => void
  /** The clock; tests pass a fixed one. */
  now?: () => Date
}

/**
 * A rate source answered with an error. Only the source and the error's code are kept: the job's
 * row records the class name, and the log line names neither a URL nor a key.
 */
export class RatesFetchError extends Error {
  constructor(source: string, code: string) {
    super(`${source} answered ${code}`)
    this.name = `RatesFetchError`
  }
}

/**
 * Every ISO 4217 code but the euro: what the ECB is asked for. It answers for the ones it has, and
 * the blend is asked for the rest.
 */
export function ecbQuotes(): string[] {
  return Object.keys(currencies).filter((code) => code !== ECB_BASE)
}

/** Logs a refused rate by its pair, day and source; never its whole reply. */
function refusal(log: (line: string) => void) {
  return (rate: ExchangeRate, problem: string) =>
    log(
      `exchange rates: refused ${rate.source} ${rate.base}/${rate.quote} ${rate.date}: ${problem}`,
    )
}

/**
 * Stores today's price in euros of each listed coin an account holds, from CoinGecko, as that
 * coin's only price. Without a CoinGecko key no call is made and every stored price is deleted,
 * as CoinGecko's terms require when access ends; the price of a coin no account holds is deleted
 * too. A coin priced today already is not asked again, so a rerun makes no call.
 *
 * Each coin takes one call, counted before it is made and only while the month is under
 * {@link COIN_PRICE_MONTHLY_CAP}. Nothing here throws: a failed call, a refused price or a failed
 * statement is logged by source and error code (never a URL or key) and not retried, so the ECB
 * step after it still runs. It runs before the ECB step, which throws on a failed call, so an ECB
 * outage never skips the deletion CoinGecko's terms require.
 */
async function storeCoinPrices(deps: RatesJobDeps, setup: RatesSetup, at: Date): Promise<void> {
  const source = setup.coins
  try {
    if (!source) {
      await deleteCoinPricesExcept(deps.sql, [])
      return
    }
    const today = at.toISOString().slice(0, 10)
    const inUse = await coinsInUse(deps.sql)
    await deleteCoinPricesExcept(deps.sql, inUse)
    const pricedToday = new Set(
      (await readCoinPrices(deps.sql)).filter((price) => price.date === today).map((p) => p.coin),
    )
    const rates = new PostgresRateRepository(deps.sql)
    for (const coin of inUse.filter((code) => !pricedToday.has(code))) {
      if (!(await rates.reserveCall(source.id, monthOf(at), COIN_PRICE_MONTHLY_CAP))) {
        deps.log(
          `coin prices: ${source.id} not asked, its monthly cap of ${COIN_PRICE_MONTHLY_CAP} is reached`,
        )
        return
      }
      const answer = await source.daily(today, coin, [ECB_BASE])
      if (!answer.success) {
        deps.log(`coin prices: ${source.id} answered ${answer.error.code} for ${coin}`)
        continue
      }
      const rate = answer.output.rates.find((found) =>
        found.base === coin && found.quote === ECB_BASE && found.date === today
      )
      if (!rate) {
        deps.log(`coin prices: ${source.id} has no ${coin} price for ${today}`)
        continue
      }
      const problem = rateProblem(rate)
      if (problem) {
        deps.log(`coin prices: refused ${source.id} ${coin}/${ECB_BASE} ${today}: ${problem}`)
        continue
      }
      await storeCoinPrice(deps.sql, { coin, price: rate.rate, date: today }, at)
    }
  } catch (error) {
    // The name or the type only: the value itself could carry a URL or a key.
    deps.log(`coin prices: failed with ${error instanceof Error ? error.name : typeof error}`)
  }
}

/** The answers that would fail the same way for every later holding of the run. */
const STOPS_THE_RUN = new Set([`rate-limited`, `quota-reached`, `unauthorized`])

/**
 * Stores the last close of each holding a live position names, from Twelve Data, as that
 * holding's only price. Without a Twelve Data key no call is made and the stored prices stay. A
 * holding asked today (UTC) already, answered or not, is not asked again, so a rerun makes no call;
 * the close is usually yesterday's, so this goes by the attempt time, not the price's date.
 *
 * The rest are asked the oldest attempt first, the never asked before them, at most
 * {@link SECURITY_PRICE_CALLS_PER_RUN} a run: the free key allows 8 calls a minute and the job's
 * claim cannot outlast a pause. Every call made is recorded as an attempt, so holdings that always
 * fail take their turn instead of every call. Each call is counted before it is made and only
 * while the month is under {@link SECURITY_PRICE_MONTHLY_CAP}; a holding the cap refuses is not
 * attempted. Nothing here throws: a failed call keeps the stored price and is logged by source and
 * error code (never a URL or key); a rate limit, a used-up quota or a refused key stops the run,
 * any other failure only its holding, as the plan may cover the next one.
 */
async function storeSecurityPrices(deps: RatesJobDeps, setup: RatesSetup, at: Date): Promise<void> {
  const source = setup.securities
  if (!source) return
  try {
    const today = at.toISOString().slice(0, 10)
    const due = (await securitiesInUse(deps.sql)).filter((holding) =>
      holding.attemptedAt?.toISOString().slice(0, 10) !== today
    )
    const rates = new PostgresRateRepository(deps.sql)
    for (const { ticker, exchange } of due.slice(0, SECURITY_PRICE_CALLS_PER_RUN)) {
      if (!(await rates.reserveCall(source.id, monthOf(at), SECURITY_PRICE_MONTHLY_CAP))) {
        deps.log(
          `security prices: ${source.id} not asked, its monthly cap of ${SECURITY_PRICE_MONTHLY_CAP} is reached`,
        )
        return
      }
      const answer = await source.endOfDay(ticker, exchange ? { exchange } : undefined)
      const holding = exchange ? `${ticker}@${exchange}` : ticker
      if (!answer.success) {
        deps.log(`security prices: ${source.id} answered ${answer.error.code} for ${holding}`)
        await recordSecurityAttempt(deps.sql, { ticker, exchange }, at)
        if (STOPS_THE_RUN.has(answer.error.code)) return
        continue
      }
      const { close, currency, date } = answer.output
      await storeSecurityPrice(deps.sql, { ticker, exchange, price: close, currency, date }, at)
    }
    const left = due.length - SECURITY_PRICE_CALLS_PER_RUN
    if (left > 0) deps.log(`security prices: ${left} holdings left for the next run`)
  } catch (error) {
    // The name or the type only: the value itself could carry a URL or a key.
    deps.log(`security prices: failed with ${error instanceof Error ? error.name : typeof error}`)
  }
}

/**
 * Stores the day's rates (`rates.fetch`). First the coin and security prices
 * ({@link storeCoinPrices}, {@link storeSecurityPrices}), which never throw. Then the ECB's rates,
 * through Frankfurter, against the euro: on a weekend or a holiday Frankfurter answers with the
 * last working day, whose rows exist already, so a rerun stores nothing. Then, in one more call,
 * Frankfurter's blend for every currency the ECB's answer lacks; only those are asked, so a
 * currency the ECB publishes never gets a blended rate. Days of ECB rates stored without a blend
 * (a database from before it) become a backfill request. A failed free call throws, and the worker
 * retries it.
 *
 * Then, only with the fallback on, its source is asked for the current rates of the main currencies
 * households use that neither free source has a rate for today, in one call. A rate keeps the
 * provider's own date, which may be before today; one dated after today is refused, as it would
 * count the currency as rated until that day. The call is counted before it is made and only while
 * the month is under the cap; at the cap no call is made. A failed fallback call is logged and not
 * retried, so a retry never spends a second call.
 */
export function ratesFetchJob(deps: RatesJobDeps): JobHandler {
  return async () => {
    const { setup } = deps
    if (!setup) return
    const at = deps.now?.() ?? new Date()
    const today = at.toISOString().slice(0, 10)
    const rates = new PostgresRateRepository(deps.sql)
    const refuse = refusal(deps.log)

    await storeCoinPrices(deps, setup, at)
    await storeSecurityPrices(deps, setup, at)
    const latestEcb = await rates.latestEcbDate()
    const ecbGapFrom = latestEcb ? shiftDate(latestEcb, 1) : null
    const quotes = ecbQuotes()
    const ecb = ecbGapFrom !== null && ecbGapFrom < today
      ? await setup.ecb.timeSeries(ecbGapFrom, today, ECB_BASE, quotes)
      : await setup.ecb.daily(today, ECB_BASE, quotes)
    if (!ecb.success) throw new RatesFetchError(ecb.error.source, ecb.error.code)
    await rates.insert(ecb.output.rates, at, refuse)

    const free = new Set(ecb.output.rates.map((rate) => rate.quote))
    const blendQuotes = quotes.filter((code) => !free.has(code))
    const latestBlend = await rates.latestBlendDate()
    const blendGapFrom = latestBlend ? shiftDate(latestBlend, 1) : null
    const blend = blendGapFrom !== null && blendGapFrom < today
      ? await setup.blend.timeSeries(blendGapFrom, today, ECB_BASE, blendQuotes)
      : await setup.blend.daily(today, ECB_BASE, blendQuotes)
    if (!blend.success) throw new RatesFetchError(blend.error.source, blend.error.code)
    await rates.insert(blend.output.rates, at, refuse)
    // Only with a blend to be had: a self-hosted Frankfurter may hold the ECB's alone.
    if (blend.output.rates.length > 0) await requestBackfillOfBlend(deps.sql)

    if (!setup.fallback) return
    for (const rate of blend.output.rates) free.add(rate.quote)
    const lacking = (await rates.currenciesInUse()).filter((code) =>
      code !== ECB_BASE && !free.has(code)
    )
    const missing = await rates.missingOn(lacking, today)
    if (missing.length === 0) return
    const { source, monthlyCap } = setup.fallback
    if (!(await rates.reserveCall(source.id, monthOf(at), monthlyCap))) {
      deps.log(
        `exchange rates: ${source.id} not asked, its monthly cap of ${monthlyCap} is reached`,
      )
      return
    }
    const paid = await source.latest(ECB_BASE, missing)
    if (!paid.success) {
      deps.log(`exchange rates: ${source.id} answered ${paid.error.code}`)
      return
    }
    const dated = paid.output.rates.filter((rate) => {
      if (rate.date <= today) return true
      refuse(rate, `the date is after today`)
      return false
    })
    await rates.insert(dated, at, refuse)
  }
}

/**
 * Fills the open requests for past rates (`rates.backfill`), oldest first, with the ECB's rates
 * of every day in each and the blend's for the currencies the ECB lacks, asked of Frankfurter in
 * one range lookup each per request. The fallback is never asked: a backfill spends no fallback
 * call. A failed request is logged and stays open while the remaining requests are still tried;
 * the first error is thrown after the loop so the worker retries the job.
 *
 * A filled request's rates are stored and the request deleted in one transaction. Rates stored
 * already are skipped, so a rerun stores nothing twice. A request that `requestBackfillBefore`
 * merged into a new one meanwhile is gone under its old id, so deleting that id does nothing, and
 * the merged request is filled on a later run.
 */
export function ratesBackfillJob(deps: RatesJobDeps): JobHandler {
  return async () => {
    const { setup } = deps
    if (!setup) return
    const requests = await openBackfillRequests(deps.sql)
    if (requests.length === 0) return
    const at = deps.now?.() ?? new Date()
    const refuse = refusal(deps.log)
    let firstError: unknown = null
    for (const request of requests) {
      try {
        const past = await setup.ecb.timeSeries(
          request.fromDate,
          request.toDate,
          ECB_BASE,
          ecbQuotes(),
        )
        if (!past.success) throw new RatesFetchError(past.error.source, past.error.code)
        const blend = await setup.blend.timeSeries(
          request.fromDate,
          request.toDate,
          ECB_BASE,
          past.output.missing,
        )
        if (!blend.success) throw new RatesFetchError(blend.error.source, blend.error.code)
        await deps.sql.begin(async (transaction: postgres.TransactionSql) => {
          await new PostgresRateRepository(transaction).insert(
            [...past.output.rates, ...blend.output.rates],
            at,
            refuse,
          )
          await closeBackfillRequest(transaction, request.id)
        })
      } catch (error) {
        firstError ??= error
        const detail = error instanceof RatesFetchError
          ? error.message
          : error instanceof Error
          ? error.name
          : typeof error
        deps.log(
          `exchange rates: backfill ${request.fromDate}..${request.toDate} failed: ${detail}`,
        )
      }
    }
    if (firstError !== null) throw firstError
  }
}
