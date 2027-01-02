import type postgres from "postgres"
import type { EmailSender } from "@spy4x/email/sender"
import { parseIsoDate } from "@spy4x/time/date"
import { isoDateInTz } from "@spy4x/time/tz"
import { billReminderMail } from "../mail/bill-reminder-mail.ts"
import type { MailBrand } from "../mail/mail.ts"
import { readMailReader } from "../mail/reader.ts"
import {
  billReminderUnsubscribeLink,
  createBillReminderTokens,
} from "../notifications/bill-reminder-mail.ts"
import type { SubscribersSetup } from "../subscribers/subscribers.ts"
import type { JobHandler } from "./jobs.ts"

/** The job that mails one bill reminder. Its aggregate id is a `bill_reminders_sent` row's `id`. */
export const BILL_REMINDER_MAIL_JOB = `recurring.bill-reminder-mail`

/** What the reminder mail job needs. */
export interface BillReminderMailDeps {
  sql: postgres.Sql
  /** `null` when mail is off: nothing is sent. */
  sender: EmailSender | null
  brand: MailBrand
  /** Told when a reminder mail cannot be sent; never gets an address, a title or an amount. */
  log: (line: string) => void
  /** Signs the unsubscribe link; `null` without `SUBSCRIBERS_SECRET`: nothing is sent. */
  subscribers: SubscribersSetup | null
  /** The clock; tests pass a fixed one. */
  now?: () => Date
}

interface ReminderRow extends postgres.Row {
  userId: number
  groupId: string
  groupName: string
  title: string
  amount: string
  currency: string
  date: string
  timeZone: string
  email: string | null
}

/**
 * Mails the reminder the job names to its reader's first proven address, in their saved language
 * (spy4x/pursekin#421). It reads everything again by the sent record's id, so a rule deleted or
 * paused, a member gone, e-mail turned off in that group, or an account deleted or blocked since
 * the reminder was queued sends nothing. The days left count from the household's date when the job
 * runs, worked out here because Postgres refuses some time zones the app accepts; a bill already
 * past its date sends nothing. Mail off, no proven address and no secret to sign the unsubscribe
 * link with send nothing either. A failed send throws, so the job is retried.
 */
export function billReminderMailJob(deps: BillReminderMailDeps): JobHandler {
  const { sql, log, now = () => new Date() } = deps
  return async (event) => {
    const [row] = await sql<ReminderRow[]>`
      SELECT sent.user_id, groups.id AS group_id, groups.name AS group_name,
        COALESCE(NULLIF(rules.memo, ''), categories.name) AS title,
        rules.amount::text AS amount, rules.currency, groups.time_zone,
        to_char(sent.occurrence_date, 'YYYY-MM-DD') AS date, (
          SELECT auth_keys.proven_email FROM auth_keys
          WHERE auth_keys.user_id = sent.user_id AND auth_keys.proven_email IS NOT NULL
          ORDER BY auth_keys.id
          LIMIT 1
        ) AS email
      FROM bill_reminders_sent AS sent
      JOIN recurring_rules AS rules ON rules.id = sent.rule_id AND rules.deleted_at IS NULL
        AND rules.paused_reason IS NULL
      JOIN categories ON categories.group_id = rules.group_id AND categories.id = rules.category_id
      JOIN groups ON groups.id = rules.group_id AND groups.deleted_at IS NULL
      JOIN bill_reminder_settings AS settings ON settings.group_id = rules.group_id
        AND settings.user_id = sent.user_id AND settings.email
      JOIN users ON users.id = sent.user_id
        AND users.deleted_at IS NULL AND users.blocked_at IS NULL
      WHERE sent.id = ${event.aggregateId}
    `
    if (!row || !deps.sender) return
    const days = (parseIsoDate(row.date) - parseIsoDate(isoDateInTz(now(), row.timeZone))) /
      86_400_000
    if (days < 0) return
    if (!row.email) {
      return log(`warn: a bill reminder mail was not sent: its reader has no proven address`)
    }
    if (!deps.subscribers) {
      return log(
        `warn: a bill reminder mail was not sent: SUBSCRIBERS_SECRET is not set to sign its link`,
      )
    }
    const token = await createBillReminderTokens(deps.subscribers).sign(row.userId)
    const result = await deps.sender.send(billReminderMail(deps.brand, {
      to: row.email,
      title: row.title,
      groupId: row.groupId,
      groupName: row.groupName,
      amount: Number(row.amount),
      currency: row.currency,
      days,
      unsubscribeLink: billReminderUnsubscribeLink(deps.brand.webAppUrl, token),
      reader: await readMailReader(sql, row.userId),
    }))
    if (!result.ok) {
      log(`error: a bill reminder mail was not sent and will be retried`)
      throw new Error(`bill reminder mail not sent`)
    }
  }
}
