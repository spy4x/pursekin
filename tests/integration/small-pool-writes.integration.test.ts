/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import { RATE_SOURCES } from "@domain/money"
import { TransactionKind } from "@domain/transactions"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresRateRepository } from "@server/money/postgres-rate-repository.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { PostgresTransferRepository } from "@server/transfers/postgres-transfer-repository.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { team, within, withPool, withSchema } from "./group-team.ts"

/**
 * Entry and transfer writes in another currency on a pool smaller than the writes made at once,
 * against a real Postgres built from schema.sql. Needs `DB_HOST`, `DB_USER`, `DB_PASS` and
 * `DB_NAME` (recipe in docs/handoff.md); it fails when they are missing rather than skipping.
 */

/** Rates against the euro on 5 November, as the daily fetch stores them. */
async function rates(sql: postgres.Sql, quotes: Record<string, string>) {
  await new PostgresRateRepository(sql).insert(
    Object.entries(quotes).map(([quote, rate]) => ({
      base: "EUR",
      quote,
      rate,
      date: "2026-11-05",
      source: RATE_SOURCES.ecb,
    })),
    new Date(),
    (_rate, problem) => {
      throw new Error(problem)
    },
  )
}

/** A dollar account of the household's, or one in `currency`, made by its owner. */
async function account(
  sql: postgres.Sql,
  groupId: string,
  owner: number,
  name: string,
  currency = "USD",
): Promise<string> {
  return (await new PostgresAccountRepository(sql).create({
    groupId,
    id: uuidV7(),
    name,
    kind: AccountKind.BANK,
    currency,
    startingBalance: 0,
    allowance: null,
  }, owner)).account.id
}

Deno.test("foreign-currency entry writes on a small pool", async (t) => {
  await withSchema(async (sql) => {
    // 5000 yen is 37.50 dollars, 6000 yen is 45.00.
    await rates(sql, { USD: "1.2", JPY: "160" })

    /** A dollar household, and the fields of a new 5000 yen expense in it. */
    async function household() {
      const members = await team(sql)
      const main = await account(sql, members.groupId, members.owner, "Main")
      const category = (await new PostgresCategoryRepository(sql).create({
        groupId: members.groupId,
        id: uuidV7(),
        name: "Food",
        kind: CategoryKind.EXPENSE,
        icon: "utensils" as CategoryIcon,
        color: "#c2410c",
        parentId: null,
        allowance: null,
      }, members.owner)).category.id
      const entry = () => ({
        groupId: members.groupId,
        id: uuidV7(),
        accountId: main,
        categoryId: category,
        kind: TransactionKind.EXPENSE,
        amount: 5000,
        currency: "JPY",
        memo: "",
        date: "2026-11-05",
        allowance: null,
      })
      return { ...members, entry }
    }

    await t.step("saves three entries at once on a pool of two connections", async () => {
      const h = await household()
      await withPool(sql, { max: 2 }, async (pool) => {
        const transactions = new PostgresTransactionRepository(pool)

        const saved = await within(Promise.all(
          [h.entry(), h.entry(), h.entry()].map((entry) => transactions.create(entry, h.owner)),
        ))

        const written = { transaction: { accountAmount: -3750, converted: true } }
        expect(saved).toMatchObject([written, written, written])
      })
    })

    await t.step("updates three entries at once on a pool of two connections", async () => {
      const h = await household()
      const entries = [h.entry(), h.entry(), h.entry()]
      for (const entry of entries) {
        await new PostgresTransactionRepository(sql).create(entry, h.owner)
      }
      await withPool(sql, { max: 2 }, async (pool) => {
        const transactions = new PostgresTransactionRepository(pool)

        const saved = await within(Promise.all(
          entries.map((entry) =>
            transactions.update({ ...entry, amount: 6000, expectedVersion: 1 }, h.owner)
          ),
        ))

        const written = { accountAmount: -4500, converted: true, version: 2 }
        expect(saved).toMatchObject([written, written, written])
      })
    })

    await t.step(
      "ends a write that waits too long for a lock with an error, and keeps the pool usable",
      async () => {
        const h = await household()
        await withPool(sql, { max: 1, connection: { lock_timeout: 500 } }, async (pool) => {
          const transactions = new PostgresTransactionRepository(pool)
          const holder = await sql.reserve()
          try {
            await holder`BEGIN`
            await holder`SELECT id FROM groups WHERE id = ${h.groupId} FOR UPDATE`

            const refused = transactions.create(h.entry(), h.owner)
              .then(() => null, (error: { code?: string }) => error.code)
            expect(await within(refused)).toBe("55P03")
          } finally {
            await holder`ROLLBACK`
            holder.release()
          }
          expect(await transactions.count(h.groupId)).toBe(0)

          expect(await within(transactions.create(h.entry(), h.owner)))
            .toMatchObject({ created: true, transaction: { accountAmount: -3750 } })
        })
      },
    )
  })
})

Deno.test("foreign-currency transfer writes on a small pool", async (t) => {
  await withSchema(async (sql) => {
    // 100.00 dollars is 16000 yen, 50.00 is 8000.
    await rates(sql, { USD: "1", JPY: "160" })

    /** A household, and the fields of a new 100.00 dollar transfer to its yen account. */
    async function household() {
      const members = await team(sql)
      const card = await account(sql, members.groupId, members.owner, "Card")
      const yen = await account(sql, members.groupId, members.owner, "Yen", "JPY")
      const transfer = () => ({
        groupId: members.groupId,
        id: uuidV7(),
        fromAccountId: card,
        toAccountId: yen,
        sentAmount: 10000,
        memo: "",
        date: "2026-11-05",
        allowance: null,
      })
      return { ...members, transfer }
    }

    await t.step("saves three transfers at once on a pool of two connections", async () => {
      const h = await household()
      await withPool(sql, { max: 2 }, async (pool) => {
        const transfers = new PostgresTransferRepository(pool)

        const saved = await within(Promise.all(
          [h.transfer(), h.transfer(), h.transfer()].map((input) =>
            transfers.create(input, h.owner)
          ),
        ))

        const written = { transfer: { receivedAmount: 16000, converted: true } }
        expect(saved).toMatchObject([written, written, written])
      })
    })

    await t.step("updates three transfers at once on a pool of two connections", async () => {
      const h = await household()
      const inputs = [h.transfer(), h.transfer(), h.transfer()]
      for (const input of inputs) {
        await new PostgresTransferRepository(sql).create(input, h.owner)
      }
      await withPool(sql, { max: 2 }, async (pool) => {
        const transfers = new PostgresTransferRepository(pool)

        const saved = await within(Promise.all(
          inputs.map((input) =>
            transfers.update({ ...input, sentAmount: 5000, expectedVersion: 1 }, h.owner)
          ),
        ))

        const written = { receivedAmount: 8000, converted: true, version: 2 }
        expect(saved).toMatchObject([written, written, written])
      })
    })
  })
})
