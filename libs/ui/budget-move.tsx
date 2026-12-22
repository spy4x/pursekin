import type { JSX } from "preact"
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
import { BUDGET_AMOUNT_MAX, type BudgetMonth } from "@domain/budgets"
import type { PlanRefusal } from "@domain/billing"
import { amountDecimals } from "@domain/money"
import { type CategoryRow, placeCategories } from "./category-parts.tsx"
import { type Navigate, ScreenForm } from "./progressive.tsx"
import { useAppText } from "./i18n.ts"
import { type Message, messageText } from "./message.ts"
import { PlanRefusalNotice } from "./plan-refusal.tsx"

/** The move dialog as the screen draws it: an amount from one envelope to another this month. */
export interface MoveFormView {
  /** Made when the dialog opened and kept on a retry, so the server answers a resend once. */
  id: string
  /** `null` until chosen. */
  fromCategoryId: string | null
  /** `null` until chosen; never the same as {@link fromCategoryId}. */
  toCategoryId: string | null
  /** In the smallest unit of the main currency; `null` while the field is empty. */
  amount: number | null
  fromError: Message | null
  toError: Message | null
  amountError: Message | null
  /** A failure no field owns, such as a move that did not go through. */
  error: Message | null
  /** The household's plan refused the move. */
  plan: PlanRefusal | null
}

/** A change to the move dialog's fields. */
export type MoveChange = Partial<Pick<MoveFormView, "fromCategoryId" | "toCategoryId" | "amount">>

/** The move changes the page offers; left out where money cannot be moved. */
export interface MoveActions {
  /** Opens the dialog with nothing chosen, or from an overspent envelope as To when given. */
  onMove(toCategoryId: string | null): void
  onChange(change: MoveChange): void
  /** Sends the move; resolves `true` once the server took it. */
  onSave(): Promise<boolean>
  onCancel(): void
}

/** The value `data-budget-action` gives the page's "Move money" button, for focus to return. */
export const MOVE_MONEY_ACTION = `move-money`

/** The value `data-budget-action` gives an overspent envelope's Move button. */
export const moveAction = (categoryId: string) => `move-to-${categoryId}`

/** Whether `categoryId` is `ancestor` or sits under it, so `ancestor`'s envelope counts its money. */
function within(
  envelopes: readonly { categoryId: string; parentId: string | null }[],
  categoryId: string,
  ancestor: string,
): boolean {
  const parentOf = new Map(envelopes.map((one) => [one.categoryId, one.parentId]))
  for (let at: string | null | undefined = categoryId; at; at = parentOf.get(at)) {
    if (at === ancestor) return true
  }
  return false
}

export interface MoveDialogProps {
  form: MoveFormView
  budgets: BudgetMonth
  /** Every category, archived ones included, for the selects and the figures. */
  categories: readonly CategoryRow[]
  saving: boolean
  groupId: string
  actions: MoveActions
  navigate?: Navigate
}

/**
 * The move dialog: From and To with what each holds, an amount above zero in the main currency,
 * what both hold after the move, a warning when From goes below zero (never a block), and that a
 * move is final. From also offers the archived envelopes that hold money, which To never does.
 * From is focused first: opened from an overspent row, To and the amount are set.
 */
export function MoveDialog(props: MoveDialogProps): JSX.Element {
  const { form, budgets, actions } = props
  const t = useAppText()
  const format = useFormat()
  const currency = budgets.baseCurrency
  const money = (amount: number) =>
    formatMoney(amount, currency, format.locale, { decimals: amountDecimals(currency) })
  // A word joiner keeps a minus on the line of its amount when the sentence wraps.
  const isolated = (amount: number) => isolate(money(amount).replace(/[-−]/g, `$&⁠`))
  const { fromCategoryId: from, toCategoryId: to, amount } = form
  const archived = budgets.archivedEnvelopes ?? []
  const envelopes = [...budgets.rows, ...archived]
  const availableOf = (categoryId: string | null) =>
    envelopes.find((one) => one.categoryId === categoryId)?.envelope?.available ?? null
  const byId = new Map(props.categories.map((category) => [category.id, category]))
  const nameOf = (categoryId: string) => byId.get(categoryId)?.name ?? ``
  const place = (listed: readonly { categoryId: string }[]) =>
    placeCategories(listed.flatMap((one) => byId.get(one.categoryId) ?? []), t.language)
  const live = place(budgets.rows)
  // The chosen one stays whatever a refresh leaves it, so the select never goes blank.
  const held = place(
    archived.filter((one) => one.categoryId === from || (one.envelope.available ?? 0) > 0),
  )
  const options = (placed: typeof live, leftOut: string | null) =>
    placed.filter(({ category }) => category.id !== leftOut).map(({ category, parent }) => {
      const available = availableOf(category.id)
      return (
        <option key={category.id} value={category.id}>
          {`${parent ? `— ` : ``}${category.name} · ${
            available === null ? t.t(`Envelopes.tooLarge`) : money(available)
          }`}
        </option>
      )
    })
  /** What an envelope holds after the move: a parent counts its subcategories' money. */
  const after = (categoryId: string) => {
    const available = availableOf(categoryId)
    if (available === null || from === null || to === null || !amount) return null
    const taken = within(envelopes, from, categoryId) ? amount : 0
    const given = within(envelopes, to, categoryId) ? amount : 0
    return available - taken + given
  }
  const fromAfter = from === null ? null : after(from)
  const toAfter = to === null ? null : after(to)
  const select = (
    id: string,
    value: string | null,
    error: Message | null,
    onChange: (categoryId: string | null) => void,
    leftOut: string | null,
  ) => (
    <Field
      id={id}
      label={t.t(id === `move-from` ? `MoveDialog.from` : `MoveDialog.to`)}
      error={messageText(t, error)}
      required
    >
      {(wiring) => (
        <select
          id={wiring.id}
          autoFocus={id === `move-from`}
          aria-describedby={wiring["aria-describedby"]}
          aria-invalid={error !== null}
          aria-required="true"
          class="pc-select"
          value={value ?? ``}
          onChange={(event) => onChange(event.currentTarget.value || null)}
          data-e2e={id}
        >
          <option value="">{t.t(`MoveDialog.choose`)}</option>
          {options(live, leftOut)}
          {id === `move-from` && held.length > 0 && (
            <optgroup label={t.t(`Categories.archivedBadge`)}>{options(held, leftOut)}</optgroup>
          )}
        </select>
      )}
    </Field>
  )
  return (
    <Modal
      open
      onClose={actions.onCancel}
      title={t.t(`Envelopes.moveMoney`)}
      cancelLabel={t.t(`BudgetDialog.close`)}
      dataE2E="move-dialog"
    >
      <ScreenForm pending={props.saving} onSubmit={() => void actions.onSave()}>
        <Stack>
          {select(
            `move-from`,
            from,
            form.fromError,
            (fromCategoryId) => actions.onChange({ fromCategoryId }),
            null,
          )}
          {select(
            `move-to`,
            to,
            form.toError,
            (toCategoryId) => actions.onChange({ toCategoryId }),
            from,
          )}
          <Field
            id="move-amount"
            label={t.t(`MoveDialog.amount`)}
            error={messageText(t, form.amountError)}
            required
          >
            {(wiring) => (
              <MoneyInput
                id={wiring.id}
                aria-describedby={wiring["aria-describedby"]}
                aria-invalid={form.amountError ? true : undefined}
                value={amount}
                onChange={(next) => actions.onChange({ amount: next })}
                currency={currency}
                decimals={amountDecimals(currency)}
                locale={format.locale}
                min={1}
                max={BUDGET_AMOUNT_MAX}
                placeholder="0"
                invalidMessage={t.t(`AccountEditor.amountInvalid`)}
                tooLargeMessage={t.t(`AccountEditor.amountTooLarge`)}
                rangeMessage={() => t.t(`MoveDialog.amountAboveZero`)}
                decimalsMessage={(count) =>
                  count === 0
                    ? t.t(`AccountEditor.amountNoDecimals`, { currency })
                    : t.t(`AccountEditor.amountDecimals`, { count, currency })}
              />
            )}
          </Field>
          {from !== null && to !== null && fromAfter !== null && toAfter !== null && (
            <p class="text-sm font-medium tabular-nums" aria-live="polite" data-e2e="move-after">
              {t.t(`MoveDialog.after`, {
                from: isolate(nameOf(from)),
                fromAfter: isolated(fromAfter),
                to: isolate(nameOf(to)),
                toAfter: isolated(toAfter),
              })}
            </p>
          )}
          {from !== null && fromAfter !== null && fromAfter < 0 && (
            <Notice tone="warning" data-e2e="move-below">
              {t.t(`MoveDialog.below`, { name: isolate(nameOf(from)) })}
            </Notice>
          )}
          {form.plan
            ? (
              <PlanRefusalNotice
                groupId={props.groupId}
                refusal={form.plan}
                navigate={props.navigate}
              />
            )
            : (
              <ErrorState
                message={messageText(t, form.error)}
                focusOnAppear
                dataE2E="move-error"
              />
            )}
          <p class="text-sm text-muted" data-e2e="move-note">
            {from !== null && archived.some((one) => one.categoryId === from)
              ? t.t(`MoveDialog.noteArchived`, { name: isolate(nameOf(from)) })
              : t.t(`MoveDialog.note`)}
          </p>
          <DialogActions>
            <Button type="button" variant="ghost" onClick={actions.onCancel}>
              {t.t(`BudgetDialog.cancel`)}
            </Button>
            <Button
              type="submit"
              busy={props.saving}
              busyLabel={t.t(`MoveDialog.moving`)}
              data-e2e="move-save"
            >
              {t.t(`MoveDialog.move`)}
            </Button>
          </DialogActions>
        </Stack>
      </ScreenForm>
    </Modal>
  )
}
