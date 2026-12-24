/**
 * The repeating rules' part of the personal-token API (`/api/v1`, docs/token-api.md):
 *
 * - `POST /groups/:groupId/recurring-rules` creates a rule with the fields of the app's create, the
 *   group taken from the path: 201, or 200 for a retry of the same create. Accepts an
 *   `Idempotency-Key` header.
 *
 * A token is served no exchange rate: a rule in another currency than its account's must state
 * `accountAmount`, which the handler enforces for every token actor.
 *
 * @module
 */

import { Hono } from "hono"
import { isUuid } from "@spy4x/platform/universal/uuid"
import {
  parseRecurringRuleRequest,
  RecurringRuleCreateCommand,
  recurringRuleCreatePayloadSchema,
  RecurringRuleError,
} from "@domain/recurring"
import { TokenNeed } from "../../cqrs/token-scope.ts"
import {
  tokenActorOf,
  type TokenApiContext,
  type TokenApiResource,
} from "../../routes/token-api.ts"
import { readFeatureJson } from "../../services/json-body.ts"
import { requestErrorResponse } from "../../services/request-error-response.ts"

/** The app's create payload without the group, which the path names. */
const ruleCreateBodySchema = recurringRuleCreatePayloadSchema.omit(`groupId`)

function invalid(message: string): RecurringRuleError {
  return new RecurringRuleError(`INVALID_REQUEST`, message)
}

/** The repeating rules' token resource. */
export function createRecurringTokenResource(): TokenApiResource {
  return {
    messages: new Map([[RecurringRuleCreateCommand, TokenNeed.WRITE]]),
    errorResponse: requestErrorResponse,
    routes: ({ commandBus }) =>
      new Hono<TokenApiContext>().post(`/groups/:groupId/recurring-rules`, async (c) => {
        const groupId = c.req.param(`groupId`)
        if (!isUuid(groupId)) throw invalid(`Group id is invalid`)
        const input = parseRecurringRuleRequest(
          ruleCreateBodySchema,
          await readFeatureJson(c, invalid),
        )
        const { rule, created } = await commandBus.execute(
          new RecurringRuleCreateCommand({
            actor: tokenActorOf(c),
            groupId,
            ...input,
            requestId: c.get(`requestId`),
            idempotencyKey: c.req.header(`idempotency-key`),
          }),
        )
        return c.json({ rule }, created ? 201 : 200)
      }),
  }
}
