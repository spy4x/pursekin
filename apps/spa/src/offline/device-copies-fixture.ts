import { IDBFactory } from "fake-indexeddb"
import { createMemoryOutboxStore } from "@spy4x/realtime/outbox"
import { createReadCache } from "@spy4x/realtime/read-cache"
import type { NoteItem, NotesDependencies } from "../state/notes.ts"
import type { TagItem, TagsDependencies } from "../state/tags.ts"
import { deviceCopy, openChangesCopy } from "./device-copy.ts"
import { type OfflineStorage, readsDatabase, startOffline } from "./index.ts"
import type { NotePayload } from "./notes-cache.ts"
import type { TagPayload } from "./tags-cache.ts"

/** The browsers, rows and servers that the tests of the device's IndexedDB copies share. */

export const groupId = "g-1"
export const stamps = {
  version: 1,
  changeSequence: "1",
  createdByUserId: 7,
  updatedByUserId: 7,
  createdAt: "2026-10-02T00:00:00.000Z",
  updatedAt: "2026-10-02T00:00:00.000Z",
}

export function note(id: string, group = groupId, more: Partial<NoteItem> = {}): NoteItem {
  return {
    id,
    groupId: group,
    title: `Private note ${id}`,
    body: "",
    tagIds: [],
    ...stamps,
    ...more,
  }
}

export function tag(id: string, group = groupId): TagItem {
  return { id, groupId: group, name: `Tag ${id}`, color: "#4b5563", ...stamps }
}

/** The server's answer to `group.changes`: the changes in `(after, through]`, all on one page. */
export function changes(
  after: number,
  through: number,
  rows: { notes?: NoteItem[]; tags?: TagItem[]; gone?: { kind: "notes" | "tags"; id: string }[] } =
    {},
): unknown {
  return {
    status: "changes",
    after,
    through,
    current: through,
    more: false,
    upserts: { notes: rows.notes ?? [], tags: rows.tags ?? [] },
    tombstones: rows.gone ?? [],
  }
}

/** One browser: its IndexedDB, and the storage the layer opens on it. The queues are in memory. */
export function browser() {
  const indexedDB = new IDBFactory() as unknown as globalThis.IDBFactory
  const storage: OfflineStorage = {
    openReads: (userId) => createReadCache({ name: readsDatabase(userId), indexedDB }),
    openCopy: (userId) => openChangesCopy(userId, indexedDB),
    openQueue: () => createMemoryOutboxStore<NotePayload, NoteItem>(),
    openTagsQueue: () => createMemoryOutboxStore<TagPayload, TagItem>(),
    openTransactionsQueue: () => createMemoryOutboxStore(),
    openTransfersQueue: () => createMemoryOutboxStore(),
  }
  /** The user's copy with the pull answered by `answers`, one per pull, in order. */
  const copyOf = (userId: number, answers: unknown[] = []) => {
    const asked: number[] = []
    const copy = deviceCopy({
      copy: storage.openCopy(userId),
      fetch: (_group, after) => {
        asked.push(after)
        const next = answers.shift()
        return next ? Promise.resolve(next) : Promise.reject(new TypeError("Failed to fetch"))
      },
    })
    return Object.assign(copy, { asked })
  }
  return {
    storage,
    copyOf,
    /** What the device holds for the user, read by a copy opened just now, as the next start does. */
    notesOf: (userId: number, group = groupId) => copyOf(userId).notes.read(group),
    tagsOf: (userId: number, group = groupId) => copyOf(userId).tags.read(group),
  }
}

/** A server whose answer to each read the test gives when it chooses. */
export function pendingServer() {
  const answers: ((value: unknown) => void)[] = []
  const pending = <T>() =>
    new Promise<T>((resolve) => answers.push(resolve as (v: unknown) => void))
  const never = () => Promise.reject(new Error("the test does not call this"))
  const notes: NotesDependencies = {
    fetchPage: never,
    get: () => pending<{ note: NoteItem }>(),
    create: never,
    update: never,
    delete: never,
    restore: never,
    move: never,
    newId: () => "id",
  }
  const tags: TagsDependencies = {
    fetchList: never,
    create: never,
    update: never,
    delete: never,
    newId: () => "id",
  }
  return {
    notes,
    tags,
    /** The `group.changes` call of the layer. */
    query: () => pending<unknown>(),
    /** Whether a call is waiting for its answer. */
    asked: () => answers.length > 0,
    answer: (value: unknown) => answers.shift()!(value),
  }
}

/** Lets IndexedDB and the promises behind a call finish. */
export function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20))
}

/**
 * Waits until `done` holds, such as a call reaching the server, however slow the machine is. A fixed
 * wait failed under load in CI. Throws after 5 seconds.
 */
export async function until(done: () => boolean): Promise<void> {
  for (const deadline = Date.now() + 5_000; !done(); await settle()) {
    if (Date.now() > deadline) throw new Error(`waited 5 s for ${done}`)
  }
}

/** Starts the layer of user 7 with a server that takes no queued write and answers no read. */
export function signIn(
  storage: OfflineStorage,
  command: () => Promise<unknown> = () => settleNever(),
  query: () => Promise<unknown> = () => settleNever(),
) {
  return startOffline(7, { calls: { command, query }, canSend: () => true }, storage)
}

export function settleNever(): Promise<never> {
  return Promise.reject(new TypeError("Failed to fetch"))
}
