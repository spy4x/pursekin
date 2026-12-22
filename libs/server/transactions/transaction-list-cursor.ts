import { createKeysetCursorCodec, KeysetCursorError } from "@spy4x/platform/keyset-cursor"
import {
  TransactionError,
  type TransactionListPageKey,
  transactionListPageKeySchema,
} from "@domain/transactions"

/** Signs and verifies the paging cursors of a group's entry list. */
export interface TransactionListCursor {
  encode(userId: number, groupId: string, pageKey: TransactionListPageKey): Promise<string>
  /** @throws {TransactionError} `INVALID_CURSOR` for every cursor it refuses. */
  decode(cursor: string, userId: number, groupId: string): Promise<TransactionListPageKey>
}

/**
 * The entry list's cursor: a keyset cursor under the purpose `transactions.list`, bound to the user
 * and the group, so a cursor copied to another account or another group is refused. It carries only
 * the last entry's date and id, never the filters: a cursor sent with other filters pages those
 * from the same point inside the same group. Every refusal is `TransactionError("INVALID_CURSOR")`.
 *
 * @throws {TokenError} When the cookie secret is shorter than 32 printable characters.
 */
export async function createTransactionListCursor(
  cookieSecret: string,
): Promise<TransactionListCursor> {
  const codec = await createKeysetCursorCodec({
    secret: cookieSecret,
    purpose: "transactions.list",
    scope: ["userId", "groupId"],
    pageKey: transactionListPageKeySchema,
  })
  return {
    encode: (userId, groupId, pageKey) => codec.encode(pageKey, { userId, groupId }),
    async decode(cursor, userId, groupId) {
      try {
        return await codec.decode(cursor, { userId, groupId })
      } catch (error) {
        if (error instanceof KeysetCursorError) {
          throw new TransactionError("INVALID_CURSOR", "Entry list cursor is invalid")
        }
        throw error
      }
    },
  }
}
