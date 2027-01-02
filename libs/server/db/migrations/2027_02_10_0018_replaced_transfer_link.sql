-- Link each statement transfer and the original transaction it replaced, so restoring the original
-- cannot double the balance while the transfer is live, nightly cleanup keeps the original while
-- undo may still need it, and undo refuses rather than losing the original silently.
--
-- `transactions.replaced_by_transfer_id` references `transfers(id)` with ON DELETE SET NULL so
-- deleting the transfer row never blocks cleanup. `transfers.replaced_transaction_id` carries no
-- foreign key so a hard-deleted original still makes undo refuse instead of silently dropping the
-- replaced side.
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS replaced_by_transfer_id UUID;
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_replaced_by_transfer_fkey;
ALTER TABLE transactions ADD CONSTRAINT transactions_replaced_by_transfer_fkey
    FOREIGN KEY (replaced_by_transfer_id) REFERENCES transfers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_transactions_replaced_by_transfer
    ON transactions (replaced_by_transfer_id) WHERE replaced_by_transfer_id IS NOT NULL;

ALTER TABLE transfers ADD COLUMN IF NOT EXISTS replaced_transaction_id UUID;
CREATE INDEX IF NOT EXISTS idx_transfers_replaced_transaction
    ON transfers (replaced_transaction_id) WHERE replaced_transaction_id IS NOT NULL;
