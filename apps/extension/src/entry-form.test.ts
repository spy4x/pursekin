import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import { ApiFailure } from "./api.ts"
import { draftValue, entryFields, refusalErrors } from "./entry-form.ts"

const ACCOUNTS = [
  { id: `old`, name: `Old card`, currency: `USD`, archived: true },
  { id: `card`, name: `Card`, currency: `EUR`, archived: false },
  { id: `cash`, name: `Cash`, currency: `USD`, archived: false },
]
const CATEGORIES = [
  { id: `food`, name: `Food`, kind: CategoryKind.EXPENSE, parentId: null, archived: false },
  { id: `gone`, name: `Gone`, kind: CategoryKind.EXPENSE, parentId: null, archived: true },
  { id: `pay`, name: `Salary`, kind: CategoryKind.INCOME, parentId: null, archived: false },
]
const LISTS = { accounts: ACCOUNTS, categories: CATEGORIES, today: `2026-12-21` }

describe(`draftValue`, () => {
  it(`fills the form from the read: amount, currency, date and the merchant as memo`, () => {
    const draft = {
      merchant: `Bookshop`,
      total: 1250,
      currency: `USD`,
      date: `2026-12-20`,
      items: [],
      repeat: null,
    }

    const value = draftValue({ ...LISTS, draft, kept: {} })

    expect(value).toMatchObject({
      kind: 1,
      amount: 1250,
      currency: `USD`,
      date: `2026-12-20`,
      memo: `Bookshop`,
      accountId: `card`,
      categoryId: null,
    })
  })

  it(`starts blank without a read: today, the account's currency, the last account and category`, () => {
    const value = draftValue({
      ...LISTS,
      draft: null,
      kept: { accountId: `cash`, categoryId: `food` },
    })

    expect(value).toMatchObject({
      amount: null,
      currency: `USD`,
      date: `2026-12-21`,
      memo: ``,
      accountId: `cash`,
      categoryId: `food`,
    })
  })

  it(`skips a remembered account or category that was archived or deleted since`, () => {
    const value = draftValue({
      ...LISTS,
      draft: null,
      kept: { accountId: `old`, categoryId: `gone` },
    })

    expect(value.accountId).toBe(`card`)
    expect(value.categoryId).toBe(null)
  })
})

describe(`entryFields`, () => {
  const blank = draftValue({
    ...LISTS,
    draft: null,
    kept: { accountId: `card`, categoryId: `food` },
  })

  it(`names each missing field instead of sending`, () => {
    const checked = entryFields({ ...blank, categoryId: null }, LISTS)

    expect(`errors` in checked && checked.errors).toMatchObject({
      amount: `TransactionMessages.amountRequired`,
      category: `TransactionMessages.categoryRequired`,
    })
  })

  it(`asks for the account's amount when the currency is not the account's`, () => {
    const checked = entryFields({ ...blank, amount: 1250, currency: `USD` }, LISTS)

    expect(`errors` in checked && checked.errors.accountAmount).toBe(
      `TransactionMessages.amountRequired`,
    )
  })

  it(`refuses a memo over 500 characters`, () => {
    const checked = entryFields({ ...blank, amount: 1250, memo: `x`.repeat(501) }, LISTS)

    expect(`errors` in checked && checked.errors.memo).toEqual({
      key: `TransactionMessages.memoTooLong`,
      values: { max: 500, count: 501 },
    })
  })

  it(`sends a complete entry with the memo trimmed and the account's amount when converted`, () => {
    const checked = entryFields(
      { ...blank, amount: 1250, currency: `USD`, accountAmount: 1100, memo: ` Bookshop ` },
      LISTS,
    )

    expect(checked).toEqual({
      fields: {
        accountId: `card`,
        categoryId: `food`,
        kind: 1,
        amount: 1250,
        currency: `USD`,
        accountAmount: 1100,
        date: `2026-12-21`,
        memo: `Bookshop`,
      },
    })
  })

  it(`sends a split's parts, the first under the entry's category`, () => {
    const parts = [{ categoryId: null, amount: 1000 }, { categoryId: `food`, amount: 250 }]
    const checked = entryFields({ ...blank, amount: 1250, parts }, LISTS)

    expect(`fields` in checked && checked.fields.parts).toEqual([
      { categoryId: `food`, amount: 1000 },
      { categoryId: `food`, amount: 250 },
    ])
  })
})

describe(`refusalErrors`, () => {
  it(`shows a refusal above the form, and an unreachable server in words`, () => {
    const answer = { message: `m`, status: 403, reason: `ROLE_INSUFFICIENT` }

    expect(refusalErrors(new ApiFailure(`ROLE_INSUFFICIENT`, answer)).form).toEqual({
      error: answer,
    })
    expect(refusalErrors(new ApiFailure(`UNREACHABLE`)).form).toBe(`Clipper.unreachable`)
  })
})
