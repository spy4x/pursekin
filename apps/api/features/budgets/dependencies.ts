import type { GroupRole } from "@domain/groups"
import type { AppDbBase } from "../../services/db-base.ts"
import type { BudgetHandlerDependencies } from "./handlers.ts"

/** The reads of the database that the budget handlers run on; `AppDbBase` has them all. */
interface BudgetDb {
  budget: BudgetHandlerDependencies["budgets"]
  group: {
    getForMember(groupId: string, userId: number): Promise<{ role: GroupRole } | null>
  }
  householdSettings: BudgetHandlerDependencies["settings"]
  transaction: Pick<AppDbBase["transaction"], "ledger" | "ledgerMonths">
  rates: Pick<AppDbBase["rates"], "lookup" | "lookupRun">
}

/**
 * What the budget handlers run on: the budgets table, the actor's role read from the group's
 * membership in Postgres (never from a cache, since it decides who may write), the household's
 * base currency, the entries' ledger, the stored rates and the clock. The api and the worker both
 * use it, each with its own connection.
 */
export function budgetDependenciesFor(db: BudgetDb): BudgetHandlerDependencies {
  return {
    budgets: db.budget,
    groups: {
      roleOf: async (groupId, userId) =>
        (await db.group.getForMember(groupId, userId))?.role ?? null,
    },
    settings: db.householdSettings,
    ledger: (groupId, currency, from, to) => db.transaction.ledger(groupId, currency, from, to),
    ledgerMonths: (groupId, currency, from, to) =>
      db.transaction.ledgerMonths(groupId, currency, from, to),
    rate: async (base, quote, date) => {
      const lookup = await db.rates.lookup(base, quote, date)
      return lookup.found ? lookup.rate : null
    },
    rateRun: (codes, quote, from, to) => db.rates.lookupRun(codes, quote, from, to),
    now: () => new Date(),
  }
}
