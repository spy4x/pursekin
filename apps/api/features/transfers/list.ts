import { type } from "arktype"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { fieldErrors } from "@spy4x/validation"
import type { Actor } from "@domain/identity"
import { calendarDate } from "@domain/transactions"
import { TransferError, TransferListQuery, type TransferListResult } from "@domain/transfers"
import type { TransferListCursor } from "@server/transfers/transfer-list-cursor.ts"
import { parseListLimit } from "../../services/list-limit.ts"

/** What listing transfers needs from the app. */
export interface TransferListDependencies {
  list(query: TransferListQuery): Promise<TransferListResult>
  cursor: TransferListCursor
}

/** The page size when a list names none. */
export const DEFAULT_TRANSFER_LIST_LIMIT = 50

/**
 * The list's query string. An unknown parameter is refused rather than ignored, so a misspelt
 * filter (`?form=`) cannot quietly answer every transfer.
 */
const transferListQuerySchema = type({
  "from?": calendarDate,
  "to?": calendarDate,
  "accountId?": UUID_PATTERN,
  "limit?": `string`,
  "cursor?": `string > 0`,
  "+": `reject`,
})

/**
 * One page of a group's transfers, in the shape `GET /api/v1/groups/:groupId/transfers` answers
 * with. The route and the `list_transfers` tool both call it, so the two cannot drift apart.
 */
export async function listTransfersPage(
  { list, cursor }: TransferListDependencies,
  actor: Actor,
  groupId: string,
  parameters: Record<string, unknown>,
) {
  const query = transferListQuerySchema(parameters)
  if (query instanceof type.errors) {
    throw new TransferError(`INVALID_REQUEST`, query.summary, fieldErrors(query))
  }
  const { limit, cursor: presented, ...filters } = query
  const after = presented ? await cursor.decode(presented, actor.userId, groupId) : undefined
  const result = await list(
    new TransferListQuery({
      actor,
      groupId,
      filters,
      page: { limit: parseLimit(limit), after },
    }),
  )
  const nextCursor = result.nextPageKey
    ? await cursor.encode(actor.userId, groupId, result.nextPageKey)
    : null
  return { transfers: result.transfers, nextCursor }
}

function parseLimit(value: string | undefined): number {
  return parseListLimit(
    value,
    DEFAULT_TRANSFER_LIST_LIMIT,
    () => new TransferError(`INVALID_REQUEST`, `Transfer list limit is invalid`),
  )
}
