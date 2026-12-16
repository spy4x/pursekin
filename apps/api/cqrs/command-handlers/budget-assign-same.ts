import { BudgetAssignSameCommand } from "@domain/budgets"
import type { CommandHandler } from "@spy4x/platform/cqrs"
import { createBudgetAssignSameHandler } from "../../features/budgets/handlers.ts"
import { budgetDependencies } from "../budget-dependencies.ts"

export const budgetAssignSameHandler: CommandHandler<BudgetAssignSameCommand> =
  createBudgetAssignSameHandler(budgetDependencies)
