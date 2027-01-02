-- Remember each imported history row's original key so edits and deletions are recognised on re-import.
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS history_import_key TEXT;
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_history_import_key_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_history_import_key_check
    CHECK (history_import_key IS NULL OR char_length(history_import_key) BETWEEN 1 AND 700);
CREATE INDEX IF NOT EXISTS idx_transactions_group_history_import_key
    ON transactions (group_id, history_import_key) WHERE history_import_key IS NOT NULL;

ALTER TABLE transfers ADD COLUMN IF NOT EXISTS history_import_key TEXT;
ALTER TABLE transfers DROP CONSTRAINT IF EXISTS transfers_history_import_key_check;
ALTER TABLE transfers ADD CONSTRAINT transfers_history_import_key_check
    CHECK (history_import_key IS NULL OR char_length(history_import_key) BETWEEN 1 AND 700);
CREATE INDEX IF NOT EXISTS idx_transfers_group_history_import_key
    ON transfers (group_id, history_import_key) WHERE history_import_key IS NOT NULL;
