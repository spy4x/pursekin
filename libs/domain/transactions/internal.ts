import { TRANSACTION_PARTS_MAX, TRANSACTION_TAG_MAX } from "./limits.ts"
import { TransactionError } from "./errors.ts"
import { type TransactionPartsProblem } from "./schemas.ts"

/** The refusal of an entry with more than {@link TRANSACTION_TAG_MAX} distinct tags. */
export function tooManyTags(): TransactionError {
  return new TransactionError(
    "INVALID_REQUEST",
    `An entry can carry at most ${TRANSACTION_TAG_MAX} tags`,
    { tagIds: { code: "transactionTags", values: { rule: TRANSACTION_TAG_MAX } } },
  )
}

/**
 * The refusal of a split's parts, as a field error on `parts`. `partsStale` is an update that left
 * `parts` out and no longer fits the stored ones.
 */
export function partsRefusal(problem: TransactionPartsProblem | "partsStale"): TransactionError {
  return new TransactionError("INVALID_REQUEST", `The parts of a split entry are not valid`, {
    parts: problem === "partsCount"
      ? { code: problem, values: { rule: TRANSACTION_PARTS_MAX } }
      : { code: problem },
  })
}

/** The later of two calendar days, either of which may be missing. */
export function newer(a: string | null, b: string | null): string | null {
  return a === null || (b !== null && b > a) ? b : a
}
