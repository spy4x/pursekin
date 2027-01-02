import { entitlementsOf, UNLIMITED } from "@domain/billing"
import { preferencesDefinition } from "@domain/identity"
import type { InsightsHandlerDependencies } from "../features/insights/handlers.ts"
import { createBudgetMonthHandler } from "../features/budgets/handlers.ts"
import { createPlanOf } from "../features/billing/config.ts"
import { memberRole } from "@server/groups/member-role.ts"
import {
  PostgresAiReviewCounter,
  PostgresInsightsSource,
} from "@server/money/postgres-insights-repository.ts"
import { billingSetup } from "../services/billing.ts"
import { config } from "../services/config.ts"
import { db, sql } from "../services/db.ts"
import { log } from "../services/log.ts"
import { budgetDependencies } from "./budget-dependencies.ts"

const billingEnabled = billingSetup.provider !== null
const planOf = createPlanOf(db.billing, billingSetup)
const budgetMonthHandler = createBudgetMonthHandler(budgetDependencies)

/**
 * What the AI review runs on: the actor's role read from Postgres, the household's plan, its
 * settings, the server's AI provider from the environment (`config.ai`), the review counts, the
 * ledger read the overview uses and the `budget.month` handler, so its figures are the app's own.
 */
export const insightsDependencies: InsightsHandlerDependencies = {
  groups: {
    roleOf: memberRole(db.group),
  },
  entitlements: async (groupId) =>
    billingEnabled ? entitlementsOf(await planOf(groupId), true) : UNLIMITED,
  settings: db.householdSettings,
  ai: config.ai,
  counter: new PostgresAiReviewCounter(sql),
  source: new PostgresInsightsSource(sql),
  ledgerMonths: (groupId, currency, from, to) =>
    db.transaction.ledgerMonths(groupId, currency, from, to),
  budgetMonth: (query) => budgetMonthHandler(query),
  timeZoneOf: (groupId) => db.budget.timeZoneOf(groupId),
  language: async (userId) =>
    preferencesDefinition.resolve(await db.preferences.store.read(String(userId))).value.language,
  log: (message) => log(`error: ${message}`),
  now: () => new Date(),
}
