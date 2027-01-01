/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import { GroupExportCommand, GroupImportError } from "@domain/groups"
import { UserMFAStatus } from "@domain/identity"
import { POSITION_MAX_PER_ACCOUNT } from "@domain/positions"
import { PostgresAccountRepository } from "@server/accounts/postgres-account-repository.ts"
import { PostgresGroupPorter } from "@server/groups/postgres-group-porter.ts"
import { PostgresGroupRepository } from "@server/groups/postgres-group-repository.ts"
import { PostgresPositionRepository } from "@server/positions/postgres-position-repository.ts"
import { SecondFactorStatus } from "@spy4x/server/sign-in"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { unzipSync } from "fflate"
import { createGroupExportHandler } from "../../apps/api/features/groups/files.ts"
import { PORTABLE_AGGREGATES } from "../../apps/api/services/db-base.ts"
import { insertUser, withSchema } from "./group-team.ts"

/**
 * The positions of a household's export file against a real Postgres: the round trip under new
 * account ids, what stays behind, and the files an import refuses. Needs `DB_*`
 * (`test:integration:throwaway`); it fails when they are missing.
 */

const NO_CAP = { maxNotes: null }

type File = { aggregates: Record<string, Record<string, unknown>[]> }

/** A household with two investment accounts holding positions, and what must stay behind. */
async function seed(sql: postgres.Sql) {
  const owner = await insertUser(sql)
  const groupId = uuidV7()
  await new PostgresGroupRepository(sql).create({
    id: groupId,
    name: `Family`,
    description: ``,
    color: `#15803d`,
    emoji: `🏡`,
  }, owner)
  const accounts = new PostgresAccountRepository(sql)
  const positions = new PostgresPositionRepository(sql)
  const open = async (name: string) => {
    const id = uuidV7()
    await accounts.create({
      groupId,
      id,
      name,
      kind: AccountKind.INVESTMENT,
      currency: `USD`,
      startingBalance: 0,
      aliases: [],
      allowance: null,
    }, owner)
    return id
  }
  const hold = async (
    accountId: string,
    ticker: string,
    exchange: string | null,
    quantity: string,
    averageCost: number | null,
  ) => {
    const id = uuidV7()
    await positions.create(
      { groupId, id, accountId, ticker, exchange, quantity, currency: `USD`, averageCost },
      owner,
    )
    return id
  }
  const broker = await open(`Broker`)
  const old = await open(`Old broker`)
  await hold(broker, `VWRL`, `LSE`, `12.12345678`, 9950)
  await hold(broker, `BTC`, null, `0.5`, null)
  const sold = await hold(broker, `SOLD`, null, `1`, null)
  await positions.delete({ groupId, id: sold, expectedVersion: 1 }, owner)
  await hold(old, `GONE`, null, `3`, 100)
  await accounts.delete({ groupId, id: old, expectedVersion: 1 }, owner)
  return { owner, groupId }
}

async function download(sql: postgres.Sql, groupId: string, userId: number, format?: `csv`) {
  const groups = new PostgresGroupRepository(sql)
  const handler = createGroupExportHandler({
    roleOf: async (id, user) => (await groups.getForMember(id, user))?.role ?? null,
    porter: new PostgresGroupPorter(sql, PORTABLE_AGGREGATES),
    newGroupAllowances: () => NO_CAP,
    freeGroupCap: () => Promise.reject(new Error(`Not used`)),
  })
  const file = await handler(
    new GroupExportCommand({
      actor: {
        userId,
        userMfa: UserMFAStatus.NOT_CONFIGURED,
        sessionSecondFactor: SecondFactorStatus.NotRequired,
      },
      groupId,
      requestId: `req-export`,
      format,
    }),
  )
  const pieces: BlobPart[] = []
  for await (const piece of file.chunks) pieces.push(piece as BlobPart)
  return new Uint8Array(await new Blob(pieces).arrayBuffer())
}

async function exportAs(sql: postgres.Sql, groupId: string, userId: number): Promise<File> {
  return JSON.parse(new TextDecoder().decode(await download(sql, groupId, userId)))
}

/** A group's live positions with their account's name, as a person would compare two groups. */
function held(sql: postgres.Sql, groupId: string) {
  return sql`
    SELECT accounts.name AS account, accounts.group_id = ${groupId} AS own, positions.ticker,
      positions.exchange, positions.quantity::text AS quantity, positions.currency,
      positions.average_cost::text AS average_cost, positions.version
    FROM account_positions AS positions
    JOIN accounts ON accounts.group_id = positions.group_id AND accounts.id = positions.account_id
    WHERE positions.group_id = ${groupId} AND positions.deleted_at IS NULL
    ORDER BY accounts.name, positions.ticker
  `
}

const importOf = (sql: postgres.Sql, file: unknown, importer: number) =>
  new PostgresGroupPorter(sql, PORTABLE_AGGREGATES).importGroup(
    { file: file as Record<string, unknown>, name: null },
    importer,
    NO_CAP,
  )

Deno.test(`an export imported by another person gives the same positions on the new accounts; deleted ones stay behind`, async () => {
  await withSchema(async (sql) => {
    const source = await seed(sql)
    const file = await exportAs(sql, source.groupId, source.owner)
    expect(file.aggregates.positions.map((position) => position.ticker).sort()).toEqual([
      `BTC`,
      `VWRL`,
    ])
    expect(file.aggregates.positions.find((position) => position.ticker === `VWRL`)).toMatchObject({
      exchange: `LSE`,
      quantity: `12.12345678`,
      averageCost: 9950,
    })
    const btc = file.aggregates.positions.find((position) => position.ticker === `BTC`)
    expect(btc).toMatchObject({ exchange: null, quantity: `0.5`, averageCost: null })

    const importer = await insertUser(sql)
    const result = await importOf(sql, file, importer)
    expect(result.parts.find((part) => part.kind === `positions`)).toMatchObject({
      count: 2,
      one: `position`,
      other: `positions`,
    })
    const copy = result.group.id
    const kept = await held(sql, copy)
    expect(kept).toEqual(
      await held(sql, source.groupId).then((rows) =>
        rows.filter((row) => row.account === `Broker`).map((row) => ({ ...row, own: true }))
      ),
    )
    expect(kept.map(({ account, ticker, exchange, quantity, averageCost }) => [
      account,
      ticker,
      exchange,
      quantity,
      averageCost,
    ])).toEqual([
      [`Broker`, `BTC`, null, `0.50000000`, null],
      [`Broker`, `VWRL`, `LSE`, `12.12345678`, `9950`],
    ])
    const [{ stray }] = await sql<{ stray: number }[]>`
      SELECT count(*)::int AS stray FROM account_positions
      WHERE group_id = ${copy} AND id::text = ANY(${
      file.aggregates.positions.map((p) => p.id as string)
    })
    `
    expect(stray).toBe(0)
  })
})

Deno.test(`a file without a positions key, as written before positions were exported, imports`, async () => {
  await withSchema(async (sql) => {
    const source = await seed(sql)
    const file = await exportAs(sql, source.groupId, source.owner)
    const { positions: _, ...older } = file.aggregates
    const result = await importOf(sql, { ...file, aggregates: older }, await insertUser(sql))
    expect(await held(sql, result.group.id)).toEqual([])
  })
})

Deno.test(`an import refuses a position that is bad, a holding twice, an account past its cap, or an account the file lacks, and writes nothing`, async () => {
  await withSchema(async (sql) => {
    const source = await seed(sql)
    const file = await exportAs(sql, source.groupId, source.owner)
    const [vwrl] = file.aggregates.positions
    const importer = await insertUser(sql)
    const groupsBefore = async () =>
      (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM groups`)[0].n +
      (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM accounts`)[0].n +
      (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM account_positions`)[0].n
    const before = await groupsBefore()
    const refusedWith = async (positions: unknown) => {
      const refused = await importOf(
        sql,
        { ...file, aggregates: { ...file.aggregates, positions } },
        importer,
      ).then(() => null, (error) => error)
      expect(refused).toBeInstanceOf(GroupImportError)
      expect(await groupsBefore()).toBe(before)
      return (refused as GroupImportError).problems.map((problem) =>
        problem.kind === `invalid` && [problem.where, problem.place, problem.issue?.code]
      )
    }

    expect(await refusedWith([{ ...vwrl, quantity: `0` }])).toEqual([
      [`Position 1`, { part: `positions`, index: 1 }, `predicate`],
    ])
    expect(await refusedWith([{ ...vwrl, version: 1 }])).toHaveLength(1)
    expect(await refusedWith([vwrl, { ...vwrl, id: uuidV7() }])).toEqual([
      [`Position 2`, { part: `positions`, index: 2 }, `duplicatePosition`],
    ])
    const many = Array.from({ length: POSITION_MAX_PER_ACCOUNT + 1 }, (_, index) => ({
      ...vwrl,
      id: uuidV7(),
      ticker: `T${index}`,
    }))
    expect(await refusedWith(many)).toEqual([
      [
        `Position ${POSITION_MAX_PER_ACCOUNT + 1}`,
        { part: `positions`, index: POSITION_MAX_PER_ACCOUNT + 1 },
        `tooManyPositions`,
      ],
    ])
    // The account is found only when the accounts are written, so the import fails halfway.
    expect(await refusedWith([{ ...vwrl, accountId: uuidV7() }])).toEqual([
      [`Position 1`, { part: `positions`, index: 1 }, `notFound`],
    ])
    expect(await refusedWith({ vwrl })).toHaveLength(1)
  })
})

Deno.test(`positions.csv lists the live positions with their account's name and the cost as an amount`, async () => {
  await withSchema(async (sql) => {
    const source = await seed(sql)
    const zip = unzipSync(await download(sql, source.groupId, source.owner, `csv`))
    const text = new TextDecoder().decode(zip[`positions.csv`]).replace(/^\uFEFF/, ``)
    expect(text.trim().split(/\r?\n/).sort()).toEqual([
      `Account,Ticker,Exchange,Quantity,Currency,Average cost`,
      `Broker,BTC,,0.5,USD,`,
      `Broker,VWRL,LSE,12.12345678,USD,99.50`,
    ].sort())
  })
})
