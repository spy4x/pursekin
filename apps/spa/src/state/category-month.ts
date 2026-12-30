import { signal } from "@preact/signals"
import { type Ledger, TransactionLedgerQuery } from "@domain/transactions"
import { callQuery, type LocalReads, localReads, noLocalReads } from "../modules.ts"
import { READ_KEYS } from "./read-keys.ts"

/** The first and last day of a calendar month. */
export interface Month {
  from: string
  to: string
}

/** What the month store needs from the outside. Injected so tests need no socket. */
export interface CategoryMonthDependencies {
  read(groupId: string, month: Month): Promise<Ledger>
}

/**
 * The open household's ledger for its current calendar month (`transaction.ledger`), which a
 * category's preview card reads its total from. It is level 2 (`docs/offline-data.md`): it reads
 * through the device's copy, one per household, and a copy of another month is never shown.
 */
export function createCategoryMonthStore(
  dependencies: CategoryMonthDependencies,
  device: LocalReads = noLocalReads,
) {
  const groupId = signal<string | null>(null)
  /** The month asked for. */
  let month: Month | null = null
  /** The last ledger read for that household and month; `null` until the first answer. */
  const ledger = signal<Ledger | null>(null)
  let reads = 0

  /** Reads the month again; an answer for another household or month is dropped. */
  async function refresh(): Promise<void> {
    const id = groupId.value
    const asked = month
    if (id === null || asked === null) return
    const read = ++reads
    const ofMonth = (value: Ledger) => value.from === asked.from && value.to === asked.to
    try {
      const answer = await device.through(
        READ_KEYS.categoryMonth(id),
        () => dependencies.read(id, asked),
        (copy) => {
          if (read !== reads) return false
          if (copy && (ledger.value !== null || !ofMonth(copy.value))) return false
          ledger.value = copy?.value ?? null
        },
      )
      if (read === reads && ofMonth(answer.value)) ledger.value = answer.value
    } catch {
      // The card keeps the last total, or has no total line with none.
    }
  }

  /** Shows a household's month. Opening the one already open reads it again. */
  function open(nextGroupId: string, next: Month): Promise<void> {
    if (groupId.value !== nextGroupId || month?.from !== next.from) {
      reset()
      groupId.value = nextGroupId
      month = next
    }
    return refresh()
  }

  /** Forgets the month, as on sign-out. */
  function reset(): void {
    reads++
    groupId.value = null
    month = null
    ledger.value = null
  }

  return { groupId, ledger, refresh, open, reset }
}

/** The categories page's month, read over the calls port. */
export const categoryMonthStore = createCategoryMonthStore({
  read: async (groupId, { from, to }) =>
    (await callQuery<{ ledger: Ledger }>(`transaction.ledger`, { groupId, from, to })).ledger,
}, localReads)
