import type { HouseholdHandlerDependencies } from "../features/household/handlers.ts"
import { config } from "../services/config.ts"
import { memberRole } from "@server/groups/member-role.ts"
import { db } from "../services/db.ts"

/**
 * What the household handlers run on: the settings and rates tables, and the actor's role read
 * from the group's membership in Postgres (never from a cache, since it decides who may write).
 */
export const householdDependencies: HouseholdHandlerDependencies = {
  settings: db.householdSettings,
  billReminders: db.billReminders,
  budgetMessages: db.budgetMessages,
  rates: db.rates,
  groups: {
    roleOf: memberRole(db.group),
  },
  ai: config.ai,
}
