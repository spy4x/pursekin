import type { CommandHandler, QueryHandler } from "@spy4x/platform/cqrs"
import {
  assertCanReadPositions,
  assertCanWritePositions,
  type HoldingPrice,
  PositionCreateCommand,
  PositionDeleteCommand,
  PositionListQuery,
  type PositionRepository,
  PositionUpdateCommand,
} from "@domain/positions"
import type { GroupRoleLookup } from "@domain/notes"

/** What the position handlers need: the positions, their holdings' prices and the actor's role. */
export interface PositionHandlerDependencies {
  positions: PositionRepository
  /** The stored prices of the holdings an account's live positions name, those with a price. */
  pricesOfAccount(groupId: string, accountId: string): Promise<HoldingPrice[]>
  groups: GroupRoleLookup
}

/**
 * The position handlers. Each one decides who may act before it touches a position: every member
 * reads, an editor or above writes, and a stranger is told the household does not exist. The
 * repository checks the role again inside the write's transaction, and the account's state with
 * it.
 */
export function createPositionCreateHandler(
  { positions, groups }: PositionHandlerDependencies,
): CommandHandler<PositionCreateCommand> {
  return async ({ data }) => {
    assertCanWritePositions(await groups.roleOf(data.groupId, data.actor.userId))
    return await positions.create(
      {
        groupId: data.groupId,
        accountId: data.accountId,
        id: data.id,
        ticker: data.ticker,
        exchange: data.exchange ?? null,
        quantity: data.quantity,
        currency: data.currency,
        averageCost: data.averageCost ?? null,
      },
      data.actor.userId,
    )
  }
}

export function createPositionUpdateHandler(
  { positions, groups }: PositionHandlerDependencies,
): CommandHandler<PositionUpdateCommand> {
  return async ({ data }) => {
    assertCanWritePositions(await groups.roleOf(data.groupId, data.actor.userId))
    const position = await positions.update(
      {
        groupId: data.groupId,
        id: data.id,
        ticker: data.ticker,
        exchange: data.exchange,
        quantity: data.quantity,
        currency: data.currency,
        averageCost: data.averageCost,
        expectedVersion: data.version,
      },
      data.actor.userId,
    )
    return { position }
  }
}

export function createPositionDeleteHandler(
  { positions, groups }: PositionHandlerDependencies,
): CommandHandler<PositionDeleteCommand> {
  return async ({ data }) => {
    assertCanWritePositions(await groups.roleOf(data.groupId, data.actor.userId))
    const position = await positions.delete(
      { groupId: data.groupId, id: data.id, expectedVersion: data.version },
      data.actor.userId,
    )
    return { position }
  }
}

/** Answers the account's live positions and the stored price of each holding they name. */
export function createPositionListHandler(
  { positions, pricesOfAccount, groups }: PositionHandlerDependencies,
): QueryHandler<PositionListQuery> {
  return async ({ data }) => {
    assertCanReadPositions(await groups.roleOf(data.groupId, data.actor.userId))
    return {
      positions: await positions.list(data.groupId, data.accountId),
      prices: await pricesOfAccount(data.groupId, data.accountId),
    }
  }
}
