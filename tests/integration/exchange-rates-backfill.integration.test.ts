/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import { CategoryKind } from "@domain/categories"
import type { ExchangeRate } from "@spy4x/platform/universal/money"
import { GroupRole } from "@domain/groups"
import { ImportStatus } from "@domain/imports"
import { RATE_SOURCES } from "@domain/money"
import { TransactionError, TransactionKind } from "@domain/transactions"
import { TransferError } from "@domain/transfers"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresGroupPorter } from "@server/groups/postgres-group-porter.ts"
import { ratesBackfillJob, ratesFetchJob } from "@server/jobs/exchange-rates.ts"
import type { JobHandler } from "@server/jobs/jobs.ts"
import { PostgresHouseholdSettingsRepository } from "@server/money/postgres-household-settings-repository.ts"
import {
  openBackfillRequests,
  requestBackfillBefore,
  tryRequestBackfillBefore,
} from "@server/money/rate-backfill.ts"
import type { RatesSetup } from "@server/money/rates-setup.ts"
import { historyImportKind } from "@server/transactions/history-import.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { statementImportKind } from "@server/transactions/statement-import.ts"
import { PostgresTransferRepository } from "@server/transfers/postgres-transfer-repository.ts"
import { PORTABLE_AGGREGATES } from "../../apps/api/services/db-base.ts"
import { team, withSchema } from "./group-team.ts"
import {
  backfillOnce,
  fakeSources,
  found,
  rate,
  rowCount,
  storeRates,
} from "./exchange-rates-setup.ts"

/**
 * Past exchange rate backfill triggers against a real Postgres built from schema.sql:
 * statement/history/household imports, savepoint failure isolation, main currency changes,
 * NO_RATE on entries and transfers, 10-year batched inserts, ledger totals after backfill,
 * continuing past failed backfill requests, and daily gap filling after worker downtime.
 * Needs "DB_HOST", "DB_USER", "DB_PASS" and "DB_NAME"; it fails when they are missing.
 */

const UNLIMITED = { maxAccounts: null, maxCategories: null, maxTransactions: null }
const NO_IMPORT_LIMIT = {
  maxMembers: null,
  maxNotes: null,
  maxAttachments: null,
  storageBytes: null,
  maxAccounts: null,
  maxCategories: null,
  maxTransactions: null,
  maxRecurringRules: null,
}

async function seedHousehold(sql: postgres.Sql, currency = `EUR`) {
  const { groupId, owner: ownerId } = await team(sql)
  const accounts = new PostgresAccountRepository(sql)
  const categories = new PostgresCategoryRepository(sql)
  const account = await accounts.create({
    id: uuidV7(),
    groupId,
    name: `Checking`,
    kind: AccountKind.BANK,
    currency,
    startingBalance: 0,
    allowance: null,
  }, ownerId)
  const expense = await categories.create({
    id: uuidV7(),
    groupId,
    name: `Groceries`,
    kind: CategoryKind.EXPENSE,
    parentId: null,
    icon: `utensils`,
    color: `#4b5563`,
    allowance: null,
  }, ownerId)
  const income = await categories.create({
    id: uuidV7(),
    groupId,
    name: `Salary`,
    kind: CategoryKind.INCOME,
    parentId: null,
    icon: `briefcase`,
    color: `#16a34a`,
    allowance: null,
  }, ownerId)
  return {
    groupId,
    ownerId,
    accountId: account.account.id,
    expenseId: expense.category.id,
    incomeId: income.category.id,
  }
}

async function insertImportRow(
  sql: postgres.Sql,
  groupId: string,
  userId: number,
  kind: string,
): Promise<string> {
  const id = uuidV7()
  await sql`
    INSERT INTO imports (id, group_id, user_id, kind, status, file_name, file_size)
    VALUES (${id}, ${groupId}, ${userId}, ${kind}, ${ImportStatus.COMMITTING}, 'test.csv', 10)
  `
  return id
}

Deno.test("statement import queues backfill before oldest stored rate", async () => {
  await withSchema(async (sql) => {
    const { groupId, ownerId, accountId, expenseId, incomeId } = await seedHousehold(sql, `USD`)
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-30`)])
    const importId = await insertImportRow(sql, groupId, ownerId, statementImportKind.id)

    await sql.begin(async (tx) => {
      await statementImportKind.commit(tx, [
        { date: `2023-05-10`, amount: -1200, memo: `Coffee`, reference: null, payee: `` },
        { date: `2024-01-15`, amount: -2500, memo: `Lunch`, reference: null, payee: `` },
      ], {
        importId,
        groupId,
        actorId: ownerId,
        role: GroupRole.OWNER,
        changeSequence: `1`,
        options: {
          accountId,
          currency: `USD`,
          expenseCategoryId: expenseId,
          incomeCategoryId: incomeId,
        },
        choices: [{}, {}],
        allowances: NO_IMPORT_LIMIT,
      })
    })

    const requests = await openBackfillRequests(sql)
    expect(requests.map((r) => [r.fromDate, r.toDate])).toEqual([[`2023-05-10`, `2026-10-29`]])

    // An import with no rows adds no request.
    const emptyId = await insertImportRow(sql, groupId, ownerId, statementImportKind.id)
    await sql.begin(async (tx) => {
      await statementImportKind.commit(tx, [], {
        importId: emptyId,
        groupId,
        actorId: ownerId,
        role: GroupRole.OWNER,
        changeSequence: `2`,
        options: {
          accountId,
          currency: `USD`,
          expenseCategoryId: expenseId,
          incomeCategoryId: incomeId,
        },
        choices: [],
        allowances: NO_IMPORT_LIMIT,
      })
    })
    expect((await openBackfillRequests(sql)).length).toBe(1)

    // A commit that fails the plan cap rolls back its backfill request too.
    const cappedId = await insertImportRow(sql, groupId, ownerId, statementImportKind.id)
    await expect(
      sql.begin(async (tx) => {
        await statementImportKind.commit(tx, [
          { date: `2021-01-01`, amount: -500, memo: `Old`, reference: null, payee: `` },
        ], {
          importId: cappedId,
          groupId,
          actorId: ownerId,
          role: GroupRole.OWNER,
          changeSequence: `3`,
          options: {
            accountId,
            currency: `USD`,
            expenseCategoryId: expenseId,
            incomeCategoryId: incomeId,
          },
          choices: [{}],
          allowances: { ...NO_IMPORT_LIMIT, maxTransactions: 0 },
        })
      }),
    ).rejects.toThrow()
    expect((await openBackfillRequests(sql)).map((r) => r.fromDate)).toEqual([`2023-05-10`])
  })
})

Deno.test("history import queues backfill before oldest stored rate", async () => {
  await withSchema(async (sql) => {
    const { groupId, ownerId } = await seedHousehold(sql, `EUR`)
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-30`)])
    const importId = await insertImportRow(sql, groupId, ownerId, historyImportKind.id)

    await sql.begin(async (tx) => {
      await historyImportKind.commit(tx, [
        {
          kind: `entry`,
          date: `2022-03-14`,
          amount: -4500,
          currency: `USD`,
          account: { name: `US Bank`, iban: null, type: null },
          to: null,
          foreignAmount: null,
          foreignCurrency: null,
          category: `Travel`,
          memo: `Hotel`,
        },
        {
          kind: `entry`,
          date: `2024-06-01`,
          amount: -1000,
          currency: `USD`,
          account: { name: `US Bank`, iban: null, type: null },
          to: null,
          foreignAmount: null,
          foreignCurrency: null,
          category: `Travel`,
          memo: `Taxi`,
        },
      ], {
        importId,
        groupId,
        actorId: ownerId,
        role: GroupRole.OWNER,
        changeSequence: `1`,
        options: { currency: `USD` },
        choices: [{}, {}],
        allowances: NO_IMPORT_LIMIT,
      })
    })

    const requests = await openBackfillRequests(sql)
    expect(requests.map((r) => [r.fromDate, r.toDate])).toEqual([[`2022-03-14`, `2026-10-29`]])
  })
})

Deno.test("household import queues backfill before oldest stored rate", async () => {
  await withSchema(async (sql) => {
    const { groupId, ownerId, accountId, expenseId } = await seedHousehold(sql, `USD`)
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-30`)])
    const txRepo = new PostgresTransactionRepository(sql)
    await txRepo.create({
      id: uuidV7(),
      groupId,
      accountId,
      categoryId: expenseId,
      kind: TransactionKind.EXPENSE,
      amount: 1500,
      currency: `USD`,
      memo: `Imported old entry`,
      date: `2020-07-04`,
      allowance: null,
    }, ownerId)

    const porter = new PostgresGroupPorter(sql, PORTABLE_AGGREGATES)
    const exported = await porter.exportGroup(groupId, ownerId)
    const parts: string[] = []
    for await (const chunk of exported.chunks) {
      parts.push(typeof chunk === `string` ? chunk : new TextDecoder().decode(chunk))
    }
    const file = JSON.parse(parts.join(``))
    await sql`DELETE FROM rate_backfill_requests`

    await porter.importGroup(
      { file, name: `Restored` },
      ownerId,
      UNLIMITED,
    )

    const requests = await openBackfillRequests(sql)
    expect(requests.map((r) => [r.fromDate, r.toDate])).toEqual([[`2020-07-04`, `2026-10-29`]])
  })
})

Deno.test("savepoint failure in tryRequestBackfillBefore keeps outer transaction intact", async () => {
  await withSchema(async (sql) => {
    const { groupId, ownerId, accountId, expenseId } = await seedHousehold(sql, `EUR`)
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-30`)])
    await sql`
      CREATE FUNCTION fail_backfill_insert() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'simulated backfill failure';
      END;
      $$ LANGUAGE plpgsql
    `
    await sql`
      CREATE TRIGGER fail_backfill_insert_trigger
      BEFORE INSERT ON rate_backfill_requests
      FOR EACH ROW EXECUTE FUNCTION fail_backfill_insert()
    `

    const entryId = uuidV7()
    await sql.begin(async (tx) => {
      await tx`
        INSERT INTO transactions (
          id, group_id, account_id, category_id, kind, account_amount, amount, currency,
          converted, memo, date, change_sequence, created_by_user_id, updated_by_user_id
        ) VALUES (
          ${entryId}, ${groupId}, ${accountId}, ${expenseId}, ${TransactionKind.EXPENSE},
          -100, -100, 'EUR', false, 'Survived', '2022-01-01'::date, 1, ${ownerId}, ${ownerId}
        )
      `
      await tryRequestBackfillBefore(tx, `2022-01-01`)
    })

    const rows = await sql<{ id: string }[]>`
      SELECT id FROM transactions WHERE id = ${entryId}
    `
    expect(rows.length).toBe(1)
    expect(await openBackfillRequests(sql)).toEqual([])
  })
})

Deno.test("household currency change queues backfill for oldest live entry", async () => {
  await withSchema(async (sql) => {
    const { groupId, ownerId, accountId, expenseId } = await seedHousehold(sql, `EUR`)
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-30`)])
    const settings = new PostgresHouseholdSettingsRepository(sql)
    const txRepo = new PostgresTransactionRepository(sql)

    // No live entries: changing currency opens no request.
    const first = await settings.update({
      groupId,
      baseCurrency: `USD`,
      expectedVersion: 0,
    }, ownerId)
    expect(await openBackfillRequests(sql)).toEqual([])

    // Deleted entry does not count.
    const deleted = await txRepo.create({
      id: uuidV7(),
      groupId,
      accountId,
      categoryId: expenseId,
      kind: TransactionKind.EXPENSE,
      amount: 100,
      currency: `EUR`,
      memo: `Deleted`,
      date: `2019-01-01`,
      allowance: null,
    }, ownerId)
    await txRepo.delete({ groupId, id: deleted.transaction.id, expectedVersion: 1 }, ownerId)
    const second = await settings.update({
      groupId,
      baseCurrency: `GBP`,
      expectedVersion: first.version,
    }, ownerId)
    expect(await openBackfillRequests(sql)).toEqual([])

    // Live old entry exists.
    await txRepo.create({
      id: uuidV7(),
      groupId,
      accountId,
      categoryId: expenseId,
      kind: TransactionKind.EXPENSE,
      amount: 200,
      currency: `EUR`,
      memo: `Live old`,
      date: `2021-06-15`,
      allowance: null,
    }, ownerId)

    // Toggling only aiReview (same baseCurrency) opens no request.
    const toggled = await settings.update({
      groupId,
      baseCurrency: `GBP`,
      aiReview: false,
      expectedVersion: second.version,
    }, ownerId)
    expect(await openBackfillRequests(sql)).toEqual([])

    // Changing baseCurrency queues backfill for the oldest live entry.
    await settings.update({
      groupId,
      baseCurrency: `EUR`,
      expectedVersion: toggled.version,
    }, ownerId)
    const requests = await openBackfillRequests(sql)
    expect(requests.map((r) => [r.fromDate, r.toDate])).toEqual([[`2021-06-15`, `2026-10-29`]])
  })
})

Deno.test("entry NO_RATE queues backfill on pool outside rolled-back tx", async () => {
  await withSchema(async (sql) => {
    const { groupId, ownerId, accountId, expenseId } = await seedHousehold(sql, `EUR`)
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-30`)])
    const txRepo = new PostgresTransactionRepository(sql)

    // Create refused with NO_RATE for an old date: error rethrown, row rolled back, request saved.
    const oldId = uuidV7()
    const createError = await txRepo.create({
      id: oldId,
      groupId,
      accountId,
      categoryId: expenseId,
      kind: TransactionKind.EXPENSE,
      amount: 500,
      currency: `USD`,
      memo: `Old USD`,
      date: `2023-02-01`,
      allowance: null,
    }, ownerId).catch((error) => error)
    expect(createError).toBeInstanceOf(TransactionError)
    expect(createError.code).toBe(`NO_RATE`)
    expect(await txRepo.get(groupId, oldId)).toBeNull()
    expect((await openBackfillRequests(sql)).map((r) => [r.fromDate, r.toDate])).toEqual([
      [`2023-02-01`, `2026-10-29`],
    ])

    // NO_RATE for a date >= oldest stored rate (missing currency on today) opens no new request.
    const todayError = await txRepo.create({
      id: uuidV7(),
      groupId,
      accountId,
      categoryId: expenseId,
      kind: TransactionKind.EXPENSE,
      amount: 500,
      currency: `GBP`,
      memo: `Unrated today`,
      date: `2026-10-30`,
      allowance: null,
    }, ownerId).catch((error) => error)
    expect(todayError).toBeInstanceOf(TransactionError)
    expect(todayError.code).toBe(`NO_RATE`)
    expect((await openBackfillRequests(sql)).length).toBe(1)

    // Update refused with NO_RATE for an older date: error rethrown, version unchanged, request extended.
    const live = await txRepo.create({
      id: uuidV7(),
      groupId,
      accountId,
      categoryId: expenseId,
      kind: TransactionKind.EXPENSE,
      amount: 500,
      currency: `USD`,
      memo: `Today USD`,
      date: `2026-10-30`,
      allowance: null,
    }, ownerId)
    const updateError = await txRepo.update({
      id: live.transaction.id,
      groupId,
      accountId,
      categoryId: expenseId,
      kind: TransactionKind.EXPENSE,
      amount: 500,
      currency: `USD`,
      memo: `Moved back`,
      date: `2022-04-10`,
      expectedVersion: live.transaction.version,
    }, ownerId).catch((error) => error)
    expect(updateError).toBeInstanceOf(TransactionError)
    expect(updateError.code).toBe(`NO_RATE`)
    expect((await txRepo.get(groupId, live.transaction.id))?.date).toBe(`2026-10-30`)
    expect((await openBackfillRequests(sql)).map((r) => [r.fromDate, r.toDate])).toEqual([
      [`2022-04-10`, `2026-10-29`],
    ])
  })
})

Deno.test("transfer NO_RATE queues backfill on pool outside rolled-back tx", async () => {
  await withSchema(async (sql) => {
    const { groupId, ownerId, accountId: eurId } = await seedHousehold(sql, `EUR`)
    const accounts = new PostgresAccountRepository(sql)
    const usdId = (await accounts.create({
      id: uuidV7(),
      groupId,
      name: `USD Savings`,
      kind: AccountKind.BANK,
      currency: `USD`,
      startingBalance: 0,
      allowance: null,
    }, ownerId)).account.id
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-30`)])
    const transferRepo = new PostgresTransferRepository(sql)

    const oldId = uuidV7()
    const createError = await transferRepo.create({
      id: oldId,
      groupId,
      fromAccountId: eurId,
      toAccountId: usdId,
      sentAmount: 10000,
      memo: `Old transfer`,
      date: `2023-03-15`,
      allowance: null,
    }, ownerId).catch((error) => error)
    expect(createError).toBeInstanceOf(TransferError)
    expect(createError.code).toBe(`NO_RATE`)
    expect(await transferRepo.get(groupId, oldId)).toBeNull()
    expect((await openBackfillRequests(sql)).map((r) => [r.fromDate, r.toDate])).toEqual([
      [`2023-03-15`, `2026-10-29`],
    ])

    const live = await transferRepo.create({
      id: uuidV7(),
      groupId,
      fromAccountId: eurId,
      toAccountId: usdId,
      sentAmount: 10000,
      memo: `Today transfer`,
      date: `2026-10-30`,
      allowance: null,
    }, ownerId)
    const updateError = await transferRepo.update({
      id: live.transfer.id,
      groupId,
      fromAccountId: eurId,
      toAccountId: usdId,
      sentAmount: 10000,
      memo: `Moved back`,
      date: `2021-11-05`,
      expectedVersion: live.transfer.version,
    }, ownerId).catch((error) => error)
    expect(updateError).toBeInstanceOf(TransferError)
    expect(updateError.code).toBe(`NO_RATE`)
    expect((await transferRepo.get(groupId, live.transfer.id))?.date).toBe(`2026-10-30`)
    expect((await openBackfillRequests(sql)).map((r) => [r.fromDate, r.toDate])).toEqual([
      [`2021-11-05`, `2026-10-29`],
    ])
  })
})

Deno.test("10-year backfill inserts all 76,500 rows and closes request", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-30`)])
    await requestBackfillBefore(sql, `2016-10-30`)
    const quotes = Array.from({ length: 30 }, (_, i) => `C${String(i).padStart(2, `0`)}`)
    const allRates: ExchangeRate[] = []
    const cursor = new Date(`2016-10-30T00:00:00Z`)
    for (let day = 0; day < 2550; day++) {
      const date = cursor.toISOString().slice(0, 10)
      for (const quote of quotes) {
        allRates.push(rate(quote, `1.2345`, date))
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }
    expect(allRates.length).toBe(76_500)

    const { setup } = fakeSources(() => found(allRates))
    await backfillOnce(sql, setup)

    expect(await rowCount(sql)).toBe(76_501)
    expect(await openBackfillRequests(sql)).toEqual([])
  })
})

Deno.test("ledger counts imported foreign entries after backfill", async () => {
  await withSchema(async (sql) => {
    const { groupId, ownerId, accountId, expenseId, incomeId } = await seedHousehold(sql, `USD`)
    await storeRates(sql, [rate(`USD`, `1.1000`, `2026-10-30`)])
    const importId = await insertImportRow(sql, groupId, ownerId, statementImportKind.id)

    await sql.begin(async (tx) => {
      await statementImportKind.commit(tx, [
        { date: `2023-05-10`, amount: -1100, memo: `Book`, reference: null, payee: `` },
      ], {
        importId,
        groupId,
        actorId: ownerId,
        role: GroupRole.OWNER,
        changeSequence: `1`,
        options: {
          accountId,
          currency: `USD`,
          expenseCategoryId: expenseId,
          incomeCategoryId: incomeId,
        },
        choices: [{}],
        allowances: NO_IMPORT_LIMIT,
      })
    })

    const txRepo = new PostgresTransactionRepository(sql)
    const before = await txRepo.ledger(groupId, `EUR`, `2023-05-01`, `2023-05-31`)
    expect(before.leftOut).toEqual([`USD`])
    expect(before.spending).toBe(0)

    const { setup } = fakeSources(() => found([rate(`USD`, `1.1000`, `2023-05-10`)]))
    await backfillOnce(sql, setup)

    const after = await txRepo.ledger(groupId, `EUR`, `2023-05-01`, `2023-05-31`)
    expect(after.leftOut).toEqual([])
    expect(after.spending).toBe(1000)
  })
})

Deno.test("failed backfill request does not stop later request", async () => {
  await withSchema(async (sql) => {
    await sql`
      INSERT INTO rate_backfill_requests (id, from_date, to_date)
      VALUES
        (${uuidV7()}, '2022-01-01'::date, '2022-01-05'::date),
        (${uuidV7()}, '2024-01-01'::date, '2024-01-05'::date)
    `
    const { setup } = fakeSources((from) =>
      from === `2022-01-01`
        ? {
          success: false,
          output: null,
          error: { source: RATE_SOURCES.ecb, code: `unavailable`, message: `down` },
        }
        : found([rate(`USD`, `1.0900`, `2024-01-02`)])
    )
    const logs: string[] = []
    await expect(
      ratesBackfillJob({ sql, setup, log: (line) => logs.push(line) })(
        {} as Parameters<
          JobHandler
        >[0],
      ),
    ).rejects.toThrow()

    expect(await openBackfillRequests(sql).then((rows) => rows.map((r) => r.fromDate))).toEqual([
      `2022-01-01`,
    ])
    expect(await rowCount(sql)).toBe(1)
    expect(logs.length).toBeGreaterThan(0)
  })
})

Deno.test("daily job fills 3 missed working days after worker outage", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1000`, `2026-10-27`),
      rate(`VND`, `28650`, `2026-10-27`, RATE_SOURCES.blend),
    ])
    const ecbDaily: string[] = []
    const ecbRanges: [string, string][] = []
    const blendDaily: string[] = []
    const blendRanges: [string, string][] = []

    const setup: RatesSetup = {
      ecb: {
        id: RATE_SOURCES.ecb,
        daily: (date) => {
          ecbDaily.push(date)
          return Promise.resolve(found([rate(`USD`, `1.1200`, date)]))
        },
        timeSeries: (from, to) => {
          ecbRanges.push([from, to])
          return Promise.resolve(found([
            rate(`USD`, `1.1050`, `2026-10-28`),
            rate(`USD`, `1.1100`, `2026-10-29`),
            rate(`USD`, `1.1150`, `2026-10-30`),
          ]))
        },
      },
      blend: {
        id: RATE_SOURCES.blend,
        daily: (date) => {
          blendDaily.push(date)
          return Promise.resolve(found([rate(`VND`, `28800`, date, RATE_SOURCES.blend)]))
        },
        timeSeries: (from, to) => {
          blendRanges.push([from, to])
          return Promise.resolve(found([
            rate(`VND`, `28700`, `2026-10-28`, RATE_SOURCES.blend),
            rate(`VND`, `28750`, `2026-10-29`, RATE_SOURCES.blend),
            rate(`VND`, `28800`, `2026-10-30`, RATE_SOURCES.blend),
          ]))
        },
      },
      fallback: null,
      coins: null,
      securities: null,
    }

    const friday = new Date(`2026-10-30T16:00:00Z`)
    await ratesFetchJob({ sql, setup, log: () => {}, now: () => friday })(
      {} as Parameters<JobHandler>[0],
    )
    expect(ecbRanges).toEqual([[`2026-10-28`, `2026-10-30`]])
    expect(blendRanges).toEqual([[`2026-10-28`, `2026-10-30`]])
    expect(ecbDaily).toEqual([])
    expect(blendDaily).toEqual([])
    expect(await rowCount(sql)).toBe(8)

    // When latestEcb is today or yesterday (no gap), daily is called instead of timeSeries.
    const saturday = new Date(`2026-10-31T16:00:00Z`)
    await ratesFetchJob({ sql, setup, log: () => {}, now: () => saturday })(
      {} as Parameters<JobHandler>[0],
    )
    expect(ecbRanges.length).toBe(1)
    expect(ecbDaily).toEqual([`2026-10-31`])
    expect(blendDaily).toEqual([`2026-10-31`])
  })
})

Deno.test("daily job retry after blend failure still fills all missed blend days", async () => {
  await withSchema(async (sql) => {
    await storeRates(sql, [
      rate(`USD`, `1.1000`, `2026-10-27`),
      rate(`VND`, `28650`, `2026-10-27`, RATE_SOURCES.blend),
    ])
    const ecbDaily: string[] = []
    const blendDaily: string[] = []
    const blendRanges: [string, string][] = []
    let failBlend = true

    const setup: RatesSetup = {
      ecb: {
        id: RATE_SOURCES.ecb,
        daily: (date) => {
          ecbDaily.push(date)
          return Promise.resolve(found([rate(`USD`, `1.1150`, date)]))
        },
        timeSeries: () =>
          Promise.resolve(found([
            rate(`USD`, `1.1050`, `2026-10-28`),
            rate(`USD`, `1.1100`, `2026-10-29`),
            rate(`USD`, `1.1150`, `2026-10-30`),
          ])),
      },
      blend: {
        id: RATE_SOURCES.blend,
        daily: (date) => {
          blendDaily.push(date)
          return Promise.resolve(found([rate(`VND`, `28800`, date, RATE_SOURCES.blend)]))
        },
        timeSeries: (from, to) => {
          blendRanges.push([from, to])
          if (failBlend) {
            failBlend = false
            return Promise.resolve({
              success: false,
              output: null,
              error: { source: RATE_SOURCES.blend, code: `unavailable`, message: `down` },
            })
          }
          return Promise.resolve(found([
            rate(`VND`, `28700`, `2026-10-28`, RATE_SOURCES.blend),
            rate(`VND`, `28750`, `2026-10-29`, RATE_SOURCES.blend),
            rate(`VND`, `28800`, `2026-10-30`, RATE_SOURCES.blend),
          ]))
        },
      },
      fallback: null,
      coins: null,
      securities: null,
    }

    const friday = new Date(`2026-10-30T16:00:00Z`)
    await expect(
      ratesFetchJob({ sql, setup, log: () => {}, now: () => friday })(
        {} as Parameters<JobHandler>[0],
      ),
    ).rejects.toThrow(`frankfurter answered unavailable`)
    // ECB rates stay committed when blend fails.
    const ecbDates = await sql<{ date: string }[]>`
      SELECT to_char(rate_date, 'YYYY-MM-DD') AS date FROM exchange_rates
      WHERE source = ${RATE_SOURCES.ecb} ORDER BY rate_date
    `
    expect(ecbDates.map((r) => r.date)).toEqual([
      `2026-10-27`,
      `2026-10-28`,
      `2026-10-29`,
      `2026-10-30`,
    ])

    await ratesFetchJob({ sql, setup, log: () => {}, now: () => friday })(
      {} as Parameters<JobHandler>[0],
    )
    expect(blendRanges).toEqual([
      [`2026-10-28`, `2026-10-30`],
      [`2026-10-28`, `2026-10-30`],
    ])
    expect(blendDaily).toEqual([])
    const blendDates = await sql<{ date: string }[]>`
      SELECT to_char(rate_date, 'YYYY-MM-DD') AS date FROM exchange_rates
      WHERE source = ${RATE_SOURCES.blend} ORDER BY rate_date
    `
    expect(blendDates.map((r) => r.date)).toEqual([
      `2026-10-27`,
      `2026-10-28`,
      `2026-10-29`,
      `2026-10-30`,
    ])
  })
})
