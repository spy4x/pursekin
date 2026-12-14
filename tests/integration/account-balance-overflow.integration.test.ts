/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import {
  AccountGetQuery,
  AccountKind,
  AccountListQuery,
  AccountSetValueCommand,
} from "@domain/accounts"
import type { AuditDetails } from "@domain/groups"
import { type Actor, UserMFAStatus } from "@domain/identity"
import { TransactionKind } from "@domain/transactions"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  createAccountGetHandler,
  createAccountListHandler,
  createAccountSetValueHandler,
} from "../../apps/api/features/accounts/handlers.ts"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresGroupRepository } from "@server/groups/postgres-group-repository.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * An account whose entries sum past `Number.MAX_SAFE_INTEGER`, against a real Postgres built from
 * schema.sql (https://github.com/spy4x/pursekin/issues/617): it is listed with no balance instead
 * of failing the whole list, and setting its value counts the new starting balance exactly. The
 * total and the widget are in `account-overview.integration.test.ts`. Needs `DB_HOST`, `DB_USER`,
 * `DB_PASS` and `DB_NAME` (recipe in docs/handoff.md); it fails when they are missing rather than
 * skipping.
 */

Deno.test("an account balance past the safe range against Postgres", async (t) => {
  await withSchema(async (sql) => {
    const accounts = new PostgresAccountRepository(sql)
    const groups = new PostgresGroupRepository(sql)
    const dependencies = {
      accounts,
      groups: {
        roleOf: async (group: string, user: number) =>
          (await groups.getForMember(group, user))?.role ?? null,
      },
    }
    const list = createAccountListHandler(dependencies)
    const get = createAccountGetHandler(dependencies)
    const setValue = createAccountSetValueHandler(dependencies)
    const actor = (userId: number): Actor => ({
      userId,
      userMfa: UserMFAStatus.NOT_CONFIGURED,
      sessionSecondFactor: SecondFactorStatus.NotRequired,
    })

    await t.step(
      "lists and reads an account whose entries sum past the safe range with no balance, and setting its value repairs it exactly (#617)",
      async () => {
        const { groupId, owner } = await team(sql)
        const create = async (name: string, kind: AccountKind, startingBalance: number) =>
          (await accounts.create({
            groupId,
            id: uuidV7(),
            name,
            kind,
            currency: "USD",
            startingBalance,
            allowance: null,
          }, owner)).account
        const flat = await create("Flat", AccountKind.ASSET, Number.MAX_SAFE_INTEGER)
        const loan = await create("Loan", AccountKind.LIABILITY, -Number.MAX_SAFE_INTEGER)
        const income = uuidV7()
        const repairs = uuidV7()
        await sql`
          INSERT INTO categories (id, group_id, name, kind, icon, color, change_sequence)
          VALUES (${income}, ${groupId}, 'Rent in', 2, 'wrench', '#c2410c', 1),
            (${repairs}, ${groupId}, 'Repairs', 1, 'wrench', '#c2410c', 1)
        `
        await sql`
          INSERT INTO transactions (id, group_id, account_id, category_id, kind, account_amount,
            amount, currency, converted, memo, date, change_sequence, created_by_user_id,
            updated_by_user_id)
          VALUES (${uuidV7()}, ${groupId}, ${flat.id}, ${income},
            ${TransactionKind.INCOME}, 1000, 1000, 'USD', false, '', '2020-01-01', 1,
            ${owner}, ${owner}),
            (${uuidV7()}, ${groupId}, ${loan.id}, ${repairs},
            ${TransactionKind.EXPENSE}, -1000, -1000, 'USD', false, '', '2020-01-01', 1,
            ${owner}, ${owner})
        `
        const set = (id: string, value: number) =>
          setValue(
            new AccountSetValueCommand({ actor: actor(owner), groupId, id, version: 1, value }),
          )

        const listed = await list(new AccountListQuery({ actor: actor(owner), groupId }))
        const got = await get(new AccountGetQuery({ actor: actor(owner), groupId, id: flat.id }))

        expect(listed.accounts.map(({ name, balance }) => [name, balance])).toEqual([
          ["Flat", null],
          ["Loan", null],
        ])
        expect(got.account.balance).toBeNull()
        // The loan would need a starting balance of the bound plus 1000: refused, nothing written.
        expect(await set(loan.id, Number.MAX_SAFE_INTEGER).then(() => null, (error) => error))
          .toMatchObject({ code: "INVALID_REQUEST", fields: { value: { code: "tooLarge" } } })
        // The bound plus 5000, minus the bound plus 1000: counted exactly, never rounded.
        expect((await set(flat.id, 5000)).account).toMatchObject({
          balance: 5000,
          startingBalance: 4000,
          version: 2,
        })
        const rows = await sql<{ name: string; startingBalance: string; version: number }[]>`
          SELECT name, starting_balance::text AS starting_balance, version FROM accounts
          WHERE id IN ${sql([flat.id, loan.id])} ORDER BY name
        `
        expect(rows).toEqual([
          { name: "Flat", startingBalance: "4000", version: 2 },
          { name: "Loan", startingBalance: String(-Number.MAX_SAFE_INTEGER), version: 1 },
        ])
        const audit = await sql<{ details: AuditDetails }[]>`
          SELECT details FROM audit_events
          WHERE entity_id = ${flat.id} AND event_kind = 'account.value_set'
        `
        expect(audit.map((event) => event.details.from)).toEqual(["9007199254741991"])
      },
    )
  })
})
