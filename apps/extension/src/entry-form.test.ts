import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import { TransactionKind } from "@domain/transactions"
import { draftValue, entryFields } from "./entry-form.ts"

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
  it(`leaves an expense uncategorized after income or a deleted category`, () => {
    for (const categoryId of [`pay`, `deleted`]) {
      expect(draftValue({ ...LISTS, draft: null, kept: { categoryId } }).categoryId).toBeNull()
    }
  })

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

  it(`rejects income categories on expenses and repeats but accepts income and refunds`, () => {
    const value = { ...blank, amount: 1250, categoryId: `pay` }
    for (const every of [null, `month`] as const) {
      expect(entryFields(value, LISTS, every)).toMatchObject({
        errors: { category: `TransactionMessages.categoryRequired` },
      })
      for (const categoryId of [`pay`, `food`]) {
        const income = { ...value, categoryId, kind: TransactionKind.INCOME }
        expect(entryFields(income, LISTS, every)).toMatchObject({ fields: { categoryId } })
      }
    }
  })

  it(`rejects an income or missing category in an expense split`, () => {
    for (const categoryId of [`pay`, `deleted`, null]) {
      const parts = [{ categoryId: null, amount: 1000 }, { categoryId, amount: 250 }]
      expect(entryFields({ ...blank, amount: 1250, parts }, LISTS)).toMatchObject({
        errors: { parts: `TransactionMessages.categoryRequired` },
      })
    }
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

    expect(checked).toMatchObject({
      fields: {
        parts: [{ categoryId: `food`, amount: 1000 }, { categoryId: `food`, amount: 250 }],
      },
    })
  })

  for (
    const [every, date, rrule] of [
      [`week`, `2026-12-21`, `FREQ=WEEKLY;INTERVAL=1;BYDAY=MO`],
      [`month`, `2026-12-21`, `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=21`],
      [`month`, `2026-12-28`, `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=28`],
      [`month`, `2026-12-29`, `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=-1`],
      [`month`, `2026-12-31`, `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=-1`],
      [`year`, `2026-12-21`, `FREQ=YEARLY;INTERVAL=1`],
    ] as const
  ) {
    it(`sends the rule that repeats the entry each ${every} from ${date}`, () => {
      const value = { ...blank, amount: 1250, date, memo: ` Streaming ` }

      expect(entryFields(value, LISTS, every)).toEqual({
        fields: {
          accountId: `card`,
          categoryId: `food`,
          kind: 1,
          amount: 1250,
          currency: `EUR`,
          memo: `Streaming`,
          rrule,
          startDate: date,
        },
      })
    })
  }

  it(`asks for and sends the account's amount of a repeating entry in another currency`, () => {
    const value = { ...blank, amount: 1250, currency: `USD` }

    expect(entryFields(value, LISTS, `month`)).toMatchObject({
      errors: { accountAmount: `TransactionMessages.amountRequired` },
    })
    expect(entryFields({ ...value, accountAmount: 1100 }, LISTS, `month`)).toMatchObject({
      fields: { currency: `USD`, accountAmount: 1100 },
    })
  })

  it(`leaves out an account's amount typed before the currency became the account's`, () => {
    const checked = entryFields({ ...blank, amount: 1250, accountAmount: 9 }, LISTS, `month`)

    expect(`fields` in checked && `accountAmount` in checked.fields).toBe(false)
  })

  it(`refuses a yearly repeat from 29 February, under the date`, () => {
    const value = { ...blank, amount: 1250, date: `2028-02-29` }

    expect(entryFields(value, LISTS, `year`)).toMatchObject({
      errors: { date: `RecurringMessages.leapDay` },
    })
    expect(entryFields(value, LISTS, `month`)).toHaveProperty(`fields`)
    expect(entryFields(value, LISTS)).toHaveProperty(`fields`)
  })

  for (const every of [`week`, `month`, `year`] as const) {
    it(`refuses a ${every}ly repeat starting 366 days ago, under the date`, () => {
      const value = { ...blank, amount: 1250, date: `2025-12-20` }

      expect(entryFields(value, LISTS, every)).toMatchObject({
        errors: { date: `RecurringMessages.startTooOld` },
      })
    })
  }

  for (
    const [name, date, every] of [
      [`a repeat starting exactly 365 days ago`, `2025-12-21`, `month`],
      [`a repeat starting in the future`, `2027-03-01`, `month`],
      [`an ordinary purchase years old`, `2019-05-04`, null],
    ] as const
  ) {
    it(`accepts ${name}`, () => {
      expect(entryFields({ ...blank, amount: 1250, date }, LISTS, every)).toHaveProperty(`fields`)
    })
  }

  it(`names the leap day before the age of a yearly repeat from an old 29 February`, () => {
    const value = { ...blank, amount: 1250, date: `2024-02-29` }

    expect(entryFields(value, LISTS, `year`)).toMatchObject({
      errors: { date: `RecurringMessages.leapDay` },
    })
    expect(entryFields(value, LISTS, `month`)).toMatchObject({
      errors: { date: `RecurringMessages.startTooOld` },
    })
  })

  it(`refuses to repeat a split, under the split`, () => {
    const parts = [{ categoryId: null, amount: 1000 }, { categoryId: `food`, amount: 250 }]

    expect(entryFields({ ...blank, amount: 1250, parts }, LISTS, `month`)).toMatchObject({
      errors: { parts: `Clipper.repeatSplit` },
    })
  })
})
