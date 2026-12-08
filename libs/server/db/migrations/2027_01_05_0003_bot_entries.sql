-- Each entry the Telegram bot saved, counted for the operators' entries page (spy4x/pursekin#489).
--
-- `id` is the new transaction's or transfer's id, which the bot also sends as the idempotency key,
-- so a second Save of the same talk inserts nothing (`ON CONFLICT DO NOTHING`). `kind` is 1 expense,
-- 2 income, 3 transfer. No amount, account, category, household or person. No foreign key: the
-- row is a count of bot use, so it stays when the entry is deleted or purged.

CREATE TABLE bot_entries (
    id UUID PRIMARY KEY,
    kind INT2 NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT bot_entries_kind_check CHECK (kind BETWEEN 1 AND 3)
);

-- The operators' chart reads the last days by time.
CREATE INDEX idx_bot_entries_created_at ON bot_entries (created_at);
