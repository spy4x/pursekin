import { type } from "arktype"
import {
  type ChangesCopy,
  type ChangesKinds,
  createChangesCopy,
  createChangesPull,
} from "@spy4x/realtime/changes"
import type { OutboxLock } from "@spy4x/realtime/outbox"
import { isProxyAnswer, isRefusal, isUnreachable } from "@spy4x/realtime/read-cache"
import type { NoteItem } from "../state/notes.ts"
import type { TagItem } from "../state/tags.ts"
import { databasePrefix, type NotesCache } from "./notes-cache.ts"
import type { TagsCache } from "./tags-cache.ts"
import type { TransactionItem } from "../state/transactions.ts"
import type { TransactionsCache } from "./transactions-cache.ts"
import type { TransferItem } from "../state/transfers.ts"
import type { TransfersCache } from "./transfers-cache.ts"
import type { RecurringRuleItem } from "../state/recurring.ts"
import type { RecurringRulesCache } from "./recurring-rules.ts"
import { byDate } from "../state/transaction-order.ts"
import { byCreated } from "../state/recurring-order.ts"
import { isBusy } from "../state/while-busy.ts"

/**
 * The device's copy of each group's notes, tags, entries, transfers and repeating rules, kept by the
 * changes pull of `@spy4x/realtime/changes` (`docs/offline-data.md`, "Notes and tags: the changes pull"). One database per user
 * holds every group's rows and the sequence they are complete through, written together, so a
 * read after a pull asks the server only for what changed since the last one.
 */

/** The rows the pull keeps, by the kind names the server sends (`group.changes`). */
export interface ChangesRows {
  notes: NoteItem
  tags: TagItem
  transactions: TransactionItem
  transfers: TransferItem
  /** The server's kind is the table's name (`libs/server/recurring/recurring-rule-changes.ts`). */
  recurring_rules: RecurringRuleItem
}

const stamps = {
  id: "string",
  groupId: "string",
  version: "number",
  changeSequence: "string",
  createdByUserId: "number | null",
  updatedByUserId: "number | null",
  createdAt: "string",
  updatedAt: "string",
} as const
const noteRow = type({ ...stamps, title: "string", body: "string", tagIds: "string[]" })
const tagRow = type({ ...stamps, name: "string", color: "string" })
const transactionRow = type({
  ...stamps,
  accountId: "string",
  categoryId: "string",
  kind: "1 | 2",
  accountAmount: "number.integer",
  amount: "number.integer",
  currency: "string",
  converted: "boolean",
  memo: "string",
  date: "string",
  // Optional, so a copy kept before entries had tags still reads.
  "tagIds?": "string[]",
  // Optional, so a copy kept before entries could be split reads as not split.
  "parts?": type({
    categoryId: "string",
    amount: "number.integer",
    accountAmount: "number.integer",
  }).array(),
  deletedAt: "string | null",
})
const transferRow = type({
  ...stamps,
  fromAccountId: "string",
  sentAmount: "number.integer",
  toAccountId: "string",
  receivedAmount: "number.integer",
  converted: "boolean",
  memo: "string",
  date: "string",
  deletedAt: "string | null",
})
const recurringRuleRow = type({
  ...stamps,
  accountId: "string",
  categoryId: "string",
  kind: "1 | 2",
  amount: "number.integer",
  currency: "string",
  accountAmount: "number.integer | null",
  memo: "string",
  rrule: "string",
  startDate: "string",
  endDate: "string | null",
  count: "number.integer | null",
  // Optional, so a copy written before rules kept it still reads.
  "progress?": type({ through: "string", used: "number.integer" }).or("null"),
  skippedDates: "string[]",
  madeThrough: "string | null",
  pausedReason: "number.integer | null",
  deletedAt: "string | null",
})

/** How the pull checks each kind of row the server sends. */
export const CHANGES_KINDS: ChangesKinds<ChangesRows> = {
  notes: { row: { assert: (value) => noteRow.assert(value) }, id: (note) => note.id },
  tags: { row: { assert: (value) => tagRow.assert(value) as TagItem }, id: (tag) => tag.id },
  transactions: {
    row: { assert: (value) => transactionRow.assert(value) as TransactionItem },
    id: (transaction) => transaction.id,
  },
  transfers: {
    row: { assert: (value) => transferRow.assert(value) as TransferItem },
    id: (transfer) => transfer.id,
  },
  recurring_rules: {
    row: { assert: (value) => recurringRuleRow.assert(value) as RecurringRuleItem },
    id: (rule) => rule.id,
  },
}

/** The name of a user's copy database. */
export function changesDatabase(userId: number): string {
  return `${databasePrefix(userId)}:changes`
}

/** The user's copy on this browser's IndexedDB; a test passes its own factory. */
export function openChangesCopy(userId: number, indexedDB?: IDBFactory): ChangesCopy<ChangesRows> {
  return createChangesCopy({ name: changesDatabase(userId), kinds: CHANGES_KINDS, indexedDB })
}

/** One user's copy as the layer uses it: the pull, and a notes and a tags view over it. */
export interface DeviceCopy {
  /** Includes copies kept by earlier visits, even before the first pull. */
  groupIds(): Promise<string[]>
  cursor: ChangesCopy<ChangesRows>["cursor"]
  /** Brings the group's copy up to the server's current sequence. A refusal rejects. */
  pull(groupId: string): Promise<void>
  /** Deletes the group's copy, for a group the person may no longer read. */
  drop(groupId: string): Promise<void>
  /** Deletes every group's copy, for sign-out. A write that arrives later saves nothing. */
  clear(): Promise<void>
  notes: NotesCache
  tags: TagsCache
  transactions: TransactionsCache
  transfers: TransfersCache
  recurringRules: RecurringRulesCache
}

/** What {@link deviceCopy} is built from. */
export interface DeviceCopyOptions {
  copy: ChangesCopy<ChangesRows>
  /**
   * Asks the server for `group.changes` after `after`; a refusal rejects. `full` is true on every
   * page of a full read, the one a window of notes applies to.
   */
  fetch: (groupId: string, after: number, options: { full: boolean }) => Promise<unknown>
  /** One pull at a time across the tabs that share the copy. */
  lock?: OutboxLock
}

/** Newest change first, as the server lists notes (`updated_at DESC, id`). */
function byNewest(a: NoteItem, b: NoteItem): number {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? 1 : -1
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

const NO_ROWS = { notes: [], tags: [], transactions: [], transfers: [], recurring_rules: [] }

/**
 * The copy behind the notes and tags views. A row a write answered with (`put`) is
 * put at the cursor the group already has, never past it: a change another member made meanwhile
 * still arrives with the next pull. A group with no copy yet (its first pull failed) keeps the row
 * at cursor `0`, so the write the person just made still shows. The pull reads a copy at cursor `0`
 * in full and replaces it, which drops a row the server deleted or moved away meanwhile. A row
 * older than the one held (a slow answer that a pull overtook) is ignored.
 *
 * A put that runs beside a pull may store the cursor the pull just moved past. The next pull then
 * reads those changes again, which puts the same rows and deletes the same ids: nothing is lost.
 */
export function deviceCopy({ copy, fetch, lock }: DeviceCopyOptions): DeviceCopy {
  const pullGroup = createChangesPull({ kinds: CHANGES_KINDS, copy, fetch, lock })
  /** The groups read since the copy opened: where a moved row may still be held. */
  const known = new Set<string>()

  async function put<K extends keyof ChangesRows & string>(kind: K, row: ChangesRows[K]) {
    // A moved row leaves every other group this device read.
    for (const other of known) if (other !== row.groupId) await remove(kind, row.id, other)
    known.add(row.groupId)
    const through = await copy.cursor(row.groupId) ?? 0
    const held = await copy.get!(kind, row.groupId, row.id)
    if (held && held.version > row.version) return
    await copy.apply(row.groupId, {
      upserts: { ...NO_ROWS, [kind]: [row] },
      tombstones: [],
      through,
    })
  }

  async function remove(kind: keyof ChangesRows & string, id: string, groupId: string) {
    const through = await copy.cursor(groupId)
    if (through === undefined) return
    await copy.apply(groupId, { upserts: NO_ROWS, tombstones: [{ kind, id }], through })
  }

  /** Those of `tagIds` the copy holds no tag for, in their order: the ones a read hides. */
  async function unheldTagIds(groupId: string, tagIds: string[] = []) {
    const tags = await Promise.all(tagIds.map((id) => copy.get!("tags", groupId, id)))
    return tagIds.filter((_, at) => !tags[at])
  }

  /** The tag ids the stored row `id` names that a read hides. */
  async function hiddenTagIds(kind: "notes" | "transactions", groupId: string, id: string) {
    return unheldTagIds(groupId, (await copy.get!(kind, groupId, id))?.tagIds)
  }

  async function removeEverywhere(kind: keyof ChangesRows & string, id: string) {
    for (const groupId of known) await remove(kind, id, groupId)
  }

  return {
    groupIds: () => copy.groupIds!(),
    cursor: (groupId) => copy.cursor(groupId),
    async pull(groupId) {
      known.add(groupId)
      await pullGroup(groupId)
    },
    drop: (groupId) => copy.drop(groupId),
    clear: () => copy.clear(),
    notes: {
      async read(groupId) {
        known.add(groupId)
        const [notes, tags] = await Promise.all([
          copy.read("notes", groupId),
          copy.read("tags", groupId),
        ])
        // A deleted tag takes its links but moves no note (ADR 003, section 5, rule 3): a note
        // names only the tags the copy still holds.
        const held = new Set(tags.map((tag) => tag.id))
        return notes
          .map((note) => ({ ...note, tagIds: note.tagIds.filter((id) => held.has(id)) }))
          .sort(byNewest)
      },
      async readOne(groupId, id) {
        known.add(groupId)
        const note = await copy.get!("notes", groupId, id)
        if (!note) return
        const held = new Set((await copy.read("tags", groupId)).map((tag) => tag.id))
        return { ...note, tagIds: note.tagIds.filter((tagId) => held.has(tagId)) }
      },
      hiddenTagIds: (groupId, noteId) => hiddenTagIds("notes", groupId, noteId),
      put: (note) => put("notes", note),
      remove: (noteId, groupId) => remove("notes", noteId, groupId),
      clear: () => copy.clear(),
    },
    tags: {
      // No `readOne`: a tag's `noteCount` needs every note.
      async read(groupId) {
        known.add(groupId)
        const [tags, notes] = await Promise.all([
          copy.read("tags", groupId),
          copy.read("notes", groupId),
        ])
        // The pull sends no counts: the copy holds every live note, so it counts them itself.
        const counts = new Map<string, number>()
        for (const note of notes) {
          for (const id of note.tagIds) counts.set(id, (counts.get(id) ?? 0) + 1)
        }
        return tags.map((tag) => ({ ...tag, noteCount: counts.get(tag.id) ?? 0 }))
      },
      put: (tag) => put("tags", tag),
      remove: (tagId, groupId) => remove("tags", tagId, groupId),
      clear: () => copy.clear(),
    },
    transactions: {
      async read(groupId) {
        known.add(groupId)
        const [transactions, tags] = await Promise.all([
          copy.read("transactions", groupId),
          copy.read("tags", groupId),
        ])
        // A deleted tag leaves every entry that named it and changes nothing else, as with notes.
        const held = new Set(tags.map((tag) => tag.id))
        return transactions
          .map((entry) => ({
            ...entry,
            tagIds: (entry.tagIds ?? []).filter((id) => held.has(id)),
          }))
          .sort(byDate)
      },
      async readOne(groupId, id) {
        known.add(groupId)
        const entry = await copy.get!("transactions", groupId, id)
        if (!entry) return
        const unheld = await unheldTagIds(groupId, entry.tagIds)
        return { ...entry, tagIds: (entry.tagIds ?? []).filter((tagId) => !unheld.includes(tagId)) }
      },
      hiddenTagIds: (groupId, transactionId) =>
        hiddenTagIds("transactions", groupId, transactionId),
      put: (transaction) => put("transactions", transaction),
      remove: (transactionId, groupId) => remove("transactions", transactionId, groupId),
      clear: () => copy.clear(),
    },
    transfers: {
      async read(groupId) {
        known.add(groupId)
        return (await copy.read("transfers", groupId)).sort(byDate)
      },
      readOne(groupId, id) {
        known.add(groupId)
        return copy.get!("transfers", groupId, id)
      },
      put: (transfer) => put("transfers", transfer),
      remove: (transferId, groupId) => remove("transfers", transferId, groupId),
      clear: () => copy.clear(),
    },
    recurringRules: {
      async readRules(groupId) {
        known.add(groupId)
        return (await copy.read("recurring_rules", groupId)).sort(byCreated)
      },
      putRule: (rule) => put("recurring_rules", rule),
      removeRule: (ruleId) => removeEverywhere("recurring_rules", ruleId),
    },
  }
}

/**
 * The tag ids an offline edit of a note or an entry sends: the picked `tagIds`, then each tag the
 * stored row names that the copy holds no tag for yet (`hiddenTagIds`), so an edit made before a
 * new tag reached this device does not take that tag off. The picked ones come first and win: a
 * hidden one is added only while the list stays within `max`, so the edit is never refused for it.
 * An edit that names no tags (`undefined`) still names none, which leaves the tags as they are.
 */
export async function withHiddenTags(
  cache: { hiddenTagIds(groupId: string, id: string): Promise<string[]> },
  input: { groupId: string; id: string; tagIds?: string[] },
  max: number,
): Promise<string[] | undefined> {
  if (input.tagIds === undefined) return undefined
  const kept = [...new Set(input.tagIds)]
  for (const id of await cache.hiddenTagIds(input.groupId, input.id)) {
    if (kept.length < max && !kept.includes(id)) kept.push(id)
  }
  return kept
}

/**
 * Pulls the group's changes into the device's copy. A refusal (the person left the group, or it is
 * gone) deletes the group's copy, so its notes and tags never come back offline, and rejects. An
 * unreachable server, one that is still busy after the retries (429), or a proxy answering for it
 * such as a 502 during a deploy, leaves the copy as it is for the caller to read. A sync must still
 * reject so the same hint can retry. Returns true when the pull succeeded.
 */
export async function pullOrKeep(
  layer: { copy: Pick<DeviceCopy, "pull" | "drop"> },
  groupId: string,
  allowCached: boolean,
): Promise<boolean> {
  try {
    await layer.copy.pull(groupId)
    return true
  } catch (error) {
    if (isRefusal(error)) {
      await layer.copy.drop(groupId).catch((failure) =>
        console.warn(`The saved copy of group ${groupId} could not be deleted.`, failure)
      )
    }
    const keeps = isUnreachable(error) || isProxyAnswer(error) || isBusy(error)
    if (!allowCached || !keeps) throw error
    return false
  }
}
