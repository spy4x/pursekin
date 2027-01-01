import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { TransactionKind } from "@domain/transactions"
import { entry } from "./transaction-fixtures.ts"
import { prefillEntry } from "./transactions.ts"

const accounts = [
  { id: "a-eur", currency: "EUR", isDefault: false, archivedAt: null },
  { id: "a-usd", currency: "USD", isDefault: true, archivedAt: null },
]

describe("prefillEntry", () => {
  it("takes kind, account, currency, category and date from the person's last entry, not its memo or tags", () => {
    const value = prefillEntry({
      accounts,
      categories: [],
      userId: 1,
      today: "2026-11-13",
      transactions: [
        entry("old", { createdAt: "2026-11-01T00:00:00.000Z", categoryId: "c-old" }),
        entry("last", {
          createdAt: "2026-11-11T00:00:00.000Z",
          accountId: "a-eur",
          currency: "JPY",
          categoryId: "c-salary",
          kind: TransactionKind.INCOME,
          date: "2026-11-09",
          memo: "kept out",
          tagIds: ["tag-trip"],
        }),
        entry("theirs", { createdAt: "2026-11-12T00:00:00.000Z", createdByUserId: 2 }),
      ],
    })

    expect(value).toEqual({
      kind: TransactionKind.INCOME,
      amount: null,
      currency: "JPY",
      accountAmount: null,
      accountId: "a-eur",
      categoryId: "c-salary",
      date: "2026-11-09",
      memo: "",
      tagIds: [],
      parts: [],
    })
  })

  it("starts from the default account, its currency, today, Expense and no category without one", () => {
    const value = prefillEntry({
      accounts,
      categories: [],
      userId: 1,
      today: "2026-11-13",
      transactions: [],
    })

    expect(value).toEqual({
      kind: TransactionKind.EXPENSE,
      amount: null,
      currency: "USD",
      accountAmount: null,
      accountId: "a-usd",
      categoryId: null,
      date: "2026-11-13",
      memo: "",
      tagIds: [],
      parts: [],
    })
  })

  it("starts from the default account when the last entry's account is archived", () => {
    const value = prefillEntry({
      accounts: [{ ...accounts[0], archivedAt: "2026-11-12T00:00:00.000Z" }, accounts[1]],
      categories: [],
      userId: 1,
      today: "2026-11-13",
      transactions: [entry("last", { accountId: "a-eur", currency: "EUR" })],
    })

    expect([value.accountId, value.currency, value.categoryId]).toEqual(["a-usd", "USD", null])
  })

  for (
    const [state, archivedAt, expected] of [
      ["archived", "2026-11-12T00:00:00.000Z", null],
      ["live", null, "c-food"],
      ["unknown", undefined, "c-food"],
    ] as const
  ) {
    it(`takes ${expected ?? "no category"} when the last entry's category is ${state}`, () => {
      const value = prefillEntry({
        accounts,
        categories: archivedAt === undefined ? [] : [{ id: "c-food", archivedAt }],
        userId: 1,
        today: "2026-11-13",
        transactions: [entry("last")],
      })

      expect(value.categoryId).toBe(expected)
    })
  }
})
