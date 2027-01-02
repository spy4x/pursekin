-- Keep the original bank row on each entry imported from a statement so renaming, moving, or
-- editing the date or amount of an entry still recognises the row as saved before on re-import.
-- bank_account_id has no foreign key to accounts so purging a deleted account after its entries
-- were moved still works.

ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS bank_account_id UUID,
    ADD COLUMN IF NOT EXISTS bank_date DATE,
    ADD COLUMN IF NOT EXISTS bank_amount BIGINT,
    ADD COLUMN IF NOT EXISTS bank_memo VARCHAR(500);

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_bank_row_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_bank_row_check CHECK (
    (bank_account_id IS NULL) = (bank_date IS NULL)
    AND (bank_account_id IS NULL) = (bank_amount IS NULL)
    AND (bank_account_id IS NULL) = (bank_memo IS NULL)
);

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_bank_amount_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_bank_amount_check CHECK (
    bank_amount IS NULL
    OR (bank_amount <> 0 AND bank_amount BETWEEN -9007199254740991 AND 9007199254740991)
);

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_bank_memo_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_bank_memo_check CHECK (
    bank_memo IS NULL OR char_length(bank_memo) <= 500
);

UPDATE transactions
SET bank_account_id = account_id,
    bank_date = date,
    bank_amount = account_amount,
    bank_memo = memo
WHERE import_batch_id IS NOT NULL
  AND bank_account_id IS NULL
  AND EXISTS (
      SELECT 1 FROM imports
      WHERE imports.id = transactions.import_batch_id AND imports.kind = 'bank-statement'
  );

CREATE INDEX IF NOT EXISTS idx_transactions_group_bank_reference
    ON transactions (group_id, bank_reference)
    WHERE deleted_at IS NULL AND bank_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_group_bank_row
    ON transactions (group_id, bank_account_id, bank_date)
    WHERE deleted_at IS NULL AND bank_account_id IS NOT NULL;
