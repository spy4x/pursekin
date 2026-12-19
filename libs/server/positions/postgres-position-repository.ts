import type postgres from "postgres"
import { AccountKind } from "@domain/accounts"
import {
  assertCanWritePositions,
  assertPositionRoom,
  normalizeQuantity,
  type Position,
  POSITION_EVENTS,
  type PositionCreateInput,
  type PositionDeleteInput,
  PositionError,
  type PositionFields,
  type PositionRepository,
  type PositionUpdateInput,
  PositionVersionConflictError,
  type PositionWriteResult,
} from "@domain/positions"
import {
  GroupNotActiveError,
  lockActorRole,
  recordGroupChange,
} from "@server/groups/group-change-log.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { asPool } from "../db/as-pool.ts"

/** A row as postgres.js reads it: the BIGINT cost comes as decimal text. */
interface PositionRow extends postgres.Row, Omit<Position, "averageCost"> {
  averageCost: string | null
}

/** Postgres's code for a violated unique index: the holding is already there. */
const UNIQUE_VIOLATION = "23505"

/** Answers a group deleted since the handler's check as a missing group; the write rolls back. */
async function asPositionError<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof GroupNotActiveError) {
      throw new PositionError("GROUP_NOT_FOUND", "Group not found")
    }
    if (
      typeof error === "object" && error !== null &&
      (error as { code?: string }).code === UNIQUE_VIOLATION &&
      String((error as { constraint_name?: string }).constraint_name).includes("holding")
    ) {
      throw new PositionError(
        "POSITION_DUPLICATE",
        "The account already holds this ticker on this exchange",
      )
    }
    throw error
  }
}

/** Checks, in the write's own transaction, that the actor may still change the positions. */
async function assertWriterNow(
  transaction: postgres.TransactionSql,
  groupId: string,
  actorId: number,
): Promise<void> {
  assertCanWritePositions(await asPositionError(() => lockActorRole(transaction, groupId, actorId)))
}

/**
 * Locks the account row (`FOR SHARE`, so a concurrent delete or archive waits for this write) and
 * throws `POSITION_ACCOUNT_INVALID` unless it is a live, unarchived investment account of the
 * group. One answer for a missing, foreign, deleted, archived or wrong-kind account, so another
 * household's account id reveals nothing.
 */
async function assertAccountOpen(
  transaction: postgres.TransactionSql,
  groupId: string,
  accountId: string,
): Promise<void> {
  const [account] = await transaction<
    { kind: number; archivedAt: Date | null; deletedAt: Date | null }[]
  >`
    SELECT kind, archived_at, deleted_at FROM accounts
    WHERE id = ${accountId} AND group_id = ${groupId} FOR SHARE
  `
  if (
    !account || account.kind !== AccountKind.INVESTMENT || account.archivedAt || account.deletedAt
  ) {
    throw new PositionError(
      "POSITION_ACCOUNT_INVALID",
      "Positions can only be held in a live investment account",
    )
  }
}

/**
 * Positions in Postgres. Every write runs in one transaction that checks the actor's role on the
 * locked membership row (`lockActorRole`) and the account's state on its locked row, then records
 * the change on the group (`recordGroupChange`): the group's sequence moves and an outbox row
 * becomes every member's live hint. Every statement names the group, so another household's
 * position id matches no row and answers `POSITION_NOT_FOUND`.
 *
 * An account holds at most `POSITION_MAX_PER_ACCOUNT` live positions. A create counts them after
 * its insert, in the same transaction: the group row `lockActorRole` locks makes a second write of
 * the same household wait for this one to commit, then count it.
 */
export class PostgresPositionRepository implements PositionRepository {
  private readonly sql: postgres.Sql

  /** Takes the pool or a transaction handle; see {@link asPool}. */
  constructor(sql: postgres.Sql | postgres.TransactionSql) {
    this.sql = asPool(sql)
  }

  async list(groupId: string, accountId: string): Promise<Position[]> {
    const rows = await this.sql<PositionRow[]>`
      SELECT ${this.columns()} FROM account_positions
      WHERE group_id = ${groupId} AND account_id = ${accountId} AND deleted_at IS NULL
      ORDER BY created_at, id
    `
    return rows.map(toPosition)
  }

  async create(input: PositionCreateInput, actorId: number): Promise<PositionWriteResult> {
    return await this.sql.begin(async (transaction: postgres.TransactionSql) => {
      const repository = new PostgresPositionRepository(transaction)
      await assertWriterNow(transaction, input.groupId, actorId)
      await assertAccountOpen(transaction, input.groupId, input.accountId)
      // The id is the primary key, so a retry of this request inserts nothing.
      const inserted = (
        await asPositionError(() =>
          transaction<{ id: string }[]>`
            INSERT INTO account_positions (
              id, group_id, account_id, ticker, exchange, quantity, currency, average_cost,
              change_sequence, created_by_user_id, updated_by_user_id
            ) VALUES (
              ${input.id}, ${input.groupId}, ${input.accountId}, ${input.ticker},
              ${input.exchange}, ${input.quantity}::numeric, ${input.currency},
              ${input.averageCost}, 1, ${actorId}, ${actorId}
            )
            ON CONFLICT (id) DO NOTHING
            RETURNING id
          `
        )
      )[0]
      if (inserted) {
        const [{ count }] = await transaction<{ count: number }[]>`
          SELECT count(*)::int AS count FROM account_positions
          WHERE account_id = ${input.accountId} AND deleted_at IS NULL
        `
        assertPositionRoom(count)
        return {
          position: await repository.stamp(input, actorId, POSITION_EVENTS.created),
          created: true,
        }
      }
      // A retry of a create that landed answers its position; any other use of the id is refused.
      const existing = await repository.find(input.groupId, input.id)
      if (
        existing && existing.deletedAt === null && existing.createdByUserId === actorId &&
        existing.accountId === input.accountId && existing.ticker === input.ticker &&
        existing.exchange === input.exchange &&
        existing.quantity === normalizeQuantity(input.quantity) &&
        existing.currency === input.currency && existing.averageCost === input.averageCost
      ) {
        return { position: existing, created: false }
      }
      throw new PositionError("ID_ALREADY_EXISTS", "Position id is already in use")
    })
  }

  async update(input: PositionUpdateInput, actorId: number): Promise<Position> {
    return await this.sql.begin(async (transaction: postgres.TransactionSql) => {
      const repository = new PostgresPositionRepository(transaction)
      await assertWriterNow(transaction, input.groupId, actorId)
      const current = await repository.find(input.groupId, input.id)
      if (!current || current.deletedAt !== null) {
        throw new PositionError("POSITION_NOT_FOUND", "Position not found")
      }
      await assertAccountOpen(transaction, input.groupId, current.accountId)
      const [row] = await asPositionError(() =>
        transaction`
          UPDATE account_positions
          SET ticker = ${input.ticker},
              exchange = ${input.exchange},
              quantity = ${input.quantity}::numeric,
              currency = ${input.currency},
              average_cost = ${input.averageCost},
              version = version + 1,
              updated_by_user_id = ${actorId},
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ${input.id} AND group_id = ${input.groupId} AND deleted_at IS NULL
            AND version = ${input.expectedVersion}
          RETURNING id
        `
      )
      if (!row) throw new PositionVersionConflictError(current.version)
      return await repository.stamp(input, actorId, POSITION_EVENTS.updated)
    })
  }

  async delete(input: PositionDeleteInput, actorId: number): Promise<Position> {
    return await this.sql.begin(async (transaction: postgres.TransactionSql) => {
      const repository = new PostgresPositionRepository(transaction)
      await assertWriterNow(transaction, input.groupId, actorId)
      const [row] = await transaction`
        UPDATE account_positions
        SET deleted_at = CURRENT_TIMESTAMP,
            version = version + 1,
            updated_by_user_id = ${actorId},
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ${input.id} AND group_id = ${input.groupId} AND deleted_at IS NULL
          AND version = ${input.expectedVersion}
        RETURNING id
      `
      if (!row) {
        const current = await repository.find(input.groupId, input.id)
        if (!current || current.deletedAt !== null) {
          throw new PositionError("POSITION_NOT_FOUND", "Position not found")
        }
        throw new PositionVersionConflictError(current.version)
      }
      return await repository.stamp(input, actorId, POSITION_EVENTS.deleted)
    })
  }

  private async find(groupId: string, id: string): Promise<Position | null> {
    const row = (
      await this.sql<PositionRow[]>`
        SELECT ${this.columns()} FROM account_positions WHERE id = ${id} AND group_id = ${groupId}
      `
    )[0]
    return row ? toPosition(row) : null
  }

  /**
   * Records the change of a position written in this transaction on its group, stores the
   * sequence on the position and returns the position as it now reads.
   */
  private async stamp(
    input: { groupId: string; id: string },
    actorId: number,
    eventKind: string,
  ): Promise<Position> {
    const sequence = await asPositionError(() =>
      recordGroupChange(
        this.sql as unknown as postgres.TransactionSql,
        input.groupId,
        actorId,
        eventKind,
      )
    )
    const row = (
      await this.sql<PositionRow[]>`
        UPDATE account_positions SET change_sequence = ${sequence}::bigint
        WHERE id = ${input.id} AND group_id = ${input.groupId}
        RETURNING ${this.columns()}
      `
    )[0]
    if (!row) throw new Error(`Position ${input.id} vanished while its change was being recorded`)
    return toPosition(row)
  }

  private columns() {
    return this.sql`
      id,
      group_id,
      account_id,
      ticker,
      exchange,
      quantity::text AS quantity,
      currency,
      average_cost::text AS average_cost,
      version,
      change_sequence::text AS change_sequence,
      created_by_user_id,
      updated_by_user_id,
      created_at,
      updated_at,
      deleted_at
    `
  }
}

/** What {@link insertPositionRows} and {@link deletePositionRows} write, in a caller's transaction. */
export interface PositionRowsInput {
  groupId: string
  actorId: number
  /** The sequence of the change the caller recorded for this write; the positions are stamped. */
  changeSequence: string
}

/** Rows one statement writes: well under Postgres's 65,535 parameters at eleven columns a row. */
const POSITION_ROWS_BATCH = 500

/**
 * Many creates at once, for a caller that has locked the group, checked the actor's role and the
 * account (an import): the positions of `accountId`, stamped with the caller's one change. Counts
 * against no cap and takes no duplicate: the caller checks both. Returns the new ids.
 */
export async function insertPositionRows(
  transaction: postgres.TransactionSql,
  input: PositionRowsInput,
  accountId: string,
  positions: readonly PositionFields[],
): Promise<string[]> {
  const rows = positions.map((position) => ({
    id: uuidV7(),
    group_id: input.groupId,
    account_id: accountId,
    ticker: position.ticker,
    exchange: position.exchange,
    quantity: position.quantity,
    currency: position.currency,
    average_cost: position.averageCost,
    change_sequence: input.changeSequence,
    created_by_user_id: input.actorId,
    updated_by_user_id: input.actorId,
  }))
  for (let start = 0; start < rows.length; start += POSITION_ROWS_BATCH) {
    await transaction`
      INSERT INTO account_positions ${transaction(rows.slice(start, start + POSITION_ROWS_BATCH))}
    `
  }
  return rows.map((row) => row.id)
}

/**
 * Many deletes at once, as {@link PostgresPositionRepository.delete} does one: each live position
 * of `ids` in the group is soft deleted with its version grown by one, stamped with the caller's
 * change. A position already deleted is skipped; no version is checked, so one edited since goes
 * too. Returns how many went.
 */
export async function deletePositionRows(
  transaction: postgres.TransactionSql,
  input: PositionRowsInput,
  ids: readonly string[],
): Promise<number> {
  let deleted = 0
  for (let start = 0; start < ids.length; start += POSITION_ROWS_BATCH) {
    const gone = await transaction<{ id: string }[]>`
      UPDATE account_positions
      SET deleted_at = CURRENT_TIMESTAMP,
          version = version + 1,
          updated_by_user_id = ${input.actorId},
          updated_at = CURRENT_TIMESTAMP,
          change_sequence = ${input.changeSequence}::bigint
      WHERE group_id = ${input.groupId} AND deleted_at IS NULL
        AND id IN ${transaction(ids.slice(start, start + POSITION_ROWS_BATCH))}
      RETURNING id
    `
    deleted += gone.length
  }
  return deleted
}

function toPosition(row: PositionRow): Position {
  const averageCost = row.averageCost === null ? null : Number(row.averageCost)
  if (averageCost !== null && !Number.isSafeInteger(averageCost)) {
    throw new RangeError(`Average cost ${row.averageCost} is outside the safe-integer range`)
  }
  return {
    id: row.id,
    groupId: row.groupId,
    accountId: row.accountId,
    ticker: row.ticker,
    exchange: row.exchange,
    quantity: normalizeQuantity(row.quantity),
    currency: row.currency,
    averageCost,
    version: row.version,
    changeSequence: row.changeSequence,
    createdByUserId: row.createdByUserId,
    updatedByUserId: row.updatedByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
  }
}
