import { type } from "arktype"
import type { PurchaseDraft, PurchaseFailure } from "@spy4x/bank-statements/purchase"
import { type Command } from "@spy4x/platform/cqrs"
import { type Actor } from "@domain/identity"
import { type FieldErrors, fieldErrors } from "@spy4x/validation"

/**
 * The longest page text a clip read takes, in characters. The token API reads at most 64 KiB of
 * JSON, so a longer text is refused by the body cap first; the model sees only the first
 * `PURCHASE_MAX_CHARS` (20 000) of it anyway.
 */
export const CLIP_TEXT_MAX_CHARS = 50_000

export type ClipErrorCode =
  | `INVALID_REQUEST`
  /** The server has no AI provider set. */
  | `AI_UNAVAILABLE`
  /** The household's AI switch is off. */
  | `AI_OFF`
  /** The household used its purchase and entry reads for this month. */
  | `HOUSEHOLD_LIMIT`
  /** The server used its purchase and entry reads for this month. */
  | `SERVER_LIMIT`
  /** The provider's call failed. The read still counts. */
  | `PROVIDER_FAILED`

/**
 * A refusal of a purchase read (`clip.read`) or a typed line's read (`entry.read`) of its own; a
 * role's is `TransactionError`.
 */
export class ClipError extends Error {
  constructor(
    public readonly code: ClipErrorCode,
    message: string,
    public readonly fields?: FieldErrors,
  ) {
    super(message)
    this.name = `ClipError`
  }
}

/** The body of a clip read: the visible text of an order, receipt or billing page. */
export const clipReadRequestSchema = type({
  text: type(`string`).atMostLength(CLIP_TEXT_MAX_CHARS),
  "+": `reject`,
})

/** Validates the body; throws `ClipError("INVALID_REQUEST")` naming the failed fields. */
export function parseClipReadRequest(value: unknown): typeof clipReadRequestSchema.infer {
  const result = clipReadRequestSchema(value)
  if (result instanceof type.errors) {
    throw new ClipError(`INVALID_REQUEST`, result.summary, fieldErrors(result))
  }
  return result
}

export interface ClipReadPayload {
  actor: Actor
  groupId: string
  text: string
  /** The request this came from. */
  requestId?: string
}

/**
 * What a clip read answers: a draft expense, never saved, or why none was read (the
 * `readPurchase` failure code of @spy4x/bank-statements).
 */
export type ClipReadResult =
  | { status: `read`; draft: PurchaseDraft }
  | { status: `refused`; failure: PurchaseFailure[`code`] }

/** Reads a draft expense from page text with the AI provider: one counted call, nothing saved. */
export class ClipReadCommand implements Command<ClipReadPayload, ClipReadResult> {
  __resultType?: ClipReadResult
  constructor(public data: ClipReadPayload) {}
}
