/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { HouseholdBudgetMessageQuery, HouseholdSetBudgetMessageCommand } from "@domain/budgets"
import type { Actor } from "@domain/identity"
import { HouseholdError } from "@domain/money"
import { PostgresBudgetMessageRepository } from "@server/budgets/postgres-budget-message-repository.ts"
import {
  createHouseholdBudgetMessageHandler,
  createHouseholdSetBudgetMessageHandler,
  type HouseholdHandlerDependencies,
} from "../../apps/api/features/household/handlers.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The daily budget message's repository and its two handlers against a real Postgres built from
 * schema.sql (spy4x/pursekin#692). Needs `DB_HOST`, `DB_USER`, `DB_PASS` and `DB_NAME` (recipe in
 * docs/handoff.md); it fails when they are missing rather than skipping.
 */

interface Row extends postgres.Row {
  userId: number
  hour: number
  createdAt: Date
  updatedAt: Date
}

const rows = (sql: postgres.Sql, groupId: string) =>
  sql<Row[]>`
    SELECT user_id, hour, created_at, updated_at FROM budget_message_settings
    WHERE group_id = ${groupId} ORDER BY user_id
  `

async function stack(sql: postgres.Sql) {
  const people = await team(sql)
  const budgetMessages = new PostgresBudgetMessageRepository(sql)
  // The two handlers under test read only these two; the rest are never touched.
  const dependencies: HouseholdHandlerDependencies = {
    budgetMessages,
    groups: {
      roleOf: async (groupId, userId) =>
        (await people.repository.getForMember(groupId, userId))?.role ?? null,
    },
    settings: null as never,
    billReminders: null as never,
    rates: null as never,
    ai: null,
  }
  const read = createHouseholdBudgetMessageHandler(dependencies)
  const write = createHouseholdSetBudgetMessageHandler(dependencies)
  const as = (userId: number) => ({ userId }) as Actor
  return {
    ...people,
    budgetMessages,
    read: (groupId: string, userId: number) =>
      read({ data: new HouseholdBudgetMessageQuery({ actor: as(userId), groupId }).data }),
    write: (groupId: string, userId: number, hour: number | null) =>
      write({
        data: new HouseholdSetBudgetMessageCommand({ actor: as(userId), groupId, hour }).data,
      }),
  }
}

Deno.test("a member's daily budget message against Postgres: read, set, move, clear", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, read, write } = await stack(sql)

    // No row reads as off.
    expect(await read(groupId, editor)).toEqual({ hour: null })

    // Setting 8 with no row inserts one.
    expect(await write(groupId, editor, 8)).toEqual({ hour: 8 })
    const [first] = await rows(sql, groupId)
    expect(first.hour).toBe(8)

    // Setting 21 with a row at 8 updates it and moves updated_at, not created_at.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(await write(groupId, editor, 21)).toEqual({ hour: 21 })
    const stored = await rows(sql, groupId)
    expect(stored).toHaveLength(1)
    expect(stored[0].hour).toBe(21)
    expect(stored[0].updatedAt.getTime()).toBeGreaterThan(first.updatedAt.getTime())
    expect(stored[0].createdAt.getTime()).toBe(first.createdAt.getTime())
    expect(await read(groupId, editor)).toEqual({ hour: 21 })

    // Setting null deletes the row, and setting it again with no row changes nothing.
    expect(await write(groupId, editor, null)).toEqual({ hour: null })
    expect(await rows(sql, groupId)).toHaveLength(0)
    expect(await write(groupId, editor, null)).toEqual({ hour: null })
    expect(await read(groupId, editor)).toEqual({ hour: null })
  })
})

Deno.test("a member's daily budget message: every role may set their own, and two members never see each other's", async () => {
  await withSchema(async (sql) => {
    const { groupId, owner, admin, editor, viewer, read, write } = await stack(sql)

    // The guest role (viewer) is allowed to set their own row.
    expect(await write(groupId, viewer, 6)).toEqual({ hour: 6 })
    expect(await write(groupId, editor, 21)).toEqual({ hour: 21 })
    expect(await write(groupId, admin, 0)).toEqual({ hour: 0 })

    expect(await read(groupId, viewer)).toEqual({ hour: 6 })
    expect(await read(groupId, editor)).toEqual({ hour: 21 })
    expect(await read(groupId, admin)).toEqual({ hour: 0 })
    expect(await read(groupId, owner)).toEqual({ hour: null })

    // One member turning it off leaves the others' rows.
    await write(groupId, editor, null)
    expect((await rows(sql, groupId)).map((row) => [row.userId, row.hour])).toEqual([
      [admin, 0],
      [viewer, 6],
    ])
  })
})

Deno.test("a member's daily budget message: a user who is not a member is refused and writes nothing", async () => {
  await withSchema(async (sql) => {
    const { groupId, stranger, editor, budgetMessages, read, write } = await stack(sql)

    // Refused like the bill reminder: the same "group not found", never a hint the group exists.
    for (const attempt of [() => write(groupId, stranger, 8), () => read(groupId, stranger)]) {
      const error = await attempt().catch((cause) => cause)
      expect(error).toBeInstanceOf(HouseholdError)
      expect(error.code).toBe("GROUP_NOT_FOUND")
    }
    expect(await rows(sql, groupId)).toHaveLength(0)

    // The repository itself writes nothing for a user with no membership row.
    expect(await budgetMessages.set(groupId, stranger, 8)).toBeNull()

    // A member who left keeps no row: the membership delete takes it along.
    await write(groupId, editor, 8)
    await sql`DELETE FROM group_members WHERE group_id = ${groupId} AND user_id = ${editor}`
    expect(await rows(sql, groupId)).toHaveLength(0)
    expect(await budgetMessages.set(groupId, editor, 9)).toBeNull()
  })
})

Deno.test("a member's daily budget message: two saves at once keep one row, the last write's hour", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor, budgetMessages } = await stack(sql)

    const saved = await Promise.all(
      [3, 4, 5, 6, 7, 8].map((hour) => budgetMessages.set(groupId, editor, hour)),
    )

    expect(saved.every((answer) => answer !== null)).toBe(true)
    const stored = await rows(sql, groupId)
    expect(stored).toHaveLength(1)
    expect([3, 4, 5, 6, 7, 8]).toContain(stored[0].hour)
  })
})

Deno.test("a member's daily budget message: the table refuses an hour outside 0 to 23", async () => {
  await withSchema(async (sql) => {
    const { groupId, editor } = await stack(sql)

    for (const hour of [24, -1]) {
      const error = await sql`
        INSERT INTO budget_message_settings (group_id, user_id, hour)
        VALUES (${groupId}, ${editor}, ${hour})
      `.catch((cause) => cause)
      expect(error).toBeInstanceOf(Error)
    }
    expect(await rows(sql, groupId)).toHaveLength(0)
  })
})
