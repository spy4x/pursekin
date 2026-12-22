import { createTransferListCursor } from "@server/transfers/transfer-list-cursor.ts"
import { config } from "./config.ts"

/** Signs the paging cursors of a group's transfer list. */
export const transferListCursor = await createTransferListCursor(config.authCookieSecret)
