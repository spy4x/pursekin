import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import type { Ledger } from "@domain/transactions"
import { aiReviewStore } from "./ai-review.ts"
import { billReminderStore } from "./bill-reminder.ts"
import { budgetMessageStore } from "./budget-message.ts"
import { categoryMonthStore } from "./category-month.ts"
import { type GoalItem, goalsStore } from "./goals.ts"
import { type PositionItem, positionsStore } from "./positions.ts"
import { type RecurringRuleItem, recurringStore } from "./recurring.ts"
import { resetSignedInStores } from "./signed-out.ts"

describe("the stores at sign-out", () => {
  it("forgets the open household's repeating rules, so the next person sees none", () => {
    recurringStore.groupId.value = "g-1"
    recurringStore.rules.value = [{ id: "r-1", groupId: "g-1" } as RecurringRuleItem]

    resetSignedInStores()

    expect(recurringStore.groupId.value).toBeNull()
    expect(recurringStore.rules.value).toEqual([])
  })

  it("forgets the member's bill reminder, so the next person sees none", () => {
    billReminderStore.groupId.value = "g-1"
    billReminderStore.view.value = { daysBefore: 3, email: false }

    resetSignedInStores()

    expect(billReminderStore.groupId.value).toBeNull()
    expect(billReminderStore.view.value).toBeNull()
  })

  it("forgets the member's daily budget message, so the next person sees none", () => {
    budgetMessageStore.groupId.value = "g-1"
    budgetMessageStore.view.value = { hour: 21 }

    resetSignedInStores()

    expect(budgetMessageStore.groupId.value).toBeNull()
    expect(budgetMessageStore.view.value).toBeNull()
  })

  it("forgets the open household's savings goals, so the next person sees none", () => {
    goalsStore.groupId.value = "g-1"
    goalsStore.goals.value = [{ id: "s-1", groupId: "g-1" } as GoalItem]

    resetSignedInStores()

    expect(goalsStore.groupId.value).toBeNull()
    expect(goalsStore.goals.value).toEqual([])
  })

  it("forgets the open household's month per category, so the next person sees none", () => {
    categoryMonthStore.groupId.value = "g-1"
    categoryMonthStore.ledger.value = { from: "2026-12-01", to: "2026-12-31" } as Ledger

    resetSignedInStores()

    expect(categoryMonthStore.groupId.value).toBeNull()
    expect(categoryMonthStore.ledger.value).toBeNull()
  })

  it("forgets the open account's positions, so the next person sees none", () => {
    positionsStore.groupId.value = "g-1"
    positionsStore.positions.value = [{ id: "p-1", groupId: "g-1" } as PositionItem]
    positionsStore.prices.value = [
      { ticker: "VWRL", exchange: "", price: "90", currency: "USD", date: "2026-12-18" },
    ]

    resetSignedInStores()

    expect(positionsStore.groupId.value).toBeNull()
    expect(positionsStore.positions.value).toEqual([])
    expect(positionsStore.prices.value).toEqual([])
  })

  it("forgets the groups' AI reviews, so the next person sees none", () => {
    aiReviewStore.results.value = { "g-1": { status: "loading" } }

    resetSignedInStores()

    expect(aiReviewStore.results.value).toEqual({})
  })
})
