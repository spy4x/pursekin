import type { JSX } from "preact"
import { useEffect, useRef } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { DialogActions } from "@spy4x/preact-ui/dialog-actions"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { useFormat } from "@spy4x/preact-ui/format"
import { HelpPopover } from "@spy4x/preact-ui/help-popover"
import { Rich } from "@spy4x/preact-ui/i18n"
import { Stack } from "@spy4x/preact-ui/layout"
import { Modal } from "@spy4x/preact-ui/modal"
import { MoneyInput } from "@spy4x/preact-ui/money-input"
import { Notice } from "@spy4x/preact-ui/notice"
import { Progress } from "@spy4x/preact-ui/progress"
import { isolate } from "@spy4x/preact-ui/bdi"
import { formatMoney } from "@spy4x/platform/universal/money"
import { periodLabel, periodOf, PeriodUnit } from "@spy4x/time/period"
import {
  BUDGET_AMOUNT_MAX,
  type BudgetEnvelope,
  type BudgetMonth,
  ownAvailable,
} from "@domain/budgets"
import type { PlanRefusal } from "@domain/billing"
import { amountDecimals } from "@domain/money"
import { ListCard } from "./notes-screen.tsx"
import { CategoryChip, type CategoryRow, placeCategories } from "./category-parts.tsx"
import { type Navigate, ScreenForm } from "./progressive.tsx"
import { useAppText } from "./i18n.ts"
import { type Message, messageText } from "./message.ts"
import { PlanRefusalNotice } from "./plan-refusal.tsx"
import { MOVE_MONEY_ACTION, moveAction } from "./budget-move.tsx"

/** The assign dialog as the screen draws it: one category's own amount for the month on screen. */
export interface AssignFormView {
  /** `null` while the dialog, opened with no row, has no category chosen yet. */
  categoryId: string | null
  /** In the smallest unit of the main currency; `null` while the field is empty. */
  amount: number | null
  /**
   * What the category assigned itself when the dialog opened, or as last read after a conflict:
   * 0 when nothing, `null` when past the safe range.
   */
  base: number | null
  /** Someone else changed the amount while the dialog was open: it now shows their change. */
  conflict: boolean
  /** What is wrong with the category choice, shown under the select. */
  categoryError: Message | null
  /** A failure no field owns, such as an assignment that did not go through. */
  error: Message | null
  /** The household's plan refused the assignment. */
  plan: PlanRefusal | null
}

/** The assign changes the page offers; left out for a viewer. */
export interface AssignActions {
  /** Opens the dialog on a category, or with the category select when `null`. */
  onAssign(categoryId: string | null): void
  onChooseCategory(categoryId: string | null): void
  onChange(amount: number | null): void
  /** Sends the dialog's amount; resolves `true` once the server took it. */
  onSave(): Promise<boolean>
  onCancel(): void
  /** Gives each envelope with no amount yet last month's, from the page's "Assign the same". */
  onAssignSame?(): void
}

/** Why "Assign the same" failed: the plan's refusal, or else a message. */
export interface AssignSameFailureView {
  error: Message | null
  plan: PlanRefusal | null
}

/** The value `data-budget-action` gives the page's "Assign money" button, for focus to return. */
export const ASSIGN_MONEY_ACTION = `assign-money`

/** The value `data-budget-action` gives the page's "Assign the same" button. */
export const ASSIGN_SAME_ACTION = `assign-same`

/** A `YYYY-MM` month written out in `language`: `October 2026`. */
export function monthLabel(month: string, language: string): string {
  return periodLabel(periodOf(PeriodUnit.Month, `${month}-01`), language)
}

/** The category's envelope figures as one figure each, or `null` when any is past the safe range. */
function figuresOf(envelope: BudgetEnvelope | undefined):
  | Required<
    { [key in keyof BudgetEnvelope]: number }
  >
  | null {
  const figures = envelope ?? { assigned: 0, movedIn: 0, movedOut: 0, spent: 0, available: 0 }
  const values = Object.values(figures)
  return values.some((value) => value === null)
    ? null
    : figures as Required<{ [key in keyof BudgetEnvelope]: number }>
}

/** Every figure is 0: nothing assigned, moved, carried or spent. */
const isEmpty = (figures: NonNullable<ReturnType<typeof figuresOf>>) =>
  Object.values(figures).every((value) => value === 0)

/**
 * Nothing was assigned, moved or carried into the month: every envelope holds only what was spent
 * from it. The month's envelopes have just started.
 */
export function nothingAssigned(budgets: BudgetMonth): boolean {
  return budgets.rows.every((row) => {
    const figures = figuresOf(row.envelope)
    return figures !== null && figures.assigned === 0 && figures.movedIn === 0 &&
      figures.movedOut === 0 && figures.available === -figures.spent
  })
}

/** Formats an amount in the month's main currency. */
export function useMoney(currency: string): (amount: number) => string {
  const format = useFormat()
  return (amount) =>
    formatMoney(amount, currency, format.locale, { decimals: amountDecimals(currency) })
}

export interface ReadyToAssignProps {
  budgets: BudgetMonth
  /** The month on screen, written out: `December 2026`. */
  monthName: string
  /** Shows "Assign money"; left out when the month cannot be changed here. */
  onAssign?: () => void
  /** Shows "Move money"; left out when money cannot be moved in the month on screen. */
  onMove?: () => void
  /**
   * Shows "Assign the same as {last month}" when last month has assignments to copy; left out
   * when the month cannot be changed here.
   */
  onAssignSame?: () => void
  /** A send of "Assign the same" is on its way. */
  assigningSame?: boolean
}

/**
 * The month's ready to assign: the figure, what it means in its state, and "Assign money". Above
 * zero it is income not in an envelope yet; at zero everything is assigned; below zero more was
 * assigned than came in, which a warning says with the amount.
 */
export function ReadyToAssign(
  { budgets, monthName, onAssign, onMove, onAssignSame, assigningSame }: ReadyToAssignProps,
): JSX.Element {
  const t = useAppText()
  const money = useMoney(budgets.baseCurrency)
  const ready = budgets.readyToAssign ?? null
  const last = budgets.lastMonthAssignments ?? []
  const same = onAssignSame && last.length > 0 ? onAssignSame : undefined
  return (
    <section class="flex flex-col gap-3" data-e2e="envelopes-ready" aria-labelledby="ready-title">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div class="flex flex-col gap-1">
          <div class="flex items-center gap-2">
            <h2 id="ready-title" class="text-sm font-medium text-muted">
              {t.t(`Envelopes.ready`)}
            </h2>
            <HelpPopover
              label={t.t(`Envelopes.readyHelp`)}
              title={t.t(`Envelopes.readyHelp`)}
              closeLabel={t.t(`BudgetDialog.close`)}
              dataE2E="envelopes-ready-help"
            >
              <p>{t.t(`Envelopes.readyHelpBody`)}</p>
            </HelpPopover>
          </div>
          {ready === null
            ? (
              <p class="text-sm text-muted" data-e2e="envelopes-ready-too-large">
                {t.t(`Envelopes.tooLarge`)}
              </p>
            )
            : (
              <p
                class={`text-3xl font-semibold tabular-nums ${ready === 0 ? "text-muted" : ""}`}
                data-e2e="envelopes-ready-amount"
              >
                <bdi>{money(ready)}</bdi>
              </p>
            )}
          {ready !== null && ready > 0 && (
            <p class="text-sm text-muted" data-e2e="envelopes-ready-hint">
              {t.t(`Envelopes.readyHint`)}
            </p>
          )}
          {ready === 0 && (
            <p class="text-sm text-muted" data-e2e="envelopes-ready-zero">
              {t.t(`Envelopes.readyZero`, { month: monthName })}
            </p>
          )}
        </div>
        {(onAssign || onMove || same) && (
          <div class="flex flex-col gap-2 sm:flex-row">
            {same && (
              <Button
                type="button"
                variant="secondary"
                class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                onClick={same}
                busy={assigningSame}
                data-budget-action={ASSIGN_SAME_ACTION}
                data-e2e="envelopes-assign-same"
              >
                {t.t(`Envelopes.assignSame`, { month: monthLabel(last[0].month, t.language) })}
              </Button>
            )}
            {onMove && (
              <Button
                type="button"
                variant="secondary"
                class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                onClick={onMove}
                data-budget-action={MOVE_MONEY_ACTION}
                data-e2e="envelopes-move-money"
              >
                {t.t(`Envelopes.moveMoney`)}
              </Button>
            )}
            {onAssign && (
              <Button
                type="button"
                class="min-h-11 w-full sm:min-h-9 sm:w-auto"
                onClick={onAssign}
                data-budget-action={ASSIGN_MONEY_ACTION}
                data-e2e="envelopes-assign-money"
              >
                {t.t(`Envelopes.assignMoney`)}
              </Button>
            )}
          </div>
        )}
      </div>
      {ready !== null && ready < 0 && (
        <Notice tone="warning" data-e2e="envelopes-ready-over">
          {t.t(`Envelopes.readyOver`, { amount: isolate(money(-ready)) })}
        </Notice>
      )}
    </section>
  )
}

export interface EnvelopeListProps {
  budgets: BudgetMonth
  /** Each row's category, for its name, icon and colour. */
  named: ReadonlyMap<string, CategoryRow>
  /** Every category, archived ones included, for the archived envelopes' names. */
  categories: readonly CategoryRow[]
  /** Opens the assign dialog on a row; left out, the rows are read-only. */
  onAssign?: (categoryId: string) => void
  /** Opens the move dialog on an overspent row as To; left out, no row offers it. */
  onMove?: (categoryId: string) => void
}

/**
 * The month's envelopes, in the order of the categories page: each one's available figure, a bar
 * of what was spent from what it got, and what was assigned and spent. Archived categories that
 * still hold money follow, collapsed and read-only.
 */
export function EnvelopeList(
  { budgets, named, categories, onAssign, onMove }: EnvelopeListProps,
) {
  const t = useAppText()
  const money = useMoney(budgets.baseCurrency)
  const rowOf = new Map(budgets.rows.map((row) => [row.categoryId, row]))
  const placed = placeCategories(
    [...named.values()].filter((category) => rowOf.has(category.id)),
    t.language,
  )
  const parents = new Set(budgets.rows.flatMap((row) => row.parentId ?? []))
  const archived = budgets.archivedEnvelopes ?? []
  const byId = new Map(categories.map((category) => [category.id, category]))
  // Move offers only on what a category holds itself: a parent whose overspend is its
  // subcategory's gets none, and that subcategory its own.
  const moveable = (categoryId: string) => {
    const own = ownAvailable(budgets, categoryId)
    return own !== null && own < 0
  }
  return (
    <>
      <ListCard dataE2E="envelopes-list">
        {placed.map(({ category, parent }) => (
          <EnvelopeRow
            key={category.id}
            category={category}
            child={parent !== null}
            parent={parents.has(category.id)}
            envelope={rowOf.get(category.id)!.envelope}
            moveable={moveable(category.id)}
            money={money}
            onAssign={onAssign}
            onMove={onMove}
          />
        ))}
      </ListCard>
      {archived.length > 0 && (
        <details class="text-sm" data-e2e="envelopes-archived">
          <summary class="flex min-h-11 cursor-pointer items-center sm:min-h-9">
            {t.t(`Envelopes.archived`, { count: archived.length })}
          </summary>
          <ul class="mt-2 flex flex-col gap-2 ps-4">
            {archived.map(({ categoryId, envelope }) => (
              <li key={categoryId} class="flex justify-between gap-3">
                <bdi class="min-w-0 truncate">{byId.get(categoryId)?.name ?? ``}</bdi>
                <span class="pc-num">
                  {envelope.available === null
                    ? t.t(`Envelopes.tooLarge`)
                    : <bdi>{money(envelope.available)}</bdi>}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

/**
 * One envelope: its chip and name with what is available, then a bar of what was spent from what
 * it got (danger when overspent, with the words saying so), then what was assigned and spent. An
 * envelope with every figure at 0 says "Nothing assigned" and has no bar. The Budgets screen draws
 * it with its buttons; the overview's budgets widget draws it read-only and flush.
 */
export function EnvelopeRow(
  { category, child, parent, envelope, moveable, money, onAssign, onMove, flush }: {
    category: CategoryRow
    child: boolean
    /** It has subcategories: its figures include theirs. */
    parent: boolean
    /** The category's envelope this month; none reads as every figure 0. */
    envelope: BudgetEnvelope | undefined
    /**
     * Whether its Move button shows: its own balance is below zero, which for a parent leaves out
     * its subcategories' overspend. Defaults to the envelope's own overspend when not given.
     */
    moveable?: boolean
    money(amount: number): string
    onAssign?: (categoryId: string) => void
    onMove?: (categoryId: string) => void
    /** No side padding of its own, for a list inside a card that already has it. */
    flush?: boolean
  },
): JSX.Element {
  const t = useAppText()
  const figures = figuresOf(envelope)
  const empty = figures !== null && isEmpty(figures)
  const over = figures !== null && figures.available < 0
  const name = isolate(category.name)
  const hidden = (text: string) => <span class="sr-only">{text}</span>
  const rowName = figures && `${
    t.t(`Envelopes.rowName`, {
      name,
      available: money(figures.available),
      assigned: money(figures.assigned),
      spent: money(figures.spent),
    })
  }${parent ? ` ${t.t(`Envelopes.includesChildren`)}` : ``}`
  const moved = figures && [
    figures.movedIn !== 0 && t.t(`Envelopes.movedIn`, { amount: money(figures.movedIn) }),
    figures.movedOut !== 0 && t.t(`Envelopes.movedOut`, { amount: money(figures.movedOut) }),
  ].filter(Boolean)
  return (
    <li
      class={`flex items-start gap-3 py-3 ${flush ? "" : "px-4 sm:px-6"} ${
        child ? "ps-16 sm:ps-16" : ""
      }`}
      data-e2e={`envelope-${category.id}`}
    >
      <CategoryChip icon={category.icon} color={category.color} size={child ? "sm" : "md"} />
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        <div class="flex items-baseline justify-between gap-3">
          <span class="line-clamp-2 min-w-0 text-sm font-medium">
            <bdi>{category.name}</bdi>
          </span>
          {figures && (
            <span
              class={`pc-num shrink-0 text-sm font-semibold ${
                over ? "text-danger" : empty ? "text-muted" : ""
              }`}
              data-e2e="envelope-available"
            >
              <bdi>{money(figures.available)}</bdi>
            </span>
          )}
        </div>
        {figures === null && (
          <span class="text-xs text-muted" data-e2e="envelope-too-large">
            {t.t(`Envelopes.tooLarge`)}
          </span>
        )}
        {figures && !empty && (
          <Progress
            value={over ? 1 : figures.spent}
            max={over ? 1 : figures.spent + figures.available}
            showValue={false}
            tone={over ? "danger" : "primary"}
            ariaLabel={rowName!}
          />
        )}
        {over && (
          <span class="text-xs text-danger" data-e2e="envelope-overspent">
            {t.t(`Envelopes.overspent`, { amount: isolate(money(-figures.available)) })}
          </span>
        )}
        {figures && (
          <span class="pc-num text-xs text-muted" data-e2e="envelope-figures">
            {empty ? t.t(`Envelopes.nothing`) : [
              t.t(`Envelopes.assignedSpent`, {
                assigned: isolate(money(figures.assigned)),
                spent: isolate(money(figures.spent)),
              }),
              ...moved!,
            ].join(` · `)}
          </span>
        )}
      </div>
      {onMove && (moveable ?? over) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          class="min-h-11 shrink-0 sm:min-h-9"
          onClick={() => onMove(category.id)}
          data-budget-action={moveAction(category.id)}
          data-e2e="envelope-move"
        >
          <Rich parts={t.parts(`Envelopes.moveOn`, { name })} tags={{ hidden }} />
        </Button>
      )}
      {onAssign && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          class="-me-3 min-h-11 shrink-0 sm:min-h-9"
          onClick={() => onAssign(category.id)}
          data-budget-action={category.id}
          data-e2e="envelope-assign"
        >
          <Rich parts={t.parts(`Envelopes.assignOn`, { name })} tags={{ hidden }} />
        </Button>
      )}
    </li>
  )
}

export interface AssignDialogProps {
  form: AssignFormView
  budgets: BudgetMonth
  /** Each row's category, for the select and the title. */
  named: ReadonlyMap<string, CategoryRow>
  /** The month on screen, written out. */
  monthName: string
  /** The dialog opened with no row: the category select comes first. */
  withSelect: boolean
  saving: boolean
  groupId: string
  actions: AssignActions
  navigate?: Navigate
}

/**
 * The assign dialog: the category's own amount for the month on screen in the main currency, what
 * it has and what is ready to assign, and what both become after this. 0 or an empty field clears
 * the assignment. Assigning more than is ready warns and still saves.
 */
export function AssignDialog(props: AssignDialogProps): JSX.Element {
  const { form, budgets, named, monthName, actions } = props
  const t = useAppText()
  const format = useFormat()
  const money = useMoney(budgets.baseCurrency)
  const currency = budgets.baseCurrency
  const row = budgets.rows.find((candidate) => candidate.categoryId === form.categoryId)
  const name = form.categoryId ? named.get(form.categoryId)?.name ?? `` : ``
  const parent = row !== undefined &&
    budgets.rows.some((other) => other.parentId === row.categoryId)
  const available = row?.envelope?.available ?? null
  const ready = budgets.readyToAssign ?? null
  const delta = form.base === null ? null : (form.amount ?? 0) - form.base
  // The dialog assigns in the main currency: last month's amount in another one is not offered.
  const lastMonth = form.categoryId === null ? undefined : budgets.lastMonthAssignments?.find(
    (entry) =>
      entry.categoryId === form.categoryId && entry.currency === currency && entry.amount > 0,
  )
  const placed = placeCategories(
    [...named.values()].filter((category) =>
      budgets.rows.some((r) => r.categoryId === category.id)
    ),
    t.language,
  )
  const amountRow = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (form.conflict) amountRow.current?.querySelector(`input`)?.focus()
  }, [form.conflict])
  // A word joiner keeps a minus on the line of its amount when the sentence wraps.
  const isolated = (amount: number) => isolate(money(amount).replace(/[-\u2212]/g, `$&\u2060`))
  return (
    <Modal
      open
      onClose={actions.onCancel}
      title={form.categoryId
        ? t.t(`AssignDialog.title`, { name: isolate(name) })
        : t.t(`Envelopes.assignMoney`)}
      cancelLabel={t.t(`BudgetDialog.close`)}
      dataE2E="assign-dialog"
    >
      <ScreenForm pending={props.saving} onSubmit={() => void actions.onSave()}>
        <Stack>
          {form.conflict && (
            <Notice tone="info" data-e2e="assign-conflict">{t.t(`AssignDialog.conflict`)}</Notice>
          )}
          {props.withSelect && (
            <Field
              id="assign-category"
              label={t.t(`AssignDialog.category`)}
              error={messageText(t, form.categoryError)}
              required
            >
              {(wiring) => (
                <select
                  id={wiring.id}
                  autoFocus
                  aria-describedby={wiring["aria-describedby"]}
                  aria-invalid={form.categoryError !== null}
                  aria-required="true"
                  class="pc-select"
                  value={form.categoryId ?? ``}
                  onChange={(event) => actions.onChooseCategory(event.currentTarget.value || null)}
                  data-e2e="assign-category"
                >
                  <option value="">{t.t(`AssignDialog.chooseCategory`)}</option>
                  {placed.map(({ category, parent }) => (
                    <option key={category.id} value={category.id}>
                      {parent ? `— ${category.name}` : category.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <div ref={amountRow} data-e2e="assign-amount">
            <Field
              id="assign-amount"
              label={t.t(`AssignDialog.amount`, { month: monthName })}
              hint={parent
                ? `${t.t(`AssignDialog.parentHint`, { name: isolate(name) })} ${
                  t.t(`AssignDialog.hint`, { month: monthName })
                }`
                : t.t(`AssignDialog.hint`, { month: monthName })}
            >
              {(wiring) => (
                <MoneyInput
                  id={wiring.id}
                  autoFocus={!props.withSelect}
                  aria-describedby={wiring["aria-describedby"]}
                  value={form.amount}
                  onChange={actions.onChange}
                  currency={currency}
                  decimals={amountDecimals(currency)}
                  locale={format.locale}
                  min={0}
                  max={BUDGET_AMOUNT_MAX}
                  placeholder="0"
                  invalidMessage={t.t(`AccountEditor.amountInvalid`)}
                  tooLargeMessage={t.t(`AccountEditor.amountTooLarge`)}
                  rangeMessage={() => t.t(`AssignDialog.amountRange`)}
                  decimalsMessage={(count) =>
                    count === 0
                      ? t.t(`AccountEditor.amountNoDecimals`, { currency })
                      : t.t(`AccountEditor.amountDecimals`, { count, currency })}
                />
              )}
            </Field>
          </div>
          {lastMonth && (
            <Button
              type="button"
              variant="outline"
              class="min-h-11 self-start sm:min-h-9"
              onClick={() => actions.onChange(lastMonth.amount)}
              data-e2e="assign-same-fill"
            >
              {t.t(`AssignDialog.sameAs`, {
                month: monthLabel(lastMonth.month, t.language),
                amount: isolate(money(lastMonth.amount)),
              })}
            </Button>
          )}
          {form.categoryId && (
            <div class="flex flex-col gap-1 text-sm tabular-nums" data-e2e="assign-figures">
              {available !== null && (
                <p>{t.t(`AssignDialog.availableNow`, { amount: isolated(available) })}</p>
              )}
              {ready !== null && <p>{t.t(`AssignDialog.ready`, { amount: isolated(ready) })}</p>}
              {delta !== null && delta !== 0 && available !== null && ready !== null && (
                <p class="font-medium" aria-live="polite" data-e2e="assign-after">
                  {t.t(`AssignDialog.after`, {
                    name: isolate(name),
                    available: isolated(available + delta),
                    ready: isolated(ready - delta),
                  })}
                </p>
              )}
            </div>
          )}
          {delta !== null && delta > 0 && ready !== null && ready - delta < 0 && (
            <Notice tone="warning" data-e2e="assign-over">
              {t.t(`AssignDialog.over`, { amount: isolated(delta - Math.max(ready, 0)) })}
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
                dataE2E="assign-error"
              />
            )}
          <DialogActions>
            <Button type="button" variant="ghost" onClick={actions.onCancel}>
              {t.t(`BudgetDialog.cancel`)}
            </Button>
            <Button
              type="submit"
              busy={props.saving}
              busyLabel={t.t(`BudgetDialog.saving`)}
              data-e2e="assign-save"
            >
              {t.t(`AssignDialog.assign`)}
            </Button>
          </DialogActions>
        </Stack>
      </ScreenForm>
    </Modal>
  )
}
