/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { RATE_SOURCES } from "@domain/money"
import { PostgresRateRepository } from "@server/money/postgres-rate-repository.ts"
import { openBackfillRequests, requestBackfillBefore } from "@server/money/rate-backfill.ts"
import { readRatesSetup } from "@server/money/rates-setup.ts"
import { team, withSchema } from "./group-team.ts"
import {
  backfillOnce,
  BLEND,
  chooseCurrency,
  ECB_HOST,
  env,
  fakeFetch,
  fakeSources,
  fetchOnce,
  fixture,
  PAID_HOST,
  PAST_DAYS,
  rate,
  rowCount,
  runAndLookup,
  SATURDAY_16H,
  storeRates,
} from "./exchange-rates-setup.ts"

/**
 * The blend of official sources, for the currencies the ECB lacks, against a real Postgres: a pair
 * of sources in one lookup, the daily job and the backfill. Needs what
 * exchange-rates.integration.test.ts needs.
 */

Deno.test("rate lookup: an ECB currency and one it lacks cross each currency's own latest rate", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1100`, `2026-10-29`),
      rate(`USD`, `1.1172`, `2026-10-30`),
      rate(`VND`, `28831`, `2026-10-31`, RATE_SOURCES.blend),
    ])
    const rates = new PostgresRateRepository(sql)
    const found = await rates.lookup(`VND`, `USD`, `2026-10-31`)
    if (!found.found) throw new Error(`no rate`)
    // Dated the older of the two, and names both sources, the base's first.
    expect(found.rate).toMatchObject({
      date: `2026-10-30`,
      source: `${RATE_SOURCES.blend}, ${RATE_SOURCES.ecb}`,
    })
    expect(Number(found.rate.rate)).toBeCloseTo(1.1172 / 28831, 10)
    // The same legs as each currency's own lookup against the euro.
    expect(await rates.lookup(`VND`, `EUR`, `2026-10-31`)).toEqual({
      found: true,
      rate: rate(`VND`, `28831`, `2026-10-31`, RATE_SOURCES.blend),
    })
    expect(await rates.lookup(`VND`, `GBP`, `2026-10-31`)).toEqual({
      found: false,
      reason: `no-rate`,
    })
  })
})

Deno.test("rate lookup: a currency the ECB stopped publishing crosses at its latest rate, not at the ECB's last day for it", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1000`, `2026-10-01`),
      rate(`RUB`, `90`, `2026-10-01`),
      rate(`USD`, `1.1172`, `2026-10-30`),
      // A Saturday rate, so the two legs' latest days differ.
      rate(`RUB`, `100`, `2026-10-31`, RATE_SOURCES.blend),
    ])
    const found = await new PostgresRateRepository(sql).lookup(`USD`, `RUB`, `2026-10-31`)
    expect(found).toMatchObject({ found: true, rate: { date: `2026-10-30` } })

    const { expectSameAsLookup } = await runAndLookup(sql, [`USD`], `RUB`)
    await expectSameAsLookup([[`USD`, `RUB`, `2026-10-31`]])
  })
})

Deno.test("rate lookup: two currencies the ECB lacks take a day both have, else each its own latest", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`VND`, `28000`, `2026-10-28`, RATE_SOURCES.blend),
      rate(`AED`, `4.0000`, `2026-10-28`, RATE_SOURCES.blend),
      rate(`AED`, `4.1000`, `2026-10-30`, RATE_SOURCES.blend),
      rate(`UAH`, `50.000`, `2026-10-27`, RATE_SOURCES.blend),
    ])
    const rates = new PostgresRateRepository(sql)
    const together = await rates.lookup(`AED`, `VND`, `2026-10-30`)
    expect(together).toMatchObject({ rate: { date: `2026-10-28`, source: RATE_SOURCES.blend } })
    const apart = await rates.lookup(`AED`, `UAH`, `2026-10-30`)
    if (!apart.found) throw new Error(`no rate`)
    expect(apart.rate.date).toBe(`2026-10-27`)
    expect(Number(apart.rate.rate)).toBeCloseTo(50 / 4.1, 6)
  })
})

Deno.test("rate lookup: on one day the ECB beats the blend, and the blend the fallback", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.3000`, `2026-10-30`, RATE_SOURCES.fallback),
      rate(`USD`, `1.2000`, `2026-10-30`, RATE_SOURCES.blend),
      rate(`VND`, `29000`, `2026-10-30`, RATE_SOURCES.fallback),
      rate(`VND`, `28831`, `2026-10-30`, RATE_SOURCES.blend),
      rate(`USD`, `1.1172`, `2026-10-30`),
    ])
    const rates = new PostgresRateRepository(sql)
    expect(await rates.lookup(`EUR`, `USD`, `2026-10-30`)).toMatchObject({
      rate: { source: RATE_SOURCES.ecb },
    })
    expect(await rates.lookup(`EUR`, `VND`, `2026-10-30`)).toMatchObject({
      rate: { source: RATE_SOURCES.blend },
    })
  })
})

Deno.test("run lookup: mixed sources answer as the plain lookup does, on every day of a run", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.0900`, `2026-09-25`),
      rate(`VND`, `28000`, `2026-09-28`, RATE_SOURCES.blend),
      rate(`UAH`, `50.000`, `2026-09-29`, RATE_SOURCES.blend),
      rate(`USD`, `1.1172`, `2026-10-20`),
      rate(`VND`, `28831`, `2026-10-21`, RATE_SOURCES.blend),
      rate(`AED`, `4.1000`, `2026-10-22`, RATE_SOURCES.blend),
    ])
    const codes = [`USD`, `VND`, `AED`, `UAH`, `GBP`]
    const { expectSameAsLookup } = await runAndLookup(sql, codes, `EUR`)
    const days = [`2026-10-01`, `2026-10-20`, `2026-10-21`, `2026-10-22`, `2026-11-30`]
    const asks: [string, string, string][] = days.flatMap((day) =>
      [...codes, `EUR`].flatMap((base) =>
        [...codes, `EUR`].map((to): [string, string, string] => [base, to, day])
      )
    )
    for (const quote of [`EUR`, `USD`, `VND`]) {
      const run = await runAndLookup(sql, codes, quote)
      await run.expectSameAsLookup(asks.filter(([, to]) => to === quote))
    }
    await expectSameAsLookup(asks.filter(([, to]) => to === `EUR`))
  })
})

/** A daily fetch on Saturday 2026-10-31 with the recorded ECB reply and `blend` as the blend's. */
async function fetchSaturday(sql: postgres.Sql, blend: string, extra: Record<string, string> = {}) {
  const fake = fakeFetch({ [ECB_HOST]: fixture(`frankfurter-saturday-ecb.json`), [BLEND]: blend })
  await fetchOnce({
    sql,
    setup: readRatesSetup(env(extra), fake.fetch),
    log: () => {},
    now: () => SATURDAY_16H,
  })
  return fake
}

Deno.test("rates.fetch: the blend is asked once, for the currencies the ECB lacks, and only those are stored", async () => {
  await withSchema(async (sql) => {
    const fake = await fetchSaturday(sql, fixture(`frankfurter-saturday-blend.json`))
    const rows = await sql<{ quote: string; source: string }[]>`
      SELECT quote, source FROM exchange_rates ORDER BY source, quote
    `
    expect(rows.map((row) => `${row.source} ${row.quote}`)).toEqual([
      `${RATE_SOURCES.blend} AED`,
      `${RATE_SOURCES.blend} UAH`,
      `${RATE_SOURCES.blend} VND`,
      `${RATE_SOURCES.ecb} GBP`,
      `${RATE_SOURCES.ecb} JPY`,
      `${RATE_SOURCES.ecb} USD`,
    ])
    expect(fake.calls).toEqual({ [ECB_HOST]: 1, [BLEND]: 1 })
    const asked = fake.urls[1].searchParams
    expect(asked.get(`quotes`)!.split(`,`)).toContain(`VND`)
    expect(asked.get(`quotes`)!.split(`,`)).not.toContain(`USD`)
    expect(asked.get(`expand`)).toBeNull()
    // Nothing older than the ECB's first stored day is missing.
    expect(await openBackfillRequests(sql)).toEqual([])
  })
})

Deno.test("rates.fetch: a failed blend call throws after the ECB's rates are stored", async () => {
  await withSchema(async (sql) => {
    await expect(fetchSaturday(sql, `{}`)).rejects.toThrow(`frankfurter answered`)
    expect(await rowCount(sql)).toBe(3)
  })
})

Deno.test("rates.fetch: the paid fallback is not asked for a currency the blend has", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner } = await team(sql)
    await chooseCurrency(sql, groupId, `VND`, owner)
    const fake = await fetchSaturday(sql, fixture(`frankfurter-saturday-blend.json`), {
      RATES_FALLBACK_KEY: `testkey12345`,
      RATES_FALLBACK_MONTHLY_CAP: `1`,
    })
    expect(fake.calls[PAID_HOST]).toBeUndefined()
  })
})

Deno.test("rates.fetch: a database with only ECB rates asks for its past days, until they are filled", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1000`, `2026-10-19`),
      rate(`USD`, `1.1100`, `2026-10-23`),
    ])
    await fetchSaturday(sql, fixture(`frankfurter-saturday-blend.json`))
    await fetchSaturday(sql, fixture(`frankfurter-saturday-blend.json`))
    expect(await openBackfillRequests(sql)).toEqual([
      { id: expect.any(String), fromDate: `2026-10-19`, toDate: `2026-10-23` },
    ])

    const fake = fakeSources(
      () => ({ success: true, output: { rates: [], missing: [`VND`] }, error: null }),
      [
        rate(`VND`, `28000`, `2026-10-19`, RATE_SOURCES.blend),
        rate(`VND`, `28500`, `2026-10-23`, RATE_SOURCES.blend),
      ],
    )
    await backfillOnce(sql, fake.setup)
    await fetchSaturday(sql, fixture(`frankfurter-saturday-blend.json`))
    expect(await openBackfillRequests(sql)).toEqual([])
  })
})

Deno.test("rates.fetch: with no blended rate to be had, no past days are asked for", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-19`)])
    await fetchSaturday(sql, `[]`)
    expect(await openBackfillRequests(sql)).toEqual([])
  })
})

Deno.test("rates.backfill: asks the blend once for the quotes the ECB lacks, and a past day converts", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    await requestBackfillBefore(sql, `2026-10-26`)
    const fake = fakeSources(
      () => ({
        success: true,
        output: { rates: PAST_DAYS, missing: [`VND`, `AED`] },
        error: null,
      }),
      [rate(`AED`, `4.0500`, `2026-10-27`, RATE_SOURCES.blend)],
    )
    await backfillOnce(sql, fake.setup)
    expect(fake.blendRanges).toEqual([
      { from: `2026-10-26`, to: `2026-10-29`, base: `EUR`, quotes: [`VND`, `AED`] },
    ])
    expect(await new PostgresRateRepository(sql).lookup(`EUR`, `AED`, `2026-10-28`)).toMatchObject({
      rate: { rate: `4.0500`, date: `2026-10-27` },
    })
    expect(await openBackfillRequests(sql)).toEqual([])
  })
})

Deno.test("rates.backfill: a failed blend range stores nothing and leaves the request open", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    const request = await requestBackfillBefore(sql, `2026-10-26`)
    const fake = fakeSources(
      () => ({ success: true, output: { rates: PAST_DAYS, missing: [`VND`] }, error: null }),
      {
        success: false,
        output: null,
        error: { source: RATE_SOURCES.blend, code: `unavailable`, message: `down` },
      },
    )
    await expect(backfillOnce(sql, fake.setup)).rejects.toThrow(`frankfurter answered unavailable`)
    expect(await openBackfillRequests(sql)).toEqual([request])
    expect(await rowCount(sql)).toBe(1)
  })
})

Deno.test("rates.backfill: a year of days for every currency the ECB lacks is stored in one run", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    await requestBackfillBefore(sql, `2025-10-30`)
    // About 120 currencies a day: more values than one statement can carry.
    const letters = [...`ABCDEFGHIJKLMNOPQRSTUVWXYZ`]
    const quotes = letters.slice(0, 5).flatMap((a) => letters.slice(0, 24).map((b) => `X${a}${b}`))
    const days = Array.from(
      { length: 365 },
      (_, day) => new Date(Date.UTC(2025, 9, 30 + day)).toISOString().slice(0, 10),
    )
    const fake = fakeSources(
      () => ({ success: true, output: { rates: PAST_DAYS, missing: quotes }, error: null }),
      days.flatMap((day) => quotes.map((quote) => rate(quote, `2.5`, day, RATE_SOURCES.blend))),
    )
    await backfillOnce(sql, fake.setup)
    expect(await rowCount(sql)).toBe(1 + PAST_DAYS.length + days.length * quotes.length)
    expect(await openBackfillRequests(sql)).toEqual([])
  })
})
