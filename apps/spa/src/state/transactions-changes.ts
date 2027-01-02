import { callQuery } from "../modules.ts"
import { byDate } from "./transaction-order.ts"
import type { TransactionItem } from "./transactions.ts"

/** One page of `group.changes`, as far as the entries go. */
interface ChangesPage {
  status: string
  through?: number
  more?: boolean
  upserts?: { transactions?: TransactionItem[] }
  tombstones?: { kind: string; id: string }[]
}

const FULL_READ_ATTEMPTS = 2

/**
 * Reads a household's live transactions across `group.changes` pages when no device copy is
 * active. Reconciles tombstones before upserts by id so edited or deleted rows do not linger,
 * retries once from cursor `0` on `too-old` after page 1, and throws on expired or non-advancing
 * cursors so a partial list is never returned as success.
 */
export async function fetchOnlineTransactions(groupId: string): Promise<TransactionItem[]> {
  const rows = new Map<string, TransactionItem>()
  let after = 0
  let attempts = 1
  for (;;) {
    const page = await callQuery<ChangesPage>("group.changes", { groupId, after })
    if (page.status === "too-old") {
      if (after > 0 && attempts < FULL_READ_ATTEMPTS) {
        rows.clear()
        after = 0
        attempts++
        continue
      }
      throw new Error("group.changes cursor expired")
    }
    if (page.status !== "changes") {
      throw new Error(`unexpected group.changes status: ${page.status}`)
    }
    for (const tombstone of page.tombstones ?? []) {
      if (tombstone.kind === "transactions") rows.delete(tombstone.id)
    }
    for (const item of page.upserts?.transactions ?? []) {
      rows.set(item.id, item)
    }
    if (!page.more) break
    if (page.through === undefined || page.through <= after) {
      throw new Error("group.changes cursor did not advance")
    }
    after = page.through
  }
  return [...rows.values()].sort(byDate)
}
