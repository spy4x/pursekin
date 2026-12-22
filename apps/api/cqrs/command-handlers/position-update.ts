import { PositionUpdateCommand } from "@domain/positions"
import type { CommandHandler } from "@spy4x/platform/cqrs"
import { createPositionUpdateHandler } from "../../features/positions/handlers.ts"
import { positionDependencies } from "../position-dependencies.ts"

export const positionUpdateHandler: CommandHandler<PositionUpdateCommand> =
  createPositionUpdateHandler(
    positionDependencies,
  )
