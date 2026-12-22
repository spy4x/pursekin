import { computed, signal } from "@preact/signals"
import { describeError, RealtimeRequestError } from "@spy4x/realtime"
import { BudgetMethod, type BudgetMonth } from "@domain/budgets"
import { languages } from "../i18n.ts"
import { callCommand, callQuery, type LocalReads, localReads, noLocalReads } from "../modules.ts"
import { READ_KEYS } from "./read-keys.ts"

/** The message of `key` in the `app` catalog, in the language the page shows now. */
const appText = (key: string) => languages.translator.peek().t(key)

/** What the method store needs from the outside. Injected so tests need no socket. */
export interface BudgetMethodDependencies {
  /** `budget.month`: without `month`, the household's current month in its time zone. */
  month(groupId: string, month?: string): Promise<BudgetMonth>
  /** `budget.method.set`: switches from the current month on. */
  set(
    input: { groupId: string; method: BudgetMethod; expectedVersion: number | null },
  ): Promise<unknown>
}

/** What the store says went wrong, as keys of the `app` catalog. */
export const BUDGET_METHOD_MESSAGES = {
  load: `BudgetMethod.loadFailed`,
  save: `BudgetMethod.failed`,
} as const

/** The household's method in its current month, as the settings section shows it. */
export interface BudgetMethodView {
  /** The current month, `YYYY-MM`, in the household's time zone. */
  month: string
  method: BudgetMethod
  /** The version of the current month's own method row, `null` when it has none. */
  version: number | null
  /**
   * The previous month's method, read only when the current month has a row of its own: switching
   * back to envelopes then continues the previous month's envelopes when it had them.
   */
  previous: BudgetMethod | null
}

/** The open switch dialog: the method it was opened over, the choice, and a refused clash. */
export interface BudgetMethodDialog {
  base: BudgetMethod
  choice: BudgetMethod
  /** The server refused the switch because another member switched first. */
  clash: boolean
}

/** The month before `month`, both `YYYY-MM`. */
function monthBefore(month: string): string {
  const [year, number] = month.split(`-`).map(Number)
  return new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7)
}

const otherMethod = (method: BudgetMethod) =>
  method === BudgetMethod.LIMITS ? BudgetMethod.ENVELOPES : BudgetMethod.LIMITS

function isConflict(cause: unknown): boolean {
  return cause instanceof RealtimeRequestError &&
    (cause.details as { code?: unknown } | undefined)?.code === `VERSION_CONFLICT`
}

/**
 * The open group's budgeting method and the dialog that switches it, for the group settings and
 * the budgets page. It is read when either opens, and again with their pulls: a switch moves the
 * group's change sequence. A switch names the version of the current month's own method row; when
 * another member switched first, the server refuses it, the store reads the method again and the
 * dialog shows their choice. Offline-readable (ADR 003 level 2): each read goes through `device`.
 */
export function createBudgetMethodStore(
  dependencies: BudgetMethodDependencies,
  device: LocalReads = noLocalReads,
) {
  const groupId = signal<string | null>(null)
  const view = signal<BudgetMethodView | null>(null)
  const loadError = signal<string | null>(null)
  const dialog = signal<BudgetMethodDialog | null>(null)
  const saving = signal(false)
  const saveError = signal<string | null>(null)
  let reads = 0

  /** Another member switched while the dialog was open: a refused switch, or a read since. */
  const changedElsewhere = computed((): boolean => {
    const open = dialog.value
    const now = view.value
    return open !== null && now !== null && (open.clash || now.method !== open.base)
  })

  async function read(id: string): Promise<BudgetMethodView> {
    const current = await dependencies.month(id)
    const version = current.methodVersion
    const previous = version === null
      ? null
      : (await dependencies.month(id, monthBefore(current.month))).method
    return { month: current.month, method: current.method, version, previous }
  }

  /** Shows a newly read method; an open dialog moves its choice to a partner's switch. */
  function show(next: BudgetMethodView | null): void {
    const before = view.value?.method
    view.value = next
    const open = dialog.value
    if (open && next && before !== undefined && next.method !== before) {
      dialog.value = { ...open, choice: next.method }
    }
  }

  /** Reads the open group's method again; an answer for another group is dropped. */
  async function refresh(): Promise<void> {
    const id = groupId.value
    if (id === null) return
    const at = ++reads
    const current = () => at === reads && groupId.value === id
    try {
      const answer = await device.through(
        READ_KEYS.budgetMethod(id),
        () => read(id),
        (copy) => {
          if (!current()) return false
          if (copy && view.value !== null) return false
          show(copy ? copy.value : null)
        },
      )
      if (!current()) return
      show(answer.value)
      loadError.value = null
    } catch (cause) {
      if (current()) loadError.value = describeError(cause, appText(BUDGET_METHOD_MESSAGES.load))
    }
  }

  /** Shows a group's method. Opening the group already open reads it again. */
  function open(nextGroupId: string): Promise<void> {
    if (groupId.value !== nextGroupId) {
      reset()
      groupId.value = nextGroupId
    }
    return refresh()
  }

  /** Opens the dialog with the other method chosen; does nothing before the first read. */
  function openDialog(): void {
    const method = view.value?.method
    if (method === undefined) return
    dialog.value = { base: method, choice: otherMethod(method), clash: false }
    saveError.value = null
  }

  function choose(method: BudgetMethod): void {
    if (dialog.value) dialog.value = { ...dialog.value, choice: method }
  }

  function closeDialog(): void {
    dialog.value = null
    saveError.value = null
  }

  /**
   * Switches to the dialog's choice. Resolves the method now in use, which closes the dialog, or
   * `null` when the switch was refused or could not be sent; the dialog then says why.
   */
  async function save(): Promise<BudgetMethod | null> {
    const id = groupId.value
    const current = view.value
    const open = dialog.value
    if (saving.value || id === null || current === null || open === null) return null
    saving.value = true
    saveError.value = null
    try {
      await dependencies.set({ groupId: id, method: open.choice, expectedVersion: current.version })
      dialog.value = null
      await refresh()
      return open.choice
    } catch (cause) {
      if (isConflict(cause) && groupId.value === id) {
        await refresh()
        const now = view.value?.method ?? open.base
        if (dialog.value) dialog.value = { base: now, choice: now, clash: true }
      } else {
        saveError.value = cause instanceof RealtimeRequestError
          ? describeError(cause, appText(BUDGET_METHOD_MESSAGES.save))
          : appText(BUDGET_METHOD_MESSAGES.save)
      }
      return null
    } finally {
      saving.value = false
    }
  }

  /** Forgets the method and closes the dialog, as when the page closes or on sign-out. */
  function reset(): void {
    reads++
    groupId.value = null
    view.value = null
    loadError.value = null
    dialog.value = null
    saveError.value = null
  }

  return {
    groupId,
    view,
    loadError,
    dialog,
    saving,
    saveError,
    changedElsewhere,
    refresh,
    open,
    openDialog,
    choose,
    closeDialog,
    save,
    reset,
  }
}

/** The open group's budgeting method, read and switched over the calls port. */
export type BudgetMethodStore = ReturnType<typeof createBudgetMethodStore>

export const budgetMethodStore = createBudgetMethodStore({
  async month(groupId, month) {
    const { budgets } = await callQuery<{ budgets: BudgetMonth }>(`budget.month`, {
      groupId,
      ...(month && { month }),
    })
    return budgets
  },
  set: (input) => callCommand(`budget.method.set`, input),
}, localReads)
