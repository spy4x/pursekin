import { type } from "arktype"
import { type Command, type Query } from "@spy4x/platform/cqrs"
import { type ImportSummary } from "@domain/imports"
import { type Actor } from "@domain/identity"
import { UUID_PATTERN } from "@spy4x/platform/universal/uuid"
import { DATE_PATTERNS } from "@spy4x/time/date"
import { type FieldErrors, fieldErrors } from "@spy4x/validation"

/** The reason a bank statement's read asks which column of a CSV holds what (`docs/imports.md`). */
export const MAP_COLUMNS = `map-columns`

/** The reason a QIF bank statement's read asks which date order the file uses (`docs/imports.md`). */
export const PICK_QIF_DATE_ORDER = `pick-date-order`

/**
 * What a read asking {@link PICK_QIF_DATE_ORDER} sends: one sample `D` line from the file and the
 * candidate date orders with the ISO `YYYY-MM-DD` date each one reads it as.
 */
export const qifDateOrderQuestionSchema = type({
  sample: `string > 0`,
  candidates: type({
    pattern: type.enumerated(...DATE_PATTERNS),
    date: `string`,
  }).array().atLeastLength(2),
})

/** A question {@link PICK_QIF_DATE_ORDER} as {@link qifDateOrderQuestionSchema} reads it. */
export type QifDateOrderQuestion = typeof qifDateOrderQuestionSchema.infer

/**
 * What a read asking {@link MAP_COLUMNS} sends: the header key, the header's 1-based line (absent
 * from questions asked before it was added), its cells, the first rows, the guess as option keys
 * of an answer, or `null`, when a saved format failed, `problem` with the words why, and, when the
 * server has an AI provider, `aiProvider` with its name, so the page offers the AI read. The
 * server writes it; the import page reads it.
 */
export const columnQuestionSchema = type({
  headerKey: `string`,
  "headerLine?": `number.integer >= 1`,
  header: `string[]`,
  rows: `string[][]`,
  guess: type({ "[string]": `string` }).or(`null`),
  "datePatterns?": type.enumerated(...DATE_PATTERNS).array(),
  "problem?": `string`,
  "aiProvider?": `string`,
})

/** A question {@link MAP_COLUMNS} as {@link columnQuestionSchema} reads it. */
export type ColumnQuestion = typeof columnQuestionSchema.infer

export type StatementAiErrorCode =
  | `INVALID_REQUEST`
  /** The server has no AI provider set. */
  | `AI_UNAVAILABLE`
  /** The server's AI provider or origin changed since the sample was shown. */
  | `PROVIDER_CHANGED`
  /** The household used its AI reads for this month. */
  | `HOUSEHOLD_LIMIT`
  /** The server used its AI reads for this month. */
  | `SERVER_LIMIT`
  /** The provider's call failed. The read still counts. */
  | `PROVIDER_FAILED`

/** A refusal of `statement.aiSample` or `statement.aiSend` of its own; the import's are `ImportError`. */
export class StatementAiError extends Error {
  constructor(
    public readonly code: StatementAiErrorCode,
    message: string,
    public readonly fields?: FieldErrors,
  ) {
    super(message)
    this.name = `StatementAiError`
  }
}

/** The payload of `statement.aiSample`: the import that asks its columns. */
export const statementAiPayloadSchema = type({
  groupId: UUID_PATTERN,
  importId: UUID_PATTERN,
  "+": `reject`,
})

/** The payload of `statement.aiSend`: the import and optionally the provider/target shown in the sample. */
export const statementAiSendPayloadSchema = type({
  groupId: UUID_PATTERN,
  importId: UUID_PATTERN,
  "provider?": `string`,
  "target?": `string`,
  "+": `reject`,
})

/** Validates the payload; throws `StatementAiError("INVALID_REQUEST")` naming the failed fields. */
export function parseStatementAiRequest(value: unknown): typeof statementAiPayloadSchema.infer {
  const result = statementAiPayloadSchema(value)
  if (result instanceof type.errors) {
    throw new StatementAiError(`INVALID_REQUEST`, result.summary, fieldErrors(result))
  }
  return result
}

/** Validates a send payload; throws `StatementAiError("INVALID_REQUEST")` naming the failed fields. */
export function parseStatementAiSendRequest(
  value: unknown,
): typeof statementAiSendPayloadSchema.infer {
  const result = statementAiSendPayloadSchema(value)
  if (result instanceof type.errors) {
    throw new StatementAiError(`INVALID_REQUEST`, result.summary, fieldErrors(result))
  }
  return result
}

export interface StatementAiPayload {
  actor: Actor
  groupId: string
  importId: string
  /** The provider display name the person consented to in `statement.aiSample`. */
  provider?: string
  /** The full provider target key (preset + custom origin) consented to in `statement.aiSample`. */
  target?: string
  /** The request this came from. */
  requestId?: string
  /** Makes a retried send safe; see the idempotency middleware on the command bus. */
  idempotencyKey?: string
}

/**
 * What would be sent to the AI provider for an import that asks {@link MAP_COLUMNS}: the
 * provider's display name, its full target key (preset + custom origin), and the exact prompt, or
 * `null` when the library reads the file without one.
 */
export interface StatementAiSample {
  provider: string
  target?: string
  prompt: string | null
}

/**
 * What `statement.aiSend` answers: the import, read again with the columns the AI proposed; or,
 * when the proposal does not read the file and make its balances add up, why (the `inferProfile`
 * failure code of @spy4x/bank-statements) and the proposal as a guess in the option keys of an
 * answer to {@link MAP_COLUMNS}, `null` when the reply was no profile at all.
 */
export type StatementAiResult =
  | { status: `read`; import: ImportSummary }
  | { status: `refused`; failure: string; guess: Record<string, string> | null }

/** Shows the masked sample `statement.aiSend` would send; sends and counts nothing. */
export class StatementAiSampleQuery implements Query<StatementAiPayload, StatementAiSample> {
  __resultType?: StatementAiSample
  constructor(public data: StatementAiPayload) {}
}

/** Sends the masked sample once, counted, and reads the import with the columns proposed. */
export class StatementAiSendCommand implements Command<StatementAiPayload, StatementAiResult> {
  __resultType?: StatementAiResult
  constructor(public data: StatementAiPayload) {}
}
