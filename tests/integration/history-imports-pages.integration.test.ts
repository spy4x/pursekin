/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type { ChangesAnswer } from "@spy4x/realtime/changes"
import type { Plan } from "@domain/billing"
import { GroupRole } from "@domain/groups"
import { ImportCommitCommand, ImportGetQuery, ImportStatus } from "@domain/imports"
import { TransactionKind } from "@domain/transactions"
import { CHANGES_PAGE_LIMIT, readGroupChanges } from "@server/groups/group-changes.ts"
import { importCommitJob, type ImportJobSetup } from "@server/imports/import-jobs.ts"
import { PostgresImportRepository } from "@server/imports/postgres-import-repository.ts"
import { FIREFLY_ROWS, fireflyCsv } from "@server/transactions/history-fixtures.ts"
import { historyImportKind } from "@server/transactions/history-import.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import {
  createImportCommitHandler,
  createImportGetHandler,
  importReadLimit,
} from "../../apps/api/features/imports/handlers.ts"
import { CHANGES_AGGREGATES } from "../../apps/api/services/db-base.ts"
import { TEST_FREE_PLAN, testLimits } from "../../libs/domain/billing/test-plans.ts"
import { withSchema } from "./group-team.ts"
import { confirm, household, snapshot, undo, uploaded } from "./history-import-setup.ts"

/**
 * Sync paging for the app history import against a real Postgres: large imports and their undos
 * split into pages of at most {@link CHANGES_PAGE_LIMIT} rows with new accounts and categories
 * stamped on the first sequence, resuming halfway loses and repeats nothing, subsequent writes
 * receive a strictly higher sequence, and a refused multi-page import rolls back both its rows
 * and `groups.next_change_sequence`.
 */

type ChangesPage = Extract<ChangesAnswer, { status: `changes` }>

/** Reads every page of group changes after `after`. */
async function pullAllChanges(sql: postgres.Sql, groupId: string, after: number) {
  const pages: ChangesPage[] = []
  let cursor = after
  while (true) {
    const answer = await readGroupChanges(sql, CHANGES_AGGREGATES, groupId, cursor)
    if (!answer || answer.status !== `changes`) throw new Error(`unexpected changes answer`)
    pages.push(answer)
    if (!answer.more) break
    cursor = answer.through
  }
  return pages
}

const pageSize = (page: ChangesPage) =>
  Object.values(page.upserts).reduce((sum, rows) => sum + rows.length, 0) +
  page.tombstones.length

const idsOf = (pages: readonly ChangesPage[], kind: string) =>
  pages.flatMap((page) =>
    (page.upserts[kind] as { id: string }[] | undefined ?? []).map((row) => row.id)
  )

async function nextSequenceOf(sql: postgres.Sql, groupId: string): Promise<bigint> {
  const [row] = await sql<{ next: string }[]>`
    SELECT next_change_sequence::text AS next FROM groups WHERE id = ${groupId}
  `
  return BigInt(row.next)
}

/**
 * Builds a synthetic Firefly III CSV with `count` unique rows mixing withdrawals, deposits and
 * transfers, creating new accounts (`Checking`, `Savings`) and new categories (`Books`, `Games`).
 */
function largeFireflyCsv(count: number): Uint8Array {
  const rows: Record<string, string>[] = []
  for (let i = 0; i < count; i++) {
    const month = String(Math.floor(i / 28) % 12 + 1).padStart(2, `0`)
    const day = String((i % 28) + 1).padStart(2, `0`)
    const year = 2020 + Math.floor(i / (28 * 12))
    const date = `${year}-${month}-${day}T00:00:00+00:00`
    const amount = `${((i % 97) + 1)}.${String(i % 100).padStart(2, `0`)}`
    const isTransfer = i % 5 === 0
    if (isTransfer) {
      rows.push({
        group_id: String(i + 1),
        journal_id: String(i + 1),
        type: `Transfer`,
        currency_code: `EUR`,
        amount,
        description: `Transfer ${i}`,
        date,
        source_name: `Checking`,
        source_type: `Asset account`,
        destination_name: `Savings`,
        destination_type: `Asset account`,
      })
    } else if (i % 2 === 0) {
      rows.push({
        group_id: String(i + 1),
        journal_id: String(i + 1),
        type: `Withdrawal`,
        currency_code: `EUR`,
        amount: `'-${amount}`,
        description: `Expense ${i}`,
        date,
        source_name: `Checking`,
        source_type: `Asset account`,
        destination_name: `Shop ${i}`,
        destination_type: `Expense account`,
        category: i % 4 === 0 ? `Books` : `Games`,
      })
    } else {
      rows.push({
        group_id: String(i + 1),
        journal_id: String(i + 1),
        type: `Deposit`,
        currency_code: `EUR`,
        amount,
        description: `Income ${i}`,
        date,
        source_name: `Payer ${i}`,
        source_type: `Revenue account`,
        destination_name: `Checking`,
        destination_type: `Asset account`,
        category: `Salary`,
      })
    }
  }
  return fireflyCsv(rows)
}

Deno.test("history imports: a small export stays in one page on one change sequence", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, fireflyCsv(FIREFLY_ROWS), `EUR`)
    const beforeSeq = await nextSequenceOf(sql, h.groupId)

    const done = await confirm(sql, h, read.id)
    expect(done).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: 4 })

    const afterSeq = await nextSequenceOf(sql, h.groupId)
    // One for import.committing, one for import.committed; no extra batch sequences burned.
    expect(afterSeq - beforeSeq).toBe(2n)

    const pages = await pullAllChanges(sql, h.groupId, Number(beforeSeq - 1n))
    expect(pages).toHaveLength(1)
    expect(pages[0].more).toBe(false)
    // CHANGES_AGGREGATES includes transactions and transfers (not accounts/categories).
    expect(pageSize(pages[0])).toBe(4)
  })
})

Deno.test("history imports: a large export splits into pages of at most 500 rows with accounts and categories first, resumes cleanly, and undoes in pages", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const before = await snapshot(sql, h.groupId)
    const rowCount = 1_150
    const read = await uploaded(sql, h, largeFireflyCsv(rowCount), `EUR`)
    expect(read.status).toBe(ImportStatus.READY)
    const beforeSeq = await nextSequenceOf(sql, h.groupId)

    const done = await confirm(sql, h, read.id)
    expect(done).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: rowCount })

    const pages = await pullAllChanges(sql, h.groupId, Number(beforeSeq - 1n))
    expect(pages.length).toBeGreaterThanOrEqual(3)
    for (const page of pages) {
      expect(pageSize(page)).toBeLessThanOrEqual(CHANGES_PAGE_LIMIT)
    }

    // Newly created accounts and categories are stamped on the first sequence (at or before page 1).
    const firstPageThrough = pages[0].through
    const accounts = await sql<{ name: string; seq: string }[]>`
      SELECT name, change_sequence::text AS seq FROM accounts WHERE group_id = ${h.groupId}
    `
    const categories = await sql<{ name: string; seq: string }[]>`
      SELECT name, change_sequence::text AS seq FROM categories
      WHERE group_id = ${h.groupId} AND name IN ('Books', 'Games')
    `
    expect(accounts.map((a) => a.name).sort()).toEqual([`Checking`, `Savings`])
    expect(categories.map((c) => c.name).sort()).toEqual([`Books`, `Games`])
    for (const record of [...accounts, ...categories]) {
      expect(Number(record.seq)).toBeLessThanOrEqual(firstPageThrough)
    }

    // Also pull from cursor 0: every page stays within CHANGES_PAGE_LIMIT.
    const fromZero = await pullAllChanges(sql, h.groupId, 0)
    for (const page of fromZero) {
      expect(pageSize(page)).toBeLessThanOrEqual(CHANGES_PAGE_LIMIT)
    }

    // Resuming after page 1 continues without duplicates or missing rows.
    const page1 = await readGroupChanges(sql, CHANGES_AGGREGATES, h.groupId, Number(beforeSeq - 1n))
    if (!page1 || page1.status !== `changes`) throw new Error(`unexpected page 1`)
    expect(page1.more).toBe(true)
    const rest = await pullAllChanges(sql, h.groupId, page1.through)
    const resumed = [page1, ...rest]
    const allEntryIds = idsOf(resumed, `transactions`)
    const allTransferIds = idsOf(resumed, `transfers`)
    expect(new Set(allEntryIds).size).toBe(allEntryIds.length)
    expect(new Set(allTransferIds).size).toBe(allTransferIds.length)
    expect(allEntryIds.length + allTransferIds.length).toBe(rowCount)
    expect(allEntryIds.sort()).toEqual(idsOf(pages, `transactions`).sort())
    expect(allTransferIds.sort()).toEqual(idsOf(pages, `transfers`).sort())

    // Multi-page undo before adding any post-import entries so all imported rows and accounts go.
    const importLastSeq = pages.at(-1)!.through
    const undone = await undo(sql, h, read.id)
    expect(undone.status).toBe(ImportStatus.UNDONE)
    const undoPages = await pullAllChanges(sql, h.groupId, importLastSeq)
    expect(undoPages.length).toBeGreaterThanOrEqual(3)
    for (const page of undoPages) {
      expect(pageSize(page)).toBeLessThanOrEqual(CHANGES_PAGE_LIMIT)
    }
    expect(undoPages.at(-1)!.more).toBe(false)
    const tombstones = undoPages.flatMap((page) => page.tombstones)
    expect(tombstones.filter((t) => t.kind === `transactions` || t.kind === `transfers`))
      .toHaveLength(
        rowCount,
      )
    expect(await snapshot(sql, h.groupId)).toEqual(before)
  })
})

Deno.test("history imports: a subsequent write after a large export gets a strictly higher change sequence", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const read = await uploaded(sql, h, largeFireflyCsv(600), `EUR`)
    const beforeSeq = await nextSequenceOf(sql, h.groupId)
    const done = await confirm(sql, h, read.id)
    expect(done).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: 600 })

    const importPages = await pullAllChanges(sql, h.groupId, Number(beforeSeq - 1n))
    const importLastSeq = importPages.at(-1)!.through

    const [checking] = await sql<{ id: string }[]>`
      SELECT id FROM accounts WHERE group_id = ${h.groupId} AND name = 'Checking'
    `
    const [books] = await sql<{ id: string }[]>`
      SELECT id FROM categories WHERE group_id = ${h.groupId} AND name = 'Books'
    `
    const created = await new PostgresTransactionRepository(sql).create({
      groupId: h.groupId,
      id: uuidV7(),
      accountId: checking.id,
      categoryId: books.id,
      kind: TransactionKind.EXPENSE,
      amount: 4200,
      currency: `EUR`,
      memo: `After import`,
      date: `2026-06-01`,
      allowance: null,
    }, h.userId)

    const afterPages = await pullAllChanges(sql, h.groupId, importLastSeq)
    expect(afterPages.length).toBe(1)
    expect(afterPages[0].through).toBeGreaterThan(importLastSeq)
    expect(idsOf(afterPages, `transactions`)).toEqual([created.transaction.id])
  })
})

Deno.test("history imports: a large export refused by the plan cap rolls back rows and next_change_sequence", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const before = await snapshot(sql, h.groupId)
    const rowCount = 600
    const read = await uploaded(sql, h, largeFireflyCsv(rowCount), `EUR`)
    const free: Plan = {
      ...TEST_FREE_PLAN,
      entitlements: {
        ...TEST_FREE_PLAN.entitlements,
        limits: testLimits(null, { maxTransactions: 100 }),
      },
    }
    const capped: ImportJobSetup = {
      kinds: [historyImportKind],
      billingEnabled: true,
      graceDays: 0,
      plans: [free],
    }
    const deps = {
      roleOf: async (groupId: string, userId: number) =>
        (await sql<{ role: GroupRole }[]>`
          SELECT role FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId}
        `)[0]?.role ?? null,
      imports: new PostgresImportRepository(sql, [historyImportKind], capped),
      kinds: [historyImportKind],
      readLimit: importReadLimit(),
    }
    const mapping = Object.fromEntries(
      historyImportKind.fields.map((field, index) => [field.key, index]),
    )
    await createImportCommitHandler(deps)(
      new ImportCommitCommand({ actor: h.actor, groupId: h.groupId, importId: read.id, mapping }),
    )
    const beforeJobSeq = await nextSequenceOf(sql, h.groupId)

    await importCommitJob(sql, capped)(
      {
        id: uuidV7(),
        aggregateId: read.id,
      } as Parameters<ReturnType<typeof importCommitJob>>[0],
    )

    const after = await createImportGetHandler(deps)(
      new ImportGetQuery({ actor: h.actor, groupId: h.groupId, importId: read.id }),
    )
    expect(after).toMatchObject({
      status: ImportStatus.READY,
      refusal: { entitlement: `maxTransactions`, limit: 100, tooMany: true },
    })
    expect(await snapshot(sql, h.groupId)).toEqual(before)
    // Only import.refused announced in its own transaction; the multi-page batch sequence rolled back.
    expect((await nextSequenceOf(sql, h.groupId)) - beforeJobSeq).toBe(1n)
  })
})
