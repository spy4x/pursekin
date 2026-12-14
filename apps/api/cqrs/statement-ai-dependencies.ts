import {
  AI_IMPORT_COUNTS,
  PostgresAiReviewCounter,
} from "@server/money/postgres-insights-repository.ts"
import { importFile } from "@server/transactions/statement-ai-read.ts"
import type { StatementAiHandlerDependencies } from "../features/statement-ai/handlers.ts"
import { config } from "../services/config.ts"
import { sql } from "../services/db.ts"
import { log } from "../services/log.ts"
import { importDependencies } from "./import-dependencies.ts"

/**
 * What the AI statement read runs on: the import handlers' role lookup and imports, the stored
 * file, the server's AI provider from the environment (`config.ai`) and the AI read counts.
 */
export const statementAiDependencies: StatementAiHandlerDependencies = {
  roleOf: importDependencies.roleOf,
  imports: importDependencies.imports,
  file: (groupId, importId) => importFile(sql, groupId, importId),
  ai: config.ai,
  counter: new PostgresAiReviewCounter(sql, AI_IMPORT_COUNTS),
  log: (message) => log(`error: ${message}`),
  now: () => new Date(),
}
