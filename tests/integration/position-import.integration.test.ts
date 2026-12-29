/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import type { OutboxEvent } from "@spy4x/server/outbox"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { AccountKind } from "@domain/accounts"
import type { GroupRole } from "@domain/groups"
import {
  ImportCheckQuery,
  ImportCommitCommand,
  ImportCreateCommand,
  ImportError,
  ImportGetQuery,
  ImportStatus,
  ImportUndoCommand,
  importUpload,
} from "@domain/imports"
import { POSITION_MAX_PER_ACCOUNT } from "@domain/positions"
import { importCommitJob, type ImportJobSetup, importReadJob } from "@server/imports/import-jobs.ts"
import { PostgresImportRepository } from "@server/imports/postgres-import-repository.ts"
import { positionImportKind } from "@server/positions/position-import.ts"
import {
  createImportCheckHandler,
  createImportCommitHandler,
  createImportCreateHandler,
  createImportGetHandler,
  createImportUndoHandler,
  importReadLimit,
} from "../../apps/api/features/imports/handlers.ts"
import { team, withSchema } from "./group-team.ts"

/**
 * The positions import against a real Postgres built from schema.sql: a file saved into an
 * investment account, the same file again saving nothing, the review's skips, an undo that removes
 * only its batch, the account's refusals and the account's cap. Needs "DB_HOST", "DB_USER",
 * "DB_PASS" and "DB_NAME" (recipe in docs/handoff.md); it fails when they are missing.
 */

const KINDS = [positionImportKind]
const NO_BILLING: ImportJobSetup = { kinds: KINDS, billingEnabled: false, graceDays: 0 }
const MAPPING = { ticker: 0, quantity: 1, exchange: 2, averageCost: 3 }
const FILE = `symbol,qty,exchange,avg cost\nvwrl,12.5,lse,98.40\nAAPL,"1,234",,\nBRK.B,3,nyse,\n`

const job = (id: string) => ({ id: uuidV7(), aggregateId: id }) as OutboxEvent
const bytes = (text: string) => new TextEncoder().encode(text)

function handlers(sql: postgres.Sql) {
  const dependencies = {
    roleOf: async (groupId: string, userId: number) =>
      (await sql<{ role: GroupRole }[]>`
        SELECT role FROM group_members WHERE group_id = ${groupId} AND user_id = ${userId}
      `)[0]?.role ?? null,
    imports: new PostgresImportRepository(sql, KINDS, NO_BILLING),
    kinds: KINDS,
    readLimit: importReadLimit(),
  }
  return {
    create: createImportCreateHandler(dependencies),
    get: createImportGetHandler(dependencies),
    check: createImportCheckHandler(dependencies),
    commit: createImportCommitHandler(dependencies),
    undo: createImportUndoHandler(dependencies),
  }
}

type Team = Awaited<ReturnType<typeof team>>

async function account(
  sql: postgres.Sql,
  groupId: string,
  kind: AccountKind = AccountKind.INVESTMENT,
  state: { archived?: boolean } = {},
): Promise<string> {
  const id = uuidV7()
  await sql`
    INSERT INTO accounts (id, group_id, name, kind, currency, change_sequence, archived_at)
    VALUES (${id}, ${groupId}, 'Broker', ${kind}, 'USD', 1, ${state.archived ? new Date() : null})
  `
  return id
}

/** Inserts a position straight into the table; `deleted` makes it a deleted one. */
async function position(
  sql: postgres.Sql,
  h: Team,
  accountId: string,
  ticker: string,
  exchange: string | null,
  deleted = false,
): Promise<string> {
  const id = uuidV7()
  await sql`
    INSERT INTO account_positions (id, group_id, account_id, ticker, exchange, quantity, currency,
      change_sequence, created_by_user_id, updated_by_user_id, deleted_at)
    VALUES (${id}, ${h.groupId}, ${accountId}, ${ticker}, ${exchange}, 1, 'USD', 1, ${h.owner},
      ${h.owner}, ${deleted ? new Date() : null})
  `
  return id
}

/** Uploads `text` into `accountId` as `userId` and runs the read job: the import's id. */
async function upload(
  sql: postgres.Sql,
  h: Team,
  accountId: string,
  text = FILE,
  userId = h.owner,
  groupId = h.groupId,
): Promise<string> {
  const created = await handlers(sql).create(
    new ImportCreateCommand({
      actor: { userId } as never,
      groupId,
      kind: `positions`,
      fileName: `broker.csv`,
      file: await importUpload(bytes(text)),
      options: { accountId },
    }),
  )
  await importReadJob(sql, KINDS)(job(created.id))
  return created.id
}

const owner = (h: Team) => ({ actor: { userId: h.owner } as never, groupId: h.groupId })

async function preview(
  sql: postgres.Sql,
  h: Team,
  importId: string,
  mapping: Record<string, number> = MAPPING,
) {
  return await handlers(sql).check(new ImportCheckQuery({ ...owner(h), importId, mapping }))
}

/** Confirms the import and runs the save job: the import, after it. */
async function save(
  sql: postgres.Sql,
  h: Team,
  importId: string,
  mapping: Record<string, number> = MAPPING,
) {
  const api = handlers(sql)
  await api.commit(new ImportCommitCommand({ ...owner(h), importId, mapping }))
  await importCommitJob(sql, NO_BILLING)(job(importId))
  return await api.get(new ImportGetQuery({ ...owner(h), importId }))
}

async function live(sql: postgres.Sql, accountId: string) {
  return await sql<
    { ticker: string; exchange: string | null; quantity: string; averageCost: string | null }[]
  >`
    SELECT ticker, exchange, quantity::text AS quantity, average_cost::text AS average_cost
    FROM account_positions WHERE account_id = ${accountId} AND deleted_at IS NULL
    ORDER BY ticker, exchange
  `
}

async function refusal(promise: Promise<unknown>): Promise<unknown> {
  return await promise.then(() => null, (error) => error)
}

Deno.test("positions import against Postgres", async (t) => {
  await withSchema(async (sql) => {
    await t.step(
      "saves each row as a position of the account, stamped with one change",
      async () => {
        const h = await team(sql)
        const accountId = await account(sql, h.groupId)
        const importId = await upload(sql, h, accountId)
        const checked = await preview(sql, h, importId)
        expect(checked).toMatchObject({ rowCount: 3, valid: 3, withErrors: 0 })
        const done = await save(sql, h, importId)
        expect(done).toMatchObject({
          status: ImportStatus.COMMITTED,
          savedCount: 3,
          skippedCount: 0,
        })
        expect(await live(sql, accountId)).toEqual([
          { ticker: `AAPL`, exchange: null, quantity: `1234.00000000`, averageCost: null },
          { ticker: `BRK.B`, exchange: `NYSE`, quantity: `3.00000000`, averageCost: null },
          { ticker: `VWRL`, exchange: `LSE`, quantity: `12.50000000`, averageCost: `9840` },
        ])
        const stamps = await sql<{ changeSequence: string }[]>`
        SELECT DISTINCT change_sequence::text FROM account_positions WHERE account_id = ${accountId}
      `
        expect(stamps).toHaveLength(1)
      },
    )

    await t.step(
      "the same file again leaves the same positions, and so does a second save made from a preview taken before the first",
      async () => {
        const h = await team(sql)
        const accountId = await account(sql, h.groupId)
        const first = await upload(sql, h, accountId)
        const second = await upload(sql, h, accountId)
        await preview(sql, h, first)
        const rechecked = await preview(sql, h, second)
        expect(rechecked.reviews!.map((review) => review.skip)).toEqual([null, null, null])
        expect(await save(sql, h, first)).toMatchObject({ savedCount: 3 })
        const before = await live(sql, accountId)
        // The second save was previewed before the first: the save's own review under the lock skips.
        expect(await save(sql, h, second)).toMatchObject({
          status: ImportStatus.COMMITTED,
          savedCount: 0,
          skippedCount: 3,
        })
        expect(await live(sql, accountId)).toEqual(before)
        const third = await upload(sql, h, accountId)
        const again = await preview(sql, h, third)
        expect(again.reviews!.map((review) => review.skip)).toEqual([
          `Already in this account`,
          `Already in this account`,
          `Already in this account`,
        ])
        expect(again.reviews!.map((review) => review.overridable)).toEqual([false, false, false])
      },
    )

    await t.step(
      "reviews a row against the account's live holdings and the file's earlier rows",
      async () => {
        const h = await team(sql)
        const accountId = await account(sql, h.groupId)
        const other = await account(sql, h.groupId)
        await position(sql, h, accountId, `VWRL`, `LSE`)
        await position(sql, h, accountId, `AAPL`, null)
        await position(sql, h, accountId, `BRK.B`, `NYSE`, true)
        await position(sql, h, other, `MSFT`, null)
        const text =
          `ticker,qty,exchange\nVWRL,1,LSE\nVWRL,1,XETRA\nAAPL,1,\nBRK.B,1,NYSE\nMSFT,1,\nMSFT,2,\nVWRL,3,LSE\n`
        const importId = await upload(sql, h, accountId, text)
        const checked = await preview(sql, h, importId, { ticker: 0, quantity: 1, exchange: 2 })
        expect(checked.reviews!.map((review) => review.skip)).toEqual([
          `Already in this account`, // held with the same exchange
          null, // the same ticker on another exchange
          `Already in this account`, // held with no exchange
          null, // a deleted position with the same key
          null, // another account's position
          `Listed twice in this file`,
          `Already in this account`, // held, and also a repeat: the account wins
        ])
        expect(checked.reviews!.map((review) => review.overridable)).toEqual(
          checked.reviews!.map(() => false),
        )
      },
    )

    await t.step("undo deletes only the batch's positions and leaves the others", async () => {
      const h = await team(sql)
      const accountId = await account(sql, h.groupId)
      const mine = await position(sql, h, accountId, `MSFT`, null)
      const importId = await upload(sql, h, accountId)
      await save(sql, h, importId)
      const [gone] = await sql<{ id: string }[]>`
        SELECT id FROM account_positions WHERE account_id = ${accountId} AND ticker = 'AAPL'
      `
      // A position of the batch deleted since is skipped, not an error.
      await sql`UPDATE account_positions SET deleted_at = CURRENT_TIMESTAMP WHERE id = ${gone.id}`
      const undone = await handlers(sql).undo(new ImportUndoCommand({ ...owner(h), importId }))
      expect(undone.status).toBe(ImportStatus.UNDONE)
      expect((await live(sql, accountId)).map((row) => row.ticker)).toEqual([`MSFT`])
      const rows = await sql<{ id: string; version: number; deletedAt: Date | null }[]>`
        SELECT id, version, deleted_at FROM account_positions WHERE account_id = ${accountId}
      `
      expect(rows).toHaveLength(4)
      expect(rows.find((row) => row.id === mine)).toMatchObject({ version: 1, deletedAt: null })
      expect(rows.filter((row) => row.deletedAt !== null && row.version === 2)).toHaveLength(2)
    })

    await t.step(
      "refuses an account of another household, a missing one, a wrong kind and an archived one",
      async () => {
        const h = await team(sql)
        const mine = await account(sql, h.groupId)
        const foreign = await account(sql, (await team(sql)).groupId)
        for (const accountId of [foreign, uuidV7()]) {
          expect(await refusal(upload(sql, h, accountId))).toMatchObject({ code: `ITEM_NOT_FOUND` })
        }
        for (
          const accountId of [
            await account(sql, h.groupId, AccountKind.BANK),
            await account(sql, h.groupId, AccountKind.INVESTMENT, { archived: true }),
          ]
        ) {
          const error = await refusal(upload(sql, h, accountId))
          expect(error).toBeInstanceOf(ImportError)
          expect(error).toMatchObject({
            code: `INVALID_REQUEST`,
            message: `Choose a live investment account`,
          })
        }
        expect(await refusal(upload(sql, h, mine, FILE, h.viewer))).toMatchObject({
          code: `ROLE_INSUFFICIENT`,
        })
      },
    )

    await t.step(
      "fails the save and writes nothing when the account is archived after the upload",
      async () => {
        const h = await team(sql)
        const accountId = await account(sql, h.groupId)
        const importId = await upload(sql, h, accountId)
        await sql`UPDATE accounts SET archived_at = CURRENT_TIMESTAMP WHERE id = ${accountId}`
        const done = await save(sql, h, importId)
        expect(done.status).toBe(ImportStatus.FAILED)
        expect(done.failure).toBe(`The account is no longer a live investment account`)
        expect(await live(sql, accountId)).toEqual([])
      },
    )

    await t.step(
      "fails the save and writes nothing when it would pass the account's cap",
      async () => {
        const h = await team(sql)
        const accountId = await account(sql, h.groupId)
        for (let index = 0; index < POSITION_MAX_PER_ACCOUNT - 1; index++) {
          await position(sql, h, accountId, `T${index}`, null)
        }
        const importId = await upload(sql, h, accountId)
        const done = await save(sql, h, importId)
        expect(done.status).toBe(ImportStatus.FAILED)
        expect(done.failure).toBe(`An account can hold at most 500 positions`)
        expect(await live(sql, accountId)).toHaveLength(POSITION_MAX_PER_ACCOUNT - 1)
      },
    )

    await t.step("takes a file that fills the account to exactly its cap", async () => {
      const h = await team(sql)
      const accountId = await account(sql, h.groupId)
      const rows = Array.from({ length: POSITION_MAX_PER_ACCOUNT }, (_, index) => `T${index},1`)
      const importId = await upload(sql, h, accountId, `ticker,qty\n${rows.join(`\n`)}\n`)
      const done = await save(sql, h, importId, { ticker: 0, quantity: 1 })
      expect(done).toMatchObject({ status: ImportStatus.COMMITTED, savedCount: 500 })
    })
  })
})
