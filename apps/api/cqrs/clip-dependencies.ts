import {
  AI_CLIP_COUNTS,
  PostgresAiReviewCounter,
} from "@server/money/postgres-insights-repository.ts"
import type { ClipHandlerDependencies } from "../features/clips/handlers.ts"
import { config } from "../services/config.ts"
import { sql } from "../services/db.ts"
import { log } from "../services/log.ts"
import { insightsDependencies } from "./insights-dependencies.ts"

/**
 * What the clip read runs on: the review's role lookup and household settings (the household's AI
 * switch gates both), the server's AI provider from the environment (`config.ai`) and the clip
 * read counts.
 */
export const clipDependencies: ClipHandlerDependencies = {
  groups: insightsDependencies.groups,
  settings: insightsDependencies.settings,
  ai: config.ai,
  counter: new PostgresAiReviewCounter(sql, AI_CLIP_COUNTS),
  log: (message) => log(`error: ${message}`),
  now: () => new Date(),
}
