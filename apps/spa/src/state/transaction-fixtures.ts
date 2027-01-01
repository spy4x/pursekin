import { TransactionKind } from "@domain/transactions"
import type { TransactionItem } from "./transactions.ts"

/** A stored expense of the test household, as the server sends it. */
export function entry(id: string, overrides: Partial<TransactionItem> = {}): TransactionItem {
  return {
    id,
    groupId: "g-1",
    accountId: "a-usd",
    categoryId: "c-food",
    kind: TransactionKind.EXPENSE,
    accountAmount: -1200,
    amount: -1200,
    currency: "USD",
    converted: false,
    memo: "",
    date: "2026-11-10",
    tagIds: [],
    version: 1,
    changeSequence: "1",
    createdByUserId: 1,
    updatedByUserId: 1,
    createdAt: "2026-11-10T08:00:00.000Z",
    updatedAt: "2026-11-10T08:00:00.000Z",
    deletedAt: null,
    ...overrides,
  }
}
