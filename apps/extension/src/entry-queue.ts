/**
 * The Clipper's saved drafts, over `@spy4x/realtime`'s outbox: every Save is queued on this device
 * first and sent with one id and one `Idempotency-Key`, so it reaches the household once. One queue
 * per server and household; the token is never written to it.
 *
 * @module
 */
import {
  createOutbox,
  createWebLock,
  type LockManagerLike,
  type OutboxEntry,
  type OutboxLock,
  type OutboxStore,
  type SendFailure,
} from "@spy4x/realtime/outbox"
import { createIndexedDbOutboxStore } from "@spy4x/realtime/outbox-indexeddb"
import type { PurchaseRepeat } from "@spy4x/bank-statements/purchase"
import { type ErrorAnswer, fieldMessage, known, type Message } from "@ui/message.ts"
import type { TransactionEditorValue } from "@ui/transaction-editor-screen.tsx"
import { ApiFailure, type Connection, type EntryFields, type RuleFields, tokenApi } from "./api.ts"

/** The page's repeat, and whether the person left it on. */
export interface DraftRepeat {
  every: PurchaseRepeat
  on: boolean
}

/**
 * What a queued draft holds: what is sent, an entry or a repeating one, and the form's value and
 * its repeat switch, so it can be opened again.
 */
export interface DraftPayload {
  fields: EntryFields | RuleFields
  value: TransactionEditorValue
  /** Absent when the page named no repeat, and on a draft kept before the switch existed. */
  repeat?: DraftRepeat
}

/** The server's side of an entry, which the Clipper never reads back. */
type Server = { version: number }

/** One draft waiting on this device: to be sent (`pending`), or refused (`conflict`). */
export type Draft = OutboxEntry<DraftPayload, Server>

/** How a Save ended. */
export type SaveOutcome =
  | { kind: `sent` }
  /** On this device; it goes out later. */
  | { kind: `kept`; reason: `offline` | `server` }
  /** On this device, but the connection was refused: it waits until that is fixed. */
  | { kind: `blocked`; message: Message }
  | { kind: `refused`; message: Message }

/** Refusals of the connection, not of the draft: the same token and household get them again. */
export const CONNECTION_REFUSALS = [
  `TOKEN_INVALID`,
  `TOKEN_SCOPE`,
  `GROUP_NOT_FOUND`,
  `ROLE_INSUFFICIENT`,
]

/** What the queue takes from the browser; each has its browser default. */
export interface QueuePorts {
  store?: OutboxStore<DraftPayload, Server>
  lock?: OutboxLock
  locks?: LockManagerLike
  canSend?: () => boolean
  fetcher?: typeof fetch
  /** Deletes the queue's storage. */
  deleteStore?: () => Promise<void>
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}

function refusal(failure: ApiFailure): Message {
  if (failure.reason === `GROUP_NOT_FOUND`) return `Clipper.groupNotFound`
  if (failure.reason === `PLAN_LIMIT_REACHED`) return `Clipper.planLimit`
  return failure.answer ? { error: failure.answer } : `Clipper.unreachable`
}

/** Whether a queued draft adds a repeating entry rather than one entry. */
export function isRepeatingDraft(draft: Draft): boolean {
  return `rrule` in draft.payload.fields
}

function repeatRefusal(message: Message, repeating: boolean): Message {
  const isPlanLimit = message === `Clipper.planLimit` ||
    (typeof message === `object` && `error` in message &&
      message.error.reason === `PLAN_LIMIT_REACHED`)
  return repeating && isPlanLimit ? `Clipper.repeatPlanLimit` : message
}

/**
 * What a later refusal leaves on the device: enough to translate it, never the server's own text.
 * Of a field's rule only its number is kept. One the catalog cannot name gets the general sentence.
 */
function stored({ reason, status, fields }: ErrorAnswer): Message {
  const [first] = Object.values(fields ?? {})
  if (first) {
    const { code, values } = first
    if (!values) return fieldMessage({ code })
    const { rule, exclusive } = values
    if (typeof rule !== `number`) return { key: `Field.invalid` }
    return fieldMessage({ code, values: { rule, exclusive: exclusive === true } })
  }
  if (reason === `GROUP_NOT_FOUND`) return `Clipper.groupNotFound`
  if (reason === `PLAN_LIMIT_REACHED`) return `Clipper.planLimit`
  return known(`Reason.${reason}`) ? { error: { message: ``, reason, status } } : `Code.bad_request`
}

/** Why a refused draft was refused, from what {@link classify} stored as its conflict's message. */
export function refusalOf(draft: Draft): Message {
  try {
    return repeatRefusal(JSON.parse(draft.conflict!.message) as Message, isRepeatingDraft(draft))
  } catch {
    // Only the outbox's own refusal of a server error it saw three times stores a plain sentence.
    return `Code.internal`
  }
}

function classify(error: unknown): SendFailure {
  const failure = error instanceof ApiFailure ? error : new ApiFailure(`UNREACHABLE`)
  const status = failure.answer?.status ?? 0
  if (
    !failure.answer || failure.reason === `IDEMPOTENCY_IN_PROGRESS` || status === 429 ||
    CONNECTION_REFUSALS.includes(failure.reason)
  ) return { kind: `unreachable` }
  if (status >= 500) return { kind: `unreachable`, serverError: true }
  return { kind: `rejected`, message: JSON.stringify(stored(failure.answer)) }
}

/** The queue of `connection`'s household. */
export function createEntryQueue(connection: Connection, ports: QueuePorts = {}) {
  const name = `clipper:${connection.server}:${connection.groupId}`
  const api = tokenApi(connection, ports.fetcher)
  const store = ports.store ?? createIndexedDbOutboxStore<DraftPayload, Server>({ name })
  const lock = ports.lock ?? createWebLock(ports.locks ?? navigator.locks, name)
  let destroyed = false
  let blocked: Message | null = null
  let keptReason: `offline` | `server` = `offline`

  // A deleted queue is neither read nor written again, which would create it anew.
  const gone = () => Promise.reject(new Error(`The queue was deleted`))
  const guarded: OutboxStore<DraftPayload, Server> = {
    readOutbox: () => destroyed ? Promise.resolve([]) : store.readOutbox(),
    putEntry: (entry) => destroyed ? gone() : store.putEntry(entry),
    removeEntry: (seq) => destroyed ? gone() : store.removeEntry(seq),
  }
  /** Deletes the storage; call it under the lock. */
  async function erase(): Promise<void> {
    await (ports.deleteStore ?? (() => deleteDatabase(name)))()
    destroyed = true
  }

  const outbox = createOutbox<DraftPayload, Server>({
    store: guarded,
    lock,
    canSend: ports.canSend ?? (() => navigator.onLine !== false),
    async send({ entityId, payload }, key) {
      try {
        const { fields } = payload
        await (`rrule` in fields
          ? api.addRule(entityId, fields, key)
          : api.addEntry(entityId, fields, key))
        blocked = null
        keptReason = `offline`
      } catch (error) {
        if (!(error instanceof ApiFailure)) throw error
        // Only an earlier send of this draft can hold its id, so the household has it.
        if (error.reason === `ID_ALREADY_EXISTS`) return
        if (CONNECTION_REFUSALS.includes(error.reason)) {
          blocked = refusal(error)
        } else {
          blocked = null
          keptReason = error.answer ? `server` : `offline`
        }
        throw error
      }
    },
    fetchServer: () => Promise.resolve(null),
    classify,
  })

  return {
    /** Calls `listener` with every draft on this device, after each change. */
    subscribe: outbox.subscribe,
    /** Reads the drafts from storage. */
    reload: outbox.reload,
    /** Sends what waits, in the order it was saved. */
    flush: outbox.flush,

    /**
     * Saves the draft `id`, a new one or, with `reopened`, a refused one opened again. Rejects when
     * this device cannot store it.
     */
    async save(id: string, payload: DraftPayload, reopened = false): Promise<SaveOutcome> {
      const refused = (await outbox.reload()).some((draft) =>
        draft.entityId === id && draft.status === `conflict`
      )
      // Another Clipper corrected or deleted it, so what this form holds is stale.
      if (reopened && !refused) return { kind: `refused`, message: `Reason.ID_ALREADY_EXISTS` }
      blocked = null
      keptReason = `offline`
      const outcome = await outbox.submit(
        refused
          ? { kind: `update`, entityId: id, payload, version: 1 }
          : { kind: `create`, entityId: id, payload },
      )
      if (outcome.kind === `failed`) {
        return {
          kind: `refused`,
          message: repeatRefusal(refusal(outcome.error as ApiFailure), `rrule` in payload.fields),
        }
      }
      if (outcome.kind === `conflict`) {
        const draft = outbox.entries().find((entry) => entry.entityId === id)!
        return { kind: `refused`, message: refusalOf(draft) }
      }
      if (outcome.kind === `sent`) return { kind: `sent` }
      return blocked ? { kind: `blocked`, message: blocked } : { kind: `kept`, reason: keptReason }
    },

    /** Deletes a refused draft. */
    remove: (draft: Draft): Promise<void> => outbox.useTheirs(draft),

    /** Deletes the queue's storage, drafts included, once no send is in flight. */
    destroy(): Promise<void> {
      return lock(erase)
    },

    /** Checks whether the queue holds drafts without deleting anything. */
    inspect(): Promise<`empty` | `waiting` | `unreadable`> {
      return lock(async () => {
        const drafts = await guarded.readOutbox().catch(() => null)
        if (!drafts) return `unreadable`
        return drafts.length ? `waiting` : `empty`
      })
    },

    /**
     * Deletes the queue's storage only when it holds no draft, checked and deleted under one lock.
     * Storage that cannot be read may hold drafts, so it stays.
     */
    destroyIfEmpty(): Promise<`deleted` | `waiting` | `unreadable`> {
      return lock(async () => {
        const drafts = await guarded.readOutbox().catch(() => null)
        if (!drafts) return `unreadable`
        if (drafts.length) return `waiting`
        await erase()
        return `deleted`
      })
    },
  }
}

export type EntryQueue = ReturnType<typeof createEntryQueue>
