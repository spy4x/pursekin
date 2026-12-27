/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { type Actor, UserMFAStatus } from "@domain/identity"
import { RATE_SOURCES } from "@domain/money"
import {
  TransactionKind,
  TransactionMonthWidgetQuery,
  TransactionWidgetQuery,
} from "@domain/transactions"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  createTransactionMonthWidgetHandler,
  createTransactionWidgetHandler,
} from "../../apps/api/features/transactions/handlers.ts"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresGroupRepository } from "@server/groups/postgres-group-repository.ts"
import { PostgresRateRepository } from "@server/money/postgres-rate-repository.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * "Spending this month" against a real Postgres built from schema.sql: the chart's last point is
 * the Spending card's figure for this month to today, in a mix of currencies, each converted at
 * its day's rate; last month is run by day and compared on the same day number; a currency with
 * no rate is named and not counted; another household's rows never count. The drawing is in
 * `libs/ui/transactions/month-widgets.test.tsx`. Needs `DB_HOST`, `DB_USER`, `DB_PASS` and `DB_NAME` (recipe in
 * docs/handoff.md); it fails when they are missing rather than skipping.
 */

/** 8 December 2026 at noon UTC: the household's zone is UTC, so today is the 8th. */
const NOW = new Date("2026-12-08T12:00:00.000Z")
const SO_FAR = { from: "2026-12-01", to: "2026-12-08" }

/** Rates against the euro, as the daily fetch stores them. */
async function rates(sql: postgres.Sql, date: string, quotes: Record<string, string>) {
  await new PostgresRateRepository(sql).insert(
    Object.entries(quotes).map(([quote, rate]) => ({
      base: "EUR",
      quote,
      rate,
      date,
      source: RATE_SOURCES.ecb,
    })),
    new Date(),
    (_rate, problem) => {
      throw new Error(problem)
    },
  )
}

Deno.test(`"Spending this month" read against Postgres`, async (t) => {
  await withSchema(async (sql) => {
    const accounts = new PostgresAccountRepository(sql)
    const categories = new PostgresCategoryRepository(sql)
    const transactions = new PostgresTransactionRepository(sql)
    const groups = new PostgresGroupRepository(sql)
    const dependencies = {
      transactions,
      groups: {
        roleOf: async (group: string, user: number) =>
          (await groups.getForMember(group, user))?.role ?? null,
      },
      settings: { get: () => Promise.resolve({ baseCurrency: "EUR" }) },
      now: () => NOW,
    }
    const month = createTransactionMonthWidgetHandler(dependencies)
    const spending = createTransactionWidgetHandler(dependencies)
    // 5 November a euro is 1.10 dollars and 28,000 dong; 3 December 1.25 dollars. No baht rate.
    await rates(sql, "2026-11-05", { USD: "1.1", VND: "28000" })
    await rates(sql, "2026-12-03", { USD: "1.25" })

    /** A household in euros with a euro, a dollar, a dong and a baht account, and Food. */
    async function household() {
      const members = await team(sql)
      const account = async (currency: string) =>
        (await accounts.create({
          groupId: members.groupId,
          id: uuidV7(),
          name: currency,
          kind: AccountKind.BANK,
          currency,
          startingBalance: 0,
          allowance: null,
        }, members.owner)).account
      const food = (await categories.create({
        groupId: members.groupId,
        id: uuidV7(),
        name: "Food",
        kind: CategoryKind.EXPENSE,
        icon: "utensils" as CategoryIcon,
        color: "#c2410c",
        parentId: null,
        allowance: null,
      }, members.owner)).category
      const ids = {
        EUR: (await account("EUR")).id,
        USD: (await account("USD")).id,
        VND: (await account("VND")).id,
        THB: (await account("THB")).id,
      }
      /** An expense as the owner, or income (a refund) when `kind` says so. */
      const add = async (
        currency: keyof typeof ids,
        amount: number,
        date: string,
        kind = TransactionKind.EXPENSE,
      ) =>
        await transactions.create({
          groupId: members.groupId,
          id: uuidV7(),
          accountId: ids[currency],
          categoryId: food.id,
          kind,
          amount,
          currency,
          memo: "",
          date,
          allowance: null,
        }, members.owner)
      const actor = (userId: number): Actor => ({
        userId,
        userMfa: UserMFAStatus.NOT_CONFIGURED,
        sessionSecondFactor: SecondFactorStatus.NotRequired,
      })
      /** Both widgets' reads as the overview asks them, for any range: the chart ignores it. */
      const payload = (userId: number) => ({
        actor: actor(userId),
        groupId: members.groupId,
        ...SO_FAR,
        timeZone: "America/New_York",
      })
      return {
        ...members,
        add,
        month: (userId = members.viewer) => month(new TransactionMonthWidgetQuery(payload(userId))),
        spending: () => spending(new TransactionWidgetQuery(payload(members.viewer))),
      }
    }

    await t.step(
      "ends on the Spending card's figure for this month, in EUR, USD and VND at each day's rate",
      async () => {
        const h = await household()
        await h.add("EUR", 1200, "2026-11-05")
        await h.add("USD", 5500, "2026-11-08")
        await h.add("EUR", 3000, "2026-12-01")
        await h.add("USD", 2500, "2026-12-03")
        await h.add("VND", 2_800_000, "2026-12-08")
        await h.add("EUR", 500, "2026-12-08", TransactionKind.INCOME)

        const result = await h.month()
        const card = await h.spending()

        // 25.00 USD on the 3rd at 1.25 is 20.00 EUR; 2,800,000 VND at 28,000 is 100.00 EUR.
        expect(card.current.spending).toBe(3000 + 2000 + 10000 - 500)
        expect(result.current.at(-1)).toBe(card.current.spending)
        expect(result.days).toHaveLength(8)
        expect(result.current.slice(0, 3)).toEqual([3000, 3000, 5000])
        // 55.00 USD on the 8th of November at 1.1 is 50.00 EUR, by then 62.00 EUR in all.
        expect(result.compare).toEqual({ date: "2026-11-08", amount: 6200, wholeMonth: false })
        expect(result.previous).toHaveLength(30)
        expect(result.previous?.at(-1)).toBe(6200)
        expect(result).toMatchObject({
          currency: "EUR",
          today: "2026-12-08",
          converted: true,
          spendingRateDate: "2026-12-03",
          spendingLeftOut: [],
          tooLarge: false,
        })
      },
    )

    await t.step("names a currency with no rate and counts it as nothing", async () => {
      const h = await household()
      await h.add("EUR", 1000, "2026-12-02")
      await h.add("THB", 50000, "2026-12-04")

      const result = await h.month()

      expect(result.current.at(-1)).toBe(1000)
      expect(result.spendingLeftOut).toEqual(["THB"])
      expect(result.current.at(-1)).toBe((await h.spending()).current.spending)
    })

    await t.step(
      "draws no last month for a household whose first entry is this month",
      async () => {
        const h = await household()
        await h.add("EUR", 1000, "2026-12-02")

        expect(await h.month()).toMatchObject({ previous: null, compare: null })
      },
    )

    await t.step("never counts another household's rows", async () => {
      const h = await household()
      const other = await household()
      await h.add("EUR", 1000, "2026-12-02")
      await other.add("EUR", 99900, "2026-12-02")
      await other.add("EUR", 99900, "2026-11-02")

      expect(await h.month()).toMatchObject({ previous: null, compare: null })
      expect((await h.month()).current.at(-1)).toBe(1000)
    })

    await t.step("tells a stranger the household does not exist", async () => {
      const h = await household()
      const refusal = await h.month(h.stranger).then(() => null, (error) => error)
      expect(refusal).toMatchObject({ code: "GROUP_NOT_FOUND" })
    })
  })
})
