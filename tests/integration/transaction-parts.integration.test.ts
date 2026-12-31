/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { RATE_SOURCES } from "@domain/money"
import { type Transaction, TransactionKind } from "@domain/transactions"
import { accountBalance } from "@server/accounts/account-balance.ts"
import { readGroupChanges } from "@server/groups/group-changes.ts"
import { transactionChanges } from "@server/transactions/transaction-changes.ts"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresRateRepository } from "@server/money/postgres-rate-repository.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { purgeDeletedTransactions } from "@server/transactions/purge-deleted-transactions.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { team, withSchema } from "./group-team.ts"

/**
 * An entry's split parts against a real Postgres built from schema.sql. The rest of the entry
 * tests are in `transactions.integration.test.ts`. Needs `DB_HOST`, `DB_USER`, `DB_PASS` and
 * `DB_NAME` (recipe in docs/handoff.md); it fails when they are missing rather than skipping.
 */

async function refusal(promise: Promise<unknown>): Promise<unknown> {
  return await promise.then(() => null, (error) => error)
}

/** Rates against the euro, as the daily fetch stores them. */
async function rates(
  sql: postgres.Sql,
  date: string,
  source: string,
  quotes: Record<string, string>,
) {
  await new PostgresRateRepository(sql).insert(
    Object.entries(quotes).map(([quote, rate]) => ({ base: "EUR", quote, rate, date, source })),
    new Date(),
    (_rate, problem) => {
      throw new Error(problem)
    },
  )
}

Deno.test("an entry's split parts against Postgres (#113)", async (t) => {
  await withSchema(async (sql) => {
    const transactions = new PostgresTransactionRepository(sql)

    /** A household with an account in `currency`, two expense categories and an income one. */
    async function household(currency = "USD") {
      const members = await team(sql)
      const { groupId, owner } = members
      const { account } = await new PostgresAccountRepository(sql).create({
        groupId,
        id: uuidV7(),
        name: "Main",
        kind: AccountKind.BANK,
        currency,
        startingBalance: 0,
        allowance: null,
      }, owner)
      const category = async (name: string, kind: CategoryKind) =>
        (await new PostgresCategoryRepository(sql).create({
          groupId,
          id: uuidV7(),
          name,
          kind,
          icon: "utensils" as CategoryIcon,
          color: "#c2410c",
          parentId: null,
          allowance: null,
        }, owner)).category.id
      const food = await category("Food", CategoryKind.EXPENSE)
      const home = await category("Home", CategoryKind.EXPENSE)
      const salary = await category("Salary", CategoryKind.INCOME)
      const fields = {
        groupId,
        accountId: account.id,
        categoryId: food,
        kind: TransactionKind.EXPENSE,
        amount: 100,
        currency,
        memo: "",
        date: "2026-11-05",
      }
      const create = (more: Record<string, unknown> = {}) =>
        transactions.create(
          { ...fields, id: uuidV7(), allowance: null, ...more } as Parameters<
            typeof transactions.create
          >[0],
          owner,
        )
      const update = (id: string, expectedVersion: number, more: Record<string, unknown> = {}) =>
        transactions.update(
          { ...fields, id, expectedVersion, ...more } as Parameters<typeof transactions.update>[0],
          owner,
        )
      return { ...members, account, food, home, salary, fields, create, update, category }
    }

    /** The first field error code of a refused write, or the error's own code. */
    const refusedWith = async (promise: Promise<unknown>) => {
      const error = await refusal(promise) as
        | { code: string; fields?: { parts?: { code: string } } }
        | null
      return error && { code: error.code, part: error.fields?.parts?.code }
    }
    const rowsOf = async (id: string) =>
      await sql`SELECT position FROM transaction_parts WHERE transaction_id = ${id}`

    await t.step("a create with no parts or an empty list saves the entry unsplit", async () => {
      const h = await household()

      const plain = (await h.create()).transaction
      const empty = (await h.create({ parts: [] })).transaction

      expect(plain.parts).toEqual([])
      expect(empty.parts).toEqual([])
      expect(await rowsOf(empty.id)).toHaveLength(0)
    })

    await t.step("a create refuses 1 part and 21 parts as partsCount", async () => {
      const h = await household()
      const one = [{ categoryId: h.food, amount: 100 }]
      const many = Array.from({ length: 21 }, (_, n) => ({
        categoryId: n === 0 ? h.food : uuidV7(),
        amount: 1,
      }))

      expect(await refusedWith(h.create({ parts: one }))).toEqual({
        code: "INVALID_REQUEST",
        part: "partsCount",
      })
      expect(await refusedWith(h.create({ amount: 21, parts: many }))).toEqual({
        code: "INVALID_REQUEST",
        part: "partsCount",
      })
    })

    await t.step("a create refuses a category twice as partsDuplicate", async () => {
      const h = await household()

      expect(
        await refusedWith(h.create({
          parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.food, amount: 30 }],
        })),
      ).toEqual({ code: "INVALID_REQUEST", part: "partsDuplicate" })
    })

    await t.step("a create refuses parts that add up to less or more as partsSum", async () => {
      const h = await household()

      for (const second of [29, 31]) {
        expect(
          await refusedWith(h.create({
            parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: second }],
          })),
        ).toEqual({ code: "INVALID_REQUEST", part: "partsSum" })
      }
    })

    await t.step("a create refuses a first part that is not the entry's category", async () => {
      const h = await household()

      expect(
        await refusedWith(h.create({
          parts: [{ categoryId: h.home, amount: 70 }, { categoryId: h.food, amount: 30 }],
        })),
      ).toEqual({ code: "INVALID_REQUEST", part: "partsCategory" })
    })

    await t.step(
      "a create refuses a part's category of another household or an unknown one, and writes nothing",
      async () => {
        const h = await household()
        const other = await household()

        for (const stranger of [other.home, uuidV7()]) {
          expect(
            await refusedWith(h.create({
              parts: [{ categoryId: h.food, amount: 70 }, { categoryId: stranger, amount: 30 }],
            })),
          ).toEqual({ code: "CATEGORY_NOT_FOUND", part: "notFound" })
        }
        expect(await sql`SELECT 1 FROM transaction_parts WHERE group_id = ${h.groupId}`)
          .toHaveLength(0)
        expect(await transactions.count(h.groupId)).toBe(0)
      },
    )

    await t.step(
      "a create of an expense with a part in an income category is a kind mismatch, and writes nothing",
      async () => {
        const h = await household()

        expect(
          await refusedWith(h.create({
            parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.salary, amount: 30 }],
          })),
        ).toEqual({ code: "CATEGORY_KIND_MISMATCH", part: "kindMismatch" })
        expect(await transactions.count(h.groupId)).toBe(0)
        expect(await sql`SELECT 1 FROM transaction_parts WHERE group_id = ${h.groupId}`)
          .toHaveLength(0)
      },
    )

    await t.step(
      "a create of an expense of 100 split 70/30 stores signed parts in order",
      async () => {
        const h = await household()

        const { transaction: created } = await h.create({
          parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
        })

        const expected = [
          { categoryId: h.food, amount: -70, accountAmount: -70 },
          { categoryId: h.home, amount: -30, accountAmount: -30 },
        ]
        expect(created).toMatchObject({ amount: -100, accountAmount: -100, parts: expected })
        expect((await transactions.get(h.groupId, created.id))?.parts).toEqual(expected)
        expect((await transactions.list(h.groupId, {}, { limit: 10 })).transactions[0].parts)
          .toEqual(expected)
      },
    )

    await t.step(
      "a create in a foreign currency shares an odd account amount by the largest remainder",
      async () => {
        const h = await household("USD")
        await rates(sql, "2026-11-05", RATE_SOURCES.fallback, { USD: "1.1", JPY: "160" })

        // 5001 JPY at 1.1 / 160 = 34.3819 USD, which stores as 3438 cents.
        const { transaction: created } = await h.create({
          amount: 5001,
          currency: "JPY",
          parts: [{ categoryId: h.food, amount: 2500 }, { categoryId: h.home, amount: 2501 }],
        })

        expect(created).toMatchObject({ amount: -5001, accountAmount: -3438, converted: true })
        const shares = created.parts.map((part) => part.accountAmount)
        expect(shares.reduce((a, b) => a + b, 0)).toBe(-3438)
        expect(shares).toEqual([-1719, -1719])
        expect(created.parts.map((part) => part.amount)).toEqual([-2500, -2501])
      },
    )

    await t.step(
      "an update that leaves parts out keeps them and raises the version when only the memo changes",
      async () => {
        const h = await household()
        const { transaction: created } = await h.create({
          parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
        })

        const edited = await h.update(created.id, 1, { memo: "Bill" })

        expect(edited).toMatchObject({ version: 2, memo: "Bill" })
        expect(edited.parts).toEqual(created.parts)
      },
    )

    await t.step(
      "an update that leaves parts out and changes the amount is refused as partsStale and changes nothing",
      async () => {
        const h = await household()
        const { transaction: created } = await h.create({
          parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
        })

        expect(await refusedWith(h.update(created.id, 1, { amount: 120 }))).toEqual({
          code: "INVALID_REQUEST",
          part: "partsStale",
        })
        expect(await transactions.get(h.groupId, created.id)).toEqual(created)
      },
    )

    await t.step(
      "an update that leaves parts out and changes the kind so a part's category no longer fits is refused as partsStale",
      async () => {
        const h = await household()
        // An income takes an expense category as a refund, but an expense takes no income one.
        const { transaction: created } = await h.create({
          kind: TransactionKind.INCOME,
          parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.salary, amount: 30 }],
        })

        expect(await refusedWith(h.update(created.id, 1, { kind: TransactionKind.EXPENSE })))
          .toEqual({ code: "INVALID_REQUEST", part: "partsStale" })
        expect(await transactions.get(h.groupId, created.id)).toEqual(created)
      },
    )

    await t.step("an update with an empty parts list removes the split", async () => {
      const h = await household()
      const { transaction: created } = await h.create({
        parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
      })

      const edited = await h.update(created.id, 1, { parts: [] })

      expect(edited.parts).toEqual([])
      expect(await rowsOf(created.id)).toHaveLength(0)
    })

    await t.step("an update with new parts replaces the set", async () => {
      const h = await household()
      const { transaction: created } = await h.create({
        parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
      })

      const edited = await h.update(created.id, 1, {
        amount: 90,
        parts: [{ categoryId: h.food, amount: 90 - 40 }, { categoryId: h.home, amount: 40 }],
      })
      const split = await h.update((await h.create()).transaction.id, 1, {
        parts: [{ categoryId: h.food, amount: 60 }, { categoryId: h.home, amount: 40 }],
      })

      expect(edited.parts).toEqual([
        { categoryId: h.food, amount: -50, accountAmount: -50 },
        { categoryId: h.home, amount: -40, accountAmount: -40 },
      ])
      expect(split.parts.map((part) => part.amount)).toEqual([-60, -40])
    })

    await t.step(
      "an update that leaves parts out and moves the entry to an account of another currency shares the new account amount",
      async () => {
        const h = await household("USD")
        await rates(sql, "2026-11-05", RATE_SOURCES.fallback, { USD: "1.1" })
        const { account: euros } = await new PostgresAccountRepository(sql).create({
          groupId: h.groupId,
          id: uuidV7(),
          name: "Euros",
          kind: AccountKind.BANK,
          currency: "EUR",
          startingBalance: 0,
          allowance: null,
        }, h.owner)
        const { transaction: created } = await h.create({
          parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
        })

        const moved = await h.update(created.id, 1, { accountId: euros.id })

        expect(moved.accountAmount).not.toBe(created.accountAmount)
        expect(moved.parts.map((part) => part.amount)).toEqual([-70, -30])
        expect(moved.parts.map((part) => part.accountAmount)).not.toEqual([-70, -30])
        expect(moved.parts.reduce((sum, part) => sum + part.accountAmount, 0)).toBe(
          moved.accountAmount,
        )
        expect((await transactions.get(h.groupId, created.id))?.parts).toEqual(moved.parts)
      },
    )

    await t.step("the parts are read back in the order sent, not by category id", async () => {
      const h = await household()
      const last = await h.category("Fun", CategoryKind.EXPENSE)
      // Ids rise with creation: food < home < last, so the order sent differs from the id order.
      const sent = [
        { categoryId: last, amount: 50 },
        { categoryId: h.food, amount: 30 },
        { categoryId: h.home, amount: 20 },
      ]

      const { transaction: created } = await h.create({ categoryId: last, parts: sent })

      const order = [last, h.food, h.home]
      expect(created.parts.map((part) => part.categoryId)).toEqual(order)
      // A rewritten row moves to the end of the table, and a table scan (no index) then reads the
      // first part last unless the read orders by position.
      await sql`UPDATE transaction_parts SET amount = amount WHERE transaction_id = ${created.id} AND position = 0`
      const scan = await sql.reserve()
      try {
        await scan`SET enable_indexscan = off`
        await scan`SET enable_bitmapscan = off`
        const read = await new PostgresTransactionRepository(scan as unknown as typeof sql).get(
          h.groupId,
          created.id,
        )
        expect(read?.parts.map((part) => part.categoryId)).toEqual(order)
      } finally {
        scan.release()
      }
    })

    await t.step("deleting a household that holds a split entry removes its parts", async () => {
      const h = await household()
      const { transaction: created } = await h.create({
        parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
      })

      await sql`DELETE FROM groups WHERE id = ${h.groupId}`

      expect(await rowsOf(created.id)).toHaveLength(0)
      expect(await sql`SELECT 1 FROM categories WHERE group_id = ${h.groupId}`).toHaveLength(0)
    })

    await t.step("a delete and a restore leave the parts as they were", async () => {
      const h = await household()
      const { transaction: created } = await h.create({
        parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
      })

      const deleted = await transactions.delete(
        { groupId: h.groupId, id: created.id, expectedVersion: 1 },
        h.owner,
      )
      expect(deleted.parts).toEqual(created.parts)
      expect((await transactions.listDeleted(h.groupId, 10))[0].parts).toEqual(created.parts)

      const restored = await transactions.restore(
        { groupId: h.groupId, id: created.id, allowance: null, accountAllowance: null },
        h.owner,
      )
      expect(restored.parts).toEqual(created.parts)
    })

    await t.step("the purge of a deleted entry removes its parts", async () => {
      const h = await household()
      const { transaction: created } = await h.create({
        parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
      })
      await transactions.delete(
        { groupId: h.groupId, id: created.id, expectedVersion: 1 },
        h.owner,
      )

      await purgeDeletedTransactions(sql, new Date(Date.now() + 40 * 86_400_000))

      expect(await rowsOf(created.id)).toHaveLength(0)
    })

    await t.step("the changes pull sends each entry with its parts", async () => {
      const h = await household()
      const { transaction: created } = await h.create({
        parts: [{ categoryId: h.food, amount: 70 }, { categoryId: h.home, amount: 30 }],
      })

      const answer = await readGroupChanges(sql, [transactionChanges], h.groupId, 0)

      if (answer?.status !== `changes`) throw new Error(`Expected a page, got ${answer?.status}`)
      expect((answer.upserts.transactions as Transaction[])[0].parts).toEqual(created.parts)
    })

    const month = ["2026-11-01", "2026-11-30"] as const
    const split = (h: { food: string; home: string }, food = 70, home = 30) => [
      { categoryId: h.food, amount: food },
      { categoryId: h.home, amount: home },
    ]
    const spentOf = (ledger: Awaited<ReturnType<typeof transactions.ledger>>) =>
      Object.fromEntries(ledger.categories.map((row) => [row.categoryId, row.spending]))

    await t.step("the ledger counts an unsplit entry whole in its category", async () => {
      const h = await household()
      await h.create()

      const ledger = await transactions.ledger(h.groupId, "USD", ...month)

      expect(spentOf(ledger)).toEqual({ [h.food]: 100 })
      expect(ledger.spending).toBe(100)
    })

    await t.step(
      "the ledger counts an unsplit foreign entry in the account's currency",
      async () => {
        const h = await household("USD")
        await rates(sql, "2026-11-05", RATE_SOURCES.fallback, { USD: "1.1", JPY: "160" })
        await h.create({ amount: 5001, currency: "JPY" })

        const ledger = await transactions.ledger(h.groupId, "USD", ...month)

        expect(spentOf(ledger)).toEqual({ [h.food]: 3438 })
      },
    )

    await t.step("the ledger counts each part of a split entry in its own category", async () => {
      const h = await household()
      await h.create({ parts: split(h) })

      const ledger = await transactions.ledger(h.groupId, "USD", ...month)

      expect(spentOf(ledger)).toEqual({ [h.food]: 70, [h.home]: 30 })
      expect(ledger.spending).toBe(100)
    })

    await t.step(
      "the ledger counts a foreign split by each part's account amount, adding up to the entry's",
      async () => {
        const h = await household("USD")
        await rates(sql, "2026-11-05", RATE_SOURCES.fallback, { USD: "1.1", JPY: "160" })
        await h.create({ amount: 5001, currency: "JPY", parts: split(h, 2500, 2501) })

        const ledger = await transactions.ledger(h.groupId, "USD", ...month)

        expect(spentOf(ledger)).toEqual({ [h.food]: 1719, [h.home]: 1719 })
        expect(ledger.spending).toBe(3438)
      },
    )

    await t.step(
      "the ledger converts each part of a split in another account currency at the day's rate",
      async () => {
        const h = await household("USD")
        await rates(sql, "2026-11-05", RATE_SOURCES.fallback, { USD: "1.1" })
        await h.create({ amount: 3300, parts: split(h, 1100, 2200) })

        const ledger = await transactions.ledger(h.groupId, "EUR", ...month)

        expect(spentOf(ledger)).toEqual({ [h.food]: 1000, [h.home]: 2000 })
        expect(ledger.spending).toBe(3000)
      },
    )

    await t.step("the ledger counts a deleted split entry nowhere", async () => {
      const h = await household()
      const { transaction } = await h.create({ parts: split(h) })
      await transactions.delete(
        { groupId: h.groupId, id: transaction.id, expectedVersion: 1 },
        h.owner,
      )

      const ledger = await transactions.ledger(h.groupId, "USD", ...month)

      expect(ledger.categories).toEqual([])
      expect(ledger.spending).toBe(0)
    })

    await t.step("the ledger counts each part of a split income as income", async () => {
      const h = await household()
      const bonus = await h.category("Bonus", CategoryKind.INCOME)
      await h.create({
        kind: TransactionKind.INCOME,
        categoryId: h.salary,
        parts: [{ categoryId: h.salary, amount: 60 }, { categoryId: bonus, amount: 40 }],
      })

      const ledger = await transactions.ledger(h.groupId, "USD", ...month)

      expect(ledger.income).toBe(100)
      expect(ledger.spending).toBe(0)
    })

    await t.step(
      "the list by category shows an entry once, by its own category or a part",
      async () => {
        const h = await household()
        const { transaction: both } = await h.create({ parts: split(h) })
        const { transaction: plain } = await h.create({ categoryId: h.home })
        const { transaction: gone } = await h.create({ parts: split(h) })
        await transactions.delete(
          { groupId: h.groupId, id: gone.id, expectedVersion: 1 },
          h.owner,
        )
        const idsIn = async (categoryId: string) =>
          (await transactions.list(h.groupId, { categoryId }, { limit: 50 })).transactions
            .map((entry) => entry.id).sort()

        expect(await idsIn(h.food)).toEqual([both.id])
        expect(await idsIn(h.home)).toEqual([both.id, plain.id].sort())
        expect(await idsIn(h.salary)).toEqual([])
      },
    )

    await t.step("an account's balance is the same after splitting an entry", async () => {
      const h = await household()
      const { transaction } = await h.create()
      const balance = async () =>
        (await sql`SELECT ${
          accountBalance(sql)
        } AS balance FROM accounts WHERE id = ${h.account.id}`)[0]
          .balance

      const before = await balance()
      await h.update(transaction.id, 1, { parts: split(h) })

      expect(await balance()).toBe(before)
      expect(before).toBe(`-100`)
    })
  })
})
