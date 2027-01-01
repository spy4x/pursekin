/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { RATE_SOURCES } from "@domain/money"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { ecbQuotes } from "@server/jobs/exchange-rates.ts"
import { PostgresRateRepository } from "@server/money/postgres-rate-repository.ts"
import { openBackfillRequests, requestBackfillBefore } from "@server/money/rate-backfill.ts"
import { readRatesSetup } from "@server/money/rates-setup.ts"
import { team, withSchema } from "./group-team.ts"
import {
  backfillOnce,
  chooseCurrency,
  ECB_HOST,
  env,
  fakeFetch,
  fakeSources,
  fetchOnce,
  fixture,
  found,
  PAID_HOST,
  PAST_DAYS,
  rate,
  rowCount,
  runAndLookup,
  SATURDAY_16H,
  storedRates,
  storeRates,
} from "./exchange-rates-setup.ts"
import saturdayEcb from "../../libs/server/money/fixtures/frankfurter-saturday-ecb.json" with {
  type: "json",
}

/**
 * Exchange rates against a real Postgres built from schema.sql: the lookup's latest-earlier rule
 * and cross rate, the daily job on recorded replies through a fake fetch, the refusal of bad
 * rates, the paid fallback's cap, the merging of backfill requests and the job that fills them
 * from a fake range source. Needs "DB_HOST",
 * "DB_USER", "DB_PASS" and "DB_NAME" (recipe in docs/handoff.md); it fails when they are missing.
 */

Deno.test("rate lookup: a day's rate, else the latest earlier one with its own date", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1100`, `2026-10-29`),
      rate(`USD`, `1.1172`, `2026-10-30`),
    ])
    const rates = new PostgresRateRepository(sql)

    expect(await rates.lookup(`EUR`, `USD`, `2026-10-29`)).toEqual({
      found: true,
      rate: rate(`USD`, `1.1100`, `2026-10-29`),
    })
    expect(await rates.lookup(`EUR`, `USD`, `2026-10-31`)).toEqual({
      found: true,
      rate: rate(`USD`, `1.1172`, `2026-10-30`),
    })
    // The other way round is the same stored rate, quoted from the euro, for convertMoney.
    expect(await rates.lookup(`USD`, `EUR`, `2026-10-31`)).toEqual({
      found: true,
      rate: rate(`USD`, `1.1172`, `2026-10-30`),
    })
  })
})

Deno.test("rate lookup: a date before every stored rate has no rate, never 0 or 1", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    const rates = new PostgresRateRepository(sql)
    expect(await rates.lookup(`EUR`, `USD`, `2026-10-29`)).toEqual({
      found: false,
      reason: `no-rate`,
    })
    expect(await rates.lookup(`EUR`, `VND`, `2026-10-31`)).toEqual({
      found: false,
      reason: `no-rate`,
    })
    expect(await rates.lookup(`USD`, `JPY`, `2026-10-31`)).toEqual({
      found: false,
      reason: `no-rate`,
    })
  })
})

Deno.test("rate lookup: USD to JPY is a cross rate through the euro, from one source and day", async () => {
  await withSchema(async (sql) => {
    const recorded = saturdayEcb as {
      date: string
      quote: string
      rate: number
    }[]
    await storeRates(sql, recorded.map((row) => rate(row.quote, String(row.rate), row.date)))
    // On a newer day only JPY has a rate: two legs of one source still come from one day.
    await storeRates(sql, [rate(`JPY`, `180.00`, `2026-10-31`)])

    const found = await new PostgresRateRepository(sql).lookup(`USD`, `JPY`, `2026-10-31`)
    if (!found.found) throw new Error(`no cross rate`)
    expect(found.rate.base).toBe(`USD`)
    expect(found.rate.quote).toBe(`JPY`)
    expect(found.rate.date).toBe(`2026-10-30`)
    expect(found.rate.source).toBe(RATE_SOURCES.ecb)
    expect(Number(found.rate.rate)).toBeCloseTo(175.68 / 1.1172, 6)
  })
})

Deno.test("rate lookup: on a day both sources have, the ECB's rate is taken", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.2000`, `2026-10-30`, RATE_SOURCES.fallback),
      rate(`USD`, `1.1172`, `2026-10-30`),
    ])
    expect(await new PostgresRateRepository(sql).lookup(`EUR`, `USD`, `2026-10-30`)).toEqual({
      found: true,
      rate: rate(`USD`, `1.1172`, `2026-10-30`),
    })
  })
})

Deno.test("rates sent to clients: the latest free rate of each currency, never a fallback rate", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1100`, `2026-10-29`),
      rate(`USD`, `1.1172`, `2026-10-30`),
      rate(`USD`, `1.2000`, `2026-10-31`, RATE_SOURCES.fallback),
      rate(`VND`, `28831`, `2026-10-30`, RATE_SOURCES.blend),
      rate(`VND`, `29000`, `2026-10-31`, RATE_SOURCES.fallback),
      rate(`AED`, `4.0000`, `2026-10-31`, RATE_SOURCES.fallback),
    ])
    const sent = await new PostgresRateRepository(sql).latestServedRates([
      `EUR`,
      `USD`,
      `VND`,
      `AED`,
    ])
    expect(sent).toEqual([
      rate(`USD`, `1.1172`, `2026-10-30`),
      rate(`VND`, `28831`, `2026-10-30`, RATE_SOURCES.blend),
    ])
  })
})

Deno.test("the demo's sample rates: a lookup and the rates sent to clients take the ECB's on a day both have, and the sample rate on a day only it has", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1172`, `2026-10-30`, RATE_SOURCES.demo),
      rate(`USD`, `1.1000`, `2026-10-30`),
      rate(`GBP`, `0.8338`, `2026-10-30`, RATE_SOURCES.demo),
    ])
    const rates = new PostgresRateRepository(sql)
    expect(await rates.lookup(`EUR`, `USD`, `2026-10-30`)).toEqual({
      found: true,
      rate: rate(`USD`, `1.1000`, `2026-10-30`),
    })
    expect(await rates.latestServedRates([`USD`, `GBP`])).toEqual([
      rate(`GBP`, `0.8338`, `2026-10-30`, RATE_SOURCES.demo),
      rate(`USD`, `1.1000`, `2026-10-30`),
    ])
  })
})

Deno.test("run lookup: the same currency is a rate of 1 and sends no query", async () => {
  await withSchema(async (sql) => {
    const { run, queries } = await runAndLookup(sql, [], `EUR`)
    expect(await run(`USD`, `USD`, `2026-10-15`)).toEqual({
      base: `USD`,
      quote: `USD`,
      rate: `1`,
      date: `2026-10-15`,
      source: `same currency`,
    })
    expect(queries()).toBe(0)
  })
})

Deno.test("run lookup: from the euro, the stored rate of the day asked", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1100`, `2026-10-29`),
      rate(`USD`, `1.1172`, `2026-10-30`),
    ])
    const { run, expectSameAsLookup } = await runAndLookup(sql, [`EUR`], `USD`)
    expect(await run(`EUR`, `USD`, `2026-10-29`)).toEqual(rate(`USD`, `1.1100`, `2026-10-29`))
    await expectSameAsLookup([[`EUR`, `USD`, `2026-10-29`], [`EUR`, `USD`, `2026-10-30`]])
  })
})

Deno.test("run lookup: to the euro on a weekend, Friday's rate with Friday's date", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    const { run, expectSameAsLookup } = await runAndLookup(sql, [`USD`], `EUR`)
    expect(await run(`USD`, `EUR`, `2026-11-01`)).toEqual(rate(`USD`, `1.1172`, `2026-10-30`))
    await expectSameAsLookup([[`USD`, `EUR`, `2026-10-31`], [`USD`, `EUR`, `2026-11-01`]])
  })
})

Deno.test("run lookup: a cross pair with both legs on the day is that day's cross rate", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1172`, `2026-10-30`),
      rate(`GBP`, `0.8700`, `2026-10-30`),
    ])
    const { run, expectSameAsLookup } = await runAndLookup(sql, [`USD`], `GBP`)
    const crossed = await run(`USD`, `GBP`, `2026-10-30`)
    expect(crossed).toMatchObject({ base: `USD`, quote: `GBP`, date: `2026-10-30` })
    expect(Number(crossed?.rate)).toBeCloseTo(0.87 / 1.1172, 6)
    await expectSameAsLookup([[`USD`, `GBP`, `2026-10-30`]])
  })
})

Deno.test("run lookup: a cross pair missing a leg on the day takes the latest day with both", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1100`, `2026-10-28`),
      rate(`GBP`, `0.8600`, `2026-10-28`),
      rate(`USD`, `1.1172`, `2026-10-30`),
    ])
    const { run, expectSameAsLookup } = await runAndLookup(sql, [`USD`], `GBP`)
    expect(await run(`USD`, `GBP`, `2026-10-30`)).toMatchObject({ date: `2026-10-28` })
    await expectSameAsLookup([[`USD`, `GBP`, `2026-10-29`], [`USD`, `GBP`, `2026-10-30`]])
  })
})

Deno.test("run lookup: on a day both sources have, the ECB's rate is taken, alone or in a cross pair", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.2000`, `2026-10-30`, RATE_SOURCES.fallback),
      rate(`GBP`, `0.9000`, `2026-10-30`, RATE_SOURCES.fallback),
      rate(`USD`, `1.1172`, `2026-10-30`),
      rate(`GBP`, `0.8700`, `2026-10-30`),
    ])
    const { run, expectSameAsLookup } = await runAndLookup(sql, [`USD`, `EUR`], `GBP`)
    expect(await run(`EUR`, `GBP`, `2026-10-30`)).toEqual(rate(`GBP`, `0.8700`, `2026-10-30`))
    expect(await run(`USD`, `GBP`, `2026-10-30`)).toMatchObject({ source: RATE_SOURCES.ecb })
    await expectSameAsLookup([[`EUR`, `GBP`, `2026-10-30`], [`USD`, `GBP`, `2026-10-31`]])
  })
})

Deno.test("run lookup: days before the window's first rate take the rate before the window, from one read", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.0900`, `2026-09-25`),
      rate(`GBP`, `0.8500`, `2026-09-28`),
      rate(`USD`, `1.1172`, `2026-10-20`),
      rate(`GBP`, `0.8700`, `2026-10-20`),
    ])
    const { run, queries, expectSameAsLookup } = await runAndLookup(sql, [`USD`, `GBP`], `EUR`)
    const days = Array.from({ length: 19 }, (_, i) => `2026-10-${String(i + 1).padStart(2, `0`)}`)
    for (const day of days) {
      expect(await run(`USD`, `EUR`, day)).toEqual(rate(`USD`, `1.0900`, `2026-09-25`))
      expect(await run(`GBP`, `EUR`, day)).toEqual(rate(`GBP`, `0.8500`, `2026-09-28`))
    }
    // The window and the latest rate before it are one read.
    expect(queries()).toBe(1)
    await expectSameAsLookup([
      [`USD`, `EUR`, `2026-10-01`],
      [`GBP`, `EUR`, `2026-10-19`],
      [`USD`, `EUR`, `2026-10-20`],
    ])
  })
})

Deno.test("run lookup: with no rate at all, no rate, never 0 or 1", async () => {
  await withSchema(async (sql) => {
    const { run, expectSameAsLookup } = await runAndLookup(sql, [`USD`], `GBP`)
    expect(await run(`USD`, `GBP`, `2026-10-15`)).toBeNull()
    expect(await run(`USD`, `EUR`, `2026-10-15`)).toBeNull()
    await expectSameAsLookup([[`USD`, `GBP`, `2026-10-15`], [`USD`, `EUR`, `2026-10-15`]])
  })
})

Deno.test("rates.fetch: the recorded ECB reply stores one row per currency, a rerun adds none", async () => {
  await withSchema(async (sql) => {
    const fake = fakeFetch({ [ECB_HOST]: fixture(`frankfurter-saturday-ecb.json`) })
    const deps = {
      sql,
      setup: readRatesSetup(env({}), fake.fetch),
      log: () => {},
      now: () => SATURDAY_16H,
    }
    await fetchOnce(deps)
    const rows = await sql<{ quote: string; rateDate: string; source: string }[]>`
      SELECT quote, to_char(rate_date, 'YYYY-MM-DD') AS rate_date, source
      FROM exchange_rates ORDER BY quote
    `
    expect(rows).toEqual([`GBP`, `JPY`, `USD`].map((quote) => ({
      quote,
      rateDate: `2026-10-30`,
      source: RATE_SOURCES.ecb,
    })))

    await fetchOnce(deps)
    expect(await rowCount(sql)).toBe(3)
  })
})

Deno.test("rates.fetch: a failed ECB call throws, so the worker retries it", async () => {
  await withSchema(async (sql) => {
    const fake = fakeFetch({})
    const job = () =>
      fetchOnce({
        sql,
        setup: readRatesSetup(env({}), fake.fetch),
        log: () => {},
        now: () => SATURDAY_16H,
      })
    await expect(job()).rejects.toThrow(`frankfurter:ECB answered`)
    expect(await rowCount(sql)).toBe(0)
  })
})

Deno.test("rate insert: 0, a negative, an exponent and a non-number are refused and logged", async () => {
  await withSchema(async (sql) => {
    const refused: string[] = []
    const stored = await new PostgresRateRepository(sql).insert(
      [
        rate(`USD`, `0`, `2026-10-30`),
        rate(`GBP`, `-0.83`, `2026-10-30`),
        rate(`JPY`, `1e2`, `2026-10-30`),
        rate(`CHF`, `NaN`, `2026-10-30`),
        rate(`SEK`, `11.2`, `2026-10-30`),
      ],
      new Date(),
      (bad, problem) => refused.push(`${bad.quote}: ${problem}`),
    )
    expect(stored).toBe(1)
    expect(refused).toEqual([
      `USD: the rate is not a decimal above zero`,
      `GBP: the rate is not a decimal above zero`,
      `JPY: the rate is not a decimal above zero`,
      `CHF: the rate is not a decimal above zero`,
    ])
    expect(await rowCount(sql)).toBe(1)
  })
})

Deno.test("rates.fetch: without a fallback key the paid source is never called", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner } = await team(sql)
    await chooseCurrency(sql, groupId, `VND`, owner)
    const fake = fakeFetch({
      [ECB_HOST]: fixture(`frankfurter-ecb-lacks-vnd-aed.json`),
      [PAID_HOST]: fixture(`exchangerate-api-latest-eur-2026-10-31.json`),
    })
    await fetchOnce({
      sql,
      setup: readRatesSetup(env({}), fake.fetch),
      log: () => {},
      now: () => SATURDAY_16H,
    })
    expect(fake.calls[PAID_HOST]).toBeUndefined()
    expect(await new PostgresRateRepository(sql).missingOn([`VND`], `2026-10-01`)).toEqual([`VND`])
  })
})

Deno.test("rates.fetch: the fallback asks once for the household currencies the ECB lacks, and a rerun the same day calls nobody", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner } = await team(sql)
    await chooseCurrency(sql, groupId, `VND`, owner)
    const fake = fakeFetch({
      [ECB_HOST]: fixture(`frankfurter-ecb-lacks-vnd-aed.json`),
      [PAID_HOST]: fixture(`exchangerate-api-latest-eur-2026-10-31.json`),
    })
    const lines: string[] = []
    const run = (at: Date) =>
      fetchOnce({
        sql,
        setup: readRatesSetup(
          env({ RATES_FALLBACK_KEY: `testkey12345`, RATES_FALLBACK_MONTHLY_CAP: `1` }),
          fake.fetch,
        ),
        log: (line) => lines.push(line),
        now: () => at,
      })

    await run(SATURDAY_16H)
    expect(fake.calls[PAID_HOST]).toBe(1)
    // The free plan's current-rates address, never the history one. The key is left out.
    const asked = fake.urls.filter((url) => url.host === PAID_HOST)
    expect(asked.map((url) => url.pathname.split(`/`).slice(3).join(`/`))).toEqual([`latest/EUR`])
    expect(fake.urls.some((url) => url.pathname.includes(`/history/`))).toBe(false)
    // AED, GBP, JPY and USD are in the reply, but only VND was asked for.
    expect(await fallbackRows(sql)).toEqual([`2026-10-31 VND`])

    // A rerun the same day finds VND rated and calls nobody.
    await run(SATURDAY_16H)
    expect(fake.calls[PAID_HOST]).toBe(1)

    expect(lines).toEqual([])
  })
})

Deno.test("rates.fetch: at the fallback's monthly cap no paid call is made, and the log says why", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner } = await team(sql)
    await chooseCurrency(sql, groupId, `VND`, owner)
    await sql`
      INSERT INTO rate_source_calls (source, month, calls)
      VALUES (${RATE_SOURCES.fallback}, '2026-10-01', 1)
    `
    const fake = fakeFetch({
      [ECB_HOST]: fixture(`frankfurter-ecb-lacks-vnd-aed.json`),
      [PAID_HOST]: fixture(`exchangerate-api-latest-eur-2026-10-31.json`),
    })
    const lines: string[] = []
    await fetchOnce({
      sql,
      setup: readRatesSetup(
        env({ RATES_FALLBACK_KEY: `testkey12345`, RATES_FALLBACK_MONTHLY_CAP: `1` }),
        fake.fetch,
      ),
      log: (line) => lines.push(line),
      now: () => SATURDAY_16H,
    })
    expect(fake.calls[PAID_HOST]).toBeUndefined()
    expect(lines).toEqual([
      `exchange rates: exchangerate-api not asked, its monthly cap of 1 is reached`,
    ])
    expect(await new PostgresRateRepository(sql).callsIn(RATE_SOURCES.fallback, `2026-10-01`)).toBe(
      1,
    )
  })
})

/** The stored fallback rates, as "day quote". */
async function fallbackRows(sql: postgres.Sql): Promise<string[]> {
  const rows = await sql<{ line: string }[]>`
    SELECT to_char(rate_date, 'YYYY-MM-DD') || ' ' || quote AS line
    FROM exchange_rates WHERE source = ${RATE_SOURCES.fallback} ORDER BY rate_date, quote
  `
  return rows.map((row) => row.line)
}

/** One Saturday run for a household in dong, the fallback answering `reply`, under `cap`. */
async function runWithFallback(sql: postgres.Sql, reply: string, cap = `1`) {
  const { groupId, owner } = await team(sql)
  await chooseCurrency(sql, groupId, `VND`, owner)
  const fake = fakeFetch({
    [ECB_HOST]: fixture(`frankfurter-ecb-lacks-vnd-aed.json`),
    [PAID_HOST]: reply,
  })
  const lines: string[] = []
  await fetchOnce({
    sql,
    setup: readRatesSetup(
      env({ RATES_FALLBACK_KEY: `testkey12345`, RATES_FALLBACK_MONTHLY_CAP: cap }),
      fake.fetch,
    ),
    log: (line) => lines.push(line),
    now: () => SATURDAY_16H,
  })
  return { calls: fake.calls[PAID_HOST] ?? 0, lines }
}

/** The recorded current-rates reply, updated by the provider at `updated`. */
function updatedAt(updated: string): string {
  const reply = JSON.parse(fixture(`exchangerate-api-latest-eur-2026-10-31.json`))
  return JSON.stringify({ ...reply, time_last_update_unix: Date.parse(updated) / 1000 })
}

Deno.test("rates.fetch: a fallback rate from the day before keeps the provider's date", async () => {
  await withSchema(async (sql) => {
    const { lines } = await runWithFallback(sql, updatedAt(`2026-10-30T00:00:01Z`))
    expect(await fallbackRows(sql)).toEqual([`2026-10-30 VND`])
    expect(lines).toEqual([])
  })
})

Deno.test("rates.fetch: a fallback rate dated after today is refused and not stored", async () => {
  await withSchema(async (sql) => {
    const { lines } = await runWithFallback(sql, updatedAt(`2026-11-01T00:00:01Z`))
    expect(lines).toEqual([
      `exchange rates: refused exchangerate-api EUR/VND 2026-11-01: the date is after today`,
    ])
    expect(await fallbackRows(sql)).toEqual([])
  })
})

Deno.test("rates.fetch: a fallback cap of 0 makes no request", async () => {
  await withSchema(async (sql) => {
    const reply = fixture(`exchangerate-api-latest-eur-2026-10-31.json`)
    const { calls, lines } = await runWithFallback(sql, reply, `0`)
    expect(calls).toBe(0)
    expect(lines).toEqual([
      `exchange rates: exchangerate-api not asked, its monthly cap of 0 is reached`,
    ])
  })
})

Deno.test("rates.fetch: a refused fallback call stores nothing and logs only the code", async () => {
  await withSchema(async (sql) => {
    const reply = JSON.stringify({ result: `error`, "error-type": `plan-upgrade-required` })
    const { calls, lines } = await runWithFallback(sql, reply)
    expect(calls).toBe(1)
    expect(lines).toEqual([`exchange rates: exchangerate-api answered plan-limit`])
    expect(await fallbackRows(sql)).toEqual([])
  })
})

Deno.test("fallback calls: ten reservations side by side never pass a cap of three", async () => {
  await withSchema(async (sql) => {
    const rates = new PostgresRateRepository(sql)
    const granted = await Promise.all(
      Array.from({ length: 10 }, () => rates.reserveCall(RATE_SOURCES.fallback, `2026-10-01`, 3)),
    )
    expect(granted.filter(Boolean).length).toBe(3)
    expect(await rates.callsIn(RATE_SOURCES.fallback, `2026-10-01`)).toBe(3)
    expect(await rates.reserveCall(RATE_SOURCES.fallback, `2026-11-01`, 0)).toBe(false)
  })
})

Deno.test("backfill requests: days before the oldest rate, clamped to 1999-01-04, merged when they overlap", async () => {
  await withSchema(async (sql) => {
    expect(await requestBackfillBefore(sql, `2020-01-01`)).toBeNull()
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    expect(await requestBackfillBefore(sql, `2026-10-30`)).toBeNull()

    const first = await requestBackfillBefore(sql, `2026-01-01`)
    expect(first).toMatchObject({ fromDate: `2026-01-01`, toDate: `2026-10-29` })
    await Promise.all([
      requestBackfillBefore(sql, `2025-06-01`),
      requestBackfillBefore(sql, `2026-03-01`),
    ])
    expect(await openBackfillRequests(sql)).toEqual([
      { id: expect.any(String), fromDate: `2025-06-01`, toDate: `2026-10-29` },
    ])

    await requestBackfillBefore(sql, `1990-05-05`)
    expect(await openBackfillRequests(sql)).toEqual([
      { id: expect.any(String), fromDate: `1999-01-04`, toDate: `2026-10-29` },
    ])
  })
})

Deno.test("backfill requests: a request that ends the day before an open one joins it", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    await requestBackfillBefore(sql, `2026-01-01`)
    // The open request's first day got its rate, so the next request ends the day before it.
    await storeRates(sql, [rate(`USD`, `1.0300`, `2026-01-01`)])
    await requestBackfillBefore(sql, `2025-06-01`)
    expect(await openBackfillRequests(sql)).toEqual([
      { id: expect.any(String), fromDate: `2025-06-01`, toDate: `2026-10-29` },
    ])
  })
})

Deno.test("rates.backfill: fills a request with the ECB's range and deletes the filled request", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    await requestBackfillBefore(sql, `2026-10-26`)
    const fake = fakeSources(() => found(PAST_DAYS))
    await backfillOnce(sql, fake.setup)

    expect(fake.ranges).toEqual([
      { from: `2026-10-26`, to: `2026-10-29`, base: `EUR`, quotes: ecbQuotes() },
    ])
    expect(await storedRates(sql)).toEqual([
      `2026-10-26 USD 1.1000`,
      `2026-10-27 USD 1.1050`,
      `2026-10-28 USD 1.1100`,
      `2026-10-29 USD 1.1150`,
      `2026-10-30 USD 1.1172`,
    ])
    expect(await openBackfillRequests(sql)).toEqual([])
  })
})

Deno.test("rates.backfill: a failed range call throws and leaves the request open", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    const request = await requestBackfillBefore(sql, `2026-10-26`)
    const fake = fakeSources(() => ({
      success: false,
      output: null,
      error: { source: RATE_SOURCES.ecb, code: `unavailable`, message: `Frankfurter is down` },
    }))
    await expect(backfillOnce(sql, fake.setup)).rejects.toThrow(
      `frankfurter:ECB answered unavailable`,
    )
    expect(await openBackfillRequests(sql)).toEqual([request])
    expect(await rowCount(sql)).toBe(1)
  })
})

Deno.test("rates.backfill: a rerun over the same days stores nothing twice and changes no rate", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    await requestBackfillBefore(sql, `2026-10-26`)
    await backfillOnce(sql, fakeSources(() => found(PAST_DAYS)).setup)
    const first = await storedRates(sql)

    // The same days asked again, as if the request had been made twice.
    await sql`
      INSERT INTO rate_backfill_requests (id, from_date, to_date)
      VALUES (${uuidV7()}, '2026-10-26', '2026-10-29')
    `
    const changed = PAST_DAYS.map((past) => ({ ...past, rate: `9.9999` }))
    await backfillOnce(sql, fakeSources(() => found(changed)).setup)
    expect(await storedRates(sql)).toEqual(first)
    expect(await openBackfillRequests(sql)).toEqual([])
  })
})

Deno.test("rates.backfill: with no open request, no source is called", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    const fake = fakeSources(() => found(PAST_DAYS))
    await backfillOnce(sql, fake.setup)
    expect(fake.ranges).toEqual([])
    expect(fake.paidCalls).toEqual([])
  })
})

Deno.test("rates.backfill: never asks the paid fallback, even for quotes the ECB lacks", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    await requestBackfillBefore(sql, `2026-10-26`)
    const fake = fakeSources(() => ({
      success: true,
      output: { rates: PAST_DAYS, missing: [`VND`, `AED`] },
      error: null,
    }))
    await backfillOnce(sql, fake.setup)
    expect(fake.ranges.length).toBe(1)
    expect(fake.paidCalls).toEqual([])
  })
})

Deno.test("rates.backfill: a request merged while its days are fetched stays open under its new id", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1172`, `2026-10-30`)])
    await requestBackfillBefore(sql, `2026-10-26`)
    const fake = fakeSources(async () => {
      await requestBackfillBefore(sql, `2026-10-01`)
      return found(PAST_DAYS)
    })
    await backfillOnce(sql, fake.setup)
    expect(await openBackfillRequests(sql)).toEqual([
      { id: expect.any(String), fromDate: `2026-10-01`, toDate: `2026-10-29` },
    ])
  })
})
