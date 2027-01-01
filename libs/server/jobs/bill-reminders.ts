import type postgres from "postgres"
import { NotificationKind } from "@domain/notifications"
import { isOccurrence, type RecurringRule } from "@domain/recurring"
import { TransactionKind } from "@domain/transactions"
import { addDays } from "@spy4x/time/tz"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { createNotification } from "../notifications/create-notification.ts"
import { BILL_REMINDER_MAIL_JOB } from "./bill-reminder-mail.ts"
import { enqueueJob, type JobHandler } from "./jobs.ts"
import { householdDays, type ZoneDays } from "./recurring-entries.ts"

/** The hourly job that tells members of a repeating expense due soon (docs/jobs.md). */
export const BILL_REMINDERS_JOB = `recurring.bill-reminders`

/** The hour of the household's day from which its reminders go out, never in the night. */
export const BILL_REMINDER_HOUR = 9

/** Rows one query of the job reads; the next query goes on after the last row. */
const BATCH = 200

/** Days after its date a sent record is kept, long past the longest reminder lead. */
const SENT_RETENTION_DAYS = 30

/** What the job needs. */
export interface BillRemindersDeps {
  sql: postgres.Sql
  /** Told about each household skipped and the run's total; never a title or an amount. */
  log: (line: string) => void
  /** The clock; tests pass a fixed one. */
  now?: () => Date
  /** Rows read per query, {@link BATCH} unless a test sets it. */
  batch?: number
}

interface Setting {
  groupId: string
  userId: number
  daysBefore: number
  /** Whether the member also wants the reminder by e-mail (spy4x/pursekin#421). */
  email: boolean
  groupName: string
  today: string
}

interface Bill {
  id: string
  title: string
  amount: number
  currency: string
  rrule: string
  startDate: string
  endDate: string | null
  count: number | null
  progress: RecurringRule[`progress`]
}

/** The job as the queue runs it: sends the reminders due and logs how many. */
export function billRemindersJob(deps: BillRemindersDeps): JobHandler {
  return async () => {
    const { sent } = await sendBillReminders(deps)
    deps.log(`bill reminders: sent ${sent}`)
  }
}

/**
 * For each member who chose a lead of N days, tells them of each live, unpaused expense rule of
 * the household that falls on its date today (in the household's time zone) plus N, unless that
 * date is skipped, and only once the household's local hour is {@link BILL_REMINDER_HOUR} or
 * later, so a phone is not woken at midnight; the record below keeps the later hourly runs of that
 * day from sending again. `made_through` is not read: the entries job may have made today's entry
 * already, which would silence every reminder on the day itself.
 *
 * The record of member, rule and date is written first, in the notification's transaction, and
 * the notification only when that insert wrote a row: a rerun, or a second run at the same time,
 * sends nothing twice. A member with e-mail on gets the record's `id` set and a mail job queued
 * for it in that transaction, so the mail goes out once too. Answers how many were sent.
 */
export async function sendBillReminders(deps: BillRemindersDeps): Promise<{ sent: number }> {
  const { sql, log, now = () => new Date(), batch = BATCH } = deps
  const at = now()
  const all = await householdDays(sql, at, log, `bill reminders`)
  const days: ZoneDays = { zones: [], dates: [] }
  all.zones.forEach((zone, index) => {
    const hour = Number(new Intl.DateTimeFormat(`en-US`, {
      timeZone: zone,
      hour: `2-digit`,
      hourCycle: `h23`,
    }).format(at))
    if (hour < BILL_REMINDER_HOUR) return
    days.zones.push(zone)
    days.dates.push(all.dates[index])
  })
  let sent = 0
  let after: { groupId: string; userId: number } | null = null
  while (true) {
    const settings: Setting[] = await readSettings(sql, days, after, batch)
    for (const setting of settings) {
      const target = addDays(setting.today, setting.daysBefore)
      let afterRule: string | null = null
      while (true) {
        const bills: Bill[] = await readBills(sql, setting.groupId, target, afterRule, batch)
        for (const bill of bills) {
          if (!isOccurrence(bill, target)) continue
          sent += await sendOnce(sql, setting, bill, target)
        }
        if (bills.length < batch) break
        afterRule = bills[bills.length - 1].id
      }
    }
    if (settings.length < batch) return { sent }
    after = settings[settings.length - 1]
  }
}

async function sendOnce(
  sql: postgres.Sql,
  setting: Setting,
  bill: Bill,
  target: string,
): Promise<number> {
  return await sql.begin(async (tx) => {
    const id = setting.email ? uuidV7() : null
    const inserted = await tx`
      INSERT INTO bill_reminders_sent (user_id, rule_id, occurrence_date, id)
      VALUES (${setting.userId}, ${bill.id}, ${target}, ${id})
      ON CONFLICT DO NOTHING
      RETURNING 1
    `
    if (inserted.count === 0) return 0
    await createNotification(tx, {
      userId: setting.userId,
      kind: NotificationKind.BillUpcoming,
      payload: {
        groupName: setting.groupName,
        title: bill.title,
        amount: bill.amount,
        currency: bill.currency,
        days: setting.daysBefore,
      },
      link: `/recurring?group=${setting.groupId}`,
    }, { push: true })
    if (id) await enqueueJob(tx, BILL_REMINDER_MAIL_JOB, id, { inMs: 0 })
    return 1
  })
}

/** Settings of live members of live households whose zone `days` knows, after `after`, at most `limit`. */
async function readSettings(
  sql: postgres.Sql,
  days: ZoneDays,
  after: { groupId: string; userId: number } | null,
  limit: number,
): Promise<Setting[]> {
  return await sql<Setting[]>`
    SELECT settings.group_id, settings.user_id, settings.days_before, settings.email,
      groups.name AS group_name,
      to_char(day.today, 'YYYY-MM-DD') AS today
    FROM bill_reminder_settings AS settings
    INNER JOIN groups ON groups.id = settings.group_id AND groups.deleted_at IS NULL
    INNER JOIN users ON users.id = settings.user_id AND users.deleted_at IS NULL
    INNER JOIN unnest(${days.zones}::text[], ${days.dates}::date[])
      AS day (zone, today) ON day.zone = groups.time_zone
    WHERE ${after?.groupId ?? null}::uuid IS NULL
      OR (settings.group_id, settings.user_id) > (${after?.groupId ?? null}::uuid, ${
    after?.userId ?? null
  }::int)
    ORDER BY settings.group_id, settings.user_id
    LIMIT ${limit}
  `
}

/**
 * Live, unpaused expense rules of a household that may fall on `target`: begun, not ended and not
 * skipped there, after `after` in id order, at most `limit`. The repeat itself is checked by the
 * caller. A rule's title is its memo, else its category's name.
 */
async function readBills(
  sql: postgres.Sql,
  groupId: string,
  target: string,
  after: string | null,
  limit: number,
): Promise<Bill[]> {
  const rows = await sql<(Omit<Bill, `amount`> & { amount: string })[]>`
    SELECT rules.id, COALESCE(NULLIF(rules.memo, ''), categories.name) AS title,
      rules.amount::text AS amount, rules.currency, rules.rrule,
      to_char(rules.start_date, 'YYYY-MM-DD') AS start_date,
      to_char(rules.end_date, 'YYYY-MM-DD') AS end_date, rules.count, rules.progress
    FROM recurring_rules AS rules
    INNER JOIN categories ON categories.group_id = rules.group_id AND categories.id = rules.category_id
    WHERE rules.group_id = ${groupId} AND rules.deleted_at IS NULL AND rules.paused_reason IS NULL
      AND rules.kind = ${TransactionKind.EXPENSE}
      AND rules.start_date <= ${target}::date
      AND (rules.end_date IS NULL OR rules.end_date >= ${target}::date)
      AND NOT (${target}::date = ANY(rules.skipped_dates))
      AND (${after}::uuid IS NULL OR rules.id > ${after}::uuid)
    ORDER BY rules.id
    LIMIT ${limit}
  `
  return rows.map((row) => ({ ...row, amount: Number(row.amount) }))
}

/** Removes the records of reminders for dates {@link SENT_RETENTION_DAYS} days gone; how many. */
export async function removeOldBillReminders(sql: postgres.Sql): Promise<number> {
  const removed = await sql`
    DELETE FROM bill_reminders_sent
    WHERE occurrence_date < current_date - ${SENT_RETENTION_DAYS}::int
  `
  return removed.count
}
