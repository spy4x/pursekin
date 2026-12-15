import { TransactionListQuery } from "@domain/transactions"
import type { QueryHandler } from "@spy4x/platform/cqrs"
import { createTransactionListHandler } from "../../features/transactions/handlers.ts"
import { transactionDependencies } from "../transaction-dependencies.ts"

export const transactionListHandler: QueryHandler<TransactionListQuery> =
  createTransactionListHandler(transactionDependencies)
