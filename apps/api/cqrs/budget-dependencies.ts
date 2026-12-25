import { budgetDependenciesFor } from "../features/budgets/dependencies.ts"
import { db } from "../services/db.ts"

/** The budget handlers' dependencies on the api's database connection. */
export const budgetDependencies = budgetDependenciesFor(db)

/** The overview's budgets widget reads the month through the same handler, and the names. */
export const budgetWidgetDependencies = { ...budgetDependencies, categories: db.category }
