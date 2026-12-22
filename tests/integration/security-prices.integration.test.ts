/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type {
  PriceErrorCode,
  SecurityPriceResult,
  SecurityPriceSource,
} from "@spy4x/integrations/security-prices"
import {
  RATE_SOURCES,
  SECURITY_PRICE_CALLS_PER_RUN,
  SECURITY_PRICE_MONTHLY_CAP,
} from "@domain/money"
import { positionValue } from "@domain/positions"
import { ratesFetchJob } from "@server/jobs/exchange-rates.ts"
import type { JobHandler } from "@server/jobs/jobs.ts"
import { monthOf, PostgresRateRepository } from "@server/money/postgres-rate-repository.ts"
import { readRatesSetup } from "@server/money/rates-setup.ts"
import {
  holdingsOfGroup,
  pricesOfAccount,
  readSecurityPrice,
  readSecurityPriceState,
  recordSecurityAttempt,
  type SecurityPrice,
  storeSecurityPrice,
} from "@server/money/security-prices.ts"
import { team, withSchema } from "./group-team.ts"
import saturdayEcb from "../../libs/server/money/fixtures/frankfurter-saturday-ecb.json" with {
  type: "json",
}

/**
 * Security prices against a real Postgres built from schema.sql: the daily job's security step
 * with a fake Twelve Data source. Which holdings are asked and in what order, the rerun that asks
 * nobody, the per-run and monthly caps, and the failures that keep the last price and never stop
 * the ECB step. Needs "DB_HOST", "DB_USER", "DB_PASS" and "DB_NAME" (recipe in docs/handoff.md);
 * it fails when they are missing.
 */

/** Friday 16:00 UTC; Twelve Data's last close is Thursday's. */
const FRIDAY_16H = new Date(`2026-10-30T16:00:00Z`)
const SATURDAY_16H = new Date(`2026-10-31T16:00:00Z`)
const SOURCE = `twelvedata`

/** A fetch that answers every Frankfurter call with a recorded ECB day and records each host. */
function ecbFetch() {
  const hosts: string[] = []
  const fetch: typeof globalThis.fetch = (input) => {
    hosts.push(new URL(input instanceof Request ? input.url : String(input)).host)
    return Promise.resolve(
      new Response(JSON.stringify(saturdayEcb), {
        headers: { "content-type": `application/json` },
      }),
    )
  }
  return { fetch, hosts }
}

/**
 * A Twelve Data stand-in that records each holding asked (`TICKER@EXCHANGE`, `TICKER` for none)
 * and answers `fail[holding]`'s code, or a close of `close` USD for `date`.
 */
function fakeSource(
  answer: { close?: string; date?: string; fail?: Record<string, PriceErrorCode> } = {},
) {
  const asked: string[] = []
  const source: SecurityPriceSource = {
    id: SOURCE,
    endOfDay(symbol, options) {
      const holding = options?.exchange ? `${symbol}@${options.exchange}` : symbol
      asked.push(holding)
      const code = answer.fail?.[holding]
      const result: SecurityPriceResult = code
        ? { success: false, output: null, error: { source: SOURCE, code, message: code } }
        : {
          success: true,
          output: {
            symbol,
            exchange: options?.exchange ?? `NASDAQ`,
            mic: `XNGS`,
            currency: `USD`,
            date: answer.date ?? `2026-10-29`,
            close: answer.close ?? `100.5`,
            source: SOURCE,
          },
          error: null,
        }
      return Promise.resolve(result)
    },
  }
  return { source, asked }
}

/** One run of the daily job at `at`, with `source` as Twelve Data or with no key at all. */
async function fetchOnce(
  sql: postgres.Sql,
  source: SecurityPriceSource | null,
  options: { log?: string[]; at?: Date; fetch?: typeof globalThis.fetch } = {},
): Promise<void> {
  const setup = readRatesSetup({ get: () => undefined }, options.fetch ?? ecbFetch().fetch)
  await ratesFetchJob({
    sql,
    setup: { ...setup, securities: source },
    log: (line) => options.log?.push(line),
    now: () => options.at ?? FRIDAY_16H,
  })({} as Parameters<JobHandler>[0])
}

/** Adds an investment account of its own holding `ticker` on `exchange` to the group. */
async function addPosition(
  sql: postgres.Sql,
  groupId: string,
  ticker: string,
  exchange: string | null = null,
  state: { deletedPosition?: boolean; deletedAccount?: boolean; archived?: boolean } = {},
): Promise<string> {
  const accountId = uuidV7()
  await sql`
    INSERT INTO accounts (id, group_id, name, kind, currency, change_sequence, archived_at, deleted_at)
    VALUES (
      ${accountId}, ${groupId}, 'Broker', 8, 'USD', 1, ${state.archived ? FRIDAY_16H : null},
      ${state.deletedAccount ? FRIDAY_16H : null}
    )
  `
  await sql`
    INSERT INTO account_positions (id, group_id, account_id, ticker, exchange, quantity, currency,
      change_sequence, deleted_at)
    VALUES (${uuidV7()}, ${groupId}, ${accountId}, ${ticker}, ${exchange}, 2, 'USD', 1,
      ${state.deletedPosition ? FRIDAY_16H : null})
  `
  return accountId
}

/** Every stored price, by holding. */
async function prices(sql: postgres.Sql) {
  return await sql<(SecurityPrice & { attemptedAt: Date })[]>`
    SELECT ticker, exchange, price::text AS price, currency,
      to_char(price_date, 'YYYY-MM-DD') AS date, attempted_at
    FROM security_prices
    ORDER BY ticker, exchange
  `
}

const STORED = {
  ticker: `AAPL`,
  exchange: ``,
  price: `90`,
  currency: `USD`,
  date: `2026-10-28`,
}

async function ecbRows(sql: postgres.Sql): Promise<number> {
  const [row] = await sql<{ count: number }[]>`
    SELECT count(*)::int AS count FROM exchange_rates WHERE source = ${RATE_SOURCES.ecb}
  `
  return row.count
}

Deno.test("security prices: with no Twelve Data key no call is made and the stored price stays", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`)
    await storeSecurityPrice(sql, STORED, new Date(`2026-10-28T16:00:00Z`))
    const ecb = ecbFetch()
    await fetchOnce(sql, null, { fetch: ecb.fetch })
    expect(ecb.hosts.filter((host) => host !== `api.frankfurter.dev`)).toEqual([])
    expect(await prices(sql)).toMatchObject([STORED])
    expect(await ecbRows(sql)).toBeGreaterThan(0)
  })
})

Deno.test("security prices: a holding never priced is asked once and its close, currency and date are stored", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`, `NASDAQ`)
    const fake = fakeSource()
    await fetchOnce(sql, fake.source)
    expect(fake.asked).toEqual([`AAPL@NASDAQ`])
    expect(await prices(sql)).toEqual([
      {
        ticker: `AAPL`,
        exchange: `NASDAQ`,
        price: `100.5`,
        currency: `USD`,
        date: `2026-10-29`,
        attemptedAt: FRIDAY_16H,
      },
    ])
    expect(await new PostgresRateRepository(sql).callsIn(SOURCE, `2026-10-01`)).toBe(1)
  })
})

Deno.test("security prices: a rerun on the same UTC day makes no call", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`)
    const fake = fakeSource()
    await fetchOnce(sql, fake.source)
    await fetchOnce(sql, fake.source, { at: new Date(`2026-10-30T23:59:00Z`) })
    expect(fake.asked).toEqual([`AAPL`])
  })
})

Deno.test("security prices: the next day the holding is asked again and its row updated", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`)
    await fetchOnce(sql, fakeSource().source)
    const fake = fakeSource({ close: `101.25`, date: `2026-10-30` })
    await fetchOnce(sql, fake.source, { at: SATURDAY_16H })
    expect(fake.asked).toEqual([`AAPL`])
    expect(await prices(sql)).toMatchObject([
      { price: `101.25`, date: `2026-10-30`, attemptedAt: SATURDAY_16H },
    ])
  })
})

Deno.test("security prices: a failed call keeps the last price and its date, is logged by code, and the next holding is still asked", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`)
    await addPosition(sql, groupId, `MSFT`)
    await storeSecurityPrice(sql, STORED, new Date(`2026-10-28T16:00:00Z`))
    const fake = fakeSource({ fail: { AAPL: `unavailable` } })
    const log: string[] = []
    await fetchOnce(sql, fake.source, { log })
    expect(fake.asked).toEqual([`MSFT`, `AAPL`])
    expect(log).toEqual([`security prices: twelvedata answered unavailable for AAPL`])
    expect(await prices(sql)).toMatchObject([
      { ...STORED, attemptedAt: FRIDAY_16H },
      { ticker: `MSFT`, price: `100.5` },
    ])
    expect(await ecbRows(sql)).toBeGreaterThan(0)
  })
})

for (const code of [`rate-limited`, `quota-reached`, `unauthorized`] as const) {
  Deno.test(`security prices: the answer ${code} stops the run, and no further holding is asked`, async () => {
    await withSchema(async (sql) => {
      const { groupId } = await team(sql)
      for (const ticker of [`AAPL`, `MSFT`, `VWRL`]) await addPosition(sql, groupId, ticker)
      const fake = fakeSource({ fail: { AAPL: code } })
      const log: string[] = []
      await fetchOnce(sql, fake.source, { log })
      expect(fake.asked).toEqual([`AAPL`])
      expect(log).toEqual([`security prices: twelvedata answered ${code} for AAPL`])
      expect(await prices(sql)).toEqual([
        {
          ticker: `AAPL`,
          exchange: ``,
          price: null,
          currency: null,
          date: null,
          attemptedAt: FRIDAY_16H,
        },
      ])
      expect(await ecbRows(sql)).toBeGreaterThan(0)
    })
  })
}

Deno.test("security prices: a plan that does not cover one holding stops nothing", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `VWRL`, `LSE`)
    await addPosition(sql, groupId, `XOM`)
    const fake = fakeSource({ fail: { "VWRL@LSE": `plan-limit` } })
    await fetchOnce(sql, fake.source)
    expect(fake.asked).toEqual([`VWRL@LSE`, `XOM`])
    expect(await prices(sql)).toMatchObject([
      { ticker: `VWRL`, price: null },
      { ticker: `XOM`, price: `100.5` },
    ])
  })
})

Deno.test("security prices: at the monthly cap no call is made, the stored price stays, and the log says why", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`)
    await storeSecurityPrice(sql, STORED, new Date(`2026-10-28T16:00:00Z`))
    await sql`
      INSERT INTO rate_source_calls (source, month, calls)
      VALUES (${SOURCE}, ${monthOf(FRIDAY_16H)}, ${SECURITY_PRICE_MONTHLY_CAP})
    `
    const fake = fakeSource()
    const log: string[] = []
    await fetchOnce(sql, fake.source, { log })
    expect(fake.asked).toEqual([])
    expect(log).toEqual([
      `security prices: twelvedata not asked, its monthly cap of 24000 is reached`,
    ])
    expect(await prices(sql)).toMatchObject([STORED])
    expect(await ecbRows(sql)).toBeGreaterThan(0)
  })
})

Deno.test("security prices: past 8 holdings a run asks the oldest attempt first, and the rest the next day", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    const tickers = [`A1`, `A2`, `A3`, `A4`, `A5`, `A6`, `A7`, `A8`, `A9`]
    for (const ticker of tickers) await addPosition(sql, groupId, ticker)
    // A1 was asked most recently, A2 before it; the rest never were, so they go first.
    await storeSecurityPrice(sql, { ...STORED, ticker: `A2` }, new Date(`2026-10-27T16:00:00Z`))
    await storeSecurityPrice(sql, { ...STORED, ticker: `A1` }, new Date(`2026-10-28T16:00:00Z`))
    const fake = fakeSource()
    const log: string[] = []
    await fetchOnce(sql, fake.source, { log })
    expect(fake.asked).toEqual([`A3`, `A4`, `A5`, `A6`, `A7`, `A8`, `A9`, `A2`])
    expect(fake.asked.length).toBe(SECURITY_PRICE_CALLS_PER_RUN)
    expect(log).toEqual([`security prices: 1 holdings left for the next run`])

    await fetchOnce(sql, fake.source, { at: SATURDAY_16H })
    expect(fake.asked.slice(SECURITY_PRICE_CALLS_PER_RUN, SECURITY_PRICE_CALLS_PER_RUN + 1))
      .toEqual([`A1`])
  })
})

Deno.test("security prices: holdings that always fail are asked by oldest attempt, so another household's holding is still priced", async () => {
  await withSchema(async (sql) => {
    const a = await team(sql)
    const b = await team(sql)
    const failing = [`L1`, `L2`, `L3`, `L4`, `L5`, `L6`, `L7`, `L8`]
    for (const ticker of failing) await addPosition(sql, b.groupId, ticker, `LSE`)
    await addPosition(sql, a.groupId, `MSFT`)
    const fail = Object.fromEntries(
      failing.map((ticker) => [`${ticker}@LSE`, `plan-limit` as const]),
    )
    const asked: string[][] = []
    const days = [`2026-10-30`, `2026-10-31`, `2026-11-01`, `2026-11-02`]
    const msftDates: (string | null)[] = []
    for (const day of days) {
      const fake = fakeSource({ date: day, fail })
      await fetchOnce(sql, fake.source, { at: new Date(`${day}T16:00:00Z`) })
      asked.push(fake.asked)
      msftDates.push((await readSecurityPrice(sql, `MSFT`, null))?.date ?? null)
    }
    // Day 1 all are never attempted, so by ticker; then the oldest attempt goes first.
    const lse = failing.map((ticker) => `${ticker}@LSE`)
    expect(asked).toEqual([
      lse,
      [`MSFT`, ...lse.slice(0, 7)],
      [lse[7], ...lse.slice(0, 7)],
      [`MSFT`, ...lse.slice(0, 7)],
    ])
    expect(msftDates).toEqual([null, `2026-10-31`, `2026-10-31`, `2026-11-02`])
  })
})

Deno.test("security prices: a deleted position, account or group is not asked, an archived account is", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner, repository } = await team(sql)
    await addPosition(sql, groupId, `GONE`, null, { deletedPosition: true })
    await addPosition(sql, groupId, `SHUT`, null, { deletedAccount: true })
    await addPosition(sql, groupId, `KEPT`, null, { archived: true })
    const other = await repository.create({ id: uuidV7(), name: `Gone` }, owner)
    await addPosition(sql, other.group.id, `LEFT`)
    await sql`UPDATE groups SET deleted_at = CURRENT_TIMESTAMP WHERE id = ${other.group.id}`
    const fake = fakeSource()
    await fetchOnce(sql, fake.source)
    expect(fake.asked).toEqual([`KEPT`])
  })
})

Deno.test("security prices: one ticker on two exchanges and on none is three rows, asked once each", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `VWRL`, `LSE`)
    await addPosition(sql, groupId, `VWRL`, `XETR`)
    await addPosition(sql, groupId, `VWRL`)
    await addPosition(sql, groupId, `VWRL`, `LSE`)
    const fake = fakeSource()
    await fetchOnce(sql, fake.source)
    expect(fake.asked).toEqual([`VWRL`, `VWRL@LSE`, `VWRL@XETR`])
    expect((await prices(sql)).map(({ ticker, exchange }) => `${ticker}@${exchange}`)).toEqual([
      `VWRL@`,
      `VWRL@LSE`,
      `VWRL@XETR`,
    ])
  })
})

Deno.test("security prices: an answer older than the stored price never moves it back", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`)
    await storeSecurityPrice(
      sql,
      { ...STORED, date: `2026-10-29` },
      new Date(`2026-10-29T16:00:00Z`),
    )
    await fetchOnce(sql, fakeSource({ close: `1`, date: `2026-10-27` }).source)
    expect(await prices(sql)).toMatchObject([
      { price: `90`, date: `2026-10-29`, attemptedAt: FRIDAY_16H },
    ])
  })
})

Deno.test("security prices: a failed statement is logged by its error's name, and the ECB step still runs", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`)
    await sql`DROP TABLE security_prices`
    const fake = fakeSource()
    const log: string[] = []
    await fetchOnce(sql, fake.source, { log })
    expect(log).toEqual([`security prices: failed with PostgresError`])
    expect(fake.asked).toEqual([])
    expect(await ecbRows(sql)).toBeGreaterThan(0)
  })
})

Deno.test("security prices: a position is valued at its holding's stored price, with that price's date", async () => {
  await withSchema(async (sql) => {
    await storeSecurityPrice(sql, { ...STORED, exchange: `NASDAQ` }, FRIDAY_16H)
    expect(positionValue(`2.5`, await readSecurityPrice(sql, `AAPL`, `NASDAQ`))).toEqual({
      priced: true,
      value: 22_500,
      currency: `USD`,
      date: `2026-10-28`,
    })
    expect(positionValue(`2.5`, await readSecurityPrice(sql, `AAPL`, null))).toEqual({
      priced: false,
      reason: `no-price`,
    })
  })
})

Deno.test("security prices: an account's prices are its live holdings' stored prices, and no other household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner, repository } = await team(sql)
    const accountId = await addPosition(sql, groupId, `AAPL`, `NASDAQ`)
    await sql`
      INSERT INTO account_positions (id, group_id, account_id, ticker, exchange, quantity, currency,
        change_sequence, deleted_at)
      VALUES
        (${uuidV7()}, ${groupId}, ${accountId}, 'VWRL', NULL, 1, 'USD', 1, NULL),
        (${uuidV7()}, ${groupId}, ${accountId}, 'NEVER', NULL, 1, 'USD', 1, NULL),
        (${uuidV7()}, ${groupId}, ${accountId}, 'GONE', NULL, 1, 'USD', 1, ${FRIDAY_16H})
    `
    const other = await repository.create({ id: uuidV7(), name: `Other` }, owner)
    await addPosition(sql, other.group.id, `SECRET`)
    for (const ticker of [`AAPL`, `VWRL`, `GONE`, `SECRET`, `UNHELD`]) {
      const exchange = ticker === `AAPL` ? `NASDAQ` : ``
      await storeSecurityPrice(sql, { ...STORED, ticker, exchange }, FRIDAY_16H)
    }
    // A holding asked and never answered has a row with no price.
    await sql`INSERT INTO security_prices (ticker, exchange, attempted_at) VALUES ('NEVER', '', ${FRIDAY_16H})`
    expect(await pricesOfAccount(sql, groupId, accountId)).toEqual([
      { ...STORED, ticker: `AAPL`, exchange: `NASDAQ` },
      { ...STORED, ticker: `VWRL` },
    ])
    expect(await pricesOfAccount(sql, other.group.id, accountId)).toEqual([])
  })
})

Deno.test("security prices: a household's holdings are its live positions of live accounts, priced or not, and no other household's", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner, repository } = await team(sql)
    await addPosition(sql, groupId, `AAPL`, `NASDAQ`)
    await addPosition(sql, groupId, `ARCH`, null, { archived: true })
    await addPosition(sql, groupId, `NEVER`)
    await addPosition(sql, groupId, `GONE`, null, { deletedPosition: true })
    await addPosition(sql, groupId, `DEAD`, null, { deletedAccount: true })
    const other = await repository.create({ id: uuidV7(), name: `Other` }, owner)
    await addPosition(sql, other.group.id, `SECRET`)
    for (const ticker of [`AAPL`, `ARCH`, `GONE`, `DEAD`, `SECRET`]) {
      const exchange = ticker === `AAPL` ? `NASDAQ` : ``
      await storeSecurityPrice(sql, { ...STORED, ticker, exchange }, FRIDAY_16H)
    }
    const unit = { price: STORED.price, currency: STORED.currency, date: STORED.date }
    const held = await holdingsOfGroup(sql, groupId)
    expect(held.sort((a, b) => Number(a.price === null) - Number(b.price === null))).toEqual([
      { quantity: `2.00000000`, price: unit },
      { quantity: `2.00000000`, price: unit },
      { quantity: `2.00000000`, price: null },
    ])
  })
})

/** `minutes` after Friday 16:00 UTC. */
const at = (minutes: number) => new Date(FRIDAY_16H.getTime() + minutes * 60_000)

Deno.test("security prices: a recorded failure keeps the last failure and the last attempt, and neither moves back", async () => {
  await withSchema(async (sql) => {
    const rows = () => sql`SELECT attempted_at, failed_at FROM security_prices`
    await recordSecurityAttempt(sql, { ticker: `AAPL`, exchange: `` }, at(10))
    await recordSecurityAttempt(sql, { ticker: `AAPL`, exchange: `` }, at(20))
    expect(await rows()).toEqual([{ attemptedAt: at(20), failedAt: at(20) }])
    await recordSecurityAttempt(sql, { ticker: `AAPL`, exchange: `` }, at(5))
    expect(await rows()).toEqual([{ attemptedAt: at(20), failedAt: at(20) }])
  })
})

Deno.test("security prices: the admin state lists a holding priced then failed, and not one failed then priced", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`, `XNAS`)
    await addPosition(sql, groupId, `MSFT`)
    await storeSecurityPrice(sql, { ...STORED, exchange: `XNAS` }, at(0))
    await recordSecurityAttempt(sql, { ticker: `AAPL`, exchange: `XNAS` }, at(10))
    await recordSecurityAttempt(sql, { ticker: `MSFT`, exchange: `` }, at(5))
    await storeSecurityPrice(sql, { ...STORED, ticker: `MSFT`, date: `2026-10-29` }, at(15))
    expect(await readSecurityPriceState(sql)).toEqual({
      lastAttemptAt: at(15).toISOString(),
      latestDate: `2026-10-29`,
      failed: [{ ticker: `AAPL`, exchange: `XNAS`, failedAt: at(10).toISOString() }],
      failedTotal: 1,
    })
  })
})

Deno.test("security prices: the admin state has no failure and no date before any holding is asked", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    await addPosition(sql, groupId, `AAPL`)
    expect(await readSecurityPriceState(sql)).toEqual({
      lastAttemptAt: null,
      latestDate: null,
      failed: [],
      failedTotal: 0,
    })
  })
})

Deno.test("security prices: the admin state counts no holding of a deleted position, account or group", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner, repository } = await team(sql)
    await addPosition(sql, groupId, `GONE`, null, { deletedPosition: true })
    await addPosition(sql, groupId, `SHUT`, null, { deletedAccount: true })
    const other = await repository.create({ id: uuidV7(), name: `Gone` }, owner)
    await addPosition(sql, other.group.id, `LEFT`)
    await sql`UPDATE groups SET deleted_at = CURRENT_TIMESTAMP WHERE id = ${other.group.id}`
    await addPosition(sql, groupId, `KEPT`, null, { archived: true })
    for (const ticker of [`GONE`, `SHUT`, `LEFT`, `KEPT`]) {
      await recordSecurityAttempt(sql, { ticker, exchange: `` }, at(10))
    }
    expect(await readSecurityPriceState(sql)).toEqual({
      lastAttemptAt: at(10).toISOString(),
      latestDate: null,
      failed: [{ ticker: `KEPT`, exchange: ``, failedAt: at(10).toISOString() }],
      failedTotal: 1,
    })
  })
})

Deno.test("security prices: the admin state lists the 20 newest of 25 failures and counts all 25", async () => {
  await withSchema(async (sql) => {
    const { groupId } = await team(sql)
    for (let minute = 1; minute <= 25; minute++) {
      const ticker = `T${String(minute).padStart(2, `0`)}`
      await addPosition(sql, groupId, ticker)
      await recordSecurityAttempt(sql, { ticker, exchange: `` }, at(minute))
    }
    const state = await readSecurityPriceState(sql)
    expect(state.failedTotal).toBe(25)
    expect(state.failed.length).toBe(20)
    expect(state.failed[0]).toEqual({ ticker: `T25`, exchange: ``, failedAt: at(25).toISOString() })
    expect(state.failed[19].ticker).toBe(`T06`)
  })
})
