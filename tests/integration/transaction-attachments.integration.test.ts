/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { PostgresTransactionRepository } from "@server/transactions/postgres-transaction-repository.ts"
import { purgeDeletedTransactions } from "@server/transactions/purge-deleted-transactions.ts"
import { team, withSchema } from "./group-team.ts"

Deno.test("trash and restore keep receipts, removal and purge queue only deleted files", async () => {
  await withSchema(async (sql) => {
    const [table] = await sql`SELECT to_regclass('transaction_attachments') AS name`
    expect(table.name).toBe("transaction_attachments")

    const { groupId, owner } = await team(sql)
    const account = uuidV7()
    const category = uuidV7()
    const id = uuidV7()
    const other = uuidV7()
    await sql`
      INSERT INTO accounts (id, group_id, name, kind, currency, change_sequence)
      VALUES (${account}, ${groupId}, 'Main', 1, 'USD', 1)
    `
    await sql`
      INSERT INTO categories (id, group_id, name, kind, icon, color, change_sequence)
      VALUES (${category}, ${groupId}, 'Food', 1, 'utensils', '#c2410c', 1)
    `
    await sql`
      INSERT INTO transactions (id, group_id, account_id, category_id, kind, account_amount,
        amount, currency, date, change_sequence)
      VALUES
        (${id}, ${groupId}, ${account}, ${category}, 1, -100, -100, 'USD', '2026-11-05', 1),
        (${other}, ${groupId}, ${account}, ${category}, 1, -200, -200, 'USD', '2026-11-06', 2)
    `
    for (const key of ["a", "b", "c", "d"]) {
      await sql`
        INSERT INTO transaction_attachments (id, transaction_id, object_key, name, content_type,
          size_bytes)
        VALUES (uuidv7(), ${key === "d" ? other : id}, ${key}, 'bill.jpg', 'image/jpeg', 100)
      `
    }
    const receipts = async (entry: string) =>
      (await sql`
        SELECT object_key FROM transaction_attachments
        WHERE transaction_id = ${entry} ORDER BY object_key
      `).map((row) => row.objectKey)
    const queued = async () =>
      (await sql`SELECT object_key FROM file_deletions ORDER BY object_key`)
        .map((row) => row.objectKey)

    const transactions = new PostgresTransactionRepository(sql)
    await transactions.delete({ groupId, id, expectedVersion: 1 }, owner)
    expect(await receipts(id)).toEqual(["a", "b", "c"])
    expect(await queued()).toEqual([])
    const restored = await transactions.restore({
      groupId,
      id,
      allowance: null,
      accountAllowance: null,
    }, owner)
    expect(await receipts(id)).toEqual(["a", "b", "c"])
    expect(await queued()).toEqual([])

    await expect(sql.begin(async (tx) => {
      await tx`DELETE FROM transaction_attachments WHERE object_key = 'a'`
      throw new Error("roll back removal")
    })).rejects.toThrow("roll back removal")
    expect(await receipts(id)).toEqual(["a", "b", "c"])
    expect(await queued()).toEqual([])

    await sql`DELETE FROM transaction_attachments WHERE object_key = 'a'`
    expect(await receipts(id)).toEqual(["b", "c"])
    expect(await queued()).toEqual(["a"])
    await transactions.delete({ groupId, id, expectedVersion: restored.version }, owner)
    await sql`INSERT INTO file_deletions (object_key) VALUES ('b')`
    expect(await purgeDeletedTransactions(sql, new Date("2100-01-01"))).toEqual({ removed: 1 })
    expect(await receipts(id)).toEqual([])
    expect(await receipts(other)).toEqual(["d"])
    expect(await queued()).toEqual(["a", "b", "c"])
  })
})
