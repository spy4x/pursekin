-- spy4x/pursekin#113: one entry shared across several categories, as a supermarket bill is food and
-- household. The entry keeps its one row, its amounts and its first category; a split adds one row
-- per category here, so the bank statement still matches the one entry.
--
-- `position` is the order the person gave, 0 first; the first part's category is the entry's own
-- `category_id`. `amount` and `account_amount` are signed like the entry's (R5) and add up to
-- the entry's two amounts: the repository shares the account amount by the largest remainder, so
-- no cent is lost (R4). Both are within plus or minus Number.MAX_SAFE_INTEGER (R1, R3). A split
-- has 2 to 20 parts and names a category once; the repository keeps the count, the sums and the
-- kind, the database the rest. `group_id` is the entry's household, kept by the repository, and
-- the key on it means a part can never name another household's category (R17). The key is
-- deferrable like the entry's own (migration 2026_12_16_0009): the move of a household's data moves
-- entries, parts and categories in separate statements. It cascades on delete, unlike the entry's:
-- a category is deleted only with its household (the repository refuses one in use), and the
-- household's delete removes categories and entries in no set order, so a part must not block it.
--
-- A delete or a restore of the entry leaves its parts; the purge of the trash removes them with
-- the entry, through the foreign key.
CREATE TABLE transaction_parts (
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    group_id UUID NOT NULL,
    position INT2 NOT NULL,
    category_id UUID NOT NULL,
    amount BIGINT NOT NULL,
    account_amount BIGINT NOT NULL,
    PRIMARY KEY (transaction_id, position),
    CONSTRAINT transaction_parts_category_unique UNIQUE (transaction_id, category_id),
    CONSTRAINT transaction_parts_category_fkey FOREIGN KEY (group_id, category_id)
        REFERENCES categories (group_id, id) ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT transaction_parts_amount_check
        CHECK (amount <> 0 AND amount BETWEEN -9007199254740991 AND 9007199254740991),
    CONSTRAINT transaction_parts_account_amount_check
        CHECK (account_amount BETWEEN -9007199254740991 AND 9007199254740991),
    CONSTRAINT transaction_parts_position_check CHECK (position BETWEEN 0 AND 19)
);

-- A category's "in use" check reads the parts that name it.
CREATE INDEX idx_transaction_parts_category ON transaction_parts (category_id);
