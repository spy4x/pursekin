import { signal } from "@preact/signals"
import type { HouseholdTotal } from "@domain/accounts"
import { callQuery, type LocalReads, localReads, noLocalReads } from "../modules.ts"
import { READ_KEYS } from "./read-keys.ts"

/** What the total store needs from the outside. Injected so tests need no socket. */
export interface HouseholdTotalDependencies {
  read(groupId: string): Promise<HouseholdTotal>
}

/**
 * The open household's total in its base currency, as the server computes it (`account.total`).
 * It is read when the accounts page opens and again with every read of the accounts list, so it
 * follows the same hints: an account change, and a change of the base currency, both move the
 * household's change sequence. It is level 2 (`docs/offline-data.md`): it reads through the
 * device's copy, so the last total still shows with no network.
 */
export function createHouseholdTotalStore(
  dependencies: HouseholdTotalDependencies,
  device: LocalReads = noLocalReads,
) {
  const groupId = signal<string | null>(null)
  /** The last total read for the open household; `null` until the first answer. */
  const total = signal<HouseholdTotal | null>(null)
  /** When the device's copy on screen was saved; `null` while the total is the server's. */
  const savedAt = signal<number | null>(null)
  /** Whether the last read failed. The card keeps the last total, or is left out with none. */
  const failed = signal(false)
  let reads = 0

  /** Reads the open household's total again; an answer for another household is dropped. */
  async function refresh(): Promise<void> {
    const id = groupId.value
    if (id === null) return
    const read = ++reads
    try {
      const answer = await device.through(
        READ_KEYS.householdTotal(id),
        () => dependencies.read(id),
        (copy) => {
          if (read !== reads) return false
          if (copy && total.value !== null) return false
          total.value = copy ? copy.value : null
          savedAt.value = copy ? copy.savedAt : null
        },
      )
      if (read !== reads) return
      total.value = answer.value
      savedAt.value = answer.fresh ? null : answer.savedAt
      failed.value = false
    } catch {
      if (read === reads) failed.value = true
    }
  }

  /** Shows a household's total. Opening the household already open reads it again. */
  function open(nextGroupId: string): Promise<void> {
    if (groupId.value !== nextGroupId) {
      reset()
      groupId.value = nextGroupId
    }
    return refresh()
  }

  /** Forgets the total, as on sign-out. */
  function reset(): void {
    reads++
    groupId.value = null
    total.value = null
    savedAt.value = null
    failed.value = false
  }

  return { groupId, total, savedAt, failed, refresh, open, reset }
}

/** The accounts page's total, read over the calls port. */
export const householdTotalStore = createHouseholdTotalStore({
  read: async (groupId) =>
    (await callQuery<{ total: HouseholdTotal }>(`account.total`, { groupId })).total,
}, localReads)
