import type { AccountHandlerDependencies } from "../features/accounts/handlers.ts"
import { holdingsOfGroup } from "@server/money/security-prices.ts"
import { db, sql } from "../services/db.ts"

/**
 * What the account handlers run on: the accounts table, and the actor's role read from the group's
 * membership in Postgres (never from a cache, since it decides who may write).
 */
export const accountDependencies: AccountHandlerDependencies = {
  accounts: db.account,
  groups: {
    roleOf: async (groupId, userId) => (await db.group.getForMember(groupId, userId))?.role ?? null,
  },
}

/**
 * The household total runs on the accounts, their positions and stored security prices, the
 * household settings and the rates tables. Today is the server's UTC date: the rate job stores
 * rates by the ECB's date, which is a UTC day too. "How much do we have?" on the overview is the
 * same read.
 */
export const accountTotalDependencies = {
  ...accountDependencies,
  settings: db.householdSettings,
  rates: db.rates,
  holdings: (groupId: string) => holdingsOfGroup(sql, groupId),
  today: () => new Date().toISOString().slice(0, 10),
}
