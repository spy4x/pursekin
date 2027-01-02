import { preferencesDefinition } from "@domain/identity"
import { memberRole } from "@server/groups/member-role.ts"
import {
  PostgresAskCounter,
  PostgresAskSearchSource,
} from "@server/money/postgres-ask-repository.ts"
import type { AskHandlerDependencies } from "../features/ask/handlers.ts"
import { config } from "../services/config.ts"
import { db, sql } from "../services/db.ts"
import { log } from "../services/log.ts"

/** Dependencies for `ask.answer` wired to Postgres and `config.ai`. */
export const askDependencies: AskHandlerDependencies = {
  groups: {
    roleOf: memberRole(db.group),
  },
  settings: db.householdSettings,
  ai: config.ai,
  counter: new PostgresAskCounter(sql),
  source: new PostgresAskSearchSource(sql),
  timeZoneOf: (groupId) => db.budget.timeZoneOf(groupId),
  language: async (userId) =>
    preferencesDefinition.resolve(await db.preferences.store.read(String(userId))).value.language,
  log: (message) => log(`error: ${message}`),
  now: () => new Date(),
}
