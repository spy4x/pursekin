-- Record which AI provider and custom origin a household consented to when turning AI on.
--
-- `ai_review_provider` is the preset name (`openai`, `deepseek`, `gemini`, `ollama`).
-- `ai_review_host` is the custom origin when `AI_BASE_URL` moves the preset to another origin, or
-- NULL when using the preset's default origin.
--
-- Existing rows with `ai_review = true` keep NULL here until the first read after upgrade, when the
-- server records its current provider and origin so unchanged upgrades keep AI on.

ALTER TABLE household_settings
  ADD COLUMN ai_review_provider TEXT,
  ADD COLUMN ai_review_host TEXT,
  ADD CONSTRAINT household_settings_ai_review_provider_check
    CHECK (ai_review_provider IS NULL OR length(ai_review_provider) BETWEEN 1 AND 64),
  ADD CONSTRAINT household_settings_ai_review_host_check
    CHECK (ai_review_host IS NULL OR (ai_review_provider IS NOT NULL AND length(ai_review_host) BETWEEN 1 AND 300));
