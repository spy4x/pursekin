import { PositionCreateCommand } from "@domain/positions"
import type { CommandHandler } from "@spy4x/platform/cqrs"
import { createPositionCreateHandler } from "../../features/positions/handlers.ts"
import { positionDependencies } from "../position-dependencies.ts"

export const positionCreateHandler: CommandHandler<PositionCreateCommand> =
  createPositionCreateHandler(
    positionDependencies,
  )
