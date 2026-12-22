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
import type { Message } from "@ui/message.ts"
import type { TransactionEditorValue } from "@ui/transaction-editor-screen.tsx"
import { ApiFailure, type Connection, type EntryFields, tokenApi } from "./api.ts"

/** What a queued draft holds: what is sent, and the form's value, so it can be opened again. */
export interface DraftPayload {
  fields: EntryFields
  value: TransactionEditorValue
}

/** The server's side of an entry, which the Clipper never reads back. */
type Server = { version: number }

/** One draft waiting on this device: to be sent (`pending`), or refused (`conflict`). */
export type Draft = OutboxEntry<DraftPayload, Server>

/** How a Save ended. */
export type SaveOutcome =
  | { kind: `sent` }
  /** On this device; it goes out later. */
  | { kind: `kept` }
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
  return failure.answer ? { error: failure.answer } : `Clipper.unreachable`
}

/** Why a refused draft was refused, from what {@link classify} stored as its conflict's message. */
export function refusalOf(draft: Draft): Message {
  try {
    return JSON.parse(draft.conflict!.message) as Message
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
  return { kind: `rejected`, message: JSON.stringify(refusal(failure)) }
}

/** The queue of `connection`'s household. */
export function createEntryQueue(connection: Connection, ports: QueuePorts = {}) {
  const name = `clipper:${connection.server}:${connection.groupId}`
  const api = tokenApi(connection, ports.fetcher)
  const store = ports.store ?? createIndexedDbOutboxStore<DraftPayload, Server>({ name })
  const lock = ports.lock ?? createWebLock(ports.locks ?? navigator.locks, name)
  let destroyed = false
  let blocked: Message | null = null

  const outbox = createOutbox<DraftPayload, Server>({
    // A deleted queue is not opened again, which would create it anew.
    store: { ...store, readOutbox: () => destroyed ? Promise.resolve([]) : store.readOutbox() },
    lock,
    canSend: ports.canSend ?? (() => navigator.onLine !== false),
    async send({ entityId, payload }, key) {
      try {
        await api.addEntry(entityId, payload.fields, key)
        blocked = null
      } catch (error) {
        if (!(error instanceof ApiFailure)) throw error
        // Only an earlier send of this draft can hold its id, so the household has it.
        if (error.reason === `ID_ALREADY_EXISTS`) return
        blocked = CONNECTION_REFUSALS.includes(error.reason) ? refusal(error) : null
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
     * Saves the draft `id`, a new one or a refused one opened again. Rejects when this device
     * cannot store it.
     */
    async save(id: string, payload: DraftPayload): Promise<SaveOutcome> {
      const refused = (await outbox.reload()).some((draft) =>
        draft.entityId === id && draft.status === `conflict`
      )
      blocked = null
      const outcome = await outbox.submit(
        refused
          ? { kind: `update`, entityId: id, payload, version: 1 }
          : { kind: `create`, entityId: id, payload },
      )
      if (outcome.kind === `failed`) {
        return { kind: `refused`, message: refusal(outcome.error as ApiFailure) }
      }
      if (outcome.kind === `conflict`) {
        const draft = outbox.entries().find((entry) => entry.entityId === id)!
        return { kind: `refused`, message: refusalOf(draft) }
      }
      if (outcome.kind === `sent`) return { kind: `sent` }
      return blocked ? { kind: `blocked`, message: blocked } : { kind: `kept` }
    },

    /** Deletes a refused draft. */
    remove: (draft: Draft): Promise<void> => outbox.useTheirs(draft),

    /** Deletes the queue's storage, drafts included, once no send is in flight. */
    destroy(): Promise<void> {
      return lock(async () => {
        await (ports.deleteStore ?? (() => deleteDatabase(name)))()
        destroyed = true
      })
    },
  }
}

export type EntryQueue = ReturnType<typeof createEntryQueue>
