/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type { OutboxEvent } from "@spy4x/server/outbox"
import { AccountKind } from "@domain/accounts"
import { AUTHORED_TABLES } from "../../libs/server/auth/authored-tables.ts"
import {
  cleanUpGuests,
  createGuestIdentity,
  deleteGuest,
  moveGuestGroups,
} from "../../libs/server/auth/guests.ts"
import { PostgresCategoryRepository } from "../../libs/server/categories/postgres-category-repository.ts"
import { PostgresGroupRepository } from "../../libs/server/groups/postgres-group-repository.ts"
import { scheduleStarterData, starterDataJob } from "../../libs/server/jobs/starter-data.ts"
import { NOTES_OFF } from "../../libs/server/notes/setup.ts"
import { insertUser, withSchema } from "./group-team.ts"

/**
 * Which of Pursekin's own rows keep a guest from the clean-up of empty guests, on the starter
 * categories the worker really writes.
 *
 * Needs `DB_HOST`, `DB_USER`, `DB_PASS` and `DB_NAME` (recipe in docs/handoff.md). It fails when
 * they are missing rather than skipping.
 */

const WEEK_AND_A_DAY_MS = 8 * 24 * 60 * 60 * 1000

/** A guest as "Try it now" leaves them once the worker ran: a household with starter categories. */
async function newGuest(sql: postgres.Sql): Promise<{ userId: number; groupId: string }> {
  const { userId } = await createGuestIdentity(sql)
  const groupId = uuidV7()
  await sql`INSERT INTO users (id, guest_since) VALUES (${userId}, ${new Date()})`
  await sql.begin(async (tx) => {
    await new PostgresGroupRepository(tx).createFirst({ id: groupId, name: `Home` }, userId)
    await scheduleStarterData(tx, userId)
  })
  const [request] = await sql<{ id: string }[]>`
    SELECT id FROM starter_data_requests WHERE user_id = ${userId}
  `
  await starterDataJob(sql, { notes: NOTES_OFF })({ aggregateId: request.id } as OutboxEvent)
  return { userId, groupId }
}

async function addAccount(sql: postgres.Sql, groupId: string, userId: number): Promise<void> {
  await sql`
    INSERT INTO accounts (
      id, group_id, name, kind, currency, change_sequence, created_by_user_id, updated_by_user_id
    ) VALUES (${uuidV7()}, ${groupId}, 'Wallet', ${AccountKind.CASH}, 'EUR', 1, ${userId}, ${userId})
  `
}

const cleanUpAfterAWeek = (sql: postgres.Sql) =>
  cleanUpGuests(sql, new Date(Date.now() + WEEK_AND_A_DAY_MS))

const guestIds = async (sql: postgres.Sql) =>
  (await sql<{ id: number }[]>`SELECT id FROM users ORDER BY id`).map((row) => row.id)

Deno.test(`the clean-up removes a guest with only starter categories and a chosen currency`, async () => {
  await withSchema(async (sql) => {
    const { userId, groupId } = await newGuest(sql)
    const [{ starters }] = await sql<{ starters: number }[]>`
      SELECT count(*)::int AS starters FROM categories WHERE created_by_user_id = ${userId}
    `
    expect(starters).toBeGreaterThan(0)
    await sql`
      INSERT INTO household_settings (group_id, base_currency, updated_by_user_id)
      VALUES (${groupId}, 'USD', ${userId})
      ON CONFLICT (group_id) DO UPDATE SET base_currency = 'USD', updated_by_user_id = ${userId}
    `

    expect(await cleanUpAfterAWeek(sql)).toBe(1)
    expect(await guestIds(sql)).toEqual([])
  })
})

Deno.test(`the clean-up keeps a guest who added an account`, async () => {
  await withSchema(async (sql) => {
    const { userId, groupId } = await newGuest(sql)
    await addAccount(sql, groupId, userId)

    expect(await cleanUpAfterAWeek(sql)).toBe(0)
    expect(await guestIds(sql)).toEqual([userId])
  })
})

Deno.test(`the clean-up keeps a guest who added a category or changed a starter one`, async () => {
  await withSchema(async (sql) => {
    const categories = new PostgresCategoryRepository(sql)
    const adding = await newGuest(sql)
    const [starter] = await categories.list(adding.groupId)
    await categories.create({
      groupId: adding.groupId,
      id: uuidV7(),
      name: `Beekeeping`,
      kind: starter.kind,
      icon: starter.icon,
      color: starter.color,
      parentId: null,
      allowance: null,
    }, adding.userId)
    const changing = await newGuest(sql)
    const [renamed] = await categories.list(changing.groupId)
    await categories.update({
      groupId: changing.groupId,
      id: renamed.id,
      name: `Beekeeping`,
      kind: renamed.kind,
      icon: renamed.icon,
      color: renamed.color,
      parentId: renamed.parentId,
      expectedVersion: renamed.version,
    }, changing.userId)

    expect(await cleanUpAfterAWeek(sql)).toBe(0)
    expect(await guestIds(sql)).toEqual([adding.userId, changing.userId])
  })
})

Deno.test(`a guest's move makes the account the author of the guest's accounts and categories`, async () => {
  await withSchema(async (sql) => {
    const { userId, groupId } = await newGuest(sql)
    await addAccount(sql, groupId, userId)
    const account = await insertUser(sql)

    await sql.begin(async (tx) => {
      await moveGuestGroups(tx, userId, account, [])
      expect(await deleteGuest(tx, userId)).toBe(true)
    })

    expect(
      await sql`
        SELECT created_by_user_id AS author FROM accounts
        UNION SELECT created_by_user_id FROM categories
      `,
    ).toEqual([{ author: account }])
  })
})

Deno.test(`the authored list says which tables carry a change sequence as the schema does`, async () => {
  await withSchema(async (sql) => {
    const rows = await sql<{ table: string }[]>`
      SELECT table_name AS "table" FROM information_schema.columns
      WHERE table_schema = current_schema() AND column_name = 'change_sequence'
    `
    const sequenced = new Set(rows.map((row) => row.table))
    const wrong = AUTHORED_TABLES
      .filter((entry) => entry.hasChangeSequence !== sequenced.has(entry.table))
      .map((entry) => entry.table)
    expect(wrong).toEqual([])
  })
})
