import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import { CategoryKind } from "@domain/categories"
import { TransactionKind } from "@domain/transactions"
import app from "@i18n/app/en.ts"
import type { AccountItem } from "../state/accounts.ts"
import type { CategoryItem } from "../state/categories.ts"
import type { TransactionItem } from "../state/transactions.ts"
import type { TransferItem } from "../state/transfers.ts"
import { deletedListRows, type EntryListInput, entryListRows } from "./entry-list-rows.ts"

const t = createTranslator({ language: `en`, catalogs: [{ source: app }] })
const other = createTranslator({ language: `en`, catalogs: [{ source: app }] })
const none = { entries: new Map(), transfers: new Set<string>() }

const wallet = { id: "a-eur", name: "Wallet", currency: "EUR", archivedAt: null } as AccountItem
const food = {
  id: "c-food",
  name: "Food",
  parentId: null,
  kind: CategoryKind.EXPENSE,
} as CategoryItem
const accounts = [wallet]
const categories = [food]

const entry = (id: string, date: string): TransactionItem => ({
  id,
  groupId: "g-1",
  accountId: wallet.id,
  categoryId: food.id,
  kind: TransactionKind.EXPENSE,
  accountAmount: -450,
  amount: -450,
  currency: "EUR",
  converted: false,
  memo: id,
  date,
  tagIds: [],
  version: 1,
  changeSequence: "1",
  createdByUserId: 7,
  updatedByUserId: 7,
  createdAt: `${date}T08:00:00.000Z`,
  updatedAt: `${date}T08:00:00.000Z`,
})

const transfer = {
  id: "tr-1",
  fromAccountId: wallet.id,
  toAccountId: "a-gone",
  sentAmount: 100,
  receivedAmount: 100,
  converted: false,
  memo: "",
  date: "2026-11-14",
  version: 1,
  createdByUserId: 7,
  createdAt: "2026-11-14T08:00:00.000Z",
} as TransferItem

const transactions = [entry("t-old", "2026-11-01"), entry("t-new", "2026-11-13")]
const transfers = [transfer]
const input: EntryListInput = {
  t,
  accounts,
  categories,
  youId: 1,
  members: null,
  transactions,
  transfers,
}

describe("entryListRows", () => {
  it("sorts entries and transfers together, the latest date first", () => {
    expect(entryListRows(input, none).map((row) => row.id)).toEqual(["tr-1", "t-new", "t-old"])
  })

  it("gives back the same rows, without rebuilding, when only a filter changed", () => {
    // A keystroke in a filter re-renders the view with the stores' same arrays.
    const first = entryListRows({ ...input }, { entries: new Map(), transfers: new Set() })
    expect(entryListRows({ ...input }, { entries: new Map(), transfers: new Set() })).toBe(first)
  })

  it("rebuilds when any of its inputs changes", () => {
    const rebuilt = [
      { ...input, transactions: [...transactions] },
      { ...input, transfers: [...transfers] },
      { ...input, accounts: [...accounts] },
      { ...input, categories: [...categories] },
      { ...input, t: other },
      { ...input, youId: 2 },
      { ...input, members: [] },
    ].map((changed) => {
      // Each change is compared with the rows cached just before it.
      const before = entryListRows(input, none)
      return entryListRows(changed, none) !== before
    })
    expect(rebuilt).toEqual(rebuilt.map(() => true))
  })

  it("shows a gone mark as soon as the queue holds one, and drops it with the queue's entry", () => {
    const first = entryListRows(input, none)
    const marked = entryListRows(input, {
      entries: new Map([["t-new", "account" as const]]),
      transfers: new Set(["tr-1"]),
    })
    expect(marked).not.toBe(first)
    expect(marked.map((row) => row.gone)).toEqual([true, "account", null])
    expect(entryListRows(input, none).map((row) => row.gone)).toEqual([false, null, null])
  })

  it("moves a gone mark to another entry when the queue's marks change at the same size", () => {
    entryListRows(input, {
      entries: new Map([["t-new", "account" as const]]),
      transfers: new Set(),
    })
    const moved = entryListRows(input, {
      entries: new Map([["t-old", "account" as const]]),
      transfers: new Set(),
    })
    expect(moved.map((row) => row.gone)).toEqual([false, null, "account"])
  })

  it("names an unknown side of a transfer and keeps its known one", () => {
    const [row] = entryListRows(input, none)
    expect(row).toMatchObject({ fromAccountName: "Wallet", toAccountName: "Unknown" })
  })

  it("gives no rows for no entries", () => {
    expect(entryListRows({ ...input, transactions: [], transfers: [] }, none)).toEqual([])
  })
})

describe("deletedListRows", () => {
  const deleted = [{ ...entry("t-del", "2026-11-02"), deletedAt: "2026-11-05T00:00:00.000Z" }]
  const later = { ...transfer, id: "tr-del", deletedAt: "2026-11-06T00:00:00.000Z" }

  it("sorts entries and transfers by when they were deleted, the latest first", () => {
    const rows = deletedListRows({ ...input, transactions: deleted, transfers: [later] })
    expect(rows.map((row) => row.id)).toEqual(["tr-del", "t-del"])
  })

  it("gives back the same rows for the same lists", () => {
    const lists = { ...input, transactions: deleted, transfers: [later] }
    expect(deletedListRows({ ...lists })).toBe(deletedListRows(lists))
  })
})
