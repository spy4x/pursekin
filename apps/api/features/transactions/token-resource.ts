/**
 * The entries' part of the personal-token API (`/api/v1`, docs/token-api.md), read-only:
 *
 * - `GET /groups/:groupId/entries` lists a page of the group's live entries, newest date first:
 *   `?from&to&accountId&categoryId&kind&limit=1..100&cursor=…`.
 * - `GET /groups/:groupId/entries/:entryId` reads one live entry.
 *
 * Each entry carries only its own amounts (`amount` in `currency`, `accountAmount` in its
 * account's currency, the `converted` flag): no route answers a rate or a converted total.
 *
 * @module
 */

import { type } from "arktype"
import { Hono } from "hono"
import type { Context } from "hono"
import { isUuid, UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { fieldErrors } from "@spy4x/validation"
import {
  calendarDate,
  TransactionError,
  TransactionGetQuery,
  type TransactionKind,
  TransactionListQuery,
} from "@domain/transactions"
import type { TransactionListCursor } from "@server/transactions/transaction-list-cursor.ts"
import type { APIContext } from "../../_types.ts"
import { type MessageConstructor, TokenNeed } from "../../cqrs/token-scope.ts"
import {
  tokenActorOf,
  type TokenApiContext,
  type TokenApiResource,
} from "../../routes/token-api.ts"
import { parseListLimit } from "../../services/list-limit.ts"
import { transactionErrorResponse, TransactionFeatureError } from "./errors.ts"

/** The page size when a list names none. */
export const DEFAULT_ENTRY_LIST_LIMIT = 50

/** The entry messages a token may send: reads, with any token. */
export const TRANSACTION_TOKEN_MESSAGES: ReadonlyMap<MessageConstructor, TokenNeed> = new Map<
  MessageConstructor,
  TokenNeed
>([
  [TransactionListQuery, TokenNeed.READ],
  [TransactionGetQuery, TokenNeed.READ],
])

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

/** The entries' token resource, signing list pages with `cursor`. */
export function createTransactionsTokenResource(cursor: TransactionListCursor): TokenApiResource {
  return {
    messages: TRANSACTION_TOKEN_MESSAGES,
    // The entry answers read only `requestId`, which both contexts carry.
    errorResponse: (c, error) =>
      transactionErrorResponse(c as unknown as Context<APIContext>, error),
    routes: ({ queryBus }) =>
      new Hono<TokenApiContext>()
        .get(`/groups/:groupId/entries`, async (c) => {
          const actor = tokenActorOf(c)
          const groupId = uuidOf(c, `groupId`)
          const query = entryListQuerySchema(c.req.query())
          if (query instanceof type.errors) {
            throw new TransactionError(`INVALID_REQUEST`, query.summary, fieldErrors(query))
          }
          const { limit, cursor: presented, ...filters } = query
          const after = presented
            ? await cursor.decode(presented, actor.userId, groupId)
            : undefined
          const result = await queryBus.execute(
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
          return c.json({ transactions: result.transactions, nextCursor })
        })
        .get(`/groups/:groupId/entries/:entryId`, async (c) =>
          c.json(
            await queryBus.execute(
              new TransactionGetQuery({
                actor: tokenActorOf(c),
                groupId: uuidOf(c, `groupId`),
                id: uuidOf(c, `entryId`),
              }),
            ),
          )),
  }
}

function uuidOf(c: Context<TokenApiContext>, name: `groupId` | `entryId`): string {
  const value = c.req.param(name)
  if (!value || !isUuid(value)) {
    throw new TransactionFeatureError(
      `INVALID_REQUEST`,
      name === `groupId` ? `Group id is invalid` : `Entry id is invalid`,
    )
  }
  return value
}

function parseLimit(value: string | undefined): number {
  return parseListLimit(
    value,
    DEFAULT_ENTRY_LIST_LIMIT,
    () => new TransactionFeatureError(`INVALID_REQUEST`, `Entry list limit is invalid`),
  )
}
