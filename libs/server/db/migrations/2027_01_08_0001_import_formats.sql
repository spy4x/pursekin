-- Statement formats: the columns a household chose for a bank's CSV layout that no built-in
-- profile reads (docs/imports.md, "The bank statement kind"). The next statement with the same
-- header reads through the saved profile without asking. `header_key` is the SHA-256, in hex, of
-- the header's cells folded by `foldHeader` from @spy4x/bank-statements and its delimiter;
-- `profile` is a `StatementProfile` of that library. One row per header per household: a later
-- save replaces the profile.
CREATE TABLE IF NOT EXISTS statement_formats (
    id UUID PRIMARY KEY,
    group_id UUID NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    header_key CHAR(64) NOT NULL,
    profile JSONB NOT NULL,
    created_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT statement_formats_group_header_key UNIQUE (group_id, header_key),
    CONSTRAINT statement_formats_header_key_check CHECK (header_key ~ '^[0-9a-f]{64}$')
);
