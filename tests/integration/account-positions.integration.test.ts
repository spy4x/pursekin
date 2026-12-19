/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { AccountKind } from "@domain/accounts"
import { readAdminAccounts } from "@server/accounts/admin-accounts.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The operator's accounts overview counts positions against a real Postgres built from
 * schema.sql. Needs `DB_HOST`, `DB_USER`, `DB_PASS` and `DB_NAME` (recipe in docs/handoff.md); it
 * fails when they are missing rather than skipping.
 */
Deno.test("the operator's accounts overview counts live positions of live accounts, by currency", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner } = await team(sql)
    const accounts = ["Broker", "Retirement", "Old"].map((name) => ({
      id: uuidV7(),
      group_id: groupId,
      name,
      kind: AccountKind.INVESTMENT,
      currency: "USD",
      change_sequence: 1,
      created_by_user_id: owner,
      updated_by_user_id: owner,
      // The third account is in the trash: its positions are not counted.
      deleted_at: name === "Old" ? new Date() : null,
    }))
    await sql`INSERT INTO accounts ${sql(accounts)}`
    const held = (at: number, ticker: string, currency: string, deleted = false) => ({
      id: uuidV7(),
      group_id: groupId,
      account_id: accounts[at].id,
      ticker,
      quantity: "1",
      currency,
      change_sequence: 1,
      deleted_at: deleted ? new Date() : null,
    })
    await sql`INSERT INTO account_positions ${
      sql([
        held(0, "VWRL", "USD"),
        held(0, "AAPL", "USD"),
        held(1, "7203", "JPY"),
        held(1, "SONY", "JPY", true),
        held(2, "TSLA", "EUR"),
      ])
    }`

    const overview = await readAdminAccounts(sql)

    expect(overview.positions).toBe(3)
    expect(overview.accountsWithPositions).toBe(2)
    expect(overview.positionsByCurrency).toEqual([
      { currency: "USD", positions: 2 },
      { currency: "JPY", positions: 1 },
    ])
    expect(JSON.stringify(overview)).not.toContain("VWRL")
  })
})
