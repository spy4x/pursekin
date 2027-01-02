import { type FieldErrors } from "@spy4x/validation"

export type TransactionErrorCode =
  | "ACCOUNT_NOT_FOUND"
  | "CATEGORY_KIND_MISMATCH"
  | "CATEGORY_NOT_FOUND"
  | "GROUP_NOT_FOUND"
  | "ID_ALREADY_EXISTS"
  | "INVALID_CURSOR"
  | "INVALID_REQUEST"
  | "NO_RATE"
  | "REPLACED_BY_TRANSFER"
  | "ROLE_INSUFFICIENT"
  | "TRANSACTION_NOT_FOUND"
  | "VERSION_CONFLICT"

export class TransactionError extends Error {
  constructor(
    public readonly code: TransactionErrorCode,
    message: string,
    /** Each failed field's code and rule, when a schema or a rule refused the request. */
    public readonly fields?: FieldErrors,
  ) {
    super(message)
    this.name = "TransactionError"
  }
}

/**
 * A write named a version the entry has moved past. It carries the version the entry is at now,
 * so the client can reread it instead of overwriting a change it never saw.
 */
export class TransactionVersionConflictError extends TransactionError {
  constructor(public readonly currentVersion: number) {
    super("VERSION_CONFLICT", "The entry was changed by someone else")
    this.name = "TransactionVersionConflictError"
  }
}
