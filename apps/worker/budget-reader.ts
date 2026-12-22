import { BudgetMonthQuery } from "@domain/budgets"
import { UserMFAStatus } from "@domain/identity"
import type { BudgetReader } from "@server/jobs/budget-messages.ts"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { createBudgetMonthHandler } from "../api/features/budgets/handlers.ts"
import type { AppDbBase } from "../api/services/db-base.ts"

/**
 * How the daily budget message reads a household's current month: by the very handler that answers
 * `budget.month` (so its figure is the Budgets screen's), as the member it is about, over the same
 * dependencies as `apps/api/cqrs/budget-dependencies.ts` but on the worker's own connection.
 */
export function createBudgetReader(db: AppDbBase): BudgetReader {
  const rate: BudgetReader["rate"] = async (base, quote, date) => {
    const lookup = await db.rates.lookup(base, quote, date)
    return lookup.found ? lookup.rate : null
  }
  const handler = createBudgetMonthHandler({
    budgets: db.budget,
    groups: {
      roleOf: async (groupId, userId) =>
        (await db.group.getForMember(groupId, userId))?.role ?? null,
    },
    settings: db.householdSettings,
    ledger: (groupId, currency, from, to) => db.transaction.ledger(groupId, currency, from, to),
    ledgerMonths: (groupId, currency, from, to) =>
      db.transaction.ledgerMonths(groupId, currency, from, to),
    rate,
    rateRun: (codes, quote, from, to) => db.rates.lookupRun(codes, quote, from, to),
    now: () => new Date(),
  })
  return {
    rate,
    readMonth: async (groupId, userId) => {
      const actor = {
        userId,
        userMfa: UserMFAStatus.NOT_CONFIGURED,
        sessionSecondFactor: SecondFactorStatus.NotRequired,
      }
      return (await handler(new BudgetMonthQuery({ actor, groupId }))).budgets
    },
  }
}
