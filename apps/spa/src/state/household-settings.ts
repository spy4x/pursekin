import { computed, signal } from "@preact/signals"
import { describeError, RealtimeRequestError } from "@spy4x/realtime"
import {
  type HouseholdSettings,
  type HouseholdSettingsView,
  readHouseholdSettings,
  readHouseholdSettingsView,
} from "@domain/money"
import { languages } from "../i18n.ts"
import { callCommand, callQuery, type LocalReads, localReads, noLocalReads } from "../modules.ts"
import { READ_KEYS } from "./read-keys.ts"

/** The message of `key` in the `app` catalog, in the language the page shows now. */
const appText = (key: string) => languages.translator.peek().t(key)

/** What the settings store needs from the outside. Injected so tests need no socket. */
export interface HouseholdSettingsDependencies {
  /** `household.settings`: the answer as sent, checked by the store. */
  read(groupId: string): Promise<unknown>
  /** `household.updateSettings`: the answer as sent, `{ settings }`. */
  update(
    input: { groupId: string; baseCurrency: string; version: number; aiReview?: boolean },
  ): Promise<unknown>
}

/** What the store says went wrong, as keys of the `app` catalog. */
export const HOUSEHOLD_MESSAGES = {
  load: `GroupCurrency.loadFailed`,
  save: `GroupCurrency.failed`,
  aiSave: `GroupAiReview.failed`,
} as const

/** The open main currency dialog: the settings it was opened over, and a clash it ran into. */
interface CurrencyDialog {
  base: HouseholdSettings
  /** The currency another member saved, which the server named when it refused a save. */
  clash: string | null
}

/** The settings of a refused save's version conflict, or `null` for any other refusal. */
function conflictOf(cause: unknown): HouseholdSettings | null {
  if (!(cause instanceof RealtimeRequestError)) return null
  const details = cause.details as { code?: unknown; current?: unknown } | undefined
  return details?.code === `VERSION_CONFLICT` ? readHouseholdSettings(details.current) : null
}

/**
 * The open group's household settings (its main currency) and the dialog that changes it.
 *
 * The settings are read when the group's page opens and again with every pull that reads its
 * members, since a save moves the group's change sequence. A save names the version the page holds
 * now: when another member's save has already arrived, the dialog says so before the person picks
 * "Use", so saving over it is a choice. When it has not arrived yet, the server refuses the save
 * with the settings as they are now; the store takes them, and the dialog names what was chosen,
 * so the next "Use" saves over it.
 *
 * The settings are level 2, offline-readable (ADR 003): each read goes through `device`, which
 * keeps the last answer per group (main currency, latest free rates and coin prices with their
 * dates; fallback rates are never in it). With no server, that copy answers with no error; a
 * section with nothing yet paints it before the server answers. A save stays online only.
 */
export function createHouseholdSettingsStore(
  dependencies: HouseholdSettingsDependencies,
  device: LocalReads = noLocalReads,
) {
  const groupId = signal<string | null>(null)
  /** The last settings read for the open group; `null` until the first answer. */
  const view = signal<HouseholdSettingsView | null>(null)
  /** Why the last read failed, or `null`. The section keeps the last settings it had. */
  const loadError = signal<string | null>(null)
  const dialog = signal<CurrencyDialog | null>(null)
  const saving = signal(false)
  /** Why the last save was refused, in the dialog, or `null`. */
  const saveError = signal<string | null>(null)
  /** The AI review switch's value being saved, or `null` when no save runs. */
  const aiSaving = signal<boolean | null>(null)
  /** Why the switch's last save failed, or `null`. */
  const aiError = signal<string | null>(null)
  /** The value another member switched the AI review to while the page was open, or `null`. */
  const aiChangedElsewhere = signal<boolean | null>(null)
  let reads = 0
  /**
   * The AI switch as the server last told this page: a fresh read, a save or a conflict. Only a
   * change from it is another member's; the device's copy may be old, so it never sets it.
   */
  let confirmed: boolean | undefined
  /** How many switch saves started: a read that overlaps one may hold the switch as it was. */
  let aiSaves = 0
  /** Whether a read answered while the switch was saving, so it must be made again. */
  let readAgain = false

  /**
   * The currency another member saved while the dialog was open, or `null`: the one a refused save
   * named, else the one a read brought in since the dialog opened.
   */
  const changedElsewhere = computed((): string | null => {
    const open = dialog.value
    const now = view.value?.settings
    if (!open || !now) return null
    if (open.clash !== null) return open.clash
    return now.baseCurrency !== open.base.baseCurrency ? now.baseCurrency : null
  })

  /** Puts the settings a save or a conflict answered with on the page, for the group `id`. */
  function take(id: string, settings: HouseholdSettings): void {
    if (groupId.value !== id || !view.value) return
    view.value = {
      ...view.value,
      settings,
      ...(settings.aiReview ? { aiProviderChanged: false } : {}),
    }
    confirmed = settings.aiReview
  }

  /** Reads the open group's settings again; an answer for another group is dropped. */
  async function refresh(): Promise<void> {
    const id = groupId.value
    if (id === null) return
    const read = ++reads
    const current = () => read === reads && groupId.value === id
    const savesBefore = aiSaves
    const duringSave = aiSaving.value !== null
    /** Whether a switch save overlapped this read: its answer is dropped and it is made again. */
    const overlapped = () => {
      if (!duringSave && savesBefore === aiSaves) return false
      if (aiSaving.value !== null) readAgain = true
      else void refresh()
      return true
    }
    try {
      const answer = await device.through(
        READ_KEYS.householdSettings(id),
        async () => {
          // An answer that is not a settings view throws here, so the device never keeps it.
          const parsed = readHouseholdSettingsView(await dependencies.read(id))
          if (!parsed) throw new Error(`household.settings answered something else`)
          return parsed
        },
        (copy) => {
          if (!current()) return false
          if (copy && view.value !== null) return false
          view.value = copy ? copy.value : null
        },
      )
      if (!current() || overlapped()) return
      if (answer.fresh) {
        const on = answer.value.settings.aiReview
        if (confirmed !== undefined && confirmed !== on) aiChangedElsewhere.value = on
        confirmed = on
      }
      view.value = answer.value
      loadError.value = null
    } catch (cause) {
      if (current() && !overlapped()) {
        loadError.value = describeError(cause, appText(HOUSEHOLD_MESSAGES.load))
      }
    }
  }

  /** Shows a group's settings. Opening the group already open reads them again. */
  function open(nextGroupId: string): Promise<void> {
    if (groupId.value !== nextGroupId) {
      reset()
      groupId.value = nextGroupId
    }
    return refresh()
  }

  /** Opens the dialog over the settings as read; does nothing before the first read. */
  function openDialog(): void {
    const settings = view.value?.settings
    if (!settings) return
    dialog.value = { base: settings, clash: null }
    saveError.value = null
  }

  function closeDialog(): void {
    dialog.value = null
    saveError.value = null
  }

  /**
   * Saves `baseCurrency` as the main currency. Resolves the saved settings, which close the
   * dialog, or `null` when the save was refused or could not be sent; the dialog then says why.
   */
  async function save(baseCurrency: string): Promise<HouseholdSettings | null> {
    const id = groupId.value
    const current = view.value
    if (saving.value || id === null || current === null || dialog.value === null) return null
    saving.value = true
    saveError.value = null
    try {
      const answer = await dependencies.update({
        groupId: id,
        baseCurrency,
        version: current.settings.version,
      })
      const settings = readHouseholdSettings((answer as { settings?: unknown } | null)?.settings)
      if (!settings) throw new Error(`household.updateSettings answered something else`)
      take(id, settings)
      dialog.value = null
      return settings
    } catch (cause) {
      const theirs = conflictOf(cause)
      if (theirs && groupId.value === id && view.value) {
        take(id, theirs)
        dialog.value = { base: theirs, clash: theirs.baseCurrency }
      } else {
        saveError.value = cause instanceof RealtimeRequestError
          ? describeError(cause, appText(HOUSEHOLD_MESSAGES.save))
          : appText(HOUSEHOLD_MESSAGES.save)
      }
      return null
    } finally {
      saving.value = false
    }
  }

  /**
   * Turns the AI review on or off at once. The save carries the main currency the page holds; when
   * another member's save moved the version meanwhile, the server's settings replace the page's: a
   * switch they flipped wins and the page says so, while a currency they chose is kept and the
   * switch is saved once more over it. Any other failure leaves the switch as it was, with why.
   */
  async function saveAiReview(on: boolean): Promise<void> {
    const id = groupId.value
    let base = view.value?.settings
    if (aiSaving.value !== null || id === null || !base) return
    aiSaving.value = on
    aiError.value = null
    aiChangedElsewhere.value = null
    aiSaves++
    try {
      for (let tries = 0;; tries++) {
        try {
          const answer = await dependencies.update({
            groupId: id,
            baseCurrency: base.baseCurrency,
            version: base.version,
            aiReview: on,
          })
          const settings = readHouseholdSettings(
            (answer as { settings?: unknown } | null)?.settings,
          )
          if (!settings) throw new Error(`household.updateSettings answered something else`)
          return take(id, settings)
        } catch (cause) {
          const theirs = conflictOf(cause)
          if (!theirs || tries > 0) throw cause
          // With nothing confirmed, `base` may be an old device copy: a server that is already
          // as the person pressed is then no news.
          const news = confirmed !== undefined || theirs.aiReview !== on
          take(id, theirs)
          if (theirs.aiReview !== base.aiReview) {
            if (groupId.value === id && news) aiChangedElsewhere.value = theirs.aiReview
            return
          }
          base = theirs
        }
      }
    } catch (cause) {
      if (groupId.value !== id) return
      aiError.value = cause instanceof RealtimeRequestError
        ? describeError(cause, appText(HOUSEHOLD_MESSAGES.aiSave))
        : appText(HOUSEHOLD_MESSAGES.aiSave)
    } finally {
      // After a group change `reset` cleared these, and this save is no longer the page's.
      if (groupId.value === id) {
        aiSaving.value = null
        if (readAgain) {
          readAgain = false
          void refresh()
        }
      }
    }
  }

  /** Forgets the settings and closes the dialog, as when the page closes or on sign-out. */
  function reset(): void {
    reads++
    confirmed = undefined
    readAgain = false
    groupId.value = null
    view.value = null
    loadError.value = null
    dialog.value = null
    saveError.value = null
    aiSaving.value = null
    aiError.value = null
    aiChangedElsewhere.value = null
  }

  return {
    groupId,
    view,
    loadError,
    dialog,
    saving,
    saveError,
    changedElsewhere,
    aiSaving,
    aiError,
    aiChangedElsewhere,
    refresh,
    open,
    openDialog,
    closeDialog,
    save,
    saveAiReview,
    reset,
  }
}

/** The open group's settings, read and saved over the calls port. */
export type HouseholdSettingsStore = ReturnType<typeof createHouseholdSettingsStore>

export const householdSettingsStore = createHouseholdSettingsStore({
  read: (groupId) => callQuery(`household.settings`, { groupId }),
  update: (input) => callCommand(`household.updateSettings`, input),
}, localReads)
