import type postgres from "postgres"
import type { UnitPrice } from "@domain/positions"

/** A holding a live position names: a ticker on an exchange, `""` for none. */
export interface SecurityHolding {
  ticker: string
  exchange: string
}

/** One holding's latest price: one unit costs `price` in `currency`, the close of `date`. */
export interface SecurityPrice extends SecurityHolding, UnitPrice {}

/**
 * Every holding a live position names, with when its price was last stored (`null` for never),
 * the oldest first and the never priced before them. An archived account counts, a deleted one or
 * one of a deleted group does not.
 */
export async function securitiesInUse(
  sql: postgres.Sql,
): Promise<(SecurityHolding & { fetchedAt: Date | null })[]> {
  return await sql<(SecurityHolding & { fetchedAt: Date | null })[]>`
    SELECT holdings.ticker, holdings.exchange, security_prices.fetched_at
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
    ORDER BY security_prices.fetched_at ASC NULLS FIRST, holdings.ticker, holdings.exchange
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
    WHERE ticker = ${ticker} AND exchange = ${exchange ?? ``}
  `
  return row ?? null
}

/**
 * Stores `price` as its holding's only price, stamped `fetchedAt`. A stored price of a later date
 * is kept, so a late answer never moves a price back in time; one of the same date is replaced, so
 * its fetch time moves on.
 */
export async function storeSecurityPrice(
  sql: postgres.Sql,
  price: SecurityPrice,
  fetchedAt: Date,
): Promise<void> {
  await sql`
    INSERT INTO security_prices (ticker, exchange, price, currency, price_date, fetched_at)
    VALUES (
      ${price.ticker}, ${price.exchange}, ${price.price}::numeric, ${price.currency},
      ${price.date}::date, ${fetchedAt}
    )
    ON CONFLICT (ticker, exchange) DO UPDATE
    SET price = EXCLUDED.price, currency = EXCLUDED.currency, price_date = EXCLUDED.price_date,
      fetched_at = EXCLUDED.fetched_at
    WHERE security_prices.price_date <= EXCLUDED.price_date
  `
}
