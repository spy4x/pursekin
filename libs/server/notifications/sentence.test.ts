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
  })
}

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
