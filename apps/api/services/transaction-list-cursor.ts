import { createTransactionListCursor } from "@server/transactions/transaction-list-cursor.ts"
import { config } from "./config.ts"

/** Signs the paging cursors of a group's entry list. */
export const transactionListCursor = await createTransactionListCursor(config.authCookieSecret)
