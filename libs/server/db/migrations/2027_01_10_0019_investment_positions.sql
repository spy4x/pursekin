-- Investment accounts (spy4x/pursekin#118): account kind 8 holds the cash at a broker like a bank
-- account and, next to it, the positions it holds: a ticker, how many units and what they cost.
--
-- `quantity` is exact decimal text on the wire (up to 12 integer and 8 fraction digits, above
-- zero), never a float. `average_cost` is per unit in the currency's smallest unit, within
-- Number.MAX_SAFE_INTEGER, or unknown (`NULL`). `exchange` is the price source's exchange name,
-- or `NULL`. One live row holds a ticker on an exchange once per account. A delete sets
-- `deleted_at` and keeps the row; an account's hard delete (the purge job) and a group's delete
-- remove its positions through the cascades.
ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_kind_check;
ALTER TABLE accounts ADD CONSTRAINT accounts_kind_check CHECK (kind BETWEEN 1 AND 8);

CREATE TABLE account_positions (
    id UUID PRIMARY KEY,
    group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    account_id UUID NOT NULL,
    ticker TEXT NOT NULL,
    exchange TEXT,
    quantity NUMERIC(20,8) NOT NULL,
    currency TEXT NOT NULL,
    average_cost BIGINT,
    version INT4 DEFAULT 1 NOT NULL,
    change_sequence BIGINT NOT NULL,
    created_by_user_id INT4 REFERENCES users(id) ON DELETE SET NULL,
    updated_by_user_id INT4 REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at TIMESTAMPTZ(3),
    CONSTRAINT account_positions_account_fkey FOREIGN KEY (group_id, account_id)
        REFERENCES accounts (group_id, id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT account_positions_ticker_check CHECK (ticker ~ '^[A-Z0-9][A-Z0-9.\-]{0,15}$'),
    CONSTRAINT account_positions_exchange_check
        CHECK (exchange ~ '^[A-Z0-9][A-Z0-9 ._\-]{0,31}$'),
    CONSTRAINT account_positions_quantity_check CHECK (quantity > 0),
    CONSTRAINT account_positions_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
    CONSTRAINT account_positions_average_cost_check
        CHECK (average_cost BETWEEN 0 AND 9007199254740991),
    CONSTRAINT account_positions_version_check CHECK (version >= 1),
    CONSTRAINT account_positions_change_sequence_check CHECK (change_sequence >= 1)
);

-- One live row per holding.
CREATE UNIQUE INDEX idx_account_positions_holding
    ON account_positions (account_id, ticker, COALESCE(exchange, '')) WHERE deleted_at IS NULL;
-- The list: an account's live positions.
CREATE INDEX idx_account_positions_account_live ON account_positions (account_id)
    WHERE deleted_at IS NULL;
CREATE INDEX idx_account_positions_group_change_sequence
    ON account_positions (group_id, change_sequence);
CREATE INDEX idx_account_positions_created_by ON account_positions (created_by_user_id);
CREATE INDEX idx_account_positions_updated_by ON account_positions (updated_by_user_id);
