/**
 * The accounts' part of the personal-token API (`/api/v1`, docs/token-api.md), read-only:
 *
 * - `GET /groups/:groupId/accounts` lists the group's live accounts, archived ones included.
 * - `GET /groups/:groupId/accounts/:accountId` reads one live account.
 *
 * Each balance is in the account's own currency: no route converts it or answers a rate.
 *
 * @module
 */

import { Hono } from "hono"
import type { Context } from "hono"
import { isUuid } from "@spy4x/platform/universal/uuid"
import { AccountGetQuery, AccountListQuery } from "@domain/accounts"
import type { APIContext } from "../../_types.ts"
import { type MessageConstructor, TokenNeed } from "../../cqrs/token-scope.ts"
import {
  tokenActorOf,
  type TokenApiContext,
  type TokenApiResource,
} from "../../routes/token-api.ts"
import { accountErrorResponse, AccountFeatureError } from "./errors.ts"
import { createAccountMcpTools } from "./mcp-tools.ts"

/** The account messages a token may send: reads, with any token. */
export const ACCOUNT_TOKEN_MESSAGES: ReadonlyMap<MessageConstructor, TokenNeed> = new Map<
  MessageConstructor,
  TokenNeed
>([
  [AccountListQuery, TokenNeed.READ],
  [AccountGetQuery, TokenNeed.READ],
])

/** The accounts' token resource. */
export function createAccountsTokenResource(): TokenApiResource {
  return {
    messages: ACCOUNT_TOKEN_MESSAGES,
    // The account answers read only `requestId`, which both contexts carry.
    errorResponse: (c, error) => accountErrorResponse(c as unknown as Context<APIContext>, error),
    routes: ({ queryBus }) =>
      new Hono<TokenApiContext>()
        .get(`/groups/:groupId/accounts`, async (c) =>
          c.json(
            await queryBus.execute(
              new AccountListQuery({ actor: tokenActorOf(c), groupId: uuidOf(c, `groupId`) }),
            ),
          ))
        .get(`/groups/:groupId/accounts/:accountId`, async (c) =>
          c.json(
            await queryBus.execute(
              new AccountGetQuery({
                actor: tokenActorOf(c),
                groupId: uuidOf(c, `groupId`),
                id: uuidOf(c, `accountId`),
              }),
            ),
          )),
    mcpTools: createAccountMcpTools,
  }
}

function uuidOf(c: Context<TokenApiContext>, name: `groupId` | `accountId`): string {
  const value = c.req.param(name)
  if (!value || !isUuid(value)) {
    throw new AccountFeatureError(
      `INVALID_REQUEST`,
      name === `groupId` ? `Group id is invalid` : `Account id is invalid`,
    )
  }
  return value
}
