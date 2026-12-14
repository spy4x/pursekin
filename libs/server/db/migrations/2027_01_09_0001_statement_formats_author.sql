-- The member whose save chose a statement format last, for their data export
-- (libs/server/jobs/data-export-sections.ts). A format saved before this column stays without an
-- author and is in no one's export until a member saves its header again.
ALTER TABLE statement_formats
    ADD COLUMN IF NOT EXISTS updated_by_user_id INT4 REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_statement_formats_updated_by
    ON statement_formats (updated_by_user_id);
