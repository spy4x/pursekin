import {
  createCoinGeckoRates,
  createExchangeRateApiRates,
  createFrankfurterRates,
  type ExchangeRateSource,
  type FrankfurterSource,
} from "@spy4x/integrations/exchange-rates"
import {
  createTwelveDataPrices,
  type SecurityPriceSource,
} from "@spy4x/integrations/security-prices"
import { COINS } from "@domain/money"

/**
 * The optional fallback: its source and the most calls it may get in one calendar month. The source
 * has only the current rates, which a free exchangerate-api.com account serves; history needs a
 * paid plan, so it is not in the type.
 */
export interface RatesFallback {
  source: Pick<ReturnType<typeof createExchangeRateApiRates>, "id" | "latest">
  monthlyCap: number
}

/**
 * Where the rate jobs fetch from: the ECB through Frankfurter and, for the currencies the ECB
 * lacks, Frankfurter's blend of official sources, always; the optional fallback only when its
 * key is set, and coin and security prices from CoinGecko and Twelve Data only when each one's key is set
 * (docs/pursekin/exchange-rates.md). `ecb` and `blend` also answer for a range of days, which the
 * backfill job asks for.
 */
export interface RatesSetup {
  ecb: FrankfurterSource
  blend: FrankfurterSource
  fallback: RatesFallback | null
  /** CoinGecko, which prices the listed coins (`COINS`), or `null` while its key is unset. */
  coins: ExchangeRateSource | null
  /** Twelve Data, which prices the positions' securities, or `null` while its key is unset. */
  securities: SecurityPriceSource | null
}

/** The environment variables of the rate jobs, by name; docs/settings.md lists them. */
export const RATES_ENV = {
  frankfurterUrl: `RATES_FRANKFURTER_URL`,
  fallbackKey: `RATES_FALLBACK_KEY`,
  fallbackCap: `RATES_FALLBACK_MONTHLY_CAP`,
  coinKey: `RATES_COINGECKO_KEY`,
  coinPlan: `RATES_COINGECKO_PLAN`,
  securityKey: `RATES_TWELVEDATA_KEY`,
} as const

/** The largest monthly cap the setting takes: the biggest plan of exchangerate-api.com. */
const MAX_MONTHLY_CAP = 1_000_000

/**
 * The fallback's monthly cap from the environment, or `null` while its key is unset: the
 * fallback is then off. The cap is required with the key, so a bill can never run without one.
 *
 * @throws Error when the key is set and the cap is missing or not a whole number from 0 to
 * 1,000,000. The message names the variable, never a value.
 */
export function readFallbackCap(env: { get(name: string): string | undefined }): number | null {
  const key = env.get(RATES_ENV.fallbackKey)?.trim()
  if (!key) return null
  const text = env.get(RATES_ENV.fallbackCap)?.trim() ?? ``
  const cap = /^\d+$/.test(text) ? Number(text) : NaN
  if (!Number.isSafeInteger(cap) || cap > MAX_MONTHLY_CAP) {
    throw new Error(
      `${RATES_ENV.fallbackCap} must be a whole number from 0 to ${MAX_MONTHLY_CAP} when ${RATES_ENV.fallbackKey} is set`,
    )
  }
  return cap
}

/**
 * CoinGecko from the environment, or `null` while `RATES_COINGECKO_KEY` is empty: coin prices are
 * then off. `RATES_COINGECKO_PLAN` is `demo` (the default) or `pro`. Each listed coin is asked by
 * its `coingeckoId`.
 *
 * @throws Error when the key or the plan is malformed. The message names the variable, never its
 * value.
 */
export function readCoinSource(
  env: { get(name: string): string | undefined },
  fetch?: typeof globalThis.fetch,
): ExchangeRateSource | null {
  const apiKey = env.get(RATES_ENV.coinKey)?.trim()
  if (!apiKey) return null
  const plan = env.get(RATES_ENV.coinPlan)?.trim() || `demo`
  if (plan !== `demo` && plan !== `pro`) {
    throw new Error(`${RATES_ENV.coinPlan} must be demo or pro`)
  }
  const coins = Object.fromEntries(COINS.map((coin) => [coin.code, coin.coingeckoId]))
  try {
    return createCoinGeckoRates({ apiKey, plan, coins, fetch })
  } catch {
    throw new Error(`${RATES_ENV.coinKey} must be printable ASCII without spaces`)
  }
}

/**
 * Twelve Data from the environment, or `null` while `RATES_TWELVEDATA_KEY` is empty: security
 * prices are then off.
 *
 * @throws Error when the key is malformed. The message names the variable, never its value.
 */
function readSecuritySource(
  env: { get(name: string): string | undefined },
  fetch?: typeof globalThis.fetch,
): SecurityPriceSource | null {
  const apiKey = env.get(RATES_ENV.securityKey)?.trim()
  if (!apiKey) return null
  try {
    return createTwelveDataPrices({ apiKey, fetch })
  } catch {
    throw new Error(`${RATES_ENV.securityKey} must be printable ASCII without spaces`)
  }
}

/**
 * The rate sources from the environment. `RATES_FRANKFURTER_URL` points at a self-hosted
 * Frankfurter; the public one is the default. `fetch` is for tests.
 *
 * @throws Error when the fallback key is set without a valid cap, or a value is malformed. The
 * message names the variable, never its value.
 */
export function readRatesSetup(
  env: { get(name: string): string | undefined },
  fetch?: typeof globalThis.fetch,
): RatesSetup {
  const baseUrl = env.get(RATES_ENV.frankfurterUrl)?.trim() || undefined
  let ecb: FrankfurterSource
  let blend: FrankfurterSource
  try {
    ecb = createFrankfurterRates({ providers: [`ECB`], baseUrl, fetch })
    blend = createFrankfurterRates({ baseUrl, fetch })
  } catch {
    throw new Error(`${RATES_ENV.frankfurterUrl} is not an http or https address`)
  }
  const coins = readCoinSource(env, fetch)
  const securities = readSecuritySource(env, fetch)
  const monthlyCap = readFallbackCap(env)
  if (monthlyCap === null) return { ecb, blend, fallback: null, coins, securities }
  let source: RatesFallback["source"]
  try {
    source = createExchangeRateApiRates({ apiKey: env.get(RATES_ENV.fallbackKey)!.trim(), fetch })
  } catch {
    throw new Error(`${RATES_ENV.fallbackKey} must be 8 to 64 letters and digits`)
  }
  return { ecb, blend, fallback: { source, monthlyCap }, coins, securities }
}
