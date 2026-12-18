import type { PositionHandlerDependencies } from "../features/positions/handlers.ts"
import { db } from "../services/db.ts"

/**
 * What the position handlers run on: the positions table and the actor's role read from the
 * group's membership in Postgres (never from a cache, since it decides who may write).
 */
export const positionDependencies: PositionHandlerDependencies = {
  positions: db.position,
  groups: {
    roleOf: async (groupId, userId) => (await db.group.getForMember(groupId, userId))?.role ?? null,
  },
}
