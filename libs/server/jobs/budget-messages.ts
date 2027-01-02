import type postgres from "postgres"
import { entitlementsOf, groupPlanId, type Plan } from "@domain/billing"
import { budgetLeft, type BudgetMonth } from "@domain/budgets"
import type { EntryRateLookup } from "@domain/transactions"
import { NotificationKind } from "@domain/notifications"
import { isoDateInTz } from "@spy4x/time/tz"
import { PostgresBillingRepository } from "../billing/postgres-billing-repository.ts"
import { createNotification } from "../notifications/create-notification.ts"
import type { JobHandler } from "./jobs.ts"

/** The hourly job that tells members what is left to spend this month (docs/jobs.md). */
export const BUDGET_MESSAGES_JOB = `budgets.daily-messages`

/** Rows one query of the job reads; the next query goes on after the last row. */
const BATCH = 200

/** Days after its date a sent key is kept, long past the one day it guards. */
const SENT_RETENTION_DAYS = 30

/** How the job reads a household's budgets: the worker builds it from the budgets handler. */
export interface BudgetReader {
  /** The household's current month as the member sees it; throws when it cannot be read. */
  readMonth: (groupId: string, userId: number) => Promise<BudgetMonth>
  rate: EntryRateLookup
}

/** What the job needs. */
export interface BudgetMessagesDeps extends BudgetReader {
  sql: postgres.Sql
  /** Whether billing is on, and the grace period: what decides if a household has budgets. */
  billing: {
    billingEnabled: boolean
    graceDays: number
    /** The plan catalog, `PLANS` unless a test passes its own. */
    plans?: readonly Plan[]
  }
  /** Told about each household skipped and the run's total; never a name or an amount. */
  log: (line: string) => void
  /** The clock; tests pass a fixed one. */
  now?: () => Date
  /** Rows read per query, {@link BATCH} unless a test sets it. */
  batch?: number
}

interface Setting {
  groupId: string
  userId: number
  groupName: string
  today: string
}

/** The household days the job knows: each zone with its local date and hour now. */
interface ZoneClock {
  zones: string[]
  dates: string[]
  hours: number[]
}

/**
 * The job as the queue runs it: sends the messages due and logs how many. Without `budgets` (the
 * worker could not build a reader) it sends nothing.
 */
export function budgetMessagesJob(
  deps: Omit<BudgetMessagesDeps, keyof BudgetReader> & { budgets: BudgetReader | null },
): JobHandler {
  return async () => {
    const { budgets, ...rest } = deps
    if (!budgets) {
      deps.log(`budget messages: off`)
      return
    }
    const { sent, skipped } = await sendBudgetMessages({ ...rest, ...budgets })
    deps.log(`budget messages: sent ${sent}, skipped ${skipped}`)
  }
}

/**
 * For each member who turned the message on, tells them what is left to spend this month in the
 * household's base currency, once a local day and only from the setting's `hour` of the household's
 * own day. A household with no budget, or whose figure cannot be told honestly (a currency left out
 * for lack of a rate, a number past the safe range), is skipped and leaves no key, so a budget set
 * later the same day still sends. A household whose month cannot be read is logged by its group id
 * and skipped, and the others go on.
 *
 * The key of member, household and local date is written first, in the notification's
 * transaction, and the notification only when that insert wrote a row: a rerun, or a second run at
 * the same time, sends nothing twice. Answers how many were sent and how many skipped.
 */
export async function sendBudgetMessages(
  deps: BudgetMessagesDeps,
): Promise<{ sent: number; skipped: number }> {
  const { sql, log, readMonth, rate, now = () => new Date(), batch = BATCH } = deps
  const at = now()
  const clock = await zoneClock(sql, at, log)
  const billing = new PostgresBillingRepository(sql)
  const hasBudgets = new Map<string, boolean>()
  let sent = 0
  let skipped = 0
  let after: { groupId: string; userId: number } | null = null
  while (true) {
    const settings: Setting[] = await readSettings(sql, clock, after, batch)
    for (const setting of settings) {
      const { groupId, userId } = setting
      if (!hasBudgets.has(groupId)) {
        const allowed = !deps.billing.billingEnabled ? true : entitlementsOf(
          await groupPlanId(billing, groupId, at, deps.billing.graceDays, deps.billing.plans),
          true,
          deps.billing.plans,
        ).features.budgets
        hasBudgets.set(groupId, allowed)
      }
      if (!hasBudgets.get(groupId)) {
        skipped++
        continue
      }
      let message: { amount: number; currency: string } | null
      try {
        const month = await readMonth(groupId, userId)
        const left = await budgetLeft(month, rate, setting.today)
        message = `skip` in left ? null : { amount: left.amount, currency: month.baseCurrency }
      } catch {
        log(`budget messages: group ${groupId} skipped for this run: its budgets were not read`)
        continue
      }
      if (message) sent += await sendOnce(sql, setting, message)
      else skipped++
    }
    if (settings.length < batch) return { sent, skipped }
    after = settings[settings.length - 1]
  }
}

/**
 * The local date and hour now of each time zone a live household with a setting has. A zone `Intl`
 * does not know is logged and left out.
 */
async function zoneClock(
  sql: postgres.Sql,
  at: Date,
  log: (line: string) => void,
): Promise<ZoneClock> {
  const rows = await sql<{ timeZone: string }[]>`
    SELECT DISTINCT groups.time_zone FROM groups
    WHERE groups.deleted_at IS NULL AND EXISTS (
      SELECT 1 FROM budget_message_settings AS settings WHERE settings.group_id = groups.id
    )
  `
  const clock: ZoneClock = { zones: [], dates: [], hours: [] }
  for (const { timeZone } of rows) {
    try {
      const hour = Number(
        new Intl.DateTimeFormat(`en-US`, { timeZone, hour: `2-digit`, hourCycle: `h23` }).format(
          at,
        ),
      )
      clock.dates.push(isoDateInTz(at, timeZone))
      clock.hours.push(hour)
      clock.zones.push(timeZone)
    } catch {
      log(`budget messages: time zone ${timeZone} is not known, skipped`)
    }
  }
  return clock
}

async function sendOnce(
  sql: postgres.Sql,
  setting: Setting,
  { amount, currency }: { amount: number; currency: string },
): Promise<number> {
  const { groupId, userId, groupName, today } = setting
  return await sql.begin(async (tx) => {
    const inserted = await tx`
      INSERT INTO budget_messages_sent (user_id, group_id, local_date)
      VALUES (${userId}, ${groupId}, ${today})
      ON CONFLICT DO NOTHING
      RETURNING 1
    `
    if (inserted.count === 0) return 0
    await createNotification(tx, {
      userId,
      kind: NotificationKind.BudgetDaily,
      payload: { groupName, amount, currency },
      link: `/budgets?group=${groupId}`,
    }, { push: true })
    return 1
  })
}

/**
 * Settings of live members of live households whose zone `clock` knows, whose hour has come and
 * who were not told yet today, after `after`, at most `limit`.
 */
async function readSettings(
  sql: postgres.Sql,
  clock: ZoneClock,
  after: { groupId: string; userId: number } | null,
  limit: number,
): Promise<Setting[]> {
  return await sql<Setting[]>`
    SELECT settings.group_id, settings.user_id, groups.name AS group_name,
      to_char(day.today, 'YYYY-MM-DD') AS today
    FROM budget_message_settings AS settings
    INNER JOIN groups ON groups.id = settings.group_id AND groups.deleted_at IS NULL
    INNER JOIN users ON users.id = settings.user_id AND users.deleted_at IS NULL
    INNER JOIN unnest(${clock.zones}::text[], ${clock.dates}::date[], ${clock.hours}::int[])
      AS day (zone, today, hour) ON day.zone = groups.time_zone AND settings.hour <= day.hour
    WHERE NOT EXISTS (
        SELECT 1 FROM budget_messages_sent AS sent
        WHERE sent.user_id = settings.user_id AND sent.group_id = settings.group_id
          AND sent.local_date = day.today
      )
      AND (${after?.groupId ?? null}::uuid IS NULL
        OR (settings.group_id, settings.user_id) > (${after?.groupId ?? null}::uuid, ${
    after?.userId ?? null
  }::int))
    ORDER BY settings.group_id, settings.user_id
    LIMIT ${limit}
  `
}

/** Removes the keys of messages {@link SENT_RETENTION_DAYS} days gone; how many. */
export async function removeOldBudgetMessages(sql: postgres.Sql): Promise<number> {
  const removed = await sql`
    DELETE FROM budget_messages_sent
    WHERE local_date < current_date - ${SENT_RETENTION_DAYS}::int
  `
  return removed.count
}
