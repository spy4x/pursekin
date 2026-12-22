import type { CategoryKind } from "@domain/categories"
import { categoryFitsKind, type TransactionKind } from "@domain/transactions"

/** A part as the form holds it: positive, and either field empty until the person fills it. */
export interface FormPart {
  categoryId: string | null
  amount: number | null
}

/** A part as the server stores it: signed like the entry's amount. */
interface StoredPart {
  categoryId: string
  amount: number
}

/** The form's parts for a stored entry: absolute amounts; none for an entry that is not split. */
export function formParts(parts: readonly StoredPart[] | undefined): FormPart[] {
  return (parts ?? []).map((part) => ({
    categoryId: part.categoryId,
    amount: Math.abs(part.amount),
  }))
}

/** Whether two splits hold the same parts in the same order. */
export function sameParts(a: readonly FormPart[], b: readonly FormPart[]): boolean {
  return a.length === b.length &&
    a.every((part, at) => part.categoryId === b[at].categoryId && part.amount === b[at].amount)
}

/** The parts' categories follow the kind as the entry's own does: one that no longer fits is cleared. */
export function clearUnfitParts(
  parts: readonly FormPart[],
  kind: TransactionKind,
  categoryKind: (categoryId: string) => CategoryKind | undefined,
): FormPart[] {
  return parts.map((part) => {
    const of = part.categoryId === null ? undefined : categoryKind(part.categoryId)
    return of !== undefined && !categoryFitsKind(kind, of) ? { ...part, categoryId: null } : part
  })
}

/** Whether a part has no category; the first is the entry's own, `categoryId`. */
export function partLacksCategory(
  parts: readonly FormPart[],
  categoryId: string | null,
): boolean {
  return parts.some((part, at) => (at === 0 ? categoryId : part.categoryId) === null)
}

/** What the server is sent for a complete split: the first part's category is the entry's own. */
export function partsPayload(parts: readonly FormPart[], categoryId: string): StoredPart[] {
  return parts.map((part, at) => ({
    categoryId: at === 0 ? categoryId : part.categoryId!,
    amount: part.amount!,
  }))
}
