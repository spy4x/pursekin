/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { Hono } from "hono"
import type postgres from "postgres"
import type { OutboxEvent } from "@spy4x/server/outbox"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { ACCOUNT_MAX_PER_GROUP, ACCOUNT_RESTORE_DAYS, AccountKind } from "@domain/accounts"
import {
  CATEGORY_MAX_PER_GROUP,
  CATEGORY_MAX_STORED,
  CategoryKind,
  DEFAULT_CATEGORY_ICON,
} from "@domain/categories"
import { UNLIMITED } from "@domain/billing"
import { GroupRole } from "@domain/groups"
import type { Actor } from "@domain/identity"
import { TransactionKind } from "@domain/transactions"
import {
  ImportCheckQuery,
  ImportCommitCommand,
  ImportCreateCommand,
  ImportGetQuery,
  ImportStatus,
  ImportUndoCommand,
  importUpload,
} from "@domain/imports"
import { accountBalance } from "@server/accounts/account-balance.ts"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { purgeDeletedAccounts } from "@server/accounts/purge-deleted-accounts.ts"
import { PostgresGroupDataMover } from "@server/groups/postgres-group-data-mover.ts"
import { importCommitJob, type ImportJobSetup, importReadJob } from "@server/imports/import-jobs.ts"
import { PostgresImportRepository } from "@server/imports/postgres-import-repository.ts"
import { starterDataJob } from "@server/jobs/starter-data.ts"
import { SKIP_SAVED_BEFORE } from "@server/transactions/statement-import.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { PostgresTransferRepository } from "@server/transfers/postgres-transfer-repository.ts"
import {
  actualZip,
  FIREFLY_ROWS,
  fireflyCsv,
  PHONE_APP_EXPORTS,
  ynabZip,
} from "@server/transactions/history-fixtures.ts"
import { historyImportKind, NEW_RECORD } from "@server/transactions/history-import.ts"
import {
  createImportCheckHandler,
  createImportCommitHandler,
  createImportCreateHandler,
  createImportGetHandler,
  createImportUndoHandler,
  importReadLimit,
} from "../../apps/api/features/imports/handlers.ts"
import type { APIContext } from "../../apps/api/_types.ts"
import { AppDbBase, MOVABLE_AGGREGATES } from "../../apps/api/services/db-base.ts"
import { createSignIn } from "../../apps/api/services/sign-in.ts"
import { withSchema } from "./group-team.ts"

/**
 * The app history import against a real Postgres built from schema.sql, in a household made by the
 * real sign-up and its starter data: one small export of each app (Firefly III, YNAB, Actual
 * Budget) saved with the accounts and categories it needed, the same file again adding nothing, an
 * undo that removes every record the import made but keeps an account the household used since,
 * and the household's own account cap refusing an import before it writes. Every export is
 * synthetic (`libs/server/transactions/history-fixtures.ts`). Needs "DB_HOST", "DB_USER",
 * "DB_PASS" and "DB_NAME" (recipe in docs/handoff.md); it fails when they are missing.
 */

const KINDS = [historyImportKind]
const NO_BILLING: ImportJobSetup = { kinds: KINDS, billingEnabled: false, graceDays: 0 }
const MAPPING = Object.fromEntries(
  historyImportKind.fields.map((field, index) => [field.key, index]),
)
// Test-only secrets, long enough for the package's 32-character minimum.
const PEPPER = `integration-test-only-pepper-0123456789`
const COOKIE_SECRET = `integration-test-only-cookie-secret-0123456789`

const job = (id: string) => ({ id: uuidV7(), aggregateId: id }) as OutboxEvent

/** A person signed up through the API's sign-up, with the starter data job run: their household. */
async function household(sql: postgres.Sql) {
  const signIn = createSignIn({
    db: new AppDbBase({ sql }),
    pepper: PEPPER,
    cookieSecret: COOKIE_SECRET,
    secureCookie: false,
    sessionMinutes: 60,
    totpIssuer: `example.test`,
  })
  const app = new Hono<APIContext>()
  app.use(signIn.auth.parseAuth)
  app.post(`/sign-up`, async (c) => {
    const result = await signIn.signUp(c, `history-${uuidV7()}@example.com`, `Passw0rd!`)
    return result ? c.json(result.user) : c.json({ error: `refused` }, 401)
  })
  const response = await app.request(`http://local/sign-up`, { method: `POST` })
  expect(response.status).toBe(200)
  const userId = ((await response.json()) as { id: number }).id
  const [request] = await sql<{ id: string }[]>`
    SELECT id FROM starter_data_requests WHERE user_id = ${userId}
  `
  await starterDataJob(sql)(job(request.id))
  const [group] = await sql<{ id: string }[]>`
    SELECT group_id AS id FROM group_members WHERE user_id = ${userId}
  `
  return { userId, groupId: group.id, actor: { userId } as Actor }
}

type Household = Awaited<ReturnType<typeof household>>

function handlers(sql: postgres.Sql) {
  const dependencies = {
    roleOf: async (groupId: string, userId: number) =>
      (await sql<{ role: GroupRole }[]>`
        SELECT role FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId}
      `)[0]?.role ?? null,
    imports: new PostgresImportRepository(sql, KINDS, NO_BILLING),
    kinds: KINDS,
    readLimit: importReadLimit(),
  }
  return {
    create: createImportCreateHandler(dependencies),
    get: createImportGetHandler(dependencies),
    check: createImportCheckHandler(dependencies),
    commit: createImportCommitHandler(dependencies),
    undo: createImportUndoHandler(dependencies),
  }
}

/** Uploads `file` under a name that says nothing of its format, and runs the read job. */
async function uploaded(sql: postgres.Sql, h: Household, file: Uint8Array, currency = `USD`) {
  const api = handlers(sql)
  const created = await api.create(
    new ImportCreateCommand({
      actor: h.actor,
      groupId: h.groupId,
      kind: `app-history`,
      fileName: `export.csv`,
      file: await importUpload(file),
      options: { currency },
    }),
  )
  await importReadJob(sql, KINDS)(job(created.id))
  return await api.get(
    new ImportGetQuery({ actor: h.actor, groupId: h.groupId, importId: created.id }),
  )
}

async function preview(sql: postgres.Sql, h: Household, importId: string) {
  return await handlers(sql).check(
    new ImportCheckQuery({ actor: h.actor, groupId: h.groupId, importId, mapping: MAPPING }),
  )
}

/** Confirms the import and runs the save job: the import, after it. */
async function confirm(sql: postgres.Sql, h: Household, importId: string) {
  const api = handlers(sql)
  await api.commit(
    new ImportCommitCommand({ actor: h.actor, groupId: h.groupId, importId, mapping: MAPPING }),
  )
  await importCommitJob(sql, NO_BILLING)(job(importId))
  return await api.get(new ImportGetQuery({ actor: h.actor, groupId: h.groupId, importId }))
}

async function undo(sql: postgres.Sql, h: Household, importId: string) {
  return await handlers(sql).undo(
    new ImportUndoCommand({ actor: h.actor, groupId: h.groupId, importId }),
  )
}

/** What a person sees in the household: live accounts, live categories, entries and transfers. */
async function snapshot(sql: postgres.Sql, groupId: string) {
  const accounts = await sql<{ name: string; currency: string; aliases: string[] }[]>`
    SELECT name, currency, aliases FROM accounts
    WHERE group_id = ${groupId} AND deleted_at IS NULL ORDER BY name
  `
  const categories = await sql<{ name: string }[]>`
    SELECT name FROM categories WHERE group_id = ${groupId} AND archived_at IS NULL ORDER BY name
  `
  const entries = await sql<{ date: string; amount: number; currency: string; memo: string }[]>`
    SELECT to_char(date, 'YYYY-MM-DD') AS date, amount::int AS amount, currency, memo
    FROM transactions WHERE group_id = ${groupId} AND deleted_at IS NULL ORDER BY date, amount
  `
  const transfers = await sql<{ date: string; sent: number; received: number }[]>`
    SELECT to_char(date, 'YYYY-MM-DD') AS date, sent_amount::int AS sent,
      received_amount::int AS received
    FROM transfers WHERE group_id = ${groupId} AND deleted_at IS NULL ORDER BY date
  `
  return {
    accounts,
    categories: categories.map((row) => row.name),
    entries,
    transfers,
  }
}

for (
  const [app, file, currency, saved] of [
    // The saved count is the rows alone, never the accounts and categories the save created.
    // Four rows; new: Checking and Savings, Books (Food and Salary are starter categories).
    [`Firefly III`, fireflyCsv(FIREFLY_ROWS), `EUR`, 4],
    // Three rows; new: Checking, Savings, Food: Eating out and Uncategorized.
    [`YNAB`, ynabZip(), `USD`, 3],
    // Two rows; new: Checking, Savings and Rent.
    [`Actual Budget`, actualZip(), `USD`, 2],
    // Each three rows; new: Checking and Savings (Food and Salary are starter categories).
    ...PHONE_APP_EXPORTS.map(({ app, csv }) => [app, csv(), `EUR`, 3] as const),
  ] as const
) {
  Deno.test(`history imports: an export of ${app} saves its rows with the records it needs, counts only the rows, and undo removes them all`, async () => {
    await withSchema(async (sql) => {
      const h = await household(sql)
      const before = await snapshot(sql, h.groupId)
      expect(before.accounts).toEqual([])
      expect(before.categories.length).toBeGreaterThan(0)

      const read = await uploaded(sql, h, file, currency)
      expect(read.status).toBe(ImportStatus.READY)
      const checked = await preview(sql, h, read.id)
      expect(checked.withErrors).toBe(0)
      // Nothing matches in a new household: every row's account is a new one.
      expect(checked.reviews!.map((review) => review.suggestions.accountId)).toEqual(
        checked.reviews!.map(() => NEW_RECORD),
      )
      expect(await snapshot(sql, h.groupId)).toEqual(before)

      const done = await confirm(sql, h, read.id)
      expect(done).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: saved })
      const after = await snapshot(sql, h.groupId)
      expect(after.accounts.map((account) => [account.name, account.currency])).toEqual([
        [`Checking`, currency],
        [`Savings`, currency],
      ])
      expect(after.entries.length + after.transfers.length).toBe(checked.reviews!.length)

      // The same file again matches every account and category, and saves nothing new.
      const again = await uploaded(sql, h, file, currency)
      const rechecked = await preview(sql, h, again.id)
      expect(rechecked.reviews!.map((review) => review.skip)).toEqual(
        rechecked.reviews!.map(() => SKIP_SAVED_BEFORE),
      )
      expect(JSON.stringify(rechecked.reviews)).not.toContain(`"${NEW_RECORD}"`)

      const undone = await undo(sql, h, read.id)
      expect(undone.status).toBe(ImportStatus.UNDONE)
      expect(await snapshot(sql, h.groupId)).toEqual(before)
    })
  })
}

Deno.test("history imports: the amounts, IBAN and foreign amount of a Firefly III export land as written", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, fireflyCsv(FIREFLY_ROWS), `JPY`)
    await confirm(sql, h, read.id)
    const after = await snapshot(sql, h.groupId)
    expect(after.accounts).toEqual([
      { name: `Checking`, currency: `EUR`, aliases: [`DE00123456780000000001`] },
      { name: `Savings`, currency: `EUR`, aliases: [] },
    ])
    expect(after.entries).toEqual([
      { date: `2024-03-01`, amount: -1234, currency: `EUR`, memo: `Cafe · Lunch` },
      { date: `2024-03-02`, amount: 250000, currency: `EUR`, memo: `Employer · March salary` },
      {
        date: `2024-03-04`,
        amount: -1000,
        currency: `USD`,
        memo: `Bookshop · Book · paid in dollars`,
      },
    ])
    expect(after.transfers).toEqual([{ date: `2024-03-03`, sent: 10000, received: 10000 }])
    // The entry's amount is in the foreign currency; its account amount is in the account's.
    const own = await sql<{ amount: number; accountAmount: number }[]>`
      SELECT amount::int AS amount, account_amount::int AS "accountAmount" FROM transactions
      WHERE group_id = ${h.groupId} AND date = '2024-03-04'
    `
    expect(own).toEqual([{ amount: -1000, accountAmount: -920 }])
  })
})

Deno.test("history imports: a transfer that lost a fee on the way saves it as an expense, once", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const before = await snapshot(sql, h.groupId)
    const csv = PHONE_APP_EXPORTS.find(({ app }) => app === `Zenmoney`)!.csv()
    const file = new TextEncoder().encode(
      new TextDecoder().decode(csv).replace(
        `;Checking;100;EUR;Savings;100;EUR;`,
        `;Checking;1010.00;EUR;Savings;1000.00;EUR;`,
      ),
    )
    const read = await uploaded(sql, h, file, `EUR`)
    await preview(sql, h, read.id)
    await confirm(sql, h, read.id)
    const after = await snapshot(sql, h.groupId)
    expect(after.transfers).toEqual([{ date: `2024-03-17`, sent: 100000, received: 100000 }])
    expect(after.entries.filter((entry) => entry.date === `2024-03-17`)).toEqual([
      { date: `2024-03-17`, amount: -1000, currency: `EUR`, memo: `Saving` },
    ])
    // Checking also has the lunch (-12.34) and the salary (2,500.00).
    const balances = await sql<{ name: string; balance: string }[]>`
      SELECT name, ${accountBalance(sql)} AS balance FROM accounts
      WHERE group_id = ${h.groupId} ORDER BY name
    `
    expect(balances).toEqual([
      { name: `Checking`, balance: `${-1234 + 250000 - 101000}` },
      { name: `Savings`, balance: `100000` },
    ])

    const again = await uploaded(sql, h, file, `EUR`)
    const rechecked = await preview(sql, h, again.id)
    expect(rechecked.reviews!.map((review) => review.skip)).toEqual(
      Array(4).fill(SKIP_SAVED_BEFORE),
    )

    await undo(sql, h, read.id)
    expect(await snapshot(sql, h.groupId)).toEqual(before)
  })
})

/** The ids of the Actual Budget export's Checking account and Rent category, and a starter one. */
async function actualRecords(sql: postgres.Sql, groupId: string) {
  const [checking] = await sql<{ id: string }[]>`
    SELECT id FROM accounts WHERE group_id = ${groupId} AND name = 'Checking'
  `
  const [savings] = await sql<{ id: string }[]>`
    SELECT id FROM accounts WHERE group_id = ${groupId} AND name = 'Savings'
  `
  const [rent] = await sql<{ id: string }[]>`
    SELECT id FROM categories WHERE group_id = ${groupId} AND name = 'Rent'
  `
  const [starter] = await sql<{ id: string }[]>`
    SELECT id FROM categories
    WHERE group_id = ${groupId} AND name <> 'Rent' AND kind = ${CategoryKind.EXPENSE}
    ORDER BY name LIMIT 1
  `
  return { checking: checking.id, savings: savings.id, rent: rent.id, starter: starter.id }
}

type Records = Awaited<ReturnType<typeof actualRecords>>

for (
  const [use, change, accounts, keepsRent] of [
    [
      `a transfer outside the batch`,
      (sql: postgres.Sql, h: Household, r: Records) =>
        sql`
          INSERT INTO transfers (
            id, group_id, from_account_id, to_account_id, sent_amount, received_amount, date,
            change_sequence
          ) VALUES (${uuidV7()}, ${h.groupId}, ${r.checking}, ${r.savings}, 100, 100, '2024-04-01', 1)
        `,
      [`Checking`, `Savings`],
      false,
    ],
    [
      `a recurring rule`,
      (sql: postgres.Sql, h: Household, r: Records) =>
        sql`
          INSERT INTO recurring_rules (
            id, group_id, account_id, category_id, kind, amount, currency, rrule, start_date,
            change_sequence
          ) VALUES (
            ${uuidV7()}, ${h.groupId}, ${r.checking}, ${r.rent}, ${TransactionKind.EXPENSE}, 100,
            'USD', 'FREQ=MONTHLY', '2024-04-01', 1
          )
        `,
      [`Checking`],
      true,
    ],
    [
      `a budget`,
      (sql: postgres.Sql, h: Household, r: Records) =>
        sql`
          INSERT INTO budgets (id, group_id, category_id, month, amount, currency, change_sequence)
          VALUES (${uuidV7()}, ${h.groupId}, ${r.rent}, '2024-04-01', 100, 'USD', 1)
        `,
      [],
      true,
    ],
    [
      `a budget move`,
      (sql: postgres.Sql, h: Household, r: Records) =>
        sql`
          INSERT INTO budget_moves (
            id, group_id, month, from_category_id, to_category_id, amount, currency,
            change_sequence
          ) VALUES (${uuidV7()}, ${h.groupId}, '2024-04-01', ${r.starter}, ${r.rent}, 100, 'USD', 1)
        `,
      [],
      true,
    ],
    [
      `a subcategory`,
      (sql: postgres.Sql, h: Household, r: Records) =>
        sql`
          INSERT INTO categories (id, group_id, parent_id, name, kind, icon, color, change_sequence)
          VALUES (
            ${uuidV7()}, ${h.groupId}, ${r.rent}, 'Deposit', ${CategoryKind.EXPENSE},
            ${DEFAULT_CATEGORY_ICON}, '#123456', 1
          )
        `,
      [],
      true,
    ],
    [
      `being made the default account`,
      (sql: postgres.Sql, h: Household, r: Records) =>
        sql`UPDATE accounts SET is_default = true WHERE group_id = ${h.groupId} AND id = ${r.checking}`,
      [`Checking`],
      false,
    ],
  ] as const
) {
  Deno.test(`history imports: undo keeps a created record held by ${use}`, async () => {
    await withSchema(async (sql) => {
      const h = await household(sql)
      const read = await uploaded(sql, h, actualZip(), `USD`)
      await confirm(sql, h, read.id)
      await change(sql, h, await actualRecords(sql, h.groupId))

      const undone = await undo(sql, h, read.id)

      expect(undone.status).toBe(ImportStatus.UNDONE)
      const after = await snapshot(sql, h.groupId)
      expect(after.accounts.map((account) => account.name)).toEqual(accounts)
      expect(after.categories.includes(`Rent`)).toBe(keepsRent)
      expect(after.entries).toEqual([])
    })
  })
}

Deno.test("history imports: undo keeps an account the household has used since, and removes the rest", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, actualZip(), `USD`)
    await confirm(sql, h, read.id)
    const [checking] = await sql<{ id: string }[]>`
      SELECT id FROM accounts WHERE group_id = ${h.groupId} AND name = 'Checking'
    `
    const [category] = await sql<{ id: string }[]>`
      SELECT id FROM categories WHERE group_id = ${h.groupId} AND name = 'Rent'
    `
    await new PostgresTransactionRepository(sql).create({
      groupId: h.groupId,
      id: uuidV7(),
      accountId: checking.id,
      categoryId: category.id,
      kind: TransactionKind.EXPENSE,
      amount: 500,
      currency: `USD`,
      memo: `By hand`,
      date: `2024-04-01`,
      allowance: null,
    }, h.userId)

    await undo(sql, h, read.id)

    const after = await snapshot(sql, h.groupId)
    expect(after.accounts.map((account) => account.name)).toEqual([`Checking`])
    expect(after.categories).toContain(`Rent`)
    expect(after.entries).toEqual([
      { date: `2024-04-01`, amount: -500, currency: `USD`, memo: `By hand` },
    ])
    expect(after.transfers).toEqual([])
  })
})

Deno.test("history imports: undo keeps a category used only by a split part outside the batch", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const first = await importAgain(sql, h)
    const { checking, starter, rent } = await actualRecords(sql, h.groupId)
    await new PostgresTransactionRepository(sql).create({
      groupId: h.groupId,
      id: uuidV7(),
      accountId: checking,
      categoryId: starter,
      parts: [{ categoryId: starter, amount: 300 }, { categoryId: rent, amount: 200 }],
      kind: TransactionKind.EXPENSE,
      amount: 500,
      currency: `USD`,
      memo: ``,
      date: `2024-04-01`,
      allowance: null,
    }, h.userId)

    expect((await undo(sql, h, first.id)).status).toBe(ImportStatus.UNDONE)
    expect((await snapshot(sql, h.groupId)).categories).toContain(`Rent`)
  })
})

Deno.test("history imports: an export whose new accounts pass the household's cap is refused before it writes", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const accounts = new PostgresAccountRepository(sql)
    for (let index = 0; index < ACCOUNT_MAX_PER_GROUP - 1; index++) {
      await accounts.create({
        groupId: h.groupId,
        id: uuidV7(),
        name: `Account ${index}`,
        kind: AccountKind.BANK,
        currency: `USD`,
        startingBalance: 0,
        allowance: null,
      }, h.userId)
    }
    const before = await snapshot(sql, h.groupId)

    const read = await uploaded(sql, h, actualZip(), `USD`)
    const done = await confirm(sql, h, read.id)

    expect(done.status).toBe(ImportStatus.FAILED)
    expect(done.failure).toContain(`accounts`)
    expect(await snapshot(sql, h.groupId)).toEqual(before)
  })
})

for (
  const [cap, archived, limit] of [
    [`live categories`, false, CATEGORY_MAX_PER_GROUP],
    [`stored categories`, true, CATEGORY_MAX_STORED],
  ] as const
) {
  Deno.test(`history imports: an export whose new category passes the household's cap of ${cap} is refused before it writes`, async () => {
    await withSchema(async (sql) => {
      const h = await household(sql)
      const [{ count }] = await sql<{ count: number }[]>`
        SELECT count(*)::int AS count FROM categories WHERE group_id = ${h.groupId}
      `
      // The household reaches the cap exactly; the export's new Rent category would pass it.
      const filler = Array.from({ length: limit - count }, (_, index) => ({
        id: uuidV7(),
        group_id: h.groupId,
        name: `Category ${index}`,
        kind: CategoryKind.EXPENSE,
        icon: DEFAULT_CATEGORY_ICON,
        color: `#123456`,
        change_sequence: 1,
        archived_at: archived ? new Date(`2024-01-01T00:00:00Z`) : null,
      }))
      await sql`INSERT INTO categories ${sql(filler)}`
      const before = await snapshot(sql, h.groupId)

      const read = await uploaded(sql, h, actualZip(), `USD`)
      const done = await confirm(sql, h, read.id)

      expect(done.status).toBe(ImportStatus.FAILED)
      expect(done.failure).toContain(`at most ${limit}`)
      expect(await snapshot(sql, h.groupId)).toEqual(before)
    })
  })
}

/** A household that saved the Actual Budget export and undid it, and the export's records. */
async function undoneImport(sql: postgres.Sql) {
  const h = await household(sql)
  const read = await uploaded(sql, h, actualZip(), `USD`)
  await confirm(sql, h, read.id)
  const records = await actualRecords(sql, h.groupId)
  await undo(sql, h, read.id)
  return { h, records }
}

/** Which of the household's accounts are stored, by name, and whether each is live. */
async function storedAccounts(sql: postgres.Sql, groupId: string) {
  const rows = await sql<{ name: string; live: boolean }[]>`
    SELECT name, deleted_at IS NULL AS live FROM accounts WHERE group_id = ${groupId} ORDER BY name
  `
  return rows.map((row) => [row.name, row.live])
}

Deno.test("history imports: the cleanup keeps an expired account an entry or a transfer still names, and removes the others of every household", async () => {
  await withSchema(async (sql) => {
    const first = (await undoneImport(sql)).h.groupId
    const second = (await undoneImport(sql)).h.groupId
    // The export's entry names Checking, and its transfer goes from Checking to Savings.
    await sql`DELETE FROM transfers WHERE group_id = ${first}`
    await sql`DELETE FROM transactions WHERE group_id = ${second}`

    const past = new Date(Date.now() + (ACCOUNT_RESTORE_DAYS + 1) * 24 * 60 * 60 * 1000)
    const { removed } = await purgeDeletedAccounts(sql, past)

    expect(removed).toBe(1)
    expect(await storedAccounts(sql, first)).toEqual([[`Checking`, false]])
    expect(await storedAccounts(sql, second)).toEqual([[`Checking`, false], [`Savings`, false]])
  })
})

/** The export's entry and transfer, restored through the repositories as the household's owner. */
async function restorers(sql: postgres.Sql, h: Household) {
  const [entry] = await sql<{ id: string }[]>`
    SELECT id FROM transactions WHERE group_id = ${h.groupId}
  `
  const [transfer] = await sql<{ id: string }[]>`
    SELECT id FROM transfers WHERE group_id = ${h.groupId}
  `
  const restore = { groupId: h.groupId, allowance: null, accountAllowance: null }
  return {
    entry: (more: { groupId?: string; accountAllowance?: number } = {}, userId = h.userId) =>
      new PostgresTransactionRepository(sql).restore({ ...restore, id: entry.id, ...more }, userId),
    transfer: (more: { accountAllowance?: number } = {}) =>
      new PostgresTransferRepository(sql).restore(
        { ...restore, id: transfer.id, ...more },
        h.userId,
      ),
  }
}

Deno.test("history imports: restoring an undone import's entry brings back its account, and no other", async () => {
  await withSchema(async (sql) => {
    const { h, records } = await undoneImport(sql)
    const restored = await (await restorers(sql, h)).entry()

    expect(restored).toMatchObject({ accountId: records.checking, deletedAt: null })
    expect(await storedAccounts(sql, h.groupId)).toEqual([[`Checking`, true], [`Savings`, false]])
  })
})

Deno.test("history imports: restoring an undone import's transfer brings back both of its accounts", async () => {
  await withSchema(async (sql) => {
    const { h } = await undoneImport(sql)
    await (await restorers(sql, h)).transfer()

    expect(await storedAccounts(sql, h.groupId)).toEqual([[`Checking`, true], [`Savings`, true]])
  })
})

Deno.test("history imports: a restore whose accounts pass the plan's account cap is refused whole", async () => {
  await withSchema(async (sql) => {
    const { h } = await undoneImport(sql)
    const restore = await restorers(sql, h)
    const refusal = { name: `PlanError`, entitlement: `maxAccounts` }

    await expect(restore.entry({ accountAllowance: 0 })).rejects.toMatchObject(refusal)
    // One of the two accounts fits, so the first comes back before the second is refused.
    await expect(restore.transfer({ accountAllowance: 1 })).rejects.toMatchObject(refusal)

    expect(await storedAccounts(sql, h.groupId)).toEqual([[`Checking`, false], [`Savings`, false]])
    expect(await snapshot(sql, h.groupId)).toMatchObject({ entries: [], transfers: [] })
  })
})

Deno.test("history imports: a person of another household restores neither the entry nor its account", async () => {
  await withSchema(async (sql) => {
    const { h } = await undoneImport(sql)
    const other = await household(sql)
    const restore = await restorers(sql, h)

    await expect(restore.entry({ groupId: other.groupId }, other.userId)).rejects.toMatchObject({
      code: `TRANSACTION_NOT_FOUND`,
    })
    await expect(restore.entry({}, other.userId)).rejects.toThrow()

    expect(await storedAccounts(sql, h.groupId)).toEqual([[`Checking`, false], [`Savings`, false]])
    expect((await snapshot(sql, h.groupId)).entries).toEqual([])
  })
})

Deno.test("history imports: moving a household's data after an undo takes along the deleted accounts its rows name", async () => {
  await withSchema(async (sql) => {
    const { h, records } = await undoneImport(sql)
    const target = await household(sql)
    await sql`
      INSERT INTO group_members (group_id, user_id, role)
      VALUES (${target.groupId}, ${h.userId}, ${GroupRole.EDITOR})
    `
    // The two households share the starter categories' names, which the move would refuse.
    await sql`UPDATE categories SET name = 'Moved ' || name WHERE group_id = ${h.groupId}`
    // Savings held an investment when the import was undone; Unused is deleted and nothing names it.
    await sql`
      INSERT INTO account_positions (
        id, group_id, account_id, ticker, quantity, currency, change_sequence
      ) VALUES (${uuidV7()}, ${h.groupId}, ${records.savings}, 'VTI', 1, 'USD', 1)
    `
    const deleted = { kind: AccountKind.BANK, currency: `USD`, deleted_at: new Date() }
    const [card, unused] = [`Card`, `Unused`].map((name) => (
      { ...deleted, id: uuidV7(), group_id: h.groupId, name, change_sequence: 1 }
    ))
    await sql`INSERT INTO accounts ${sql([card, unused])}`
    // The entry names Card alone, the transfer the other two, so each kind of row is looked at.
    await sql`UPDATE transactions SET account_id = ${card.id} WHERE group_id = ${h.groupId}`

    const { counts } = await new PostgresGroupDataMover(sql, MOVABLE_AGGREGATES).moveAll(
      { fromGroupId: h.groupId, toGroupId: target.groupId },
      h.userId,
      { ...UNLIMITED.limits, maxAccounts: 0 },
    )

    // Only a live account counts, so the target's cap of none is not passed.
    expect(counts).toMatchObject({ transactions: 1, transfers: 1, accounts: 0, positions: 1 })
    expect(await storedAccounts(sql, h.groupId)).toEqual([[`Unused`, false]])
    expect(await storedAccounts(sql, target.groupId)).toEqual([
      [`Card`, false],
      [`Checking`, false],
      [`Savings`, false],
    ])

    await (await restorers(sql, { ...h, groupId: target.groupId })).transfer()
    expect(await storedAccounts(sql, target.groupId)).toEqual([
      [`Card`, false],
      [`Checking`, true],
      [`Savings`, true],
    ])
  })
})

/** Saves the export again: the import, after its save. */
async function importAgain(sql: postgres.Sql, h: Household) {
  return await confirm(sql, h, (await uploaded(sql, h, actualZip(), `USD`)).id)
}

Deno.test("history imports: importing again after an undo uses the category the undo archived, live again, and undoing that archives it again", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const before = await snapshot(sql, h.groupId)
    const first = await importAgain(sql, h)
    const { rent } = await actualRecords(sql, h.groupId)
    await undo(sql, h, first.id)
    expect(await snapshot(sql, h.groupId)).toEqual(before)

    const second = await importAgain(sql, h)

    expect(second).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: 2 })
    expect((await snapshot(sql, h.groupId)).categories).toContain(`Rent`)
    const used = await sql<{ id: string }[]>`
      SELECT category_id AS id FROM transactions
      WHERE group_id = ${h.groupId} AND deleted_at IS NULL
    `
    expect(used.map((row) => row.id)).toEqual([rent])

    await undo(sql, h, second.id)
    expect(await snapshot(sql, h.groupId)).toEqual(before)
  })
})

/**
 * Archives a category as a person would, `minutes` from now, or brings it back: either is its last
 * update too. Never at the very millisecond of the undo, which a test is fast enough to hit and a
 * person is not.
 */
const setArchived = (sql: postgres.Sql, id: string, minutes: number | null) =>
  sql`
    UPDATE categories
    SET archived_at = CURRENT_TIMESTAMP + make_interval(mins => ${minutes}),
        updated_at = CURRENT_TIMESTAMP + make_interval(mins => ${minutes ?? 0})
    WHERE id = ${id}
  `

for (
  const [when, beforeUndo, afterUndo] of [
    [
      `a person archived before the undo`,
      (sql: postgres.Sql, r: Records) => setArchived(sql, r.rent, -1),
      () => Promise.resolve(),
    ],
    [
      `a person brought back and archived after the undo`,
      () => Promise.resolve(),
      async (sql: postgres.Sql, r: Records) => {
        await setArchived(sql, r.rent, null)
        await setArchived(sql, r.rent, 1)
      },
    ],
    [
      `a person edited after the undo`,
      () => Promise.resolve(),
      (sql: postgres.Sql, r: Records) =>
        sql`
          UPDATE categories SET color = '#123456', updated_at = archived_at + INTERVAL '1 minute'
          WHERE id = ${r.rent}
        `,
    ],
    [
      `of a parent a person archived`,
      (sql: postgres.Sql, r: Records) =>
        sql`UPDATE categories SET parent_id = ${r.starter} WHERE id = ${r.rent}`,
      (sql: postgres.Sql, r: Records) => setArchived(sql, r.starter, 1),
    ],
  ] as const
) {
  Deno.test(`history imports: importing again leaves a category ${when} archived`, async () => {
    await withSchema(async (sql) => {
      const h = await household(sql)
      const first = await importAgain(sql, h)
      const records = await actualRecords(sql, h.groupId)
      await beforeUndo(sql, records)
      await undo(sql, h, first.id)
      await afterUndo(sql, records)

      expect((await importAgain(sql, h)).status).toBe(ImportStatus.COMMITTED)

      const after = await snapshot(sql, h.groupId)
      expect(after.categories).not.toContain(`Rent`)
      expect(after.entries).toHaveLength(1)
    })
  })
}

Deno.test("history imports: a category that would come back past the household's cap refuses the import and stays archived", async () => {
  await withSchema(async (sql) => {
    const { h } = await undoneImport(sql)
    const live = (await snapshot(sql, h.groupId)).categories.length
    const filler = Array.from({ length: CATEGORY_MAX_PER_GROUP - live }, (_, index) => ({
      id: uuidV7(),
      group_id: h.groupId,
      name: `Category ${index}`,
      kind: CategoryKind.EXPENSE,
      icon: DEFAULT_CATEGORY_ICON,
      color: `#123456`,
      change_sequence: 1,
    }))
    await sql`INSERT INTO categories ${sql(filler)}`
    const before = await snapshot(sql, h.groupId)

    const done = await importAgain(sql, h)

    expect(done.status).toBe(ImportStatus.FAILED)
    expect(done.failure).toContain(`at most ${CATEGORY_MAX_PER_GROUP}`)
    expect(await snapshot(sql, h.groupId)).toEqual(before)
  })
})
