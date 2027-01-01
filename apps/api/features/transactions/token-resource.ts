/**
 * The entries' part of the personal-token API (`/api/v1`, docs/token-api.md):
 *
 * - `GET /groups/:groupId/entries` lists a page of the group's live entries, newest date first:
 *   `?from&to&accountId&categoryId&kind&limit=1..100&cursor=…`.
 * - `GET /groups/:groupId/entries/:entryId` reads one live entry.
 * - `POST /groups/:groupId/entries` creates an entry with the fields of the app's create, the
 *   group taken from the path: 201, or 200 for a retry of the same create. Accepts an
 *   `Idempotency-Key` header.
 *
 * Each entry carries only its own amounts (`amount` in `currency`, `accountAmount` in its
 * account's currency, the `converted` flag): no route answers a rate or a converted total. A token
 * is served no rate either: an entry in another currency than its account's must state
 * `accountAmount`, which the handler enforces for every token actor.
 *
 * @module
 */

import { Hono } from "hono"
import type { Context } from "hono"
import { isUuid } from "@spy4x/platform/universal/uuid"
import { AccessError } from "@domain/identity"
import {
  parseTransactionRequest,
  TransactionCreateCommand,
  TransactionError,
  TransactionGetQuery,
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
import { readFeatureJson } from "../../services/json-body.ts"
import { requestErrorResponse } from "../../services/request-error-response.ts"
import { transactionErrorResponse, TransactionFeatureError } from "./errors.ts"
import { listEntriesPage } from "./list.ts"
import { createTransactionMcpTools, entryCreateBodySchema } from "./mcp-tools.ts"

/** The entry messages a token may send: reads with any token, a create with a read-write one. */
export const TRANSACTION_TOKEN_MESSAGES: ReadonlyMap<MessageConstructor, TokenNeed> = new Map<
  MessageConstructor,
  TokenNeed
>([
  [TransactionListQuery, TokenNeed.READ],
  [TransactionGetQuery, TokenNeed.READ],
  [TransactionCreateCommand, TokenNeed.WRITE],
])

/** The entries' token resource, signing list pages with `cursor`. */
export function createTransactionsTokenResource(cursor: TransactionListCursor): TokenApiResource {
  return {
    messages: TRANSACTION_TOKEN_MESSAGES,
    errorResponse: (c, error) =>
      // The entry errors keep the entry table's answers, so the reads answer as the app's routes
      // do. Everything else (a plan's limit, a reused idempotency key) only a create can meet, and
      // takes the statuses the token API documents for it. The entry answers read only
      // `requestId`, which both contexts carry.
      error instanceof TransactionFeatureError || error instanceof TransactionError ||
        error instanceof AccessError
        ? transactionErrorResponse(c as unknown as Context<APIContext>, error)
        : requestErrorResponse(c, error),
    routes: ({ commandBus, queryBus }) =>
      new Hono<TokenApiContext>()
        .get(`/groups/:groupId/entries`, async (c) => {
          return c.json(
            await listEntriesPage(
              { list: (query) => queryBus.execute(query), cursor },
              tokenActorOf(c),
              uuidOf(c, `groupId`),
              c.req.query(),
            ),
          )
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
          ))
        .post(`/groups/:groupId/entries`, async (c) => {
          const groupId = uuidOf(c, `groupId`)
          const input = parseTransactionRequest(entryCreateBodySchema, await readJson(c))
          const result = await commandBus.execute(
            new TransactionCreateCommand({
              actor: tokenActorOf(c),
              groupId,
              ...input,
              requestId: c.get(`requestId`),
              idempotencyKey: c.req.header(`idempotency-key`),
            }),
          )
          return c.json({ transaction: result.transaction }, result.created ? 201 : 200)
        }),
    mcpTools: (buses) => createTransactionMcpTools(buses, cursor),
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

async function readJson(c: Context<TokenApiContext>): Promise<unknown> {
  return readFeatureJson(c, (message) => new TransactionError(`INVALID_REQUEST`, message))
}
