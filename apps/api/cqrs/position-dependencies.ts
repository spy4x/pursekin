import type { PositionHandlerDependencies } from "../features/positions/handlers.ts"
import { pricesOfAccount } from "@server/money/security-prices.ts"
import { db, sql } from "../services/db.ts"

/**
 * What the position handlers run on: the positions table, the stored prices of their holdings and
 * the actor's role read from the group's membership in Postgres (never from a cache, since it
 * decides who may write).
 */
export const positionDependencies: PositionHandlerDependencies = {
  positions: db.position,
  pricesOfAccount: (groupId, accountId) => pricesOfAccount(sql, groupId, accountId),
  groups: {
    roleOf: async (groupId, userId) => (await db.group.getForMember(groupId, userId))?.role ?? null,
  },
}
