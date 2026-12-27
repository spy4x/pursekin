import type { ListRow } from "@ui/transactions/transaction-parts.tsx"
import type { CategoryItem } from "../state/categories.ts"
import type { AccountItem } from "../state/accounts.ts"
import { byDate, byDeletedAt } from "../state/transaction-order.ts"
import type { TransactionItem } from "../state/transactions.ts"
import type { TransferItem } from "../state/transfers.ts"
import {
  type RowContext,
  transactionAccounts,
  transactionCategories,
  transactionRow,
} from "./transaction-rows.ts"
import { transferRow } from "./transfer-rows.ts"

/** What the rows are built from. The arrays are the stores' own, so their identity is the data's. */
export interface EntryListInput {
  t: RowContext["t"]
  accounts: readonly AccountItem[]
  categories: readonly CategoryItem[]
  youId: number | null
  members: RowContext["members"]
  transactions: readonly TransactionItem[]
  transfers: readonly TransferItem[]
}

export interface GoneMarks {
  entries: ReadonlyMap<string, "account" | "category">
  transfers: ReadonlySet<string>
}

function sameInputs(a: EntryListInput, b: EntryListInput): boolean {
  return a.t === b.t && a.accounts === b.accounts && a.categories === b.categories &&
    a.youId === b.youId && a.members === b.members && a.transactions === b.transactions &&
    a.transfers === b.transfers
}

function sameGone(a: GoneMarks, b: GoneMarks): boolean {
  return a.entries.size === b.entries.size && a.transfers.size === b.transfers.size &&
    [...a.entries].every(([id, kind]) => b.entries.get(id) === kind) &&
    [...a.transfers].every((id) => b.transfers.has(id))
}

function rowContext(input: EntryListInput): RowContext {
  return {
    t: input.t,
    accounts: transactionAccounts(input.accounts),
    categories: transactionCategories(input.categories),
    youId: input.youId,
    members: input.members,
  }
}

let listed: { input: EntryListInput; gone: GoneMarks; rows: ListRow[] } | undefined

/**
 * The entries and transfers as one sorted list. The same data (by identity, the gone marks by
 * content) gives back the same array, so a keystroke in a filter neither rebuilds nor re-sorts it.
 */
export function entryListRows(input: EntryListInput, gone: GoneMarks): ListRow[] {
  if (listed && sameInputs(listed.input, input) && sameGone(listed.gone, gone)) return listed.rows
  const context = rowContext(input)
  const rows = [
    ...input.transactions.map((entry): ListRow => ({
      ...transactionRow(entry, context),
      gone: gone.entries.get(entry.id) ?? null,
    })),
    ...input.transfers.map((transfer): ListRow => ({
      ...transferRow(transfer, context),
      gone: gone.transfers.has(transfer.id),
    })),
  ].sort(byDate)
  listed = { input, gone, rows }
  return rows
}

let deletedListed: { input: EntryListInput; rows: ListRow[] } | undefined

/** The deleted entries and transfers, newest deleted first, kept the same way as the list. */
export function deletedListRows(input: EntryListInput): ListRow[] {
  if (deletedListed && sameInputs(deletedListed.input, input)) return deletedListed.rows
  const context = rowContext(input)
  const rows = [
    ...input.transactions.map((entry) => transactionRow(entry, context)),
    ...input.transfers.map((transfer) => transferRow(transfer, context)),
  ].sort(byDeletedAt)
  deletedListed = { input, rows }
  return rows
}
