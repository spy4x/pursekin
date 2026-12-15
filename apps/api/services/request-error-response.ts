import type { Context } from "hono"
import { PlanError } from "@domain/billing"
import type { ErrorReason } from "@domain/errors"
import { errorResponse, UNEXPECTED_ERROR_MESSAGE } from "./error-response.ts"
import { toRequestError } from "./realtime.ts"

/**
 * The HTTP answer to an error a command or a query threw, in the words the socket gives it
 * ({@link toRequestError}), so a feature without REST error definitions of its own (entries,
 * transfers) answers its token routes from the one table of codes. Two refusals keep the status
 * the REST routes give them (docs/token-api.md, "Errors"): a plan's limit is 402 and a reused
 * idempotency key 422. An error the socket does not map is 500 `INTERNAL_ERROR`, and none of its
 * own text reaches the client.
 */
export function requestErrorResponse(c: Context, error: unknown): Response {
  const known = toRequestError(error)
  if (known === null) {
    return errorResponse(c, `internal`, {
      message: UNEXPECTED_ERROR_MESSAGE,
      reason: `INTERNAL_ERROR`,
    })
  }
  return errorResponse(c, known.code, {
    message: known.message,
    // The socket's reasons are the domain codes, every one of which `ErrorReason` lists.
    reason: known.reason as ErrorReason | undefined,
    fields: known.fields,
    details: known.details,
    status: error instanceof PlanError
      ? 402
      : known.reason === `IDEMPOTENCY_KEY_REUSED`
      ? 422
      : undefined,
  })
}
