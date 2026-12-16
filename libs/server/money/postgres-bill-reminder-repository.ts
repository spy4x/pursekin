import type postgres from "postgres"
import type { BillReminderDays, BillReminderRepository } from "@domain/money"
import { asPool } from "../db/as-pool.ts"

/**
 * Each member's bill reminder choice in `bill_reminder_settings`: no row is off, and a member who
 * leaves the household loses theirs with their membership row.
 */
export class PostgresBillReminderRepository implements BillReminderRepository {
  private readonly sql: postgres.Sql

  /** Takes the pool or a transaction handle; see {@link asPool}. */
  constructor(sql: postgres.Sql | postgres.TransactionSql) {
    this.sql = asPool(sql)
  }

  async get(groupId: string, userId: number): Promise<BillReminderDays | null> {
    const [row] = await this.sql<{ daysBefore: BillReminderDays }[]>`
      SELECT days_before FROM bill_reminder_settings
      WHERE group_id = ${groupId} AND user_id = ${userId}
    `
    return row?.daysBefore ?? null
  }

  /**
   * The row is written from the membership row, so a user who is not a member, or just left, writes
   * nothing. Setting the same choice again changes nothing.
   */
  async set(
    groupId: string,
    userId: number,
    daysBefore: BillReminderDays | null,
  ): Promise<boolean> {
    if (daysBefore === null) {
      await this.sql`
        DELETE FROM bill_reminder_settings WHERE group_id = ${groupId} AND user_id = ${userId}
      `
      return true
    }
    const saved = await this.sql`
      INSERT INTO bill_reminder_settings (group_id, user_id, days_before)
      SELECT group_id, user_id, ${daysBefore}::int2 FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${userId}
      ON CONFLICT (group_id, user_id)
      DO UPDATE SET days_before = EXCLUDED.days_before, updated_at = CURRENT_TIMESTAMP
      RETURNING 1
    `
    return saved.count > 0
  }
}
