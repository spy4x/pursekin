-- spy4x/pursekin#734: the latest end-of-day price of each security a live position holds, from
-- Twelve Data.
--
-- One row per holding (a ticker on an exchange), upserted by the `rates.fetch` job, never a
-- history; a later price date is never replaced by an earlier one. `ticker` and `exchange` have the
-- shapes of `account_positions`, and `exchange` is '' for a position with none, since a primary key
-- cannot hold NULL. `price` is one unit in `currency` (`NUMERIC`, so no float touches it), the
-- close of the trading day `price_date`; the three are all null for a holding whose every call
-- failed. `attempted_at` is when the holding was last asked, answered or not, so the job asks for a
-- holding at most once a UTC day, the oldest attempt first.

CREATE TABLE security_prices (
    ticker TEXT NOT NULL,
    exchange TEXT NOT NULL,
    price NUMERIC,
    currency TEXT,
    price_date DATE,
    attempted_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    PRIMARY KEY (ticker, exchange),
    CONSTRAINT security_prices_ticker_check CHECK (ticker ~ '^[A-Z0-9][A-Z0-9.\-]{0,15}$'),
    CONSTRAINT security_prices_exchange_check
        CHECK (exchange = '' OR exchange ~ '^[A-Z0-9][A-Z0-9 ._\-]{0,31}$'),
    CONSTRAINT security_prices_price_check CHECK (price > 0),
    CONSTRAINT security_prices_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
    CONSTRAINT security_prices_priced_check CHECK (num_nulls(price, currency, price_date) IN (0, 3))
);
