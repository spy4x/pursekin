import { signal } from "@preact/signals"
import { describeError, RealtimeRequestError } from "@spy4x/realtime"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import {
  type Budget,
  type BudgetBound,
  type BudgetLimit,
  BudgetLimitSource,
  type BudgetMethod,
  type BudgetMonth,
  ownFigures,
} from "@domain/budgets"
import { readPlanRefusal } from "@domain/billing"
import type { BudgetFormView as BudgetForm } from "@ui/budgets/budgets-screen.tsx"
import type {
  AssignFormView as AssignForm,
  AssignSameFailureView as AssignSameFailure,
} from "@ui/budgets/budget-envelopes.tsx"
import type { MoveChange, MoveFormView as MoveForm } from "@ui/budgets/budget-move.tsx"
import type { Message } from "@ui/shell/message.ts"
import { callCommand, callQuery, type LocalReads, localReads, noLocalReads } from "../modules.ts"
import { READ_KEYS } from "./read-keys.ts"

/** What `budget.set` takes: an amount above zero sets a limit from `month` on, `null` removes it. */
export interface BudgetSetInput {
  groupId: string
  categoryId: string
  month: string
  amount: number | null
  currency?: string
  expectedVersion: number | null
}

/** A move that went through: `amount` from one envelope to another in one month. */
export interface BudgetMoved {
  groupId: string
  /** `YYYY-MM`. */
  month: string
  fromCategoryId: string
  toCategoryId: string
  /** Above zero, in the smallest unit of the household's main currency. */
  amount: number
}

/** What `budget.move` takes: the server adds the household's main currency. */
export interface BudgetMoveInput extends BudgetMoved {
  /** Made once per move, so a retried send finds the move the first one stored. */
  id: string
}

/** What the budgets store needs from the outside. Injected so tests need no socket. */
export interface BudgetsDependencies {
  /** Reads a household's bars for one month, `YYYY-MM`. */
  month(groupId: string, month: string): Promise<BudgetMonth>
  /** Sets or removes a limit; resolves the month's row version. */
  set(input: BudgetSetInput): Promise<{ budget: { version: number } }>
  /** Moves money between two envelopes of one month. */
  move(input: BudgetMoveInput): Promise<unknown>
  /** Gives each envelope with no amount in `month` last month's; resolves the rows it wrote. */
  assignSame(input: { groupId: string; month: string }): Promise<{ budgets: Budget[] }>
}

/** What the store says went wrong, as keys of the `app` catalog. */
export const BUDGET_MESSAGES = {
  load: `Budgets.loadError`,
  required: `BudgetDialog.amountRequired`,
  conflict: `BudgetDialog.conflict`,
  gone: `BudgetDialog.gone`,
  save: `BudgetDialog.saveFailed`,
  remove: `BudgetDialog.removeFailed`,
  assignCategory: `AssignDialog.categoryRequired`,
  assignGone: `AssignDialog.gone`,
  assign: `AssignDialog.failed`,
  moveFrom: `MoveDialog.fromRequired`,
  moveTo: `MoveDialog.toRequired`,
  moveAmount: `MoveDialog.amountAboveZero`,
  moveGone: `MoveDialog.gone`,
  move: `MoveDialog.failed`,
  moveBack: `MoveDialog.backFailed`,
  assignSame: `Envelopes.assignSameFailed`,
} as const

/** The refusal's code (`VERSION_CONFLICT`, `CATEGORY_ARCHIVED`...) and current version, if any. */
function refusal(error: unknown): { code: string | null; currentVersion: number | null } {
  if (!(error instanceof RealtimeRequestError)) return { code: null, currentVersion: null }
  const details = (error.details ?? {}) as { code?: unknown; currentVersion?: unknown }
  return {
    code: typeof details.code === "string" ? details.code : null,
    currentVersion: typeof details.currentVersion === "number" ? details.currentVersion : null,
  }
}

/** A refusal past a limit's bound (R20), with the bound it names; else `null`. */
function boundRefusal(error: unknown): BudgetForm["bound"] {
  const { code } = refusal(error)
  if (code !== "BUDGET_OVER_PARENT" && code !== "BUDGET_UNDER_CHILDREN") return null
  const bound = ((error as RealtimeRequestError).details as { bound?: Partial<BudgetBound> }).bound
  if (typeof bound?.amount !== "number" || typeof bound.currency !== "string") return null
  const leftOut = Array.isArray(bound.leftOut) ? bound.leftOut.map(String) : []
  return { code, limit: { amount: bound.amount, currency: bound.currency, leftOut } }
}

function sameLimit(a: BudgetLimit | null, b: BudgetLimit | null): boolean {
  return a === b || (a !== null && b !== null && a.amount === b.amount && a.currency === b.currency)
}

/**
 * One household's budgets for one month (offline-readable, ADR 003 level 2: each month has its own
 * copy on the device) and the one limit dialog. Writes go to the server only.
 *
 * The month read carries no row versions, so the store remembers the version of each row its own
 * writes answered with, and sends `null` for a row it has not written. When the server says the
 * row moved on, the month is read again. Only when that read came fresh from the server, and the
 * limit is still the one the dialog opened on, is it saved again at the current version without a
 * word, because nobody's change is lost; a limit someone else changed keeps the dialog open on
 * their value. A read that failed or came from the device's copy cannot tell, so nothing is sent
 * and the dialog says the limit was not saved.
 */
export function createBudgetsStore(
  dependencies: BudgetsDependencies,
  device: LocalReads = noLocalReads,
) {
  const groupId = signal<string | null>(null)
  /** The month on screen, `YYYY-MM`. */
  const month = signal<string | null>(null)
  const budgets = signal<BudgetMonth | null>(null)
  /** When the month shown was saved, in epoch milliseconds, while it is the device's copy. */
  const savedAt = signal<number | null>(null)
  const loading = signal(false)
  const error = signal<Message | null>(null)
  const form = signal<BudgetForm | null>(null)
  const assignForm = signal<AssignForm | null>(null)
  const moveForm = signal<MoveForm | null>(null)
  /**
   * The method the open month switched to while a dialog was open, which closed it unsaved: the
   * page says so once and clears it. `null` otherwise.
   */
  const interrupted = signal<BudgetMethod | null>(null)
  const saving = signal(false)
  /** Why "Assign the same" failed in the month shown, until the next send or month. */
  const sameFailure = signal<AssignSameFailure | null>(null)
  /** The version of each month's row this page wrote, by `group:category:month`. */
  const versions = new Map<string, number>()
  let reads = 0
  let saves = 0

  const versionKey = (group: string, categoryId: string, at: string) =>
    `${group}:${categoryId}:${at}`

  /** The category's own limit in the month shown, or `null`. */
  function ownLimit(categoryId: string): BudgetLimit | null {
    const row = budgets.value?.rows.find((candidate) => candidate.categoryId === categoryId)
    return row?.source === BudgetLimitSource.OWN ? row.limit : null
  }

  /**
   * Shows a newly read month. When a partner switched its method, an open dialog belongs to the
   * method before: it closes unsaved and {@link interrupted} names the new one.
   */
  function show(next: BudgetMonth): void {
    const before = budgets.value?.method
    budgets.value = next
    if (before === undefined || before === next.method) return
    if (form.value === null && assignForm.value === null && moveForm.value === null) return
    form.value = null
    assignForm.value = null
    moveForm.value = null
    interrupted.value = next.method
  }

  /**
   * Reads the open month again; an answer for another household or month, or older than a later
   * read, is dropped. Resolves `true` only when the month on screen now is the server's answer to
   * this read: `false` when it failed, came from the device's copy, or was dropped.
   */
  async function reread(): Promise<boolean> {
    const forGroup = groupId.value
    const forMonth = month.value
    if (forGroup === null || forMonth === null) return false
    const read = ++reads
    const current = () => read === reads && groupId.value === forGroup && month.value === forMonth
    loading.value = true
    try {
      const answer = await device.through(
        READ_KEYS.budgets(forGroup, forMonth),
        () => dependencies.month(forGroup, forMonth),
        (copy) => {
          if (!current()) return false
          if (copy && budgets.value !== null) return false
          budgets.value = copy ? copy.value : null
          savedAt.value = copy ? copy.savedAt : null
        },
      )
      if (!current()) return false
      show(answer.value)
      savedAt.value = answer.fresh ? null : answer.savedAt
      error.value = null
      return answer.fresh
    } catch (cause) {
      if (current()) error.value = describeError(cause, BUDGET_MESSAGES.load)
      return false
    } finally {
      if (read === reads) loading.value = false
    }
  }

  /** Reads the open month again, as {@link reread} does, for callers that need no answer. */
  async function refresh(): Promise<void> {
    await reread()
  }

  /** Shows one household's month. The month already open is read again. */
  async function open(nextGroupId: string, nextMonth: string): Promise<void> {
    if (groupId.value !== nextGroupId) {
      reset()
      groupId.value = nextGroupId
    }
    if (month.value !== nextMonth) {
      saves++
      month.value = nextMonth
      budgets.value = null
      savedAt.value = null
      error.value = null
      form.value = null
      assignForm.value = null
      moveForm.value = null
      sameFailure.value = null
    }
    await refresh()
  }

  /** Opens the dialog on a category: its own limit, else empty in the household's base currency. */
  function startEdit(categoryId: string): void {
    const shown = budgets.value
    if (!shown) return
    const own = ownLimit(categoryId)
    form.value = {
      categoryId,
      amount: own?.amount ?? null,
      currency: own?.currency ?? shown.baseCurrency,
      base: own,
      conflict: false,
      amountError: null,
      bound: null,
      error: null,
      plan: null,
    }
  }

  function change(amount: number | null): void {
    if (form.value) {
      form.value = { ...form.value, amount, amountError: null, bound: null, error: null }
    }
  }

  function closeForm(): void {
    form.value = null
  }

  /** What the category assigned itself in the month shown; 0 when nothing, `null` past range. */
  function assignedOwn(categoryId: string): number | null {
    const shown = budgets.value
    const own = shown ? ownFigures(shown, "assigned").get(categoryId) : 0
    return own === undefined ? 0 : own
  }

  /** A fresh assign form on `categoryId`, its field holding what the category assigned itself. */
  function assignOn(categoryId: string | null): AssignForm {
    const own = categoryId === null ? 0 : assignedOwn(categoryId)
    return {
      categoryId,
      amount: own || null,
      base: own,
      conflict: false,
      categoryError: null,
      error: null,
      plan: null,
    }
  }

  /** Opens the assign dialog on a category, or with no category chosen yet. */
  function startAssign(categoryId: string | null): void {
    if (budgets.value) assignForm.value = assignOn(categoryId)
  }

  /** Picks the assign dialog's category; the field then holds what it assigned itself. */
  function chooseAssignCategory(categoryId: string | null): void {
    if (assignForm.value) assignForm.value = assignOn(categoryId)
  }

  function changeAssign(amount: number | null): void {
    if (assignForm.value) assignForm.value = { ...assignForm.value, amount, error: null }
  }

  function closeAssign(): void {
    assignForm.value = null
  }

  /**
   * Sends the assign dialog's amount for the month shown: 0 or an empty field clears it. A
   * conflict is handled as {@link write} does. Resolves `true` once the server took it.
   */
  async function assign(): Promise<boolean> {
    const forGroup = groupId.value
    const forMonth = month.value
    const current = assignForm.value
    const shown = budgets.value
    if (!forGroup || !forMonth || !current || !shown || saving.value) return false
    const categoryId = current.categoryId
    if (categoryId === null) {
      assignForm.value = { ...current, categoryError: BUDGET_MESSAGES.assignCategory }
      return false
    }
    const amount = current.amount || null
    const key = versionKey(forGroup, categoryId, forMonth)
    const send = (expectedVersion: number | null) =>
      dependencies.set({
        groupId: forGroup,
        categoryId,
        month: forMonth,
        amount,
        ...(amount !== null && { currency: shown.baseCurrency }),
        expectedVersion,
      })
    const run = ++saves
    const sameScope = () => groupId.value === forGroup && month.value === forMonth
    const sent = { ...current, categoryError: null, error: null, plan: null }
    const sameDialog = () => sameScope() && assignForm.value === sent
    saving.value = true
    assignForm.value = sent
    try {
      let answer
      try {
        answer = await send(versions.get(key) ?? null)
      } catch (cause) {
        const { code, currentVersion } = refusal(cause)
        if (code !== "VERSION_CONFLICT") throw cause
        if (!sameScope()) return false
        if (!await reread()) {
          if (sameDialog()) assignForm.value = { ...current, error: BUDGET_MESSAGES.assign }
          return false
        }
        if (!sameScope()) return false
        if (currentVersion !== null) versions.set(key, currentVersion)
        else versions.delete(key)
        const latest = assignedOwn(categoryId)
        if (latest !== current.base) {
          if (sameDialog()) assignForm.value = { ...assignOn(categoryId), conflict: true }
          return false
        }
        if (!sameDialog()) return false
        answer = await send(currentVersion)
      }
      versions.set(key, answer.budget.version)
      if (sameDialog()) assignForm.value = null
      if (sameScope()) await refresh()
      return true
    } catch (cause) {
      if (!sameScope()) return false
      const { code } = refusal(cause)
      const plan = cause instanceof RealtimeRequestError ? readPlanRefusal(cause.details) : null
      const gone = code === "CATEGORY_NOT_FOUND" || code === "CATEGORY_ARCHIVED"
      if (gone) await refresh()
      if (!sameDialog()) return false
      assignForm.value = {
        ...current,
        plan,
        error: plan
          ? null
          : gone
          ? BUDGET_MESSAGES.assignGone
          : describeError(cause, BUDGET_MESSAGES.assign),
      }
      return false
    } finally {
      if (saves === run) saving.value = false
    }
  }

  /**
   * Opens the move dialog with a new move id. Opened from an envelope (`toCategoryId`), that
   * envelope is To and an overspent one's own overspend is the amount: a parent's own balance,
   * without its subcategories', so a subcategory's overspend is never prefilled.
   */
  function startMove(toCategoryId: string | null): void {
    const shown = budgets.value
    if (!shown) return
    const available = ownFigures(shown, "available").get(toCategoryId ?? "") ?? null
    moveForm.value = {
      id: uuidV7(),
      fromCategoryId: null,
      toCategoryId,
      amount: available !== null && available < 0 ? -available : null,
      fromError: null,
      toError: null,
      amountError: null,
      error: null,
      plan: null,
    }
  }

  /**
   * Changes the move dialog's fields, clearing what was said about them. From set to the envelope
   * To holds empties To, which never offers From. The move id stays: a retry finds the first send.
   */
  function changeMove(change: MoveChange): void {
    const current = moveForm.value
    if (!current) return
    const next = { ...current, ...change, error: null, plan: null }
    if ("fromCategoryId" in change) {
      next.fromError = null
      if (next.toCategoryId === next.fromCategoryId) next.toCategoryId = null
    }
    if ("toCategoryId" in change) next.toError = null
    if ("amount" in change) next.amountError = null
    moveForm.value = next
  }

  function closeMove(): void {
    moveForm.value = null
  }

  /** The message for a move the server refused or that failed: an envelope gone reads again. */
  async function moveRefusal(cause: unknown, failed: string, sameScope: () => boolean) {
    const { code } = refusal(cause)
    const plan = cause instanceof RealtimeRequestError ? readPlanRefusal(cause.details) : null
    const gone = code === "CATEGORY_NOT_FOUND" || code === "CATEGORY_ARCHIVED"
    if (gone && sameScope()) await refresh()
    const error = plan ? null : gone ? BUDGET_MESSAGES.moveGone : describeError(cause, failed)
    return { plan, error }
  }

  /**
   * Sends the move dialog's amount from one envelope to another in the month shown. From, To and
   * an amount above zero are asked for first; From going below zero is only a warning. Resolves
   * the move once the server took it, else `null` with the dialog open and its message set.
   */
  async function move(): Promise<BudgetMoved | null> {
    const forGroup = groupId.value
    const forMonth = month.value
    const current = moveForm.value
    if (!forGroup || !forMonth || !current || saving.value) return null
    const { fromCategoryId, toCategoryId, amount } = current
    if (fromCategoryId === null || toCategoryId === null || !amount) {
      moveForm.value = {
        ...current,
        fromError: fromCategoryId === null ? BUDGET_MESSAGES.moveFrom : null,
        toError: toCategoryId === null ? BUDGET_MESSAGES.moveTo : null,
        amountError: amount ? null : BUDGET_MESSAGES.moveAmount,
      }
      return null
    }
    const moved = { groupId: forGroup, month: forMonth, fromCategoryId, toCategoryId, amount }
    const run = ++saves
    const sameScope = () => groupId.value === forGroup && month.value === forMonth
    const sent = { ...current, error: null, plan: null }
    const sameDialog = () => sameScope() && moveForm.value === sent
    saving.value = true
    moveForm.value = sent
    try {
      await dependencies.move({ id: current.id, ...moved })
      if (sameDialog()) moveForm.value = null
      if (sameScope()) await refresh()
      return moved
    } catch (cause) {
      if (!sameScope()) return null
      const next = await moveRefusal(cause, BUDGET_MESSAGES.move, sameScope)
      if (sameDialog()) moveForm.value = { ...current, ...next }
      return null
    } finally {
      if (saves === run) saving.value = false
    }
  }

  /**
   * Makes the reverse of a move that went through: To back to From, the same amount, as a move of
   * its own with a new id. Resolves `null` once the server took it, else what went wrong.
   */
  async function moveBack(moved: BudgetMoved): Promise<Message | null> {
    const sameScope = () => groupId.value === moved.groupId && month.value === moved.month
    try {
      await dependencies.move({
        ...moved,
        id: uuidV7(),
        fromCategoryId: moved.toCategoryId,
        toCategoryId: moved.fromCategoryId,
      })
      if (sameScope()) await refresh()
      return null
    } catch (cause) {
      // A toast has no room for the plan's notice: the plan's refusal reads as its own message.
      const { error } = await moveRefusal(cause, BUDGET_MESSAGES.moveBack, sameScope)
      return error ?? describeError(cause, BUDGET_MESSAGES.moveBack)
    }
  }

  /**
   * Gives each envelope with no amount in the month shown what it got last month, then reads the
   * month again. The server fills only empty envelopes, so a second send fills none. Each written
   * row's version is kept, so the next change to that envelope names it. Resolves how many
   * envelopes it filled; `null` when a send was already on its way or it failed, with
   * {@link sameFailure} saying why.
   */
  async function assignSame(): Promise<number | null> {
    const forGroup = groupId.value
    const forMonth = month.value
    if (!forGroup || !forMonth || saving.value) return null
    const run = ++saves
    const sameScope = () => groupId.value === forGroup && month.value === forMonth
    saving.value = true
    sameFailure.value = null
    try {
      const { budgets: written } = await dependencies.assignSame({
        groupId: forGroup,
        month: forMonth,
      })
      for (const row of written) {
        versions.set(versionKey(forGroup, row.categoryId, row.month), row.version)
      }
      if (sameScope()) await refresh()
      return written.length
    } catch (cause) {
      if (!sameScope()) return null
      const plan = cause instanceof RealtimeRequestError ? readPlanRefusal(cause.details) : null
      sameFailure.value = {
        plan,
        error: plan ? null : describeError(cause, BUDGET_MESSAGES.assignSame),
      }
      return null
    } finally {
      if (saves === run) saving.value = false
    }
  }

  /**
   * Sends the dialog's limit, or its removal. Resolves `true` once the server took it; `false`
   * with the dialog's message set when it was refused or failed.
   */
  async function write(removal: boolean): Promise<boolean> {
    const forGroup = groupId.value
    const forMonth = month.value
    const current = form.value
    if (!forGroup || !forMonth || !current || saving.value) return false
    if (!removal && current.amount === null) {
      form.value = { ...current, amountError: BUDGET_MESSAGES.required }
      return false
    }
    const key = versionKey(forGroup, current.categoryId, forMonth)
    const send = (expectedVersion: number | null) =>
      dependencies.set({
        groupId: forGroup,
        categoryId: current.categoryId,
        month: forMonth,
        amount: removal ? null : current.amount,
        ...(!removal && { currency: current.currency }),
        expectedVersion,
      })
    const run = ++saves
    const sameScope = () => groupId.value === forGroup && month.value === forMonth
    const sent = { ...current, amountError: null, bound: null, error: null, plan: null }
    const sameDialog = () => sameScope() && form.value === sent
    saving.value = true
    form.value = sent
    try {
      let answer
      try {
        answer = await send(versions.get(key) ?? null)
      } catch (cause) {
        const { code, currentVersion } = refusal(cause)
        if (code !== "VERSION_CONFLICT") throw cause
        if (!sameScope()) return false
        // Unread, the partner's limit is unknown: the version stays as it was, so a retry is
        // refused again and reads again instead of overwriting them.
        if (!await reread()) {
          if (sameDialog()) {
            form.value = { ...current, amountError: null, error: BUDGET_MESSAGES.save, plan: null }
          }
          return false
        }
        if (!sameScope()) return false
        if (currentVersion !== null) versions.set(key, currentVersion)
        else versions.delete(key)
        const latest = ownLimit(current.categoryId)
        if (!sameLimit(latest, current.base)) {
          if (sameDialog()) {
            form.value = {
              ...current,
              amount: latest?.amount ?? null,
              currency: latest?.currency ?? budgets.value?.baseCurrency ?? current.currency,
              base: latest,
              conflict: true,
              error: null,
            }
          }
          return false
        }
        if (!sameDialog()) return false
        answer = await send(currentVersion)
      }
      versions.set(key, answer.budget.version)
      if (sameDialog()) form.value = null
      if (sameScope()) await refresh()
      return true
    } catch (cause) {
      if (!sameScope()) return false
      const { code } = refusal(cause)
      const plan = cause instanceof RealtimeRequestError ? readPlanRefusal(cause.details) : null
      const gone = code === "CATEGORY_NOT_FOUND" || code === "CATEGORY_ARCHIVED"
      const bound = boundRefusal(cause)
      // A bound refusal means another limit in the family moved: read the month's again.
      if (gone || bound) await refresh()
      if (!sameDialog()) return false
      if (bound) {
        form.value = { ...current, bound }
        return false
      }
      form.value = {
        ...current,
        plan,
        error: plan ? null : gone ? BUDGET_MESSAGES.gone : describeError(
          cause,
          removal ? BUDGET_MESSAGES.remove : BUDGET_MESSAGES.save,
        ),
      }
      return false
    } finally {
      if (saves === run) saving.value = false
    }
  }

  function reset(): void {
    reads++
    saves++
    groupId.value = null
    month.value = null
    budgets.value = null
    savedAt.value = null
    loading.value = false
    error.value = null
    form.value = null
    assignForm.value = null
    moveForm.value = null
    interrupted.value = null
    saving.value = false
    sameFailure.value = null
  }

  return {
    groupId,
    month,
    budgets,
    savedAt,
    loading,
    error,
    form,
    assignForm,
    moveForm,
    interrupted,
    saving,
    open,
    refresh,
    startEdit,
    change,
    closeForm,
    save: () => write(false),
    remove: () => write(true),
    startAssign,
    chooseAssignCategory,
    changeAssign,
    closeAssign,
    assign,
    startMove,
    changeMove,
    closeMove,
    move,
    moveBack,
    sameFailure,
    assignSame,
    reset,
  }
}

/** The budgets page's store. */
export type BudgetsStore = ReturnType<typeof createBudgetsStore>

/** The budgets as the server serves them, over the socket or `POST /api/call`. */
export const onlineBudgets: BudgetsDependencies = {
  async month(groupId, month) {
    const { budgets } = await callQuery<{ budgets: BudgetMonth }>("budget.month", {
      groupId,
      month,
    })
    return budgets
  },
  set: (input) => callCommand("budget.set", input),
  move: (input) => callCommand("budget.move", input),
  assignSame: (input) => callCommand("budget.assign.same", input),
}

/** The page's own store, reading through the device's copy of each month. */
export const budgetsStore = createBudgetsStore(onlineBudgets, localReads)
