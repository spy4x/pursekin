import { signal } from "@preact/signals"
import { useEffect, useRef, useState } from "preact/hooks"
import { useLocation } from "wouter-preact"
import { createOnlineStatus } from "@spy4x/preact-signals/online"
import { entitlementsOf } from "@domain/billing"
import { BudgetMethod, ownFigures } from "@domain/budgets"
import { canRename, canWrite, groupTimeZone } from "@domain/groups"
import { amountDecimals } from "@domain/money"
import { isolate } from "@spy4x/preact-ui/bdi"
import { useFormat } from "@spy4x/preact-ui/format"
import { formatMoney } from "@spy4x/platform/universal/money"
import { currentPeriod, periodLabel, periodOf, PeriodUnit } from "@spy4x/time/period"
import { type BudgetActions, BudgetsScreen } from "@ui/budgets/budgets-screen.tsx"
import type { AssignActions } from "@ui/budgets/budget-envelopes.tsx"
import type { MoveActions } from "@ui/budgets/budget-move.tsx"
import { messageText } from "@ui/shell/message.ts"
import { CHOOSE_METHOD_QUERY } from "@ui/budgets/budget-method.tsx"
import { GROUP_PATHS } from "@ui/shell/progressive.tsx"
import { useAppText } from "@ui/shell/i18n.ts"
import { singleKeys } from "@platform/shortcuts.ts"
import { billingStore } from "../state/billing.ts"
import { budgetMethodStore } from "../state/budget-method.ts"
import { type BudgetMoved, budgetsStore } from "../state/budgets.ts"
import { categoriesStore } from "../state/categories.ts"
import { siteOrigin } from "../state/demo.ts"
import { groupsStore } from "../state/groups.ts"
import { toasts } from "../state/toasts.ts"
import { categoryRow } from "./CategoriesView.tsx"
import { announceInterruption } from "./budget-interruption.ts"
import { offersMove, zonedMonth } from "./budgets-month.ts"
import { HELP_SLUGS, helpHref } from "./help-href.ts"
import { useLinkedGroup, useLinkedMonth } from "./linked-group.ts"
import type { BudgetsPageActions } from "./shortcuts.ts"

/** The budgets page's palette commands, `a` and `m`, while it offers them; `null` elsewhere. */
export const budgetsPageActions = signal<BudgetsPageActions | null>(null)

const online = createOnlineStatus()

/** Whether the budgets page shows its month stepper, which binds `[`, `]` and `.`. */
export const budgetsMonthKeys = signal(false)

/** When the page last followed the clock: a month that was current then gives way to today's. */
let followedAt = new Date()

/**
 * Wires the budgets page to its store for `/budgets`: one month of the selected household's
 * expense categories, the current month in the household's time zone first. Whoever may write
 * notes may change limits and assign money, and move money between envelopes in the current month
 * while online (`offersMove`); a viewer reads them. The plan is read once per
 * household, and while it is unknown setting stays offered: the server refuses it if the plan does
 * not allow it. The daily budget messages link here with their household (`useLinkedGroup`), and
 * the overview's budgets card with its household and its month (`useLinkedMonth`), which opens
 * that month once and leaves the address. Opened before
 * the households load, it reads the current month in UTC, then moves to the household's current
 * month once its time zone is known, unless the person stepped to another month meanwhile
 * (`zonedMonth`). A page on the current month moves to the new one when that month ends, whether it
 * stayed open or is opened again; a month the person stepped to stays. The method in the current
 * month comes from the method store, so a past month under the other method says so.
 */
export function BudgetsView() {
  const [, navigate] = useLocation()
  const t = useAppText()
  const format = useFormat()
  const store = budgetsStore
  useEffect(() => online.watch(), [])
  const groupId = useLinkedGroup()
  // A month the overview's budgets card names: the household's first read below asks for it.
  const linked = useLinkedMonth(groupId, (group, at) => void store.open(group, at))
  const membership = groupId
    ? groupsStore.groups.value.find((group) => group.id === groupId)
    : undefined
  const timeZone = groupTimeZone(membership ?? {})
  const [now, setNow] = useState(() => new Date())
  const monthAt = (at: Date) =>
    currentPeriod(PeriodUnit.Month, { now: at, timeZone }).from.slice(0, 7)
  const thisMonth = monthAt(now)
  const shown = store.groupId.value === groupId ? store.month.value : null
  /** The new current month, when the one on screen was current until it ended. */
  const followed = linked ? null : zonedMonth(monthAt(followedAt), shown, thisMonth)
  const month = linked ?? shown ?? thisMonth
  /** The month the first read guessed before the household's time zone was known, if it did. */
  const guessed = useRef<string | null>(null)
  // Once per household: a step to another month reads only that month, in `onMonth`.
  useEffect(() => {
    if (!groupId) return
    guessed.current = !membership && !linked && month === thisMonth ? month : null
    void store.open(groupId, month)
    void categoriesStore.open(groupId)
    void budgetMethodStore.open(groupId)
    if (billingStore.current.value?.groupId !== groupId) void billingStore.load(groupId)
  }, [groupId])
  useEffect(() => {
    followedAt = now
    if (groupId && followed !== null) void store.open(groupId, followed)
  }, [now])
  // Every minute, and when a suspended app, whose timers stood still, is shown again.
  useEffect(() => {
    const tick = () => {
      // The month's end never closes a dialog someone is filling in: a later minute moves on.
      if (store.form.value ?? store.assignForm.value ?? store.moveForm.value) return
      setNow((last) => {
        const next = new Date()
        return monthAt(next) === monthAt(last) ? last : next
      })
    }
    const timer = setInterval(tick, 60_000)
    document.addEventListener(`visibilitychange`, tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener(`visibilitychange`, tick)
    }
  }, [timeZone])
  const interrupted = store.interrupted.value
  useEffect(() => announceInterruption(store.interrupted, t, toasts), [interrupted])
  useEffect(() => {
    if (!groupId || !membership || guessed.current === null) return
    const next = zonedMonth(guessed.current, store.month.value, thisMonth)
    guessed.current = null
    if (next !== null && store.groupId.value === groupId) void store.open(groupId, next)
  }, [groupId, membership !== undefined, thisMonth])
  // The stepper shows only with a household, so the shortcuts dialog lists its keys only then.
  const hasGroup = membership !== undefined
  useEffect(() => {
    if (!hasGroup) return
    budgetsMonthKeys.value = true
    return () => budgetsMonthKeys.value = false
  }, [hasGroup])
  const writable = membership ? canWrite(membership.role) : false
  const canChangeMethod = membership ? canRename(membership.role) : false
  const current = billingStore.current.value
  const billing = current?.groupId === groupId ? current.billing : null
  const monthName = (at: string) => periodLabel(periodOf(PeriodUnit.Month, `${at}-01`), t.language)
  const nameOf = (categoryId: string) =>
    isolate(categoriesStore.categories.value.find((item) => item.id === categoryId)?.name ?? "")
  const budgets = store.groupId.value === groupId ? store.budgets.value : null
  const methodView = budgetMethodStore.groupId.value === groupId
    ? budgetMethodStore.view.value
    : null
  const assignable = writable && budgets?.method === BudgetMethod.ENVELOPES &&
    month >= thisMonth && store.savedAt.value === null

  const actions: BudgetActions = {
    onEdit: store.startEdit,
    onChange: store.change,
    onCancel: store.closeForm,
    async onSave() {
      const form = store.form.value
      const at = store.month.value
      if (!form || !at || form.amount === null) return await store.save()
      const amount = formatMoney(form.amount, form.currency, format.locale, {
        decimals: amountDecimals(form.currency),
      })
      const saved = await store.save()
      if (saved && store.groupId.value === groupId && store.month.value === at) {
        toasts.success({
          id: `budget-saved`,
          title: t.t(`BudgetsView.savedTitle`),
          body: t.t(`BudgetsView.saved`, {
            name: nameOf(form.categoryId),
            amount,
            month: monthName(at),
          }),
          dataE2E: "budget-saved",
        })
      }
      return saved
    },
    async onRemove() {
      const form = store.form.value
      const at = store.month.value
      const removed = await store.remove()
      if (removed && form && at && store.groupId.value === groupId && store.month.value === at) {
        toasts.success({
          id: `budget-removed`,
          title: t.t(`BudgetsView.removedTitle`),
          body: t.t(`BudgetsView.removed`, { name: nameOf(form.categoryId), month: monthName(at) }),
          dataE2E: "budget-removed",
        })
      }
      return removed
    },
  }

  const assignActions: AssignActions = {
    onAssign: store.startAssign,
    onChooseCategory: store.chooseAssignCategory,
    onChange: store.changeAssign,
    onCancel: store.closeAssign,
    async onSave() {
      const categoryId = store.assignForm.value?.categoryId
      const at = store.month.value
      const assigned = await store.assign()
      const after = store.groupId.value === groupId && store.month.value === at
        ? store.budgets.value
        : null
      if (assigned && categoryId && after) {
        // The category's own balance, as the dialog showed it.
        const available = ownFigures(after, "available").get(categoryId)
        const money = (amount: number | null | undefined) =>
          typeof amount === "number"
            ? isolate(formatMoney(amount, after.baseCurrency, format.locale, {
              decimals: amountDecimals(after.baseCurrency),
            }))
            : t.t(`Envelopes.tooLarge`)
        toasts.success({
          id: `budget-assigned`,
          title: t.t(`BudgetsView.assignedTitle`, { name: nameOf(categoryId) }),
          body: t.t(`BudgetsView.assigned`, {
            available: money(available),
            ready: money(after.readyToAssign),
          }),
          dataE2E: "budget-assigned",
        })
      }
      return assigned
    },
    async onAssignSame() {
      const last = store.budgets.value?.lastMonthAssignments?.[0]?.month
      const at = store.month.value
      const count = await store.assignSame()
      if (count === null || !last || store.groupId.value !== groupId || store.month.value !== at) {
        return
      }
      if (count === 0) {
        toasts.info({
          id: `budget-assigned-same`,
          body: t.t(`BudgetsView.assignedSameNone`),
          dataE2E: "budget-assigned-same-none",
        })
        return
      }
      toasts.success({
        id: `budget-assigned-same`,
        body: t.t(`BudgetsView.assignedSame`, { count, month: monthName(last) }),
        dataE2E: "budget-assigned-same",
      })
    },
  }

  const movable = offersMove({
    canWrite: writable,
    envelopes: budgets?.method === BudgetMethod.ENVELOPES,
    month,
    thisMonth,
    saved: store.savedAt.value !== null,
    // A drop never closes a dialog someone is filling in.
    online: online.online.value || store.moveForm.value !== null,
  })
  /**
   * The toast that says a move happened; `back` adds its Move it back, which a move back lacks, as
   * does a move out of an archived envelope: the month's rows hold only those money can go into.
   */
  const movedToast = (
    moved: BudgetMoved,
    currency: string,
    back: boolean,
    names = { from: nameOf(moved.fromCategoryId), to: nameOf(moved.toCategoryId) },
  ): unknown => {
    const undo = back &&
      store.budgets.value?.rows.some((row) => row.categoryId === moved.fromCategoryId)
    return toasts.success({
      id: `budget-moved`,
      body: t.t(`BudgetsView.moved`, {
        amount: isolate(formatMoney(moved.amount, currency, format.locale, {
          decimals: amountDecimals(currency),
        })),
        from: names.from,
        to: names.to,
      }),
      dataE2E: back ? "budget-moved" : "budget-moved-back",
      ...(undo && {
        action: {
          label: t.t(`BudgetsView.moveBack`),
          dataE2E: "budget-move-back",
          async onAction() {
            const error = await store.moveBack(moved)
            if (error) {
              toasts.error({
                body: messageText(t, error) ?? t.t(`MoveDialog.backFailed`),
                dataE2E: "budget-move-back-failed",
              })
            } else {
              movedToast(
                {
                  ...moved,
                  fromCategoryId: moved.toCategoryId,
                  toCategoryId: moved.fromCategoryId,
                },
                currency,
                false,
                { from: names.to, to: names.from },
              )
            }
          },
        },
      }),
    })
  }
  const moveActions: MoveActions = {
    onMove: store.startMove,
    onChange: store.changeMove,
    onCancel: store.closeMove,
    async onSave() {
      const at = store.month.value
      const currency = store.budgets.value?.baseCurrency
      const moved = await store.move()
      if (moved && currency && store.groupId.value === groupId && store.month.value === at) {
        movedToast(moved, currency, true)
      }
      return moved !== null
    },
  }

  // The palette's commands and keys: Assign money (`a`) while the month takes assignments here,
  // Move money (`m`) while it takes a move, and Change budgeting method for an admin or the owner.
  // Assign the same as last month joins Assign money while last month has amounts to copy.
  const assignNow = assignable && online.online.value
  const sameNow = assignNow && (budgets?.lastMonthAssignments?.length ?? 0) > 0
  useEffect(() => {
    if (!groupId || (!assignNow && !movable && !canChangeMethod)) return
    budgetsPageActions.value = {
      ...(assignNow && { assign: () => store.startAssign(null) }),
      ...(sameNow && { assignSame: () => void assignActions.onAssignSame?.() }),
      ...(movable && { move: () => store.startMove(null) }),
      ...(canChangeMethod && {
        changeMethod: () => navigate(`${GROUP_PATHS.settings(groupId)}?${CHOOSE_METHOD_QUERY}`),
      }),
    }
    return () => budgetsPageActions.value = null
  }, [groupId, assignNow, sameNow, movable, canChangeMethod])

  return (
    <BudgetsScreen
      group={membership ? { id: membership.id, name: membership.name, canWrite: writable } : null}
      month={month}
      now={now}
      timeZone={timeZone}
      singleKeys={singleKeys.on.value}
      onMonth={(next) => groupId && void store.open(groupId, next)}
      budgets={budgets}
      categories={categoriesStore.categories.value.map(categoryRow)}
      loading={store.loading.value || groupsStore.loading.value || groupId === null}
      error={store.error.value}
      onRetry={() => void store.refresh()}
      savedAt={store.savedAt.value}
      plan={{
        allows: billing ? entitlementsOf(billing.planId, billing.enabled).features.budgets : true,
        canManage: billing?.canManage ?? false,
      }}
      form={store.form.value}
      saving={store.saving.value}
      actions={writable ? actions : undefined}
      assignForm={store.assignForm.value}
      assignActions={writable && (online.online.value || store.assignForm.value !== null)
        ? assignActions
        : undefined}
      assignSameFailure={store.sameFailure.value}
      moveForm={store.moveForm.value}
      moveActions={movable ? moveActions : undefined}
      currentMethod={methodView?.method ?? null}
      canChangeMethod={canChangeMethod}
      helpHref={helpHref(siteOrigin.value, HELP_SLUGS.budgets)}
      navigate={navigate}
    />
  )
}
