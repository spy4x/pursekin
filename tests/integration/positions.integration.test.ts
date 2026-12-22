/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import {
  POSITION_MAX_PER_ACCOUNT,
  type PositionCreateInput,
  PositionError,
  PositionVersionConflictError,
} from "@domain/positions"
import { purgeDeletedAccounts } from "@server/accounts/purge-deleted-accounts.ts"
import { PostgresPositionRepository } from "@server/positions/postgres-position-repository.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { holdMemberChange, stillWaiting, team, withSchema } from "./group-team.ts"

/**
 * Positions against a real Postgres built from schema.sql: the change each write records, the
 * idempotent create, the version check, the account's state, the unique holding, the exact
 * quantity, the table's own refusals, the cascade of an account's purge, and the role checked
 * again under the group lock. The transports are in `apps/api/features/positions/`. Needs
 * `DB_HOST`, `DB_USER`, `DB_PASS` and `DB_NAME` (recipe in docs/handoff.md); it fails when they
 * are missing rather than skipping.
 */

async function refusal(promise: Promise<unknown>): Promise<unknown> {
  return await promise.then(() => null, (error) => error)
}

async function nextSequence(sql: postgres.Sql, groupId: string): Promise<bigint> {
  return BigInt(
    (await sql<{ next: string }[]>`
      SELECT next_change_sequence::text AS next FROM groups WHERE id = ${groupId}
    `)[0].next,
  )
}

async function positionOutbox(sql: postgres.Sql, groupId: string): Promise<string[]> {
  return (await sql<{ eventKind: string }[]>`
    SELECT event_kind FROM outbox_events
    WHERE group_id = ${groupId} AND event_kind LIKE 'position.%' ORDER BY aggregate_version
  `).map((row) => row.eventKind)
}

/** Inserts an account of `kind` straight into the table, as the accounts repository would. */
async function account(
  sql: postgres.Sql,
  groupId: string,
  kind: AccountKind = AccountKind.INVESTMENT,
  state: { archived?: boolean; deleted?: boolean } = {},
): Promise<string> {
  const id = uuidV7()
  const currency = kind === AccountKind.CRYPTO ? "BTC" : "USD"
  await sql`
    INSERT INTO accounts (id, group_id, name, kind, currency, change_sequence, archived_at,
      deleted_at)
    VALUES (${id}, ${groupId}, 'Broker', ${kind}, ${currency}, 1,
      ${state.archived ? new Date() : null}, ${state.deleted ? new Date() : null})
  `
  return id
}

function fields(
  groupId: string,
  accountId: string,
  more: Partial<PositionCreateInput> = {},
): PositionCreateInput {
  return {
    groupId,
    accountId,
    id: uuidV7(),
    ticker: "VWRL",
    exchange: "LSE",
    quantity: "12.5",
    currency: "USD",
    averageCost: 9840,
    ...more,
  }
}

Deno.test("positions against Postgres", async (t) => {
  await withSchema(async (sql) => {
    const positions = new PostgresPositionRepository(sql)

    await t.step(
      "every write moves the household's sequence once and leaves its outbox row",
      async () => {
        const h = await team(sql)
        const accountId = await account(sql, h.groupId)
        const before = await nextSequence(sql, h.groupId)
        const input = fields(h.groupId, accountId)

        const { position: created } = await positions.create(input, h.editor)
        const updated = await positions.update({
          ...input,
          quantity: "20.00",
          averageCost: null,
          expectedVersion: 1,
        }, h.owner)
        const deleted = await positions.delete(
          { groupId: h.groupId, id: input.id, expectedVersion: 2 },
          h.editor,
        )

        expect(created).toMatchObject({
          ...input,
          version: 1,
          createdByUserId: h.editor,
          changeSequence: String(before),
          deletedAt: null,
        })
        expect(updated).toMatchObject({
          quantity: "20",
          averageCost: null,
          version: 2,
          updatedByUserId: h.owner,
          changeSequence: String(before + 1n),
        })
        expect(deleted).toMatchObject({ version: 3, changeSequence: String(before + 2n) })
        expect(deleted.deletedAt).toBeInstanceOf(Date)
        expect(await nextSequence(sql, h.groupId)).toBe(before + 3n)
        expect(await positionOutbox(sql, h.groupId)).toEqual([
          "position.created",
          "position.updated",
          "position.deleted",
        ])
        expect(await positions.list(h.groupId, accountId)).toEqual([])
      },
    )

    await t.step("lists an account's live positions, oldest first, and no other's", async () => {
      const h = await team(sql)
      const accountId = await account(sql, h.groupId)
      const otherAccountId = await account(sql, h.groupId)
      await positions.create(fields(h.groupId, accountId, { ticker: "AAA" }), h.editor)
      await positions.create(fields(h.groupId, accountId, { ticker: "BBB" }), h.editor)
      await positions.create(fields(h.groupId, otherAccountId), h.editor)

      expect((await positions.list(h.groupId, accountId)).map((row) => row.ticker)).toEqual([
        "AAA",
        "BBB",
      ])
    })

    await t.step(
      "answers a retried create with the first position and stores one row",
      async () => {
        const h = await team(sql)
        const accountId = await account(sql, h.groupId)
        const input = fields(h.groupId, accountId)

        const first = await positions.create(input, h.editor)
        const again = await positions.create({ ...input, quantity: "12.50" }, h.editor)
        const changed = await refusal(positions.create({ ...input, quantity: "13" }, h.editor))

        expect(first.created).toBe(true)
        expect(again).toEqual({ position: first.position, created: false })
        expect((changed as PositionError).code).toBe("ID_ALREADY_EXISTS")
        const [{ rows }] = await sql<{ rows: number }[]>`
        SELECT count(*)::int AS rows FROM account_positions WHERE id = ${input.id}
      `
        expect(rows).toBe(1)
        expect(await positionOutbox(sql, h.groupId)).toEqual(["position.created"])
      },
    )

    await t.step(
      "refuses a create on an account that is no live, open investment account of the group",
      async () => {
        const h = await team(sql)
        const other = await team(sql)
        const accounts = [
          await account(sql, h.groupId, AccountKind.BANK),
          await account(sql, h.groupId, AccountKind.CRYPTO),
          await account(sql, h.groupId, AccountKind.ASSET),
          await account(sql, h.groupId, AccountKind.INVESTMENT, { deleted: true }),
          await account(sql, h.groupId, AccountKind.INVESTMENT, { archived: true }),
          await account(sql, other.groupId),
          uuidV7(),
        ]
        const before = await nextSequence(sql, h.groupId)

        const answers = await Promise.all(
          accounts.map((accountId) =>
            refusal(positions.create(fields(h.groupId, accountId), h.editor))
          ),
        )

        expect(answers.map((error) => (error as PositionError).code)).toEqual(
          Array(accounts.length).fill("POSITION_ACCOUNT_INVALID"),
        )
        expect(await nextSequence(sql, h.groupId)).toBe(before)
        expect(await positionOutbox(sql, h.groupId)).toEqual([])
      },
    )

    await t.step("refuses an update once the account is archived or deleted", async () => {
      const h = await team(sql)
      const accountId = await account(sql, h.groupId)
      const input = fields(h.groupId, accountId)
      await positions.create(input, h.editor)
      await sql`UPDATE accounts SET archived_at = now() WHERE id = ${accountId}`

      const error = await refusal(
        positions.update({ ...input, quantity: "20", expectedVersion: 1 }, h.editor),
      )

      expect((error as PositionError).code).toBe("POSITION_ACCOUNT_INVALID")
    })

    await t.step(
      "holds a ticker on an exchange once per account, and lets it go with its delete",
      async () => {
        const h = await team(sql)
        const accountId = await account(sql, h.groupId)
        const otherAccountId = await account(sql, h.groupId)
        const first = fields(h.groupId, accountId)
        await positions.create(first, h.editor)
        await positions.create(fields(h.groupId, accountId, { exchange: null }), h.editor)

        const sameExchange = await refusal(positions.create(fields(h.groupId, accountId), h.editor))
        const sameNone = await refusal(
          positions.create(fields(h.groupId, accountId, { exchange: null }), h.editor),
        )
        const otherExchange = await refusal(
          positions.create(fields(h.groupId, accountId, { exchange: "XETRA" }), h.editor),
        )
        const otherAccount = await refusal(
          positions.create(fields(h.groupId, otherAccountId), h.editor),
        )
        const movedOnto = fields(h.groupId, accountId, { ticker: "VUSA" })
        await positions.create(movedOnto, h.editor)
        const update = await refusal(
          positions.update({ ...movedOnto, ticker: "VWRL", expectedVersion: 1 }, h.editor),
        )
        await positions.delete({ groupId: h.groupId, id: first.id, expectedVersion: 1 }, h.editor)
        const again = await refusal(positions.create(fields(h.groupId, accountId), h.editor))

        expect((sameExchange as PositionError).code).toBe("POSITION_DUPLICATE")
        expect((sameNone as PositionError).code).toBe("POSITION_DUPLICATE")
        expect((update as PositionError).code).toBe("POSITION_DUPLICATE")
        expect([otherExchange, otherAccount, again]).toEqual([null, null, null])
      },
    )

    await t.step("reads the smallest and the largest quantity back exactly", async () => {
      const h = await team(sql)
      const accountId = await account(sql, h.groupId)
      const small = fields(h.groupId, accountId, { ticker: "SMALL", quantity: "0.00000001" })
      const large = fields(h.groupId, accountId, {
        ticker: "LARGE",
        quantity: "999999999999.99999999",
      })
      const whole = fields(h.groupId, accountId, { ticker: "WHOLE", quantity: "3.00000000" })

      await positions.create(small, h.editor)
      await positions.create(large, h.editor)
      await positions.create(whole, h.editor)

      expect((await positions.list(h.groupId, accountId)).map((row) => row.quantity)).toEqual([
        "0.00000001",
        "999999999999.99999999",
        "3",
      ])
      const [{ stored }] = await sql<{ stored: string }[]>`
        SELECT quantity::text AS stored FROM account_positions WHERE id = ${whole.id}
      `
      // Postgres prints NUMERIC(20,8) with eight fraction digits; the repository drops the zeros.
      expect(stored).toBe("3.00000000")
    })

    await t.step("refuses a stale update or delete with the current version", async () => {
      const h = await team(sql)
      const accountId = await account(sql, h.groupId)
      const input = fields(h.groupId, accountId)
      await positions.create(input, h.editor)
      await positions.update({ ...input, quantity: "13", expectedVersion: 1 }, h.editor)

      const update = await refusal(
        positions.update({ ...input, quantity: "14", expectedVersion: 1 }, h.editor),
      )
      const remove = await refusal(
        positions.delete({ groupId: h.groupId, id: input.id, expectedVersion: 1 }, h.editor),
      )

      for (const error of [update, remove]) {
        expect(error).toBeInstanceOf(PositionVersionConflictError)
        expect((error as PositionVersionConflictError).currentVersion).toBe(2)
      }
      expect((await positions.list(h.groupId, accountId)).map((row) => row.quantity)).toEqual([
        "13",
      ])
    })

    await t.step(
      "answers another household's position id, or a deleted one, as not found",
      async () => {
        const h = await team(sql)
        const other = await team(sql)
        const theirs = fields(other.groupId, await account(sql, other.groupId))
        await positions.create(theirs, other.editor)
        const gone = fields(h.groupId, await account(sql, h.groupId))
        await positions.create(gone, h.editor)
        await positions.delete({ groupId: h.groupId, id: gone.id, expectedVersion: 1 }, h.editor)

        const answers = [
          await refusal(
            positions.update({ ...theirs, groupId: h.groupId, expectedVersion: 1 }, h.editor),
          ),
          await refusal(
            positions.delete({ groupId: h.groupId, id: theirs.id, expectedVersion: 1 }, h.editor),
          ),
          await refusal(positions.update({ ...gone, expectedVersion: 2 }, h.editor)),
          await refusal(
            positions.delete({ groupId: h.groupId, id: gone.id, expectedVersion: 2 }, h.editor),
          ),
        ]

        expect(answers.map((error) => (error as PositionError).code)).toEqual(
          Array(4).fill("POSITION_NOT_FOUND"),
        )
        expect(await positions.list(other.groupId, theirs.accountId)).toHaveLength(1)
      },
    )

    await t.step("refuses a viewer's and a stranger's write inside the transaction", async () => {
      const h = await team(sql)
      const accountId = await account(sql, h.groupId)

      const viewer = await refusal(positions.create(fields(h.groupId, accountId), h.viewer))
      const stranger = await refusal(positions.create(fields(h.groupId, accountId), h.stranger))

      expect((viewer as PositionError).code).toBe("ROLE_INSUFFICIENT")
      expect((stranger as PositionError).code).toBe("GROUP_NOT_FOUND")
      expect(await positions.list(h.groupId, accountId)).toEqual([])
    })

    await t.step(
      "lets an account reach the position cap and refuses the one past it",
      async () => {
        const h = await team(sql)
        const accountId = await account(sql, h.groupId)
        await sql`
          INSERT INTO account_positions (id, group_id, account_id, ticker, quantity, currency,
            change_sequence)
          SELECT uuidv7(), ${h.groupId}, ${accountId}, 'T' || n, 1, 'USD', 1
          FROM generate_series(1, ${POSITION_MAX_PER_ACCOUNT}) AS n
        `

        const past = await refusal(positions.create(fields(h.groupId, accountId), h.editor))

        expect((past as PositionError).code).toBe("POSITION_LIMIT_REACHED")
        expect((await positions.list(h.groupId, accountId)).length).toBe(POSITION_MAX_PER_ACCOUNT)
      },
    )

    await t.step("the table refuses a row the schema would refuse", async () => {
      const h = await team(sql)
      const accountId = await account(sql, h.groupId)
      const insert = (columns: Record<string, unknown>) =>
        refusal(sql`
          INSERT INTO account_positions ${
          sql({
            id: uuidV7(),
            group_id: h.groupId,
            account_id: accountId,
            ticker: "OK",
            quantity: "1",
            currency: "USD",
            change_sequence: 1,
            ...columns,
          })
        }
        `)

      for (
        const bad of [
          { ticker: "vwrl" },
          { ticker: "" },
          { ticker: "A".repeat(17) },
          { exchange: "nasdaq" },
          { exchange: "A".repeat(33) },
          { quantity: "0" },
          { quantity: "-1" },
          { currency: "usd" },
          { currency: "US" },
          { average_cost: -1 },
          { average_cost: "9007199254740992" },
        ]
      ) {
        expect(await insert(bad)).toBeInstanceOf(Error)
      }
      expect(
        await insert({
          ticker: "BRK.B",
          exchange: "NYSE ARCA",
          quantity: "0.00000001",
          average_cost: "9007199254740991",
        }),
      ).toBeNull()
    })

    await t.step("an account's purge takes its positions with it", async () => {
      const h = await team(sql)
      const gone = await account(sql, h.groupId, AccountKind.INVESTMENT, { deleted: true })
      const kept = await account(sql, h.groupId)
      await sql`
        INSERT INTO account_positions (id, group_id, account_id, ticker, quantity, currency,
          change_sequence)
        VALUES (${uuidV7()}, ${h.groupId}, ${gone}, 'GONE', 1, 'USD', 1),
          (${uuidV7()}, ${h.groupId}, ${kept}, 'KEPT', 1, 'USD', 1)
      `
      await sql`UPDATE accounts SET deleted_at = now() - make_interval(days => 400) WHERE id = ${gone}`

      await purgeDeletedAccounts(sql)

      const left = await sql<{ ticker: string }[]>`
        SELECT ticker FROM account_positions WHERE group_id = ${h.groupId}
      `
      expect(left.map((row) => row.ticker)).toEqual(["KEPT"])
    })

    await t.step("a household's positions leave with the household's row", async () => {
      const h = await team(sql)
      const accountId = await account(sql, h.groupId)
      await positions.create(fields(h.groupId, accountId), h.editor)

      await sql`DELETE FROM groups WHERE id = ${h.groupId}`

      const [{ rows }] = await sql<{ rows: number }[]>`
        SELECT count(*)::int AS rows FROM account_positions WHERE group_id = ${h.groupId}
      `
      expect(rows).toBe(0)
    })
  })
})

for (const change of ["removal", "demotion"] as const) {
  for (const write of ["create", "update", "delete"] as const) {
    Deno.test(
      `position ${write}: refused when a ${change} commits while the write waits`,
      async () => {
        await withSchema(async (sql) => {
          const { groupId, owner, editor } = await team(sql)
          const positions = new PostgresPositionRepository(sql)
          const input = fields(groupId, await account(sql, groupId))
          if (write !== "create") await positions.create(input, editor)

          const held = await holdMemberChange(sql, groupId, owner, editor, change)
          const at = { groupId, id: input.id, expectedVersion: 1 }
          const writing = write === "create"
            ? positions.create(input, editor)
            : write === "update"
            ? positions.update({ ...input, ...at, quantity: "99" }, editor)
            : positions.delete(at, editor)
          const outcome = writing.then(() => null, (error) => error)

          expect(await stillWaiting(outcome)).toBe(true)
          held.release()
          await held.committed

          const error = await outcome
          expect(error).toBeInstanceOf(PositionError)
          expect((error as PositionError).code).toBe(
            change === "removal" ? "GROUP_NOT_FOUND" : "ROLE_INSUFFICIENT",
          )
          const rows =
            await sql`SELECT quantity::text AS quantity, version FROM account_positions WHERE id = ${input.id}`
          expect(rows).toEqual(
            write === "create" ? [] : [{ quantity: "12.50000000", version: 1 }],
          )
        })
      },
    )
  }
}

Deno.test("position create: refused when an account delete commits while the write waits", async () => {
  await withSchema(async (sql) => {
    const h = await team(sql)
    const accountId = await account(sql, h.groupId)
    const positions = new PostgresPositionRepository(sql)
    let release!: () => void
    const released = new Promise<void>((resolve) => release = resolve)
    let written!: () => void
    const writtenSignal = new Promise<void>((resolve) => written = resolve)
    const deleting = sql.begin(async (transaction: postgres.TransactionSql) => {
      await transaction`UPDATE accounts SET deleted_at = now() WHERE id = ${accountId}`
      written()
      await released
    })
    await writtenSignal

    const outcome = refusal(positions.create(fields(h.groupId, accountId), h.editor))

    expect(await stillWaiting(outcome)).toBe(true)
    release()
    await deleting
    expect(((await outcome) as PositionError).code).toBe("POSITION_ACCOUNT_INVALID")
    expect(await positions.list(h.groupId, accountId)).toEqual([])
  })
})
