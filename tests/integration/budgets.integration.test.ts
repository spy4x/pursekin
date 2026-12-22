/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import {
  BudgetBand,
  BudgetBoundError,
  BudgetError,
  BudgetLimitSource,
  BudgetMethod,
  BudgetMonthQuery,
  type BudgetMoveInput,
  BudgetSetCommand,
} from "@domain/budgets"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { UserMFAStatus } from "@domain/identity"
import { RATE_SOURCES } from "@domain/money"
import { TransactionKind } from "@domain/transactions"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresBudgetRepository } from "@server/budgets/postgres-budget-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresRateRepository } from "@server/money/postgres-rate-repository.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { shiftMonth } from "@spy4x/time/date"
import {
  createBudgetMonthHandler,
  createBudgetSetHandler,
} from "../../apps/api/features/budgets/handlers.ts"
import { holdMemberChange, stillWaiting, team, withSchema } from "./group-team.ts"
import { expectVersion7Ids } from "./ids.ts"
import { countQueries } from "./query-count.ts"

/**
 * Budgets against a real Postgres built from schema.sql: the month's row and its version, the
 * change each set records, the role checked again under the group lock, the table's own refusals,
 * the limit in effect for a month and the month's bars over the real ledger and rates. The
 * transports and the gates are in `apps/api/features/budgets/`. Needs `DB_HOST`, `DB_USER`,
 * `DB_PASS` and `DB_NAME` (recipe in docs/handoff.md); it fails when they are missing rather than
 * skipping.
 */

async function refusal(promise: Promise<unknown>): Promise<unknown> {
  return await promise.then(() => null, (error) => error)
}

async function nextSequence(sql: postgres.Sql, groupId: string): Promise<bigint> {
  return BigInt(
    (await sql<{ next: string }[]>`
      SELECT next_change_sequence::text AS next FROM groups WHERE id = ${groupId}
    `)[0].next,
  )
}

/** A household with a Food parent, a Groceries child and a Salary income category, by its owner. */
async function household(sql: postgres.Sql) {
  const members = await team(sql)
  const categories = new PostgresCategoryRepository(sql)
  const category = async (name: string, kind: CategoryKind, parentId: string | null = null) =>
    (await categories.create({
      groupId: members.groupId,
      id: uuidV7(),
      name,
      kind,
      icon: "utensils" as CategoryIcon,
      color: "#c2410c",
      parentId,
      allowance: null,
    }, members.owner)).category.id
  const food = await category("Food", CategoryKind.EXPENSE)
  const groceries = await category("Groceries", CategoryKind.EXPENSE, food)
  const salary = await category("Salary", CategoryKind.INCOME)
  return { ...members, categories, category, food, groceries, salary }
}

Deno.test("budgets against Postgres", async (t) => {
  await withSchema(async (sql) => {
    const budgets = new PostgresBudgetRepository(sql)
    const at = (groupId: string, categoryId: string, more: Record<string, unknown> = {}) =>
      ({
        groupId,
        categoryId,
        month: "2026-11",
        amount: 50000,
        currency: "USD",
        expectedVersion: null,
        ...more,
      }) as Parameters<typeof budgets.set>[0]

    await t.step(
      "every set moves the household's sequence once and leaves a budget.set outbox row",
      async () => {
        const h = await household(sql)
        const before = await nextSequence(sql, h.groupId)

        const first = await budgets.set(at(h.groupId, h.food), h.editor)
        await budgets.set(at(h.groupId, h.food, { amount: 60000, expectedVersion: 1 }), h.editor)
        const removed = await budgets.set(
          at(h.groupId, h.food, { amount: null, currency: null, expectedVersion: 2 }),
          h.owner,
        )

        expect(first).toMatchObject({
          groupId: h.groupId,
          categoryId: h.food,
          month: "2026-11",
          amount: 50000,
          currency: "USD",
          version: 1,
          createdByUserId: h.editor,
        })
        expect(removed).toMatchObject({
          id: first.id,
          amount: null,
          currency: null,
          version: 3,
          createdByUserId: h.editor,
          updatedByUserId: h.owner,
          changeSequence: String(before + 2n),
        })
        expectVersion7Ids([removed])
        expect(await nextSequence(sql, h.groupId)).toBe(before + 3n)
        const outbox = await sql<{ eventKind: string }[]>`
          SELECT event_kind FROM outbox_events
          WHERE group_id = ${h.groupId} AND event_kind LIKE 'budget.%'
        `
        expect(outbox.map((row) => row.eventKind)).toEqual(Array(3).fill("budget.set"))
        const [{ rows }] = await sql<{ rows: number }[]>`
          SELECT count(*)::int AS rows FROM budgets WHERE group_id = ${h.groupId}
        `
        expect(rows).toBe(1)
      },
    )

    await t.step("refuses a stale version with the current one and writes nothing", async () => {
      const h = await household(sql)
      const before = await nextSequence(sql, h.groupId)

      const missing = await refusal(
        budgets.set(at(h.groupId, h.food, { expectedVersion: 1 }), h.editor),
      )
      await budgets.set(at(h.groupId, h.food), h.editor)
      const stale = await refusal(budgets.set(at(h.groupId, h.food, { amount: 1 }), h.editor))

      expect(missing).toMatchObject({ code: "VERSION_CONFLICT", currentVersion: null })
      expect(stale).toMatchObject({ code: "VERSION_CONFLICT", currentVersion: 1 })
      expect(await nextSequence(sql, h.groupId)).toBe(before + 1n)
    })

    await t.step(
      "refuses an income, an archived and another household's category, but removes an archived one's limit (R12, R17)",
      async () => {
        const h = await household(sql)
        const other = await household(sql)
        const old = await h.category("Old", CategoryKind.EXPENSE)
        await h.categories.archive(
          { groupId: h.groupId, id: old, expectedVersion: 1, archived: true, allowance: null },
          h.owner,
        )

        const codes = await Promise.all([
          refusal(budgets.set(at(h.groupId, h.salary), h.editor)),
          refusal(budgets.set(at(h.groupId, old), h.editor)),
          refusal(budgets.set(at(h.groupId, other.food), h.editor)),
          refusal(budgets.set(at(other.groupId, h.food), other.owner)),
        ])
        const removal = await budgets.set(
          at(h.groupId, old, { amount: null, currency: null }),
          h.editor,
        )

        expect(codes.map((error) => (error as BudgetError).code)).toEqual([
          "BUDGET_INCOME_CATEGORY",
          "CATEGORY_ARCHIVED",
          "CATEGORY_NOT_FOUND",
          "CATEGORY_NOT_FOUND",
        ])
        expect(removal).toMatchObject({ categoryId: old, amount: null })
        const [{ rows }] = await sql<{ rows: number }[]>`
          SELECT count(*)::int AS rows FROM budgets
          WHERE group_id IN (${h.groupId}, ${other.groupId})
        `
        expect(rows).toBe(1)
      },
    )

    await t.step(
      "checks the role in the write's transaction: a viewer cannot set, a stranger finds no household (R16)",
      async () => {
        const h = await household(sql)

        const viewer = await refusal(budgets.set(at(h.groupId, h.food), h.viewer))
        const stranger = await refusal(budgets.set(at(h.groupId, h.food), h.stranger))

        expect(viewer).toMatchObject({ code: "ROLE_INSUFFICIENT" })
        expect(stranger).toMatchObject({ code: "GROUP_NOT_FOUND" })
      },
    )

    await t.step(
      "the table refuses a second row for a month, a currency without an amount, and another household's category",
      async () => {
        const h = await household(sql)
        const other = await household(sql)
        await budgets.set(at(h.groupId, h.food), h.editor)
        const insert = (
          groupId: string,
          categoryId: string,
          amount: number | null,
          currency: string | null,
        ) =>
          refusal(sql`
            INSERT INTO budgets (
              id, group_id, category_id, month, amount, currency, change_sequence,
              created_by_user_id, updated_by_user_id
            ) VALUES (
              ${uuidV7()}, ${groupId}, ${categoryId}, '2026-11-01', ${amount}, ${currency}, 1,
              ${h.owner}, ${h.owner}
            )
          `)

        const errors = await Promise.all([
          insert(h.groupId, h.food, 1, "USD"),
          insert(h.groupId, h.groceries, null, "USD"),
          insert(h.groupId, h.groceries, 1, null),
          insert(h.groupId, other.food, 1, "USD"),
        ])

        expect(errors.map((error) => (error as { constraint_name?: string }).constraint_name))
          .toEqual([
            "budgets_group_category_month_key",
            "budgets_currency_check",
            "budgets_currency_check",
            "budgets_category_fkey",
          ])
      },
    )

    await t.step(
      "reads each category's latest row up to the month, so a removal ends a limit and a later set leaves the month before it",
      async () => {
        const h = await household(sql)
        await budgets.set(at(h.groupId, h.food, { month: "2026-10", amount: 40000 }), h.editor)
        await budgets.set(
          at(h.groupId, h.food, { month: "2026-12", amount: null, currency: null }),
          h.editor,
        )
        await budgets.set(at(h.groupId, h.food, { month: "2027-02", amount: 70000 }), h.editor)
        await budgets.set(at(h.groupId, h.groceries, { month: "2026-11", amount: 9000 }), h.editor)

        const limit = async (month: string) =>
          (await budgets.limitsAt(h.groupId, month)).map((row) => [
            row.categoryId,
            row.month,
            row.amount,
          ])

        expect(await limit("2026-09")).toEqual([])
        expect(await limit("2026-11")).toEqual(
          [[h.food, "2026-10", 40000], [h.groceries, "2026-11", 9000]].sort(),
        )
        expect(await limit("2027-01")).toEqual(
          [[h.food, "2026-12", null], [h.groceries, "2026-11", 9000]].sort(),
        )
        expect(await limit("2027-03")).toEqual(
          [[h.food, "2027-02", 70000], [h.groceries, "2026-11", 9000]].sort(),
        )
      },
    )

    await t.step(
      "a household's hard delete takes its budgets with its categories, but a budgeted category alone cannot go",
      async () => {
        const h = await household(sql)
        await budgets.set(at(h.groupId, h.groceries), h.editor)

        const lone = await refusal(sql`DELETE FROM categories WHERE id = ${h.groceries}`)
        await sql`DELETE FROM groups WHERE id = ${h.groupId}`

        expect(lone).toMatchObject({ constraint_name: "budgets_category_fkey" })
        expect(await sql`SELECT id FROM budgets WHERE group_id = ${h.groupId}`).toEqual([])
      },
    )

    await t.step(
      "lists the household's expense categories by name, each marked archived or not",
      async () => {
        const h = await household(sql)
        const old = await h.category("Archived", CategoryKind.EXPENSE)
        await h.categories.archive(
          { groupId: h.groupId, id: old, expectedVersion: 1, archived: true, allowance: null },
          h.owner,
        )

        expect(await budgets.categories(h.groupId)).toEqual([
          { id: old, parentId: null, archived: true },
          { id: h.food, parentId: null, archived: false },
          { id: h.groceries, parentId: h.food, archived: false },
        ])
      },
    )

    await t.step(
      "shows a parent's bar against its children's limits in two currencies, converted at the month's last day, over the real ledger (R13, R15)",
      async () => {
        const h = await household(sql)
        const rates = new PostgresRateRepository(sql)
        await rates.insert(
          [
            { base: "EUR", quote: "USD", rate: "1", date: "2026-10-31", source: RATE_SOURCES.ecb },
            {
              base: "EUR",
              quote: "USD",
              rate: "1.25",
              date: "2026-11-30",
              source: RATE_SOURCES.ecb,
            },
            { base: "EUR", quote: "USD", rate: "2", date: "2026-12-05", source: RATE_SOURCES.ecb },
          ],
          new Date(),
          (_rate, problem) => {
            throw new Error(problem)
          },
        )
        const transactions = new PostgresTransactionRepository(sql)
        const account = await new PostgresAccountRepository(sql).create({
          groupId: h.groupId,
          id: uuidV7(),
          name: "Main",
          kind: AccountKind.BANK,
          currency: "USD",
          startingBalance: 0,
          allowance: null,
        }, h.owner)
        const entry = (categoryId: string, kind: TransactionKind, amount: number, date: string) =>
          transactions.create({
            groupId: h.groupId,
            id: uuidV7(),
            accountId: account.account.id,
            categoryId,
            kind,
            amount,
            currency: "USD",
            memo: "",
            date,
            allowance: null,
          }, h.owner)
        await entry(h.groceries, TransactionKind.EXPENSE, 30000, "2026-11-05")
        await entry(h.groceries, TransactionKind.INCOME, 5000, "2026-11-06")
        await entry(h.groceries, TransactionKind.EXPENSE, 99999, "2026-10-30")
        const drinks = await h.category("Drinks", CategoryKind.EXPENSE, h.food)
        await budgets.set(at(h.groupId, h.groceries, { amount: 20000, currency: "USD" }), h.editor)
        await budgets.set(at(h.groupId, drinks, { amount: 10000, currency: "EUR" }), h.editor)
        const handler = createBudgetMonthHandler({
          budgets,
          groups: {
            roleOf: async (groupId, userId) =>
              (await h.repository.getForMember(groupId, userId))?.role ?? null,
          },
          settings: { get: () => Promise.resolve({ baseCurrency: "EUR" }) },
          ledger: (groupId, currency, from, to) => transactions.ledger(groupId, currency, from, to),
          ledgerMonths: (groupId, currency, from, to) =>
            transactions.ledgerMonths(groupId, currency, from, to),
          rate: async (base, quote, date) => {
            const lookup = await rates.lookup(base, quote, date)
            return lookup.found ? lookup.rate : null
          },
          rateRun: (codes, quote, from, to) => rates.lookupRun(codes, quote, from, to),
          now: () => new Date("2026-12-10T12:00:00Z"),
        })

        const { budgets: month } = await handler(
          new BudgetMonthQuery({
            actor: { userId: h.viewer, userMfa: UserMFAStatus.NOT_CONFIGURED } as never,
            groupId: h.groupId,
            month: "2026-11",
          }),
        )

        // The limits: 200 USD at 1.25 on 30 November, not at the later rate of 2, is 160 EUR, plus
        // 100 EUR: 260 EUR. The spending: 300 USD less the 50 refunded, each at its own day's rate
        // of 1, is 250 EUR; October's entry does not count. 250 of 260 is 96%.
        expect(month.rows.find((row) => row.categoryId === h.food)).toMatchObject({
          limit: { amount: 26000, currency: "EUR" },
          source: BudgetLimitSource.CHILDREN,
          spending: 25000,
          band: BudgetBand.ORANGE,
          percent: 96,
          leftOut: [],
        })
        expect(month.rows.find((row) => row.categoryId === h.groceries)).toMatchObject({
          limit: { amount: 20000, currency: "USD" },
          spending: 25000,
          percent: 125,
        })
      },
    )

    await t.step(
      "counts each part of a split entry against its own category's budget",
      async () => {
        const h = await household(sql)
        const home = await h.category("Home", CategoryKind.EXPENSE)
        const { transactions, entry } = await ledgerOf(sql, h)
        const { transaction: plain } = await entry(
          h.food,
          TransactionKind.EXPENSE,
          10000,
          "2026-11-05",
        )
        await transactions.create({
          groupId: h.groupId,
          id: uuidV7(),
          accountId: plain.accountId,
          categoryId: h.food,
          kind: TransactionKind.EXPENSE,
          amount: 10000,
          currency: "USD",
          memo: "",
          date: "2026-11-06",
          parts: [{ categoryId: h.food, amount: 7000 }, { categoryId: home, amount: 3000 }],
          allowance: null,
        }, h.owner)
        await budgets.set(at(h.groupId, h.food, { amount: 50000, currency: "USD" }), h.editor)
        await budgets.set(at(h.groupId, home, { amount: 50000, currency: "USD" }), h.editor)
        const handler = createBudgetMonthHandler({
          budgets,
          groups: {
            roleOf: async (groupId, userId) =>
              (await h.repository.getForMember(groupId, userId))?.role ?? null,
          },
          settings: { get: () => Promise.resolve({ baseCurrency: "USD" }) },
          ledger: (groupId, currency, from, to) => transactions.ledger(groupId, currency, from, to),
          ledgerMonths: (groupId, currency, from, to) =>
            transactions.ledgerMonths(groupId, currency, from, to),
          rate: () => Promise.resolve(null),
          rateRun: () => Promise.resolve(() => Promise.resolve(null)),
          now: () => new Date("2026-12-10T12:00:00Z"),
        })

        const { budgets: month } = await handler(
          new BudgetMonthQuery({
            actor: { userId: h.viewer, userMfa: UserMFAStatus.NOT_CONFIGURED } as never,
            groupId: h.groupId,
            month: "2026-11",
          }),
        )

        // The plain 100 USD entry and the split one: food 100 + 70, home 30.
        expect(month.rows.find((row) => row.categoryId === h.food)?.spending).toBe(17000)
        expect(month.rows.find((row) => row.categoryId === home)?.spending).toBe(3000)
      },
    )
  })
})

/** A USD account in the household, and a way to write its entries. */
async function ledgerOf(sql: postgres.Sql, h: Awaited<ReturnType<typeof household>>) {
  const transactions = new PostgresTransactionRepository(sql)
  const account = await new PostgresAccountRepository(sql).create({
    groupId: h.groupId,
    id: uuidV7(),
    name: "Main",
    kind: AccountKind.BANK,
    currency: "USD",
    startingBalance: 0,
    allowance: null,
  }, h.owner)
  const entry = (categoryId: string, kind: TransactionKind, amount: number, date: string) =>
    transactions.create({
      groupId: h.groupId,
      id: uuidV7(),
      accountId: account.account.id,
      categoryId,
      kind,
      amount,
      currency: "USD",
      memo: "",
      date,
      allowance: null,
    }, h.owner)
  return { transactions, entry }
}

Deno.test("budget methods and moves against Postgres", async (t) => {
  await withSchema(async (sql) => {
    const budgets = new PostgresBudgetRepository(sql)
    const moveOf = (
      h: { groupId: string; food: string; groceries: string },
      more: Partial<BudgetMoveInput> = {},
    ): BudgetMoveInput => ({
      id: uuidV7(),
      groupId: h.groupId,
      month: "2026-11",
      fromCategoryId: h.food,
      toCategoryId: h.groceries,
      amount: 5000,
      currency: "USD",
      ...more,
    })

    await t.step(
      "a switch writes its month's row at the version named, moves the sequence once per write and leaves a budget.method.set outbox row",
      async () => {
        const h = await household(sql)
        const before = await nextSequence(sql, h.groupId)

        const first = await budgets.setMethod(
          {
            groupId: h.groupId,
            month: "2026-11",
            method: BudgetMethod.ENVELOPES,
            expectedVersion: null,
          },
          h.owner,
        )
        const stale = await refusal(budgets.setMethod(
          {
            groupId: h.groupId,
            month: "2026-11",
            method: BudgetMethod.LIMITS,
            expectedVersion: null,
          },
          h.admin,
        ))
        const back = await budgets.setMethod(
          { groupId: h.groupId, month: "2026-11", method: BudgetMethod.LIMITS, expectedVersion: 1 },
          h.admin,
        )
        await budgets.setMethod(
          {
            groupId: h.groupId,
            month: "2027-01",
            method: BudgetMethod.ENVELOPES,
            expectedVersion: null,
          },
          h.owner,
        )

        expect(first).toMatchObject({
          groupId: h.groupId,
          month: "2026-11",
          method: BudgetMethod.ENVELOPES,
          version: 1,
          createdByUserId: h.owner,
          changeSequence: String(before),
        })
        expect(stale).toMatchObject({ code: "VERSION_CONFLICT", currentVersion: 1 })
        expect(back).toMatchObject({
          id: first.id,
          method: BudgetMethod.LIMITS,
          version: 2,
          updatedByUserId: h.admin,
          changeSequence: String(before + 1n),
        })
        expectVersion7Ids([first])
        expect(await nextSequence(sql, h.groupId)).toBe(before + 3n)
        const outbox = await sql<{ eventKind: string }[]>`
          SELECT event_kind FROM outbox_events
          WHERE group_id = ${h.groupId} AND event_kind LIKE 'budget.%'
        `
        expect(outbox.map((row) => row.eventKind)).toEqual(Array(3).fill("budget.method.set"))
        expect(
          (await budgets.methodsUpTo(h.groupId, "2026-12")).map((row) => [row.month, row.method]),
        ).toEqual([["2026-11", BudgetMethod.LIMITS]])
        expect((await budgets.methodsUpTo(h.groupId, "2027-01")).map((row) => row.month)).toEqual([
          "2026-11",
          "2027-01",
        ])
      },
    )

    await t.step(
      "checks the role in the switch's transaction: an editor and a viewer cannot switch, a stranger finds no household",
      async () => {
        const h = await household(sql)
        const input = {
          groupId: h.groupId,
          month: "2026-11",
          method: BudgetMethod.ENVELOPES,
          expectedVersion: null,
        }

        const errors = await Promise.all(
          [h.editor, h.viewer, h.stranger].map((user) => refusal(budgets.setMethod(input, user))),
        )

        expect(errors.map((error) => (error as BudgetError).code)).toEqual([
          "ROLE_INSUFFICIENT",
          "ROLE_INSUFFICIENT",
          "GROUP_NOT_FOUND",
        ])
        expect(await sql`SELECT id FROM budget_methods WHERE group_id = ${h.groupId}`).toEqual([])
      },
    )

    await t.step(
      "a retried move finds its row and records one change; the id with other fields or in another household is refused",
      async () => {
        const h = await household(sql)
        const other = await household(sql)
        const before = await nextSequence(sql, h.groupId)
        const otherBefore = await nextSequence(sql, other.groupId)
        const input = moveOf(h)

        const first = await budgets.move(input, h.editor)
        const retry = await budgets.move(input, h.editor)
        const errors = await Promise.all([
          refusal(budgets.move({ ...input, amount: 6000 }, h.editor)),
          refusal(budgets.move({ ...input, month: "2026-12" }, h.editor)),
          refusal(budgets.move(moveOf(other, { id: input.id }), other.owner)),
        ])

        expect(first).toMatchObject({
          id: input.id,
          groupId: h.groupId,
          month: "2026-11",
          fromCategoryId: h.food,
          toCategoryId: h.groceries,
          amount: 5000,
          currency: "USD",
          createdByUserId: h.editor,
          changeSequence: String(before),
        })
        expect(retry).toEqual(first)
        expect(errors.map((error) => (error as BudgetError).code)).toEqual(
          Array(3).fill("ID_ALREADY_EXISTS"),
        )
        expect(await nextSequence(sql, h.groupId)).toBe(before + 1n)
        expect(await nextSequence(sql, other.groupId)).toBe(otherBefore)
        const outbox = await sql<{ eventKind: string }[]>`
          SELECT event_kind FROM outbox_events
          WHERE group_id = ${h.groupId} AND event_kind LIKE 'budget.%'
        `
        expect(outbox.map((row) => row.eventKind)).toEqual(["budget.move"])
      },
    )

    await t.step(
      "refuses a move by a viewer, or with an income, archived or another household's category (R12, R17)",
      async () => {
        const h = await household(sql)
        const other = await household(sql)
        const old = await h.category("Old", CategoryKind.EXPENSE)
        await h.categories.archive(
          { groupId: h.groupId, id: old, expectedVersion: 1, archived: true, allowance: null },
          h.owner,
        )

        const errors = await Promise.all([
          refusal(budgets.move(moveOf(h), h.viewer)),
          refusal(budgets.move(moveOf(h), h.stranger)),
          refusal(budgets.move(moveOf(h, { toCategoryId: h.salary }), h.editor)),
          refusal(budgets.move(moveOf(h, { toCategoryId: old }), h.editor)),
          refusal(budgets.move(moveOf(h, { toCategoryId: other.food }), h.editor)),
          refusal(budgets.move(moveOf(h, { fromCategoryId: other.food }), h.editor)),
        ])

        expect(errors.map((error) => (error as BudgetError).code)).toEqual([
          "ROLE_INSUFFICIENT",
          "GROUP_NOT_FOUND",
          "BUDGET_INCOME_CATEGORY",
          "CATEGORY_ARCHIVED",
          "CATEGORY_NOT_FOUND",
          "CATEGORY_NOT_FOUND",
        ])
        expect(await sql`SELECT id FROM budget_moves WHERE group_id = ${h.groupId}`).toEqual([])
      },
    )

    await t.step(
      "the tables refuse a move into its own category or another household's, a second method row in a month, an unknown method and a day that is not the 1st",
      async () => {
        const h = await household(sql)
        const other = await household(sql)
        await budgets.setMethod(
          {
            groupId: h.groupId,
            month: "2026-11",
            method: BudgetMethod.ENVELOPES,
            expectedVersion: null,
          },
          h.owner,
        )
        const move = (from: string, to: string) =>
          refusal(sql`
            INSERT INTO budget_moves (
              id, group_id, month, from_category_id, to_category_id, amount, currency,
              change_sequence
            ) VALUES (${uuidV7()}, ${h.groupId}, '2026-11-01', ${from}, ${to}, 1, 'USD', 1)
          `)
        const method = (month: string, value: number) =>
          refusal(sql`
            INSERT INTO budget_methods (id, group_id, month, method, change_sequence)
            VALUES (${uuidV7()}, ${h.groupId}, ${month}::date, ${value}, 1)
          `)

        const errors = await Promise.all([
          move(h.food, h.food),
          move(h.food, other.food),
          move(other.food, h.food),
          method("2026-11-01", BudgetMethod.LIMITS),
          method("2026-12-01", 3),
          method("2026-12-02", BudgetMethod.LIMITS),
        ])

        expect(errors.map((error) => (error as { constraint_name?: string }).constraint_name))
          .toEqual([
            "budget_moves_categories_check",
            "budget_moves_to_category_fkey",
            "budget_moves_from_category_fkey",
            "budget_methods_group_month_key",
            "budget_methods_method_check",
            "budget_methods_month_check",
          ])
      },
    )

    await t.step(
      "a household's hard delete takes its methods and moves with its categories",
      async () => {
        const h = await household(sql)
        await budgets.setMethod(
          {
            groupId: h.groupId,
            month: "2026-11",
            method: BudgetMethod.ENVELOPES,
            expectedVersion: null,
          },
          h.owner,
        )
        await budgets.move(moveOf(h), h.editor)

        const lone = await refusal(sql`DELETE FROM categories WHERE id = ${h.groceries}`)
        await sql`DELETE FROM groups WHERE id = ${h.groupId}`

        expect(lone).toMatchObject({ constraint_name: "budget_moves_to_category_fkey" })
        expect(await sql`SELECT id FROM budget_moves WHERE group_id = ${h.groupId}`).toEqual([])
        expect(await sql`SELECT id FROM budget_methods WHERE group_id = ${h.groupId}`).toEqual([])
      },
    )

    await t.step(
      "reads a run of envelope months over the real ledger, moves and rates: rollover, overspending, and assignments at the rate of the month's last day or of today",
      async () => {
        const h = await household(sql)
        const rates = new PostgresRateRepository(sql)
        await rates.insert(
          [
            {
              base: "EUR",
              quote: "USD",
              rate: "1.25",
              date: "2026-11-30",
              source: RATE_SOURCES.ecb,
            },
            { base: "EUR", quote: "USD", rate: "2", date: "2026-12-05", source: RATE_SOURCES.ecb },
            { base: "EUR", quote: "USD", rate: "4", date: "2026-12-20", source: RATE_SOURCES.ecb },
          ],
          new Date(),
          (_rate, problem) => {
            throw new Error(problem)
          },
        )
        const { transactions, entry } = await ledgerOf(sql, h)
        await budgets.setMethod(
          {
            groupId: h.groupId,
            month: "2026-11",
            method: BudgetMethod.ENVELOPES,
            expectedVersion: null,
          },
          h.owner,
        )
        const at = (categoryId: string, month: string, amount: number, currency: string) => ({
          groupId: h.groupId,
          categoryId,
          month,
          amount,
          currency,
          expectedVersion: null,
        })
        await budgets.set(at(h.food, "2026-11", 30000, "USD"), h.editor)
        await budgets.set(at(h.groceries, "2026-11", 10000, "EUR"), h.editor)
        await budgets.set(at(h.food, "2026-12", 5000, "USD"), h.editor)
        await budgets.set(at(h.groceries, "2026-12", 1000, "EUR"), h.editor)
        await entry(h.salary, TransactionKind.INCOME, 100000, "2026-11-01")
        await entry(h.food, TransactionKind.EXPENSE, 1000, "2026-11-15")
        await entry(h.groceries, TransactionKind.EXPENSE, 20000, "2026-11-30")
        await entry(h.groceries, TransactionKind.EXPENSE, 3000, "2026-12-01")
        await entry(h.groceries, TransactionKind.EXPENSE, 99999, "2026-10-31")
        await budgets.move(moveOf(h), h.editor)
        const handler = createBudgetMonthHandler({
          budgets,
          groups: {
            roleOf: async (groupId, userId) =>
              (await h.repository.getForMember(groupId, userId))?.role ?? null,
          },
          settings: { get: () => Promise.resolve({ baseCurrency: "USD" }) },
          ledger: (groupId, currency, from, to) => transactions.ledger(groupId, currency, from, to),
          ledgerMonths: (groupId, currency, from, to) =>
            transactions.ledgerMonths(groupId, currency, from, to),
          rate: async (base, quote, date) => {
            const lookup = await rates.lookup(base, quote, date)
            return lookup.found ? lookup.rate : null
          },
          rateRun: (codes, quote, from, to) => rates.lookupRun(codes, quote, from, to),
          now: () => new Date("2026-12-10T12:00:00Z"),
        })
        const read = async (month: string) =>
          (await handler(
            new BudgetMonthQuery({
              actor: { userId: h.viewer, userMfa: UserMFAStatus.NOT_CONFIGURED } as never,
              groupId: h.groupId,
              month,
            }),
          )).budgets

        const october = await read("2026-10")
        const november = await read("2026-11")
        const december = await read("2026-12")
        const envelope = (month: typeof november, id: string) =>
          month.rows.find((row) => row.categoryId === id)?.envelope

        // The steps above moved money in other households in November too: none of it is summed here.
        const totals = await budgets.moveTotalsIn(h.groupId, "2026-10", "2026-12")
        expect(totals).toHaveLength(2)
        expect(totals).toEqual(
          expect.arrayContaining([
            { month: "2026-11", categoryId: h.food, currency: "USD", movedIn: 0, movedOut: 5000 },
            {
              month: "2026-11",
              categoryId: h.groceries,
              currency: "USD",
              movedIn: 5000,
              movedOut: 0,
            },
          ]),
        )
        expect(october).toMatchObject({ method: BudgetMethod.LIMITS, methodVersion: null })
        expect(october).not.toHaveProperty("readyToAssign")
        // 100 EUR assigned to Groceries at 1.25 on 30 November is 125 USD; 50 moved in, 200 spent.
        expect(envelope(november, h.groceries)).toEqual({
          assigned: 12500,
          movedIn: 5000,
          movedOut: 0,
          spent: 20000,
          available: -2500,
        })
        expect(november).toMatchObject({ method: BudgetMethod.ENVELOPES, methodVersion: 1 })
        expect(november.readyToAssign).toBe(57500)
        // No row converted anything: the month's rate date is the envelopes' (#525). December's
        // assignment asked for 10 December and got the rate of 5 December.
        expect(november.rateDate).toBe("2026-11-30")
        expect(december.rateDate).toBe("2026-12-05")
        // December runs: its 10 EUR convert at the rate of today, 10 December, not of 20 December.
        // Groceries starts again at zero; Food's own 240 rolls over and takes December's 50.
        expect(envelope(december, h.groceries)).toMatchObject({
          assigned: 2000,
          spent: 3000,
          available: -1000,
        })
        expect(envelope(december, h.food)).toEqual({
          assigned: 7000,
          movedIn: 0,
          movedOut: 0,
          spent: 3000,
          available: 28000,
        })
        // 575 carried, 70 assigned, 25 overspent in November.
        expect(december).toMatchObject({ readyToAssign: 48000, methodVersion: null })
      },
    )

    await t.step(
      "reads every envelope month as before once a category with a positive balance is archived (#212)",
      async () => {
        const h = await household(sql)
        const gifts = await h.category("Gifts", CategoryKind.EXPENSE)
        const { transactions, entry } = await ledgerOf(sql, h)
        await budgets.setMethod(
          {
            groupId: h.groupId,
            month: "2026-11",
            method: BudgetMethod.ENVELOPES,
            expectedVersion: null,
          },
          h.owner,
        )
        for (const [categoryId, amount] of [[h.food, 10000], [h.groceries, 8000], [gifts, 5000]]) {
          await budgets.set({
            groupId: h.groupId,
            categoryId: categoryId as string,
            month: "2026-11",
            amount: amount as number,
            currency: "USD",
            expectedVersion: null,
          }, h.editor)
        }
        await entry(h.salary, TransactionKind.INCOME, 50000, "2026-11-01")
        await entry(h.groceries, TransactionKind.EXPENSE, 3000, "2026-11-10")
        await entry(gifts, TransactionKind.EXPENSE, 1000, "2026-12-02")
        const read = monthReader(budgets, h, transactions)
        /** A month's envelope figures by category, and its ready to assign. */
        const figures = (month: Awaited<ReturnType<typeof read>>) => ({
          readyToAssign: month.readyToAssign,
          envelopes: Object.fromEntries([
            ...month.rows.map((row) => [row.categoryId, row.envelope]),
            ...(month.archivedEnvelopes ?? []).map((held) => [held.categoryId, held.envelope]),
          ]),
        })
        const before = [figures(await read("2026-11")), figures(await read("2026-12"))]

        for (const id of [gifts, h.groceries]) {
          await h.categories.archive(
            { groupId: h.groupId, id, expectedVersion: 1, archived: true, allowance: null },
            h.owner,
          )
        }
        const november = await read("2026-11")
        const december = await read("2026-12")

        expect([figures(november), figures(december)]).toEqual(before)
        // 500 earned, 230 assigned; Gifts still holds 40 and Groceries 50, Food 150 with Groceries'.
        expect(december.readyToAssign).toBe(27000)
        expect(december.rows.map((row) => row.categoryId)).toEqual([h.food])
        expect(december.archivedEnvelopes).toEqual([
          {
            categoryId: gifts,
            parentId: null,
            envelope: expect.objectContaining({ spent: 1000, available: 4000 }),
          },
          {
            categoryId: h.groceries,
            parentId: h.food,
            envelope: expect.objectContaining({ assigned: 0, available: 5000 }),
          },
        ])
        expect(december.rows[0].envelope).toMatchObject({ available: 15000 })
      },
    )

    await t.step(
      "moves an archived subcategory's money to a live envelope, out of its parent's figures too",
      async () => {
        const h = await household(sql)
        const rent = await h.category("Rent", CategoryKind.EXPENSE)
        const { transactions } = await ledgerOf(sql, h)
        await budgets.setMethod(
          {
            groupId: h.groupId,
            month: "2026-12",
            method: BudgetMethod.ENVELOPES,
            expectedVersion: null,
          },
          h.owner,
        )
        for (const [categoryId, amount] of [[h.food, 10000], [h.groceries, 8000]] as const) {
          await budgets.set({
            groupId: h.groupId,
            categoryId,
            month: "2026-12",
            amount,
            currency: "USD",
            expectedVersion: null,
          }, h.editor)
        }
        await h.categories.archive(
          {
            groupId: h.groupId,
            id: h.groceries,
            expectedVersion: 1,
            archived: true,
            allowance: null,
          },
          h.owner,
        )

        await budgets.move(
          moveOf(h, {
            month: "2026-12",
            fromCategoryId: h.groceries,
            toCategoryId: rent,
            amount: 3000,
          }),
          h.editor,
        )

        const december = await monthReader(budgets, h, transactions)("2026-12")
        expect(december.archivedEnvelopes).toEqual([
          {
            categoryId: h.groceries,
            parentId: h.food,
            envelope: expect.objectContaining({ movedOut: 3000, available: 5000 }),
          },
        ])
        expect(Object.fromEntries(december.rows.map((row) => [row.categoryId, row.envelope])))
          .toMatchObject({
            [h.food]: { movedOut: 3000, available: 15000 },
            [rent]: { movedIn: 3000, available: 3000 },
          })
      },
    )
  })
})

/** Reads a month of the household as its viewer, with today on 10 December 2026. */
function monthReader(
  budgets: PostgresBudgetRepository,
  h: Awaited<ReturnType<typeof household>>,
  transactions: PostgresTransactionRepository,
) {
  const handler = createBudgetMonthHandler({
    budgets,
    groups: {
      roleOf: async (groupId, userId) =>
        (await h.repository.getForMember(groupId, userId))?.role ?? null,
    },
    settings: { get: () => Promise.resolve({ baseCurrency: "USD" }) },
    ledger: (groupId, currency, from, to) => transactions.ledger(groupId, currency, from, to),
    ledgerMonths: (groupId, currency, from, to) =>
      transactions.ledgerMonths(groupId, currency, from, to),
    rate: () => Promise.resolve(null),
    rateRun: () => Promise.resolve(() => Promise.resolve(null)),
    now: () => new Date("2026-12-10T12:00:00Z"),
  })
  return async (month: string) =>
    (await handler(
      new BudgetMonthQuery({
        actor: { userId: h.viewer, userMfa: UserMFAStatus.NOT_CONFIGURED } as never,
        groupId: h.groupId,
        month,
      }),
    )).budgets
}

/**
 * Rate queries one envelope month's read may send in the test below, however long its run. The
 * run: one read of its rates for the ledgers plus at most one lookup before it per foreign
 * currency (USD and GBP: three), and one read for the assignments plus one lookup before it (USD:
 * two). The month's own bars, read per month as before: Food's USD assignment is its limit, so
 * `budgetMonth` reads a USD ledger (its GBP rows: two) and converts the limit (a few lookups).
 * The test measures four, as every rate it asks for lies inside the run.
 */
const ENVELOPE_READ_RATE_QUERIES_MAX = 10

Deno.test("an envelope month reads its run's rates in a fixed number of queries, the same for a 12-month as for a 60-month run", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const budgets = new PostgresBudgetRepository(sql)
    const counted = countQueries(sql, "exchange_rates")
    const rates = new PostgresRateRepository(counted.sql)
    const transactions = new PostgresTransactionRepository(sql, rates)
    const accounts = new PostgresAccountRepository(sql)
    const account = async (currency: string) =>
      (await accounts.create({
        groupId: h.groupId,
        id: uuidV7(),
        name: currency,
        kind: AccountKind.BANK,
        currency,
        startingBalance: 0,
        allowance: null,
      }, h.owner)).account.id
    const usd = await account("USD")
    const gbp = await account("GBP")
    await budgets.setMethod(
      {
        groupId: h.groupId,
        month: "2022-01",
        method: BudgetMethod.ENVELOPES,
        expectedVersion: null,
      },
      h.owner,
    )
    const stored = []
    for (let index = 0; index < 60; index++) {
      const month = shiftMonth("2022-01-01", index).slice(0, 7)
      stored.push(
        { base: "EUR", quote: "USD", rate: "1.1", date: `${month}-10`, source: RATE_SOURCES.ecb },
        { base: "EUR", quote: "GBP", rate: "0.85", date: `${month}-12`, source: RATE_SOURCES.ecb },
      )
      for (const [accountId, currency, day] of [[usd, "USD", 10], [gbp, "GBP", 12]] as const) {
        await transactions.create({
          groupId: h.groupId,
          id: uuidV7(),
          accountId,
          categoryId: h.groceries,
          kind: TransactionKind.EXPENSE,
          amount: 1000,
          currency,
          memo: "",
          date: `${month}-${day}`,
          allowance: null,
        }, h.owner)
      }
      await budgets.set({
        groupId: h.groupId,
        categoryId: h.food,
        month,
        amount: 5000,
        currency: "USD",
        expectedVersion: null,
      }, h.editor)
    }
    await rates.insert(stored, new Date(), (_rate, problem) => {
      throw new Error(problem)
    })
    const handler = createBudgetMonthHandler({
      budgets,
      groups: {
        roleOf: async (groupId, userId) =>
          (await h.repository.getForMember(groupId, userId))?.role ?? null,
      },
      settings: { get: () => Promise.resolve({ baseCurrency: "EUR" }) },
      ledger: (groupId, currency, from, to) => transactions.ledger(groupId, currency, from, to),
      ledgerMonths: (groupId, currency, from, to) =>
        transactions.ledgerMonths(groupId, currency, from, to),
      rate: async (base, quote, date) => {
        const lookup = await rates.lookup(base, quote, date)
        return lookup.found ? lookup.rate : null
      },
      rateRun: (codes, quote, from, to) => rates.lookupRun(codes, quote, from, to),
      now: () => new Date("2027-01-10T12:00:00Z"),
    })
    /** The rate queries one read of `month` sends, and the month's ready to assign. */
    const queriesOf = async (month: string) => {
      counted.reset()
      const { budgets: read } = await handler(
        new BudgetMonthQuery({
          actor: { userId: h.viewer, userMfa: UserMFAStatus.NOT_CONFIGURED } as never,
          groupId: h.groupId,
          month,
        }),
      )
      expect(read.envelopeLeftOut).toEqual([])
      return counted.count()
    }

    const twelve = await queriesOf("2022-12")
    const sixty = await queriesOf("2026-12")

    expect(sixty).toBe(twelve)
    expect(sixty).toBeLessThanOrEqual(ENVELOPE_READ_RATE_QUERIES_MAX)
  })
})

Deno.test("a ledger whose entries are all in its own currency sends no rate query", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const counted = countQueries(sql, "exchange_rates")
    const { entry } = await ledgerOf(sql, h)
    await entry(h.groceries, TransactionKind.EXPENSE, 1000, "2026-11-10")
    const counting = new PostgresTransactionRepository(sql, new PostgresRateRepository(counted.sql))

    const [month] = await counting.ledgerMonths(h.groupId, "USD", "2026-11-01", "2026-11-30")
    const ledger = await counting.ledger(h.groupId, "USD", "2026-11-01", "2026-11-30")

    expect(month.spending).toBe(1000)
    expect(ledger).toEqual(month)
    expect(counted.count()).toBe(0)
  })
})

Deno.test("budget set: a subcategory's limit fits in its parent's, read from Postgres (R20)", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const budgets = new PostgresBudgetRepository(sql)
    const coffee = await h.category("Coffee", CategoryKind.EXPENSE, h.food)
    const set = createBudgetSetHandler({
      budgets,
      groups: {
        roleOf: async (groupId, userId) =>
          (await h.repository.getForMember(groupId, userId))?.role ?? null,
      },
      settings: { get: () => Promise.resolve({ baseCurrency: "USD" }) },
      ledger: () => Promise.reject(new Error("a set reads no ledger")),
      ledgerMonths: () => Promise.reject(new Error("a set reads no ledger")),
      rate: () => Promise.resolve(null),
      rateRun: () => Promise.reject(new Error("a set reads no run of rates")),
      now: () => new Date("2026-11-10T12:00:00Z"),
    })
    const limit = (categoryId: string, amount: number, expectedVersion: number | null = null) =>
      refusal(set(
        new BudgetSetCommand({
          actor: { userId: h.editor, userMfa: UserMFAStatus.NOT_CONFIGURED } as never,
          groupId: h.groupId,
          categoryId,
          month: "2026-11",
          amount,
          expectedVersion,
          requestId: uuidV7(),
        }),
      ))
    await budgets.set({
      groupId: h.groupId,
      categoryId: h.food,
      month: "2026-10",
      amount: 30000,
      currency: "USD",
      expectedVersion: null,
    }, h.editor)
    expect(await limit(h.groceries, 20000)).toBeNull()

    const over = await limit(coffee, 10001)
    const exact = await limit(coffee, 10000)
    const under = await limit(h.food, 29999)

    expect(over).toBeInstanceOf(BudgetBoundError)
    expect(over).toMatchObject({
      code: "BUDGET_OVER_PARENT",
      bound: { amount: 10000, currency: "USD", leftOut: [] },
    })
    expect(exact).toBeNull()
    expect(under).toMatchObject({
      code: "BUDGET_UNDER_CHILDREN",
      bound: { amount: 30000, currency: "USD", leftOut: [] },
    })
    const amounts = await sql<{ categoryId: string; amount: string }[]>`
      SELECT category_id, amount::text FROM budgets
      WHERE group_id = ${h.groupId} AND category_id = ${coffee}
    `
    expect(amounts).toEqual([{ categoryId: coffee, amount: "10000" }])
  })
})

Deno.test("budget.assign.same against Postgres", async (t) => {
  await withSchema(async (sql) => {
    const budgets = new PostgresBudgetRepository(sql)

    /**
     * A household with December's assignments: Food 400 USD, Groceries 300 EUR, Gifts 70 USD and
     * Trips 50 USD, Trips archived since; January has Food at 450 and Gifts set then removed.
     */
    async function december() {
      const h = await household(sql)
      const gifts = await h.category("Gifts", CategoryKind.EXPENSE)
      const trips = await h.category("Trips", CategoryKind.EXPENSE)
      const assign = (
        categoryId: string,
        month: string,
        amount: number | null,
        currency: string | null = "USD",
        expectedVersion: number | null = null,
      ) =>
        budgets.set({
          groupId: h.groupId,
          categoryId,
          month,
          amount,
          currency,
          expectedVersion,
        }, h.editor)
      await assign(h.food, "2026-12", 40000)
      await assign(h.groceries, "2026-12", 30000, "EUR")
      await assign(gifts, "2026-12", 7000)
      await assign(trips, "2026-12", 5000)
      await assign(h.food, "2027-01", 45000)
      await assign(gifts, "2027-01", 1000)
      await assign(gifts, "2027-01", null, null, 1)
      await h.categories.archive(
        { groupId: h.groupId, id: trips, expectedVersion: 1, archived: true, allowance: null },
        h.owner,
      )
      return { ...h, gifts, trips }
    }

    /** January's rows with an amount, by category. */
    const january = async (groupId: string) =>
      Object.fromEntries(
        (await sql<{ categoryId: string; amount: string; currency: string }[]>`
          SELECT category_id, amount::text AS amount, currency FROM budgets
          WHERE group_id = ${groupId} AND month = '2027-01-01' AND amount IS NOT NULL
        `).map((row) => [row.categoryId, `${row.amount} ${row.currency}`]),
      )

    const outbox = async (groupId: string) =>
      (await sql<{ count: number }[]>`
        SELECT count(*)::int AS count FROM outbox_events
        WHERE group_id = ${groupId} AND event_kind = 'budget.set'
      `)[0].count

    await t.step(
      "fills each empty envelope from last month, inserting new rows and updating a removal row, skips an archived one and records one budget.set per row",
      async () => {
        const h = await december()
        const before = await nextSequence(sql, h.groupId)
        const events = await outbox(h.groupId)

        const written = await budgets.assignSame({ groupId: h.groupId, month: "2027-01" }, h.editor)

        const byCategory = Object.fromEntries(written.map((row) => [row.categoryId, row]))
        expect(Object.keys(byCategory).sort()).toEqual([h.groceries, h.gifts].sort())
        expect(byCategory[h.groceries]).toMatchObject({
          month: "2027-01",
          amount: 30000,
          currency: "EUR",
          version: 1,
          createdByUserId: h.editor,
        })
        expect(byCategory[h.gifts]).toMatchObject({
          month: "2027-01",
          amount: 7000,
          currency: "USD",
          version: 3,
          updatedByUserId: h.editor,
        })
        expectVersion7Ids(written)
        expect(new Set(written.map((row) => row.changeSequence))).toEqual(
          new Set([String(before), String(before + 1n)]),
        )
        expect(await nextSequence(sql, h.groupId)).toBe(before + 2n)
        expect(await outbox(h.groupId)).toBe(events + 2)
        expect(await january(h.groupId)).toEqual({
          [h.food]: "45000 USD",
          [h.groceries]: "30000 EUR",
          [h.gifts]: "7000 USD",
        })
      },
    )

    await t.step(
      "two runs at once fill each envelope once, and a later run writes and records nothing",
      async () => {
        const h = await december()
        const events = await outbox(h.groupId)

        const runs = await Promise.all([
          budgets.assignSame({ groupId: h.groupId, month: "2027-01" }, h.editor),
          budgets.assignSame({ groupId: h.groupId, month: "2027-01" }, h.owner),
        ])
        const filled = await january(h.groupId)
        const sequence = await nextSequence(sql, h.groupId)
        const again = await budgets.assignSame({ groupId: h.groupId, month: "2027-01" }, h.editor)

        expect(runs.flat().map((row) => row.categoryId).sort()).toEqual(
          [h.groceries, h.gifts].sort(),
        )
        expect(again).toEqual([])
        expect(await january(h.groupId)).toEqual(filled)
        expect(await nextSequence(sql, h.groupId)).toBe(sequence)
        expect(await outbox(h.groupId)).toBe(events + 2)
      },
    )

    await t.step(
      "refuses a viewer and a stranger under the group lock, writing nothing",
      async () => {
        const h = await december()
        const events = await outbox(h.groupId)

        const errors = await Promise.all([
          refusal(budgets.assignSame({ groupId: h.groupId, month: "2027-01" }, h.viewer)),
          refusal(budgets.assignSame({ groupId: h.groupId, month: "2027-01" }, h.stranger)),
        ])

        expect(errors.map((error) => (error as BudgetError).code)).toEqual([
          "ROLE_INSUFFICIENT",
          "GROUP_NOT_FOUND",
        ])
        expect(await january(h.groupId)).toEqual({ [h.food]: "45000 USD" })
        expect(await outbox(h.groupId)).toBe(events)
      },
    )
  })
})

for (const change of ["removal", "demotion"] as const) {
  Deno.test(`budget set: refused when a ${change} commits while the set waits`, async () => {
    await withSchema(async (sql) => {
      const h = await household(sql)
      const budgets = new PostgresBudgetRepository(sql)

      const held = await holdMemberChange(sql, h.groupId, h.owner, h.editor, change)
      const outcome = budgets.set({
        groupId: h.groupId,
        categoryId: h.food,
        month: "2026-11",
        amount: 50000,
        currency: "USD",
        expectedVersion: null,
      }, h.editor).then(() => null, (error) => error)

      expect(await stillWaiting(outcome)).toBe(true)
      held.release()
      await held.committed

      const error = await outcome
      expect(error).toBeInstanceOf(BudgetError)
      expect((error as BudgetError).code).toBe(
        change === "removal" ? "GROUP_NOT_FOUND" : "ROLE_INSUFFICIENT",
      )
      expect(await sql`SELECT id FROM budgets WHERE group_id = ${h.groupId}`).toEqual([])
    })
  })

  Deno.test(`budget move: refused when a ${change} commits while the move waits`, async () => {
    await withSchema(async (sql) => {
      const h = await household(sql)
      const budgets = new PostgresBudgetRepository(sql)

      const held = await holdMemberChange(sql, h.groupId, h.owner, h.editor, change)
      const outcome = refusal(budgets.move({
        id: uuidV7(),
        groupId: h.groupId,
        month: "2026-11",
        fromCategoryId: h.food,
        toCategoryId: h.groceries,
        amount: 5000,
        currency: "USD",
      }, h.editor))

      expect(await stillWaiting(outcome)).toBe(true)
      held.release()
      await held.committed

      expect((await outcome as BudgetError).code).toBe(
        change === "removal" ? "GROUP_NOT_FOUND" : "ROLE_INSUFFICIENT",
      )
      expect(await sql`SELECT id FROM budget_moves WHERE group_id = ${h.groupId}`).toEqual([])
    })
  })

  Deno.test(`budget method: refused when an admin's ${change} commits first`, async () => {
    await withSchema(async (sql) => {
      const h = await household(sql)
      const budgets = new PostgresBudgetRepository(sql)

      const held = await holdMemberChange(sql, h.groupId, h.owner, h.admin, change)
      const outcome = refusal(budgets.setMethod({
        groupId: h.groupId,
        month: "2026-11",
        method: BudgetMethod.ENVELOPES,
        expectedVersion: null,
      }, h.admin))

      expect(await stillWaiting(outcome)).toBe(true)
      held.release()
      await held.committed

      expect((await outcome as BudgetError).code).toBe(
        change === "removal" ? "GROUP_NOT_FOUND" : "ROLE_INSUFFICIENT",
      )
      expect(await sql`SELECT id FROM budget_methods WHERE group_id = ${h.groupId}`).toEqual([])
    })
  })
}
