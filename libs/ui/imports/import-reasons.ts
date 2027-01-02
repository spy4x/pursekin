import type { Translator } from "@spy4x/platform/universal/i18n"
import { isolate } from "@spy4x/preact-ui/bdi"
import type { ImportReason, ImportReasonCode } from "@domain/imports"
import type { ImportKindWords } from "./import-kinds.ts"

/**
 * Why a row is refused or left out, in the person's language: the words of the reason's code, with
 * a field named by the kind. Every key is written out so the catalog check finds it.
 */
export function reasonText(
  t: Translator<string>,
  words: ImportKindWords,
  reason: ImportReason,
  formatDate?: (isoDate: string) => string,
): string {
  const values = {
    ...reason.values,
    field: words.field(String(reason.values?.field ?? ``), String(reason.values?.field ?? ``)),
  }
  const texts: Record<ImportReasonCode, () => string> = {
    savedBefore: () => t.t(`ImportReason.savedBefore`),
    matchesTransfer: () => t.t(`ImportReason.matchesTransfer`),
    matchesEntry: () => {
      const rawDate = String(reason.values?.date ?? ``)
      const date = formatDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? formatDate(rawDate) : rawDate
      return t.t(`ImportReason.matchesEntry`, {
        entry: isolate(String(reason.values?.entry ?? ``)),
        date: isolate(date),
      })
    },
    noteTitleTaken: () => t.t(`ImportReason.noteTitleTaken`),
    positionHeld: () => t.t(`ImportReason.positionHeld`),
    listedTwice: () => t.t(`ImportReason.listedTwice`),
    accountCurrency: () => t.t(`ImportReason.accountCurrency`, values),
    fromCurrency: () => t.t(`ImportReason.fromCurrency`, values),
    toCurrency: () => t.t(`ImportReason.toCurrency`, values),
    sameAccount: () => t.t(`ImportReason.sameAccount`),
    lineUnreadable: () => t.t(`ImportReason.lineUnreadable`),
    dateInvalid: () => t.t(`ImportReason.dateInvalid`),
    currencyMissing: () => t.t(`ImportReason.currencyMissing`),
    amountZero: () => t.t(`ImportReason.amountZero`),
    transferNegative: () => t.t(`ImportReason.transferNegative`),
    foreignSign: () => t.t(`ImportReason.foreignSign`),
    accountIsPayee: () => t.t(`ImportReason.accountIsPayee`, values),
    amountInvalid: () => t.t(`ImportReason.amountInvalid`, values),
    amountDecimals: () => t.t(`ImportReason.amountDecimals`, values),
    fieldEmpty: () => t.t(`ImportReason.fieldEmpty`, values),
    fieldTooLong: () => t.t(`ImportReason.fieldTooLong`, values),
    fieldUnsafe: () => t.t(`ImportReason.fieldUnsafe`, values),
    fieldInvalid: () => t.t(`ImportReason.fieldInvalid`, values),
  }
  // A page open across a deploy can meet a code it lacks, or the sentence an older server sent.
  const known = Object.hasOwn(texts, reason.code ?? ``)
  return known ? texts[reason.code]() : t.t(`ImportReason.skipped`)
}
