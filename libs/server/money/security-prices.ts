import type postgres from "postgres"
import type { AdminRatesSnapshot } from "@domain/money"
import type { HoldingPrice, UnitPrice } from "@domain/positions"

/** A holding a live position names: a ticker on an exchange, `""` for none. */
export interface SecurityHolding {
  ticker: string
  exchange: string
}

/** One holding's latest price: one unit costs `price` in `currency`, the close of `date`. */
export type SecurityPrice = HoldingPrice

/**
 * Every holding a live position names, with when it was last asked, answered or not (`null` for
 * never), the oldest attempt first and the never asked before them, so a holding that always fails
 * never holds back the others. An archived account counts, a deleted one or one of a deleted group
 * does not.
 */
export async function securitiesInUse(
  sql: postgres.Sql,
): Promise<(SecurityHolding & { attemptedAt: Date | null })[]> {
  return await sql<(SecurityHolding & { attemptedAt: Date | null })[]>`
    SELECT holdings.ticker, holdings.exchange, security_prices.attempted_at
    FROM (
      SELECT DISTINCT account_positions.ticker, COALESCE(account_positions.exchange, '') AS exchange
      FROM account_positions
      INNER JOIN accounts ON accounts.group_id = account_positions.group_id
        AND accounts.id = account_positions.account_id
      INNER JOIN groups ON groups.id = account_positions.group_id
      WHERE account_positions.deleted_at IS NULL
        AND accounts.deleted_at IS NULL
        AND groups.deleted_at IS NULL
    ) AS holdings
    LEFT JOIN security_prices ON security_prices.ticker = holdings.ticker
      AND security_prices.exchange = holdings.exchange
    ORDER BY security_prices.attempted_at ASC NULLS FIRST, holdings.ticker, holdings.exchange
  `
}

/** The stored price of a position's holding (`exchange` `null` for none), or `null` for none yet. */
export async function readSecurityPrice(
  sql: postgres.Sql,
  ticker: string,
  exchange: string | null,
): Promise<UnitPrice | null> {
  const [row] = await sql<UnitPrice[]>`
    SELECT price::text AS price, currency, to_char(price_date, 'YYYY-MM-DD') AS date
    FROM security_prices
    WHERE ticker = ${ticker} AND exchange = ${exchange ?? ``} AND price IS NOT NULL
  `
  return row ?? null
}

/**
 * The stored prices of the holdings an account's live positions name, those with a price only, by
 * ticker then exchange. Another household's holding is never in it.
 */
export async function pricesOfAccount(
  sql: postgres.Sql,
  groupId: string,
  accountId: string,
): Promise<SecurityPrice[]> {
  return await sql<SecurityPrice[]>`
    SELECT sp.ticker, sp.exchange, sp.price::text AS price, sp.currency,
      to_char(sp.price_date, 'YYYY-MM-DD') AS date
    FROM account_positions p
    INNER JOIN security_prices sp ON sp.ticker = p.ticker AND sp.exchange = COALESCE(p.exchange, '')
    WHERE p.group_id = ${groupId} AND p.account_id = ${accountId} AND p.deleted_at IS NULL
      AND sp.price IS NOT NULL
    ORDER BY sp.ticker, sp.exchange
  `
}

/**
 * Every live position of the household's live accounts (archived ones included): its quantity and
 * its holding's stored price, `null` when it has none yet. Another household's position is never
 * in it.
 */
export async function holdingsOfGroup(
  sql: postgres.Sql,
  groupId: string,
): Promise<{ quantity: string; price: UnitPrice | null }[]> {
  const rows = await sql<
    { quantity: string; price: string | null; currency: string | null; date: string | null }[]
  >`
    SELECT p.quantity::text AS quantity, sp.price::text AS price, sp.currency,
      to_char(sp.price_date, 'YYYY-MM-DD') AS date
    FROM account_positions p
    INNER JOIN accounts a ON a.id = p.account_id AND a.group_id = p.group_id
    LEFT JOIN security_prices sp ON sp.ticker = p.ticker AND sp.exchange = COALESCE(p.exchange, '')
      AND sp.price IS NOT NULL
    WHERE p.group_id = ${groupId} AND p.deleted_at IS NULL AND a.deleted_at IS NULL
  `
  return rows.map(({ quantity, price, currency, date }) => ({
    quantity,
    price: price === null ? null : { price, currency: currency!, date: date! },
  }))
}

/**
 * Stores `price` as its holding's only price and `attemptedAt` as its last attempt. A stored price
 * of a later date is kept, so a late answer never moves a price back in time, but the attempt is
 * still recorded; one of the same date is replaced. The attempt never moves back either.
 */
export async function storeSecurityPrice(
  sql: postgres.Sql,
  price: SecurityPrice,
  attemptedAt: Date,
): Promise<void> {
  // A stored date of NULL compares as unknown, so a first price always lands.
  await sql`
    INSERT INTO security_prices (ticker, exchange, price, currency, price_date, attempted_at)
    VALUES (
      ${price.ticker}, ${price.exchange}, ${price.price}::numeric, ${price.currency},
      ${price.date}::date, ${attemptedAt}
    )
    ON CONFLICT (ticker, exchange) DO UPDATE
    SET price = CASE WHEN security_prices.price_date > EXCLUDED.price_date
        THEN security_prices.price ELSE EXCLUDED.price END,
      currency = CASE WHEN security_prices.price_date > EXCLUDED.price_date
        THEN security_prices.currency ELSE EXCLUDED.currency END,
      price_date = GREATEST(security_prices.price_date, EXCLUDED.price_date),
      attempted_at = GREATEST(security_prices.attempted_at, EXCLUDED.attempted_at)
  `
}

/**
 * Records a failed call for `holding` at `attemptedAt`, as its last attempt and its last failure,
 * neither ever moving back; its stored price and date stay.
 */
export async function recordSecurityAttempt(
  sql: postgres.Sql,
  holding: SecurityHolding,
  attemptedAt: Date,
): Promise<void> {
  await sql`
    INSERT INTO security_prices (ticker, exchange, attempted_at, failed_at)
    VALUES (${holding.ticker}, ${holding.exchange}, ${attemptedAt}, ${attemptedAt})
    ON CONFLICT (ticker, exchange) DO UPDATE
    SET attempted_at = GREATEST(security_prices.attempted_at, EXCLUDED.attempted_at),
      failed_at = GREATEST(security_prices.failed_at, EXCLUDED.failed_at)
  `
}

/** How many failed holdings the admin page lists. */
const FAILED_LISTED = 20

/**
 * What the admin's Exchange rates page shows of the holdings a live position names (the joins of
 * {@link securitiesInUse}): when one was last asked, the newest close stored, and the holdings whose
 * last call failed, `failed_at` not before `attempted_at`: the newest {@link FAILED_LISTED}, and
 * how many there are in all.
 */
export async function readSecurityPriceState(
  sql: postgres.Sql,
): Promise<Omit<AdminRatesSnapshot["securities"], "calls">> {
  const [row] = await sql<{
    lastAttemptAt: Date | null
    latestDate: string | null
    failedTotal: number
    failed: { ticker: string; exchange: string; failedAt: string }[]
  }[]>`
    WITH held AS (
      SELECT sp.ticker, sp.exchange, sp.attempted_at, sp.price_date, sp.failed_at,
        sp.failed_at IS NOT NULL AND sp.failed_at >= sp.attempted_at AS failed
      FROM (
        SELECT DISTINCT account_positions.ticker, COALESCE(account_positions.exchange, '') AS exchange
        FROM account_positions
        INNER JOIN accounts ON accounts.group_id = account_positions.group_id
          AND accounts.id = account_positions.account_id
        INNER JOIN groups ON groups.id = account_positions.group_id
        WHERE account_positions.deleted_at IS NULL
          AND accounts.deleted_at IS NULL
          AND groups.deleted_at IS NULL
      ) AS holdings
      INNER JOIN security_prices sp ON sp.ticker = holdings.ticker
        AND sp.exchange = holdings.exchange
    )
    SELECT max(attempted_at) AS last_attempt_at,
      to_char(max(price_date), 'YYYY-MM-DD') AS latest_date,
      count(*) FILTER (WHERE failed)::int AS failed_total,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'ticker', newest.ticker, 'exchange', newest.exchange,
          'failedAt', to_char(newest.failed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        ) ORDER BY newest.failed_at DESC, newest.ticker, newest.exchange)
        FROM (
          SELECT ticker, exchange, failed_at FROM held WHERE failed
          ORDER BY failed_at DESC, ticker, exchange
          LIMIT ${FAILED_LISTED}
        ) AS newest
      ), '[]'::jsonb) AS failed
    FROM held
  `
  return {
    lastAttemptAt: row.lastAttemptAt?.toISOString() ?? null,
    latestDate: row.latestDate,
    failed: row.failed,
    failedTotal: row.failedTotal,
  }
}
