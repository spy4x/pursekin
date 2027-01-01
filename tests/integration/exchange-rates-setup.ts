/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import type { ExchangeRate } from "@spy4x/platform/universal/money"
import { RATE_SOURCES } from "@domain/money"
import type { RatesResult } from "@spy4x/integrations/exchange-rates"
import { ratesBackfillJob, ratesFetchJob, type RatesJobDeps } from "@server/jobs/exchange-rates.ts"
import type { JobHandler } from "@server/jobs/jobs.ts"
import { PostgresRateRepository } from "@server/money/postgres-rate-repository.ts"
import type { RatesSetup } from "@server/money/rates-setup.ts"
import { countQueries } from "./query-count.ts"
import saturdayEcb from "../../libs/server/money/fixtures/frankfurter-saturday-ecb.json" with {
  type: "json",
}
import ecbLacksVndAed from "../../libs/server/money/fixtures/frankfurter-ecb-lacks-vnd-aed.json" with {
  type: "json",
}
import paidLatest from "../../libs/server/money/fixtures/exchangerate-api-latest-eur-2026-10-31.json" with {
  type: "json",
}
import saturdayBlend from "../../libs/server/money/fixtures/frankfurter-saturday-blend.json" with {
  type: "json",
}

/** What the exchange rate test files share: recorded replies, fake sources and reads. */

/** A Saturday: Frankfurter answers with Friday 2026-10-30. */
export const SATURDAY_16H = new Date("2026-10-31T16:00:00Z")

export const FIXTURES = {
  "frankfurter-saturday-ecb.json": saturdayEcb,
  "frankfurter-ecb-lacks-vnd-aed.json": ecbLacksVndAed,
  "exchangerate-api-latest-eur-2026-10-31.json": paidLatest,
  "frankfurter-saturday-blend.json": saturdayBlend,
}

/** A recorded reply, as the body the fake fetch sends. Imported, so the test reads no files. */
export function fixture(name: keyof typeof FIXTURES): string {
  return JSON.stringify(FIXTURES[name])
}

/**
 * A fetch that answers each host's calls with its body and counts them. Frankfurter's blended rates
 * (a call without `providers`) are a host of their own, {@link BLEND}: none unless a body is given.
 * A missing body answers 404.
 */
export function fakeFetch(bodies: Record<string, string>) {
  const calls: Record<string, number> = {}
  const urls: URL[] = []
  const fetch: typeof globalThis.fetch = (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    urls.push(url)
    const blended = url.host === ECB_HOST && !url.searchParams.has(`providers`)
    const host = blended ? BLEND : url.host
    calls[host] = (calls[host] ?? 0) + 1
    const body = bodies[host] ?? (blended ? `[]` : undefined)
    if (body === undefined) return Promise.resolve(new Response(`{}`, { status: 404 }))
    return Promise.resolve(
      new Response(body, { status: 200, headers: { "content-type": `application/json` } }),
    )
  }
  return { fetch, calls, urls }
}

export const BLEND = `blend`
export const ECB_HOST = `api.frankfurter.dev`
export const PAID_HOST = `v6.exchangerate-api.com`

/** One run of the daily job; it reads no job row, so the event is a stand-in. */
export async function fetchOnce(deps: RatesJobDeps): Promise<void> {
  await ratesFetchJob(deps)({} as Parameters<JobHandler>[0])
}

export function env(values: Record<string, string>) {
  return { get: (name: string) => values[name] }
}

export function rate(
  quote: string,
  value: string,
  date: string,
  source: string = RATE_SOURCES.ecb,
) {
  return { base: `EUR`, quote, rate: value, date, source }
}

export async function storeRates(sql: postgres.Sql, rates: ExchangeRate[]): Promise<void> {
  await new PostgresRateRepository(sql).insert(rates, new Date(), () => {
    throw new Error(`a test rate was refused`)
  })
}

export async function rowCount(sql: postgres.Sql): Promise<number> {
  return (await sql<{ count: number }[]>`SELECT count(*)::int AS count FROM exchange_rates`)[0]
    .count
}

export async function chooseCurrency(sql: postgres.Sql, groupId: string, code: string, by: number) {
  await sql`
    INSERT INTO household_settings (group_id, base_currency, updated_by_user_id, chosen_at)
    VALUES (${groupId}, ${code}, ${by}, CURRENT_TIMESTAMP)
  `
}

/** A run of October and November 2026, the window every `lookupRun` test reads. */
export const RUN = { from: `2026-10-01`, to: `2026-11-30` }

/**
 * A run lookup over {@link RUN} on a counted connection, the plain `lookup` to compare it with, and
 * the count of rate queries the run lookup sent.
 */
export async function runAndLookup(sql: postgres.Sql, codes: string[], quote: string) {
  const counted = countQueries(sql, `exchange_rates`)
  const run = await new PostgresRateRepository(counted.sql).lookupRun(
    codes,
    quote,
    RUN.from,
    RUN.to,
  )
  const rates = new PostgresRateRepository(sql)
  return {
    run,
    queries: counted.count,
    /** Fails unless the run lookup answers each of `asks` as `lookup` does, `null` for none. */
    async expectSameAsLookup(asks: [string, string, string][]) {
      for (const [base, to, date] of asks) {
        const lookup = await rates.lookup(base, to, date)
        expect({ ask: [base, to, date], rate: await run(base, to, date) }).toEqual({
          ask: [base, to, date],
          rate: lookup.found ? lookup.rate : null,
        })
      }
    },
  }
}

/** A range call's answer: the rates found, none missing. */
export function found(rates: ExchangeRate[]): RatesResult {
  return { success: true, output: { rates, missing: [] }, error: null }
}

/**
 * Rate sources that never touch the network: the ECB answers each range call with `answer`, the
 * blend with `blended`, and the paid fallback answers nothing. All record every call.
 */
export function fakeSources(
  answer: (from: string, to: string) => RatesResult | Promise<RatesResult>,
  blended: ExchangeRate[] | RatesResult = [],
) {
  const ranges: { from: string; to: string; base: string; quotes: readonly string[] }[] = []
  const blendRanges: typeof ranges = []
  const paidCalls: string[] = []
  const unused = () => Promise.reject(new Error(`daily must not be called`))
  const paid: NonNullable<RatesSetup["fallback"]>["source"] = {
    id: RATE_SOURCES.fallback,
    latest: (_base, quotes) => {
      paidCalls.push(quotes.join())
      return Promise.reject(new Error(`latest must not be called`))
    },
  }
  const setup: RatesSetup = {
    ecb: {
      id: RATE_SOURCES.ecb,
      daily: unused,
      timeSeries: (from, to, base, quotes) => {
        ranges.push({ from, to, base, quotes })
        return Promise.resolve(answer(from, to))
      },
    },
    blend: {
      id: RATE_SOURCES.blend,
      daily: unused,
      timeSeries: (from, to, base, quotes) => {
        blendRanges.push({ from, to, base, quotes })
        return Promise.resolve(Array.isArray(blended) ? found(blended) : blended)
      },
    },
    fallback: { source: paid, monthlyCap: 100 },
    coins: null,
    securities: null,
  }
  return { setup, ranges, blendRanges, paidCalls }
}

/** One run of the backfill job. */
export async function backfillOnce(sql: postgres.Sql, setup: RatesSetup): Promise<void> {
  await ratesBackfillJob({ sql, setup, log: () => {} })({} as Parameters<JobHandler>[0])
}

/** The stored rates, by day and quote. */
export async function storedRates(sql: postgres.Sql): Promise<string[]> {
  const rows = await sql<{ line: string }[]>`
    SELECT to_char(rate_date, 'YYYY-MM-DD') || ' ' || quote || ' ' || rate AS line
    FROM exchange_rates ORDER BY rate_date, quote
  `
  return rows.map((row) => row.line)
}

export const PAST_DAYS = [
  rate(`USD`, `1.1000`, `2026-10-26`),
  rate(`USD`, `1.1050`, `2026-10-27`),
  rate(`USD`, `1.1100`, `2026-10-28`),
  rate(`USD`, `1.1150`, `2026-10-29`),
]
