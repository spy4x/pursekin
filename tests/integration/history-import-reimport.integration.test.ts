/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { AccountKind } from "@domain/accounts"
import { ImportStatus } from "@domain/imports"
import { TransactionKind } from "@domain/transactions"
import { SKIP_SAVED_BEFORE } from "@server/transactions/statement-import.ts"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { PostgresTransferRepository } from "@server/transfers/postgres-transfer-repository.ts"
import { FIREFLY_ROWS, fireflyCsv } from "@server/transactions/history-fixtures.ts"
import { withSchema } from "./group-team.ts"
import { confirm, household, preview, snapshot, undo, uploaded } from "./history-import-setup.ts"

const SKIP_DELETED_BEFORE = { code: `deletedBefore` }

Deno.test("history re-import: new accounts store export name as alias without duplicating equal IBAN", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const ibanName = `DE00999988887777666655`
    const file = fireflyCsv([
      {
        ...FIREFLY_ROWS[0],
        source_name: ibanName,
        source_iban: `de00 9999 8888 7777 6666 55`,
      },
      ...FIREFLY_ROWS,
    ])
    const read = await uploaded(sql, h, file, `EUR`)
    await confirm(sql, h, read.id)
    const after = await snapshot(sql, h.groupId)
    expect(after.accounts).toEqual([
      { name: `Checking`, currency: `EUR`, aliases: [`DE00123456780000000001`, `Checking`] },
      { name: ibanName, currency: `EUR`, aliases: [ibanName] },
      { name: `Savings`, currency: `EUR`, aliases: [`Savings`] },
    ])
  })
})

Deno.test("history re-import: renaming imported accounts still matches and saves nothing new", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = fireflyCsv(FIREFLY_ROWS)
    const first = await uploaded(sql, h, file, `EUR`)
    await confirm(sql, h, first.id)
    await sql`
      UPDATE accounts SET name = 'Daily Bank' WHERE group_id = ${h.groupId} AND name = 'Checking'
    `
    await sql`
      UPDATE accounts SET name = 'Reserve' WHERE group_id = ${h.groupId} AND name = 'Savings'
    `
    const before = await snapshot(sql, h.groupId)

    const second = await uploaded(sql, h, file, `EUR`)
    const checked = await preview(sql, h, second.id)
    expect(checked.reviews!.map((review) => review.skip)).toEqual(
      checked.reviews!.map(() => SKIP_SAVED_BEFORE),
    )
    const done = await confirm(sql, h, second.id)
    expect(done.savedCount).toBe(0)
    expect(await snapshot(sql, h.groupId)).toEqual(before)
  })
})

Deno.test("history re-import: editing entry memo, date, amount, or account still recognises it as savedBefore", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = fireflyCsv([FIREFLY_ROWS[0]])
    const first = await uploaded(sql, h, file, `EUR`)
    await confirm(sql, h, first.id)
    const [otherAccount] = await sql<{ id: string }[]>`
      INSERT INTO accounts (id, group_id, name, kind, currency, starting_balance, change_sequence,
        created_by_user_id, updated_by_user_id)
      VALUES ('0199a000-0000-7000-8000-000000000010', ${h.groupId}, 'Other',
        ${AccountKind.BANK}, 'EUR', 0, 1, ${h.userId}, ${h.userId})
      RETURNING id
    `
    // Change memo, move date outside export range, change amount, and move to another account.
    await sql`
      UPDATE transactions
      SET memo = 'Edited lunch', date = '2025-06-15', amount = -9999, account_amount = -9999,
          account_id = ${otherAccount.id}
      WHERE group_id = ${h.groupId}
    `
    const second = await uploaded(sql, h, file, `EUR`)
    const checked = await preview(sql, h, second.id)
    expect(checked.reviews!.map((review) => review.skip)).toEqual([SKIP_SAVED_BEFORE])
    const done = await confirm(sql, h, second.id)
    expect(done.savedCount).toBe(0)
  })
})

Deno.test("history re-import: editing transfer memo, date, or amount still recognises it as savedBefore", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = fireflyCsv([FIREFLY_ROWS[2]])
    const first = await uploaded(sql, h, file, `EUR`)
    await confirm(sql, h, first.id)
    await sql`
      UPDATE transfers
      SET memo = 'Edited move', date = '2025-06-15', sent_amount = 5555, received_amount = 5555
      WHERE group_id = ${h.groupId}
    `
    const second = await uploaded(sql, h, file, `EUR`)
    const checked = await preview(sql, h, second.id)
    expect(checked.reviews!.map((review) => review.skip)).toEqual([SKIP_SAVED_BEFORE])
    const done = await confirm(sql, h, second.id)
    expect(done.savedCount).toBe(0)
  })
})

Deno.test("history re-import: deleted entry and transfer are skipped as deletedBefore with override, then savedBefore after re-import", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = fireflyCsv([FIREFLY_ROWS[0], FIREFLY_ROWS[2]])
    const first = await uploaded(sql, h, file, `EUR`)
    await confirm(sql, h, first.id)
    const [entry] = await sql<{ id: string }[]>`
      SELECT id FROM transactions WHERE group_id = ${h.groupId}
    `
    const [transfer] = await sql<{ id: string }[]>`
      SELECT id FROM transfers WHERE group_id = ${h.groupId}
    `
    await new PostgresTransactionRepository(sql).delete(
      { groupId: h.groupId, id: entry.id, expectedVersion: 1 },
      h.userId,
    )
    await new PostgresTransferRepository(sql).delete(
      { groupId: h.groupId, id: transfer.id, expectedVersion: 1 },
      h.userId,
    )

    // Second import sees both as deletedBefore and overridable; without keep, nothing saves.
    const second = await uploaded(sql, h, file, `EUR`)
    const checked = await preview(sql, h, second.id)
    expect(checked.reviews!.map((review) => [review.skip, review.overridable])).toEqual([
      [SKIP_DELETED_BEFORE, true],
      [SKIP_DELETED_BEFORE, true],
    ])
    const skipped = await confirm(sql, h, second.id)
    expect(skipped.savedCount).toBe(0)

    // With keep, both are imported again.
    const override = await uploaded(sql, h, file, `EUR`)
    const saved = await confirm(sql, h, override.id, [1, 2])
    expect(saved.savedCount).toBe(2)

    // Third import sees the live rows as savedBefore, not deletedBefore.
    const third = await uploaded(sql, h, file, `EUR`)
    const rechecked = await preview(sql, h, third.id)
    expect(rechecked.reviews!.map((review) => [review.skip, review.overridable])).toEqual([
      [SKIP_SAVED_BEFORE, false],
      [SKIP_SAVED_BEFORE, false],
    ])
  })
})

Deno.test("history re-import: two identical rows with one deleted mark one savedBefore and one deletedBefore", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = fireflyCsv([FIREFLY_ROWS[0], FIREFLY_ROWS[0]])
    const first = await uploaded(sql, h, file, `EUR`)
    await confirm(sql, h, first.id)
    const [one] = await sql<{ id: string }[]>`
      SELECT id FROM transactions WHERE group_id = ${h.groupId} ORDER BY id LIMIT 1
    `
    await new PostgresTransactionRepository(sql).delete(
      { groupId: h.groupId, id: one.id, expectedVersion: 1 },
      h.userId,
    )

    const second = await uploaded(sql, h, file, `EUR`)
    const checked = await preview(sql, h, second.id)
    expect(checked.reviews!.map((review) => [review.skip, review.overridable])).toEqual([
      [SKIP_SAVED_BEFORE, false],
      [SKIP_DELETED_BEFORE, true],
    ])
  })
})

Deno.test("history re-import: undoing an import allows re-importing all rows including one deleted before undo", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = fireflyCsv([FIREFLY_ROWS[0], FIREFLY_ROWS[2]])
    const first = await uploaded(sql, h, file, `EUR`)
    await confirm(sql, h, first.id)
    const [entry] = await sql<{ id: string }[]>`
      SELECT id FROM transactions WHERE group_id = ${h.groupId}
    `
    await new PostgresTransactionRepository(sql).delete(
      { groupId: h.groupId, id: entry.id, expectedVersion: 1 },
      h.userId,
    )
    const undone = await undo(sql, h, first.id)
    expect(undone.status).toBe(ImportStatus.UNDONE)

    const second = await uploaded(sql, h, file, `EUR`)
    const checked = await preview(sql, h, second.id)
    expect(checked.reviews!.map((review) => review.skip)).toEqual([null, null])
    const saved = await confirm(sql, h, second.id)
    expect(saved.savedCount).toBe(2)
  })
})

Deno.test("history re-import: a manually created and deleted entry does not mark a history row deletedBefore", async () => {
  await withSchema(async (sql) => {
    const h = await household(sql)
    const file = fireflyCsv([FIREFLY_ROWS[0]])
    const first = await uploaded(sql, h, file, `EUR`)
    await confirm(sql, h, first.id)
    const [entry] = await sql<{ id: string; accountId: string; categoryId: string }[]>`
      SELECT id, account_id AS "accountId", category_id AS "categoryId"
      FROM transactions WHERE group_id = ${h.groupId}
    `
    await undo(sql, h, first.id)

    // Recreate Checking and manually create + delete a matching entry (no import_batch_id or key).
    const [manual] = await sql<{ id: string }[]>`
      INSERT INTO transactions (
        id, group_id, account_id, category_id, kind, date, amount, account_amount, currency, memo,
        change_sequence, created_by_user_id, updated_by_user_id, converted
      ) VALUES (
        '0199a000-0000-7000-8000-000000000020', ${h.groupId}, ${entry.accountId},
        ${entry.categoryId}, ${TransactionKind.EXPENSE}, '2024-03-01', -1234, -1234, 'EUR',
        'Cafe · Lunch', 10, ${h.userId}, ${h.userId}, false
      )
      RETURNING id
    `
    await sql`
      UPDATE accounts SET deleted_at = NULL WHERE id = ${entry.accountId}
    `
    await new PostgresTransactionRepository(sql).delete(
      { groupId: h.groupId, id: manual.id, expectedVersion: 1 },
      h.userId,
    )

    const second = await uploaded(sql, h, file, `EUR`)
    const checked = await preview(sql, h, second.id)
    expect(checked.reviews!.map((review) => review.skip)).toEqual([null])
  })
})
