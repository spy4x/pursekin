/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { AccountKind } from "@domain/accounts"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { NotificationKind } from "@domain/notifications"
import { TransactionKind } from "@domain/transactions"
import type { EmailMessage } from "@spy4x/email/message"
import type { EmailSender } from "@spy4x/email/sender"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import {
  billRemindersJob,
  removeOldBillReminders,
  sendBillReminders,
} from "@server/jobs/bill-reminders.ts"
import { BILL_REMINDER_MAIL_JOB, billReminderMailJob } from "@server/jobs/bill-reminder-mail.ts"
import type { JobHandler } from "@server/jobs/jobs.ts"
import { PostgresBillReminderRepository } from "@server/money/postgres-bill-reminder-repository.ts"
import {
  createBillReminderTokens,
  turnOffBillReminderMail,
} from "@server/notifications/bill-reminder-mail.ts"
import type { SubscribersSetup } from "@server/subscribers/subscribers.ts"
import { createPushTokenStore } from "@server/push/push-token-store.ts"
import { PostgresRecurringRuleRepository } from "@server/recurring/postgres-recurring-rule-repository.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { createBillReminderRoute } from "../../apps/api/routes/bill-reminders.ts"
import { mountRoute } from "../../apps/api/_testing/mutation-requests.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The hourly bill reminders job against a real Postgres built from schema.sql (spy4x/pursekin#48).
 * Every step builds households of its own, with members nobody else uses, so a step reads only its
 * own members' notifications. Needs `DB_HOST`, `DB_USER`, `DB_PASS` and `DB_NAME` (recipe in
 * docs/handoff.md); it fails when they are missing rather than skipping.
 */

/** A rule's first occurrence is 2027-03-01, so a clock on 2027-02-26 is three days before it. */
const THREE_DAYS_BEFORE = `2027-02-26T12:00:00Z`

/** A throwaway secret for this test only. */
const SUBSCRIBERS: SubscribersSetup = {
  secret: `reminder-integration-test-secret-01234567`, // gitleaks:allow
  previousSecrets: [],
}

/** A sender that keeps what it is given, and fails while `failing` is set. */
function recordingSender() {
  const sender = {
    sent: [] as EmailMessage[],
    failing: false,
    send(message: EmailMessage) {
      if (sender.failing) return Promise.resolve({ ok: false as const, error: `refused` })
      sender.sent.push(message)
      return Promise.resolve({ ok: true as const, id: String(sender.sent.length) })
    },
  }
  return sender
}

Deno.test(`the bill reminders job against Postgres`, async (t) => {
  await withSchema(async (sql) => {
    const accounts = new PostgresAccountRepository(sql)
    const categories = new PostgresCategoryRepository(sql)
    const rules = new PostgresRecurringRuleRepository(sql, () => new Date(`2027-01-01`))
    const choices = new PostgresBillReminderRepository(sql)
    const lines: string[] = []

    /** Runs one step, then deletes every live rule, so later runs leave this step's rules alone. */
    async function step(name: string, body: () => Promise<void>) {
      await t.step(name, async () => {
        try {
          lines.length = 0
          await body()
        } finally {
          await sql`UPDATE recurring_rules SET deleted_at = CURRENT_TIMESTAMP WHERE deleted_at IS NULL`
        }
      })
    }

    /** One run at `now`; `batch` is the job's page size. */
    async function run(now: string, batch?: number) {
      return await sendBillReminders({
        sql,
        log: (line) => lines.push(line),
        now: () => new Date(now),
        batch,
      })
    }

    /**
     * A household in `timeZone` whose members have a phone each, with an account and a Rent
     * category. Its rules are rent of 1200.00 on the 1st of each month from March 2027.
     */
    async function household(timeZone = `UTC`) {
      const members = await team(sql)
      await sql`UPDATE groups SET time_zone = ${timeZone} WHERE id = ${members.groupId}`
      for (const user of [members.owner, members.editor, members.viewer, members.admin]) {
        await createPushTokenStore(sql).upsert({
          userId: user,
          deviceId: uuidV7(),
          endpoint: `https://push.example/${uuidV7()}`,
          auth: `auth`,
          p256dh: `p256dh`,
        })
      }
      const account = (await accounts.create({
        groupId: members.groupId,
        id: uuidV7(),
        name: `Main`,
        kind: AccountKind.BANK,
        currency: `EUR`,
        startingBalance: 0,
        allowance: null,
      }, members.owner)).account.id
      const category = (await categories.create({
        groupId: members.groupId,
        id: uuidV7(),
        name: `Housing`,
        kind: CategoryKind.EXPENSE,
        icon: `house` as CategoryIcon,
        color: `#c2410c`,
        parentId: null,
        allowance: null,
      }, members.owner)).category.id
      const incomeCategory = (await categories.create({
        groupId: members.groupId,
        id: uuidV7(),
        name: `Salary`,
        kind: CategoryKind.INCOME,
        icon: `house` as CategoryIcon,
        color: `#c2410c`,
        parentId: null,
        allowance: null,
      }, members.owner)).category.id
      const fields = {
        groupId: members.groupId,
        accountId: account,
        categoryId: category,
        kind: TransactionKind.EXPENSE,
        amount: 120000,
        currency: `EUR`,
        accountAmount: null,
        memo: `Rent`,
        rrule: `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=1`,
        startDate: `2027-01-01`,
        endDate: null,
        count: null,
      }
      const rule = async (more: Record<string, unknown> = {}) =>
        (await rules.create(
          { ...fields, id: uuidV7(), allowance: null, ...more } as Parameters<
            typeof rules.create
          >[0],
          members.editor,
        )).rule
      return { ...members, fields, incomeCategory, rule }
    }

    /** What a member's inbox holds, oldest first. */
    async function inbox(userId: number) {
      return await sql<{ kind: string; payload: Record<string, unknown>; link: string }[]>`
        SELECT kind, payload, link FROM notifications WHERE user_id = ${userId} ORDER BY id
      `
    }

    async function pushes(userId: number): Promise<number> {
      const [row] = await sql<{ n: number }[]>`
        SELECT count(*)::int AS n FROM push_messages WHERE user_id = ${userId}`
      return row.n
    }

    const choose = async (
      h: { groupId: string },
      user: number,
      days: 0 | 1 | 3 | 7,
      email?: boolean,
    ) => {
      expect(await choices.set(h.groupId, user, { daysBefore: days, email })).not.toBe(null)
    }

    await step(
      `sends one inbox notification and one push three days before, and nothing on a rerun`,
      async () => {
        const h = await household()
        await h.rule()
        await choose(h, h.viewer, 3)

        expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 1 })
        expect(await inbox(h.viewer)).toEqual([{
          kind: NotificationKind.BillUpcoming,
          payload: {
            groupName: `Team`,
            title: `Rent`,
            amount: 120000,
            currency: `EUR`,
            days: 3,
          },
          link: `/recurring?group=${h.groupId}`,
        }])
        expect(await pushes(h.viewer)).toBe(1)

        expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 0 })
        expect(await run(`2027-02-26T22:00:00Z`)).toEqual({ sent: 0 })
        expect(await inbox(h.viewer)).toHaveLength(1)
        expect(await pushes(h.viewer)).toBe(1)
      },
    )

    await step(`catches up once after a missed reminder day`, async () => {
      const h = await household()
      await h.rule()
      await choose(h, h.viewer, 3)

      expect(await run(`2027-02-25T12:00:00Z`)).toEqual({ sent: 0 })
      expect(await run(`2027-02-27T12:00:00Z`)).toEqual({ sent: 1 })
      expect(await run(`2027-03-01T12:00:00Z`)).toEqual({ sent: 0 })
      expect((await inbox(h.viewer)).map((row) => row.payload.days)).toEqual([2])
      expect(await pushes(h.viewer)).toBe(1)
    })

    await step(`reminds each member of late additions through the due date`, async () => {
      const h = await household()
      await choose(h, h.viewer, 3)
      await choose(h, h.editor, 7)
      await choose(h, h.owner, 3)
      await h.rule()
      expect(await run(`2027-03-01T12:00:00Z`)).toEqual({ sent: 3 })
      expect((await inbox(h.viewer))[0].payload.days).toBe(0)
      await h.rule({ memo: `Gym` })
      expect(await run(`2027-03-02T12:00:00Z`)).toEqual({ sent: 0 })
    })

    await step(`reminds once for each date in the window, without a skipped one`, async () => {
      const h = await household()
      const daily = await h.rule({
        rrule: `FREQ=DAILY;INTERVAL=1`,
        startDate: `2027-02-27`,
        endDate: `2027-03-02`,
      })
      await sql`UPDATE recurring_rules SET skipped_dates = ARRAY['2027-02-28']::date[]
        WHERE id = ${daily.id}`
      await choose(h, h.viewer, 7)

      expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 3 })
      expect((await inbox(h.viewer)).map((row) => row.payload.days)).toEqual([1, 3, 4])
    })

    await step(`follows the count left after the schedule of a counted rule changed`, async () => {
      const h = await household()
      // Weekly of 3 with two made turns monthly: 1 April is the last.
      const start = { count: 3, startDate: `2027-03-01` }
      const rule = await h.rule({ ...start, rrule: `FREQ=WEEKLY;INTERVAL=1;BYDAY=TH` })
      await sql`UPDATE recurring_rules SET made_through = '2027-03-11' WHERE id = ${rule.id}`
      await rules.update(
        { ...h.fields, ...start, id: rule.id, expectedVersion: 1 },
        h.owner,
      )
      await choose(h, h.viewer, 0)

      expect(await run(`2027-05-01T12:00:00Z`)).toEqual({ sent: 0 })
      expect(await run(`2027-04-01T12:00:00Z`)).toEqual({ sent: 1 })
    })

    await step(`reminds of a date that only the count left puts on the new schedule`, async () => {
      const h = await household()
      // Monthly of 3 with two made turns weekly: Thursday 8 April is the last.
      const start = { count: 3, startDate: `2027-03-01` }
      const rule = await h.rule(start)
      await sql`UPDATE recurring_rules SET made_through = '2027-04-01' WHERE id = ${rule.id}`
      await rules.update({
        ...h.fields,
        ...start,
        id: rule.id,
        rrule: `FREQ=WEEKLY;INTERVAL=1;BYDAY=TH`,
        expectedVersion: 1,
      }, h.owner)
      await choose(h, h.viewer, 0)

      expect(await run(`2027-04-08T12:00:00Z`)).toEqual({ sent: 1 })
    })

    await step(
      `reminds on the day itself, even when the entry for that day was made already`,
      async () => {
        const h = await household()
        const rule = await h.rule()
        await choose(h, h.owner, 0)
        // The entries job may have made today's entry by the time this job runs.
        await sql`UPDATE recurring_rules SET made_through = '2027-03-01' WHERE id = ${rule.id}`

        expect(await run(`2027-03-01T09:15:00Z`)).toEqual({ sent: 1 })
        expect((await inbox(h.owner)).map((row) => row.payload.days)).toEqual([0])
      },
    )

    await step(
      `waits for 9 in the morning of the household's time: nothing at 08:30, the reminder at 09:15`,
      async () => {
        const h = await household(`Pacific/Auckland`)
        await h.rule()
        await choose(h, h.viewer, 3)

        // 19:30 UTC on 25 February is 08:30 on the 26th in Auckland; 20:15 UTC is 09:15.
        expect(await run(`2027-02-25T19:30:00Z`)).toEqual({ sent: 0 })
        expect(await inbox(h.viewer)).toEqual([])
        expect(await run(`2027-02-25T20:15:00Z`)).toEqual({ sent: 1 })
        expect(await run(`2027-02-25T21:15:00Z`)).toEqual({ sent: 0 })
        expect(await inbox(h.viewer)).toHaveLength(1)
      },
    )

    await step(`sends nothing to a member whose account is deleted`, async () => {
      const h = await household()
      await h.rule()
      await choose(h, h.viewer, 3)
      await choose(h, h.editor, 3)
      await sql`UPDATE users SET deleted_at = now() WHERE id = ${h.viewer}`

      expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 1 })
      expect(await inbox(h.viewer)).toEqual([])
      expect(await inbox(h.editor)).toHaveLength(1)
    })

    await step(`names a rule without a memo by its category`, async () => {
      const h = await household()
      await h.rule({ memo: `` })
      await choose(h, h.editor, 1)

      await run(`2027-02-28T12:00:00Z`)

      expect((await inbox(h.editor)).map((row) => row.payload.title)).toEqual([`Housing`])
    })

    await step(
      `sends nothing for a skipped date, a paused, deleted or income rule, or a deleted household`,
      async () => {
        const skipped = await household()
        await sql`UPDATE recurring_rules SET skipped_dates = ARRAY['2027-03-01']::date[]
          WHERE id = ${(await skipped.rule()).id}`
        const paused = await household()
        await sql`UPDATE recurring_rules SET paused_reason = 1 WHERE id = ${
          (await paused.rule()).id
        }`
        const deleted = await household()
        await sql`UPDATE recurring_rules SET deleted_at = now()
          WHERE id = ${(await deleted.rule()).id}`
        const income = await household()
        await income.rule({ kind: TransactionKind.INCOME, categoryId: income.incomeCategory })
        const gone = await household()
        await gone.rule()
        await sql`UPDATE groups SET deleted_at = now() WHERE id = ${gone.groupId}`
        const off = await household()
        await off.rule()
        for (const h of [skipped, paused, deleted, income, gone]) await choose(h, h.viewer, 3)

        expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 0 })
        for (const h of [skipped, paused, deleted, income, gone, off]) {
          expect(await inbox(h.viewer)).toEqual([])
          expect(await pushes(h.viewer)).toBe(0)
        }
      },
    )

    await step(
      `sends nothing for a rule that ended before the date or ran out of occurrences`,
      async () => {
        const h = await household()
        await h.rule({ endDate: `2027-02-28` })
        await h.rule({ count: 2, startDate: `2026-12-01` })
        await choose(h, h.viewer, 3)

        expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 0 })
      },
    )

    await step(
      `reminds by the household's date: ahead of UTC it fires while UTC's date is a day short`,
      async () => {
        const auckland = await household(`Pacific/Auckland`)
        await auckland.rule()
        await choose(auckland, auckland.viewer, 3)
        const utc = await household()
        await utc.rule()
        await choose(utc, utc.viewer, 3)

        // 20:00 UTC on 25 February is 09:00 on the 26th in Auckland, three days before 1 March.
        expect(await run(`2027-02-25T20:00:00Z`)).toEqual({ sent: 1 })
        expect(await inbox(auckland.viewer)).toHaveLength(1)
        expect(await inbox(utc.viewer)).toEqual([])
      },
    )

    await step(
      `reminds other households when one household's zone is unknown, and logs it by id`,
      async () => {
        const ok = await household()
        await ok.rule()
        await choose(ok, ok.viewer, 3)
        const unknown = await household()
        await unknown.rule()
        await choose(unknown, unknown.viewer, 3)
        await sql`UPDATE groups SET time_zone = 'Nowhere/Atlantis' WHERE id = ${unknown.groupId}`

        expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 1 })

        expect(await inbox(ok.viewer)).toHaveLength(1)
        expect(await inbox(unknown.viewer)).toEqual([])
        expect(lines).toEqual([
          `bill reminders: group ${unknown.groupId} skipped for this run: its time zone is not known`,
        ])
      },
    )

    await step(
      `gives two members with different lead times a reminder each, on their day`,
      async () => {
        const h = await household()
        await h.rule()
        await choose(h, h.viewer, 3)
        await choose(h, h.editor, 1)
        await choose(h, h.admin, 7)

        await run(`2027-02-22T12:00:00Z`)
        expect((await inbox(h.admin)).map((row) => row.payload.days)).toEqual([7])
        expect(await inbox(h.viewer)).toEqual([])
        await run(THREE_DAYS_BEFORE)
        expect((await inbox(h.viewer)).map((row) => row.payload.days)).toEqual([3])
        expect(await inbox(h.editor)).toEqual([])
        await run(`2027-02-28T12:00:00Z`)
        expect((await inbox(h.editor)).map((row) => row.payload.days)).toEqual([1])
        expect(await inbox(h.owner)).toEqual([])
      },
    )

    await step(
      `reminds a member of two households in each, each with its own rules and name`,
      async () => {
        const first = await household()
        await first.rule()
        const second = await household()
        await second.rule({ memo: `Gym` })
        // The viewer of the first household also joins the second.
        await sql`INSERT INTO group_members (group_id, user_id, role)
          VALUES (${second.groupId}, ${first.viewer}, 1)`
        await choose(first, first.viewer, 3)
        await choose(second, first.viewer, 3)

        expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 2 })

        expect((await inbox(first.viewer)).map((row) => row.payload.title).sort()).toEqual([
          `Gym`,
          `Rent`,
        ])
      },
    )

    await step(`reads settings and rules page by page and still reminds every member`, async () => {
      const h = await household()
      for (const day of [`01`, `02`, `03`]) {
        await h.rule({ startDate: `2027-01-01`, rrule: `FREQ=MONTHLY;BYMONTHDAY=${day}` })
      }
      for (const user of [h.owner, h.admin, h.editor, h.viewer]) await choose(h, user, 7)

      // 2027-02-22 + 7 days is 1 March, so the rule on the 1st is due for all four members.
      expect(await run(`2027-02-22T12:00:00Z`, 1)).toEqual({ sent: 4 })
    })

    await step(`removes a member's setting with the membership, so no reminder comes`, async () => {
      const h = await household()
      await h.rule()
      await choose(h, h.viewer, 3)
      await sql`DELETE FROM group_members WHERE group_id = ${h.groupId} AND user_id = ${h.viewer}`

      const [{ n }] = await sql<{ n: number }[]>`
        SELECT count(*)::int AS n FROM bill_reminder_settings WHERE user_id = ${h.viewer}`
      expect(n).toBe(0)
      expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 0 })
    })

    await step(`never saves a choice for a user who is not a member`, async () => {
      const h = await household()
      expect(await choices.set(h.groupId, h.stranger, { daysBefore: 3 })).toBe(null)
      expect(await choices.get(h.groupId, h.stranger)).toEqual({ daysBefore: null, email: false })
      await choose(h, h.viewer, 3)
      await choose(h, h.viewer, 7)
      expect(await choices.get(h.groupId, h.viewer)).toEqual({ daysBefore: 7, email: false })
      expect(await choices.set(h.groupId, h.viewer, { daysBefore: null }))
        .toEqual({ daysBefore: null, email: false })
      expect(await choices.get(h.groupId, h.viewer)).toEqual({ daysBefore: null, email: false })
    })

    await step(`keeps the saved e-mail choice when a save leaves it out`, async () => {
      const h = await household()
      await choose(h, h.viewer, 3, true)
      expect(await choices.set(h.groupId, h.viewer, { daysBefore: 7 }))
        .toEqual({ daysBefore: 7, email: true })
      expect(await choices.get(h.groupId, h.viewer)).toEqual({ daysBefore: 7, email: true })
    })

    const sentCount = async (ruleId: string) =>
      (await sql<{ n: number }[]>`
        SELECT count(*)::int AS n FROM bill_reminders_sent WHERE rule_id = ${ruleId}`)[0].n

    await step(`removes the sent record of a rule with the rule`, async () => {
      const h = await household()
      const rule = await h.rule()
      await choose(h, h.viewer, 3)
      await run(THREE_DAYS_BEFORE)
      expect(await sentCount(rule.id)).toBe(1)

      await sql`DELETE FROM recurring_rules WHERE id = ${rule.id}`

      expect(await sentCount(rule.id)).toBe(0)
    })

    await step(
      `the nightly cleanup removes records a month past their date, and only those`,
      async () => {
        const h = await household()
        const rule = await h.rule()
        await sql`
        INSERT INTO bill_reminders_sent (user_id, rule_id, occurrence_date) VALUES
          (${h.viewer}, ${rule.id}, current_date - 31), (${h.editor}, ${rule.id}, current_date - 29)`

        expect(await removeOldBillReminders(sql)).toBe(1)

        expect(await sentCount(rule.id)).toBe(1)
      },
    )

    /** Gives `userId` a proven address, `email`; the earliest key's address comes first. */
    const prove = async (userId: number, email: string) => {
      await sql`INSERT INTO auth_email_owners (email, user_id) VALUES (${email}, ${userId})`
      await sql`
        INSERT INTO auth_keys (user_id, method, subject, email, secret, proven_at)
        VALUES (${userId}, 'password', ${email}, ${email}, 'hash', CURRENT_TIMESTAMP)
      `
    }

    /** The reminder mail jobs queued for `userId`'s sent records, as the outbox holds them. */
    const mailJobs = async (userId: number) =>
      await sql<{ aggregateId: string }[]>`
        SELECT events.aggregate_id FROM outbox_events AS events
        JOIN bill_reminders_sent AS sent ON sent.id = events.aggregate_id
        WHERE events.event_kind = ${BILL_REMINDER_MAIL_JOB} AND sent.user_id = ${userId}
      `

    const sentIds = async (userId: number) =>
      (await sql<{ id: string | null }[]>`
        SELECT id FROM bill_reminders_sent WHERE user_id = ${userId}`).map((row) => row.id)

    const sender = recordingSender()

    /** The mail job as the worker runs it, with mail and the secret on unless overridden. */
    const mailJob = (overrides: Partial<Parameters<typeof billReminderMailJob>[0]> = {}) =>
      billReminderMailJob({
        sql,
        sender: sender as unknown as EmailSender,
        brand: { webAppUrl: `https://app.example.com` },
        log: (line) => lines.push(line),
        subscribers: SUBSCRIBERS,
        now: () => new Date(THREE_DAYS_BEFORE),
        ...overrides,
      })

    /** Runs the mail job for one sent record, as the outbox does for its event. */
    const mail = async (aggregateId: string, overrides = {}) => {
      const job = mailJob(overrides)
      await job({ aggregateId } as Parameters<typeof job>[0])
    }

    /** A household with Rent due in three days whose viewer has e-mail on; its queued mail id. */
    const queued = async (email: string | null = `${uuidV7()}@example.com`) => {
      const h = await household()
      await h.rule()
      if (email) await prove(h.viewer, email)
      await choose(h, h.viewer, 3, true)
      await run(THREE_DAYS_BEFORE)
      const [job] = await mailJobs(h.viewer)
      sender.sent.length = 0
      return { h, id: job.aggregateId }
    }

    await step(
      `with e-mail on, queues one mail job for the reminder's record, and none on a rerun`,
      async () => {
        const h = await household()
        await h.rule()
        await choose(h, h.viewer, 3, true)

        expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 1 })
        const [id] = await sentIds(h.viewer)
        expect(id).not.toBe(null)
        expect(await mailJobs(h.viewer)).toEqual([{ aggregateId: id }])
        expect(await inbox(h.viewer)).toHaveLength(1)
        expect(await pushes(h.viewer)).toBe(1)

        // Every mail job in the schema, so a job queued for no record would count as well.
        const everyMailJob = async () =>
          (await sql`SELECT 1 FROM outbox_events WHERE event_kind = ${BILL_REMINDER_MAIL_JOB}`)
            .length
        const before = await everyMailJob()
        expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 0 })
        expect(await everyMailJob()).toBe(before)
      },
    )

    await step(
      `with e-mail off, queues no mail, and the inbox and push go out as before`,
      async () => {
        const h = await household()
        await h.rule()
        await choose(h, h.viewer, 3)

        expect(await run(THREE_DAYS_BEFORE)).toEqual({ sent: 1 })
        expect(await sentIds(h.viewer)).toEqual([null])
        expect(await mailJobs(h.viewer)).toEqual([])
        expect(await inbox(h.viewer)).toHaveLength(1)
        expect(await pushes(h.viewer)).toBe(1)
      },
    )

    await step(`drops mail delayed past the due date`, async () => {
      const { id } = await queued()
      await mail(id, { now: () => new Date(`2027-03-02T12:00:00Z`) })
      expect(sender.sent).toEqual([])
    })

    await step(`mails the days left in the household when the mail runs`, async () => {
      const { h, id } = await queued()
      await sql`UPDATE groups SET time_zone = 'Pacific/Auckland' WHERE id = ${h.groupId}`
      await mail(id, { now: () => new Date(`2027-02-26T20:00:00Z`) })
      expect(sender.sent[0].subject).toBe(`Rent is due in 2 days`)
    })

    await step(`mails a household whose time zone only Intl knows`, async () => {
      const { h, id } = await queued()
      // Intl knows this old name; Postgres refuses it.
      await sql`UPDATE groups SET time_zone = 'US/Pacific-New' WHERE id = ${h.groupId}`
      await mail(id)
      expect(sender.sent[0].subject).toBe(`Rent is due in 3 days`)
    })

    await step(
      `mails one reminder to the first proven address, in the saved language`,
      async () => {
        const { h, id } = await queued(`first@example.com`)
        await prove(h.viewer, `second@example.com`)
        await sql`
          INSERT INTO user_preferences (user_id, value, version)
          VALUES (${h.viewer}, ${sql.json({ language: `ru` })}, 1)`

        await mail(id)

        expect(sender.sent.map((message) => [message.to, message.subject])).toEqual([
          [`first@example.com`, `Rent: оплата через 3 дня`],
        ])
        expect(sender.sent[0].text).toContain(`€`)
        expect(sender.sent[0].text).toContain(
          `https://app.example.com/recurring?group=${h.groupId}`,
        )
        expect(lines).toEqual([])
      },
    )

    await step(
      `the mail's unsubscribe link turns reminder e-mails off and leaves the inbox and push on`,
      async () => {
        const { h, id } = await queued()
        const other = await household()
        await sql`
          INSERT INTO group_members (group_id, user_id, role) VALUES (${other.groupId}, ${h.viewer}, 1)`
        await choose(other, h.viewer, 7, true)
        await mail(id)
        const link = sender.sent[0].listUnsubscribe!.url
        const app = mountRoute(
          `/bill-reminders`,
          createBillReminderRoute({
            tokens: createBillReminderTokens(SUBSCRIBERS),
            webAppUrl: `https://app.example.com`,
            tokenByIp: async (_c, next) => await next(),
            turnOff: (userId) => turnOffBillReminderMail(sql, userId),
          }),
          null,
        )

        const response = await app.request(
          `http://localhost/api/bill-reminders/unsubscribe${new URL(link).search}`,
          {
            method: `POST`,
            body: `List-Unsubscribe=One-Click`,
            headers: { "content-type": `application/x-www-form-urlencoded` },
          },
        )

        expect(response.status).toBe(200)
        expect(
          await sql`
          SELECT group_id, days_before, email FROM bill_reminder_settings
          WHERE user_id = ${h.viewer} ORDER BY days_before`,
        ).toEqual([
          { groupId: h.groupId, daysBefore: 3, email: false },
          { groupId: other.groupId, daysBefore: 7, email: false },
        ])
        // The next reminder still reaches the inbox and the phone, and queues no mail.
        await h.rule({ startDate: `2027-01-02`, rrule: `FREQ=MONTHLY;BYMONTHDAY=2` })
        expect(await run(`2027-02-27T12:00:00Z`)).toEqual({ sent: 1 })
        expect(await inbox(h.viewer)).toHaveLength(2)
        expect(await pushes(h.viewer)).toBe(2)
        expect(await mailJobs(h.viewer)).toHaveLength(1)
      },
    )

    await step(`sends nothing when e-mail was turned off after the mail was queued`, async () => {
      const { h, id } = await queued()
      await choose(h, h.viewer, 3, false)

      await mail(id)

      expect(sender.sent).toEqual([])
    })

    await step(`sends nothing when the rule was paused after the mail was queued`, async () => {
      const { h, id } = await queued()
      await sql`UPDATE recurring_rules SET paused_reason = 1 WHERE group_id = ${h.groupId}`

      await mail(id)

      expect(sender.sent).toEqual([])
    })

    await step(`sends nothing when the member left the household`, async () => {
      const { h, id } = await queued()
      await sql`DELETE FROM group_members WHERE group_id = ${h.groupId} AND user_id = ${h.viewer}`

      await mail(id)

      expect(sender.sent).toEqual([])
    })

    await step(`sends nothing to a blocked or a deleted account`, async () => {
      const blocked = await queued(`blocked@example.com`)
      const deleted = await queued(`deleted@example.com`)
      await sql`UPDATE users SET blocked_at = now() WHERE id = ${blocked.h.viewer}`
      await sql`UPDATE users SET deleted_at = now() WHERE id = ${deleted.h.viewer}`

      await mail(blocked.id)
      await mail(deleted.id)

      expect(sender.sent).toEqual([])
    })

    await step(
      `sends nothing without a proven address or a secret, and logs no address, title or amount`,
      async () => {
        const unproven = await queued(null)
        const unsigned = await queued()

        await mail(unproven.id)
        await mail(unsigned.id, { subscribers: null })
        await mail(unsigned.id, { sender: null })

        expect(sender.sent).toEqual([])
        expect(lines).toEqual([
          `warn: a bill reminder mail was not sent: its reader has no proven address`,
          `warn: a bill reminder mail was not sent: SUBSCRIBERS_SECRET is not set to sign its link`,
        ])
      },
    )

    await step(`a failed send logs and throws, so the queue retries it`, async () => {
      const { id } = await queued()
      sender.failing = true
      try {
        await expect(mail(id)).rejects.toThrow(`bill reminder mail not sent`)
      } finally {
        sender.failing = false
      }
      expect(lines).toEqual([`error: a bill reminder mail was not sent and will be retried`])
    })

    await step(`the job handler runs one pass and logs the totals, never a title`, async () => {
      const h = await household()
      await h.rule()
      await choose(h, h.viewer, 3)

      await billRemindersJob({
        sql,
        log: (line) => lines.push(line),
        now: () => new Date(THREE_DAYS_BEFORE),
      })({} as Parameters<JobHandler>[0])

      expect(lines).toEqual([`bill reminders: sent 1`])
    })
  })
})
