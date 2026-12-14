import type { ComponentChildren, JSX, Ref } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { ConfirmDialog } from "@spy4x/preact-ui/confirm-dialog"
import { DialogActions } from "@spy4x/preact-ui/dialog-actions"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { Field } from "@spy4x/preact-ui/field"
import { useFormat } from "@spy4x/preact-ui/format"
import { Stack } from "@spy4x/preact-ui/layout"
import { LoadingSkeleton } from "@spy4x/preact-ui/loading-skeleton"
import { Modal } from "@spy4x/preact-ui/modal"
import { MoneyInput } from "@spy4x/preact-ui/money-input"
import { Notice } from "@spy4x/preact-ui/notice"
import { PageHeader } from "@spy4x/preact-ui/page-header"
import { PeriodStepper } from "@spy4x/preact-ui/period-stepper"
import { UsageMeter, type UsageMeterLabels } from "@spy4x/preact-ui/usage-meter"
import { isolate } from "@spy4x/preact-ui/bdi"
import { SavedCopyNotice } from "@spy4x/preact-system/saved-copy-notice"
import { IconPencilSquare } from "@spy4x/preact-icons"
import { formatMoney } from "@spy4x/platform/universal/money"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { currentPeriod, periodLabel, periodOf, PeriodUnit } from "@spy4x/time/period"
import {
  BUDGET_AMOUNT_MAX,
  type BudgetBound,
  type BudgetLimit,
  BudgetLimitSource,
  BudgetMethod,
  type BudgetMonth,
  type BudgetRow,
} from "@domain/budgets"
import type { PlanRefusal } from "@domain/billing"
import { amountDecimals } from "@domain/money"
import { Link } from "@spy4x/preact-ui/link"
import { Rich } from "@spy4x/preact-ui/i18n"
import {
  ASSIGN_MONEY_ACTION,
  type AssignActions,
  AssignDialog,
  type AssignFormView,
  EnvelopeList,
  nothingAssigned,
  ReadyToAssign,
} from "./budget-envelopes.tsx"
import { CHOOSE_METHOD_QUERY, methodName } from "./budget-method.tsx"
import { ListCard, ListEmpty, NoGroup, type NotesGroup } from "./notes-screen.tsx"
import { CategoryChip, type CategoryRow, placeCategories } from "./category-parts.tsx"
import { useWaited } from "./tag-editor-screen.tsx"
import { CATEGORY_PATHS, GROUP_PATHS, type Navigate, ScreenForm } from "./progressive.tsx"
import { useAppText } from "./i18n.ts"
import { type Message, messageText } from "./message.ts"
import { PlanRefusalNotice } from "./plan-refusal.tsx"

/** The limit dialog as the screen draws it: one category's limit from the month on screen. */
export interface BudgetFormView {
  categoryId: string
  /** In the smallest unit of `currency`; `null` while the field is empty. */
  amount: number | null
  currency: string
  /** The category's own limit when the dialog opened, or as last read after a conflict. */
  base: BudgetLimit | null
  /** Someone else changed the limit while the dialog was open: it now shows their change. */
  conflict: boolean
  /** What is wrong with the amount, shown under its field. */
  amountError: Message | null
  /**
   * The server refused the amount past a bound of R20: over what the parent's limit leaves, or
   * under the subcategories' sum. Shown under the field like {@link amountError}, naming the bound.
   */
  bound: {
    code: "BUDGET_OVER_PARENT" | "BUDGET_UNDER_CHILDREN"
    limit: BudgetBound
  } | null
  /** A failure no field owns, such as a save that did not go through. */
  error: Message | null
  /** The household's plan refused the limit. */
  plan: PlanRefusal | null
}

/** The changes the page offers; left out for a viewer. */
export interface BudgetActions {
  /** Opens the dialog on a category. */
  onEdit(categoryId: string): void
  onChange(amount: number | null): void
  /** Saves the dialog's limit; resolves `true` once the server took it. */
  onSave(): Promise<boolean>
  /** Removes the category's own limit from the month on; resolves `true` once it is gone. */
  onRemove(): Promise<boolean>
  onCancel(): void
}

export interface BudgetsScreenProps {
  /** `null` while the group is not known yet (loading), or when the person is not a member. */
  group: NotesGroup | null
  /** The month on screen, `YYYY-MM`. */
  month: string
  /** The current instant and the household's zone: they decide which month is this month. */
  now: Date
  timeZone: string
  onMonth(month: string): void
  /** The month's bars; `null` until the first read answers. */
  budgets: BudgetMonth | null
  /** The household's categories, for each bar's name, icon and colour. */
  categories: readonly CategoryRow[]
  loading: boolean
  error: Message | null
  onRetry(): void
  /** When the month shown was saved on the device, while it is that copy; else `null`. */
  savedAt: number | null
  /** Whether the household's plan sets limits, and whether this person may change the plan. */
  plan: { allows: boolean; canManage: boolean }
  form: BudgetFormView | null
  saving: boolean
  actions?: BudgetActions
  /** The assign dialog of an envelope month, or `null` while it is closed. */
  assignForm?: AssignFormView | null
  /** The assign changes; left out for a viewer, like {@link actions}. */
  assignActions?: AssignActions
  /** The household's method in its current month, once known: a past month may differ. */
  currentMethod?: BudgetMethod | null
  /** An admin or the owner, who may change the method: the method line links to it. */
  canChangeMethod?: boolean
  navigate?: Navigate
  /**
   * Whether the month stepper's single keys (`[`, `]` and `.`) work: the app passes its
   * single-keys setting. Only then does the stepper bind them and show their hints. Left out, no
   * key is bound or shown.
   */
  singleKeys?: boolean
}

/**
 * The percent from which a bar says "close to the limit": the server's yellow band starts there,
 * so the meter and `budgetBand` agree on every bar.
 */
export const BUDGET_WARN_AT = 80

/** `YYYY-MM` of a period. */
const monthOf = (from: string) => from.slice(0, 7)

/** The household's month now, `YYYY-MM`. */
const currentMonthOf = ({ now, timeZone }: { now: Date; timeZone: string }) =>
  monthOf(currentPeriod(PeriodUnit.Month, { now, timeZone }).from)

/**
 * The meter's words, with "over the limit" in place of the library's plain "over". `about` marks a
 * row with a converted figure (its spending, or a parent limit summed from children in other
 * currencies), which is not exact. The figure above the bar stays plain, since it cannot wrap on a
 * phone, and screen readers hear "about" in the meter's text; the lines under the bar say "about"
 * in sight, and the screen's rates line says the month was converted.
 */
function meterLabels(t: Translator<string>, about: boolean): Partial<UsageMeterLabels> {
  if (!about) {
    return {
      over: (over) => t.t(`Budgets.meterOver`, { over }),
      valueTextOver: (used, limit, over) =>
        t.t(`Budgets.meterValueTextOver`, { used, limit, over }),
    }
  }
  return {
    left: (left) => t.t(`Budgets.meterLeftAbout`, { left }),
    near: (left) => t.t(`Budgets.meterNearAbout`, { left }),
    over: (over) => t.t(`Budgets.meterOverAbout`, { over }),
    valueText: (used, limit, percent, left) =>
      t.t(`Budgets.meterValueTextAbout`, { used, limit, percent, left }),
    valueTextNear: (used, limit, percent, left) =>
      t.t(`Budgets.meterValueTextNearAbout`, { used, limit, percent, left }),
    valueTextReached: (used, limit) => t.t(`Budgets.meterValueTextReachedAbout`, { used, limit }),
    valueTextOver: (used, limit, over) =>
      t.t(`Budgets.meterValueTextOverAbout`, { used, limit, over }),
  }
}

/**
 * A household's budgets at `/budgets`: one month of every expense category, parents first with
 * their subcategories under them, in the order of the categories page and never re-sorted. A row
 * with a limit is a meter; a row without one says what was spent. A limit is set, changed or
 * removed in a dialog, from the month on screen on. A past month, a viewer, the device's copy and
 * a household without the plan get no way to set one; without the plan an own limit can still be
 * removed.
 */
export function BudgetsScreen(props: BudgetsScreenProps): JSX.Element {
  const { group, budgets, navigate, form } = props
  const assignForm = props.assignForm ?? null
  const t = useAppText()
  const format = useFormat()
  const page = useRef<HTMLDivElement>(null)
  const [confirming, setConfirming] = useState(false)
  /** The row whose button opened the dialog: focus goes back to it when the dialog closes. */
  const [returnTo, setReturnTo] = useState<string | null>(null)
  /** The assign dialog opened with no row, so it keeps its category select while open. */
  const [withSelect, setWithSelect] = useState(false)
  const selecting = withSelect || assignForm?.categoryId === null
  useEffect(() => {
    if (assignForm === null) setWithSelect(false)
    else if (assignForm.categoryId === null && !withSelect) {
      setWithSelect(true)
      setReturnTo((before) => before ?? ASSIGN_MONEY_ACTION)
    }
  }, [assignForm])
  const open = form !== null || confirming || assignForm !== null
  useEffect(() => {
    if (open || returnTo === null) return
    // A partner's method switch can take the button away with its mode: the heading takes focus.
    const target = page.current?.querySelector<HTMLElement>(`[data-budget-action="${returnTo}"]`) ??
      page.current?.querySelector<HTMLElement>(`h1`)
    if (target && !target.matches(`button, a`)) target.tabIndex = -1
    target?.focus()
    setReturnTo(null)
  }, [open, returnTo, budgets])
  const period = periodOf(PeriodUnit.Month, `${props.month}-01`)
  const monthName = periodLabel(period, t.language)
  const stepper = (
    <PeriodStepper
      period={period}
      onChange={(next) => props.onMonth(monthOf(next.from))}
      now={props.now}
      timeZone={props.timeZone}
      // `t` opens a new transaction everywhere in the app, so this month is `.` here.
      currentHotkey="."
      singleKeys={props.singleKeys ?? false}
    />
  )
  if (!group) {
    return (
      <Page pageRef={page}>
        <PageHeader title={t.t(`Budgets.title`)} />
        <NoGroup loading={props.loading} navigate={navigate} />
      </Page>
    )
  }
  const thisMonth = monthOf(
    currentPeriod(PeriodUnit.Month, { now: props.now, timeZone: props.timeZone }).from,
  )
  const past = props.month < thisMonth
  const editable = group.canWrite && props.actions !== undefined && !past &&
    props.savedAt === null && budgets !== null
  const canSet = editable && props.plan.allows
  const rows = budgets?.rows ?? []
  const byCategory = new Map(props.categories.map((category) => [category.id, category]))
  const named = new Map(
    rows.flatMap((row) => {
      const category = byCategory.get(row.categoryId)
      return category ? [[row.categoryId, category] as const] : []
    }),
  )
  const formName = form ? named.get(form.categoryId)?.name ?? "" : ""
  const formRow = form ? rows.find((row) => row.categoryId === form.categoryId) : undefined
  const parentName = formRow?.parentId ? named.get(formRow.parentId)?.name ?? "" : ""
  const envelopes = budgets?.method === BudgetMethod.ENVELOPES
  const leftOut = envelopes
    ? [...budgets.envelopeLeftOut ?? []].sort()
    : [...new Set(rows.flatMap((row) => row.leftOut))].sort()
  const canAssign = editable && envelopes && props.assignActions !== undefined
  const otherMethod = past && budgets !== null && props.currentMethod != null &&
    budgets.method !== props.currentMethod

  function edit(categoryId: string, remove: boolean): void {
    setReturnTo(categoryId)
    props.actions!.onEdit(categoryId)
    if (remove) setConfirming(true)
  }

  function assign(categoryId: string | null): void {
    setReturnTo(categoryId ?? ASSIGN_MONEY_ACTION)
    props.assignActions!.onAssign(categoryId)
  }

  return (
    <Page pageRef={page}>
      <PageHeader
        title={t.t(`Budgets.title`)}
        subtitle={group.name}
        subtitleDataE2E="budgets-group"
        action={<div class="hidden sm:block" data-e2e="budgets-stepper-wide">{stepper}</div>}
      />
      <div class="-mt-4 sm:hidden" data-e2e="budgets-stepper-narrow">{stepper}</div>
      <Stack>
        {envelopes && !past && (
          <p class="text-sm text-muted" data-e2e="budgets-method">
            {t.t(`Envelopes.methodLine`, { method: methodName(t, budgets.method) })}
            {props.canChangeMethod && (
              <>
                {` · `}
                <Link
                  href={`${GROUP_PATHS.settings(group.id)}?${CHOOSE_METHOD_QUERY}`}
                  navigate={navigate}
                  class="pc-link inline-flex min-h-11 items-center sm:min-h-9"
                  data-e2e="budgets-method-change"
                >
                  <Rich
                    parts={t.parts(`BudgetMethod.change`)}
                    tags={{ hidden: (text: string) => <span class="sr-only">{text}</span> }}
                  />
                </Link>
              </>
            )}
          </p>
        )}
        {leftOut.length > 0 && (
          <Notice tone="warning" data-e2e="budgets-left-out">
            {t.t(
              envelopes
                ? `Envelopes.leftOut`
                : past || props.month > thisMonth
                ? `Budgets.leftOutMonth`
                : `Budgets.leftOut`,
              {
                month: monthName,
                currencies: new Intl.ListFormat(t.language, { type: "conjunction" }).format(
                  leftOut,
                ),
              },
            )}
          </Notice>
        )}
        {past && (
          <p class="text-sm text-muted" data-e2e="budgets-past">
            {t.t(envelopes ? `Envelopes.past` : `Budgets.past`, { month: monthName })}
          </p>
        )}
        {otherMethod && (
          <p class="text-sm text-muted" data-e2e="budgets-other-method">
            {t.t(envelopes ? `Envelopes.usedEnvelopes` : `Envelopes.usedLimits`, {
              month: monthName,
            })}
          </p>
        )}
        {props.month > thisMonth && (
          <p class="text-sm text-muted" data-e2e="budgets-future">
            {t.t(`Budgets.future`, { month: monthName })}
          </p>
        )}
        {group.canWrite && !props.plan.allows && !envelopes && (
          <Notice
            tone="warning"
            title={t.t(`Budgets.planTitle`)}
            action={props.plan.canManage && (
              <Button href={GROUP_PATHS.billing(group.id)} navigate={navigate} size="sm">
                {t.t(`PlanRefusalNotice.openBilling`)}
              </Button>
            )}
            data-e2e="budgets-plan"
          >
            {props.plan.canManage
              ? t.t(`Budgets.planText`)
              : `${t.t(`Budgets.planText`)} ${t.t(`Budgets.planAskOwner`)}`}
          </Notice>
        )}
        {!group.canWrite && (
          <p class="text-sm text-muted" data-e2e="budgets-read-only">
            {t.t(`Budgets.readOnly`)}
          </p>
        )}
        <SavedCopyNotice
          savedAt={props.savedAt}
          labels={{
            title: t.t(`Budgets.savedTitle`, { month: monthName }),
            body: (time) => t.t(`Budgets.savedBody`, { time }),
          }}
          data-e2e="budgets-saved-copy"
        />
        <List
          {...props}
          named={named}
          editable={editable}
          canSet={canSet}
          onEdit={edit}
          monthName={monthName}
          onAssign={canAssign ? assign : undefined}
        />
        {
          // A copy saved before months had a rate date has none: nothing reads as converted.
          // Envelope figures are left out of the rate date, so envelope months say nothing.
          !envelopes && budgets?.rateDate && (
            <p class="text-sm text-muted" data-e2e="budgets-rates">
              {t.t(`MoneyWidgets.rates`, { date: format.utc().date(budgets.rateDate) })}
            </p>
          )
        }
      </Stack>
      {assignForm && budgets && props.assignActions && (
        <AssignDialog
          form={assignForm}
          budgets={budgets}
          named={named}
          monthName={monthName}
          withSelect={selecting}
          saving={props.saving}
          groupId={group.id}
          actions={props.assignActions}
          navigate={navigate}
        />
      )}
      {form && !confirming && (
        <BudgetDialog
          form={form}
          name={formName}
          parentName={parentName}
          allowance={formRow?.allowance ?? null}
          month={monthName}
          saving={props.saving}
          canRemove={form.base !== null}
          groupId={group.id}
          actions={props.actions!}
          onRemove={() => setConfirming(true)}
          navigate={navigate}
        />
      )}
      {form && confirming && (
        <ConfirmDialog
          title={t.t(`BudgetRemove.title`, { name: isolate(formName) })}
          confirmLabel={t.t(`BudgetRemove.confirm`)}
          cancelLabel={t.t(`BudgetDialog.cancel`)}
          tone="danger"
          busy={props.saving}
          onConfirm={() =>
            void props.actions!.onRemove().then((removed) => {
              if (removed) setConfirming(false)
            })}
          onCancel={() => {
            setConfirming(false)
            props.actions!.onCancel()
          }}
          dataE2E="budget-remove-dialog"
          confirmDataE2E="budget-remove-confirm"
        >
          <Stack>
            <p class="text-sm text-muted">
              {t.t(`BudgetRemove.message`, { name: isolate(formName), month: monthName })}
            </p>
            <ErrorState message={messageText(t, form.error)} focusOnAppear />
          </Stack>
        </ConfirmDialog>
      )}
    </Page>
  )
}

type Listed = BudgetsScreenProps & {
  named: ReadonlyMap<string, CategoryRow>
  editable: boolean
  canSet: boolean
  onEdit(categoryId: string, remove: boolean): void
  monthName: string
  /** Opens the assign dialog; left out when the envelope month cannot be changed here. */
  onAssign?: (categoryId: string | null) => void
}

/** The month's rows, or the page's loading, error and empty states. */
function List(props: Listed): JSX.Element | null {
  const t = useAppText()
  const { budgets, named, group, navigate } = props
  const waited = useWaited(props.loading && budgets === null)
  if (budgets === null) {
    if (props.error) {
      return (
        <div class="flex flex-col items-center gap-3" data-e2e="budgets-error">
          <ErrorState message={messageText(t, props.error)} />
          <Button
            type="button"
            variant="secondary"
            class="min-h-11 sm:min-h-9"
            busy={props.loading}
            busyLabel={t.t(`Budgets.loading`)}
            onClick={props.onRetry}
            data-e2e="budgets-retry"
          >
            {t.t(`Budgets.retry`)}
          </Button>
        </div>
      )
    }
    return waited
      ? (
        <div data-e2e="budgets-loading">
          <p role="status" class="sr-only">{t.t(`Budgets.loading`)}</p>
          <LoadingSkeleton rows={6} />
        </div>
      )
      : null
  }
  if (budgets.rows.length === 0) {
    const canWrite = group?.canWrite === true
    return (
      <ListEmpty
        title={canWrite ? t.t(`Budgets.emptyTitle`) : t.t(`Budgets.emptyViewer`)}
        description={canWrite ? t.t(`Budgets.emptyText`) : undefined}
        action={canWrite && (
          <Button
            href={CATEGORY_PATHS.new}
            navigate={navigate}
            variant="secondary"
            data-e2e="budgets-add-category"
          >
            {t.t(`Budgets.emptyAction`)}
          </Button>
        )}
      />
    )
  }
  if (budgets.method === BudgetMethod.ENVELOPES) {
    const onAssign = props.onAssign
    const thisOrLater = props.month >= currentMonthOf(props)
    const start = thisOrLater && nothingAssigned(budgets)
    return (
      <>
        <ReadyToAssign
          budgets={budgets}
          monthName={props.monthName}
          onAssign={onAssign && (() => onAssign(null))}
        />
        {start && (onAssign || !group?.canWrite) && (
          <p class="text-sm text-muted" data-e2e="envelopes-start">
            {onAssign
              ? t.t(`Envelopes.start`, { month: props.monthName })
              : t.t(`Envelopes.startViewer`, { month: props.monthName })}
          </p>
        )}
        <EnvelopeList
          budgets={budgets}
          named={named}
          categories={props.categories}
          onAssign={onAssign}
        />
      </>
    )
  }
  const noLimits = budgets.rows.every((row) => row.limit === null)
  return (
    <>
      {noLimits && (props.canSet || !group?.canWrite) && (
        <p class="text-sm text-muted" data-e2e="budgets-no-limits">
          {props.canSet ? t.t(`Budgets.noLimits`) : t.t(`Budgets.noLimitsViewer`)}
        </p>
      )}
      <ListCard dataE2E="budgets-list">
        <BudgetBars
          rows={budgets.rows}
          named={named}
          editable={props.editable}
          canSet={props.canSet}
          onEdit={props.onEdit}
        />
      </ListCard>
    </>
  )
}

/** What {@link BudgetBars} draws, and the changes it offers. */
export interface BudgetBarsProps {
  /** The month's rows to draw; each needs its category in `named`. */
  rows: readonly BudgetRow[]
  /** Each row's category, for its name, icon and colour. */
  named: ReadonlyMap<string, CategoryRow>
  /** Whether each row offers its button; left out, the bars are read-only. */
  editable?: boolean
  canSet?: boolean
  onEdit?(categoryId: string, remove: boolean): void
  /** Rows with no side padding of their own, for a list inside a card that already has it. */
  flush?: boolean
}

/**
 * A month's bars as list items, in the order of the categories page: each parent followed by its
 * subcategories. The Budgets screen draws them in its list with their buttons; the overview's
 * budgets widget draws the same bars read-only.
 */
export function BudgetBars(props: BudgetBarsProps): JSX.Element {
  const t = useAppText()
  const rowOf = new Map(props.rows.map((row) => [row.categoryId, row]))
  const placed = placeCategories(
    [...props.named.values()].filter((category) => rowOf.has(category.id)),
    t.language,
  )
  return (
    <>
      {placed.map(({ category, parent }) => (
        <Row
          key={category.id}
          category={category}
          child={parent !== null}
          row={rowOf.get(category.id)!}
          editable={props.editable === true}
          canSet={props.canSet === true}
          onEdit={props.onEdit ?? (() => {})}
          flush={props.flush === true}
        />
      ))}
    </>
  )
}

/**
 * One category's month: its chip, then its meter, or its name with what was spent. The button at
 * the end sets or changes the limit; without the plan it removes an own limit.
 */
function Row(
  { category, child, row, editable, canSet, onEdit, flush }: {
    category: CategoryRow
    child: boolean
    row: BudgetRow
    editable: boolean
    canSet: boolean
    onEdit(categoryId: string, remove: boolean): void
    flush: boolean
  },
): JSX.Element {
  const t = useAppText()
  const format = useFormat()
  const money = (amount: number) =>
    formatMoney(amount, row.currency, format.locale, { decimals: amountDecimals(row.currency) })
  const name = isolate(category.name)
  const own = row.source === BudgetLimitSource.OWN
  // A copy saved on the device before rows had a rate date has none: it reads as not converted.
  const about = Boolean(row.rateDate)
  const button = !editable ? null : canSet && own
    ? (
      <Button
        type="button"
        variant="ghost"
        size="none"
        class="size-11 shrink-0 sm:size-9"
        aria-label={t.t(`Budgets.changeLimitOn`, { name })}
        onClick={() => onEdit(category.id, false)}
        data-budget-action={category.id}
        data-e2e="budget-change"
      >
        <IconPencilSquare class="size-5" aria-hidden="true" />
      </Button>
    )
    : canSet
    ? (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        class="min-h-11 shrink-0 sm:min-h-9"
        aria-label={t.t(`Budgets.setLimitOn`, { name })}
        onClick={() => onEdit(category.id, false)}
        data-budget-action={category.id}
        data-e2e="budget-set"
      >
        {t.t(`Budgets.setLimit`)}
      </Button>
    )
    : own
    ? (
      <Button
        type="button"
        variant="danger-ghost"
        size="sm"
        class="min-h-11 shrink-0 sm:min-h-9"
        aria-label={t.t(`Budgets.removeLimitOn`, { name })}
        onClick={() => onEdit(category.id, true)}
        data-budget-action={category.id}
        data-e2e="budget-remove"
      >
        {t.t(`BudgetDialog.remove`)}
      </Button>
    )
    : null
  return (
    <li
      class={`flex items-center gap-3 py-3 ${flush ? "" : "px-4 sm:px-6"} ${
        child ? (flush ? "ps-12" : "ps-16 sm:ps-16") : ""
      }`}
      data-e2e={`budget-${category.id}`}
    >
      <CategoryChip icon={category.icon} color={category.color} size={child ? "sm" : "md"} />
      <div class="flex min-w-0 flex-1 flex-col gap-1">
        {row.spending === null
          ? (
            <>
              <span class="min-w-0 truncate text-sm font-medium">
                <bdi>{category.name}</bdi>
              </span>
              <span class="text-xs text-muted" data-e2e="budget-too-large">
                {t.t(`Budgets.tooLarge`)}
              </span>
            </>
          )
          : row.limit
          ? (
            <UsageMeter
              used={row.spending}
              limit={row.limit.amount}
              format={money}
              label={category.name}
              warnAt={BUDGET_WARN_AT}
              labels={meterLabels(t, about)}
              locale={format.locale}
            />
          )
          : (
            <div class="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
              <span class="min-w-0 truncate text-sm font-medium">
                <bdi>{category.name}</bdi>
              </span>
              <span class="pc-num text-xs text-muted" data-e2e="budget-spent">
                {t.t(about ? `Budgets.spentAbout` : `Budgets.spent`, {
                  amount: money(row.spending),
                })}
              </span>
            </div>
          )}
        {row.source === BudgetLimitSource.CHILDREN && (
          <div class="flex flex-wrap items-center justify-between gap-x-3">
            <span class="text-xs text-muted" data-e2e="budget-children-sum">
              {t.t(`Budgets.childrenSum`)}
            </span>
            {button && <span class="-me-3 ms-auto">{button}</span>}
          </div>
        )}
      </div>
      {/* A sum's button sits under its bar, and this keeps the bar as long as the others. */}
      {row.source === BudgetLimitSource.CHILDREN
        ? button && <span class="size-11 shrink-0 sm:size-9" aria-hidden="true" />
        : button}
    </li>
  )
}

/**
 * The limit dialog: the amount in the limit's own currency or the household's base currency, the
 * months it applies to, and Save. "Remove limit" sits at the footer's start while the category has
 * a limit of its own, and asks first. Enter saves; Escape and Cancel close it.
 */
function BudgetDialog(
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

/** The page's content, in the column the app's frame sets: never a width of its own. */
function Page(
  { children, pageRef }: { children?: ComponentChildren; pageRef?: Ref<HTMLDivElement> },
): JSX.Element {
  return <div ref={pageRef} class="flex flex-col gap-8">{children}</div>
}
