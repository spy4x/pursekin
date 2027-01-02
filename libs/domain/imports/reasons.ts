import type { FieldErrors } from "@spy4x/validation"

/**
 * Why a check refuses a row or a review leaves one out: a stable code with the values its words
 * need, never a sentence, so each person reads it in their own language
 * (`libs/ui/imports/import-reasons.ts` holds the words). Remove no code while an open page may
 * still show it; a page reads a code it does not know as "Skipped".
 */
export const IMPORT_REASON_CODES = [
  // A review leaves a valid row out.
  "savedBefore",
  "deletedBefore",
  "matchesTransfer",
  "noteTitleTaken",
  "positionHeld",
  "listedTwice",
  // The row does not fit the household. The values are `held` and `stated`, two currency codes.
  "accountCurrency",
  "fromCurrency",
  "toCurrency",
  // A check refuses the row, or a review finds both accounts are one.
  "sameAccount",
  "lineUnreadable",
  "dateInvalid",
  "currencyMissing",
  "amountZero",
  "transferNegative",
  "foreignSign",
  // The value `field` is the field's key, which the page names.
  "accountIsPayee",
  "amountInvalid",
  "amountDecimals",
  "fieldEmpty",
  "fieldTooLong",
  "fieldUnsafe",
  "fieldInvalid",
] as const

export type ImportReasonCode = typeof IMPORT_REASON_CODES[number]

/** One reason: its code, and the values that code's words name. */
export interface ImportReason {
  code: ImportReasonCode
  values?: Record<string, string | number>
}

/** A reason about one field of the row, named by its key. */
export function fieldReason(code: ImportReasonCode, field: string, max?: number): ImportReason {
  return { code, values: max === undefined ? { field } : { field, max } }
}

/** What a shared schema refused, as one reason per field. */
export function fieldReasons(errors: FieldErrors): ImportReason[] {
  return Object.entries(errors).map(([field, { code, values }]) => {
    if (code === "required") return fieldReason("fieldEmpty", field)
    if (code === "maxLength" && typeof values?.rule === "number") {
      return fieldReason("fieldTooLong", field, values.rule)
    }
    const unsafe = code === "unsafeCharacters" || code === "unstorableCharacters"
    return fieldReason(unsafe ? "fieldUnsafe" : "fieldInvalid", field)
  })
}
