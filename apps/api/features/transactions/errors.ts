import type { Context } from "hono"
import type { ContentfulStatusCode } from "hono/utils/http-status"
import {
  TransactionError,
  type TransactionErrorCode,
  TransactionVersionConflictError,
} from "@domain/transactions"
import { AccessError } from "@domain/identity"
import type { APIContext } from "../../_types.ts"
import {
  codeForStatus,
  errorResponse,
  fieldsOf,
  VIEW_ONLY_MESSAGE,
} from "../../services/error-response.ts"

export type TransactionFeatureErrorCode =
  | TransactionErrorCode
  | "AUTH_REQUIRED"
  | "INTERNAL_ERROR"
  | "MFA_REQUIRED"
  | "VIEW_ONLY"

/** A refusal the REST route makes itself, before anything is dispatched. */
export class TransactionFeatureError extends Error {
  constructor(
    public readonly code: TransactionFeatureErrorCode,
    message: string,
  ) {
    super(message)
    this.name = "TransactionFeatureError"
  }
}

interface ErrorDefinition {
  status: ContentfulStatusCode
  message: string
}

const ERROR_DEFINITIONS: Record<TransactionFeatureErrorCode, ErrorDefinition> = {
  ACCOUNT_NOT_FOUND: { status: 404, message: "Account not found" },
  AUTH_REQUIRED: { status: 401, message: "Authentication required" },
  CATEGORY_KIND_MISMATCH: {
    status: 400,
    message: "An expense needs an expense category, an income an income one",
  },
  CATEGORY_NOT_FOUND: { status: 404, message: "Category not found" },
  GROUP_NOT_FOUND: { status: 404, message: "Group not found" },
  ID_ALREADY_EXISTS: { status: 409, message: "Entry id is already in use" },
  INTERNAL_ERROR: { status: 500, message: "Internal server error" },
  INVALID_CURSOR: { status: 400, message: "Entry list cursor is invalid" },
  INVALID_REQUEST: { status: 400, message: "Request is invalid" },
  MFA_REQUIRED: { status: 401, message: "Complete MFA to access entries" },
  VIEW_ONLY: { status: 403, message: VIEW_ONLY_MESSAGE },
  NO_RATE: { status: 409, message: "No exchange rate is known for the entry's date" },
  REPLACED_BY_TRANSFER: {
    status: 409,
    message: "This entry was replaced by a transfer; delete the transfer or undo the import first",
  },
  ROLE_INSUFFICIENT: { status: 403, message: "Only an editor can change entries" },
  TRANSACTION_NOT_FOUND: { status: 404, message: "Entry not found" },
  VERSION_CONFLICT: { status: 409, message: "The entry was changed by someone else" },
}

/** The JSON error of an entry route. A version conflict also carries `currentVersion`. */
export function transactionErrorResponse(c: Context<APIContext>, error: unknown): Response {
  const code: TransactionFeatureErrorCode =
    error instanceof TransactionFeatureError || error instanceof TransactionError ||
      error instanceof AccessError
      ? error.code
      : "INTERNAL_ERROR"
  const definition = ERROR_DEFINITIONS[code]
  return errorResponse(c, codeForStatus(definition.status), {
    message: definition.message,
    reason: code,
    status: definition.status,
    fields: fieldsOf(error),
    details: error instanceof TransactionVersionConflictError
      ? { currentVersion: error.currentVersion }
      : undefined,
  })
}
