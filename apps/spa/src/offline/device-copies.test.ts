import { expect } from "@std/expect"
import { afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import { createNotesStore } from "../state/notes.ts"
import { createTagsStore } from "../state/tags.ts"
import { createChangeCheck, createPull } from "../state/pull.ts"
import { pullCopy } from "../modules.ts"
import { signal } from "@preact/signals"
import {
  browser,
  changes,
  groupId,
  note,
  pendingServer,
  settle,
  settleNever,
  signIn,
  stamps,
  tag,
  until,
} from "./device-copies-fixture.ts"
import { currentLayer, startOffline, stopOffline } from "./index.ts"
import { offlineNotes } from "./notes-collection.ts"
import { offlineTags } from "./tags-collection.ts"

/**
 * The device's copy of the notes and tags over IndexedDB, the adapter the browser runs
 * (`openChangesCopy`), on the IndexedDB of `fake-indexeddb`. The other unit tests of the layer run
 * on the in-memory copy, which has no sign-out rule of its own.
 */

describe("the notes and tags a device keeps in IndexedDB", () => {
  it("holds a group's notes and tags for the next start", async () => {
    const { copyOf, notesOf, tagsOf } = browser()
    await copyOf(7, [changes(0, 3, { notes: [note("a"), note("b")], tags: [tag("t")] })])
      .pull(groupId)

    expect((await notesOf(7)).map((n) => n.id)).toEqual(["a", "b"])
    expect((await tagsOf(7)).map((t) => t.id)).toEqual(["t"])
    expect(await notesOf(8)).toEqual([])
  })

  it("keeps a household's transactions, the latest date first, then the latest written, and drops one deleted later", async () => {
    const { copyOf } = browser()
    const entry = (id: string, date: string, createdAt: string) => ({
      id,
      groupId,
      accountId: "a-1",
      categoryId: "c-1",
      kind: 1,
      accountAmount: -450,
      amount: -450,
      currency: "EUR",
      converted: false,
      memo: "",
      date,
      version: 1,
      changeSequence: "1",
      createdByUserId: 7,
      updatedByUserId: 7,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
    })
    const page = (after: number, through: number, rows: unknown[], gone: unknown[] = []) => ({
      ...(changes(after, through) as object),
      upserts: { notes: [], tags: [], transactions: rows },
      tombstones: gone,
    })
    const copy = copyOf(7, [
      // The ids sort the other way round, so only the written time puts "evening" first.
      page(0, 3, [
        entry("older", "2026-11-01", "2026-11-01T09:00:00.000Z"),
        entry("morning", "2026-11-12", "2026-11-12T08:00:00.000Z"),
        entry("evening", "2026-11-12", "2026-11-12T18:00:00.000Z"),
      ]),
      page(3, 4, [], [{ kind: "transactions", id: "morning" }]),
    ])

    await copy.pull(groupId)
    expect((await copy.transactions.read(groupId)).map((row) => row.id))
      .toEqual(["evening", "morning", "older"])
    await copy.pull(groupId)
    expect((await copy.transactions.read(groupId)).map((row) => row.id))
      .toEqual(["evening", "older"])
  })

  it("keeps a household's repeating rules, oldest first, and drops one deleted later", async () => {
    const { copyOf } = browser()
    // The row `listChanged` reads, every nullable column `null`, as a rule with no end has.
    const rule = (id: string, createdAt: string, more: Record<string, unknown> = {}) => ({
      id,
      groupId,
      accountId: "a-1",
      categoryId: "c-1",
      kind: 1,
      amount: 120000,
      currency: "EUR",
      accountAmount: null,
      memo: "Rent",
      rrule: "FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=1",
      startDate: "2026-12-01",
      endDate: null,
      count: null,
      skippedDates: [],
      madeThrough: null,
      pausedReason: null,
      version: 1,
      changeSequence: "1",
      createdByUserId: null,
      updatedByUserId: null,
      createdAt,
      updatedAt: createdAt,
      deletedAt: null,
      ...more,
    })
    const page = (after: number, through: number, rows: unknown[], gone: unknown[] = []) => ({
      ...(changes(after, through) as object),
      upserts: { recurring_rules: rows },
      tombstones: gone,
    })
    const copy = copyOf(7, [
      // The ids sort the other way round, so only the created time puts "first" first.
      page(0, 3, [
        rule("z-second", "2026-11-02T00:00:00.000Z", {
          accountAmount: 99000,
          endDate: "2027-12-01",
          skippedDates: ["2027-01-01"],
          madeThrough: "2026-12-01",
          pausedReason: 2,
        }),
        rule("y-third", "2026-11-03T00:00:00.000Z", { count: 12 }),
        rule("x-first", "2026-11-01T00:00:00.000Z"),
      ]),
      page(3, 4, [], [{ kind: "recurring_rules", id: "y-third" }]),
    ])
    const held = async () => (await copy.recurringRules.readRules(groupId)).map((row) => row.id)

    await copy.pull(groupId)
    expect(await held()).toEqual(["x-first", "z-second", "y-third"])
    await copy.pull(groupId)
    expect(await held()).toEqual(["x-first", "z-second"])
  })

  it("refuses a page with a repeating rule it cannot read, and keeps the copy it had", async () => {
    const { copyOf } = browser()
    const valid = {
      id: "r-1",
      groupId,
      accountId: "a-1",
      categoryId: "c-1",
      kind: 2,
      amount: 500,
      currency: "EUR",
      accountAmount: null,
      memo: "",
      rrule: "FREQ=WEEKLY;INTERVAL=1",
      startDate: "2026-12-01",
      endDate: null,
      count: null,
      skippedDates: [],
      madeThrough: null,
      pausedReason: null,
      ...stamps,
      deletedAt: null,
    }
    const page = (after: number, through: number, rows: unknown[]) => ({
      ...(changes(after, through) as object),
      upserts: { recurring_rules: rows },
    })
    const copy = copyOf(7, [
      page(0, 1, [valid]),
      page(1, 2, [{ ...valid, id: "r-2", amount: 1.5 }]),
    ])
    await copy.pull(groupId)

    await expect(copy.pull(groupId)).rejects.toThrow("amount")

    expect((await copy.recurringRules.readRules(groupId)).map((row) => row.id)).toEqual(["r-1"])
    expect(copy.asked).toEqual([0, 1])
  })

  it("keeps a repeating rule's progress, and refuses progress it cannot read", async () => {
    const { copyOf } = browser()
    const progress = { through: "2026-12-01", used: 6 }
    const row = {
      id: "r-1",
      groupId,
      accountId: "a-1",
      categoryId: "c-1",
      kind: 2,
      amount: 500,
      currency: "EUR",
      accountAmount: null,
      memo: "",
      rrule: "FREQ=WEEKLY;INTERVAL=1",
      startDate: "2026-12-01",
      endDate: null,
      count: 12,
      skippedDates: [],
      madeThrough: "2026-12-01",
      pausedReason: null,
      progress,
      ...stamps,
      deletedAt: null,
    }
    const page = (after: number, through: number, rows: unknown[]) => ({
      ...(changes(after, through) as object),
      upserts: { recurring_rules: rows },
    })
    const copy = copyOf(7, [
      page(0, 1, [row, { ...row, id: "r-2", progress: null }]),
      page(1, 2, [{ ...row, id: "r-3", progress: { through: "2026-12-01", used: "6" } }]),
    ])
    await copy.pull(groupId)

    await expect(copy.pull(groupId)).rejects.toThrow("progress")

    const held = await copy.recurringRules.readRules(groupId)
    expect(held.map((rule) => [rule.id, rule.progress]).sort()).toEqual([
      ["r-1", progress],
      ["r-2", null],
    ])
  })

  it("asks only for the changes after its cursor, and drops the notes the server sends as gone", async () => {
    const { copyOf, notesOf } = browser()
    const edited = note("a", groupId, { title: "Edited", version: 2 })
    const copy = copyOf(7, [
      changes(0, 3, { notes: [note("a"), note("b"), note("c")] }),
      changes(3, 5, { notes: [edited], gone: [{ kind: "notes", id: "b" }] }),
    ])

    await copy.pull(groupId)
    await copy.pull(groupId)

    expect(copy.asked).toEqual([0, 3])
    expect((await notesOf(7)).map((n) => [n.id, n.title])).toEqual([
      ["a", "Edited"],
      ["c", "Private note c"],
    ])
  })

  it("files a moved note under its new group only", async () => {
    const { copyOf, notesOf } = browser()
    const copy = copyOf(7, [changes(0, 1, { notes: [note("a"), note("b")] }), changes(0, 1)])
    await copy.pull(groupId)
    await copy.pull("g-2")

    await copy.notes.put(note("a", "g-2"))

    expect((await notesOf(7)).map((n) => n.id)).toEqual(["b"])
    expect((await notesOf(7, "g-2")).map((n) => n.id)).toEqual(["a"])
  })

  it("keeps the newer note when a slow answer brings an older version of it", async () => {
    const { copyOf, notesOf } = browser()
    const copy = copyOf(7, [changes(0, 2, { notes: [note("a", groupId, { version: 2 })] })])
    await copy.pull(groupId)

    await copy.notes.put(note("a", groupId, { version: 1, title: "Stale" }))

    expect((await notesOf(7)).map((n) => n.version)).toEqual([2])
  })

  it("removes only the named note and tag in their group, even on retry", async () => {
    const { copyOf, notesOf, tagsOf } = browser()
    const copy = copyOf(7, [
      changes(0, 1, {
        notes: [note("a", "g-2"), note("b", "g-2")],
        tags: [tag("t", "g-2"), tag("u", "g-2")],
      }),
    ])
    await copy.pull("g-2")

    for (const group of ["g-2", "g-2", "absent"]) {
      await copy.notes.remove("a", group)
      await copy.tags.remove("t", group)
    }
    expect(await copy.cursor("absent")).toBeUndefined()

    expect((await notesOf(7, "g-2")).map((n) => n.id)).toEqual(["b"])
    expect((await tagsOf(7, "g-2")).map((t) => t.id)).toEqual(["u"])
  })

  it("removes a transfer from the device for the next start", async () => {
    const { copyOf } = browser()
    const entry = (id: string) => ({
      id,
      groupId,
      fromAccountId: "a-1",
      toAccountId: "a-2",
      sentAmount: 450,
      receivedAmount: 450,
      converted: false,
      memo: "",
      date: "2026-11-12",
      ...stamps,
      deletedAt: null,
    })
    const copy = copyOf(7)
    await copy.transfers.put(entry("a"))
    await copy.transfers.put(entry("b"))

    await copy.transfers.remove("a", groupId)

    expect((await copyOf(7).transfers.read(groupId)).map((row) => row.id)).toEqual(["b"])
  })

  it("drops a deleted tag from the notes that named it, and counts each tag's notes", async () => {
    const { copyOf, notesOf, tagsOf } = browser()
    const copy = copyOf(7, [
      changes(0, 2, {
        notes: [note("a", groupId, { tagIds: ["t", "u"] }), note("b", groupId, { tagIds: ["t"] })],
        tags: [tag("t"), tag("u")],
      }),
      changes(2, 3, { gone: [{ kind: "tags", id: "u" }] }),
    ])
    await copy.pull(groupId)
    await copy.pull(groupId)

    expect((await notesOf(7)).map((n) => [n.id, n.tagIds])).toEqual([["a", ["t"]], ["b", ["t"]]])
    expect((await tagsOf(7)).map((t) => [t.id, t.noteCount])).toEqual([["t", 2]])
  })

  it("keeps each transaction's tags, drops a deleted tag from them, and reads an older row as untagged", async () => {
    const { copyOf } = browser()
    const entry = (id: string, more: Record<string, unknown> = {}) => ({
      id,
      groupId,
      accountId: "a-1",
      categoryId: "c-1",
      kind: 1,
      accountAmount: -450,
      amount: -450,
      currency: "EUR",
      converted: false,
      memo: "",
      date: "2026-11-12",
      ...stamps,
      createdAt: `2026-11-12T0${id.length}:00:00.000Z`,
      deletedAt: null,
      ...more,
    })
    const page = (after: number, through: number, rows: object, gone: unknown[] = []) => ({
      ...(changes(after, through) as object),
      upserts: { notes: [], tags: [], transactions: [], ...rows },
      tombstones: gone,
    })
    const copy = copyOf(7, [
      page(0, 2, {
        tags: [tag("t"), tag("u")],
        transactions: [entry("a", { tagIds: ["t", "u"] }), entry("bb")],
      }),
      page(2, 3, {}, [{ kind: "tags", id: "u" }]),
    ])

    await copy.pull(groupId)
    expect((await copy.transactions.read(groupId)).map((row) => [row.id, row.tagIds]))
      .toEqual([["bb", []], ["a", ["t", "u"]]])
    await copy.pull(groupId)
    expect((await copy.transactions.read(groupId)).map((row) => [row.id, row.tagIds]))
      .toEqual([["bb", []], ["a", ["t"]]])
  })

  it("reads one transaction or transfer by id, without the tags it does not hold", async () => {
    const { copyOf } = browser()
    const common = { groupId, memo: "", date: "2026-11-12", converted: false, ...stamps }
    const entry = {
      ...common,
      id: "a",
      accountId: "a-1",
      categoryId: "c-1",
      kind: 1,
      accountAmount: -450,
      amount: -450,
      currency: "EUR",
      tagIds: ["t", "u"],
      deletedAt: null,
    }
    const moved = {
      ...common,
      id: "b",
      fromAccountId: "a-1",
      toAccountId: "a-2",
      sentAmount: 450,
      receivedAmount: 450,
      deletedAt: null,
    }
    const copy = copyOf(7, [{
      ...(changes(0, 1) as object),
      upserts: { notes: [], tags: [tag("t")], transactions: [entry], transfers: [moved] },
    }])
    await copy.pull(groupId)

    expect(await copy.transactions.readOne?.(groupId, "a")).toEqual({
      ...entry,
      tagIds: ["t"],
    })
    expect(await copy.transactions.hiddenTagIds(groupId, "a")).toEqual(["u"])
    expect(await copy.transfers.readOne?.(groupId, "b")).toEqual(moved)
    expect(await copy.transfers.readOne?.("g-2", "b")).toBeUndefined()
  })

  it("keeps each transaction's parts, and reads an older row as not split (#709)", async () => {
    const { copyOf } = browser()
    const entry = (id: string, more: Record<string, unknown> = {}) => ({
      id,
      groupId,
      accountId: "a-1",
      categoryId: "c-1",
      kind: 1,
      accountAmount: -450,
      amount: -450,
      currency: "EUR",
      converted: false,
      memo: "",
      date: "2026-11-12",
      ...stamps,
      createdAt: `2026-11-12T0${id.length}:00:00.000Z`,
      deletedAt: null,
      ...more,
    })
    const parts = [
      { categoryId: "c-1", amount: -300, accountAmount: -300 },
      { categoryId: "c-2", amount: -150, accountAmount: -150 },
    ]
    const copy = copyOf(7, [{
      ...(changes(0, 1) as object),
      upserts: { notes: [], tags: [], transactions: [entry("a", { parts }), entry("bb")] },
      tombstones: [],
    }])

    await copy.pull(groupId)
    expect((await copy.transactions.read(groupId)).map((row) => [row.id, row.parts]))
      .toEqual([["bb", undefined], ["a", parts]])
  })
})

describe("opening a note with the server unreachable", () => {
  const globals = globalThis as { document?: unknown }
  // The page as the layer's sync runner reads it: a visible tab.
  beforeEach(() => {
    globals.document = {
      visibilityState: "visible",
      addEventListener: () => {},
      removeEventListener: () => {},
    }
  })
  afterEach(async () => {
    await stopOffline()
    delete globals.document
  })

  it("reads that note from the device, not the group", async () => {
    const { storage, copyOf } = browser()
    await copyOf(7, [changes(0, 3, { notes: [note("a"), note("b")] })]).pull(groupId)
    const reads: string[] = []
    await signIn({
      ...storage,
      openCopy: (userId) => {
        const copy = storage.openCopy(userId)
        return { ...copy, read: (kind, group) => (reads.push(kind), copy.read(kind, group)) }
      },
    })
    const unreachable = { ...pendingServer().notes, get: () => settleNever() }
    const notes = offlineNotes(unreachable, () => currentLayer())
    reads.length = 0

    expect((await notes.get(groupId, "a")).note).toEqual(note("a"))
    expect(reads).toEqual(["tags"])
  })

  it("keeps a moved note and tag after discarding old edits and pulling no changes", async () => {
    const moved = "g-2"
    const answers = [
      changes(0, 1, { notes: [note("a")], tags: [tag("t")] }),
      changes(0, 2, { notes: [note("a", moved)], tags: [tag("t", moved)] }),
      changes(2, 2),
    ]
    let online = false
    const refuse = (name: string) => {
      const code = name.startsWith("note.") ? "NOTE_NOT_FOUND" : "TAG_NOT_FOUND"
      return Promise.reject(new RealtimeRequestError("conflict", "refused", { code }))
    }
    const { copy, notes, tags, collections } = startOffline(7, {
      calls: {
        command: refuse,
        query: (name) => name === "group.changes" ? Promise.resolve(answers.shift()) : refuse(name),
      },
      canSend: () => online,
    }, browser().storage)
    await copy.pull(groupId)
    await notes.outbox.submit({
      kind: "update",
      entityId: "a",
      version: 1,
      payload: { groupId, title: "Mine", body: "" },
    })
    await tags.outbox.submit({
      kind: "update",
      entityId: "t",
      version: 1,
      payload: { groupId, name: "Mine", color: "#4b5563" },
    })
    await copy.pull(moved)
    online = true
    await collections.flush()
    const [edit] = notes.outbox.entries()
    const [rename] = tags.outbox.entries()
    expect(edit.conflict?.reason).toBe("gone")
    expect(rename.conflict?.reason).toBe("gone")
    await notes.outbox.useTheirs(edit)
    await tags.outbox.useTheirs(rename)

    expect(await copy.cursor(groupId)).toBe(1)
    expect(await copy.cursor(moved)).toBe(2)
    expect(await copy.notes.read(groupId)).toEqual([])
    expect(await copy.tags.read(groupId)).toEqual([])
    expect(await copy.notes.read(moved)).toEqual([note("a", moved)])
    expect(await copy.tags.read(moved)).toEqual([{ ...tag("t", moved), noteCount: 0 }])
    await copy.pull(moved)
    expect(await copy.notes.read(groupId)).toEqual([])
    expect(await copy.tags.read(groupId)).toEqual([])
    expect(await copy.notes.read(moved)).toEqual([note("a", moved)])
    expect(await copy.tags.read(moved)).toEqual([{ ...tag("t", moved), noteCount: 0 }])
  })
})

describe("device reads across sync and sign-out", () => {
  const globals = globalThis as { document?: unknown }
  // The page as the layer's sync runner reads it: a visible tab.
  beforeEach(() => {
    globals.document = {
      visibilityState: "visible",
      addEventListener: () => {},
      removeEventListener: () => {},
    }
  })
  afterEach(async () => {
    await stopOffline()
    delete globals.document
  })

  it("keeps a moved note and tag after discarding old edits and pulling no changes", async () => {
    const moved = "g-2"
    const answers = [
      changes(0, 1, { notes: [note("a")], tags: [tag("t")] }),
      changes(0, 2, { notes: [note("a", moved)], tags: [tag("t", moved)] }),
      changes(2, 2),
    ]
    let online = false
    const refuse = (name: string) => {
      const code = name.startsWith("note.") ? "NOTE_NOT_FOUND" : "TAG_NOT_FOUND"
      return Promise.reject(new RealtimeRequestError("conflict", "refused", { code }))
    }
    const { copy, notes, tags, collections } = startOffline(7, {
      calls: {
        command: refuse,
        query: (name) => name === "group.changes" ? Promise.resolve(answers.shift()) : refuse(name),
      },
      canSend: () => online,
    }, browser().storage)
    await copy.pull(groupId)
    await notes.outbox.submit({
      kind: "update",
      entityId: "a",
      version: 1,
      payload: { groupId, title: "Mine", body: "" },
    })
    await tags.outbox.submit({
      kind: "update",
      entityId: "t",
      version: 1,
      payload: { groupId, name: "Mine", color: "#4b5563" },
    })
    await copy.pull(moved)
    online = true
    await collections.flush()
    const [edit] = notes.outbox.entries()
    const [rename] = tags.outbox.entries()
    expect(edit.conflict?.reason).toBe("gone")
    expect(rename.conflict?.reason).toBe("gone")
    await notes.outbox.useTheirs(edit)
    await tags.outbox.useTheirs(rename)

    expect(await copy.cursor(groupId)).toBe(1)
    expect(await copy.cursor(moved)).toBe(2)
    expect(await copy.notes.read(groupId)).toEqual([])
    expect(await copy.tags.read(groupId)).toEqual([])
    expect(await copy.notes.read(moved)).toEqual([note("a", moved)])
    expect(await copy.tags.read(moved)).toEqual([{ ...tag("t", moved), noteCount: 0 }])
    await copy.pull(moved)
    expect(await copy.notes.read(groupId)).toEqual([])
    expect(await copy.tags.read(groupId)).toEqual([])
    expect(await copy.notes.read(moved)).toEqual([note("a", moved)])
    expect(await copy.tags.read(moved)).toEqual([{ ...tag("t", moved), noteCount: 0 }])
  })

  it("rejects a background pull that kept an old copy", async () => {
    signIn(browser().storage)
    await expect(pullCopy(groupId)).rejects.toThrow("Failed to fetch")
  })

  for (const view of ["notes", "tags"]) {
    it(`keeps cached ${view} visible and retries a failed sync at the same sequence`, async () => {
      const { storage, copyOf } = browser()
      await copyOf(7, [changes(0, 1, { notes: [note("old")], tags: [tag("old")] })]).pull(groupId)
      let online = false
      let reads = 0
      signIn(storage, undefined, () => {
        reads++
        return online
          ? Promise.resolve(changes(1, 7, { notes: [note("new")], tags: [tag("new")] }))
          : settleNever()
      })
      const server = pendingServer()
      const notes = createNotesStore(offlineNotes(server.notes, currentLayer))
      const tags = createTagsStore(offlineTags(server.tags, currentLayer))
      if (view === "notes") await notes.open(groupId, null)
      else await tags.open(groupId)
      const rows = view === "notes" ? notes.notes : tags.tags
      const advanced: number[] = []
      const refresh = () => Promise.resolve()
      const deps = {
        userId: 7,
        advance: (_id: string, sequence: number) => advanced.push(sequence),
        flushOutbox: refresh,
        groups: { groups: signal([{ id: groupId, changeSequence: "7" }]), refresh },
        notes,
        tags,
        selection: { refresh, groupId: signal<string | null>(null) },
        profile: { refresh },
        notifications: { refresh, check: refresh },
        members: { groupId: signal(null), refresh },
      }
      const pull = createPull(deps)
      const check = createChangeCheck(deps)
      await expect(pull({ groupId })).rejects.toThrow("Failed to fetch")
      expect(advanced).toEqual([])
      await expect(check(false)).rejects.toThrow("Failed to fetch")
      expect(rows.value.map((row) => row.id)).toEqual(["old"])
      online = true
      await check(false)
      expect(rows.value.some((row) => row.id === "new")).toBe(true)
      const count = reads
      await check(false)
      expect(reads).toBe(count)
    })
  }

  it("does not put the notes list back on the device", async () => {
    const { storage, copyOf, notesOf } = browser()
    const server = pendingServer()
    await copyOf(7, [changes(0, 1, { notes: [note("old")] })]).pull(groupId)
    signIn(storage, undefined, server.query)
    const reading = offlineNotes(server.notes, currentLayer).fetchPage(groupId, null)
    await until(server.asked)

    await stopOffline({ forget: true })
    expect(await notesOf(7)).toEqual([])
    server.answer(changes(0, 2, { notes: [note("late")] }))
    await reading.catch(() => {})
    await settle()

    expect(await notesOf(7)).toEqual([])
  })

  it("does not put the tags list back on the device", async () => {
    const { storage, copyOf, tagsOf } = browser()
    const server = pendingServer()
    await copyOf(7, [changes(0, 1, { tags: [tag("old")] })]).pull(groupId)
    signIn(storage, undefined, server.query)
    const reading = offlineTags(server.tags, currentLayer).fetchList(groupId)
    await until(server.asked)

    await stopOffline({ forget: true })
    expect(await tagsOf(7)).toEqual([])
    server.answer(changes(0, 2, { tags: [tag("late")] }))
    await reading.catch(() => {})
    await settle()

    expect(await tagsOf(7)).toEqual([])
  })

  it("does not put a note that was being opened back on the device", async () => {
    const { storage, notesOf } = browser()
    const server = pendingServer()
    signIn(storage)
    const opening = offlineNotes(server.notes, currentLayer).get(groupId, "late")
    await until(server.asked)

    await stopOffline({ forget: true })
    server.answer({ note: note("late") })
    await opening
    await settle()

    expect(await notesOf(7)).toEqual([])
  })

  it("does not save the server's note or tag for a write that was being sent", async () => {
    const { storage, notesOf, tagsOf } = browser()
    const sends: { name: string; answer: (value: unknown) => void }[] = []
    const layer = signIn(
      storage,
      () => new Promise((resolve) => sends.push({ name: "", answer: resolve })),
    )
    await settle()
    const creatingTag = layer.tags.outbox.submit({
      kind: "create",
      entityId: "late-tag",
      payload: { groupId, name: "Late", color: "#4b5563" },
    })
    await until(() => sends.length === 1)

    await stopOffline({ forget: true })
    sends[0].answer({ tag: tag("late-tag") })
    await creatingTag
    await settle()
    // The tag has left the queue, so the note that waited behind it is sent now, if at all.
    const creatingNote = layer.notes.outbox.submit({
      kind: "create",
      entityId: "late-note",
      payload: { groupId, title: "Late", body: "", tagIds: [] },
    })
    await settle()
    sends[1]?.answer({ note: note("late-note") })
    await creatingNote
    await settle()

    expect(await tagsOf(7)).toEqual([])
    expect(await notesOf(7)).toEqual([])
  })

  it("does not keep a note whose saving had started when the copy was cleared", async () => {
    const { copyOf, notesOf } = browser()
    const copy = copyOf(7, [changes(0, 1, { notes: [note("old")] })])
    await copy.pull(groupId)
    const cache = copy.notes

    const saving = cache.put(note("late"))
    await cache.clear()
    await saving
    await settle()

    expect(await notesOf(7)).toEqual([])
  })

  it("does not keep a tag whose saving had started when the copy was cleared", async () => {
    const { copyOf, tagsOf } = browser()
    const copy = copyOf(7, [changes(0, 1, { tags: [tag("old")] })])
    await copy.pull(groupId)
    const cache = copy.tags

    const saving = cache.put(tag("late"))
    await cache.clear()
    await saving
    await settle()

    expect(await tagsOf(7)).toEqual([])
  })

  it("saves the answer for the same person after they sign in again", async () => {
    const { storage, notesOf } = browser()
    const server = pendingServer()
    signIn(storage)
    await stopOffline({ forget: true })

    signIn(storage, undefined, server.query)
    const reading = offlineNotes(server.notes, currentLayer).fetchPage(groupId, null)
    await until(server.asked)
    server.answer(changes(0, 1, { notes: [note("fresh")] }))
    await reading

    expect((await notesOf(7)).map((n) => n.id)).toEqual(["fresh"])
  })
})

describe("the window of notes a device keeps", () => {
  const globals = globalThis as { document?: unknown }
  beforeEach(() => {
    globals.document = {
      visibilityState: "visible",
      addEventListener: () => {},
      removeEventListener: () => {},
    }
  })
  afterEach(async () => {
    await stopOffline()
    delete globals.document
  })

  /** Starts the layer with a window, answers each `group.changes` call in turn, records its payload. */
  function windowed(window: number | undefined, answers: unknown[]) {
    const payloads: unknown[] = []
    const query = (_name: string, payload: unknown) => {
      payloads.push(payload)
      return Promise.resolve(answers.shift())
    }
    const layer = startOffline(
      7,
      { calls: { command: () => settleNever(), query }, canSend: () => true },
      browser().storage,
      window,
    )
    return { layer, payloads }
  }

  it("sends the window on a full read only, and the plain request on a later pull", async () => {
    const { layer, payloads } = windowed(500, [changes(0, 3), changes(3, 4)])

    await layer.copy.pull(groupId)
    await layer.copy.pull(groupId)

    expect(payloads).toEqual([{ groupId, after: 0, window: 500 }, { groupId, after: 3 }])
  })

  it("sends exactly the group and cursor when no window is set, or it is 0", async () => {
    for (const window of [undefined, 0]) {
      const { layer, payloads } = windowed(window, [changes(0, 3)])

      await layer.copy.pull(groupId)
      await stopOffline({ forget: true })

      expect(payloads).toEqual([{ groupId, after: 0 }])
    }
  })
})
