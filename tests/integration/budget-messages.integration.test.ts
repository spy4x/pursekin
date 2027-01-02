/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { BudgetLimitSource, BudgetMethod, type BudgetMonth, type BudgetRow } from "@domain/budgets"
import { BillingStatus, type Plan, PRO_PLAN_ID } from "@domain/billing"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { NotificationKind } from "@domain/notifications"
import { PostgresBudgetRepository } from "@server/budgets/postgres-budget-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import {
  type BudgetMessagesDeps,
  budgetMessagesJob,
  type BudgetReader,
  removeOldBudgetMessages,
  sendBudgetMessages,
} from "@server/jobs/budget-messages.ts"
import type { JobHandler } from "@server/jobs/jobs.ts"
import { createPushTokenStore } from "@server/push/push-token-store.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { createBudgetReader } from "../../apps/worker/budget-reader.ts"
import { AppDbBase } from "../../apps/api/services/db-base.ts"
import { TEST_FREE_PLAN, TEST_PRO_PLAN } from "../../libs/domain/billing/test-plans.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The hourly daily budget message job against a real Postgres built from schema.sql
 * (spy4x/pursekin#422). Every step builds households of its own, with members nobody else uses, so
 * a step reads only its own members' notifications; the settings and keys it made are removed
 * afterwards, so a step's counts are its own. Needs `DB_HOST`, `DB_USER`, `DB_PASS` and `DB_NAME`
 * (recipe in docs/handoff.md); it fails when they are missing rather than skipping.
 */

/** 10:00 UTC on a Wednesday; 17:00 the same day in Ho Chi Minh City. */
const MORNING = `2027-03-10T10:00:00Z`

/** A month of limits whose one budget has `left` to spend (negative: over), in euros. */
function limitsMonth(left: number | `none`): BudgetMonth {
  const row = {
    categoryId: uuidV7(),
    parentId: null,
    limit: left === `none` ? null : { amount: 100000, currency: `EUR` },
    source: left === `none` ? null : BudgetLimitSource.OWN,
    spending: left === `none` ? 0 : 100000 - left,
    currency: `EUR`,
    band: null,
    percent: null,
    leftOut: [],
    rateDate: null,
  } as BudgetRow
  return {
    month: `2027-03`,
    from: `2027-03-01`,
    to: `2027-03-31`,
    baseCurrency: `EUR`,
    rows: [row],
    method: BudgetMethod.LIMITS,
    methodVersion: null,
    rateDate: null,
  }
}

/** A reader that answers `month` for every household, and keeps who it was asked about. */
function fakeReader(month: () => BudgetMonth | Error = () => limitsMonth(4500)) {
  const asked: { groupId: string; userId: number }[] = []
  const reader: BudgetReader = {
    readMonth: (groupId, userId) => {
      asked.push({ groupId, userId })
      const answer = month()
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)
    },
    rate: () => Promise.resolve(null),
  }
  return { reader, asked }
}

Deno.test(`the daily budget messages job against Postgres`, async (t) => {
  await withSchema(async (sql) => {
    const lines: string[] = []

    /** Runs one step, then removes the settings and keys it made. */
    async function step(name: string, body: () => Promise<void>) {
      await t.step(name, async () => {
        try {
          lines.length = 0
          await body()
        } finally {
          await sql`DELETE FROM budget_message_settings`
          await sql`DELETE FROM budget_messages_sent`
        }
      })
    }

    /** One run at `now`; `batch` is the job's page size. */
    async function run(
      reader: BudgetReader,
      now: string,
      batch?: number,
      billing: BudgetMessagesDeps["billing"] = { billingEnabled: false, graceDays: 0 },
    ) {
      return await sendBudgetMessages({
        ...reader,
        sql,
        billing,
        log: (line) => lines.push(line),
        now: () => new Date(now),
        batch,
      })
    }

    /** A household in `timeZone`, its members with a phone each. */
    async function household(timeZone = `UTC`) {
      const members = await team(sql)
      await sql`UPDATE groups SET time_zone = ${timeZone} WHERE id = ${members.groupId}`
      for (const user of [members.owner, members.editor, members.viewer]) {
        await createPushTokenStore(sql).upsert({
          userId: user,
          deviceId: uuidV7(),
          endpoint: `https://push.example/${uuidV7()}`,
          auth: `auth`,
          p256dh: `p256dh`,
        })
      }
      return members
    }

    const choose = async (groupId: string, userId: number, hour?: number) => {
      await sql`
        INSERT INTO budget_message_settings (group_id, user_id, hour)
        VALUES (${groupId}, ${userId}, ${hour ?? 8})
      `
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

    async function keys(userId: number): Promise<{ groupId: string; localDate: string }[]> {
      return await sql<{ groupId: string; localDate: string }[]>`
        SELECT group_id, to_char(local_date, 'YYYY-MM-DD') AS local_date
        FROM budget_messages_sent WHERE user_id = ${userId}
      `
    }

    await step(`sends nothing to a member with no setting`, async () => {
      const h = await household()
      const { reader, asked } = fakeReader()
      expect(await run(reader, MORNING)).toEqual({ sent: 0, skipped: 0 })
      expect(asked).toEqual([])
      expect(await inbox(h.viewer)).toEqual([])
    })

    await step(`sends nothing before the household's local hour, and from it`, async () => {
      const h = await household(`Asia/Ho_Chi_Minh`)
      await choose(h.groupId, h.viewer, 18)
      const { reader } = fakeReader()
      // 17:00 in Ho Chi Minh City: an hour early.
      expect(await run(reader, MORNING)).toEqual({ sent: 0, skipped: 0 })
      expect(await inbox(h.viewer)).toEqual([])
      expect(await keys(h.viewer)).toEqual([])
      // 18:00 there.
      expect(await run(reader, `2027-03-10T11:00:00Z`)).toEqual({ sent: 1, skipped: 0 })
      expect(await inbox(h.viewer)).toHaveLength(1)
    })

    await step(
      `sends one budget.daily notification with a push and a key from the setting's hour`,
      async () => {
        const h = await household()
        await choose(h.groupId, h.viewer, 10)
        const { reader } = fakeReader(() => limitsMonth(4500))

        expect(await run(reader, MORNING)).toEqual({ sent: 1, skipped: 0 })
        expect(await inbox(h.viewer)).toEqual([{
          kind: NotificationKind.BudgetDaily,
          payload: { groupName: `Team`, amount: 4500, currency: `EUR` },
          link: `/budgets?group=${h.groupId}`,
        }])
        expect(await pushes(h.viewer)).toBe(1)
        expect(await keys(h.viewer)).toEqual([{ groupId: h.groupId, localDate: `2027-03-10` }])
        expect(await inbox(h.editor)).toEqual([])
      },
    )

    await step(`sends nothing more on a rerun the same local day`, async () => {
      const h = await household()
      await choose(h.groupId, h.viewer, 8)
      const { reader, asked } = fakeReader()
      await run(reader, MORNING)
      asked.length = 0

      expect(await run(reader, `2027-03-10T15:00:00Z`)).toEqual({ sent: 0, skipped: 0 })
      expect(asked).toEqual([])
      expect(await inbox(h.viewer)).toHaveLength(1)
      expect(await pushes(h.viewer)).toBe(1)
    })

    await step(`sends nothing twice when two runs go at once`, async () => {
      const h = await household()
      await choose(h.groupId, h.viewer, 8)
      const { reader } = fakeReader()

      const sent = await Promise.all([run(reader, MORNING), run(reader, MORNING)])

      expect(sent.map((result) => result.sent).sort()).toEqual([0, 1])
      expect(await inbox(h.viewer)).toHaveLength(1)
      expect(await pushes(h.viewer)).toBe(1)
    })

    await step(`sends one more the next local day`, async () => {
      const h = await household()
      await choose(h.groupId, h.viewer, 8)
      const { reader } = fakeReader()
      await run(reader, MORNING)

      expect(await run(reader, `2027-03-11T09:00:00Z`)).toEqual({ sent: 1, skipped: 0 })
      expect(await inbox(h.viewer)).toHaveLength(2)
      expect((await keys(h.viewer)).map((key) => key.localDate).sort()).toEqual([
        `2027-03-10`,
        `2027-03-11`,
      ])
    })

    await step(`counts the day of the household's own zone, not UTC's`, async () => {
      const h = await household(`Asia/Ho_Chi_Minh`)
      await choose(h.groupId, h.viewer, 3)
      const { reader } = fakeReader()

      // 20:00 UTC on the 10th is 03:00 on the 11th in Ho Chi Minh City.
      await run(reader, `2027-03-10T20:00:00Z`)

      expect(await keys(h.viewer)).toEqual([{ groupId: h.groupId, localDate: `2027-03-11` }])
    })

    await step(
      `sends nothing and writes no key when there is no honest figure, so a budget set later sends`,
      async () => {
        const h = await household()
        await choose(h.groupId, h.viewer, 8)
        const noBudget = limitsMonth(`none`)
        const leftOut = limitsMonth(100)
        leftOut.rows[0].leftOut = [`THB`]
        const tooLarge = limitsMonth(100)
        tooLarge.rows[0].spending = null
        let answer = noBudget
        const { reader } = fakeReader(() => answer)

        for (answer of [noBudget, leftOut, tooLarge]) {
          expect(await run(reader, MORNING)).toEqual({ sent: 0, skipped: 1 })
          expect(await inbox(h.viewer)).toEqual([])
          expect(await keys(h.viewer)).toEqual([])
        }
        expect(lines).toEqual([])

        answer = limitsMonth(100)
        expect(await run(reader, `2027-03-10T14:00:00Z`)).toEqual({ sent: 1, skipped: 0 })
      },
    )

    await step(`says over budget with a negative amount`, async () => {
      const h = await household()
      await choose(h.groupId, h.viewer, 8)

      await run(fakeReader(() => limitsMonth(-1200)).reader, MORNING)

      expect((await inbox(h.viewer))[0].payload).toEqual({
        groupName: `Team`,
        amount: -1200,
        currency: `EUR`,
      })
    })

    await step(
      `sends nothing for a deleted household, a deleted account or a removed member`,
      async () => {
        const h = await household()
        const gone = await household()
        await choose(h.groupId, h.viewer, 8)
        await choose(h.groupId, h.editor, 8)
        await choose(h.groupId, h.owner, 8)
        await choose(gone.groupId, gone.viewer, 8)
        await sql`UPDATE groups SET deleted_at = now() WHERE id = ${gone.groupId}`
        await sql`UPDATE users SET deleted_at = now() WHERE id = ${h.editor}`
        await sql`DELETE FROM group_members WHERE group_id = ${h.groupId} AND user_id = ${h.owner}`

        expect(await run(fakeReader().reader, MORNING)).toEqual({ sent: 1, skipped: 0 })

        expect(await inbox(h.viewer)).toHaveLength(1)
        for (const user of [h.editor, h.owner, gone.viewer]) {
          expect(await inbox(user)).toEqual([])
        }
      },
    )

    await step(
      `logs the group of a household whose budgets cannot be read, and still sends the others`,
      async () => {
        const broken = await household()
        const fine = await household()
        await choose(broken.groupId, broken.viewer, 8)
        await choose(fine.groupId, fine.viewer, 8)
        const reader: BudgetReader = {
          rate: () => Promise.resolve(null),
          readMonth: (groupId) =>
            groupId === broken.groupId
              ? Promise.reject(new Error(`secret amount 99999 of Team`))
              : Promise.resolve(limitsMonth(4500)),
        }

        expect(await run(reader, MORNING)).toEqual({ sent: 1, skipped: 0 })

        expect(await inbox(broken.viewer)).toEqual([])
        expect(await inbox(fine.viewer)).toHaveLength(1)
        expect(lines).toEqual([
          `budget messages: group ${broken.groupId} skipped for this run: its budgets were not read`,
        ])
      },
    )

    await step(`sends one message to each household of a member in two`, async () => {
      const h = await household()
      const [{ groupId: home }] = await sql<{ groupId: string }[]>`
        SELECT group_id FROM group_members WHERE user_id = ${h.owner} AND group_id <> ${h.groupId}
        ORDER BY group_id LIMIT 1
      `
      await choose(h.groupId, h.owner, 8)
      await choose(home, h.owner, 8)

      expect(await run(fakeReader().reader, MORNING)).toEqual({ sent: 2, skipped: 0 })

      expect((await inbox(h.owner)).map((row) => row.payload.groupName).sort()).toEqual([
        `Home`,
        `Team`,
      ])
    })

    await step(`reads settings page by page and still messages every member`, async () => {
      const h = await household()
      for (const user of [h.owner, h.editor, h.viewer]) await choose(h.groupId, user, 8)

      expect(await run(fakeReader().reader, MORNING, 1)).toEqual({ sent: 3, skipped: 0 })
    })

    await step(`logs a household whose time zone is not known and skips it`, async () => {
      const bad = await household()
      const fine = await household()
      await choose(bad.groupId, bad.viewer, 0)
      await choose(fine.groupId, fine.viewer, 0)
      await sql`UPDATE groups SET time_zone = ${`Mars/Olympus`} WHERE id = ${bad.groupId}`

      expect(await run(fakeReader().reader, MORNING)).toEqual({ sent: 1, skipped: 0 })

      expect(await inbox(bad.viewer)).toEqual([])
      expect(await inbox(fine.viewer)).toHaveLength(1)
      expect(lines).toEqual([`budget messages: time zone Mars/Olympus is not known, skipped`])
    })

    await step(`reads the month through the real handler, with a real limit`, async () => {
      const h = await household()
      const category = (await new PostgresCategoryRepository(sql).create({
        groupId: h.groupId,
        id: uuidV7(),
        name: `Food`,
        kind: CategoryKind.EXPENSE,
        icon: `utensils` as CategoryIcon,
        color: `#c2410c`,
        parentId: null,
        allowance: null,
      }, h.owner)).category.id
      const month = new Date().toISOString().slice(0, 7)
      await new PostgresBudgetRepository(sql).set({
        groupId: h.groupId,
        categoryId: category,
        month,
        amount: 50000,
        currency: `EUR`,
        expectedVersion: null,
      }, h.owner)
      await choose(h.groupId, h.viewer, 0)

      const reader = createBudgetReader(new AppDbBase({ sql }))
      expect(await run(reader, new Date().toISOString())).toEqual({ sent: 1, skipped: 0 })

      expect((await inbox(h.viewer))[0].payload).toEqual({
        groupName: `Team`,
        amount: 50000,
        currency: `EUR`,
      })
    })

    await step(`the job handler logs the totals, and says it is off with no budgets`, async () => {
      const h = await household()
      await choose(h.groupId, h.viewer, 8)
      const deps = {
        sql,
        billing: { billingEnabled: false, graceDays: 0 },
        log: (line: string) => lines.push(line),
        now: () => new Date(MORNING),
      }

      await budgetMessagesJob({ ...deps, budgets: null })({} as Parameters<JobHandler>[0])
      expect(lines).toEqual([`budget messages: off`])
      expect(await inbox(h.viewer)).toEqual([])

      lines.length = 0
      await budgetMessagesJob({ ...deps, budgets: fakeReader().reader })(
        {} as Parameters<JobHandler>[0],
      )
      expect(lines).toEqual([`budget messages: sent 1, skipped 0`])
    })

    await step(`removes keys older than 30 days and keeps the newer ones`, async () => {
      const h = await household()
      await sql`
        INSERT INTO budget_messages_sent (user_id, group_id, local_date)
        VALUES (${h.viewer}, ${h.groupId}, current_date - 31),
               (${h.viewer}, ${h.groupId}, current_date - 29),
               (${h.viewer}, ${h.groupId}, current_date)
      `

      expect(await removeOldBudgetMessages(sql)).toBe(1)

      expect(await keys(h.viewer)).toHaveLength(2)
    })

    await step(`removes the keys and the setting with the member`, async () => {
      const h = await household()
      await choose(h.groupId, h.onlyHere, 8)
      await run(fakeReader().reader, MORNING)
      expect(await keys(h.onlyHere)).toHaveLength(1)

      await sql`DELETE FROM users WHERE id = ${h.onlyHere}`

      expect(await keys(h.onlyHere)).toEqual([])
      expect(await sql`SELECT 1 FROM budget_message_settings WHERE user_id = ${h.onlyHere}`)
        .toHaveLength(0)
    })

    await step(
      `skips a free household without writing a key or calling readMonth, then sends once paid`,
      async () => {
        const budgetPlans: readonly Plan[] = [
          {
            ...TEST_FREE_PLAN,
            entitlements: {
              ...TEST_FREE_PLAN.entitlements,
              features: { ...TEST_FREE_PLAN.entitlements.features, budgets: false },
            },
          },
          {
            ...TEST_PRO_PLAN,
            entitlements: {
              ...TEST_PRO_PLAN.entitlements,
              features: { ...TEST_PRO_PLAN.entitlements.features, budgets: true },
            },
          },
        ]
        const h = await household()
        await choose(h.groupId, h.viewer, 8)
        const billing = { billingEnabled: true, graceDays: 0, plans: budgetPlans }
        const { reader, asked } = fakeReader()

        expect(await run(reader, MORNING, undefined, billing)).toEqual({ sent: 0, skipped: 1 })
        expect(asked).toEqual([])
        expect(await keys(h.viewer)).toEqual([])
        expect(await inbox(h.viewer)).toEqual([])

        await sql`
          INSERT INTO subscriptions (
            group_id, provider_subscription_id, plan_id, status, current_period_end,
            provider_event_at, provider_event_rank, ever_active
          ) VALUES (
            ${h.groupId}, 'sub_budget', ${PRO_PLAN_ID}, ${BillingStatus.Active},
            '2027-04-01T00:00:00Z', '2027-03-01T00:00:00Z', 1, true
          )
        `
        expect(await run(reader, MORNING, undefined, billing)).toEqual({ sent: 1, skipped: 0 })
        expect(asked).toEqual([{ groupId: h.groupId, userId: h.viewer }])
        expect(await inbox(h.viewer)).toHaveLength(1)
      },
    )

    await step(`sends to a gifted household with billing on, and when billing is off`, async () => {
      const budgetPlans: readonly Plan[] = [
        {
          ...TEST_FREE_PLAN,
          entitlements: {
            ...TEST_FREE_PLAN.entitlements,
            features: { ...TEST_FREE_PLAN.entitlements.features, budgets: false },
          },
        },
        {
          ...TEST_PRO_PLAN,
          entitlements: {
            ...TEST_PRO_PLAN.entitlements,
            features: { ...TEST_PRO_PLAN.entitlements.features, budgets: true },
          },
        },
      ]
      const gifted = await household()
      await choose(gifted.groupId, gifted.viewer, 8)
      await sql`
        INSERT INTO billing_gifts (id, group_id, plan_id, reason, given_by, given_at, ends_at)
        VALUES (${uuidV7()}, ${gifted.groupId}, ${PRO_PLAN_ID}, 'family', ${gifted.owner}, '2027-03-01T00:00:00Z', NULL)
      `
      const off = await household()
      await choose(off.groupId, off.viewer, 8)

      expect(
        await run(fakeReader().reader, MORNING, undefined, {
          billingEnabled: true,
          graceDays: 0,
          plans: budgetPlans,
        }),
      ).toEqual({ sent: 1, skipped: 1 })
      expect(await inbox(gifted.viewer)).toHaveLength(1)
      expect(await inbox(off.viewer)).toEqual([])

      expect(
        await run(fakeReader().reader, MORNING, undefined, {
          billingEnabled: false,
          graceDays: 0,
          plans: budgetPlans,
        }),
      ).toEqual({ sent: 1, skipped: 0 })
      expect(await inbox(off.viewer)).toHaveLength(1)
    })
  })
})
