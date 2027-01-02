import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { CategoryKind } from "@domain/categories"
import { type EntryRateLookup } from "./fields.ts"
import {
  type LedgerCategory,
  summarizeLedger,
  summarizeLedgerDays,
  summarizeLedgerMonths,
} from "./ledger.ts"
import { lookupFrom, rate } from "./test-helpers.ts"

describe("the ledger summary", () => {
  const food = "019a5b0e-1af5-7f04-8ae4-b1ee5d114001"
  const groceries = "019a5b0e-1af5-7f04-8ae4-b1ee5d114002"
  const rent = "019a5b0e-1af5-7f04-8ae4-b1ee5d114003"
  const salary = "019a5b0e-1af5-7f04-8ae4-b1ee5d114004"
  const categories: LedgerCategory[] = [
    { id: food, kind: CategoryKind.EXPENSE, parentId: null },
    { id: groceries, kind: CategoryKind.EXPENSE, parentId: food },
    { id: rent, kind: CategoryKind.EXPENSE, parentId: null },
    { id: salary, kind: CategoryKind.INCOME, parentId: null },
  ]
  const period = { currency: "EUR", from: "2026-11-01", to: "2026-11-30" }

  it("adds income, spending per category with parents including children, and net (R13)", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: salary, currency: "EUR", date: "2026-11-01", amount: 300000 },
        { categoryId: groceries, currency: "EUR", date: "2026-11-02", amount: -4000 },
        { categoryId: food, currency: "EUR", date: "2026-11-03", amount: -1000 },
        { categoryId: rent, currency: "EUR", date: "2026-11-03", amount: -100000 },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger).toEqual({
      ...period,
      income: 300000,
      spending: 105000,
      net: 195000,
      categories: [
        { categoryId: rent, spending: 100000, converted: false },
        { categoryId: food, spending: 5000, converted: false },
        { categoryId: groceries, spending: 4000, converted: false },
      ],
      incomeCategories: [{ categoryId: salary, income: 300000, converted: false }],
      leftOut: [],
      incomeLeftOut: [],
      spendingLeftOut: [],
      rateDate: null,
      incomeRateDate: null,
      spendingRateDate: null,
      tooLarge: false,
    })
  })

  it("lowers a category's spending by a refund and does not count it as income (R12)", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: groceries, currency: "EUR", date: "2026-11-02", amount: -4000 },
        { categoryId: groceries, currency: "EUR", date: "2026-11-04", amount: 1500 },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger.income).toBe(0)
    expect(ledger.spending).toBe(2500)
    expect(ledger.net).toBe(-2500)
    expect(ledger.categories).toEqual([
      { categoryId: food, spending: 2500, converted: false },
      { categoryId: groceries, spending: 2500, converted: false },
    ])
  })

  it("marks a category converted when any of its rows needed a rate, a parent through its child's", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: groceries, currency: "USD", date: "2026-11-02", amount: -1000 },
        { categoryId: food, currency: "EUR", date: "2026-11-02", amount: -500 },
        { categoryId: rent, currency: "EUR", date: "2026-11-03", amount: -100000 },
      ],
      categories,
      period,
      lookupFrom({ "USD:EUR:2026-11-02": "0.9" }),
    )

    expect(ledger.categories).toEqual([
      { categoryId: rent, spending: 100000, converted: false },
      { categoryId: food, spending: 1400, converted: true },
      { categoryId: groceries, spending: 900, converted: true },
    ])
  })

  it("converts each row at its own date's rate, never adding yen to dollars (legacy §4.2)", async () => {
    // 100.00 USD on the 2nd at 0.9 is 90.00 EUR; 10000 JPY on the 3rd at 0.006 is 60.00 EUR.
    const lookup = lookupFrom({
      "USD:EUR:2026-11-02": "0.9",
      "JPY:EUR:2026-11-03": "0.006",
    })
    const ledger = await summarizeLedger(
      [
        { categoryId: rent, currency: "USD", date: "2026-11-02", amount: -10000 },
        { categoryId: rent, currency: "JPY", date: "2026-11-03", amount: -10000 },
      ],
      categories,
      period,
      lookup,
    )

    expect(ledger.spending).toBe(15000)
    expect(lookup.calls.sort()).toEqual(["JPY:EUR:2026-11-03", "USD:EUR:2026-11-02"])
  })

  it("names a currency with no rate and leaves it out, never as 0 (R8)", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: rent, currency: "EUR", date: "2026-11-02", amount: -1000 },
        { categoryId: rent, currency: "THB", date: "2026-11-02", amount: -50000 },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger.spending).toBe(1000)
    expect(ledger.leftOut).toEqual(["THB"])
  })

  it("names a rateless currency under the side it affects: income, or spending with refunds", async () => {
    const ledger = await summarizeLedger(
      [
        { categoryId: salary, currency: "THB", date: "2026-11-02", amount: 50000 },
        { categoryId: rent, currency: "VND", date: "2026-11-02", amount: -50000 },
        { categoryId: groceries, currency: "USD", date: "2026-11-03", amount: 700 },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger.incomeLeftOut).toEqual(["THB"])
    expect(ledger.spendingLeftOut).toEqual(["USD", "VND"])
    expect(ledger.leftOut).toEqual(["THB", "USD", "VND"])
  })

  it("names the newest rate date the sums used, and none when nothing was converted (R6)", async () => {
    const lookup: EntryRateLookup = (base, quote, date) =>
      // The rate of the 5th is the newest one there is: a later entry is converted at it.
      Promise.resolve(rate(base, quote, "0.9", date > "2026-11-05" ? "2026-11-05" : date))
    const converted = await summarizeLedger(
      [
        { categoryId: rent, currency: "USD", date: "2026-11-03", amount: -1000 },
        { categoryId: rent, currency: "USD", date: "2026-11-09", amount: -1000 },
        { categoryId: salary, currency: "USD", date: "2026-11-04", amount: 1000 },
      ],
      categories,
      period,
      lookup,
    )
    const plain = await summarizeLedger(
      [{ categoryId: rent, currency: "EUR", date: "2026-11-09", amount: -1000 }],
      categories,
      period,
      lookup,
    )
    const rateless = await summarizeLedger(
      [{ categoryId: rent, currency: "THB", date: "2026-11-09", amount: -1000 }],
      categories,
      period,
      lookupFrom({}),
    )

    expect(converted).toMatchObject({
      rateDate: "2026-11-05",
      incomeRateDate: "2026-11-04",
      spendingRateDate: "2026-11-05",
    })
    expect(plain).toMatchObject({ rateDate: null, incomeRateDate: null, spendingRateDate: null })
    expect(rateless).toMatchObject({ rateDate: null, spendingRateDate: null })
  })

  it("converts a coin row by its 8 decimals, and names a coin with no price", async () => {
    // 0.5 BTC at 55000 EUR is 27500.00 EUR; the ETH row has no price and is left out.
    const ledger = await summarizeLedger(
      [
        { categoryId: rent, currency: "BTC", date: "2026-11-02", amount: -50_000_000 },
        { categoryId: rent, currency: "ETH", date: "2026-11-02", amount: -10_000_000 },
      ],
      categories,
      period,
      lookupFrom({ "BTC:EUR:2026-11-02": "55000" }),
    )

    expect(ledger.spending).toBe(2_750_000)
    expect(ledger.leftOut).toEqual(["ETH"])
  })

  it("reports a sum past the exact range as too large instead of a wrong number", async () => {
    const ledger = await summarizeLedger(
      [
        {
          categoryId: salary,
          currency: "EUR",
          date: "2026-11-01",
          amount: Number.MAX_SAFE_INTEGER,
        },
        {
          categoryId: salary,
          currency: "EUR",
          date: "2026-11-02",
          amount: Number.MAX_SAFE_INTEGER,
        },
      ],
      categories,
      period,
      lookupFrom({}),
    )

    expect(ledger).toMatchObject({ income: null, spending: null, net: null, tooLarge: true })
  })

  it("adds income per category with parents including children, most first, ties by id", async () => {
    const bonus = "019a5b0e-1af5-7f04-8ae4-b1ee5d114005"
    const gifts = "019a5b0e-1af5-7f04-8ae4-b1ee5d114006"
    const ledger = await summarizeLedger(
      [
        { categoryId: gifts, currency: "EUR", date: "2026-11-01", amount: 900 },
        { categoryId: bonus, currency: "USD", date: "2026-11-02", amount: 1000 },
        { categoryId: rent, currency: "EUR", date: "2026-11-03", amount: -100 },
      ],
      [
        ...categories,
        { id: bonus, kind: CategoryKind.INCOME, parentId: salary },
        { id: gifts, kind: CategoryKind.INCOME, parentId: null },
      ],
      period,
      lookupFrom({ "USD:EUR:2026-11-02": "0.9" }),
    )

    expect(ledger.incomeCategories).toEqual([
      { categoryId: salary, income: 900, converted: true },
      { categoryId: bonus, income: 900, converted: true },
      { categoryId: gifts, income: 900, converted: false },
    ])
    expect(ledger).toMatchObject({ income: 1800, spending: 100, net: 1700 })
    expect(ledger.categories).toEqual([{ categoryId: rent, spending: 100, converted: false }])
  })

  it("reports an income category past the exact range as too large, with no categories", async () => {
    const gifts = "019a5b0e-1af5-7f04-8ae4-b1ee5d114006"
    const row = (categoryId: string, date: string, amount: number) => ({
      categoryId,
      currency: "EUR",
      date,
      amount,
    })
    // The total stays in range; one category's own sum does not.
    const ledger = await summarizeLedger(
      [
        row(salary, "2026-11-01", Number.MAX_SAFE_INTEGER),
        row(salary, "2026-11-02", 2),
        row(gifts, "2026-11-03", -3),
      ],
      [...categories, { id: gifts, kind: CategoryKind.INCOME, parentId: null }],
      period,
      lookupFrom({}),
    )

    expect(ledger).toMatchObject({ tooLarge: true, incomeCategories: [], categories: [] })
  })

  it("cuts a run of months into one ledger per month, each as it reads alone, an empty month included", async () => {
    const rows = [
      { categoryId: salary, currency: "EUR", date: "2026-10-31", amount: 1000 },
      { categoryId: rent, currency: "EUR", date: "2026-11-01", amount: -500 },
      { categoryId: groceries, currency: "USD", date: "2027-01-31", amount: -200 },
    ]
    const lookup = lookupFrom({ "USD:EUR:2027-01-31": "0.5" })

    const months = await summarizeLedgerMonths(
      rows,
      categories,
      { currency: "EUR", from: "2026-10-01", to: "2027-01-31" },
      lookup,
    )
    const alone = await Promise.all(
      [["2026-10-01", "2026-10-31"], ["2026-11-01", "2026-11-30"], [
        "2026-12-01",
        "2026-12-31",
      ], ["2027-01-01", "2027-01-31"]].map(([from, to]) =>
        summarizeLedger(
          rows.filter((row) => row.date >= from && row.date <= to),
          categories,
          { currency: "EUR", from, to },
          lookup,
        )
      ),
    )

    expect(months).toEqual(alone)
    expect(months.map((month) => [month.from, month.income, month.spending])).toEqual([
      ["2026-10-01", 1000, 0],
      ["2026-11-01", 0, 500],
      ["2026-12-01", 0, 0],
      ["2027-01-01", 0, 100],
    ])
  })

  it("cuts a run of days into one ledger per day, each as it reads alone, an empty day included", async () => {
    const rows = [
      { categoryId: rent, currency: "EUR", date: "2026-11-29", amount: -500 },
      { categoryId: salary, currency: "EUR", date: "2026-11-29", amount: 1000 },
      { categoryId: groceries, currency: "USD", date: "2026-12-01", amount: -200 },
      { categoryId: food, currency: "THB", date: "2026-12-01", amount: -900 },
    ]
    const lookup = lookupFrom({ "USD:EUR:2026-12-01": "0.5" })

    const days = await summarizeLedgerDays(
      rows,
      categories,
      { currency: "EUR", from: "2026-11-29", to: "2026-12-01" },
      lookup,
    )
    const alone = await Promise.all(
      ["2026-11-29", "2026-11-30", "2026-12-01"].map((day) =>
        summarizeLedger(
          rows.filter((row) => row.date === day),
          categories,
          { currency: "EUR", from: day, to: day },
          lookup,
        )
      ),
    )

    expect(days).toEqual(alone)
    expect(days.map((day) => [day.from, day.to, day.spending, day.spendingLeftOut])).toEqual([
      ["2026-11-29", "2026-11-29", 500, []],
      ["2026-11-30", "2026-11-30", 0, []],
      ["2026-12-01", "2026-12-01", 100, ["THB"]],
    ])
  })
})
