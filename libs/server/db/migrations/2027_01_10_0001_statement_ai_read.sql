-- The AI read of a bank statement CSV the import cannot read (docs/imports.md, "Reading an
-- unknown format with AI"; docs/settings.md, "AI").
--
-- `statement_formats.learned_by_ai` marks a format whose columns came from the AI provider's
-- reply, which the person then confirmed by saving the import; `masked_sample` is the masked
-- sample that was sent, every letter an x and every digit a 9 but the header's column names, so
-- the format can show what left the server. Both stay false and empty for a format the person chose.
--
-- `ai_import_counts` counts the AI reads sent for each household in each calendar month (UTC),
-- for the two monthly caps (`AI_IMPORTS_PER_HOUSEHOLD_MONTH`, `AI_IMPORTS_SERVER_MONTH`). A read is
-- counted before its call to the provider and never given back, because a call that failed may
-- still be billed. The server's total for a month is the sum of its rows. `group_id` has no foreign
-- key on purpose: a household deleted for good leaves its rows behind, so its reads still count
-- against the server's cap for that month. A row holds only a group id, a month and a count.

ALTER TABLE statement_formats
    ADD COLUMN learned_by_ai BOOLEAN DEFAULT false NOT NULL,
    ADD COLUMN masked_sample TEXT,
    ADD CONSTRAINT statement_formats_masked_sample_check
        CHECK (char_length(masked_sample) <= 65536);

CREATE TABLE ai_import_counts (
    group_id UUID NOT NULL,
    month DATE NOT NULL,
    reads INT4 DEFAULT 0 NOT NULL,
    PRIMARY KEY (group_id, month),
    CONSTRAINT ai_import_counts_month_check CHECK (EXTRACT(DAY FROM month) = 1),
    CONSTRAINT ai_import_counts_reads_check CHECK (reads >= 0)
);

-- The server's total for a month sums every household's row of it.
CREATE INDEX idx_ai_import_counts_month ON ai_import_counts (month);
