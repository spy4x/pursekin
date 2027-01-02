/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import type { OutboxEvent } from "@spy4x/server/outbox"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { AccountKind } from "@domain/accounts"
import { type CategoryIcon, CategoryKind } from "@domain/categories"
import type { GroupRole } from "@domain/groups"
import type { Actor } from "@domain/identity"
import {
  IMPORT_STALE_MS,
  ImportCheckQuery,
  ImportCommitCommand,
  ImportCreateCommand,
  ImportError,
  ImportGetQuery,
  ImportOptionsCommand,
  ImportStatus,
  type ImportSummary,
  ImportUndoCommand,
  importUpload,
} from "@domain/imports"
import { TransactionKind } from "@domain/transactions"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresCategoryRepository } from "@server/categories/postgres-category-repository.ts"
import { PostgresGroupDataMover } from "@server/groups/postgres-group-data-mover.ts"
import { PostgresGroupPorter } from "@server/groups/postgres-group-porter.ts"
import { listAdminImports } from "@server/imports/admin-imports.ts"
import {
  deleteStaleImports,
  importCommitJob,
  type ImportJobSetup,
  importReadJob,
} from "@server/imports/import-jobs.ts"
import { PostgresImportRepository } from "@server/imports/postgres-import-repository.ts"
import { MAP_COLUMNS } from "@server/transactions/statement-file.ts"
import {
  MAPPING,
  SKIP_SAVED_BEFORE,
  SKIP_TRANSFER,
  statementImportKind,
} from "@server/transactions/statement-import.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { PostgresTransferRepository } from "@server/transfers/postgres-transfer-repository.ts"
import {
  createImportCheckHandler,
  createImportCommitHandler,
  createImportCreateHandler,
  createImportGetHandler,
  createImportMayCreateHandler,
  createImportOptionsHandler,
  createImportUndoHandler,
  type ImportHandlerDependencies,
  importReadLimit,
} from "../../apps/api/features/imports/handlers.ts"
import { Hono } from "hono"
import type { APIContext } from "../../apps/api/_types.ts"
import { OpenUploads } from "../../apps/api/middlewares/open-uploads.ts"
import { apiError } from "../../apps/api/_testing/api-error.ts"
import { buildAuthData } from "../../apps/api/_testing/fake-auth.ts"
import { createImportsRoute } from "../../apps/api/routes/imports.ts"
import { MOVABLE_AGGREGATES, PORTABLE_AGGREGATES } from "../../apps/api/services/db-base.ts"
import { holdMemberChange, stillWaiting, team, withSchema } from "./group-team.ts"

/**
 * The bank statement import against a real Postgres built from schema.sql: a preview that writes
 * nothing, a save of exactly the previewed rows, a second import of the same file that adds
 * nothing, rows that match a transfer, an undo of one batch only, the plan's read-only state, the
 * options a household may name, the columns of an unknown CSV, payee memory, and an admin list that holds no row content. Every statement is
 * synthetic (`tests/integration/statements/`). Needs "DB_HOST", "DB_USER", "DB_PASS" and "DB_NAME"
 * (recipe in docs/handoff.md); it fails when they are missing.
 */

const KINDS = [statementImportKind]
const NO_BILLING: ImportJobSetup = { kinds: KINDS, billingEnabled: false, graceDays: 0 }
const FIXTURES = new URL(`./statements/`, import.meta.url)

const actor = (userId: number) => ({ userId }) as Actor
const job = (id: string) => ({ id: uuidV7(), aggregateId: id }) as OutboxEvent

async function fixture(name: string): Promise<Uint8Array<ArrayBuffer>> {
  return await Deno.readFile(new URL(name, FIXTURES))
}

function handlers(sql: postgres.Sql) {
  const dependencies: ImportHandlerDependencies = {
    roleOf: async (groupId, userId) =>
      (await sql<{ role: GroupRole }[]>`
        SELECT role FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId}
      `)[0]?.role ?? null,
    imports: new PostgresImportRepository(sql, KINDS, NO_BILLING),
    kinds: KINDS,
    readLimit: importReadLimit(),
  }
  return {
    create: createImportCreateHandler(dependencies),
    mayCreate: createImportMayCreateHandler(dependencies),
    get: createImportGetHandler(dependencies),
    check: createImportCheckHandler(dependencies),
    commit: createImportCommitHandler(dependencies),
    options: createImportOptionsHandler(dependencies),
    undo: createImportUndoHandler(dependencies),
  }
}

/** The code of the `ImportError` that `run` rejects with, or `null` when it resolves. */
async function codeOf(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run()
    return null
  } catch (error) {
    if (error instanceof ImportError) return error.code
    throw error
  }
}

/** A household with a euro bank account, savings, and a category of each kind, made by its owner. */
async function household(sql: postgres.Sql) {
  const members = await team(sql)
  const accounts = new PostgresAccountRepository(sql)
  const categories = new PostgresCategoryRepository(sql)
  const account = async (name: string, currency = `EUR`) =>
    (await accounts.create({
      groupId: members.groupId,
      id: uuidV7(),
      name,
      kind: AccountKind.BANK,
      currency,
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
  const bank = await account(`Bank`)
  const savings = await account(`Savings`)
  const groceries = await category(`Groceries`, CategoryKind.EXPENSE)
  const shopping = await category(`Shopping`, CategoryKind.EXPENSE)
  const salary = await category(`Salary`, CategoryKind.INCOME)
  const options = { accountId: bank, expenseCategoryId: groceries, incomeCategoryId: salary }
  /** Each account's balance, by name. */
  const balances = async () =>
    Object.fromEntries(
      (await accounts.list(members.groupId, false)).map((row) => [row.name, row.balance]),
    )
  return { ...members, account, bank, savings, groceries, shopping, salary, options, balances }
}

type Household = Awaited<ReturnType<typeof household>>

/** Uploads `file` to the household's bank account as its editor and runs the read job. */
async function uploaded(
  sql: postgres.Sql,
  h: Household,
  file: Uint8Array,
  options: Record<string, string> = h.options,
): Promise<ImportSummary> {
  const api = handlers(sql)
  const created = await api.create(
    new ImportCreateCommand({
      actor: actor(h.editor),
      groupId: h.groupId,
      kind: `bank-statement`,
      // The format is read from the bytes, never the name: any accepted extension does.
      fileName: `statement.txt`,
      file: await importUpload(file),
      options,
    }),
  )
  await importReadJob(sql, KINDS)(job(created.id))
  return await get(sql, h, created.id)
}

async function get(sql: postgres.Sql, h: Household, importId: string) {
  return await handlers(sql).get(
    new ImportGetQuery({ actor: actor(h.editor), groupId: h.groupId, importId }),
  )
}

async function preview(sql: postgres.Sql, h: Household, importId: string) {
  return await handlers(sql).check(
    new ImportCheckQuery({
      actor: actor(h.editor),
      groupId: h.groupId,
      importId,
      mapping: MAPPING,
    }),
  )
}

/**
 * Confirms the import as its editor, with the rows to `keep` despite an overridable skip, and runs
 * the save job: the import, after it.
 */
async function confirm(
  sql: postgres.Sql,
  h: Household,
  importId: string,
  choices?: Record<string, Record<string, string>>,
  setup: ImportJobSetup = NO_BILLING,
  keep?: number[],
) {
  await handlers(sql).commit(
    new ImportCommitCommand({
      actor: actor(h.editor),
      groupId: h.groupId,
      importId,
      mapping: MAPPING,
      choices,
      keep,
    }),
  )
  await importCommitJob(sql, setup)(job(importId))
  return await get(sql, h, importId)
}

/** Uploads, previews and confirms `file`: the import, after it. */
async function imported(sql: postgres.Sql, h: Household, file: Uint8Array) {
  const read = await uploaded(sql, h, file)
  return await confirm(sql, h, read.id)
}

interface Entry {
  date: string
  amount: number
  kind: TransactionKind
  memo: string
  categoryId: string
  bankReference: string | null
}

/** The household's live entries, oldest first. */
async function entries(sql: postgres.Sql, groupId: string): Promise<Entry[]> {
  return await sql<Entry[]>`
    SELECT to_char(date, 'YYYY-MM-DD') AS date, amount::int AS amount, kind, memo,
      category_id::text AS "categoryId", bank_reference AS "bankReference"
    FROM transactions WHERE group_id = ${groupId} AND deleted_at IS NULL
    ORDER BY date, amount, memo
  `
}

Deno.test("statement imports: upload, preview and an unsaved import add no entry; Confirm adds exactly the previewed rows", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`signed.csv`)

    const left = await uploaded(sql, h, file)
    expect(left.status).toBe(ImportStatus.READY)
    await preview(sql, h, left.id)
    expect(await entries(sql, h.groupId)).toEqual([])
    // An import nobody confirms is cancelled by the cleanup a day later.
    const old = new Date(Date.now() - IMPORT_STALE_MS - 60_000)
    await sql`UPDATE imports SET created_at = ${old} WHERE id = ${left.id}`
    expect(await deleteStaleImports(sql)).toBe(1)
    expect(await entries(sql, h.groupId)).toEqual([])

    const read = await uploaded(sql, h, file)
    const checked = await preview(sql, h, read.id)
    expect(checked).toMatchObject({ rowCount: 3, valid: 3, withErrors: 0 })
    const previewed = checked.reviews!.filter((review) => review.skip === null)
    const done = await confirm(sql, h, read.id)

    expect(done).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: previewed.length })
    expect(await entries(sql, h.groupId)).toEqual([
      {
        date: `2026-01-03`,
        amount: -8437,
        kind: TransactionKind.EXPENSE,
        memo: `Example Grocer`,
        categoryId: h.groceries,
        bankReference: null,
      },
      {
        date: `2026-01-03`,
        amount: -8437,
        kind: TransactionKind.EXPENSE,
        memo: `Example Grocer`,
        categoryId: h.groceries,
        bankReference: null,
      },
      {
        date: `2026-01-02`,
        amount: 250000,
        kind: TransactionKind.INCOME,
        memo: `Example Employer salary`,
        categoryId: h.salary,
        bankReference: null,
      },
    ].sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount))
    expect(previewed.map((review) => review.cells[1]).sort()).toEqual(
      [`-84.37`, `-84.37`, `2500.00`],
    )
  })
})

for (
  const [name, saved] of [
    [`signed.csv`, 3],
    [`statement.ofx`, 2],
    [`statement.qif`, 2],
    [`camt053.xml`, 2],
    [`statement.mt940.sta`, 2],
  ] as const
) {
  Deno.test(`statement imports: ${name} imports end to end, and a second import of it adds nothing`, async () => {
    await withSchema(async (sql) => {
      const h = await household(sql)
      const file = await fixture(name)

      const first = await imported(sql, h, file)
      expect(first).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: saved })
      const after = await entries(sql, h.groupId)
      expect(after).toHaveLength(saved)

      const again = await uploaded(sql, h, file)
      const reviews = (await preview(sql, h, again.id)).reviews!
      expect(reviews.map((review) => review.skip)).toEqual(Array(saved).fill(SKIP_SAVED_BEFORE))
      const second = await confirm(sql, h, again.id)
      expect(second).toMatchObject({
        status: ImportStatus.COMMITTED,
        savedCount: 0,
        skippedCount: saved,
      })
      expect(await entries(sql, h.groupId)).toEqual(after)
    })
  })
}

Deno.test("statement imports: a bank's reference finds the saved entry even after its memo was edited", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`statement.ofx`)
    await imported(sql, h, file)
    await sql`UPDATE transactions SET memo = 'Edited by hand' WHERE group_id = ${h.groupId}`

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([SKIP_SAVED_BEFORE, SKIP_SAVED_BEFORE])
  })
})

Deno.test("statement imports: an imported entry later split is still found, and the same file skips every row (#113)", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`statement.ofx`)
    await imported(sql, h, file)
    const [entry] = await sql<{ id: string; version: number; amount: string; memo: string }[]>`
      SELECT id, version, abs(amount)::text AS amount, memo FROM transactions
      WHERE group_id = ${h.groupId} AND bank_reference = 'OFX-0001'
    `
    const stored = (await new PostgresTransactionRepository(sql).get(h.groupId, entry.id))!
    const total = Math.abs(stored.amount)
    // The groceries entry becomes groceries and shopping; the bank reference stays on the entry.
    await new PostgresTransactionRepository(sql).update({
      groupId: h.groupId,
      id: entry.id,
      expectedVersion: stored.version,
      accountId: stored.accountId,
      categoryId: stored.categoryId,
      kind: stored.kind,
      amount: total,
      currency: stored.currency,
      memo: stored.memo,
      date: stored.date,
      parts: [
        { categoryId: stored.categoryId, amount: total - 1 },
        { categoryId: h.shopping, amount: 1 },
      ],
    }, h.owner)

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([SKIP_SAVED_BEFORE, SKIP_SAVED_BEFORE])
  })
})

Deno.test("statement imports: a row with a reference matches an entry without one by date, amount and memo, never one with another reference", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`statement.ofx`)
    await imported(sql, h, file)
    // The first entry lost its reference, as one brought back from an export does; the second
    // carries another bank's reference, so it is another payment that looks the same.
    await sql`
      UPDATE transactions SET bank_reference = NULL
      WHERE group_id = ${h.groupId} AND bank_reference = 'OFX-0001'
    `
    await sql`
      UPDATE transactions SET bank_reference = 'OTHER-0002'
      WHERE group_id = ${h.groupId} AND bank_reference = 'OFX-0002'
    `

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([SKIP_SAVED_BEFORE, null])
  })
})

Deno.test("statement imports: a file with one of two equal rows saved before saves only the other", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await imported(sql, h, await fixture(`signed.csv`))
    const [one] = await sql<{ id: string }[]>`
      SELECT id FROM transactions WHERE group_id = ${h.groupId} AND amount = -8437 LIMIT 1
    `
    await sql`UPDATE transactions SET deleted_at = now() WHERE id = ${one.id}`

    const again = await uploaded(sql, h, await fixture(`signed.csv`))
    const done = await confirm(sql, h, again.id)
    expect(done).toMatchObject({ savedCount: 1, skippedCount: 2 })
    expect((await entries(sql, h.groupId)).filter((row) => row.amount === -8437)).toHaveLength(2)
  })
})

Deno.test("statement imports: an equal entry in another account of the household is not saved before", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`statement.ofx`)
    const intoSavings = await uploaded(sql, h, file, { ...h.options, accountId: h.savings })
    await confirm(sql, h, intoSavings.id)

    const read = await uploaded(sql, h, file)
    expect((await preview(sql, h, read.id)).reviews!.map((review) => review.skip)).toEqual(
      [null, null],
    )
  })
})

Deno.test("statement imports: an entry found by its reference does not also skip an equal row without one", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await imported(sql, h, statement([[`2026-03-01`, `Coffee Bar`, -300, `REF-1`]]))

    const read = await uploaded(
      sql,
      h,
      statement([
        [`2026-03-01`, `Coffee Bar`, -300, `REF-1`],
        [`2026-03-01`, `Coffee Bar`, -300],
      ]),
    )
    expect((await preview(sql, h, read.id)).reviews!.map((review) => review.skip)).toEqual(
      [SKIP_SAVED_BEFORE, null],
    )
  })
})

Deno.test("statement imports: a CSV entry whose memo was edited is still skipped as saved before", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`signed.csv`)
    await imported(sql, h, file)
    await sql`UPDATE transactions SET memo = 'Renamed by hand' WHERE group_id = ${h.groupId}`

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual(Array(3).fill(SKIP_SAVED_BEFORE))
  })
})

Deno.test("statement imports: a CSV entry whose date was moved outside the statement range is still skipped as saved before", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`signed.csv`)
    await imported(sql, h, file)
    await sql`UPDATE transactions SET date = '2026-02-15' WHERE group_id = ${h.groupId}`

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual(Array(3).fill(SKIP_SAVED_BEFORE))
  })
})

Deno.test("statement imports: a CSV entry whose amount was edited is still skipped as saved before", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`signed.csv`)
    await imported(sql, h, file)
    await sql`
      UPDATE transactions SET account_amount = -9000, amount = -9000
      WHERE group_id = ${h.groupId} AND amount = -8437
    `

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual(Array(3).fill(SKIP_SAVED_BEFORE))
  })
})

Deno.test("statement imports: a CSV entry moved to another account is still skipped when re-importing the original account", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`signed.csv`)
    await imported(sql, h, file)
    await sql`UPDATE transactions SET account_id = ${h.savings} WHERE group_id = ${h.groupId}`

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual(Array(3).fill(SKIP_SAVED_BEFORE))
  })
})

Deno.test("statement imports: an OFX entry with a reference moved to another account is still skipped when re-importing the original account", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`statement.ofx`)
    await imported(sql, h, file)
    await sql`UPDATE transactions SET account_id = ${h.savings} WHERE group_id = ${h.groupId}`

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([SKIP_SAVED_BEFORE, SKIP_SAVED_BEFORE])
  })
})

Deno.test("statement imports: two equal CSV rows with one renamed still skip both as saved before", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = statement([
      [`2026-03-01`, `Coffee Bar`, -300],
      [`2026-03-01`, `Coffee Bar`, -300],
    ])
    await imported(sql, h, file)
    const [one] = await sql<{ id: string }[]>`
      SELECT id FROM transactions WHERE group_id = ${h.groupId} LIMIT 1
    `
    await sql`UPDATE transactions SET memo = 'Morning espresso' WHERE id = ${one.id}`

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([SKIP_SAVED_BEFORE, SKIP_SAVED_BEFORE])
  })
})

Deno.test("statement imports: a CSV row imported to another account is not skipped as saved before", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`signed.csv`)
    const intoSavings = await uploaded(sql, h, file, { ...h.options, accountId: h.savings })
    await confirm(sql, h, intoSavings.id)

    const read = await uploaded(sql, h, file)
    expect((await preview(sql, h, read.id)).reviews!.map((review) => review.skip)).toEqual(
      [null, null, null],
    )
  })
})

Deno.test("statement imports: a manual entry without a stored bank row still matches by current fields", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await new PostgresTransactionRepository(sql).create({
      groupId: h.groupId,
      id: uuidV7(),
      accountId: h.bank,
      categoryId: h.groceries,
      kind: TransactionKind.EXPENSE,
      amount: 8437,
      currency: `EUR`,
      memo: `Example Grocer`,
      date: `2026-01-03`,
      allowance: null,
    }, h.owner)

    const read = await uploaded(sql, h, await fixture(`signed.csv`))
    const skips = (await preview(sql, h, read.id)).reviews!.map((review) => review.skip)
    expect(skips.filter((skip) => skip === SKIP_SAVED_BEFORE)).toHaveLength(1)
  })
})

Deno.test("statement imports: a legacy entry with a bank reference and no stored bank row matches across accounts", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`statement.ofx`)
    await imported(sql, h, file)
    await sql`
      UPDATE transactions
      SET account_id = ${h.savings},
          bank_account_id = NULL,
          bank_date = NULL,
          bank_amount = NULL,
          bank_memo = NULL
      WHERE group_id = ${h.groupId}
    `

    const again = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, again.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([SKIP_SAVED_BEFORE, SKIP_SAVED_BEFORE])
  })
})

Deno.test("statement imports: an imported entry in another household is not skipped as saved before", async () => {
  await withSchema(async (sql) => {
    const h1 = await household(sql)
    const h2 = await household(sql)
    const file = await fixture(`signed.csv`)
    await imported(sql, h2, file)

    const read = await uploaded(sql, h1, file)
    expect((await preview(sql, h1, read.id)).reviews!.map((review) => review.skip)).toEqual(
      [null, null, null],
    )
  })
})

Deno.test("statement imports: migration 0017 backfills bank row columns idempotently and enforces constraints", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await imported(sql, h, statement([[`2026-03-01`, `Coffee Bar`, -300]]))
    await new PostgresTransactionRepository(sql).create({
      groupId: h.groupId,
      id: uuidV7(),
      accountId: h.bank,
      categoryId: h.groceries,
      kind: TransactionKind.EXPENSE,
      amount: 500,
      currency: `EUR`,
      memo: `Manual Tea`,
      date: `2026-03-02`,
      allowance: null,
    }, h.owner)
    const historyImportId = uuidV7()
    await sql`
      INSERT INTO imports (
        id, group_id, user_id, kind, status, file_name, file_size
      ) VALUES (
        ${historyImportId}, ${h.groupId}, ${h.owner}, 'app-history', ${ImportStatus.COMMITTED},
        'history.csv', 10
      )
    `
    await new PostgresTransactionRepository(sql).create({
      groupId: h.groupId,
      id: uuidV7(),
      accountId: h.bank,
      categoryId: h.groceries,
      kind: TransactionKind.EXPENSE,
      amount: 500,
      currency: `EUR`,
      memo: `History Import`,
      date: `2026-03-03`,
      allowance: null,
    }, h.owner)
    await sql`
      UPDATE transactions SET import_batch_id = ${historyImportId}
      WHERE group_id = ${h.groupId} AND memo = 'History Import'
    `
    // Simulate the pre-migration table state with a statement import, history import, and manual entry.
    await sql`
      ALTER TABLE transactions
        DROP COLUMN bank_account_id,
        DROP COLUMN bank_date,
        DROP COLUMN bank_amount,
        DROP COLUMN bank_memo
    `
    const migration = await Deno.readTextFile(
      new URL(
        `../../libs/server/db/migrations/2027_02_10_0017_transaction_bank_row.sql`,
        import.meta.url,
      ),
    )
    await sql.unsafe(migration)
    // Edit the backfilled statement entry before rerunning: the second run must keep original bank_memo.
    await sql`
      UPDATE transactions SET memo = 'Coffee Bar Renamed'
      WHERE group_id = ${h.groupId} AND memo = 'Coffee Bar'
    `
    await sql.unsafe(migration)

    const rows = await sql<{
      memo: string
      imported: boolean
      bankAccountId: string | null
      bankDate: string | null
      bankAmount: string | null
      bankMemo: string | null
    }[]>`
      SELECT memo, import_batch_id IS NOT NULL AS imported,
        bank_account_id::text AS "bankAccountId",
        to_char(bank_date, 'YYYY-MM-DD') AS "bankDate",
        bank_amount::text AS "bankAmount",
        bank_memo AS "bankMemo"
      FROM transactions WHERE group_id = ${h.groupId} ORDER BY memo
    `
    expect(rows).toEqual([
      {
        memo: `Coffee Bar Renamed`,
        imported: true,
        bankAccountId: h.bank,
        bankDate: `2026-03-01`,
        bankAmount: `-300`,
        bankMemo: `Coffee Bar`,
      },
      {
        memo: `History Import`,
        imported: true,
        bankAccountId: null,
        bankDate: null,
        bankAmount: null,
        bankMemo: null,
      },
      {
        memo: `Manual Tea`,
        imported: false,
        bankAccountId: null,
        bankDate: null,
        bankAmount: null,
        bankMemo: null,
      },
    ])
    await expect(
      sql`UPDATE transactions SET bank_account_id = ${h.bank} WHERE group_id = ${h.groupId} AND memo = 'Manual Tea'`,
    ).rejects.toThrow()
    await expect(
      sql`UPDATE transactions SET bank_amount = 0 WHERE group_id = ${h.groupId} AND memo = 'Coffee Bar Renamed'`,
    ).rejects.toThrow()
  })
})

Deno.test("statement imports: of two equal rows near one transfer side, only one is skipped", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await new PostgresTransferRepository(sql).create(
      {
        groupId: h.groupId,
        id: uuidV7(),
        fromAccountId: h.savings,
        toAccountId: h.bank,
        sentAmount: 25_000,
        memo: ``,
        date: `2026-03-02`,
        allowance: null,
      } as Parameters<PostgresTransferRepository[`create`]>[0],
      h.owner,
    )

    const read = await uploaded(
      sql,
      h,
      statement([[`2026-03-01`, `From savings`, 25_000], [`2026-03-01`, `From savings`, 25_000]]),
    )
    expect((await preview(sql, h, read.id)).reviews!.map((review) => review.skip)).toEqual(
      [SKIP_TRANSFER, null],
    )
  })
})

Deno.test("statement imports: a row matching a side of a transfer within three days is skipped", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const transfer = (date: string) =>
      new PostgresTransferRepository(sql).create(
        {
          groupId: h.groupId,
          id: uuidV7(),
          fromAccountId: h.savings,
          toAccountId: h.bank,
          sentAmount: 250000,
          memo: ``,
          date,
          allowance: null,
        } as Parameters<PostgresTransferRepository[`create`]>[0],
        h.owner,
      )
    // The salary row is 2 January: 5 January is three days off, 6 January four.
    await transfer(`2026-01-06`)
    const far = await uploaded(sql, h, await fixture(`signed.csv`))
    expect((await preview(sql, h, far.id)).reviews!.map((review) => review.skip)).toEqual(
      [null, null, null],
    )

    await transfer(`2026-01-05`)
    const near = await uploaded(sql, h, await fixture(`signed.csv`))
    expect((await preview(sql, h, near.id)).reviews!.map((review) => review.skip)).toEqual(
      [SKIP_TRANSFER, null, null],
    )
    expect(await confirm(sql, h, near.id)).toMatchObject({ savedCount: 2, skippedCount: 1 })
  })
})

Deno.test("statement imports: undo of batch A after a manual entry and batch B removes only A's rows, and the balances return", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const before = await h.balances()
    const a = await imported(sql, h, await fixture(`statement.ofx`))
    await new PostgresTransactionRepository(sql).create(
      {
        groupId: h.groupId,
        id: uuidV7(),
        accountId: h.bank,
        categoryId: h.groceries,
        kind: TransactionKind.EXPENSE,
        amount: 1000,
        currency: `EUR`,
        memo: `Typed by hand`,
        date: `2026-01-07`,
        allowance: null,
      } as Parameters<PostgresTransactionRepository[`create`]>[0],
      h.owner,
    )
    await imported(sql, h, await fixture(`statement.qif`))
    const withB = await entries(sql, h.groupId)
    expect(withB).toHaveLength(5)

    const undone = await handlers(sql).undo(
      new ImportUndoCommand({ actor: actor(h.editor), groupId: h.groupId, importId: a.id }),
    )
    expect(undone.status).toBe(ImportStatus.UNDONE)
    expect((await entries(sql, h.groupId)).map((row) => row.memo).sort()).toEqual(
      [`Example Employer · January salary`, `Example Pharmacy`, `Typed by hand`],
    )
    const [{ count: tombstones }] = await sql<{ count: number }[]>`
      SELECT count(*)::int FROM group_change_tombstones WHERE group_id = ${h.groupId}
    `
    expect(tombstones).toBe(2)
    // Without A: the 10.00 typed by hand and B's 1250.00 in and 75.25 out, from a zero start.
    expect(before).toEqual({ Bank: 0, Savings: 0 })
    expect(await h.balances()).toEqual({ Bank: -10_00 + 1250_00 - 75_25, Savings: 0 })
  })
})

Deno.test("statement imports: a household whose plan lapsed saves no row and the import keeps waiting with its refusal", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, await fixture(`statement.ofx`))
    const done = await confirm(sql, h, read.id, undefined, {
      kinds: KINDS,
      billingEnabled: true,
      graceDays: 0,
    })
    expect(done).toMatchObject({
      status: ImportStatus.READY,
      refusal: { entitlement: `maxTransactions`, limit: 0, tooMany: false },
    })
    expect(await entries(sql, h.groupId)).toEqual([])
  })
})

Deno.test("statement imports: a row's category choice is saved, and a choice of the wrong kind fails the save", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, await fixture(`statement.ofx`))
    const done = await confirm(sql, h, read.id, { "2": { category: h.shopping } })
    expect(done.savedCount).toBe(2)
    expect((await entries(sql, h.groupId)).map((row) => row.categoryId).sort()).toEqual(
      [h.salary, h.shopping].sort(),
    )

    const other = await household(sql)
    const wrong = await uploaded(sql, other, await fixture(`statement.ofx`))
    const failed = await confirm(sql, other, wrong.id, { "2": { category: other.salary } })
    expect(failed.status).toBe(ImportStatus.FAILED)
    expect(await entries(sql, other.groupId)).toEqual([])
  })
})

Deno.test("statement imports: an account or category of another household is not found, and a wrong category kind is refused", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await household(sql)
    const file = await fixture(`statement.ofx`)
    const upload = (options: Record<string, string>) => () => uploaded(sql, h, file, options)

    expect(await codeOf(upload({ ...h.options, accountId: other.bank }))).toBe(`ITEM_NOT_FOUND`)
    expect(await codeOf(upload({ ...h.options, expenseCategoryId: other.groceries }))).toBe(
      `ITEM_NOT_FOUND`,
    )
    expect(await codeOf(upload({ ...h.options, incomeCategoryId: other.salary }))).toBe(
      `ITEM_NOT_FOUND`,
    )
    expect(await codeOf(upload({ ...h.options, expenseCategoryId: h.salary }))).toBe(
      `INVALID_REQUEST`,
    )
    expect(await codeOf(upload({ ...h.options, incomeCategoryId: h.groceries }))).toBe(
      `INVALID_REQUEST`,
    )
    expect(await codeOf(upload({ accountId: h.bank }))).toBe(`INVALID_REQUEST`)
    const [{ count }] = await sql<{ count: number }[]>`SELECT count(*)::int FROM imports`
    expect(count).toBe(0)
  })
})

Deno.test("statement imports: a statement in another currency than the account's saves nothing", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const dollars = await h.account(`Dollars`, `USD`)
    const read = await uploaded(sql, h, await fixture(`camt053.xml`), {
      ...h.options,
      accountId: dollars,
    })
    const checked = await preview(sql, h, read.id)
    expect(checked).toMatchObject({ valid: 0, withErrors: 2 })
    expect(checked.rows[0].errors).toEqual([
      { code: `accountCurrency`, values: { held: `USD`, stated: `EUR` } },
    ])
  })
})

Deno.test("statement imports: the admin list shows the kind and the counts, and no payee or memo", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await imported(sql, h, await fixture(`camt053.xml`))
    const broken = new TextEncoder().encode(
      `Date,Description,Amount,Currency,Balance\n2026-01-02,Example Secret Payee,10.00,EUR,99.00\n` +
        `2026-01-03,Example Secret Shop,-1.00,EUR,1.00\n`,
    )
    const failed = await uploaded(sql, h, broken)
    expect(failed.status).toBe(ImportStatus.FAILED)

    const page = await listAdminImports(sql, { status: `all`, page: 1 })
    expect(page.imports.map((row) => row.kind)).toEqual([`bank-statement`, `bank-statement`])
    const text = JSON.stringify(page)
    for (const content of [`Example`, `Secret`, `Invoice`, `Licence`, `BANK-REF`]) {
      expect(text).not.toContain(content)
    }
  })
})

// #region Column choice

const encode = (text: string) => new TextEncoder().encode(text)

/** A CSV no built-in profile reads: date, text, amount and balance, German style. */
const UNKNOWN = encode(
  `Datum;Text;Betrag;Saldo\n02.01.2026;Example Gehalt;2500,00;2500,00\n` +
    `03.01.2026;Example Laden;-84,37;2415,63\n`,
)

/** Another layout no built-in profile reads, with another header. */
const OTHER_LAYOUT = encode(
  `Buchung;Zweck;Wert\n02.01.2026;Example Miete;-900,00\n`,
)

interface ColumnQuestion {
  headerKey: string
  header: string[]
  rows: string[][]
  guess: Record<string, string> | null
  /** Why a saved format failed this file, when the question asks again because of it. */
  problem?: string
}

/** The payload of the column question `read` asks; fails when it asks none. */
function asked(read: ImportSummary): ColumnQuestion {
  expect(read.status).toBe(ImportStatus.NEEDS_INPUT)
  expect(read.input?.reason).toBe(MAP_COLUMNS)
  return read.input!.payload as ColumnQuestion
}

/** The answer naming {@link UNKNOWN}'s columns for `headerKey`, with `extra` keys over it. */
function columns(h: Household, headerKey: string, extra: Record<string, string> = {}) {
  return {
    ...h.options,
    headerKey,
    dateColumn: `0`,
    datePattern: `DD.MM.YYYY`,
    amountColumn: `2`,
    memoColumn: `1`,
    balanceColumn: `3`,
    decimalMark: `,`,
    ...extra,
  }
}

/** Answers the import's question as `userId` (its editor by default) and runs the read job. */
async function answered(
  sql: postgres.Sql,
  h: Household,
  importId: string,
  options: Record<string, string>,
  userId = h.editor,
): Promise<ImportSummary> {
  await handlers(sql).options(
    new ImportOptionsCommand({ actor: actor(userId), groupId: h.groupId, importId, options }),
  )
  await importReadJob(sql, KINDS)(job(importId))
  return await get(sql, h, importId)
}

/** The household's saved statement formats. */
async function formats(sql: postgres.Sql, groupId: string) {
  return await sql<{ headerKey: string; profile: { payee?: number; description?: number } }[]>`
    SELECT header_key, profile FROM statement_formats WHERE group_id = ${groupId}
  `
}

/** Uploads {@link UNKNOWN}, answers its question and saves it: the household then has its format. */
async function savedFormat(sql: postgres.Sql, h: Household): Promise<string> {
  const read = await uploaded(sql, h, UNKNOWN)
  const { headerKey } = asked(read)
  await answered(sql, h, read.id, columns(h, headerKey))
  await confirm(sql, h, read.id)
  return headerKey
}

Deno.test("column choice: a CSV no built-in profile reads asks for its columns with its header key, header and rows within the cap", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const question = asked(await uploaded(sql, h, UNKNOWN))
    expect(question.headerKey).toMatch(/^[0-9a-f]{64}$/)
    expect(question.header).toEqual([`Datum`, `Text`, `Betrag`, `Saldo`])
    expect(question.rows).toEqual([
      [`02.01.2026`, `Example Gehalt`, `2500,00`, `2500,00`],
      [`03.01.2026`, `Example Laden`, `-84,37`, `2415,63`],
    ])
    expect(encode(JSON.stringify(question)).byteLength).toBeLessThanOrEqual(16 * 1024)
  })
})

Deno.test("column choice: a valid answer for the header reads the rows, and the save adds them", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, UNKNOWN)
    const done = await answered(sql, h, read.id, columns(h, asked(read).headerKey))
    expect(done.status).toBe(ImportStatus.READY)
    expect(done.rowCount).toBe(2)
    expect((await confirm(sql, h, read.id)).status).toBe(ImportStatus.COMMITTED)
    expect((await entries(sql, h.groupId)).map((row) => [row.date, row.amount, row.memo]))
      .toEqual([[`2026-01-02`, 250_000, `Example Gehalt`], [`2026-01-03`, -8437, `Example Laden`]])
  })
})

// spy4x/pursekin#968: a total line at the end refused the whole file.
Deno.test("column choice: a total line is named before the save, and the save adds the other rows and counts it left out", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const total = encode(`Total;;2.415,63 EUR;\n`)
    const read = await uploaded(sql, h, new Uint8Array([...UNKNOWN, ...total]))
    const done = await answered(sql, h, read.id, columns(h, asked(read).headerKey))
    expect(done.status).toBe(ImportStatus.READY)
    const checked = await preview(sql, h, read.id)
    expect(checked).toMatchObject({ rowCount: 3, valid: 2, withErrors: 1 })
    expect(checked.rows).toEqual([{ row: 3, line: 4, errors: [{ code: `lineUnreadable` }] }])
    expect(await entries(sql, h.groupId)).toEqual([])
    expect(await confirm(sql, h, read.id))
      .toMatchObject({ status: ImportStatus.COMMITTED, savedCount: 2, errorCount: 1 })
    expect((await entries(sql, h.groupId)).map((row) => row.amount)).toEqual([250_000, -8437])
  })
})

Deno.test("column choice: an answer carrying another pending import's header key asks again", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, UNKNOWN)
    const other = asked(await uploaded(sql, h, OTHER_LAYOUT))
    const again = await answered(sql, h, read.id, {
      ...h.options,
      headerKey: other.headerKey,
      dateColumn: `0`,
      datePattern: `DD.MM.YYYY`,
      amountColumn: `2`,
    })
    expect(asked(again).headerKey).toBe(asked(read).headerKey)
  })
})

Deno.test("column choice: a household's saved format reads the next file of the header without asking", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await savedFormat(sql, h)
    const next = await uploaded(
      sql,
      h,
      encode(`datum ; TEXT ; Betrag ; Saldo\n04.01.2026;Example Kino;-12,00;2403,63\n`),
    )
    expect(next.status).toBe(ImportStatus.READY)
    expect(next.rowCount).toBe(1)
  })
})

// spy4x/pursekin#587: a wrong date order saved from a file whose days were all 12 or less.
Deno.test("column choice: a saved format whose read fails asks again with it as the guess, and the answer replaces it", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const first = await uploaded(
      sql,
      h,
      encode(`Datum;Text;Betrag;Saldo\n02/01/2026;Example Gehalt;2500,00;2500,00\n`),
    )
    const key = asked(first).headerKey
    const slashes = { datePattern: `MM/DD/YYYY` }
    expect((await answered(sql, h, first.id, columns(h, key, slashes))).status)
      .toBe(ImportStatus.READY)
    await confirm(sql, h, first.id)

    const next = await uploaded(
      sql,
      h,
      encode(`Datum;Text;Betrag;Saldo\n13/01/2026;Example Secret;-84,37;2415,63\n`),
    )
    const again = asked(next)
    expect(again.headerKey).toBe(key)
    expect(again.guess).toMatchObject({ datePattern: `MM/DD/YYYY`, headerLine: `1` })
    expect(again.problem).toContain(`line 2`)
    expect(again.problem).not.toContain(`Secret`)

    const done = await answered(sql, h, next.id, columns(h, key, { datePattern: `DD/MM/YYYY` }))
    expect(done.status).toBe(ImportStatus.READY)
    await confirm(sql, h, next.id)
    const saved = await sql<{ pattern: string }[]>`
      SELECT profile->'date'->>'pattern' AS pattern FROM statement_formats
      WHERE group_id = ${h.groupId}
    `
    expect(saved.map((row) => row.pattern)).toEqual([`DD/MM/YYYY`])
  })
})

Deno.test("column choice: a saved format that is no valid profile is passed over, and the file asks with no problem named", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await savedFormat(sql, h)
    await sql`UPDATE statement_formats SET profile = '{}'::jsonb WHERE group_id = ${h.groupId}`
    const question = asked(await uploaded(sql, h, UNKNOWN))
    expect(question.problem).toBeUndefined()
  })
})

/** A CSV whose two preamble lines are padded to the header's width, so line 1 looks like a header. */
function padded(rows: string): Uint8Array {
  return encode(`Bank export;;;\nKonto Example;;;\nDatum;Text;Betrag;Saldo\n${rows}`)
}

Deno.test("column choice: an answer naming a later header line skips a padded preamble, and its saved format reads the next such file", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(
      sql,
      h,
      padded(
        `02.01.2026;Example Gehalt;2500,00;2500,00\n03.01.2026;Example Laden;-84,37;2415,63\n`,
      ),
    )
    const question = asked(read)
    expect(question.header).toEqual([`Bank export`, ``, ``, ``])
    const done = await answered(
      sql,
      h,
      read.id,
      columns(h, question.headerKey, { headerLine: `3` }),
    )
    expect(done.status).toBe(ImportStatus.READY)
    expect(done.rowCount).toBe(2)
    expect((await confirm(sql, h, read.id)).status).toBe(ImportStatus.COMMITTED)
    expect((await entries(sql, h.groupId)).map((row) => [row.date, row.amount]))
      .toEqual([[`2026-01-02`, 250_000], [`2026-01-03`, -8437]])

    const next = await uploaded(sql, h, padded(`04.01.2026;Example Kino;-12,00;2403,63\n`))
    expect(next.status).toBe(ImportStatus.READY)
    expect(next.rowCount).toBe(1)
  })
})

Deno.test("column choice: a header line past the file's end or narrower than the chosen columns fails the import in words, and a lone header line is refused", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, UNKNOWN)
    const key = asked(read).headerKey
    expect(await codeOf(() => answered(sql, h, read.id, { ...h.options, headerLine: `3` })))
      .toBe(`INVALID_REQUEST`)
    const failed = await answered(sql, h, read.id, columns(h, key, { headerLine: `99999` }))
    expect(failed.status).toBe(ImportStatus.FAILED)
    expect(failed.failure).toContain(`past the end of the file`)
    expect(failed.failure).not.toContain(`Example`)

    const narrow = await uploaded(
      sql,
      h,
      padded(`02.01.2026;Example Gehalt;2500,00;2500,00\nEnde\n`),
    )
    const narrowKey = asked(narrow).headerKey
    // The columns lie in the asked header of four cells but past line 5's one.
    const refused = await answered(sql, h, narrow.id, columns(h, narrowKey, { headerLine: `5` }))
    expect(refused.status).toBe(ImportStatus.FAILED)
    expect(refused.failure).toContain(`past the end of the chosen header line`)
  })
})

Deno.test("column choice: another household's saved format is never used, and the file asks", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await savedFormat(sql, h)
    const other = await household(sql)
    asked(await uploaded(sql, other, UNKNOWN))
    expect(await formats(sql, other.groupId)).toEqual([])
  })
})

Deno.test("column choice: an answer whose balances do not add up fails the import in words, quoting no cell", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = encode(
      `Datum;Text;Betrag;Saldo\n02.01.2026;Example Secret;2500,00;2500,00\n` +
        `03.01.2026;Example Secret;-84,37;9999,99\n`,
    )
    const read = await uploaded(sql, h, file)
    const failed = await answered(sql, h, read.id, columns(h, asked(read).headerKey))
    expect(failed.status).toBe(ImportStatus.FAILED)
    expect(failed.failure).toContain(`line 3`)
    expect(failed.failure).not.toContain(`Secret`)
    expect(failed.failure).not.toContain(`9999`)
  })
})

Deno.test("column choice: an answer naming a column past the asked header is refused, and the import still asks", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, UNKNOWN)
    const key = asked(read).headerKey
    expect(await codeOf(() => answered(sql, h, read.id, columns(h, key, { memoColumn: `4` }))))
      .toBe(`INVALID_REQUEST`)
    asked(await get(sql, h, read.id))
  })
})

Deno.test("column choice: an answer naming the asked header line and a column past it is refused, and the import still asks", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, UNKNOWN)
    const key = asked(read).headerKey
    const answer = columns(h, key, { headerLine: `1`, memoColumn: `4` })
    expect(await codeOf(() => answered(sql, h, read.id, answer))).toBe(`INVALID_REQUEST`)
    asked(await get(sql, h, read.id))
  })
})

Deno.test("column choice: an answer naming a later header line wider than the asked one reads the columns of that line", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(
      sql,
      h,
      // More two-cell lines than table lines, so the library sniffs `;` but guesses no header.
      encode(
        `Kontoauszug Example;\nKonto;Example\nZeitraum;Januar 2026\nStand;Example\n` +
          `Datum;Valuta;Text;Betrag;Saldo;Waehrung\n` +
          `02.01.2026;02.01.2026;Example Gehalt;2500,00;2500,00;EUR\n` +
          `03.01.2026;03.01.2026;Example Laden;-84,37;2415,63;EUR\n`,
      ),
    )
    // The file asks on line 1, two cells wide, and the chosen columns lie past it.
    const question = asked(read)
    expect(question.header).toEqual([`Kontoauszug Example`, ``])
    const done = await answered(
      sql,
      h,
      read.id,
      columns(h, question.headerKey, {
        headerLine: `5`,
        memoColumn: `2`,
        amountColumn: `3`,
        balanceColumn: `4`,
      }),
    )
    expect(done.status).toBe(ImportStatus.READY)
    expect(done.rowCount).toBe(2)
  })
})

Deno.test("column choice: a file whose first line is a lone title with no delimiter asks, and an answer naming the header on line 4 reads its rows", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(
      sql,
      h,
      // Across the whole file the decimal commas outvote `;`; only the table from line 4 on says
      // `;`, so the chosen line's delimiter must be sniffed from that line.
      encode(
        `Kontoauszug Example\nKonto;Example\nZeitraum;Januar 2026\n` +
          `Datum;Valuta;Text;Betrag;Saldo;Waehrung\n` +
          `02.01.2026;02.01.2026;Example Gehalt;2500,00;2500,00;EUR\n` +
          `03.01.2026;03.01.2026;Example Laden;-84,37;2415,63;EUR\n`,
      ),
    )
    const question = asked(read)
    const done = await answered(
      sql,
      h,
      read.id,
      columns(h, question.headerKey, {
        headerLine: `4`,
        memoColumn: `2`,
        amountColumn: `3`,
        balanceColumn: `4`,
      }),
    )
    expect(done.status).toBe(ImportStatus.READY)
    expect(done.rowCount).toBe(2)
  })
})

Deno.test("column choice: a header key no import of the household asks for is refused, even when another household's does", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, UNKNOWN)
    const other = await household(sql)
    const elsewhere = asked(await uploaded(sql, other, OTHER_LAYOUT))
    for (const headerKey of [`0`.repeat(64), elsewhere.headerKey]) {
      // Date, memo and amount only: an answer that fits the other household's three columns, so
      // only the household check can refuse it.
      const { balanceColumn: _, ...fits } = columns(h, headerKey)
      expect(await codeOf(() => answered(sql, h, read.id, fits))).toBe(`INVALID_REQUEST`)
    }
    asked(await get(sql, h, read.id))
  })
})

Deno.test("column choice: a partial answer, a column named twice or an unknown date order is refused", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, UNKNOWN)
    const key = asked(read).headerKey
    const { amountColumn: _, ...noAmount } = columns(h, key)
    const { headerKey: __, ...noKey } = columns(h, key)
    for (
      const answer of [
        noAmount,
        noKey,
        columns(h, key, { debitColumn: `2` }),
        columns(h, key, { memoColumn: `2` }),
        columns(h, key, { datePattern: `YY.DD.MM` }),
        columns(h, key, { dateColumn: `-1` }),
      ]
    ) {
      expect(await codeOf(() => answered(sql, h, read.id, answer))).toBe(`INVALID_REQUEST`)
    }
    asked(await get(sql, h, read.id))
  })
})

Deno.test("column choice: a viewer's answer to an editor's import is refused as not found and changes nothing", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, UNKNOWN)
    const key = asked(read).headerKey
    expect(await codeOf(() => answered(sql, h, read.id, columns(h, key), h.viewer)))
      .toBe(`ITEM_NOT_FOUND`)
    const still = await get(sql, h, read.id)
    expect(asked(still)).toEqual(asked(read))
    expect(still.options).toEqual(read.options)
  })
})

Deno.test("column choice: two saves of one header keep one format, the last save's, made by the last importer", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const first = await uploaded(sql, h, UNKNOWN)
    const second = await uploaded(
      sql,
      h,
      encode(`Datum;Text;Betrag;Saldo\n05.01.2026;Example Bar;-5,00;2410,63\n`),
    )
    const key = asked(first).headerKey
    expect(asked(second).headerKey).toBe(key)
    await answered(sql, h, first.id, columns(h, key))
    const { memoColumn: _, ...withoutMemo } = columns(h, key)
    await answered(sql, h, second.id, { ...withoutMemo, payeeColumn: `1` })
    const authors = async () =>
      (await sql<{ userId: number | null }[]>`
        SELECT updated_by_user_id AS user_id FROM statement_formats WHERE group_id = ${h.groupId}
      `).map((row) => row.userId)
    await confirm(sql, h, first.id)
    expect(await authors()).toEqual([h.editor])
    // Another member's earlier save of the header: the later save makes the importer its author.
    await sql`UPDATE statement_formats SET updated_by_user_id = ${h.owner}`
    await confirm(sql, h, second.id)
    expect(await authors()).toEqual([h.editor])
    const saved = await formats(sql, h.groupId)
    expect(saved.map((row) => [row.headerKey, row.profile.payee, row.profile.description]))
      .toEqual([[key, 1, undefined]])

    await confirm(sql, h, first.id)
    expect(await formats(sql, h.groupId)).toEqual(saved)
  })
})

Deno.test("column choice: a header past the question's cap fails the import in words, quoting none of it", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const header = Array.from({ length: 20 }, (_, index) => `Example${`x`.repeat(1_000)}${index}`)
    const failed = await uploaded(sql, h, encode(`${header.join(`;`)}\n${`1;`.repeat(19)}1\n`))
    expect(failed.status).toBe(ImportStatus.FAILED)
    expect(failed.failure).toContain(`header is too long`)
    expect(failed.failure).not.toContain(`Example`)
  })
})

Deno.test("column choice: the admin list shows the question's reason and none of its header or rows", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    asked(await uploaded(sql, h, UNKNOWN))
    const page = await listAdminImports(sql, { status: `all`, page: 1 })
    expect(page.imports.map((row) => row.inputReason)).toEqual([MAP_COLUMNS])
    const text = JSON.stringify(page)
    for (const content of [`Example`, `Datum`, `Betrag`, `headerKey`]) {
      expect(text).not.toContain(content)
    }
  })
})

// #endregion

// #region Payee memory

/**
 * A QIF statement, one row per `[date, payee, amount in cents, bank reference?]`, the reference in
 * QIF's number field. QIF names the payee in a field of
 * its own; the built-in CSV layout of `signed.csv` has only a description, which is the memo.
 */
function statement(
  rows: readonly (readonly [string, string, number, string?])[],
): Uint8Array<ArrayBuffer> {
  const entries = rows.map(([date, payee, cents, reference]) => {
    const [year, month, day] = date.split(`-`)
    const number = reference === undefined ? `` : `N${reference}\n`
    return `D${month}/${day}'${year.slice(2)}\nT${
      (cents / 100).toFixed(2)
    }\n${number}P${payee}\n^\n`
  })
  return new TextEncoder().encode(`!Type:Bank\n${entries.join(``)}`)
}

/** The household's payee memory: each key and its category, by key. */
async function memory(sql: postgres.Sql, groupId: string) {
  return await sql<{ payeeKey: string; categoryId: string }[]>`
    SELECT payee_key, category_id::text AS category_id
    FROM payee_memory WHERE group_id = ${groupId} ORDER BY payee_key
  `
}

/** The category suggestion of each row of the preview of `file`, uploaded for `h`. */
async function suggested(sql: postgres.Sql, h: Household, file: Uint8Array) {
  const read = await uploaded(sql, h, file)
  const reviews = (await preview(sql, h, read.id)).reviews!
  return { id: read.id, categories: reviews.map((review) => review.suggestions.category ?? null) }
}

const FIRST = statement([
  [`2026-02-01`, `CARD 4111********1111 COFFEE BAR REF 99812345`, -450],
  [`2026-02-02`, `Example Employer`, 250_000],
  [`2026-02-03`, `99812345`, -100],
])

Deno.test("payee memory: a preview and a cancelled import remember nothing; a saved choice is suggested for the payee next time", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    // Cancelled: previewed, never confirmed, and removed by the cleanup.
    const left = await uploaded(sql, h, FIRST)
    await preview(sql, h, left.id)
    expect(await memory(sql, h.groupId)).toEqual([])
    const old = new Date(Date.now() - IMPORT_STALE_MS - 60_000)
    await sql`UPDATE imports SET created_at = ${old} WHERE id = ${left.id}`
    await deleteStaleImports(sql)
    expect(await memory(sql, h.groupId)).toEqual([])

    const read = await uploaded(sql, h, FIRST)
    // A choice on each row; the third payee is only a reference, so it leaves no key.
    await confirm(sql, h, read.id, {
      "1": { category: h.shopping },
      "2": { category: h.salary },
      "3": { category: h.shopping },
    })
    expect(await memory(sql, h.groupId)).toEqual([
      { payeeKey: `coffee bar`, categoryId: h.shopping },
      { payeeKey: `example employer`, categoryId: h.salary },
    ])

    const next = await suggested(
      sql,
      h,
      statement([
        [`2026-03-01`, `card 4111********2222 Coffee Bar ref 11223344`, -300],
        [`2026-03-02`, `Example Employer`, -2_000],
        [`2026-03-03`, `Unknown Shop`, -700],
        [`2026-03-04`, `99812345`, -100],
      ]),
    )
    // The employer's row is an expense now, and Salary is an income category: no suggestion.
    expect(next.categories).toEqual([h.shopping, null, null, null])
    await confirm(sql, h, next.id)
    const coffee = (await entries(sql, h.groupId)).find((row) => row.date === `2026-03-01`)
    expect(coffee?.categoryId).toBe(h.shopping)
  })
})

Deno.test("payee memory: a save without a category choice remembers nothing, and a later choice replaces an earlier one", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await imported(sql, h, FIRST)
    expect(await memory(sql, h.groupId)).toEqual([])

    const read = await uploaded(sql, h, statement([[`2026-03-01`, `Coffee Bar`, -300]]))
    await confirm(sql, h, read.id, { "1": { category: h.shopping } })
    const later = await uploaded(sql, h, statement([[`2026-04-01`, `Coffee Bar`, -300]]))
    await confirm(sql, h, later.id, { "1": { category: h.groceries } })
    expect(await memory(sql, h.groupId)).toEqual([
      { payeeKey: `coffee bar`, categoryId: h.groceries },
    ])
  })
})

Deno.test("payee memory: a row skipped as saved before gets no suggestion", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, FIRST)
    await confirm(sql, h, read.id, { "1": { category: h.shopping } })

    const again = await suggested(sql, h, FIRST)
    expect(again.categories).toEqual([null, null, null])
  })
})

Deno.test("payee memory: an archived category is not suggested", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, FIRST)
    await confirm(sql, h, read.id, { "1": { category: h.shopping } })
    await sql`UPDATE categories SET archived_at = CURRENT_TIMESTAMP WHERE id = ${h.shopping}`

    const next = await suggested(sql, h, statement([[`2026-03-01`, `Coffee Bar`, -300]]))
    expect(next.categories).toEqual([null])
  })
})

Deno.test("payee memory: a choice of an archived category is saved on the entry and leaves the payee's live choice remembered", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, statement([[`2026-03-01`, `Coffee Bar`, -300]]))
    await confirm(sql, h, read.id, { "1": { category: h.groceries } })
    await sql`UPDATE categories SET archived_at = CURRENT_TIMESTAMP WHERE id = ${h.shopping}`

    const later = await uploaded(sql, h, statement([[`2026-04-01`, `Coffee Bar`, -300]]))
    await confirm(sql, h, later.id, { "1": { category: h.shopping } })
    const saved = (await entries(sql, h.groupId)).find((row) => row.date === `2026-04-01`)
    expect(saved?.categoryId).toBe(h.shopping)
    expect(await memory(sql, h.groupId)).toEqual([
      { payeeKey: `coffee bar`, categoryId: h.groceries },
    ])
  })
})

Deno.test("payee memory: a payee with an invisible character past the memo's 500 characters is not remembered, and the household's export still reads", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    // The memo keeps the payee's first 500 characters, all card-like numbers, so the row passes;
    // the numbers drop out of the payee's key, which would hold the zero-width space.
    const payee = `${`1234 `.repeat(110)}shop​name`
    const read = await uploaded(sql, h, statement([[`2026-03-01`, payee, -300]]))
    const done = await confirm(sql, h, read.id, { "1": { category: h.shopping } })
    expect(done).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: 1 })
    expect(await memory(sql, h.groupId)).toEqual([])

    const porter = new PostgresGroupPorter(sql, PORTABLE_AGGREGATES)
    const exported = await porter.exportGroup(h.groupId, h.owner)
    let text = ``
    for await (const piece of exported.chunks) text += piece
    const parts = porter.check(JSON.parse(text), {}).parts
    expect(parts.find((part) => part.kind === `transactions`)?.count).toBe(1)
  })
})

Deno.test("payee memory: a refused save remembers nothing", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const lapsed = await uploaded(sql, h, FIRST)
    const done = await confirm(sql, h, lapsed.id, { "1": { category: h.shopping } }, {
      kinds: KINDS,
      billingEnabled: true,
      graceDays: 0,
    })
    expect(done.status).toBe(ImportStatus.READY)
    // An expense in an income category fails the whole save, the other row's choice included.
    const wrong = await uploaded(sql, h, FIRST)
    const failed = await confirm(sql, h, wrong.id, {
      "1": { category: h.shopping },
      "3": { category: h.salary },
    })
    expect(failed.status).toBe(ImportStatus.FAILED)
    expect(await memory(sql, h.groupId)).toEqual([])
  })
})

Deno.test("payee memory: another household's memory never suggests a category", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, FIRST)
    await confirm(sql, h, read.id, { "1": { category: h.shopping } })

    const other = await household(sql)
    const next = await suggested(sql, other, statement([[`2026-03-01`, `Coffee Bar`, -300]]))
    expect(next.categories).toEqual([null])
    await confirm(sql, other, next.id)
    expect((await entries(sql, other.groupId)).map((row) => row.categoryId)).toEqual([
      other.groceries,
    ])
    expect(await memory(sql, other.groupId)).toEqual([])
  })
})

Deno.test("payee memory: the admin list carries no remembered payee", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, statement([[`2026-02-01`, `Example Secret Payee`, -450]]))
    await confirm(sql, h, read.id, { "1": { category: h.shopping } })
    expect(await memory(sql, h.groupId)).toEqual([
      { payeeKey: `example secret payee`, categoryId: h.shopping },
    ])

    const text = JSON.stringify(await listAdminImports(sql, { status: `all`, page: 1 }))
    expect(text).toContain(read.id)
    expect(text.toLowerCase()).not.toContain(`secret`)
  })
})
// #endregion Payee memory

// #region Transfers between the household's accounts

/** Types an entry into `accountId` by hand: its id. Money in is positive. */
async function typed(
  sql: postgres.Sql,
  h: Household,
  accountId: string,
  amount: number,
  date: string,
  currency = `EUR`,
): Promise<string> {
  const id = uuidV7()
  await new PostgresTransactionRepository(sql).create(
    {
      groupId: h.groupId,
      id,
      accountId,
      categoryId: amount < 0 ? h.groceries : h.salary,
      kind: amount < 0 ? TransactionKind.EXPENSE : TransactionKind.INCOME,
      amount: Math.abs(amount),
      currency,
      memo: `Typed by hand`,
      date,
      allowance: null,
    } as Parameters<PostgresTransactionRepository[`create`]>[0],
    h.owner,
  )
  return id
}

/** The household's live transfers, oldest first. */
async function transfers(sql: postgres.Sql, groupId: string) {
  return await sql<
    { from: string; to: string; sent: number; received: number; date: string; memo: string }[]
  >`
    SELECT from_account_id::text AS "from", to_account_id::text AS "to", sent_amount::int AS sent,
      received_amount::int AS received, to_char(date, 'YYYY-MM-DD') AS date, memo
    FROM transfers WHERE group_id = ${groupId} AND deleted_at IS NULL ORDER BY date
  `
}

/** One entry by id, deleted or not, as the household's devices and its trash see it. */
async function entryRow(sql: postgres.Sql, id: string) {
  const [row] = await sql<
    {
      date: string
      amount: number
      memo: string
      category: string
      live: boolean
      version: number
      replaced: string | null
    }[]
  >`
    SELECT to_char(date, 'YYYY-MM-DD') AS date, account_amount::int AS amount, memo,
      category_id::text AS category, deleted_at IS NULL AS live, version,
      replaced_by_import_id::text AS replaced
    FROM transactions WHERE id = ${id}
  `
  return row
}

/** The `transfer` suggestion and the skip of each row of the preview of `file`, uploaded for `h`. */
async function proposed(sql: postgres.Sql, h: Household, file: Uint8Array) {
  const read = await uploaded(sql, h, file)
  const reviews = (await preview(sql, h, read.id)).reviews!
  return {
    id: read.id,
    transfers: reviews.map((review) => review.suggestions.transfer ?? null),
    skips: reviews.map((review) => review.skip),
  }
}

const TO_SAVINGS = statement([
  [`2026-01-10`, `To savings`, -25_000],
  [`2026-01-11`, `Coffee Bar`, -450],
])

Deno.test("statement transfers: after 5000 candidates the excess stays unmatched and another amount gets a turn", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await typed(sql, h, h.savings, 450, `2026-01-12`)
    await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    await sql`
      INSERT INTO transactions (id, group_id, account_id, category_id, kind, account_amount,
        amount, currency, date, change_sequence)
      SELECT uuidv7(), ${h.groupId}, ${h.savings}, ${h.salary}, 2, 25000,
        25000, 'EUR', '2026-01-07', n FROM generate_series(1, 4999) n
    `
    const file = statement([
      [`2026-01-10`, `Coffee`, -450],
      [`2026-01-11`, `To savings`, -25_000],
    ])
    expect((await proposed(sql, h, file)).transfers).toEqual([other, null])
  })
})

Deno.test("statement transfers: an accepted proposal saves one transfer out of the account, ignores the row's category and deletes the other entry; Undo brings the entry back", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    const before = await entryRow(sql, other)
    expect(await h.balances()).toEqual({ Bank: 0, Savings: 25_000 })

    const read = await proposed(sql, h, TO_SAVINGS)
    expect(read.transfers).toEqual([other, null])
    // A transfer row has no category: its choice, even one that names nothing, is ignored.
    const done = await confirm(sql, h, read.id, { "1": { category: uuidV7() } })
    expect(done).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: 2 })
    expect(await transfers(sql, h.groupId)).toEqual([
      {
        from: h.bank,
        to: h.savings,
        sent: 25_000,
        received: 25_000,
        date: `2026-01-10`,
        memo: `To savings`,
      },
    ])
    // The savings entry went to the deleted list, marked by the import, and no entry was made for
    // the transfer's row: the money is counted once in each account.
    expect((await entries(sql, h.groupId)).map((row) => row.memo)).toEqual([`Coffee Bar`])
    expect(await entryRow(sql, other)).toMatchObject({
      live: false,
      version: 2,
      replaced: read.id,
    })
    const tombstones = await sql<{ id: string }[]>`
      SELECT entity_id::text AS id FROM group_change_tombstones
      WHERE group_id = ${h.groupId} AND kind = 'transactions'
    `
    expect(tombstones.map((row) => row.id)).toEqual([other])
    expect(await h.balances()).toEqual({ Bank: -25_000 - 450, Savings: 25_000 })

    await handlers(sql).undo(
      new ImportUndoCommand({ actor: actor(h.editor), groupId: h.groupId, importId: read.id }),
    )
    expect(await transfers(sql, h.groupId)).toEqual([])
    expect(await entryRow(sql, other)).toEqual({
      ...before,
      version: 3,
      replaced: null,
    })
    const [{ restored }] = await sql<{ restored: boolean }[]>`
      SELECT (SELECT change_sequence FROM transactions WHERE id = ${other}) >
        (SELECT max(change_sequence) FROM group_change_tombstones WHERE entity_id = ${other})
        AS restored
    `
    // Newer than its tombstone, so a device that saw the delete puts the entry back.
    expect(restored).toBe(true)
    expect(await h.balances()).toEqual({ Bank: 0, Savings: 25_000 })
  })
})

Deno.test("statement transfers: an accepted proposal for money in saves a transfer into the account, dated when the other account sent it, and teaches no payee memory", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await typed(sql, h, h.savings, -10_000, `2026-01-09`)
    const read = await proposed(sql, h, statement([[`2026-01-12`, `From savings`, 10_000]]))
    expect(read.transfers).toEqual([other])
    await confirm(sql, h, read.id, { "1": { category: h.salary } })
    expect(await memory(sql, h.groupId)).toEqual([])
    expect(await transfers(sql, h.groupId)).toMatchObject([
      { from: h.savings, to: h.bank, sent: 10_000, received: 10_000, date: `2026-01-09` },
    ])
    expect(await entries(sql, h.groupId)).toEqual([])
    expect(await h.balances()).toEqual({ Bank: 10_000, Savings: -10_000 })
  })
})

Deno.test("statement transfers: a rejected proposal saves the row as an entry and keeps the other one", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    const read = await proposed(sql, h, TO_SAVINGS)
    await confirm(sql, h, read.id, { "1": { transfer: `` } })
    expect(await transfers(sql, h.groupId)).toEqual([])
    expect((await entries(sql, h.groupId)).map((row) => row.memo)).toEqual([
      `To savings`,
      `Coffee Bar`,
      `Typed by hand`,
    ])
    expect(await entryRow(sql, other)).toMatchObject({ live: true, replaced: null })
  })
})

Deno.test("statement transfers: an entry is proposed to one row only, and each row takes the nearest", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const near = await typed(sql, h, h.savings, 25_000, `2026-01-12`)
    const far = await typed(sql, h, h.savings, 25_000, `2026-01-08`)
    // Two equal rows on the 12th and one entry within three days of them: one proposal.
    const one = await proposed(
      sql,
      h,
      statement([[`2026-01-12`, `To savings`, -25_000], [`2026-01-12`, `To savings`, -25_000]]),
    )
    expect(one.transfers).toEqual([near, null])
    const both = await proposed(
      sql,
      h,
      statement([[`2026-01-10`, `To savings`, -25_000], [`2026-01-12`, `To savings`, -25_000]]),
    )
    // The 10th is two days from either entry and takes the first; the 12th takes what is left.
    expect(both.transfers).toEqual([far, near])
  })
})

Deno.test("statement transfers: no proposal from an account in another currency, a deleted account, the same amount's sign, or past three days", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const dollars = await h.account(`Dollars`, `USD`)
    await typed(sql, h, dollars, 25_000, `2026-01-10`, `USD`)
    const closed = await h.account(`Closed`)
    await typed(sql, h, closed, 25_000, `2026-01-10`)
    await sql`UPDATE accounts SET deleted_at = CURRENT_TIMESTAMP WHERE id = ${closed}`
    await typed(sql, h, h.savings, -25_000, `2026-01-10`)
    await typed(sql, h, h.savings, 25_000, `2026-01-14`)
    // The import account's own entry is never its own other side.
    await typed(sql, h, h.bank, 25_000, `2026-01-09`)
    const read = await proposed(sql, h, statement([[`2026-01-10`, `To savings`, -25_000]]))
    expect(read.transfers).toEqual([null])
  })
})

Deno.test("statement transfers: a row saved before or matching a transfer gets no proposal; a later row of its amount does", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    const first = await proposed(sql, h, TO_SAVINGS)
    await confirm(sql, h, first.id, { "1": { transfer: `` } })
    // The entry is a day from both rows of -250.00; the first row was saved before.
    const again = await proposed(
      sql,
      h,
      statement([[`2026-01-10`, `To savings`, -25_000], [`2026-01-12`, `Again`, -25_000]]),
    )
    expect(again.skips).toEqual([SKIP_SAVED_BEFORE, null])
    expect(again.transfers).toEqual([null, other])

    const g = await household(sql)
    const theirs = await typed(sql, g, g.savings, 25_000, `2026-01-11`)
    await new PostgresTransferRepository(sql).create(
      {
        groupId: g.groupId,
        id: uuidV7(),
        fromAccountId: g.bank,
        toAccountId: await g.account(`Third`),
        sentAmount: 25_000,
        memo: ``,
        date: `2026-01-10`,
        allowance: null,
      } as Parameters<PostgresTransferRepository[`create`]>[0],
      g.owner,
    )
    const matched = await proposed(
      sql,
      g,
      statement([[`2026-01-10`, `To third`, -25_000], [`2026-01-12`, `Again`, -25_000]]),
    )
    expect(matched.skips).toEqual([SKIP_TRANSFER, null])
    expect(matched.transfers).toEqual([null, theirs])
  })
})

Deno.test("statement transfers: a row matching a transfer side is saved when kept, with its remembered category; a row saved before stays skipped", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    // The household remembers Shopping for the gym, from a payment nine days before the transfer.
    const first = await uploaded(sql, h, statement([[`2026-01-01`, `Gym Club`, -25_000]]))
    await confirm(sql, h, first.id, { "1": { category: h.shopping } })
    await new PostgresTransferRepository(sql).create(
      {
        groupId: h.groupId,
        id: uuidV7(),
        fromAccountId: h.bank,
        toAccountId: h.savings,
        sentAmount: 25_000,
        memo: ``,
        date: `2026-01-10`,
        allowance: null,
      } as Parameters<PostgresTransferRepository[`create`]>[0],
      h.owner,
    )
    const file = statement([[`2026-01-10`, `Gym Club`, -25_000], [
      `2026-01-11`,
      `Coffee Bar`,
      -450,
    ]])

    const read = await uploaded(sql, h, file)
    const reviews = (await preview(sql, h, read.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([SKIP_TRANSFER, null])
    expect(reviews.map((review) => review.overridable)).toEqual([true, false])
    expect(reviews[0].suggestions.category).toBe(h.shopping)
    expect(await confirm(sql, h, read.id, undefined, NO_BILLING, [1])).toMatchObject({
      savedCount: 2,
      skippedCount: 0,
    })
    const kept = (await entries(sql, h.groupId)).filter((row) => row.date === `2026-01-10`)
    expect(kept).toMatchObject([{ amount: -25_000, categoryId: h.shopping }])

    const again = await uploaded(sql, h, file)
    const twice = (await preview(sql, h, again.id)).reviews!
    expect(twice.map((review) => review.skip)).toEqual([SKIP_SAVED_BEFORE, SKIP_SAVED_BEFORE])
    expect(twice.map((review) => review.overridable)).toEqual([false, false])
    const before = (await entries(sql, h.groupId)).length
    expect(await confirm(sql, h, again.id, undefined, NO_BILLING, [1, 2])).toMatchObject({
      savedCount: 0,
      skippedCount: 2,
    })
    expect(await entries(sql, h.groupId)).toHaveLength(before)
  })
})

Deno.test("statement transfers: another household's matching entry is never proposed, and a choice naming it fails the save and writes nothing", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const stranger = await household(sql)
    const theirs = await typed(sql, stranger, stranger.savings, 25_000, `2026-01-11`)
    const read = await proposed(sql, h, TO_SAVINGS)
    expect(read.transfers).toEqual([null, null])
    const done = await confirm(sql, h, read.id, { "1": { transfer: theirs } })
    expect(done.status).toBe(ImportStatus.FAILED)
    expect(done.failure).toContain(`Entry not found`)
    expect(await entries(sql, h.groupId)).toEqual([])
    expect(await transfers(sql, h.groupId)).toEqual([])
    expect(await entryRow(sql, theirs)).toMatchObject({ live: true, version: 1 })
  })
})

Deno.test("statement transfers: a forged choice of an entry that is deleted, of the import account, in a closed account, of another amount or not an id fails the save and writes nothing", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const deleted = await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    await sql`UPDATE transactions SET deleted_at = CURRENT_TIMESTAMP WHERE id = ${deleted}`
    const own = await typed(sql, h, h.bank, 25_000, `2026-01-11`)
    const closedAccount = await h.account(`Closed`)
    const closed = await typed(sql, h, closedAccount, 25_000, `2026-01-11`)
    await sql`UPDATE accounts SET deleted_at = CURRENT_TIMESTAMP WHERE id = ${closedAccount}`
    const other = await typed(sql, h, h.savings, 24_999, `2026-01-11`)
    const late = await typed(sql, h, h.savings, 25_000, `2026-01-14`)
    const cases: [string, string][] = [
      [deleted, `Entry not found`],
      [own, `does not match`],
      [closed, `does not match`],
      [other, `does not match`],
      [late, `does not match`],
      [`not-an-id`, `must name an entry`],
    ]
    const live = await entries(sql, h.groupId)
    for (const [choice, failure] of cases) {
      const read = await uploaded(sql, h, TO_SAVINGS)
      const done = await confirm(sql, h, read.id, { "1": { transfer: choice } })
      expect({ choice, status: done.status, failure: done.failure?.includes(failure) }).toEqual({
        choice,
        status: ImportStatus.FAILED,
        failure: true,
      })
    }
    expect(await entries(sql, h.groupId)).toEqual(live)
    expect(await transfers(sql, h.groupId)).toEqual([])
  })
})

Deno.test("statement transfers: two rows naming one entry fail the save", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    const read = await proposed(
      sql,
      h,
      statement([[`2026-01-10`, `To savings`, -25_000], [`2026-01-11`, `To savings`, -25_000]]),
    )
    expect(read.transfers).toEqual([other, null])
    const done = await confirm(sql, h, read.id, { "2": { transfer: other } })
    expect(done.status).toBe(ImportStatus.FAILED)
    expect(done.failure).toContain(`two rows`)
    expect(await transfers(sql, h.groupId)).toEqual([])
  })
})

Deno.test("statement transfers: a household whose plan lapsed saves no transfer either, and the other entry stays", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    const read = await proposed(sql, h, statement([[`2026-01-10`, `To savings`, -25_000]]))
    expect(read.transfers).toEqual([other])
    const done = await confirm(sql, h, read.id, undefined, {
      kinds: KINDS,
      billingEnabled: true,
      graceDays: 0,
    })
    expect(done.status).toBe(ImportStatus.READY)
    expect(await transfers(sql, h.groupId)).toEqual([])
    expect(await entryRow(sql, other)).toMatchObject({ live: true, version: 1 })
  })
})

Deno.test("statement transfers: Undo does not bring back a replaced entry whose own import was undone since", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const intoSavings = await uploaded(
      sql,
      h,
      statement([[`2026-01-11`, `From bank`, 25_000]]),
      { ...h.options, accountId: h.savings },
    )
    await confirm(sql, h, intoSavings.id)
    const [{ id: saved }] = await sql<{ id: string }[]>`
      SELECT id::text FROM transactions WHERE import_batch_id = ${intoSavings.id}
    `
    const read = await proposed(sql, h, statement([[`2026-01-10`, `To savings`, -25_000]]))
    expect(read.transfers).toEqual([saved])
    await confirm(sql, h, read.id)
    const undo = (importId: string) =>
      handlers(sql).undo(
        new ImportUndoCommand({ actor: actor(h.editor), groupId: h.groupId, importId }),
      )
    await undo(intoSavings.id)
    await undo(read.id)
    expect(await entryRow(sql, saved)).toMatchObject({ live: false })
    expect(await transfers(sql, h.groupId)).toEqual([])
    expect(await h.balances()).toEqual({ Bank: 0, Savings: 0 })
  })
})

/** Undoes the import as the household's editor. */
async function undone(sql: postgres.Sql, h: Household, importId: string) {
  await handlers(sql).undo(
    new ImportUndoCommand({ actor: actor(h.editor), groupId: h.groupId, importId }),
  )
}

Deno.test("statement transfers: a deleted entry is never proposed", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    await new PostgresTransactionRepository(sql).delete(
      { groupId: h.groupId, id: other, expectedVersion: 1 },
      h.owner,
    )

    expect((await proposed(sql, h, TO_SAVINGS)).transfers).toEqual([null, null])
  })
})

Deno.test("statement transfers: an entry restored by hand and deleted again stays deleted after the import's Undo", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const entriesRepository = new PostgresTransactionRepository(sql)
    const other = await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    const read = await proposed(sql, h, TO_SAVINGS)
    await confirm(sql, h, read.id)
    expect(await entryRow(sql, other)).toMatchObject({ live: false, replaced: read.id })

    await entriesRepository.restore({
      groupId: h.groupId,
      id: other,
      allowance: null,
      accountAllowance: null,
    }, h.owner)
    expect(await entryRow(sql, other)).toMatchObject({ live: true, replaced: null })
    // An entry restored by hand before the restore cleared the mark still carries it.
    await sql`UPDATE transactions SET replaced_by_import_id = ${read.id} WHERE id = ${other}`
    const { version } = await entryRow(sql, other)
    await entriesRepository.delete(
      { groupId: h.groupId, id: other, expectedVersion: version },
      h.owner,
    )

    await undone(sql, h, read.id)
    expect(await entryRow(sql, other)).toMatchObject({ live: false, replaced: null })
    expect(await transfers(sql, h.groupId)).toEqual([])
  })
})

Deno.test("statement transfers: after a move of all its data, the import's Undo runs only in the new household", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    const read = await proposed(sql, h, TO_SAVINGS)
    await confirm(sql, h, read.id)
    // The owner's own first household, where they are the owner too.
    const [{ home }] = await sql<{ home: string }[]>`
      SELECT group_id::text AS home FROM group_members
      WHERE user_id = ${h.owner} AND group_id <> ${h.groupId}
    `
    await new PostgresGroupDataMover(sql, MOVABLE_AGGREGATES).moveAll(
      { fromGroupId: h.groupId, toGroupId: home },
      h.owner,
      {},
    )

    // The import moved with the data, so the old household no longer finds it.
    expect(await codeOf(() => undone(sql, h, read.id))).toBe(`ITEM_NOT_FOUND`)
    expect(await entryRow(sql, other)).toMatchObject({ live: false, replaced: read.id })

    await handlers(sql).undo(
      new ImportUndoCommand({ actor: actor(h.owner), groupId: home, importId: read.id }),
    )
    expect(await entryRow(sql, other)).toMatchObject({ live: true, replaced: null })
    expect(await transfers(sql, home)).toEqual([])
  })
})

Deno.test("statement transfers: Undo deletes only its own import's transfers, even when its records name another's", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await typed(sql, h, h.savings, 25_000, `2026-01-11`)
    await typed(sql, h, h.savings, 7_000, `2026-02-11`)
    const first = await proposed(sql, h, TO_SAVINGS)
    await confirm(sql, h, first.id)
    const second = await proposed(sql, h, statement([[`2026-02-10`, `To savings`, -7_000]]))
    await confirm(sql, h, second.id)
    const [{ id: secondTransfer }] = await sql<{ id: string }[]>`
      SELECT id::text FROM transfers WHERE import_batch_id = ${second.id}
    `
    await sql`
      INSERT INTO import_records (import_id, record_id) VALUES (${first.id}, ${secondTransfer})
    `

    await undone(sql, h, first.id)
    expect((await transfers(sql, h.groupId)).map((row) => row.sent)).toEqual([7_000])
  })
})
// #endregion Transfers between the household's accounts

// #region Likely matches against typed and repeating entries

/** Inserts a live typed (or repeating, when `recurringRuleId` is set) entry in `accountId`. */
async function manualEntry(
  sql: postgres.Sql,
  h: Household,
  options: {
    accountId?: string
    amount: number
    date: string
    memo: string
    categoryId?: string
    recurring?: boolean
    deleted?: boolean
  },
): Promise<string> {
  const id = uuidV7()
  const accountId = options.accountId ?? h.bank
  const categoryId = options.categoryId ?? (options.amount < 0 ? h.groceries : h.salary)
  await new PostgresTransactionRepository(sql).create(
    {
      groupId: h.groupId,
      id,
      accountId,
      categoryId,
      kind: options.amount < 0 ? TransactionKind.EXPENSE : TransactionKind.INCOME,
      amount: Math.abs(options.amount),
      currency: `EUR`,
      memo: options.memo,
      date: options.date,
      allowance: null,
    } as Parameters<PostgresTransactionRepository[`create`]>[0],
    h.owner,
  )
  if (options.recurring) {
    const ruleId = uuidV7()
    await sql`
      INSERT INTO recurring_rules (
        id, group_id, account_id, category_id, kind, amount, currency,
        memo, rrule, start_date, change_sequence, created_by_user_id, updated_by_user_id
      ) VALUES (
        ${ruleId}, ${h.groupId}, ${accountId}, ${categoryId},
        ${options.amount < 0 ? TransactionKind.EXPENSE : TransactionKind.INCOME},
        ${Math.abs(options.amount)}, 'EUR', ${options.memo}, 'FREQ=MONTHLY',
        ${options.date}::date, 1, ${h.owner}, ${h.owner}
      )
    `
    await sql`
      UPDATE transactions SET recurring_rule_id = ${ruleId}, occurrence_date = ${options.date}::date
      WHERE id = ${id}
    `
  }
  if (options.deleted) {
    await sql`UPDATE transactions SET deleted_at = CURRENT_TIMESTAMP WHERE id = ${id}`
  }
  return id
}

Deno.test("statement likely duplicates: flags typed and repeating entries with different memo within 3 days", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await manualEntry(sql, h, { amount: -450, date: `2026-01-10`, memo: `Morning coffee` })
    await manualEntry(sql, h, {
      amount: -1200,
      date: `2026-01-12`,
      memo: `Monthly music`,
      recurring: true,
    })
    const read = await uploaded(
      sql,
      h,
      statement([
        [`2026-01-10`, `POS COFFEE SHOP`, -450],
        [`2026-01-15`, `STREAMING BILL`, -1200],
      ]),
    )
    const reviews = (await preview(sql, h, read.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([
      { code: `matchesEntry`, values: { entry: `Morning coffee`, date: `2026-01-10` } },
      { code: `matchesEntry`, values: { entry: `Monthly music`, date: `2026-01-12` } },
    ])
    expect(reviews.map((review) => review.overridable)).toEqual([true, true])
  })
})

Deno.test("statement likely duplicates: falls back to category name for empty memo and truncates long memos to 40 code points", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const longMemo = `Supermarket purchase at the corner store on Elm Street`
    await manualEntry(sql, h, {
      amount: -450,
      date: `2026-01-10`,
      memo: `   `,
      categoryId: h.groceries,
    })
    await manualEntry(sql, h, {
      amount: -2500,
      date: `2026-01-10`,
      memo: longMemo,
    })
    const read = await uploaded(
      sql,
      h,
      statement([
        [`2026-01-10`, `CARD 1`, -450],
        [`2026-01-10`, `CARD 2`, -2500],
      ]),
    )
    const reviews = (await preview(sql, h, read.id)).reviews!
    expect(reviews[0].skip).toEqual({
      code: `matchesEntry`,
      values: { entry: `Groceries`, date: `2026-01-10` },
    })
    const truncated = `${Array.from(longMemo).slice(0, 39).join(``)}…`
    expect(Array.from(truncated)).toHaveLength(40)
    expect(reviews[1].skip).toEqual({
      code: `matchesEntry`,
      values: { entry: truncated, date: `2026-01-10` },
    })
  })
})

Deno.test("statement likely duplicates: ignores entries past 3 days, other amounts, opposite sign, other accounts, deleted, or imported", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    // Past 3 days (4 days away)
    await manualEntry(sql, h, { amount: -100, date: `2026-01-06`, memo: `Too old` })
    // Opposite sign
    await manualEntry(sql, h, { amount: 200, date: `2026-01-10`, memo: `Income` })
    // Different amount
    await manualEntry(sql, h, { amount: -301, date: `2026-01-10`, memo: `Off by cent` })
    // Another account
    await manualEntry(sql, h, {
      accountId: h.savings,
      amount: -400,
      date: `2026-01-10`,
      memo: `Other account`,
    })
    // Soft-deleted
    await manualEntry(sql, h, {
      amount: -500,
      date: `2026-01-10`,
      memo: `Deleted`,
      deleted: true,
    })
    // Previously imported from a bank statement (different memo, 1 day off)
    const prior = await uploaded(sql, h, statement([[`2026-01-09`, `Prior bank row`, -600]]))
    await confirm(sql, h, prior.id)

    const read = await uploaded(
      sql,
      h,
      statement([
        [`2026-01-10`, `Row 1`, -100],
        [`2026-01-10`, `Row 2`, -200],
        [`2026-01-10`, `Row 3`, -300],
        [`2026-01-10`, `Row 4`, -400],
        [`2026-01-10`, `Row 5`, -500],
        [`2026-01-10`, `Row 6`, -600],
      ]),
    )
    const reviews = (await preview(sql, h, read.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([null, null, null, null, null, null])
  })
})

Deno.test("statement likely duplicates: savedBefore consumes its entry, matching is 1-to-1 nearest first, and matchesTransfer wins", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    // Exact match entry (should be consumed by Pass 1 savedBefore, leaving row 2 unskipped)
    await manualEntry(sql, h, { amount: -700, date: `2026-01-10`, memo: `Bakery` })
    // Single typed entry for two statement rows of same amount (nearest wins)
    await manualEntry(sql, h, { amount: -800, date: `2026-01-10`, memo: `Lunch` })
    // Both a transfer side and a typed entry (transfer wins)
    await manualEntry(sql, h, { amount: -900, date: `2026-01-10`, memo: `Typed 9` })
    await new PostgresTransferRepository(sql).create(
      {
        groupId: h.groupId,
        id: uuidV7(),
        fromAccountId: h.bank,
        toAccountId: h.savings,
        sentAmount: 900,
        memo: ``,
        date: `2026-01-10`,
        allowance: null,
      } as Parameters<PostgresTransferRepository[`create`]>[0],
      h.owner,
    )

    const read = await uploaded(
      sql,
      h,
      statement([
        [`2026-01-10`, `Bakery`, -700],
        [`2026-01-11`, `Bakery card`, -700],
        [`2026-01-12`, `Far row`, -800],
        [`2026-01-10`, `Near row`, -800],
        [`2026-01-10`, `Transfer row`, -900],
      ]),
    )
    const reviews = (await preview(sql, h, read.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([
      SKIP_SAVED_BEFORE,
      null,
      null,
      { code: `matchesEntry`, values: { entry: `Lunch`, date: `2026-01-10` } },
      SKIP_TRANSFER,
    ])
    expect(reviews.map((review) => review.overridable)).toEqual([
      false,
      false,
      false,
      true,
      true,
    ])
  })
})

Deno.test("statement likely duplicates: keeping a matchesEntry row saves it with its remembered category; savedBefore stays skipped", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    // Remember Shopping for Cafe Nero from an earlier import
    const earlier = await uploaded(sql, h, statement([[`2026-01-01`, `Cafe Nero`, -450]]))
    await confirm(sql, h, earlier.id, { "1": { category: h.shopping } })

    await manualEntry(sql, h, { amount: -450, date: `2026-01-10`, memo: `Espresso` })
    await manualEntry(sql, h, { amount: -550, date: `2026-01-10`, memo: `Exact` })

    const read = await uploaded(
      sql,
      h,
      statement([
        [`2026-01-11`, `Cafe Nero`, -450],
        [`2026-01-10`, `Exact`, -550],
      ]),
    )
    const reviews = (await preview(sql, h, read.id)).reviews!
    expect(reviews.map((review) => review.skip)).toEqual([
      { code: `matchesEntry`, values: { entry: `Espresso`, date: `2026-01-10` } },
      SKIP_SAVED_BEFORE,
    ])
    expect(reviews.map((review) => review.overridable)).toEqual([true, false])
    expect(reviews[0].suggestions.category).toBe(h.shopping)

    expect(await confirm(sql, h, read.id, undefined, NO_BILLING, [1, 2])).toMatchObject({
      savedCount: 1,
      skippedCount: 1,
    })
    const saved = (await entries(sql, h.groupId)).filter((row) => row.date === `2026-01-11`)
    expect(saved).toMatchObject([{ amount: -450, categoryId: h.shopping }])
  })
})

// #endregion Likely matches against typed and repeating entries

// #region The route
// Imports travel over HTTP only, never the socket or `/api/call`: a file is an upload
// (`apps/api/routes/imports.ts`). These run the route on the real handlers and this database.

/** The imports route as `userId` sees it, on the real handlers over this database. */
function route(sql: postgres.Sql, userId: number) {
  const api = handlers(sql)
  const hono = new Hono<APIContext>()
  hono.use(`*`, async (c, next) => {
    c.set(`requestId`, `req-statement-1`)
    c.set(`auth`, buildAuthData({ user: { id: userId } }))
    await next()
  })
  hono.route(
    `/groups/:groupId/imports`,
    createImportsRoute({
      uploads: new OpenUploads(),
      isGuest: () => Promise.resolve(false),
      mayCreate: api.mayCreate,
      create: api.create,
      list: () => Promise.reject(new Error(`not used`)),
      get: api.get,
      check: api.check,
      commit: api.commit,
      undo: api.undo,
      cancel: () => Promise.reject(new Error(`not used`)),
      options: () => Promise.reject(new Error(`not used`)),
    }),
  )
  return hono
}

/** POSTs `file` as a bank statement for the household's account, as `userId`. */
async function post(
  sql: postgres.Sql,
  h: Household,
  userId: number,
  file: Uint8Array<ArrayBuffer>,
  options: Record<string, string> = h.options,
) {
  const query = new URLSearchParams({
    kind: `bank-statement`,
    name: `statement.ofx`,
    options: JSON.stringify(options),
  })
  return await route(sql, userId).request(
    `http://local/groups/${h.groupId}/imports?${query}`,
    {
      method: `POST`,
      headers: {
        cookie: `sessionIdToken=1:token`,
        origin: `http://local`,
        "sec-fetch-site": `same-origin`,
      },
      body: file,
    },
  )
}

async function importCount(sql: postgres.Sql): Promise<number> {
  const [{ count }] = await sql<{ count: number }[]>`SELECT count(*)::int FROM imports`
  return count
}

Deno.test("statement route: an editor's upload answers 201; a viewer is refused for the role", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`statement.ofx`)

    const viewer = await post(sql, h, h.viewer, file)
    expect([viewer.status, (await apiError(viewer)).reason]).toEqual([403, `ROLE_INSUFFICIENT`])
    expect(await importCount(sql)).toBe(0)

    const editor = await post(sql, h, h.editor, file)
    expect(editor.status).toBe(201)
    expect(await importCount(sql)).toBe(1)
  })
})

Deno.test("statement route: a removed member's upload answers that the group is not found", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    await sql`DELETE FROM group_members WHERE group_id = ${h.groupId} AND user_id = ${h.editor}`

    const response = await post(sql, h, h.editor, await fixture(`statement.ofx`))
    expect([response.status, (await apiError(response)).reason]).toEqual([404, `GROUP_NOT_FOUND`])
    expect(await importCount(sql)).toBe(0)
  })
})

Deno.test("statement route: an upload racing the uploader's removal waits for it, then stores nothing", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = await fixture(`statement.ofx`)
    const removal = await holdMemberChange(sql, h.groupId, h.owner, h.editor, `removal`)

    const upload = post(sql, h, h.editor, file)
    expect(await stillWaiting(upload)).toBe(true)
    removal.release()
    await removal.committed

    const response = await upload
    expect([response.status, (await apiError(response)).reason]).toEqual([404, `GROUP_NOT_FOUND`])
    expect(await importCount(sql)).toBe(0)
  })
})

Deno.test("statement route: a save racing the uploader's removal waits for it, then saves no entry", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, await fixture(`statement.ofx`))
    await handlers(sql).commit(
      new ImportCommitCommand({
        actor: actor(h.editor),
        groupId: h.groupId,
        importId: read.id,
        mapping: MAPPING,
      }),
    )
    const removal = await holdMemberChange(sql, h.groupId, h.owner, h.editor, `removal`)

    const save = importCommitJob(sql, NO_BILLING)(job(read.id))
    expect(await stillWaiting(save)).toBe(true)
    removal.release()
    await removal.committed
    await save

    expect(await entries(sql, h.groupId)).toEqual([])
    const [row] = await sql<{ status: ImportStatus }[]>`
      SELECT status FROM imports WHERE id = ${read.id}
    `
    expect(row.status).toBe(ImportStatus.FAILED)
  })
})

Deno.test("statement route: an account of another household answers not found, naming the account", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const other = await household(sql)

    const response = await post(sql, h, h.editor, await fixture(`statement.ofx`), {
      ...h.options,
      accountId: other.bank,
    })
    const error = await apiError(response)
    expect([response.status, error.reason, error.message]).toEqual([
      404,
      `ITEM_NOT_FOUND`,
      `Account not found`,
    ])
    expect(await importCount(sql)).toBe(0)
  })
})
// #endregion The route
