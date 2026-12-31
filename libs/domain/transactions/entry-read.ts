import { type } from "arktype"
import type { EntryFailure } from "@spy4x/bank-statements/entry"
import { type Command } from "@spy4x/platform/cqrs"
import { isCurrencyCode } from "@spy4x/platform/universal/money-core"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { type Actor } from "@domain/identity"
import { fieldErrors } from "@spy4x/validation"
import { ClipError } from "./clip.ts"
import { calendarDate } from "./schemas.ts"
import type { TransactionKind } from "./transaction.ts"

/** The longest typed line an entry read takes, in characters: `readEntry`'s own limit. */
const ENTRY_TEXT_MAX_CHARS = 2_000

/** The payload of `entry.read`. */
export const entryReadRequestSchema = type({
  groupId: UUID_PATTERN,
  text: type(`string`).atMostLength(ENTRY_TEXT_MAX_CHARS),
  /** The reference day "yesterday" counts from. */
  today: calendarDate,
  /** The currency the caller's form shows; left out, the household's base currency. */
  "currency?": type(`string`).narrow((value, ctx) =>
    isCurrencyCode(value) || ctx.mustBe(`an ISO 4217 currency code`)
  ),
  "+": `reject`,
})

/** Validates the payload; throws `ClipError("INVALID_REQUEST")` naming the failed fields. */
export function parseEntryReadRequest(value: unknown): typeof entryReadRequestSchema.infer {
  const result = entryReadRequestSchema(value)
  if (result instanceof type.errors) {
    throw new ClipError(`INVALID_REQUEST`, result.summary, fieldErrors(result))
  }
  return result
}

export interface EntryReadPayload {
  actor: Actor
  groupId: string
  text: string
  today: string
  currency?: string
  /** The request this came from. */
  requestId?: string
  /** Makes a retried send safe; see the idempotency middleware on the command bus. */
  idempotencyKey?: string
}

/** A draft entry to check in the form; an id is `null` when nothing matched. */
export interface EntryReadDraft {
  kind: TransactionKind
  /** Above zero, in the currency's smallest unit. */
  amount: number
  currency: string
  date: string
  accountId: string | null
  categoryId: string | null
  payee: string | null
  note: string | null
}

/**
 * What an entry read answers: a draft, never saved, or why none was read (the `readEntry` failure
 * code of @spy4x/bank-statements).
 */
export type EntryReadResult =
  | { status: `read`; draft: EntryReadDraft }
  | { status: `refused`; failure: EntryFailure[`code`] }

/** Reads a draft entry from a typed line with the AI provider: one counted call, nothing saved. */
export class EntryReadCommand implements Command<EntryReadPayload, EntryReadResult> {
  __resultType?: EntryReadResult
  constructor(public data: EntryReadPayload) {}
}
