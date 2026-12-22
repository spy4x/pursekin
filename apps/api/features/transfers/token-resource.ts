/**
 * The transfers' part of the personal-token API (`/api/v1`, docs/token-api.md):
 *
 * - `GET /groups/:groupId/transfers` lists a page of the group's live transfers, newest date
 *   first: `?from&to&accountId&limit=1..100&cursor=…`. An account matches a transfer it sent or
 *   received.
 * - `GET /groups/:groupId/transfers/:transferId` reads one live transfer.
 * - `POST /groups/:groupId/transfers` creates a transfer with the fields of the app's create, the
 *   group taken from the path: 201, or 200 for a retry of the same create. Accepts an
 *   `Idempotency-Key` header.
 *
 * Each transfer carries only its two amounts, each in its own account's currency (`sentAmount`,
 * `receivedAmount`, the `converted` flag): no route answers a rate. A token is served no rate
 * either: a transfer between accounts of two currencies must state `receivedAmount`, which the
 * handler enforces for every token actor.
 *
 * @module
 */

import { type } from "arktype"
import { Hono } from "hono"
import type { Context } from "hono"
import { isUuid, UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { fieldErrors } from "@spy4x/validation"
import { calendarDate } from "@domain/transactions"
import {
  parseTransferRequest,
  TransferCreateCommand,
  transferCreatePayloadSchema,
  TransferError,
  TransferGetQuery,
  TransferListQuery,
} from "@domain/transfers"
import type { TransferListCursor } from "@server/transfers/transfer-list-cursor.ts"
import { type MessageConstructor, TokenNeed } from "../../cqrs/token-scope.ts"
import {
  tokenActorOf,
  type TokenApiContext,
  type TokenApiResource,
} from "../../routes/token-api.ts"
import { readFeatureJson } from "../../services/json-body.ts"
import { parseListLimit } from "../../services/list-limit.ts"
import { requestErrorResponse } from "../../services/request-error-response.ts"

/** The page size when a list names none. */
export const DEFAULT_TRANSFER_LIST_LIMIT = 50

/** The transfer messages a token may send: reads with any token, a create with a read-write one. */
export const TRANSFER_TOKEN_MESSAGES: ReadonlyMap<MessageConstructor, TokenNeed> = new Map<
  MessageConstructor,
  TokenNeed
>([
  [TransferListQuery, TokenNeed.READ],
  [TransferGetQuery, TokenNeed.READ],
  [TransferCreateCommand, TokenNeed.WRITE],
])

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

/** The app's create payload without the group, which the path names. */
const transferCreateBodySchema = transferCreatePayloadSchema.omit(`groupId`)

/** The transfers' token resource, signing list pages with `cursor`. */
export function createTransfersTokenResource(cursor: TransferListCursor): TokenApiResource {
  return {
    messages: TRANSFER_TOKEN_MESSAGES,
    errorResponse: requestErrorResponse,
    routes: ({ commandBus, queryBus }) =>
      new Hono<TokenApiContext>()
        .get(`/groups/:groupId/transfers`, async (c) => {
          const actor = tokenActorOf(c)
          const groupId = uuidOf(c, `groupId`)
          const query = transferListQuerySchema(c.req.query())
          if (query instanceof type.errors) {
            throw new TransferError(`INVALID_REQUEST`, query.summary, fieldErrors(query))
          }
          const { limit, cursor: presented, ...filters } = query
          const after = presented
            ? await cursor.decode(presented, actor.userId, groupId)
            : undefined
          const result = await queryBus.execute(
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
          return c.json({ transfers: result.transfers, nextCursor })
        })
        .get(`/groups/:groupId/transfers/:transferId`, async (c) =>
          c.json(
            await queryBus.execute(
              new TransferGetQuery({
                actor: tokenActorOf(c),
                groupId: uuidOf(c, `groupId`),
                id: uuidOf(c, `transferId`),
              }),
            ),
          ))
        .post(`/groups/:groupId/transfers`, async (c) => {
          const groupId = uuidOf(c, `groupId`)
          const input = parseTransferRequest(transferCreateBodySchema, await readJson(c))
          const result = await commandBus.execute(
            new TransferCreateCommand({
              actor: tokenActorOf(c),
              groupId,
              ...input,
              requestId: c.get(`requestId`),
              idempotencyKey: c.req.header(`idempotency-key`),
            }),
          )
          return c.json({ transfer: result.transfer }, result.created ? 201 : 200)
        }),
  }
}

function uuidOf(c: Context<TokenApiContext>, name: `groupId` | `transferId`): string {
  const value = c.req.param(name)
  if (!value || !isUuid(value)) {
    throw new TransferError(
      `INVALID_REQUEST`,
      name === `groupId` ? `Group id is invalid` : `Transfer id is invalid`,
    )
  }
  return value
}

function parseLimit(value: string | undefined): number {
  return parseListLimit(
    value,
    DEFAULT_TRANSFER_LIST_LIMIT,
    () => new TransferError(`INVALID_REQUEST`, `Transfer list limit is invalid`),
  )
}

async function readJson(c: Context<TokenApiContext>): Promise<unknown> {
  return readFeatureJson(c, (message) => new TransferError(`INVALID_REQUEST`, message))
}
