import {
  assertPositionRoom,
  type HoldingPrice,
  normalizeQuantity,
  type Position,
  type PositionCreateInput,
  type PositionDeleteInput,
  PositionError,
  type PositionRepository,
  type PositionUpdateInput,
  PositionVersionConflictError,
  type PositionWriteResult,
} from "@domain/positions"

/**
 * Positions in memory, with the Postgres repository's rules: a create names an account in
 * {@link openAccounts} (a live, unarchived investment account of the group, which the SQL checks
 * itself), a retried create answers the position it made, an account holds each ticker on an
 * exchange once and at most `POSITION_MAX_PER_ACCOUNT` live positions, a write at another version
 * is refused with the current one, and a delete keeps the row with `deletedAt` set.
 */
export class MemoryPositionRepository implements PositionRepository {
  readonly positions = new Map<string, Position>()
  /** The ids of the accounts that may take a position. */
  readonly openAccounts = new Set<string>()
  /** Every stored price, of every household's holdings, as `security_prices` holds them. */
  readonly prices: HoldingPrice[] = []
  writes = 0
  #sequence = 1

  /** The stored prices of the holdings the account's live positions name, and no others. */
  pricesOfAccount(groupId: string, accountId: string): Promise<HoldingPrice[]> {
    const held = new Set(
      this.#live(accountId).filter((position) => position.groupId === groupId)
        .map((position) => `${position.ticker}:${position.exchange ?? ""}`),
    )
    return Promise.resolve(
      this.prices.filter((price) => held.has(`${price.ticker}:${price.exchange}`)),
    )
  }

  list(groupId: string, accountId: string): Promise<Position[]> {
    return Promise.resolve(
      this.#live(accountId).filter((position) => position.groupId === groupId),
    )
  }

  create(input: PositionCreateInput, actorId: number): Promise<PositionWriteResult> {
    if (!this.openAccounts.has(input.accountId)) throw accountInvalid()
    const existing = this.positions.get(input.id)
    if (existing) {
      const { groupId: _groupId, id: _id, ...fields } = input
      const same = existing.groupId === input.groupId && existing.deletedAt === null &&
        existing.createdByUserId === actorId &&
        Object.entries(fields).every(([key, value]) =>
          existing[key as keyof Position] ===
            (key === "quantity" ? normalizeQuantity(value as string) : value)
        )
      if (same) return Promise.resolve({ position: existing, created: false })
      throw new PositionError("ID_ALREADY_EXISTS", "taken")
    }
    this.#assertFree(input.accountId, input.ticker, input.exchange)
    assertPositionRoom(this.#live(input.accountId).length + 1)
    const at = new Date("2026-12-18T10:00:00.000Z")
    const position: Position = {
      ...input,
      version: 1,
      changeSequence: String(this.#sequence++),
      createdByUserId: actorId,
      updatedByUserId: actorId,
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
    }
    this.positions.set(position.id, position)
    this.writes++
    return Promise.resolve({ position, created: true })
  }

  update(input: PositionUpdateInput, actorId: number): Promise<Position> {
    const { expectedVersion, ...fields } = input
    const current = this.positions.get(input.id)
    if (current && current.groupId === input.groupId && current.deletedAt === null) {
      if (!this.openAccounts.has(current.accountId)) throw accountInvalid()
      this.#assertFree(current.accountId, input.ticker, input.exchange, current.id)
    }
    return Promise.resolve(this.#write(input.groupId, input.id, expectedVersion, actorId, fields))
  }

  delete(input: PositionDeleteInput, actorId: number): Promise<Position> {
    return Promise.resolve(
      this.#write(input.groupId, input.id, input.expectedVersion, actorId, {
        deletedAt: new Date("2026-12-18T11:00:00.000Z"),
      }),
    )
  }

  #live(accountId: string): Position[] {
    return [...this.positions.values()].filter((position) =>
      position.accountId === accountId && position.deletedAt === null
    )
  }

  #assertFree(accountId: string, ticker: string, exchange: string | null, except?: string): void {
    const taken = this.#live(accountId).some((position) =>
      position.id !== except && position.ticker === ticker &&
      (position.exchange ?? "") === (exchange ?? "")
    )
    if (taken) throw new PositionError("POSITION_DUPLICATE", "duplicate")
  }

  #write(
    groupId: string,
    id: string,
    expectedVersion: number,
    actorId: number,
    change: Partial<Position>,
  ): Position {
    const position = this.positions.get(id)
    if (!position || position.groupId !== groupId || position.deletedAt !== null) {
      throw new PositionError("POSITION_NOT_FOUND", "gone")
    }
    if (position.version !== expectedVersion) {
      throw new PositionVersionConflictError(position.version)
    }
    const next: Position = {
      ...position,
      ...change,
      version: position.version + 1,
      changeSequence: String(this.#sequence++),
      updatedByUserId: actorId,
    }
    this.positions.set(id, next)
    this.writes++
    return next
  }
}

function accountInvalid(): PositionError {
  return new PositionError("POSITION_ACCOUNT_INVALID", "not an open investment account")
}
