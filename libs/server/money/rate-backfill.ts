import type postgres from "postgres"
import { ECB_FIRST_DATE, RATE_SOURCES } from "@domain/money"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { asPool } from "../db/as-pool.ts"

/** An open request for past rates: the days from `fromDate` to `toDate`, both included. */
export interface RateBackfillRequest {
  id: string
  fromDate: string
  toDate: string
}

/** `date` (`YYYY-MM-DD`) moved by `days`. */
export function shiftDate(date: string, days: number): string {
  const at = new Date(`${date}T00:00:00Z`)
  at.setUTCDate(at.getUTCDate() + days)
  return at.toISOString().slice(0, 10)
}

/** The oldest ISO date (`YYYY-MM-DD`) in `dates`, or `null` when empty. */
export function oldestDateOf(dates: Iterable<string>): string | null {
  let oldest: string | null = null
  for (const date of dates) {
    if (oldest === null || date < oldest) oldest = date
  }
  return oldest
}

/**
 * Asks for the rates before the oldest stored one, back to `date` (`YYYY-MM-DD`), and returns the
 * open request that covers them, or `null` when nothing is missing: `date` is not older than the
 * oldest stored rate, or no rate is stored yet (the daily job fills today first). Nothing before
 * the ECB's first day, 1999-01-04, is asked for.
 *
 * Open requests that overlap or touch the new days become one, so a hundred old transactions
 * imported at once leave one request. Two calls side by side take turns on an advisory lock.
 * Imports, main-currency changes and `NO_RATE` refusals call {@link tryRequestBackfillBefore}
 * with the oldest date they need. The hourly `rates.backfill` job fills each request from
 * Frankfurter and then deletes it (libs/server/jobs/exchange-rates.ts).
 */
export async function requestBackfillBefore(
  sql: postgres.Sql | postgres.TransactionSql,
  date: string,
): Promise<RateBackfillRequest | null> {
  return await asPool(sql).begin(async (transaction: postgres.TransactionSql) => {
    await lockRequests(transaction)
    const [{ oldest }] = await transaction<{ oldest: string | null }[]>`
      SELECT to_char(min(rate_date), 'YYYY-MM-DD') AS oldest FROM exchange_rates
    `
    if (oldest === null) return null
    const fromDate = date < ECB_FIRST_DATE ? ECB_FIRST_DATE : date
    const toDate = shiftDate(oldest, -1)
    if (fromDate > toDate) return null
    return await openRequest(transaction, fromDate, toDate)
  })
}

/**
 * Best-effort wrapper around {@link requestBackfillBefore}. On a transaction handle, the nested
 * savepoint rolls back on error so a queueing failure never undoes an import, a currency change,
 * or masks a `NO_RATE` error.
 */
export async function tryRequestBackfillBefore(
  sql: postgres.Sql | postgres.TransactionSql,
  date: string,
): Promise<void> {
  try {
    await requestBackfillBefore(sql, date)
  } catch {
    // Best-effort: never fail an import, currency change, or mask a NO_RATE error.
  }
}

/**
 * Asks for the stored days of ECB rates that have no blended rate on them or in the week before:
 * the history of a database that held the ECB's alone. It covers them in one request. Days for
 * which no blended rate exists are asked for again after each daily run.
 */
export async function requestBackfillOfBlend(sql: postgres.Sql): Promise<void> {
  await sql.begin(async (transaction: postgres.TransactionSql) => {
    await lockRequests(transaction)
    const [{ fromDate, toDate }] = await transaction<
      { fromDate: string | null; toDate: string | null }[]
    >`
      SELECT to_char(min(ecb.rate_date), 'YYYY-MM-DD') AS from_date,
        to_char(max(ecb.rate_date), 'YYYY-MM-DD') AS to_date
      FROM (
        SELECT DISTINCT rate_date FROM exchange_rates WHERE source = ${RATE_SOURCES.ecb}
      ) AS ecb
      WHERE NOT EXISTS (
        SELECT 1 FROM exchange_rates AS blend
        WHERE blend.source = ${RATE_SOURCES.blend}
          AND blend.rate_date BETWEEN ecb.rate_date - 7 AND ecb.rate_date
      )
    `
    if (fromDate && toDate) await openRequest(transaction, fromDate, toDate)
  })
}

/** Makes writers of the requests take turns until the transaction ends. */
async function lockRequests(transaction: postgres.TransactionSql): Promise<void> {
  await transaction`SELECT pg_advisory_xact_lock(hashtext('rate_backfill_requests'))`
}

/** Opens a request for the days, joined with every open one that overlaps or touches them. */
async function openRequest(
  transaction: postgres.TransactionSql,
  fromDate: string,
  toDate: string,
): Promise<RateBackfillRequest> {
  const touching = await transaction<RateBackfillRequest[]>`
    DELETE FROM rate_backfill_requests
    WHERE from_date <= ${shiftDate(toDate, 1)}::date AND to_date >= ${shiftDate(fromDate, -1)}::date
    RETURNING id, to_char(from_date, 'YYYY-MM-DD') AS from_date,
      to_char(to_date, 'YYYY-MM-DD') AS to_date
  `
  const merged = touching.reduce(
    (range, request) => ({
      fromDate: request.fromDate < range.fromDate ? request.fromDate : range.fromDate,
      toDate: request.toDate > range.toDate ? request.toDate : range.toDate,
    }),
    { fromDate, toDate },
  )
  const [request] = await transaction<RateBackfillRequest[]>`
    INSERT INTO rate_backfill_requests (id, from_date, to_date)
    VALUES (${uuidV7()}, ${merged.fromDate}::date, ${merged.toDate}::date)
    RETURNING id, to_char(from_date, 'YYYY-MM-DD') AS from_date,
      to_char(to_date, 'YYYY-MM-DD') AS to_date
  `
  return request
}

/** Every open request for past rates, oldest first. */
export async function openBackfillRequests(sql: postgres.Sql): Promise<RateBackfillRequest[]> {
  return await sql<RateBackfillRequest[]>`
    SELECT id, to_char(from_date, 'YYYY-MM-DD') AS from_date, to_char(to_date, 'YYYY-MM-DD') AS to_date
    FROM rate_backfill_requests ORDER BY from_date
  `
}

/** Deletes the open request `id`. An id gone already (merged into a newer one) deletes nothing. */
export async function closeBackfillRequest(
  sql: postgres.Sql | postgres.TransactionSql,
  id: string,
): Promise<void> {
  await sql`DELETE FROM rate_backfill_requests WHERE id = ${id}`
}
