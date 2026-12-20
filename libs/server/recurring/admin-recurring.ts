/**
 * The operator area's read over repeating entries: per household, how many live rules it has, how
 * many of them are paused, how many live entries rules made, and the day of the latest rule change.
 * It reads only ids, `group_id`, whether `paused_reason`, `deleted_at` and `recurring_rule_id` are
 * null, and `updated_at`/`deleted_at`: no amount, account amount, currency, memo, schedule (`rrule`),
 * account or category leaves here, since they say what a household pays, how often and for what
 * (product.md §5). It also reads who turned a bill reminder on and for how many days
 * (`bill_reminder_settings`, the member's name and sign-in address, the household's name), never
 * what the reminder is about, and likewise who has the daily budget message on and from which hour
 * (`budget_message_settings`), never what is left to spend. Reads no environment and imports no singleton.
 *
 * A rule is live while `deleted_at` is null. An entry counts as made by a rule while its
 * `recurring_rule_id` is set and its own `deleted_at` is null: a deleted entry counts nowhere,
 * and an entry keeps counting after its rule is deleted or purged.
 *
 * @module
 */

import type postgres from "postgres"
import type { BillReminderDays } from "@domain/money"
import {
  ADMIN_BILL_REMINDER_MEMBER_LIMIT,
  ADMIN_BUDGET_MESSAGE_MEMBER_LIMIT,
  ADMIN_RECURRING_HOUSEHOLD_LIMIT,
  type AdminRecurringOverview,
} from "@domain/recurring"
import { personColumns, toPerson } from "@server/groups/admin-group-shared.ts"

/** The choices a member may make, in the order the page lists them. */
const BILL_REMINDER_DAYS: BillReminderDays[] = [0, 1, 3, 7]

/** Counts every household's repeating entries as {@link AdminRecurringOverview}. */
export async function readAdminRecurring(sql: postgres.Sql): Promise<AdminRecurringOverview> {
  const [[totals], households, reminderCounts, reminderMembers, [messageTotal], messageMembers] =
    await Promise.all([
      sql<Omit<AdminRecurringOverview, "topHouseholds" | "billReminders" | "budgetMessages">[]>`
      SELECT
        (SELECT COUNT(DISTINCT group_id)::int FROM recurring_rules WHERE deleted_at IS NULL)
          AS households,
        (SELECT COUNT(*)::int FROM recurring_rules WHERE deleted_at IS NULL) AS rules,
        (SELECT COUNT(*)::int FROM recurring_rules
          WHERE deleted_at IS NULL AND paused_reason IS NOT NULL) AS paused,
        (SELECT COUNT(*)::int FROM transactions
          WHERE recurring_rule_id IS NOT NULL AND deleted_at IS NULL) AS made
    `,
      sql<AdminRecurringOverview["topHouseholds"]>`
      SELECT
        r.group_id,
        g.name AS group_name,
        r.rules,
        r.paused,
        (
          SELECT COUNT(*)::int FROM transactions t
          WHERE t.group_id = r.group_id AND t.recurring_rule_id IS NOT NULL
            AND t.deleted_at IS NULL
        ) AS made,
        to_char(r.last_change AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS last_change_date
      FROM (
        SELECT
          group_id,
          (COUNT(*) FILTER (WHERE deleted_at IS NULL))::int AS rules,
          (COUNT(*) FILTER (WHERE deleted_at IS NULL AND paused_reason IS NOT NULL))::int
            AS paused,
          GREATEST(MAX(updated_at), MAX(deleted_at)) AS last_change
        FROM recurring_rules
        GROUP BY group_id
      ) AS r
      JOIN groups g ON g.id = r.group_id
      ORDER BY r.rules DESC, r.group_id
      LIMIT ${ADMIN_RECURRING_HOUSEHOLD_LIMIT}
    `,
      sql<{ daysBefore: BillReminderDays; members: number }[]>`
      SELECT days_before, COUNT(*)::int AS members
      FROM bill_reminder_settings
      GROUP BY days_before
    `,
      sql<
        {
          groupId: string
          groupName: string
          memberId: number
          memberName: string | null
          memberEmail: string | null
          daysBefore: BillReminderDays
          email: boolean
          updatedDate: string
        }[]
      >`
      SELECT
        b.group_id,
        g.name AS group_name,
        ${personColumns(sql, `u`, `member`)},
        b.days_before,
        b.email,
        to_char(b.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS updated_date
      FROM bill_reminder_settings b
      JOIN users u ON u.id = b.user_id
      JOIN groups g ON g.id = b.group_id
      ORDER BY b.updated_at DESC, b.group_id, b.user_id
      LIMIT ${ADMIN_BILL_REMINDER_MEMBER_LIMIT}
    `,
      sql<{ total: number }[]>`SELECT COUNT(*)::int AS total FROM budget_message_settings`,
      sql<
        {
          groupId: string
          groupName: string
          memberId: number
          memberName: string | null
          memberEmail: string | null
          hour: number
          updatedDate: string
        }[]
      >`
      SELECT
        b.group_id,
        g.name AS group_name,
        ${personColumns(sql, `u`, `member`)},
        b.hour,
        to_char(b.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS updated_date
      FROM budget_message_settings b
      JOIN users u ON u.id = b.user_id
      JOIN groups g ON g.id = b.group_id
      ORDER BY b.updated_at DESC, b.group_id, b.user_id
      LIMIT ${ADMIN_BUDGET_MESSAGE_MEMBER_LIMIT}
    `,
    ])
  return {
    households: totals.households,
    rules: totals.rules,
    paused: totals.paused,
    made: totals.made,
    topHouseholds: households.map((
      { groupId, groupName, rules, paused, made, lastChangeDate },
    ) => ({ groupId, groupName, rules, paused, made, lastChangeDate })),
    billReminders: {
      counts: BILL_REMINDER_DAYS.map((daysBefore) => ({
        daysBefore,
        members: reminderCounts.find((row) => row.daysBefore === daysBefore)?.members ?? 0,
      })),
      members: reminderMembers.map((row) => ({
        groupId: row.groupId,
        groupName: row.groupName,
        member: toPerson(row.memberId, row.memberName, row.memberEmail),
        daysBefore: row.daysBefore,
        email: row.email,
        updatedDate: row.updatedDate,
      })),
    },
    budgetMessages: {
      total: messageTotal.total,
      members: messageMembers.map((row) => ({
        groupId: row.groupId,
        groupName: row.groupName,
        member: toPerson(row.memberId, row.memberName, row.memberEmail),
        hour: row.hour,
        updatedDate: row.updatedDate,
      })),
    },
  }
}
