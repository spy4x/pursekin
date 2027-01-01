import { type } from "arktype"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { fieldErrors } from "@spy4x/validation"
import type { Actor } from "@domain/identity"
import {
  calendarDate,
  TransactionError,
  type TransactionKind,
  TransactionListQuery,
  type TransactionListResult,
} from "@domain/transactions"
import type { TransactionListCursor } from "@server/transactions/transaction-list-cursor.ts"
import { parseListLimit } from "../../services/list-limit.ts"
import { TransactionFeatureError } from "./errors.ts"

/** What listing entries needs from the app. */
export interface EntryListDependencies {
  list(query: TransactionListQuery): Promise<TransactionListResult>
  cursor: TransactionListCursor
}

/** The page size when a list names none. */
export const DEFAULT_ENTRY_LIST_LIMIT = 50

/**
 * The list's query string. An unknown parameter is refused rather than ignored, so a misspelt
 * filter (`?form=`) cannot quietly answer every entry.
 */
const entryListQuerySchema = type({
  "from?": calendarDate,
  "to?": calendarDate,
  "accountId?": UUID_PATTERN,
  "categoryId?": UUID_PATTERN,
  "kind?": type(`'1' | '2'`).pipe((kind) => Number(kind) as TransactionKind),
  "limit?": `string`,
  "cursor?": `string > 0`,
  "+": `reject`,
})

/**
 * One page of a group's entries, in the shape `GET /api/v1/groups/:groupId/entries` answers with.
 * The route and the `list_entries` tool both call it, so the two cannot drift apart.
 */
export async function listEntriesPage(
  { list, cursor }: EntryListDependencies,
  actor: Actor,
  groupId: string,
  parameters: Record<string, unknown>,
) {
  const query = entryListQuerySchema(parameters)
  if (query instanceof type.errors) {
    throw new TransactionError(`INVALID_REQUEST`, query.summary, fieldErrors(query))
  }
  const { limit, cursor: presented, ...filters } = query
  const after = presented ? await cursor.decode(presented, actor.userId, groupId) : undefined
  const result = await list(
    new TransactionListQuery({
      actor,
      groupId,
      filters,
      page: { limit: parseLimit(limit), after },
    }),
  )
  const nextCursor = result.nextPageKey
    ? await cursor.encode(actor.userId, groupId, result.nextPageKey)
    : null
  return { transactions: result.transactions, nextCursor }
}

function parseLimit(value: string | undefined): number {
  return parseListLimit(
    value,
    DEFAULT_ENTRY_LIST_LIMIT,
    () => new TransactionFeatureError(`INVALID_REQUEST`, `Entry list limit is invalid`),
  )
}
