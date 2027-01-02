import { preferencesDefinition } from "@domain/identity"
import type { InsightsHandlerDependencies } from "../features/insights/handlers.ts"
import { createBudgetMonthHandler } from "../features/budgets/handlers.ts"
import { memberRole } from "@server/groups/member-role.ts"
import {
  PostgresAiReviewCounter,
  PostgresInsightsSource,
} from "@server/money/postgres-insights-repository.ts"
import { config } from "../services/config.ts"
import { db, sql } from "../services/db.ts"
import { log } from "../services/log.ts"
import { budgetDependencies } from "./budget-dependencies.ts"

const budgetMonthHandler = createBudgetMonthHandler(budgetDependencies)

/**
 * What the AI review runs on: the actor's role read from Postgres, the household's settings, the
 * server's AI provider from the environment (`config.ai`), the review counts, the ledger read the
 * overview uses and the `budget.month` handler, so its figures are the app's own.
 */
export const insightsDependencies: InsightsHandlerDependencies = {
  groups: {
    roleOf: memberRole(db.group),
  },
  settings: db.householdSettings,
  ai: config.ai,
  counter: new PostgresAiReviewCounter(sql),
  source: new PostgresInsightsSource(sql),
  ledgerMonths: (groupId, currency, from, to) =>
    db.transaction.ledgerMonths(groupId, currency, from, to),
  budgetMonth: (query) => budgetMonthHandler(query),
  firstEntryDate: (groupId) => db.transaction.firstDate(groupId),
  rate: async (base, quote, date) => {
    const lookup = await db.rates.lookup(base, quote, date)
    return lookup.found ? lookup.rate : null
  },
  timeZoneOf: (groupId) => db.budget.timeZoneOf(groupId),
  language: async (userId) =>
    preferencesDefinition.resolve(await db.preferences.store.read(String(userId))).value.language,
  log: (message) => log(`error: ${message}`),
  now: () => new Date(),
}
