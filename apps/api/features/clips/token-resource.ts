/**
 * The clip read's part of the personal-token API (`/api/v1`, docs/token-api.md), for the browser
 * extension that saves an online purchase:
 *
 * - `POST /groups/:groupId/clips/read` takes `{ text }`, the visible text of an order or billing
 *   page, and answers a draft expense read by the server's AI provider, or why none was read.
 *   Nothing is saved; one read is counted.
 *
 * @module
 */

import { Hono } from "hono"
import { isUuid } from "@spy4x/platform/universal/uuid"
import { ClipError, ClipReadCommand, parseClipReadRequest } from "@domain/transactions"
import { type MessageConstructor, TokenNeed } from "../../cqrs/token-scope.ts"
import {
  tokenActorOf,
  type TokenApiContext,
  type TokenApiResource,
} from "../../routes/token-api.ts"
import { readFeatureJson } from "../../services/json-body.ts"
import { requestErrorResponse } from "../../services/request-error-response.ts"

/** The clip messages a token may send: the read spends a count, so it needs a read-write token. */
export const CLIP_TOKEN_MESSAGES: ReadonlyMap<MessageConstructor, TokenNeed> = new Map<
  MessageConstructor,
  TokenNeed
>([[ClipReadCommand, TokenNeed.WRITE]])

/** The clip read's token resource. */
export function createClipsTokenResource(): TokenApiResource {
  return {
    messages: CLIP_TOKEN_MESSAGES,
    errorResponse: requestErrorResponse,
    routes: ({ commandBus }) =>
      new Hono<TokenApiContext>().post(`/groups/:groupId/clips/read`, async (c) => {
        const groupId = c.req.param(`groupId`)
        if (!isUuid(groupId)) throw new ClipError(`INVALID_REQUEST`, `Group id is invalid`)
        const body = await readFeatureJson(
          c,
          (message) => new ClipError(`INVALID_REQUEST`, message),
        )
        const { text } = parseClipReadRequest(body)
        return c.json(
          await commandBus.execute(
            new ClipReadCommand({
              actor: tokenActorOf(c),
              groupId,
              text,
              requestId: c.get(`requestId`),
            }),
          ),
        )
      }),
  }
}
