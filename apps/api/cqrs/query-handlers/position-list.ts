import { PositionListQuery } from "@domain/positions"
import type { QueryHandler } from "@spy4x/platform/cqrs"
import { createPositionListHandler } from "../../features/positions/handlers.ts"
import { positionDependencies } from "../position-dependencies.ts"

export const positionListHandler: QueryHandler<PositionListQuery> = createPositionListHandler(
  positionDependencies,
)
