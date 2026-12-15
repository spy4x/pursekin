import { TransferListQuery } from "@domain/transfers"
import type { QueryHandler } from "@spy4x/platform/cqrs"
import { createTransferListHandler } from "../../features/transfers/handlers.ts"
import { transferDependencies } from "../transfer-dependencies.ts"

export const transferListHandler: QueryHandler<TransferListQuery> = createTransferListHandler(
  transferDependencies,
)
