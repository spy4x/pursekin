import { signal } from "@preact/signals"
import { ConnectionLostError, describeError } from "@spy4x/realtime"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { type Goal, GOAL_MAX_PER_GROUP, type GoalFields } from "@domain/goals"
import { type GoalEditorErrors, NO_GOAL_ERRORS } from "@ui/goals/goal-parts.ts"
import { refusedField } from "../i18n.ts"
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

/** A goal as the API sends it: dates are ISO strings, the sequence a decimal string. */
export interface GoalItem extends Omit<Goal, `createdAt` | `updatedAt` | `deletedAt`> {
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

/** One goal a write names. */
interface GoalRef {
  groupId: string
  id: string
}

/** What the goals store needs from the outside. Injected so tests need no network. */
export interface GoalsDependencies {
  /** A household's live goals, oldest first. */
  fetchList(groupId: string): Promise<GoalItem[]>
  create(input: GoalRef & GoalFields): Promise<{ goal: GoalItem }>
  update(input: GoalRef & GoalFields & { version: number }): Promise<{ goal: GoalItem }>
  delete(input: GoalRef & { version: number }): Promise<{ goal: GoalItem }>
  newId(): string
}

/**
 * One household's savings goals. The list is level 2 (`docs/offline-data.md`): it reads through
 * the device's copy, so it still shows with no network. Writes go to the server only, at the
 * version the person saw; a refused one rejects with its error and changes nothing.
 */
export function createGoalsStore(
  dependencies: GoalsDependencies,
  device: LocalReads = noLocalReads,
) {
  const groupId = signal<string | null>(null)
  const goals = signal<readonly GoalItem[]>([])
  const loading = signal(false)
  /** Why the last read failed, or `null`. */
  const error = signal<unknown>(null)
  let reads = 0

  /** Reads the open household's goals again; a read answered for another group is dropped. */
  async function refresh(): Promise<void> {
    const id = groupId.value
    if (id === null) return
    const read = ++reads
    const current = () => read === reads && groupId.value === id
    loading.value = true
    try {
      const { value } = await device.through(
        READ_KEYS.goals(id),
        () => dependencies.fetchList(id),
        (copy) => {
          if (!current()) return false
          if (copy && goals.value.length > 0) return false
          goals.value = copy ? copy.value : []
        },
      )
      if (!current()) return
      goals.value = value
      error.value = null
    } catch (cause) {
      if (current()) error.value = cause
    } finally {
      if (read === reads) loading.value = false
    }
  }

  /** Forgets the household on screen and its goals, for sign-out; a read in flight is dropped. */
  function reset(): void {
    reads++
    groupId.value = null
    goals.value = []
    loading.value = false
    error.value = null
  }

  /** Shows a household's goals. Opening the household already open reads it again. */
  function open(nextGroupId: string): Promise<void> {
    if (groupId.value !== nextGroupId) {
      reset()
      groupId.value = nextGroupId
    }
    return refresh()
  }

  /** Puts the goal a write answered with into the list on screen, in the server's order. */
  function show(goal: GoalItem): GoalItem {
    if (goal.groupId !== groupId.value) return goal
    goals.value = [...goals.value.filter((item) => item.id !== goal.id), goal].sort(byCreated)
    return goal
  }

  return {
    groupId,
    goals,
    loading,
    error,
    open,
    refresh,
    reset,
    /** Adds a goal with a new id (or the caller's retry id); returns it as the server saved it. */
    async create(input: { groupId: string; id?: string } & GoalFields): Promise<GoalItem> {
      return show(
        (await dependencies.create({ ...input, id: input.id ?? dependencies.newId() })).goal,
      )
    },
    /** Saves `fields` over `goal` at the version it was read at. */
    async update(goal: GoalItem, fields: GoalFields): Promise<GoalItem> {
      const { groupId, id, version } = goal
      return show((await dependencies.update({ ...fields, groupId, id, version })).goal)
    },
    /** Deletes `goal` at the version it was read at. */
    async delete(goal: GoalItem): Promise<void> {
      const { groupId, id, version } = goal
      await dependencies.delete({ groupId, id, version })
      goals.value = goals.value.filter((item) => item.id !== id)
    },
  }
}

/** The store {@link createGoalsStore} returns. */
export type GoalsStore = ReturnType<typeof createGoalsStore>

/** Refuses a write the server cannot be reached for, before the call waits on a socket. */
function online<T>(call: () => Promise<T>): Promise<T> {
  if (!canCall()) return Promise.reject(new ConnectionLostError(`the server cannot be reached`))
  return call()
}

/** The goals as the server serves them, through the calls port. */
export const onlineGoals: GoalsDependencies = {
  async fetchList(groupId) {
    return (await callQuery<{ goals: GoalItem[] }>(`goal.list`, { groupId })).goals
  },
  create: (input) => online(() => callCommand(`goal.create`, input)),
  update: (input) => online(() => callCommand(`goal.update`, input)),
  delete: (input) => online(() => callCommand(`goal.delete`, input)),
  newId: () => uuidV7(),
}

/** The page's own store, reading through the device's copy of the list. */
export const goalsStore = createGoalsStore(onlineGoals, localReads)

/** The words a refused goal read or write shows, by what went wrong. */
export const GOAL_MESSAGES = {
  conflict: `GoalMessages.conflict`,
  gone: `GoalMessages.gone`,
  offline: `GoalMessages.offline`,
  load: `GoalMessages.load`,
  save: `GoalMessages.save`,
  delete: `GoalMessages.delete`,
} as const

/** The request's fields, each shown under the editor field of the same name. */
const FIELDS = [`name`, `targetAmount`, `savedAmount`, `currency`, `targetDate`] as const

/**
 * What the editor shows for a save or a delete the server refused or could not be reached for:
 * each refused field under itself, anything else above the buttons in words the person can act on.
 */
export function goalRefusal(cause: unknown, fallback: string): GoalEditorErrors {
  const errors = { ...NO_GOAL_ERRORS }
  if (cause instanceof ConnectionLostError) return { ...errors, form: GOAL_MESSAGES.offline }
  switch (refusalCode(cause)) {
    case `VERSION_CONFLICT`:
      return { ...errors, form: GOAL_MESSAGES.conflict }
    case `GOAL_NOT_FOUND`:
      return { ...errors, form: GOAL_MESSAGES.gone }
    case `GOAL_LIMIT_REACHED`:
      return {
        ...errors,
        form: { key: `GoalMessages.limit`, values: { count: GOAL_MAX_PER_GROUP } },
      }
  }
  let named = false
  for (const field of FIELDS) {
    const text = refusedField(cause, field)
    if (text) {
      errors[field] = text
      named = true
    }
  }
  return named ? errors : { ...errors, form: describeError(cause, fallback) }
}
