/** `transactionRow` and the delete toast: how a stored entry becomes what the screens draw. */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import { CategoryKind } from "@domain/categories"
import { TransactionKind } from "@domain/transactions"
import app from "@i18n/app/en.ts"
import type { TransactionItem } from "../state/transactions.ts"
import { type RowContext, transactionRow, transactionUndoText } from "./transaction-rows.ts"

/** The `app` catalog's English, as a screen without a provider reads it. */
const EN = createTranslator({ language: `en`, catalogs: [{ source: app }] })

const context: RowContext = {
  t: EN,
  accounts: [{ id: "a-eur", name: "Wallet", currency: "EUR", archived: false }],
  categories: [
    { id: "c-food", name: "Food", parentId: null, kind: CategoryKind.EXPENSE, archived: false },
    {
      id: "c-coffee",
      name: "Coffee",
      parentId: "c-food",
      kind: CategoryKind.EXPENSE,
      archived: false,
    },
  ],
  youId: 1,
  members: [{ userId: 7, name: "Maya Chen" }],
}

const entry: TransactionItem = {
  id: "t-1",
  groupId: "g-1",
  accountId: "a-eur",
  categoryId: "c-coffee",
  kind: TransactionKind.EXPENSE,
  accountAmount: -450,
  amount: -450,
  currency: "EUR",
  converted: false,
  memo: "Latte",
  date: "2026-11-13",
  tagIds: [],
  version: 1,
  changeSequence: "1",
  createdByUserId: 7,
  updatedByUserId: 7,
  createdAt: "2026-11-13T08:00:00.000Z",
  updatedAt: "2026-11-13T08:00:00.000Z",
}

describe("transactionRow", () => {
  it("names the account, the category with its parent, and the member who added it", () => {
    const row = transactionRow(entry, context)
    expect(row.accountName).toBe("Wallet")
    expect(row.accountCurrency).toBe("EUR")
    expect(row.categoryName).toBe("Food › Coffee")
    expect(row.categoryParentId).toBe("c-food")
    expect(row.author).toBe("Maya Chen")
    expect(row.queued).toBe(false)
  })

  it("shows an account or category the device does not know as Unknown, with no second amount", () => {
    const row = transactionRow(
      { ...entry, accountId: "a-gone", categoryId: "c-gone", currency: "USD" },
      context,
    )
    expect(row.accountName).toBe("Unknown")
    expect(row.categoryName).toBe("Unknown")
    expect(row.accountCurrency).toBe("USD")
  })

  it("marks an entry the server has not converted yet as queued, a new one or an offline edit", () => {
    const foreign = { ...entry, amount: -500, currency: "USD", converted: true }
    const queued = (over: Partial<TransactionItem>) =>
      transactionRow({ ...foreign, ...over }, context).queued
    expect(queued({ version: 0, accountAmount: 0 })).toBe(true)
    expect(queued({ version: 3, accountAmount: 0 })).toBe(true)
    expect(queued({ version: 3, accountAmount: -450 })).toBe(false)
  })

  describe("otherParts", () => {
    const part = (categoryId: string) => ({ categoryId, amount: -150, accountAmount: -150 })
    const others = (parts?: TransactionItem["parts"]) =>
      transactionRow({ ...entry, parts }, context).otherParts

    it("is absent for an entry cached before splits, with no parts field", () => {
      expect(transactionRow(entry, context).otherParts).toBeUndefined()
    })

    it("is absent for no parts and for one part", () => {
      expect(others([])).toBeUndefined()
      expect(others([part("c-coffee")])).toBeUndefined()
    })

    it("counts the parts beyond the first, and keeps the first category's name", () => {
      expect(others([part("c-coffee"), part("c-food")])).toBe(1)
      const four = [part("c-coffee"), part("c-food"), part("c-food"), part("c-food")]
      expect(transactionRow({ ...entry, parts: four }, context)).toMatchObject({
        otherParts: 3,
        categoryName: "Food › Coffee",
      })
    })

    it("counts the parts of a split entry whose category is unknown", () => {
      const row = transactionRow(
        { ...entry, categoryId: "c-gone", parts: [part("c-gone"), part("c-food")] },
        context,
      )
      expect(row).toMatchObject({ otherParts: 1, categoryName: "Unknown" })
    })
  })

  it("names a subcategory whose parent the device does not know by its own name", () => {
    const orphan = { ...context.categories[1], parentId: "c-gone" }
    const row = transactionRow(entry, { ...context, categories: [orphan] })
    expect(row.categoryName).toBe("Coffee")
    expect(row.categoryParentId).toBe("c-gone")
  })

  it("marks an entry the server has not taken yet as queued", () => {
    expect(transactionRow({ ...entry, version: 0 }, context).queued).toBe(true)
  })

  it("lists each part's category and the parent of a subcategory part, for the list filter (#709)", () => {
    const part = { amount: -200, accountAmount: -200 }
    const row = transactionRow({
      ...entry,
      parts: [{ ...part, categoryId: "c-coffee" }, { ...part, categoryId: "c-food" }],
    }, context)
    expect(row.partCategoryIds).toEqual(["c-coffee", "c-food", "c-food"])
  })

  it("adds nothing for an entry with no parts or an empty list of them (#709)", () => {
    expect(transactionRow(entry, context).partCategoryIds).toBeUndefined()
    expect(transactionRow({ ...entry, parts: [] }, context).partCategoryIds).toEqual([])
  })

  it("says the kind of each category the entry counts in, skipping one the device does not know", () => {
    const salary = {
      id: "c-pay",
      name: "Salary",
      parentId: null,
      kind: CategoryKind.INCOME,
      archived: true,
    }
    const known = { ...context, categories: [...context.categories, salary] }
    const part = { amount: -200, accountAmount: -200 }

    expect(transactionRow(entry, known).categoryKinds).toEqual([CategoryKind.EXPENSE])
    expect(
      transactionRow({
        ...entry,
        parts: [{ ...part, categoryId: "c-coffee" }, { ...part, categoryId: "c-pay" }],
      }, known).categoryKinds,
    ).toEqual([CategoryKind.EXPENSE, CategoryKind.INCOME])
    expect(transactionRow({ ...entry, categoryId: "c-gone" }, known).categoryKinds).toEqual([])
  })

  it("keeps the id of a part whose category the device does not know, with no parent (#709)", () => {
    const parts = [{ categoryId: "c-gone", amount: -450, accountAmount: -450 }]
    expect(transactionRow({ ...entry, parts }, context).partCategoryIds).toEqual(["c-gone"])
  })
})

describe("transactionUndoText", () => {
  it("names the deleted entry by its amount and category", () => {
    const { accounts, categories, youId, members } = context
    const text = transactionUndoText({ accounts, categories, youId, members }, "en")
    const body = text.body(EN, { transaction: entry } as never).replace(/[⁨⁩]/g, "")
    expect(text.title(EN, { transaction: entry } as never)).toBe("Transaction deleted")
    expect(body).toBe("€4.50 in Food › Coffee is deleted.")
  })
})
