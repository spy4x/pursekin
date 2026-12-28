import { formParts, sameParts } from "./transaction-parts.ts"
import type {
  TransactionFormValue,
  TransactionItem,
  TransactionReferences,
} from "./transactions.ts"

/**
 * A saved entry as the person typed it: what the editor holds, and what two versions of an entry
 * are compared by. What the server computes (a converted amount, a part's share) is left out.
 */
export function fieldsOf(
  entry: TransactionItem,
  references: TransactionReferences,
): TransactionFormValue {
  const sameCurrency = entry.currency === references.accountCurrency(entry.accountId)
  return {
    kind: entry.kind,
    amount: Math.abs(entry.amount),
    currency: entry.currency,
    // A converted amount is the server's: the field stays empty, so an unchanged save keeps it. A
    // stated one is the person's own rate and shows.
    accountAmount: entry.converted || sameCurrency ? null : Math.abs(entry.accountAmount),
    accountId: entry.accountId,
    categoryId: entry.categoryId,
    date: entry.date,
    memo: entry.memo,
    tagIds: [...entry.tagIds],
    parts: formParts(entry.parts),
  }
}

/** Whether two tag sets hold the same tags, in any order. */
function sameTags(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id))
}

/** Whether two sets of typed fields say the same. */
export function sameFields(a: TransactionFormValue, b: TransactionFormValue): boolean {
  return a.kind === b.kind && a.amount === b.amount && a.currency === b.currency &&
    a.accountAmount === b.accountAmount && a.accountId === b.accountId &&
    a.categoryId === b.categoryId && a.date === b.date && a.memo === b.memo &&
    sameTags(a.tagIds, b.tagIds) && sameParts(a.parts, b.parts)
}
