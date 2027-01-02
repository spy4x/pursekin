-- Ask Pursekin: household consent switch, monthly caps per household and server, and a daily count
-- for the admin dashboard that names no household.
--
-- `ai_ask` is independent of `ai_review`: the review promises descriptions are never sent, whereas
-- Ask sends matching entries (memo, category, account, tags and split parts) to answer a question.
-- `ai_ask_provider` and `ai_ask_host` record which AI preset and custom origin the household
-- consented to when turning Ask on, using the same constraints as `ai_review_provider` /
-- `ai_review_host`.

ALTER TABLE household_settings
  ADD COLUMN ai_ask BOOLEAN DEFAULT false NOT NULL,
  ADD COLUMN ai_ask_provider TEXT,
  ADD COLUMN ai_ask_host TEXT,
  ADD CONSTRAINT household_settings_ai_ask_provider_check
    CHECK (ai_ask_provider IS NULL OR length(ai_ask_provider) BETWEEN 1 AND 64),
  ADD CONSTRAINT household_settings_ai_ask_host_check
    CHECK (ai_ask_host IS NULL OR (ai_ask_provider IS NOT NULL AND length(ai_ask_host) BETWEEN 1 AND 300));

-- Monthly question count per household (`AI_ASK_PER_HOUSEHOLD_MONTH`, `AI_ASK_SERVER_MONTH`),
-- counted before the first model call and never given back. `group_id` has no foreign key so a
-- purged household's questions still count against the server cap for that month.
CREATE TABLE ai_ask_counts (
    group_id UUID NOT NULL,
    month DATE NOT NULL,
    questions INT4 DEFAULT 0 NOT NULL,
    PRIMARY KEY (group_id, month),
    CONSTRAINT ai_ask_counts_month_check CHECK (EXTRACT(DAY FROM month) = 1),
    CONSTRAINT ai_ask_counts_questions_check CHECK (questions >= 0)
);

CREATE INDEX idx_ai_ask_counts_month ON ai_ask_counts (month);

-- Daily question total across the whole server, naming no household.
CREATE TABLE ai_ask_daily (
    day DATE PRIMARY KEY,
    questions INT4 DEFAULT 0 NOT NULL,
    CONSTRAINT ai_ask_daily_questions_check CHECK (questions >= 0)
);
