import type { Signal } from "@preact/signals"
import type { createToastStore } from "@spy4x/preact-signals/toast"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { BudgetMethod } from "@domain/budgets"

/** The toast that says a partner's method switch closed a budgets dialog unsaved. */
export const METHOD_CHANGED_TOAST_ID = `budgets-method-changed`

/**
 * Says once that a partner's method switch closed a dialog unsaved, then forgets it. The month
 * already redrew in its new method.
 */
export function announceInterruption(
  interrupted: Signal<BudgetMethod | null>,
  t: Translator<string>,
  toasts: Pick<ReturnType<typeof createToastStore>, "info">,
): void {
  const method = interrupted.value
  if (method === null) return
  interrupted.value = null
  toasts.info({
    id: METHOD_CHANGED_TOAST_ID,
    title: t.t(`BudgetMethod.label`),
    body: t.t(
      method === BudgetMethod.ENVELOPES
        ? `Envelopes.interruptedEnvelopes`
        : `Envelopes.interruptedLimits`,
    ),
    dataE2E: "budgets-method-changed",
  })
}
