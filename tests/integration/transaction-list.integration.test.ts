/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { AccountKind } from "@domain/accounts"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { type Transaction, TransactionKind } from "@domain/transactions"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { team, withSchema } from "./group-team.ts"

/**
 * The entry list against a real Postgres built from schema.sql: its order, its keyset paging, its
 * filters and the tenant boundary. The token routes that serve it are tested in
 * `apps/api/routes/token-api-finance.test.ts`. Needs `DB_HOST`, `DB_USER`, `DB_PASS` and `DB_NAME`
 * (recipe in docs/handoff.md); it fails when they are missing rather than skipping.
 */
Deno.test("the entry list against Postgres", async (t) => {
  await withSchema(async (sql) => {
    const accounts = new PostgresAccountRepository(sql)
    const categories = new PostgresCategoryRepository(sql)
    const transactions = new PostgresTransactionRepository(sql)

    /** A household with one USD account and one expense and one income category. */
    async function household() {
      const members = await team(sql)
      const account = async (name: string) =>
        (await accounts.create({
          groupId: members.groupId,
          id: uuidV7(),
          name,
          kind: AccountKind.BANK,
          currency: `USD`,
          startingBalance: 0,
          allowance: null,
        }, members.owner)).account.id
      const category = async (name: string, kind: CategoryKind) =>
        (await categories.create({
          groupId: members.groupId,
          id: uuidV7(),
          name,
          kind,
          icon: `utensils` as CategoryIcon,
          color: `#c2410c`,
          parentId: null,
          allowance: null,
        }, members.owner)).category.id
      const main = await account(`Main`)
      const food = await category(`Food`, CategoryKind.EXPENSE)
      const salary = await category(`Salary`, CategoryKind.INCOME)
      /** Writes an entry as the owner, a 12.34 expense in Food unless told otherwise. */
      const entry = async (more: Record<string, unknown>) =>
        (await transactions.create(
          {
            groupId: members.groupId,
            id: uuidV7(),
            accountId: main,
            categoryId: food,
            kind: TransactionKind.EXPENSE,
            amount: 1234,
            currency: `USD`,
            memo: ``,
            allowance: null,
            ...more,
          } as Parameters<typeof transactions.create>[0],
          members.owner,
        )).transaction
      return { ...members, main, salary, account, entry }
    }

    await t.step(
      `pages live entries by date then id, both descending, with each filter, inside its household only`,
      async () => {
        const h = await household()
        const other = await household()
        const second = await h.account(`Savings`)
        // Three entries share 3 November, so a page boundary falls inside one day.
        const a = await h.entry({ date: `2026-11-01` })
        const b = await h.entry({ date: `2026-11-03` })
        const c = await h.entry({ date: `2026-11-03`, accountId: second })
        const d = await h.entry({
          date: `2026-11-03`,
          kind: TransactionKind.INCOME,
          categoryId: h.salary,
        })
        const e = await h.entry({ date: `2026-11-05` })
        const gone = await h.entry({ date: `2026-11-04` })
        await transactions.delete({ groupId: h.groupId, id: gone.id, expectedVersion: 1 }, h.owner)
        const foreign = await other.entry({ date: `2026-11-03` })

        const newestFirst = (...entries: Transaction[]) =>
          entries.toSorted((x, y) => y.date.localeCompare(x.date) || (x.id < y.id ? 1 : -1))
            .map((entry) => entry.id)
        const ids = async (filters = {}, limit = 100, after?: { date: string; id: string }) => {
          const page = await transactions.list(h.groupId, filters, { limit, after })
          return { ids: page.transactions.map((entry) => entry.id), next: page.nextPageKey }
        }

        // The deleted entry and the other household's are absent.
        const all = newestFirst(a, b, c, d, e)
        expect(await ids()).toEqual({ ids: all, next: null })

        const pages: string[] = []
        let after: { date: string; id: string } | undefined
        do {
          const page = await ids({}, 2, after)
          expect(page.ids.length).toBeLessThanOrEqual(2)
          pages.push(...page.ids)
          after = page.next ?? undefined
        } while (after)
        expect(pages).toEqual(all)

        expect((await ids({ from: `2026-11-03` })).ids).toEqual(newestFirst(b, c, d, e))
        expect((await ids({ to: `2026-11-03` })).ids).toEqual(newestFirst(a, b, c, d))
        expect((await ids({ accountId: second })).ids).toEqual([c.id])
        expect((await ids({ categoryId: h.salary })).ids).toEqual([d.id])
        expect((await ids({ kind: TransactionKind.EXPENSE })).ids).toEqual(newestFirst(a, b, c, e))
        // Another household's account names no entry here, and its own list holds only its entry.
        expect((await ids({ accountId: other.main })).ids).toEqual([])
        const foreignList = await transactions.list(other.groupId, {}, { limit: 10 })
        expect(foreignList.transactions.map((entry) => entry.id)).toEqual([foreign.id])
      },
    )
  })
})
