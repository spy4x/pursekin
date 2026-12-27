import type { TransactionHandlerDependencies } from "../features/transactions/handlers.ts"
import { db } from "../services/db.ts"

/**
 * What the entry handlers run on: the transactions table, the actor's role read from the group's
 * membership in Postgres (never from a cache, since it decides who may write), and the clock.
 */
export const transactionDependencies: TransactionHandlerDependencies = {
  transactions: db.transaction,
  groups: {
    roleOf: async (groupId, userId) => (await db.group.getForMember(groupId, userId))?.role ?? null,
  },
  now: () => new Date(),
}

/**
 * The ledger runs on the entries and the household's base currency; the rates come with entries.
 * The overview's money widgets and "Spending so far", one day at a time, read the same ledger.
 */
export const transactionLedgerDependencies = {
  ...transactionDependencies,
  settings: db.householdSettings,
}

/** "Where did the money go?" reads the same ledger, and the household's category names. */
export const transactionCategoryWidgetDependencies = {
  ...transactionLedgerDependencies,
  categories: db.category,
}
