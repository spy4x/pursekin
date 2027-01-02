import { signal } from "@preact/signals"
import { ConnectionLostError } from "@spy4x/realtime"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import type { HoldingPrice, Position, PositionFields } from "@domain/positions"
import { NO_POSITION_ERRORS, type PositionEditorErrors } from "@ui/positions/position-parts.ts"
import { describeMessage, refusedField } from "../i18n.ts"
import {
  callCommand,
  callQuery,
  canCall,
  type LocalReads,
  localReads,
  noLocalReads,
} from "../modules.ts"
import { READ_KEYS } from "./read-keys.ts"
import { byCreated } from "./recurring-order.ts"
import { refusalCode } from "./recurring-refusal.ts"

/** A position as the API sends it: dates are ISO strings, the sequence a decimal string. */
export interface PositionItem extends Omit<Position, `createdAt` | `updatedAt` | `deletedAt`> {
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

/**
 * What `position.list` answers and the device keeps: an account's positions and the stored price
 * of each holding they name that has one.
 */
export interface PositionList {
  positions: PositionItem[]
  prices: HoldingPrice[]
}

/** One position a write names. */
interface PositionRef {
  groupId: string
  id: string
}

/** What the positions store needs from the outside. Injected so tests need no network. */
export interface PositionsDependencies {
  /** An account's live positions, oldest first, with their holdings' stored prices. */
  fetchList(groupId: string, accountId: string): Promise<PositionList>
  create(
    input: PositionRef & PositionFields & { accountId: string },
  ): Promise<{ position: PositionItem }>
  update(
    input: PositionRef & PositionFields & { version: number },
  ): Promise<{ position: PositionItem }>
  delete(input: PositionRef & { version: number }): Promise<{ position: PositionItem }>
  newId(): string
}

/**
 * One investment account's positions. The list is level 2 (`docs/offline-data.md`): it reads
 * through the device's copy, so it still shows with no network. Writes go to the server only, at
 * the version the person saw; a refused one rejects with its error and changes nothing.
 */
export function createPositionsStore(
  dependencies: PositionsDependencies,
  device: LocalReads = noLocalReads,
) {
  const groupId = signal<string | null>(null)
  const accountId = signal<string | null>(null)
  const positions = signal<readonly PositionItem[]>([])
  /** The last stored price of each holding the positions name, as the server answered it. */
  const prices = signal<readonly HoldingPrice[]>([])
  const loading = signal(false)
  /** Why the last read failed, or `null`. */
  const error = signal<unknown>(null)
  let reads = 0

  /** Reads the open account's positions again; a read answered for another account is dropped. */
  async function refresh(): Promise<void> {
    const group = groupId.value
    const account = accountId.value
    if (group === null || account === null) return
    const read = ++reads
    const current = () => read === reads && groupId.value === group && accountId.value === account
    loading.value = true
    try {
      const { value } = await device.through(
        READ_KEYS.positions(group, account),
        () => dependencies.fetchList(group, account),
        (copy) => {
          if (!current()) return false
          if (copy && positions.value.length > 0) return false
          const list = copy ? listOf(copy.value) : { positions: [], prices: [] }
          positions.value = list.positions
          prices.value = list.prices
        },
      )
      if (!current()) return
      const list = listOf(value)
      positions.value = list.positions
      prices.value = list.prices
      error.value = null
    } catch (cause) {
      if (current()) error.value = cause
    } finally {
      if (read === reads) loading.value = false
    }
  }

  /** Forgets the account on screen and its positions, for sign-out; a read in flight is dropped. */
  function reset(): void {
    reads++
    groupId.value = null
    accountId.value = null
    positions.value = []
    prices.value = []
    loading.value = false
    error.value = null
  }

  /** Shows an account's positions. Opening the account already open reads it again. */
  function open(nextGroupId: string, nextAccountId: string): Promise<void> {
    if (groupId.value !== nextGroupId || accountId.value !== nextAccountId) {
      reset()
      groupId.value = nextGroupId
      accountId.value = nextAccountId
    }
    return refresh()
  }

  /** Puts the position a write answered with into the list on screen, in the server's order. */
  function show(position: PositionItem): PositionItem {
    if (position.groupId !== groupId.value || position.accountId !== accountId.value) {
      return position
    }
    positions.value = [...positions.value.filter((item) => item.id !== position.id), position]
      .sort(byCreated)
    return position
  }

  return {
    groupId,
    accountId,
    positions,
    prices,
    loading,
    error,
    open,
    refresh,
    reset,
    /** Adds a position with a new id (or the caller's retry id); returns it as the server saved it. */
    async create(input: { groupId: string; accountId: string; id?: string } & PositionFields) {
      return show(
        (await dependencies.create({ ...input, id: input.id ?? dependencies.newId() })).position,
      )
    },
    /** Saves `fields` over `position` at the version it was read at. */
    async update(position: PositionItem, fields: PositionFields): Promise<PositionItem> {
      const { groupId, id, version } = position
      return show((await dependencies.update({ ...fields, groupId, id, version })).position)
    },
    /** Deletes `position` at the version it was read at. */
    async delete(position: PositionItem): Promise<void> {
      const { groupId, id, version } = position
      await dependencies.delete({ groupId, id, version })
      positions.value = positions.value.filter((item) => item.id !== id)
    },
  }
}

/** The store {@link createPositionsStore} returns. */
export type PositionsStore = ReturnType<typeof createPositionsStore>

/**
 * A list as read from the server or the device's copy. A copy saved before prices came with the
 * list is a bare array of positions: it reads as those positions, with no prices.
 */
function listOf(value: PositionList | readonly PositionItem[]): PositionList {
  return Array.isArray(value) ? { positions: [...value], prices: [] } : value as PositionList
}

/** Refuses a write the server cannot be reached for, before the call waits on a socket. */
function online<T>(call: () => Promise<T>): Promise<T> {
  if (!canCall()) return Promise.reject(new ConnectionLostError(`the server cannot be reached`))
  return call()
}

/** The positions as the server serves them, through the calls port. */
export const onlinePositions: PositionsDependencies = {
  async fetchList(groupId, accountId) {
    return await callQuery<PositionList>(`position.list`, { groupId, accountId })
  },
  create: (input) => online(() => callCommand(`position.create`, input)),
  update: (input) => online(() => callCommand(`position.update`, input)),
  delete: (input) => online(() => callCommand(`position.delete`, input)),
  newId: () => uuidV7(),
}

/** The page's own store, reading through the device's copy of the list. */
export const positionsStore = createPositionsStore(onlinePositions, localReads)

/** The words a refused position read or write shows, by what went wrong. */
export const POSITION_MESSAGES = {
  conflict: `PositionMessages.conflict`,
  offline: `PositionMessages.offline`,
  load: `PositionMessages.load`,
  save: `PositionMessages.save`,
  delete: `PositionMessages.delete`,
} as const

/** The request's fields, each shown under the editor field of the same name. */
const FIELDS = [`ticker`, `exchange`, `quantity`, `currency`, `averageCost`] as const

/**
 * What the editor shows for a save or a delete the server refused or could not be reached for:
 * each refused field under itself, anything else (a duplicate holding, the position limit) above
 * the buttons in words the person can act on.
 */
export function positionRefusal(cause: unknown, fallback: string): PositionEditorErrors {
  const errors = { ...NO_POSITION_ERRORS }
  if (cause instanceof ConnectionLostError) return { ...errors, form: POSITION_MESSAGES.offline }
  if (refusalCode(cause) === `VERSION_CONFLICT`) {
    return { ...errors, form: POSITION_MESSAGES.conflict }
  }
  let named = false
  for (const field of FIELDS) {
    const text = refusedField(cause, field)
    if (text) {
      errors[field] = text
      named = true
    }
  }
  return named ? errors : { ...errors, form: describeMessage(cause, fallback) }
}
