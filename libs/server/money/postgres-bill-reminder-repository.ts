import type postgres from "postgres"
import type { BillReminder, BillReminderDays, BillReminderRepository } from "@domain/money"
import { asPool } from "../db/as-pool.ts"

const OFF: BillReminder = Object.freeze({ daysBefore: null, email: false })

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

  async get(groupId: string, userId: number): Promise<BillReminder> {
    const [row] = await this.sql<BillReminder[]>`
      SELECT days_before, email FROM bill_reminder_settings
      WHERE group_id = ${groupId} AND user_id = ${userId}
    `
    return row ?? OFF
  }

  /**
   * The row is written from the membership row, so a user who is not a member, or just left, writes
   * nothing. Setting the same choice again changes nothing.
   */
  async set(
    groupId: string,
    userId: number,
    { daysBefore, email }: { daysBefore: BillReminderDays | null; email?: boolean },
  ): Promise<BillReminder | null> {
    if (daysBefore === null) {
      await this.sql`
        DELETE FROM bill_reminder_settings WHERE group_id = ${groupId} AND user_id = ${userId}
      `
      return OFF
    }
    const [saved] = await this.sql<BillReminder[]>`
      INSERT INTO bill_reminder_settings (group_id, user_id, days_before, email)
      SELECT group_id, user_id, ${daysBefore}::int2, ${email ?? false} FROM group_members
      WHERE group_id = ${groupId} AND user_id = ${userId}
      ON CONFLICT (group_id, user_id)
      DO UPDATE SET days_before = EXCLUDED.days_before,
        email = CASE WHEN ${email === undefined} THEN bill_reminder_settings.email
          ELSE EXCLUDED.email END,
        updated_at = CURRENT_TIMESTAMP
      RETURNING days_before, email
    `
    return saved ?? null
  }
}
