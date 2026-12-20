-- The AI read of a purchase from page text (docs/token-api.md, "Read a purchase from a page";
-- docs/settings.md, "AI").
--
-- `ai_clip_counts` counts the purchase reads sent for each household in each calendar month (UTC),
-- for the two monthly caps (`AI_CLIPS_PER_HOUSEHOLD_MONTH`, `AI_CLIPS_SERVER_MONTH`), kept like
-- `ai_import_counts`: a read is counted before its call to the provider and never given back,
-- because a call that failed may still be billed. `group_id` has no foreign key on purpose: a
-- household deleted for good leaves its rows behind, so its reads still count against the server's
-- cap for that month. A row holds only a group id, a month and a count, never the page's text.

CREATE TABLE ai_clip_counts (
    group_id UUID NOT NULL,
    month DATE NOT NULL,
    reads INT4 DEFAULT 0 NOT NULL,
    PRIMARY KEY (group_id, month),
    CONSTRAINT ai_clip_counts_month_check CHECK (EXTRACT(DAY FROM month) = 1),
    CONSTRAINT ai_clip_counts_reads_check CHECK (reads >= 0)
);

-- The server's total for a month sums every household's row of it.
CREATE INDEX idx_ai_clip_counts_month ON ai_clip_counts (month);
