import type postgres from "postgres"
import type { LimitKey } from "@domain/billing"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresInvitationRepository } from "@server/groups/postgres-invitation-repository.ts"
import { PostgresNoteRepository } from "@server/notes/postgres-note-repository.ts"
import { PostgresRecurringRuleRepository } from "@server/recurring/postgres-recurring-rule-repository.ts"
import { countPlanTransactions } from "@server/transactions/plan-count.ts"

/** How much of one plan limit a group uses now, read on the pool or inside a transaction. */
export type LimitCount = (
  sql: postgres.Sql | postgres.TransactionSql,
  groupId: string,
) => Promise<number>

/**
 * The count behind each plan limit (`docs/billing-plans.md`, "Add a limit or a feature"). The API's
 * entitlement gate and the imports both read it, so an upload is refused by the same number as a
 * record made by hand. A product adds its own limits here.
 */
export const LIMIT_USAGE: Readonly<Partial<Record<LimitKey, LimitCount>>> = {
  maxNotes: (sql, groupId) => new PostgresNoteRepository(sql).count(groupId),
  maxMembers: (sql, groupId) => new PostgresInvitationRepository(sql).countMembers(groupId),
  maxAccounts: (sql, groupId) => new PostgresAccountRepository(sql).count(groupId),
  maxCategories: (sql, groupId) => new PostgresCategoryRepository(sql).count(groupId),
  maxTransactions: countPlanTransactions,
  maxRecurringRules: (sql, groupId) => new PostgresRecurringRuleRepository(sql).count(groupId),
}

/** {@link LIMIT_USAGE} on one connection, as the entitlement gate takes its counts. */
export function limitUsageOf(
  sql: postgres.Sql,
): Partial<Record<LimitKey, (groupId: string) => Promise<number>>> {
  return Object.fromEntries(
    Object.entries(LIMIT_USAGE).map(([limit, count]) => [
      limit,
      (groupId: string) => count(sql, groupId),
    ]),
  )
}
