import { signal } from "@preact/signals"
import { type } from "arktype"
import { describeError, RealtimeRequestError } from "@spy4x/realtime"
import { BILL_REMINDER_TOKEN_MAX_LENGTH, type BillReminderDays } from "@domain/money"
import type { UnsubscribeText } from "@ui/newsletter/unsubscribe-screen.tsx"
import { languages } from "../i18n.ts"
import { callCommand, callQuery, type LocalReads, localReads, noLocalReads } from "../modules.ts"
import { READ_KEYS } from "./read-keys.ts"
import { createUnsubscribeApi } from "./unsubscribe.ts"

/** The words of the bill reminder e-mail's unsubscribe page, as i18n keys. */
export const BILL_REMINDER_UNSUBSCRIBE_TEXT: UnsubscribeText = {
  title: `ReminderUnsubscribe.title`,
  question: `ReminderUnsubscribe.question`,
  submit: `ReminderUnsubscribe.submit`,
  unsubscribing: `ReminderUnsubscribe.unsubscribing`,
  unavailable: `ReminderUnsubscribe.unavailable`,
  doneTitle: `ReminderUnsubscribe.doneTitle`,
  doneText: `ReminderUnsubscribe.doneText`,
  invalidTitle: `ReminderUnsubscribe.invalidTitle`,
  invalidText: `ReminderUnsubscribe.invalidText`,
  settings: `ReminderUnsubscribe.settings`,
}

/** The call behind the bill reminder e-mail's unsubscribe page. */
export const billReminderUnsubscribe = createUnsubscribeApi({
  path: `/api/bill-reminders/unsubscribe`,
  maxLength: BILL_REMINDER_TOKEN_MAX_LENGTH,
})

/** The message of `key` in the `app` catalog, in the language the page shows now. */
const appText = (key: string) => languages.translator.peek().t(key)

/** The member's own choice: days before a repeating expense falls due, or `null` for off. */
export interface BillReminderView {
  daysBefore: BillReminderDays | null
  /** Whether the reminder also goes out by e-mail. */
  email: boolean
}

// `email` is optional because a copy kept on the device before the switch existed has none.
const answerSchema = type({ daysBefore: "0 | 1 | 3 | 7 | null", "email?": "boolean" })

/** The answer as a choice, or `null` when it is anything else. A missing `email` reads as off. */
function readAnswer(answer: unknown): BillReminderView | null {
  const parsed = answerSchema(answer)
  return parsed instanceof type.errors
    ? null
    : { daysBefore: parsed.daysBefore, email: parsed.email ?? false }
}

/** What the store needs from the outside. Injected so tests need no socket. */
export interface BillReminderDependencies {
  /** `household.billReminder`: the answer as sent, checked by the store. */
  read(groupId: string): Promise<unknown>
  /** `household.setBillReminder`: the answer as sent, checked by the store. */
  save(
    input: { groupId: string; daysBefore: BillReminderDays | null; email?: boolean },
  ): Promise<unknown>
}

/** What the store says went wrong, as keys of the `app` catalog. */
export const BILL_REMINDER_MESSAGES = {
  load: `BillReminder.loadFailed`,
  save: `BillReminder.failed`,
  email: `BillReminder.emailFailed`,
} as const

/**
 * The signed-in member's bill reminder in the open group, and the dialog that changes it. It is
 * read when the group's settings open. Offline-readable (ADR 003 level 2): each read goes through
 * `device`, so the last answer shows with no server. A save stays online only, and names only the
 * group and the choice: the server takes the member from the session.
 */
export function createBillReminderStore(
  dependencies: BillReminderDependencies,
  device: LocalReads = noLocalReads,
) {
  const groupId = signal<string | null>(null)
  /** The last choice read for the open group; `null` until the first answer. */
  const view = signal<BillReminderView | null>(null)
  const loadError = signal<string | null>(null)
  /** The open dialog and the choice picked in it, or `null` while it is closed. */
  const dialog = signal<{ choice: BillReminderDays | null } | null>(null)
  const saving = signal(false)
  const saveError = signal<string | null>(null)
  /** The e-mail switch saves at once, apart from the dialog. */
  const emailSaving = signal(false)
  const emailError = signal<string | null>(null)
  let reads = 0

  /** Reads the open group's choice again; an answer for another group is dropped. */
  async function refresh(): Promise<void> {
    const id = groupId.value
    if (id === null) return
    const read = ++reads
    const current = () => read === reads && groupId.value === id
    try {
      const answer = await device.through(
        READ_KEYS.billReminder(id),
        async () => {
          // An answer that is not a choice throws here, so the device never keeps it.
          const parsed = readAnswer(await dependencies.read(id))
          if (!parsed) throw new Error(`household.billReminder answered something else`)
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
      loadError.value = view.value ? null : appText(BILL_REMINDER_MESSAGES.load)
    } catch (cause) {
      if (current()) loadError.value = describeError(cause, appText(BILL_REMINDER_MESSAGES.load))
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
    dialog.value = { choice: view.value.daysBefore }
    saveError.value = null
  }

  function choose(choice: BillReminderDays | null): void {
    if (dialog.value) dialog.value = { choice }
  }

  function closeDialog(): void {
    dialog.value = null
    saveError.value = null
  }

  /**
   * Saves the dialog's choice. Resolves the saved choice, which closes the dialog, or `null` when
   * the save was refused or could not be sent; the dialog then says why.
   */
  async function save(): Promise<BillReminderView | null> {
    const id = groupId.value
    const open = dialog.value
    if (saving.value || id === null || open === null) return null
    saving.value = true
    saveError.value = null
    try {
      const saved = readAnswer(await dependencies.save({ groupId: id, daysBefore: open.choice }))
      if (!saved) throw new Error(`household.setBillReminder answered something else`)
      if (groupId.value === id) view.value = saved
      dialog.value = null
      return saved
    } catch (cause) {
      saveError.value = cause instanceof RealtimeRequestError
        ? describeError(cause, appText(BILL_REMINDER_MESSAGES.save))
        : appText(BILL_REMINDER_MESSAGES.save)
      return null
    } finally {
      saving.value = false
    }
  }

  /**
   * Turns the reminder e-mail on or off, keeping the days. Does nothing while reminders are off or
   * a switch save is under way. A failure keeps the view and sets `emailError`.
   */
  async function setEmail(on: boolean): Promise<void> {
    const id = groupId.value
    const current = view.value
    if (emailSaving.value || id === null || current === null || current.daysBefore === null) return
    emailSaving.value = true
    emailError.value = null
    try {
      const saved = readAnswer(
        await dependencies.save({ groupId: id, daysBefore: current.daysBefore, email: on }),
      )
      if (!saved) throw new Error(`household.setBillReminder answered something else`)
      if (groupId.value === id) view.value = saved
    } catch (cause) {
      emailError.value = cause instanceof RealtimeRequestError
        ? describeError(cause, appText(BILL_REMINDER_MESSAGES.email))
        : appText(BILL_REMINDER_MESSAGES.email)
    } finally {
      emailSaving.value = false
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
    emailSaving.value = false
    emailError.value = null
  }

  return {
    groupId,
    view,
    loadError,
    dialog,
    saving,
    saveError,
    emailSaving,
    emailError,
    refresh,
    open,
    openDialog,
    choose,
    closeDialog,
    save,
    setEmail,
    reset,
  }
}

/** The open group's bill reminder, read and saved over the calls port. */
export type BillReminderStore = ReturnType<typeof createBillReminderStore>

export const billReminderStore = createBillReminderStore({
  read: (groupId) => callQuery(`household.billReminder`, { groupId }),
  save: (input) => callCommand(`household.setBillReminder`, input),
}, localReads)
