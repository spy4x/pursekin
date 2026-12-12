import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { signal } from "@preact/signals"
import { createToastStore } from "@spy4x/preact-signals/toast"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import app from "@i18n/app/en.ts"
import { BudgetMethod } from "@domain/budgets"
import { announceInterruption, METHOD_CHANGED_TOAST_ID } from "./budget-interruption.ts"

const EN = createTranslator({ language: `en`, catalogs: [{ source: app }] })

describe("announceInterruption", () => {
  it("says once which method the budgets now use and that the change was not saved", () => {
    const toasts = createToastStore()
    const interrupted = signal<BudgetMethod | null>(BudgetMethod.ENVELOPES)
    announceInterruption(interrupted, EN, toasts)
    announceInterruption(interrupted, EN, toasts)
    expect(interrupted.value).toBe(null)
    expect(toasts.list.value.map((toast) => [toast.id, toast.body])).toEqual([
      [METHOD_CHANGED_TOAST_ID, "Budgets now use envelopes. Your change was not saved."],
    ])
  })

  it("names monthly limits after a switch back to them", () => {
    const toasts = createToastStore()
    announceInterruption(signal<BudgetMethod | null>(BudgetMethod.LIMITS), EN, toasts)
    expect(toasts.list.value[0].body).toBe(
      "Budgets now use monthly limits. Your change was not saved.",
    )
  })

  it("says nothing when no dialog was interrupted", () => {
    const toasts = createToastStore()
    announceInterruption(signal<BudgetMethod | null>(null), EN, toasts)
    expect(toasts.list.value).toEqual([])
  })
})
