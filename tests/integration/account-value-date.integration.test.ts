/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { AccountKind } from "@domain/accounts"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { team, withSchema } from "./group-team.ts"

/**
 * An account's value date across kind changes, against a real Postgres built from schema.sql. Only
 * an asset and a liability have a value, so only they carry the date it was last set.
 */

const OLD = `2020-01-01`

Deno.test("a kind change dates the value when it becomes an asset or a liability, clears it when it stops being one, and keeps it otherwise", async () => {
  await withSchema(async (sql) => {
    const accounts = new PostgresAccountRepository(sql)
    const { groupId, owner } = await team(sql)
    const today = (await sql<{ today: string }[]>`
      SELECT (CURRENT_TIMESTAMP AT TIME ZONE time_zone)::date::text AS today
      FROM groups WHERE id = ${groupId}
    `)[0].today
    const fields = { groupId, name: `Main`, currency: `USD`, startingBalance: 0 }
    const create = async (kind: AccountKind) =>
      (await accounts.create({ ...fields, id: uuidV7(), kind, allowance: null }, owner)).account
    const backdate = (id: string) =>
      sql`UPDATE accounts SET value_set_on = ${OLD}::date WHERE id = ${id}`
    const update = async (id: string, expectedVersion: number, kind: AccountKind, name = `Main`) =>
      (await accounts.update({ ...fields, id, expectedVersion, kind, name }, owner)).valueSetOn

    // Valued to valued, or the kind left as it is: the date the value was last set stays.
    const flat = await create(AccountKind.ASSET)
    await backdate(flat.id)
    expect(await update(flat.id, 1, AccountKind.ASSET, `Flat`)).toBe(OLD)
    expect(await update(flat.id, 2, AccountKind.LIABILITY)).toBe(OLD)
    // Valued to not valued: a bank account has no value date.
    expect(await update(flat.id, 3, AccountKind.BANK)).toBeNull()
    // Not valued to not valued: still none.
    expect(await update(flat.id, 4, AccountKind.CASH)).toBeNull()
    // Not valued to valued: its balance is what it is worth today.
    expect(await update(flat.id, 5, AccountKind.ASSET)).toBe(today)

    // A bank account left with a stale date by an earlier edit gets today's, not the stale one.
    const bank = await create(AccountKind.BANK)
    await backdate(bank.id)
    expect(await update(bank.id, 1, AccountKind.LIABILITY)).toBe(today)

    const rows = await sql`
      SELECT value_set_on::text AS value_set_on FROM accounts
      WHERE id IN ${sql([flat.id, bank.id])} ORDER BY id
    `
    expect(rows).toEqual([{ valueSetOn: today }, { valueSetOn: today }])
  })
})
