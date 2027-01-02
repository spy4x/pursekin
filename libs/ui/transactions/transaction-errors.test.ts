import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { TransactionKind } from "@domain/transactions"
import { errorsAfterChange } from "./transaction-errors.ts"

const form = {
  kind: TransactionKind.EXPENSE,
  amount: null as number | null,
  currency: null as string | null,
  accountAmount: null as number | null,
  accountId: null as string | null,
  categoryId: null as string | null,
  date: "2026-11-12",
  memo: "",
  tagIds: [] as string[],
  parts: [] as { categoryId: string | null; amount: number | null }[],
}
const errors = {
  amount: "amount",
  currency: "currency",
  accountAmount: "accountAmount",
  account: "account",
  category: "category",
  date: "date",
  memo: "memo",
  parts: "parts",
  form: "form",
  noRate: false,
}

describe("errorsAfterChange", () => {
  const changes: [keyof typeof errors, Partial<typeof form>][] = [
    ["amount", { amount: 1 }],
    ["currency", { currency: "EUR" }],
    ["accountAmount", { accountAmount: 1 }],
    ["account", { accountId: "a" }],
    ["category", { categoryId: "c" }],
    ["date", { date: "2026-11-13" }],
    ["memo", { memo: "x" }],
    ["parts", { parts: [] }],
  ]
  for (const [name, next] of changes) {
    it(`drops only the ${name} error when that field changes`, () => {
      expect(errorsAfterChange(errors, form, { ...form, ...next }))
        .toEqual({ ...errors, [name]: null })
    })
  }

  it("keeps the account amount's error while the date has no rate", () => {
    const noRate = { ...errors, noRate: true }
    expect(errorsAfterChange(noRate, form, { ...form, accountAmount: 1 })).toEqual(noRate)
  })
})
