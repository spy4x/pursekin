/**
 * Matching helpers for the bank statement import review (`statement-import.ts`): key counting,
 * nearest-day 1-to-1 matching within the transfer window, and formatting a likely-duplicate skip.
 *
 * @module
 */
import type { ImportReason } from "@domain/imports"
import { TRANSFER_MATCH_DAYS } from "@domain/transactions"

/** Maximum code points in a likely-duplicate entry label shown in the review table. */
const ENTRY_LABEL_MAX_CHARS = 40

/** A review skip for a row likely matching an existing typed or repeating entry. */
export function skipMatchesEntry(entry: string, date: string): ImportReason {
  return { code: `matchesEntry`, values: { entry, date } }
}

/**
 * The label for a matched typed or repeating entry: its memo with whitespace collapsed, or its
 * category name when the memo is empty, truncated cleanly by Unicode code points to at most 40
 * characters without a trailing space before the ellipsis.
 */
export function entryLabel(memo: string, categoryName: string): string {
  const raw = memo.replace(/\s+/g, ` `).trim() || categoryName.replace(/\s+/g, ` `).trim()
  const chars = Array.from(raw)
  return chars.length > ENTRY_LABEL_MAX_CHARS
    ? `${chars.slice(0, ENTRY_LABEL_MAX_CHARS - 1).join(``).trimEnd()}…`
    : raw
}

/**
 * Index input positions by amount and day. Each call consumes the nearest free item, breaking
 * ties by input order. Only the head of each day's queue within the match window can win.
 */
export function transferMatcher<T extends { amount: string; day: number }>(items: readonly T[]) {
  const amounts = new Map<string, Map<number, number[]>>()
  // Build backwards so pop() takes the first item without moving the rest.
  for (let index = items.length - 1; index >= 0; index--) {
    const { amount, day } = items[index]
    const days = amounts.get(amount) ?? new Map<number, number[]>()
    amounts.set(amount, days)
    const positions = days.get(day) ?? []
    positions.push(index)
    days.set(day, positions)
  }
  return (amount: string, day: number, exactDistance?: number): T | undefined => {
    const days = amounts.get(amount)
    if (!days) return undefined
    const start = exactDistance ?? 0
    const end = exactDistance ?? TRANSFER_MATCH_DAYS
    for (let distance = start; distance <= end; distance++) {
      const before = days.get(day - distance)
      const after = days.get(day + distance)
      const queue = (before?.at(-1) ?? Infinity) < (after?.at(-1) ?? Infinity) ? before : after
      const index = queue?.pop()
      if (index !== undefined) return items[index]
    }
  }
}

/** How many of each key are left to match. */
export class Counter {
  private readonly counts = new Map<string, number>()

  add(key: string): void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1)
  }

  /** Takes one `key`, answering whether one was left. */
  take(key: string): boolean {
    const count = this.counts.get(key) ?? 0
    if (count === 0) return false
    this.counts.set(key, count - 1)
    return true
  }
}
