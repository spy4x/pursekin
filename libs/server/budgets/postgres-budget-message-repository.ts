import type postgres from "postgres"
import type { BudgetMessage, BudgetMessageRepository } from "@domain/budgets"
import { asPool } from "../db/as-pool.ts"

const OFF: BudgetMessage = Object.freeze({ hour: null })

/**
 * Each member's daily budget message hour in `budget_message_settings`: no row is off, and a member
 * who leaves the household loses theirs with their membership row.
 */
export class PostgresBudgetMessageRepository implements BudgetMessageRepository {
  private readonly sql: postgres.Sql

  /** Takes the pool or a transaction handle; see {@link asPool}. */
  constructor(sql: postgres.Sql | postgres.TransactionSql) {
    this.sql = asPool(sql)
  }

  async get(groupId: string, userId: number): Promise<BudgetMessage> {
    const [row] = await this.sql<BudgetMessage[]>`
      SELECT hour FROM budget_message_settings
      WHERE group_id = ${groupId} AND user_id = ${userId}
    `
    return row ?? OFF
  }

  /**
   * The row is written from the membership row, so a user who is not a member, or just left, writes
   * nothing. Setting the same hour again changes nothing but `updated_at`.
   */
  async set(groupId: string, userId: number, hour: number | null): Promise<BudgetMessage | null> {
    if (hour === null) {
      await this.sql`
        DELETE FROM budget_message_settings WHERE group_id = ${groupId} AND user_id = ${userId}
      `
      return OFF
    }
    const [saved] = await this.sql<BudgetMessage[]>`
      INSERT INTO budget_message_settings (group_id, user_id, hour)
      SELECT group_id, user_id, ${hour}::int2 FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${userId}
      ON CONFLICT (group_id, user_id)
      DO UPDATE SET hour = EXCLUDED.hour, updated_at = CURRENT_TIMESTAMP
      RETURNING hour
    `
    return saved ?? null
  }
}
