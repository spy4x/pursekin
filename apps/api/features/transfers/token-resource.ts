/**
 * The transfers' part of the personal-token API (`/api/v1`, docs/token-api.md):
 *
 * - `POST /groups/:groupId/transfers` creates a transfer with the fields of the app's create, the
 *   group taken from the path: 201, or 200 for a retry of the same create. Accepts an
 *   `Idempotency-Key` header.
 *
 * A token is served no rate (#109): a transfer between accounts of two currencies must state
 * `receivedAmount`, which the handler enforces for every token actor.
 *
 * @module
 */

import { Hono } from "hono"
import type { Context } from "hono"
import { isUuid } from "@spy4x/platform/universal/uuid"
import {
  parseTransferRequest,
  TransferCreateCommand,
  transferCreatePayloadSchema,
  TransferError,
} from "@domain/transfers"
import { type MessageConstructor, TokenNeed } from "../../cqrs/token-scope.ts"
import {
  tokenActorOf,
  type TokenApiContext,
  type TokenApiResource,
} from "../../routes/token-api.ts"
import { readFeatureJson } from "../../services/json-body.ts"
import { requestErrorResponse } from "../../services/request-error-response.ts"

/** The transfer messages a token may send: a create, with a read-write token. */
export const TRANSFER_TOKEN_MESSAGES: ReadonlyMap<MessageConstructor, TokenNeed> = new Map<
  MessageConstructor,
  TokenNeed
>([
  [TransferCreateCommand, TokenNeed.WRITE],
])

/** The app's create payload without the group, which the path names. */
const transferCreateBodySchema = transferCreatePayloadSchema.omit(`groupId`)

/** The transfers' token resource. */
export function createTransfersTokenResource(): TokenApiResource {
  return {
    messages: TRANSFER_TOKEN_MESSAGES,
    errorResponse: requestErrorResponse,
    routes: ({ commandBus }) =>
      new Hono<TokenApiContext>()
        .post(`/groups/:groupId/transfers`, async (c) => {
          const groupId = groupIdOf(c)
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

function groupIdOf(c: Context<TokenApiContext>): string {
  const groupId = c.req.param(`groupId`)
  if (!groupId || !isUuid(groupId)) {
    throw new TransferError(`INVALID_REQUEST`, `Group id is invalid`)
  }
  return groupId
}

async function readJson(c: Context<TokenApiContext>): Promise<unknown> {
  return readFeatureJson(c, (message) => new TransferError(`INVALID_REQUEST`, message))
}
