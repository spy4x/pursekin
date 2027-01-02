import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { type Ledger } from "./ledger.ts"
import { monthWidgetDays, monthWidgetResult } from "./widgets.ts"

/** A day's ledger as the month widget reads it: only its spending side matters. */
function dayLedger(
  date: string,
  spending: number | null,
  extra: Partial<Ledger> = {},
): Ledger {
  return {
    currency: "USD",
    from: date,
    to: date,
    income: 0,
    spending,
    net: spending === null ? null : -spending,
    categories: [],
    incomeCategories: [],
    leftOut: [],
    incomeLeftOut: [],
    spendingLeftOut: [],
    rateDate: null,
    incomeRateDate: null,
    spendingRateDate: null,
    tooLarge: spending === null,
    ...extra,
  }
}

/** One ledger per day from the first of last month to `today`, each spending `spent(date)`. */
function monthLedgers(today: string, spent: (date: string) => number): Ledger[] {
  const { from } = monthWidgetDays(today)
  const ledgers: Ledger[] = []
  for (let at = Date.parse(`${from}T00:00:00Z`);; at += 86_400_000) {
    const date = new Date(at).toISOString().slice(0, 10)
    ledgers.push(dayLedger(date, spent(date)))
    if (date === today) return ledgers
  }
}

describe("spending so far, this month against last", () => {
  it("reads from the first of last month to today", () => {
    expect(monthWidgetDays("2026-12-08")).toEqual({
      from: "2026-11-01",
      monthStart: "2026-12-01",
      to: "2026-12-08",
    })
    expect(monthWidgetDays("2027-01-01")).toEqual({
      from: "2026-12-01",
      monthStart: "2027-01-01",
      to: "2027-01-01",
    })
  })

  it("runs each month's total day by day and compares with last month on the same day number", () => {
    const ledgers = monthLedgers("2026-12-03", (date) => Number(date.slice(8)) * 100)

    const result = monthWidgetResult(ledgers, {
      currency: "USD",
      today: "2026-12-03",
      previous: true,
    })

    expect(result.days).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"])
    expect(result.current).toEqual([100, 300, 600])
    expect(result.previousDays).toHaveLength(30)
    expect(result.previous?.slice(0, 4)).toEqual([100, 300, 600, 1000])
    expect(result.previous?.at(-1)).toBe(46500)
    expect(result.compare).toEqual({ date: "2026-11-03", amount: 600, wholeMonth: false })
    expect(result.tooLarge).toBe(false)
  })

  it("compares the 31st of March with the whole of February, in a common year and a leap year", () => {
    for (const [today, days] of [["2027-03-31", 28], ["2028-03-31", 29]] as const) {
      const ledgers = monthLedgers(today, () => 100)

      const result = monthWidgetResult(ledgers, { currency: "USD", today, previous: true })

      expect(result.previousDays).toHaveLength(days)
      expect(result.compare).toEqual({
        date: `${today.slice(0, 4)}-02-${days}`,
        amount: days * 100,
        wholeMonth: true,
      })
      expect(result.current.at(-1)).toBe(3100)
    }
  })

  it("compares the 28th of March with the 28th of February, a day and not the whole month", () => {
    const result = monthWidgetResult(monthLedgers("2027-03-28", () => 100), {
      currency: "USD",
      today: "2027-03-28",
      previous: true,
    })

    expect(result.compare).toEqual({ date: "2027-02-28", amount: 2800, wholeMonth: false })
  })

  it("draws no previous month and no comparison for a household that started this month", () => {
    const result = monthWidgetResult(monthLedgers("2026-12-08", () => 100), {
      currency: "USD",
      today: "2026-12-08",
      previous: false,
    })

    expect(result.previous).toBeNull()
    expect(result.compare).toBeNull()
    expect(result.current.at(-1)).toBe(800)
  })

  it("keeps a previous month with no spending as zeros, not as missing", () => {
    const result = monthWidgetResult(
      monthLedgers("2026-12-08", (date) => date >= "2026-12-01" ? 100 : 0),
      { currency: "USD", today: "2026-12-08", previous: true },
    )

    expect(result.previous?.every((value) => value === 0)).toBe(true)
    expect(result.compare).toEqual({ date: "2026-11-08", amount: 0, wholeMonth: false })
  })

  it("draws one point per month's line on the 1st", () => {
    const result = monthWidgetResult(monthLedgers("2027-01-01", () => 100), {
      currency: "USD",
      today: "2027-01-01",
      previous: true,
    })

    expect(result.days).toEqual(["2027-01-01"])
    expect(result.current).toEqual([100])
    expect(result.compare).toEqual({ date: "2026-12-01", amount: 100, wholeMonth: false })
  })

  it("lets a refund bigger than the spending take the running total below zero", () => {
    const result = monthWidgetResult(
      monthLedgers("2026-12-02", (date) => date === "2026-12-01" ? -5000 : 100),
      { currency: "USD", today: "2026-12-02", previous: false },
    )

    expect(result.current).toEqual([-5000, -4900])
  })

  it("names every currency left out and the newest rate date of either month", () => {
    const ledgers = monthLedgers("2026-12-02", () => 100)
    ledgers[3] = dayLedger(ledgers[3].from, 100, {
      spendingLeftOut: ["THB"],
      spendingRateDate: "2026-11-04",
    })
    ledgers.at(-1)!.spendingLeftOut = ["VND", "THB"]

    const result = monthWidgetResult(ledgers, {
      currency: "USD",
      today: "2026-12-02",
      previous: true,
    })

    expect(result.spendingLeftOut).toEqual(["THB", "VND"])
    expect(result.spendingRateDate).toBe("2026-11-04")
    expect(result.converted).toBe(true)
  })

  it("leaves out what last month left out when it draws no last month", () => {
    const ledgers = monthLedgers("2026-12-02", () => 100)
    ledgers[3] = dayLedger(ledgers[3].from, 100, {
      spendingLeftOut: ["THB"],
      spendingRateDate: "2026-11-04",
    })

    const result = monthWidgetResult(ledgers, {
      currency: "USD",
      today: "2026-12-02",
      previous: false,
    })

    expect(result.spendingLeftOut).toEqual([])
    expect(result.converted).toBe(false)
  })

  it("is too large when a day is, or when a running total passes the largest exact number", () => {
    const withDay = monthLedgers("2026-12-02", () => 100)
    withDay[2] = dayLedger(withDay[2].from, null)
    const withSum = monthLedgers(
      "2026-12-02",
      (date) => date >= "2026-12-01" ? Number.MAX_SAFE_INTEGER : 0,
    )

    for (const ledgers of [withDay, withSum]) {
      const result = monthWidgetResult(ledgers, {
        currency: "USD",
        today: "2026-12-02",
        previous: true,
      })

      expect(result).toMatchObject({ tooLarge: true, current: [], previous: null, compare: null })
    }
  })
})
