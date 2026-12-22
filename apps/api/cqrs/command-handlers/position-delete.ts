import { PositionDeleteCommand } from "@domain/positions"
import type { CommandHandler } from "@spy4x/platform/cqrs"
import { createPositionDeleteHandler } from "../../features/positions/handlers.ts"
import { positionDependencies } from "../position-dependencies.ts"

export const positionDeleteHandler: CommandHandler<PositionDeleteCommand> =
  createPositionDeleteHandler(
    positionDependencies,
  )
