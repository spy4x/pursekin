import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import type { PositionValue } from "@domain/positions"
import type { ExchangeRate } from "@spy4x/platform/universal/money"
import { householdTotal } from "./+lib.ts"

/** One euro buys `rate` of `quote`, as the rate job stores it. */
function eur(quote: string, rate: string, date = "2026-11-06"): ExchangeRate {
  return { base: "EUR", quote, rate, date, source: "ecb" }
}

function priced(value: number, currency: string, date = "2026-11-06"): PositionValue {
  return { priced: true, value, currency, date }
}

const euros = [{ currency: "EUR", balance: 1_000 }]
const rates = new Map([["USD", eur("USD", "2", "2026-11-04")]])

describe("householdTotal with holdings", () => {
  it("adds a holding priced in the base currency as is and names its price date", () => {
    const total = householdTotal(euros, "EUR", rates, new Map(), [
      priced(5_000, "EUR", "2026-11-05"),
      priced(500, "EUR", "2026-11-03"),
    ])

    expect(total).toMatchObject({
      amount: 6_500,
      assets: 6_500,
      debts: 0,
      rateDate: null,
      priceDate: "2026-11-03",
      positionsLeftOut: 0,
    })
  })

  it("converts a holding priced in another currency with its stored rate", () => {
    // $1.01 / 2 = €0.505, half a cent, so 51 cents.
    const total = householdTotal(euros, "EUR", rates, new Map(), [priced(101, "USD")])

    expect(total).toMatchObject({ amount: 1_051, rateDate: "2026-11-04", priceDate: "2026-11-06" })
  })

  it("names the oldest and the newest rate date the accounts and the holdings used", () => {
    const total = householdTotal(
      [{ currency: "JPY", balance: 1_600 }, { currency: "GBP", balance: 100 }],
      "EUR",
      new Map([
        ["JPY", eur("JPY", "160", "2026-11-05")],
        ["GBP", eur("GBP", "0.8", "2026-11-02")],
        ["USD", eur("USD", "2", "2026-11-04")],
      ]),
      new Map(),
      [priced(100, "USD", "2026-11-09")],
    )
    expect(total).toMatchObject({ rateDate: "2026-11-02", newestRateDate: "2026-11-05" })

    const holdingNewest = householdTotal(
      [{ currency: "GBP", balance: 100 }],
      "EUR",
      new Map([["GBP", eur("GBP", "0.8", "2026-11-02")], ...rates]),
      new Map(),
      [priced(100, "USD", "2026-11-09")],
    )
    expect(holdingNewest).toMatchObject({ rateDate: "2026-11-02", newestRateDate: "2026-11-04" })
    expect(householdTotal(euros, "EUR", rates).newestRateDate).toBeNull()
  })

  it("leaves out a holding priced in a currency with no rate and counts it", () => {
    const total = householdTotal(euros, "EUR", rates, new Map(), [priced(900, "GBP")])

    expect(total).toMatchObject({
      amount: 1_000,
      priceDate: null,
      positionsLeftOut: 1,
      leftOut: [],
    })
  })

  it("leaves out a holding with no price and counts it", () => {
    const total = householdTotal(euros, "EUR", rates, new Map(), [
      { priced: false, reason: "no-price" },
      { priced: false, reason: "no-price" },
    ])

    expect(total).toMatchObject({ amount: 1_000, priceDate: null, positionsLeftOut: 2 })
  })

  it("makes the total too large when a holding is too large", () => {
    const total = householdTotal(euros, "EUR", rates, new Map(), [
      { priced: false, reason: "too-large" },
    ])

    expect(total).toMatchObject({ amount: null, tooLarge: true, positionsLeftOut: 0 })
  })

  it("makes the total too large when a holding's conversion passes the safe range", () => {
    const total = householdTotal(
      euros,
      "EUR",
      new Map([["USD", eur("USD", "0.0000001")]]),
      new Map(),
      [
        priced(Number.MAX_SAFE_INTEGER, "USD"),
      ],
    )

    expect(total).toMatchObject({ amount: null, tooLarge: true })
  })

  it("totals the holdings alone when no account converts", () => {
    const total = householdTotal([{ currency: "GBP", balance: 10 }], "EUR", rates, new Map(), [
      priced(700, "EUR"),
    ])

    expect(total).toMatchObject({
      amount: 700,
      leftOut: [{ currency: "GBP", accounts: 1 }],
      priceDate: "2026-11-06",
    })
  })

  it("is today's total with no price date and nothing left out when there are no holdings", () => {
    expect(householdTotal(euros, "EUR", rates)).toEqual({
      amount: 1_000,
      currency: "EUR",
      rateDate: null,
      newestRateDate: null,
      coinPriceDate: null,
      priceDate: null,
      leftOut: [],
      positionsLeftOut: 0,
      tooLarge: false,
      assets: 1_000,
      debts: 0,
    })
  })

  it("makes the total too large when the holdings sum past the safe range", () => {
    const total = householdTotal(euros, "EUR", rates, new Map(), [
      priced(Number.MAX_SAFE_INTEGER, "EUR"),
    ])

    expect(total).toMatchObject({ amount: null, assets: null, tooLarge: true })
  })
})
