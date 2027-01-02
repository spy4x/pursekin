/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import postgres from "postgres"
import { BudgetMethod } from "@domain/budgets"
import { CATEGORY_MAX_PER_GROUP, CategoryKind, STARTER_CATEGORIES } from "@domain/categories"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresGroupDataMover } from "@server/groups/postgres-group-data-mover.ts"
import { PostgresGroupRepository } from "@server/groups/postgres-group-repository.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { MOVABLE_AGGREGATES } from "../../apps/api/services/db-base.ts"
import { insertUser, withSchema } from "./group-team.ts"

/**
 * Moving all of a household's data into one that has categories of the same name (#939): each pair
 * becomes the target's category, and what named the source's names it. Needs `DB_*`
 * (`test:integration:throwaway`); it fails when they are missing.
 */

const NO_CAP = { maxNotes: null }

interface CategoryState {
  parentId?: string
  kind?: CategoryKind
  archived?: boolean
  icon?: string
  aliases?: string[]
}

/** Two households of one person, and writers for what the tests put in them. */
async function households(sql: postgres.Sql) {
  const groups = new PostgresGroupRepository(sql)
  const user = await insertUser(sql)
  const from = uuidV7()
  const to = uuidV7()
  await groups.create({ id: from, name: `Source` }, user)
  await groups.create({ id: to, name: `Target` }, user)
  const written = { change_sequence: 1, created_by_user_id: user, updated_by_user_id: user }
  const insert = async (table: string, row: Record<string, unknown>): Promise<string> => {
    const id = uuidV7()
    await sql`INSERT INTO ${sql(table)} ${sql({ id, ...row })}`
    return id
  }
  return {
    user,
    from,
    to,
    move: (allowances: Record<string, number | null> = NO_CAP) =>
      new PostgresGroupDataMover(sql, MOVABLE_AGGREGATES)
        .moveAll({ fromGroupId: from, toGroupId: to }, user, allowances),
    category: (groupId: string, name: string, state: CategoryState = {}) =>
      insert(`categories`, {
        group_id: groupId,
        parent_id: state.parentId ?? null,
        name,
        kind: state.kind ?? CategoryKind.EXPENSE,
        icon: state.icon ?? `tag`,
        color: `#c2410c`,
        archived_at: state.archived ? new Date() : null,
        aliases: state.aliases ?? [],
        ...written,
      }),
    account: (groupId: string) =>
      insert(`accounts`, {
        group_id: groupId,
        name: `Main`,
        kind: 2,
        currency: `EUR`,
        starting_balance: 0,
        ...written,
      }),
    entry: (groupId: string, accountId: string, categoryId: string, deleted = false) =>
      insert(`transactions`, {
        group_id: groupId,
        account_id: accountId,
        category_id: categoryId,
        kind: 1,
        account_amount: -1000,
        amount: -1000,
        currency: `EUR`,
        date: `2026-11-02`,
        deleted_at: deleted ? new Date() : null,
        ...written,
      }),
    rule: (groupId: string, accountId: string, categoryId: string) =>
      insert(`recurring_rules`, {
        group_id: groupId,
        account_id: accountId,
        category_id: categoryId,
        kind: 1,
        amount: 1000,
        currency: `EUR`,
        rrule: `FREQ=MONTHLY;BYMONTHDAY=1`,
        start_date: `2026-11-01`,
        ...written,
      }),
    limits: async (groupId: string, categoryId: string, months: Record<string, number | null>) => {
      for (const [month, amount] of Object.entries(months)) {
        await insert(`budgets`, {
          group_id: groupId,
          category_id: categoryId,
          month: `${month}-01`,
          amount,
          currency: amount === null ? null : `EUR`,
          ...written,
        })
      }
    },
    limitsOf: async (categoryId: string) =>
      Object.fromEntries(
        (await sql<{ month: string; amount: string | null }[]>`
          SELECT to_char(month, 'YYYY-MM') AS month, amount::text AS amount FROM budgets
          WHERE category_id = ${categoryId} ORDER BY month
        `).map(({ month, amount }) => [month, amount === null ? null : Number(amount)]),
      ),
    categoriesOf: async (groupId: string) => [
      ...await sql<
        {
          id: string
          name: string
          parentId: string | null
          icon: string
          archived: boolean
          aliases: string[]
          version: number
        }[]
      >`
        SELECT id, name, parent_id, icon, archived_at IS NOT NULL AS archived, aliases, version
        FROM categories WHERE group_id = ${groupId} ORDER BY name
      `,
    ],
    insert,
  }
}

async function refusal(promise: Promise<unknown>): Promise<unknown> {
  return await promise.then(
    () => Promise.reject(new Error(`expected the move to be refused`)),
    (error) => error,
  )
}

Deno.test(`moving a household into one with equal categories (#939)`, async (t) => {
  await withSchema(async (sql) => {
    await t.step(`two households with the starter categories keep each of them once`, async () => {
      const { user, from, to, move, categoriesOf } = await households(sql)
      const repository = new PostgresCategoryRepository(sql)
      for (const groupId of [from, to]) {
        for (const { children = [], key, kind, icon, color } of STARTER_CATEGORIES) {
          const top = uuidV7()
          const shared = { groupId, kind, allowance: null }
          await repository.create(
            { ...shared, id: top, name: key, icon, color, parentId: null },
            user,
          )
          for (const child of children) {
            await repository.create({
              ...shared,
              id: uuidV7(),
              name: child.key,
              icon: child.icon,
              color: child.color,
              parentId: top,
            }, user)
          }
        }
      }
      const theirs = await categoriesOf(to)

      // The plan is full of the target's own categories: joining adds none, so it never refuses.
      const result = await move({ ...NO_CAP, maxCategories: 1 })

      expect(result).toMatchObject({
        moved: theirs.length,
        counts: { categories: 0, categoriesMerged: theirs.length, limitsKept: 0 },
      })
      expect(await categoriesOf(from)).toEqual([])
      expect(await categoriesOf(to)).toEqual(theirs)
    })

    await t.step(
      `entries, split parts, repeating entries, envelope moves and payee memory name the target's category`,
      async () => {
        const { from, to, move, category, account, entry, rule, insert, categoriesOf } =
          await households(sql)
        const food = await category(from, `Food`, { icon: `car` })
        const groceries = await category(from, `groceries`, { parentId: food })
        const snacks = await category(from, `Snacks`, { parentId: food })
        const theirFood = await category(to, `FÓOD`)
        const theirGroceries = await category(to, `Groceries`, { parentId: theirFood })
        const main = await account(from)
        const ids = [
          await entry(from, main, food),
          await entry(from, main, groceries),
          await entry(from, main, snacks),
          await entry(from, main, groceries, true),
        ]
        for (const [position, categoryId] of [food, groceries, snacks].entries()) {
          await sql`
            INSERT INTO transaction_parts (transaction_id, group_id, position, category_id, amount,
              account_amount)
            VALUES (${ids[0]}, ${from}, ${position}, ${categoryId}, -100, -100)
          `
        }
        const repeating = await rule(from, main, groceries)
        const envelopeMove = await insert(`budget_moves`, {
          group_id: from,
          month: `2026-11-01`,
          from_category_id: food,
          to_category_id: groceries,
          amount: 100,
          currency: `EUR`,
          change_sequence: 1,
        })
        await insert(`payee_memory`, { group_id: from, payee_key: `lidl`, category_id: groceries })

        const result = await move()

        expect(result.counts).toMatchObject({
          transactions: 4,
          recurringRules: 1,
          categories: 1,
          categoriesMerged: 2,
        })
        const entries = await sql<{ id: string; categoryId: string }[]>`
          SELECT id, category_id FROM transactions WHERE group_id = ${to}
        `
        const categoryOf = new Map(entries.map((row) => [row.id, row.categoryId]))
        expect(ids.map((id) => categoryOf.get(id)))
          .toEqual([theirFood, theirGroceries, snacks, theirGroceries])
        const parts = await sql<{ categoryId: string }[]>`
          SELECT category_id FROM transaction_parts WHERE transaction_id = ${ids[0]}
          ORDER BY position
        `
        expect(parts.map((part) => part.categoryId)).toEqual([theirFood, theirGroceries, snacks])
        expect([
          ...await sql`SELECT category_id FROM recurring_rules WHERE id = ${repeating}`,
          ...await sql`SELECT category_id FROM payee_memory WHERE group_id = ${to}`,
          ...await sql`
            SELECT from_category_id, to_category_id FROM budget_moves WHERE id = ${envelopeMove}
          `,
        ]).toEqual([
          { categoryId: theirGroceries },
          { categoryId: theirGroceries },
          { fromCategoryId: theirFood, toCategoryId: theirGroceries },
        ])
        // The target's name and icon stay; the subcategory only the source had sits under it.
        expect(
          (await categoriesOf(to)).map(({ id, parentId, icon }) => ({ id, parentId, icon })),
        ).toEqual([
          { id: theirFood, parentId: null, icon: `tag` },
          { id: theirGroceries, parentId: theirFood, icon: `tag` },
          { id: snacks, parentId: theirFood, icon: `tag` },
        ])
      },
    )

    await t.step(
      `a category of the other kind or under another parent is not the same one`,
      async () => {
        const { from, to, move, category, categoriesOf } = await households(sql)
        const ours = [
          await category(from, `Gifts`, { kind: CategoryKind.INCOME }),
          await category(from, `Books`),
        ]
        await category(to, `Gifts`)
        const fun = await category(to, `Fun`)
        await category(to, `Books`, { parentId: fun })

        const result = await move()

        expect(result.counts).toMatchObject({ categories: 2, categoriesMerged: 0 })
        const moved = (await categoriesOf(to)).map(({ id }) => id)
        expect(moved).toHaveLength(5)
        expect(moved).toEqual(expect.arrayContaining(ours))
      },
    )

    await t.step(
      `a category in use in either household is in use, and keeps the search words of both`,
      async () => {
        const { from, to, move, category, categoriesOf } = await households(sql)
        const food = await category(from, `Food`, { aliases: [`lidl`, `Rewe`] })
        await category(from, `Groceries`, { parentId: food })
        await category(from, `Travel`, { archived: true })
        await category(from, `Old`, { archived: true })
        const theirFood = await category(to, `Food`, { archived: true, aliases: [`Lidl`] })
        await category(to, `Groceries`, { parentId: theirFood, archived: true })
        await category(to, `Travel`)
        await category(to, `Old`, { archived: true })

        await move()

        expect(
          (await categoriesOf(to)).map(({ name, archived, aliases, version }) => ({
            name,
            archived,
            aliases,
            version,
          })),
        ).toEqual([
          { name: `Food`, archived: false, aliases: [`Lidl`, `Rewe`], version: 2 },
          { name: `Groceries`, archived: false, aliases: [], version: 2 },
          { name: `Old`, archived: true, aliases: [], version: 1 },
          { name: `Travel`, archived: false, aliases: [], version: 1 },
        ])
      },
    )

    await t.step(
      `bringing an archived category back counts against the target's plan, and a refusal changes nothing`,
      async () => {
        const { from, to, move, category, account, entry, limits, limitsOf, categoriesOf } =
          await households(sql)
        const food = await category(from, `Food`)
        const spent = await entry(from, await account(from), food)
        await limits(from, food, { "2026-11": 300 })
        const theirFood = await category(to, `Food`, { archived: true })
        await category(to, `Travel`)
        await limits(to, theirFood, { "2026-11": 400 })

        const refused = await refusal(move({ ...NO_CAP, maxCategories: 1 }))

        expect(refused).toMatchObject({ code: `PLAN_LIMIT_REACHED`, entitlement: `maxCategories` })
        expect((await categoriesOf(from)).map(({ id }) => id)).toEqual([food])
        expect((await categoriesOf(to)).map(({ archived }) => archived)).toEqual([true, false])
        expect([...await sql`SELECT group_id, category_id FROM transactions WHERE id = ${spent}`])
          .toEqual([{ groupId: from, categoryId: food }])
        expect(await limitsOf(food)).toEqual({ "2026-11": 300 })

        expect((await move({ ...NO_CAP, maxCategories: 2 })).counts)
          .toMatchObject({ categoriesMerged: 1 })
      },
    )

    await t.step(
      `bringing an archived category back stops at the household's own cap`,
      async () => {
        const { from, to, move, category } = await households(sql)
        await category(from, `Food`)
        await category(to, `Food`, { archived: true })
        for (let n = 0; n < CATEGORY_MAX_PER_GROUP; n++) await category(to, `Full ${n}`)

        expect(await refusal(move())).toMatchObject({ code: `CATEGORY_LIMIT_REACHED` })
      },
    )

    await t.step(
      `where both have a monthly limit the target's stays, and the source's fills the other months`,
      async () => {
        const { from, to, move, category, limits, limitsOf } = await households(sql)
        const food = await category(from, `Food`)
        const theirFood = await category(to, `Food`)
        // The source's limit is 300 from September, 350 from November and 500 from December. The
        // target's is 400 from October until it is removed in December.
        await limits(from, food, { "2026-09": 300, "2026-11": 350, "2026-12": 500 })
        await limits(to, theirFood, { "2026-10": 400, "2026-12": null })
        // No row of the two falls in one month, and the source's limit still runs when the
        // target's ends.
        const fun = await category(from, `Fun`)
        const theirFun = await category(to, `Fun`)
        await limits(from, fun, { "2026-09": 100 })
        await limits(to, theirFun, { "2026-10": 200, "2026-12": null })
        // Only the source has a limit here.
        const travel = await category(from, `Travel`)
        const theirTravel = await category(to, `Travel`)
        await limits(from, travel, { "2026-10": 50 })
        await limits(to, theirTravel, { "2026-09": null })

        const result = await move()

        expect(result.counts).toMatchObject({ budgets: 3, categoriesMerged: 3, limitsKept: 2 })
        expect(await limitsOf(theirFood)).toEqual({
          "2026-09": 300,
          "2026-10": 400,
          "2026-12": 500,
        })
        expect(await limitsOf(theirFun)).toEqual({ "2026-09": 100, "2026-10": 200, "2026-12": 100 })
        expect(await limitsOf(theirTravel)).toEqual({ "2026-09": null, "2026-10": 50 })
      },
    )

    await t.step(
      `in months the target budgets with envelopes, only an assignment in the same month gives way`,
      async () => {
        const { from, to, move, category, limits, limitsOf, insert } = await households(sql)
        const food = await category(from, `Food`)
        const theirFood = await category(to, `Food`)
        await insert(`budget_methods`, {
          group_id: to,
          month: `2026-10-01`,
          method: BudgetMethod.ENVELOPES,
          change_sequence: 1,
        })
        await limits(from, food, { "2026-10": 300, "2026-11": 350, "2026-12": 500 })
        await limits(to, theirFood, { "2026-10": 400, "2026-12": null })

        const result = await move()

        expect(result.counts).toMatchObject({ limitsKept: 1 })
        expect(await limitsOf(theirFood)).toEqual({
          "2026-10": 400,
          "2026-11": 350,
          "2026-12": 500,
        })
      },
    )

    await t.step(
      `an import waiting to be saved names the target's category`,
      async () => {
        const { user, from, to, move, category, insert } = await households(sql)
        const food = await category(from, `Food`)
        const theirFood = await category(to, `Food`)
        const waiting = await insert(`imports`, {
          group_id: from,
          user_id: user,
          kind: `statement`,
          status: 2,
          file_name: `november.csv`,
          file_size: 1,
          options: sql.json({ expenseCategoryId: food }),
          choices: sql.json({ 3: { category: food } }),
        })

        await move()

        expect([...await sql`SELECT group_id, options, choices FROM imports WHERE id = ${waiting}`])
          .toEqual([{
            groupId: to,
            options: { expenseCategoryId: theirFood },
            choices: { 3: { category: theirFood } },
          }])
      },
    )
  })
})
