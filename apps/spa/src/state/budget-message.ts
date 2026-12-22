import { signal } from "@preact/signals"
import { type } from "arktype"
import { describeError, RealtimeRequestError } from "@spy4x/realtime"
import type { BudgetMessage } from "@domain/budgets"
import { languages } from "../i18n.ts"
import { callCommand, callQuery, type LocalReads, localReads, noLocalReads } from "../modules.ts"
import { READ_KEYS } from "./read-keys.ts"

/** The message of `key` in the `app` catalog, in the language the page shows now. */
const appText = (key: string) => languages.translator.peek().t(key)

const answerSchema = type({ hour: type(`0 <= number.integer <= 23`).or(`null`) })

/** The answer as a choice, or `null` when it is anything else. */
function readAnswer(answer: unknown): BudgetMessage | null {
  const parsed = answerSchema(answer)
  return parsed instanceof type.errors ? null : parsed
}

/** What the store needs from the outside. Injected so tests need no socket. */
export interface BudgetMessageDependencies {
  /** `household.budgetMessage`: the answer as sent, checked by the store. */
  read(groupId: string): Promise<unknown>
  /** `household.setBudgetMessage`: the answer as sent, checked by the store. */
  save(input: { groupId: string; hour: number | null }): Promise<unknown>
}

/** What the store says went wrong, as keys of the `app` catalog. */
export const BUDGET_MESSAGE_MESSAGES = {
  load: `BudgetMessage.loadFailed`,
  save: `BudgetMessage.failed`,
} as const

/**
 * The signed-in member's daily budget message in the open group, and the dialog that changes it.
 * It is read when the group's settings open. Offline-readable (ADR 003 level 2): each read goes
 * through `device`, so the last answer shows with no server. A save stays online only, and names
 * only the group and the hour: the server takes the member from the session.
 */
export function createBudgetMessageStore(
  dependencies: BudgetMessageDependencies,
  device: LocalReads = noLocalReads,
) {
  const groupId = signal<string | null>(null)
  /** The last choice read for the open group; `null` until the first answer. */
  const view = signal<BudgetMessage | null>(null)
  const loadError = signal<string | null>(null)
  /** The open dialog and the hour picked in it (`null` is off), or `null` while it is closed. */
  const dialog = signal<{ hour: number | null } | null>(null)
  const saving = signal(false)
  const saveError = signal<string | null>(null)
  let reads = 0

  /** Reads the open group's choice again; an answer for another group is dropped. */
  async function refresh(): Promise<void> {
    const id = groupId.value
    if (id === null) return
    const read = ++reads
    const current = () => read === reads && groupId.value === id
    try {
      const answer = await device.through(
        READ_KEYS.budgetMessage(id),
        async () => {
          // An answer that is not a choice throws here, so the device never keeps it.
          const parsed = readAnswer(await dependencies.read(id))
          if (!parsed) throw new Error(`household.budgetMessage answered something else`)
          return parsed
        },
        (copy) => {
          if (!current()) return false
          if (copy && view.value !== null) return false
          view.value = readAnswer(copy?.value)
        },
      )
      if (!current()) return
      // A device copy answers when the server is unreachable, so it is read as an answer is.
      view.value = readAnswer(answer.value)
      loadError.value = view.value ? null : appText(BUDGET_MESSAGE_MESSAGES.load)
    } catch (cause) {
      if (current()) loadError.value = describeError(cause, appText(BUDGET_MESSAGE_MESSAGES.load))
    }
  }

  /** Shows a group's choice. Opening the group already open reads it again. */
  function open(nextGroupId: string): Promise<void> {
    if (groupId.value !== nextGroupId) {
      reset()
      groupId.value = nextGroupId
    }
    return refresh()
  }

  /** Opens the dialog on the current choice; does nothing before the first read. */
  function openDialog(): void {
    if (view.value === null) return
    dialog.value = { hour: view.value.hour }
    saveError.value = null
  }

  /** Picks an hour, or `null` for off. */
  function choose(hour: number | null): void {
    if (dialog.value) dialog.value = { hour }
  }

  function closeDialog(): void {
    dialog.value = null
    saveError.value = null
  }

  /**
   * Saves the dialog's choice. Resolves the saved choice, which closes the dialog, or `null` when
   * the save was refused or could not be sent; the dialog then says why.
   */
  async function save(): Promise<BudgetMessage | null> {
    const id = groupId.value
    const open = dialog.value
    if (saving.value || id === null || open === null) return null
    saving.value = true
    saveError.value = null
    try {
      const saved = readAnswer(await dependencies.save({ groupId: id, hour: open.hour }))
      if (!saved) throw new Error(`household.setBudgetMessage answered something else`)
      if (groupId.value === id) view.value = saved
      dialog.value = null
      return saved
    } catch (cause) {
      saveError.value = cause instanceof RealtimeRequestError
        ? describeError(cause, appText(BUDGET_MESSAGE_MESSAGES.save))
        : appText(BUDGET_MESSAGE_MESSAGES.save)
      return null
    } finally {
      saving.value = false
    }
  }

  /** Forgets the choice and closes the dialog, as when the page closes or on sign-out. */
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
    refresh,
    open,
    openDialog,
    choose,
    closeDialog,
    save,
    reset,
  }
}

/** The open group's daily budget message, read and saved over the calls port. */
export type BudgetMessageStore = ReturnType<typeof createBudgetMessageStore>

export const budgetMessageStore = createBudgetMessageStore({
  read: (groupId) => callQuery(`household.budgetMessage`, { groupId }),
  save: (input) => callCommand(`household.setBudgetMessage`, input),
}, localReads)
