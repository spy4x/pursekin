import { BudgetMonthQuery } from "@domain/budgets"
import { UserMFAStatus } from "@domain/identity"
import type { BudgetReader } from "@server/jobs/budget-messages.ts"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { budgetDependenciesFor } from "../api/features/budgets/dependencies.ts"
import { createBudgetMonthHandler } from "../api/features/budgets/handlers.ts"
import type { AppDbBase } from "../api/services/db-base.ts"

/**
 * How the daily budget message reads a household's current month: by the very handler that answers
 * `budget.month` (so its figure is the Budgets screen's), as the member it is about, over the same
 * dependencies as the api (`budgetDependenciesFor`) but on the worker's own connection.
 */
export function createBudgetReader(db: AppDbBase): BudgetReader {
  const dependencies = budgetDependenciesFor(db)
  const handler = createBudgetMonthHandler(dependencies)
  return {
    rate: dependencies.rate,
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
