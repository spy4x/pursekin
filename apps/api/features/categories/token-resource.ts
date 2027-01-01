/**
 * The categories' part of the personal-token API (`/api/v1`, docs/token-api.md), read-only:
 *
 * - `GET /groups/:groupId/categories` lists the group's categories, archived ones included.
 * - `GET /groups/:groupId/categories/:categoryId` reads one category.
 *
 * @module
 */

import { Hono } from "hono"
import type { Context } from "hono"
import { isUuid } from "@spy4x/platform/universal/uuid"
import { CategoryGetQuery, CategoryListQuery } from "@domain/categories"
import type { APIContext } from "../../_types.ts"
import { type MessageConstructor, TokenNeed } from "../../cqrs/token-scope.ts"
import {
  tokenActorOf,
  type TokenApiContext,
  type TokenApiResource,
} from "../../routes/token-api.ts"
import { categoryErrorResponse, CategoryFeatureError } from "./errors.ts"
import { createCategoryMcpTools } from "./mcp-tools.ts"

/** The category messages a token may send: reads, with any token. */
export const CATEGORY_TOKEN_MESSAGES: ReadonlyMap<MessageConstructor, TokenNeed> = new Map<
  MessageConstructor,
  TokenNeed
>([
  [CategoryListQuery, TokenNeed.READ],
  [CategoryGetQuery, TokenNeed.READ],
])

/** The categories' token resource. */
export function createCategoriesTokenResource(): TokenApiResource {
  return {
    messages: CATEGORY_TOKEN_MESSAGES,
    // The category answers read only `requestId`, which both contexts carry.
    errorResponse: (c, error) => categoryErrorResponse(c as unknown as Context<APIContext>, error),
    routes: ({ queryBus }) =>
      new Hono<TokenApiContext>()
        .get(`/groups/:groupId/categories`, async (c) =>
          c.json(
            await queryBus.execute(
              new CategoryListQuery({ actor: tokenActorOf(c), groupId: uuidOf(c, `groupId`) }),
            ),
          ))
        .get(`/groups/:groupId/categories/:categoryId`, async (c) =>
          c.json(
            await queryBus.execute(
              new CategoryGetQuery({
                actor: tokenActorOf(c),
                groupId: uuidOf(c, `groupId`),
                id: uuidOf(c, `categoryId`),
              }),
            ),
          )),
    mcpTools: createCategoryMcpTools,
  }
}

function uuidOf(c: Context<TokenApiContext>, name: `groupId` | `categoryId`): string {
  const value = c.req.param(name)
  if (!value || !isUuid(value)) {
    throw new CategoryFeatureError(
      `INVALID_REQUEST`,
      name === `groupId` ? `Group id is invalid` : `Category id is invalid`,
    )
  }
  return value
}
