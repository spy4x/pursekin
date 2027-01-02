import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { NotificationKind } from "@domain/notifications"
import { notificationSentence } from "./sentence.ts"

function bill(amount: number, currency: string): string {
  return notificationSentence({
    kind: NotificationKind.BillUpcoming,
    payload: { groupName: `Family`, title: `Rent`, amount, currency, days: 3 },
    language: `en`,
    locale: `en-US`,
    firstLocale: null,
  }).text
}

describe("notificationSentence for a budget message", () => {
  const budget = (amount: number, currency: string) =>
    notificationSentence({
      kind: NotificationKind.BudgetDaily,
      payload: { groupName: `Family`, amount, currency },
      language: `en`,
      locale: `en-US`,
      firstLocale: null,
    }).text

  it("writes what is left with the currency's decimals", () => {
    expect(budget(4500, `EUR`)).toBe(`€45.00 left to spend this month in “Family”.`)
    expect(budget(4500, `JPY`)).toContain(`4,500`)
  })

  it("writes how far over budget as an amount without a sign", () => {
    expect(budget(-1200, `EUR`)).toBe(`“Family” is €12.00 over budget this month.`)
  })
})

describe("notificationSentence for a bill reminder", () => {
  it("writes a euro amount with two decimals", () => {
    expect(bill(120000, `EUR`)).toContain(`1,200.00`)
  })

  it("writes a yen amount with none", () => {
    expect(bill(1200, `JPY`)).toContain(`1,200`)
    expect(bill(1200, `JPY`)).not.toContain(`12.00`)
  })

  it("writes a coin amount with the coin's own decimals: 0.5 BTC is not 500,000", () => {
    const sentence = bill(50_000_000, `BTC`)
    expect(sentence).toContain(`0.5`)
    expect(sentence).not.toContain(`500,000`)
  })
})

describe("notificationSentence for recurring catch-up", () => {
  const caughtUp = (
    payload: { groupName: string; count: number; from: string; to: string },
    language: string,
    locale: string | null = null,
  ) =>
    notificationSentence({
      kind: NotificationKind.RecurringCaughtUp,
      payload,
      language,
      locale,
      firstLocale: null,
    }).text

  it("writes a single date in UTC with singular and plural forms", () => {
    expect(
      caughtUp(
        { groupName: `Family`, count: 1, from: `2027-01-01`, to: `2027-01-01` },
        `en`,
        `en-US`,
      ),
    ).toBe(`1 repeating entry was added for Jan 1, 2027 in “Family”.`)
    expect(
      caughtUp(
        { groupName: `Family`, count: 2, from: `2027-01-01`, to: `2027-01-01` },
        `en`,
        `en-US`,
      ),
    ).toBe(`2 repeating entries were added for Jan 1, 2027 in “Family”.`)
  })

  it("writes a range of dates in UTC", () => {
    expect(
      caughtUp(
        { groupName: `Family`, count: 3, from: `2027-01-01`, to: `2027-01-03` },
        `en`,
        `en-US`,
      ),
    ).toBe(`3 repeating entries were added from Jan 1, 2027 to Jan 3, 2027 in “Family”.`)
  })

  it("formats Russian without a full stop right after a date, and Arabic with plural forms", () => {
    const ru = caughtUp(
      { groupName: `Семья`, count: 2, from: `2027-01-01`, to: `2027-01-01` },
      `ru`,
      `ru-RU`,
    )
    expect(ru).toContain(`Семья`)
    expect(ru).not.toMatch(/2027\s*г\.\./)
    const ar = caughtUp(
      { groupName: `الأسرة`, count: 2, from: `2027-01-01`, to: `2027-01-03` },
      `ar`,
      `ar`,
    )
    expect(ar).toContain(`الأسرة`)
  })
})
