import { createListCursor } from "@server/cursors/list-cursor.ts"
import {
  TransferError,
  type TransferListPageKey,
  transferListPageKeySchema,
} from "@domain/transfers"

/** Signs and verifies the paging cursors of a group's transfer list. */
export interface TransferListCursor {
  encode(userId: number, groupId: string, pageKey: TransferListPageKey): Promise<string>
  /** @throws {TransferError} `INVALID_CURSOR` for every cursor it refuses. */
  decode(cursor: string, userId: number, groupId: string): Promise<TransferListPageKey>
}

/**
 * The transfer list's cursor: a keyset cursor under the purpose `transfers.list`, bound to the
 * user and the group, so a cursor copied to another account or another group is refused. It
 * carries only the last transfer's date and id, never the filters: a cursor sent with other
 * filters pages those from the same point inside the same group. Every refusal is
 * `TransferError("INVALID_CURSOR")`.
 *
 * @throws {TokenError} When the cookie secret is shorter than 32 printable characters.
 */
export async function createTransferListCursor(cookieSecret: string): Promise<TransferListCursor> {
  const codec = await createListCursor({
    secret: cookieSecret,
    purpose: "transfers.list",
    scope: ["userId", "groupId"],
    pageKey: transferListPageKeySchema,
    invalid: () => new TransferError("INVALID_CURSOR", "Transfer list cursor is invalid"),
  })
  return {
    encode: (userId, groupId, pageKey) => codec.encode(pageKey, { userId, groupId }),
    decode: (cursor, userId, groupId) => codec.decode(cursor, { userId, groupId }),
  }
}
