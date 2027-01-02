/**
 * Pursekin's own part of `toRequestError` (`realtime.ts`): the finance domains' refusals.
 *
 * @module
 */
import { RealtimeRequestError } from "@spy4x/realtime"
import { AccountError, AccountVersionConflictError } from "@domain/accounts"
import { CategoryError, CategoryVersionConflictError } from "@domain/categories"
import {
  ClipError,
  StatementAiError,
  TransactionError,
  TransactionVersionConflictError,
} from "@domain/transactions"
import { ImportError } from "@domain/imports"
import { TransferError, TransferVersionConflictError } from "@domain/transfers"
import { BudgetBoundError, BudgetError, BudgetVersionConflictError } from "@domain/budgets"
import { GoalError, GoalVersionConflictError } from "@domain/goals"
import { PositionError, PositionVersionConflictError } from "@domain/positions"
import { RecurringRuleError, RecurringRuleVersionConflictError } from "@domain/recurring"
import { HouseholdError, HouseholdVersionConflictError } from "@domain/money"
import { InsightError } from "@domain/insights"
import { AskError } from "@domain/ask"

/** The typed error the client sees for a finance domain's refusal, or `null` for any other error. */
export function financeRequestError(error: unknown): RealtimeRequestError | null {
  if (error instanceof AccountError) {
    const details = error instanceof AccountVersionConflictError
      ? { code: error.code, currentVersion: error.currentVersion }
      : { code: error.code }
    return new RealtimeRequestError(ACCOUNT_ERROR_CODES[error.code], error.message, details, {
      reason: error.code,
      fields: error.fields,
    })
  }
  if (error instanceof CategoryError) {
    const details = error instanceof CategoryVersionConflictError
      ? { code: error.code, currentVersion: error.currentVersion }
      : { code: error.code }
    return new RealtimeRequestError(CATEGORY_ERROR_CODES[error.code], error.message, details, {
      reason: error.code,
      fields: error.fields,
    })
  }
  if (error instanceof TransactionError) {
    const details = error instanceof TransactionVersionConflictError
      ? { code: error.code, currentVersion: error.currentVersion }
      : { code: error.code }
    return new RealtimeRequestError(TRANSACTION_ERROR_CODES[error.code], error.message, details, {
      reason: error.code,
      fields: error.fields,
    })
  }
  if (error instanceof TransferError) {
    const details = error instanceof TransferVersionConflictError
      ? { code: error.code, currentVersion: error.currentVersion }
      : { code: error.code }
    return new RealtimeRequestError(TRANSFER_ERROR_CODES[error.code], error.message, details, {
      reason: error.code,
      fields: error.fields,
    })
  }
  if (error instanceof BudgetError) {
    // A bound refusal (R20) carries the bound, so the dialog can name the amount.
    const details = error instanceof BudgetVersionConflictError
      ? { code: error.code, currentVersion: error.currentVersion }
      : error instanceof BudgetBoundError
      ? { code: error.code, bound: error.bound }
      : { code: error.code }
    return new RealtimeRequestError(BUDGET_ERROR_CODES[error.code], error.message, details, {
      reason: error.code,
      fields: error.fields,
    })
  }
  if (error instanceof GoalError) {
    const details = error instanceof GoalVersionConflictError
      ? { code: error.code, currentVersion: error.currentVersion }
      : { code: error.code }
    return new RealtimeRequestError(GOAL_ERROR_CODES[error.code], error.message, details, {
      reason: error.code,
      fields: error.fields,
    })
  }
  if (error instanceof PositionError) {
    const details = error instanceof PositionVersionConflictError
      ? { code: error.code, currentVersion: error.currentVersion }
      : { code: error.code }
    return new RealtimeRequestError(POSITION_ERROR_CODES[error.code], error.message, details, {
      reason: error.code,
      fields: error.fields,
    })
  }
  if (error instanceof RecurringRuleError) {
    const details = error instanceof RecurringRuleVersionConflictError
      ? { code: error.code, currentVersion: error.currentVersion }
      : { code: error.code }
    return new RealtimeRequestError(
      RECURRING_RULE_ERROR_CODES[error.code],
      error.message,
      details,
      {
        reason: error.code,
        fields: error.fields,
      },
    )
  }
  if (error instanceof HouseholdError) {
    // A conflict carries the settings as they are now, so the dialog can say what was chosen.
    const details = error instanceof HouseholdVersionConflictError
      ? { code: error.code, current: error.current }
      : { code: error.code }
    return new RealtimeRequestError(HOUSEHOLD_ERROR_CODES[error.code], error.message, details, {
      reason: error.code,
      fields: error.fields,
    })
  }
  if (error instanceof InsightError) {
    return new RealtimeRequestError(INSIGHT_ERROR_CODES[error.code], error.message, {
      code: error.code,
    }, { reason: error.code, fields: error.fields })
  }
  if (error instanceof AskError) {
    return new RealtimeRequestError(ASK_ERROR_CODES[error.code], error.message, {
      code: error.code,
    }, { reason: error.code, fields: error.fields })
  }
  if (error instanceof StatementAiError) {
    return new RealtimeRequestError(STATEMENT_AI_ERROR_CODES[error.code], error.message, {
      code: error.code,
    }, { reason: error.code, fields: error.fields })
  }
  if (error instanceof ClipError) {
    return new RealtimeRequestError(CLIP_ERROR_CODES[error.code], error.message, {
      code: error.code,
    }, { reason: error.code, fields: error.fields })
  }
  if (error instanceof ImportError) {
    return new RealtimeRequestError(IMPORT_ERROR_CODES[error.code], error.message, {
      code: error.code,
    }, { reason: error.code, fields: error.fields })
  }
  return null
}

const HOUSEHOLD_ERROR_CODES: Record<
  HouseholdError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  GROUP_NOT_FOUND: "not_found",
  INVALID_REQUEST: "bad_request",
  ROLE_INSUFFICIENT: "forbidden",
  VERSION_CONFLICT: "conflict",
}

/**
 * The review's refusals are `forbidden`, never `rate_limited`, and a failed provider call is
 * `conflict`, never `internal`: a client retries those two, a retry would spend another review,
 * and `internal` drops the reason the screen words its message with.
 */
const INSIGHT_ERROR_CODES: Record<
  InsightError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  GROUP_NOT_FOUND: "not_found",
  INVALID_REQUEST: "bad_request",
  AI_OFF: "forbidden",
  AI_UNAVAILABLE: "forbidden",
  HOUSEHOLD_LIMIT: "forbidden",
  SERVER_LIMIT: "forbidden",
  PROVIDER_FAILED: "conflict",
}

/** Ask Pursekin's refusals mirror the review's codes so clients never retry a spent question. */
const ASK_ERROR_CODES: Record<
  AskError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = INSIGHT_ERROR_CODES

const STATEMENT_AI_ERROR_CODES: Record<
  StatementAiError["code"],
  "bad_request" | "forbidden" | "conflict"
> = {
  INVALID_REQUEST: "bad_request",
  AI_UNAVAILABLE: "forbidden",
  PROVIDER_CHANGED: "conflict",
  HOUSEHOLD_LIMIT: "forbidden",
  SERVER_LIMIT: "forbidden",
  PROVIDER_FAILED: "conflict",
}

/** The clip read's refusals, worded like the review's above for the same reasons. */
const CLIP_ERROR_CODES: Record<ClipError["code"], "bad_request" | "forbidden" | "conflict"> = {
  INVALID_REQUEST: "bad_request",
  AI_OFF: "forbidden",
  AI_UNAVAILABLE: "forbidden",
  HOUSEHOLD_LIMIT: "forbidden",
  SERVER_LIMIT: "forbidden",
  PROVIDER_FAILED: "conflict",
}

/** The import's refusals, for the requests that act on an import over the socket. */
const IMPORT_ERROR_CODES: Record<
  ImportError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  GROUP_NOT_FOUND: "not_found",
  ITEM_NOT_FOUND: "not_found",
  INVALID_REQUEST: "bad_request",
  IMPORT_REFUSED: "bad_request",
  FILE_TOO_LARGE: "bad_request",
  VERSION_CONFLICT: "conflict",
  IMPORT_BUSY: "conflict",
  UPLOADS_PENDING: "conflict",
  ROLE_INSUFFICIENT: "forbidden",
}

const ACCOUNT_ERROR_CODES: Record<
  AccountError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  ACCOUNT_ARCHIVED: "conflict",
  ACCOUNT_HAS_TRANSACTIONS: "conflict",
  ACCOUNT_HAS_RECURRING_RULES: "conflict",
  ACCOUNT_HAS_DELETED_ITEMS: "conflict",
  ACCOUNT_LIMIT_REACHED: "conflict",
  ACCOUNT_NOT_FOUND: "not_found",
  ACCOUNT_NOT_VALUED: "conflict",
  CURRENCY_KIND_MISMATCH: "bad_request",
  CURRENCY_LOCKED: "conflict",
  GROUP_NOT_FOUND: "not_found",
  ID_ALREADY_EXISTS: "conflict",
  INVALID_REQUEST: "bad_request",
  ROLE_INSUFFICIENT: "forbidden",
  VERSION_CONFLICT: "conflict",
}

const CATEGORY_ERROR_CODES: Record<
  CategoryError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  CATEGORY_LIMIT_REACHED: "conflict",
  CATEGORY_NAME_TAKEN: "conflict",
  CATEGORY_NOT_FOUND: "not_found",
  CATEGORY_PARENT_ARCHIVED: "conflict",
  CATEGORY_TREE_INVALID: "conflict",
  GROUP_NOT_FOUND: "not_found",
  ID_ALREADY_EXISTS: "conflict",
  INVALID_REQUEST: "bad_request",
  KIND_LOCKED: "conflict",
  ROLE_INSUFFICIENT: "forbidden",
  VERSION_CONFLICT: "conflict",
}

const TRANSACTION_ERROR_CODES: Record<
  TransactionError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  ACCOUNT_NOT_FOUND: "not_found",
  CATEGORY_KIND_MISMATCH: "bad_request",
  CATEGORY_NOT_FOUND: "not_found",
  GROUP_NOT_FOUND: "not_found",
  ID_ALREADY_EXISTS: "conflict",
  INVALID_CURSOR: "bad_request",
  INVALID_REQUEST: "bad_request",
  NO_RATE: "conflict",
  ROLE_INSUFFICIENT: "forbidden",
  TRANSACTION_NOT_FOUND: "not_found",
  VERSION_CONFLICT: "conflict",
}

const TRANSFER_ERROR_CODES: Record<
  TransferError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  ACCOUNT_NOT_FOUND: "not_found",
  GROUP_NOT_FOUND: "not_found",
  ID_ALREADY_EXISTS: "conflict",
  INVALID_CURSOR: "bad_request",
  INVALID_REQUEST: "bad_request",
  NO_RATE: "conflict",
  ROLE_INSUFFICIENT: "forbidden",
  TRANSFER_NOT_FOUND: "not_found",
  TRANSFER_SAME_ACCOUNT: "bad_request",
  VERSION_CONFLICT: "conflict",
}

const RECURRING_RULE_ERROR_CODES: Record<
  RecurringRuleError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  GROUP_NOT_FOUND: "not_found",
  ID_ALREADY_EXISTS: "conflict",
  INVALID_REQUEST: "bad_request",
  RECURRING_RULE_NOT_FOUND: "not_found",
  ROLE_INSUFFICIENT: "forbidden",
  VERSION_CONFLICT: "conflict",
}

const BUDGET_ERROR_CODES: Record<
  BudgetError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  BUDGET_INCOME_CATEGORY: "bad_request",
  BUDGET_OVER_PARENT: "conflict",
  BUDGET_UNDER_CHILDREN: "conflict",
  CATEGORY_ARCHIVED: "conflict",
  CATEGORY_NOT_FOUND: "not_found",
  GROUP_NOT_FOUND: "not_found",
  ID_ALREADY_EXISTS: "conflict",
  INVALID_REQUEST: "bad_request",
  ROLE_INSUFFICIENT: "forbidden",
  VERSION_CONFLICT: "conflict",
}

const POSITION_ERROR_CODES: Record<
  PositionError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  GROUP_NOT_FOUND: "not_found",
  ID_ALREADY_EXISTS: "conflict",
  INVALID_REQUEST: "bad_request",
  POSITION_ACCOUNT_INVALID: "conflict",
  POSITION_DUPLICATE: "conflict",
  POSITION_LIMIT_REACHED: "conflict",
  POSITION_NOT_FOUND: "not_found",
  ROLE_INSUFFICIENT: "forbidden",
  VERSION_CONFLICT: "conflict",
}

const GOAL_ERROR_CODES: Record<
  GoalError["code"],
  "bad_request" | "forbidden" | "not_found" | "conflict"
> = {
  GOAL_LIMIT_REACHED: "conflict",
  GOAL_NOT_FOUND: "not_found",
  GROUP_NOT_FOUND: "not_found",
  ID_ALREADY_EXISTS: "conflict",
  INVALID_REQUEST: "bad_request",
  ROLE_INSUFFICIENT: "forbidden",
  VERSION_CONFLICT: "conflict",
}
