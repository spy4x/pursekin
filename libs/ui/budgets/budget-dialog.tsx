import type { JSX } from "preact"
import { useEffect, useRef } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { DialogActions } from "@spy4x/preact-ui/dialog-actions"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { useFormat } from "@spy4x/preact-ui/format"
import { Stack } from "@spy4x/preact-ui/layout"
import { Modal } from "@spy4x/preact-ui/modal"
import { MoneyInput } from "@spy4x/preact-ui/money-input"
import { Notice } from "@spy4x/preact-ui/notice"
import { isolate } from "@spy4x/preact-ui/bdi"
import { formatMoney } from "@spy4x/platform/universal/money"
import { BUDGET_AMOUNT_MAX, type BudgetBound, type BudgetLimit } from "@domain/budgets"
import { amountDecimals } from "@domain/money"
import type { BudgetActions, BudgetFormView } from "./budgets-screen.tsx"
import { type Navigate, ScreenForm } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"
import { messageText } from "../shell/message.ts"
import { PlanRefusalNotice } from "../billing/plan-refusal.tsx"

/**
 * The limit dialog: the amount in the limit's own currency or the household's base currency, the
 * months it applies to, and Save. "Remove limit" sits at the footer's start while the category has
 * a limit of its own, and asks first. Enter saves; Escape and Cancel close it.
 */
export function BudgetDialog(
  {
    form,
    name,
    parentName,
    allowance,
    month,
    saving,
    canRemove,
    groupId,
    actions,
    onRemove,
    navigate,
  }: {
    form: BudgetFormView
    name: string
    /** The parent category's name; empty for a top-level category. */
    parentName: string
    /** The most a subcategory's limit may be this month (R20), when its parent caps it. */
    allowance: BudgetBound | null
    month: string
    saving: boolean
    canRemove: boolean
    groupId: string
    actions: BudgetActions
    onRemove(): void
    navigate?: Navigate
  },
): JSX.Element {
  const t = useAppText()
  const format = useFormat()
  const decimals = amountDecimals(form.currency)
  const money = ({ amount, currency }: BudgetLimit) =>
    formatMoney(amount, currency, format.locale, { decimals: amountDecimals(currency) })
  const parent = isolate(parentName)
  const amountError = form.bound
    ? t.t(
      form.bound.code === "BUDGET_OVER_PARENT"
        ? `BudgetDialog.overParent`
        : `BudgetDialog.underChildren`,
      { amount: money(form.bound.limit), parent },
    )
    : messageText(t, form.amountError)
  const listFormat = new Intl.ListFormat(t.language, { type: "conjunction" })
  const left = allowance && (allowance.leftOut.length > 0
    ? t.t(`BudgetDialog.allowanceLeftOut`, {
      amount: money(allowance),
      parent,
      currencies: listFormat.format(allowance.leftOut),
    })
    : t.t(`BudgetDialog.allowance`, { amount: money(allowance), parent }))
  const amountRow = useRef<HTMLDivElement>(null)
  // A refused amount sends focus back to its field, where the message now sits.
  useEffect(() => {
    if (form.amountError || form.bound) amountRow.current?.querySelector(`input`)?.focus()
  }, [form])
  return (
    <Modal
      open
      onClose={actions.onCancel}
      title={t.t(`BudgetDialog.title`, { name: isolate(name) })}
      cancelLabel={t.t(`BudgetDialog.close`)}
      dataE2E="budget-dialog"
    >
      <ScreenForm pending={saving} onSubmit={() => void actions.onSave()}>
        <Stack>
          {form.conflict && (
            <Notice tone="info" data-e2e="budget-conflict">{t.t(`BudgetDialog.conflict`)}</Notice>
          )}
          <div ref={amountRow} data-e2e="budget-amount">
            <Field
              id="budget-amount"
              label={t.t(`BudgetDialog.amount`)}
              hint={left
                ? (
                  <>
                    <span data-e2e="budget-allowance">{left}</span>{" "}
                    {t.t(`BudgetDialog.hint`, { month })}
                  </>
                )
                : t.t(`BudgetDialog.hint`, { month })}
              error={amountError}
            >
              {(wiring) => (
                <MoneyInput
                  id={wiring.id}
                  autoFocus
                  aria-describedby={wiring["aria-describedby"]}
                  aria-invalid={amountError ? true : undefined}
                  value={form.amount}
                  onChange={actions.onChange}
                  currency={form.currency}
                  decimals={decimals}
                  locale={format.locale}
                  min={1}
                  max={BUDGET_AMOUNT_MAX}
                  placeholder="0"
                  invalidMessage={t.t(`AccountEditor.amountInvalid`)}
                  tooLargeMessage={t.t(`AccountEditor.amountTooLarge`)}
                  rangeMessage={() => t.t(`BudgetDialog.amountRange`)}
                  decimalsMessage={(count) =>
                    count === 0
                      ? t.t(`AccountEditor.amountNoDecimals`, { currency: form.currency })
                      : t.t(`AccountEditor.amountDecimals`, { count, currency: form.currency })}
                />
              )}
            </Field>
          </div>
          {form.plan
            ? <PlanRefusalNotice groupId={groupId} refusal={form.plan} navigate={navigate} />
            : <ErrorState message={messageText(t, form.error)} focusOnAppear />}
          <DialogActions>
            {canRemove && (
              <Button
                type="button"
                variant="danger-ghost"
                class="sm:me-auto"
                onClick={onRemove}
                disabled={saving}
                data-e2e="budget-dialog-remove"
              >
                {t.t(`BudgetDialog.remove`)}
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={actions.onCancel}>
              {t.t(`BudgetDialog.cancel`)}
            </Button>
            <Button
              type="submit"
              busy={saving}
              busyLabel={t.t(`BudgetDialog.saving`)}
              data-e2e="budget-save"
            >
              {t.t(`BudgetDialog.save`)}
            </Button>
          </DialogActions>
        </Stack>
      </ScreenForm>
    </Modal>
  )
}
