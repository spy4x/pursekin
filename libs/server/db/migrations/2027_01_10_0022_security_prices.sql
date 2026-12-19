-- spy4x/pursekin#734: the latest end-of-day price of each security a live position holds, from
-- Twelve Data.
--
-- One row per holding (a ticker on an exchange), upserted by the `rates.fetch` job, never a
-- history; a later price date is never replaced by an earlier one. `ticker` and `exchange` have the
-- shapes of `account_positions`, and `exchange` is '' for a position with none, since a primary key
-- cannot hold NULL. `price` is one unit in `currency` (`NUMERIC`, so no float touches it), the
-- close of the trading day `price_date`. `fetched_at` is when the row was last stored, so the job
-- asks for a holding at most once a UTC day, oldest first.

CREATE TABLE security_prices (
    ticker TEXT NOT NULL,
    exchange TEXT NOT NULL,
    price NUMERIC NOT NULL,
    currency TEXT NOT NULL,
    price_date DATE NOT NULL,
    fetched_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    PRIMARY KEY (ticker, exchange),
    CONSTRAINT security_prices_ticker_check CHECK (ticker ~ '^[A-Z0-9][A-Z0-9.\-]{0,15}$'),
    CONSTRAINT security_prices_exchange_check
        CHECK (exchange = '' OR exchange ~ '^[A-Z0-9][A-Z0-9 ._\-]{0,31}$'),
    CONSTRAINT security_prices_price_check CHECK (price > 0),
    CONSTRAINT security_prices_currency_check CHECK (currency ~ '^[A-Z]{3}$')
);
