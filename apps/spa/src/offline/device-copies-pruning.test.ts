import { expect } from "@std/expect"
import { afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { GroupRole } from "@domain/groups"
import { localReads, notesOnDeviceVersion } from "../modules.ts"
import {
  createGroupsStore,
  type GroupsDependencies,
  groupsOnDevice,
  onlineGroups,
} from "../state/groups.ts"
import { sessionState, type SessionUser } from "../state/session.ts"
import {
  browser,
  changes,
  groupId,
  note,
  pendingServer,
  settleNever,
  signIn,
  stamps,
  tag,
  until,
} from "./device-copies-fixture.ts"
import { currentLayer, stopOffline } from "./index.ts"
import { visiblePage } from "./modules-queue-fixture.ts"

/** Which IndexedDB copies a groups read deletes, and which it leaves. */
describe("pruning after a groups read", () => {
  beforeEach(visiblePage)
  afterEach(async () => {
    await stopOffline()
    delete (globalThis as { document?: unknown }).document
  })

  const signedOut = sessionState.value
  const empty = { groups: [], nextCursor: null }
  const listed = {
    id: "kept",
    name: "Team",
    role: GroupRole.OWNER,
    authorizationRevision: "1",
    ...stamps,
  }
  let device: ReturnType<typeof browser>
  beforeEach(async () => {
    sessionState.value = { ...signedOut, user: { id: 7 } as SessionUser }
    device = browser()
    for (const id of [groupId, listed.id]) {
      await device.copyOf(7, [changes(0, 1, { notes: [note(id, id)], tags: [tag(id, id)] })])
        .pull(id)
    }
    signIn(device.storage)
  })
  afterEach(() => {
    sessionState.value = signedOut
  })

  function store(fetchPage: GroupsDependencies["fetchPage"]) {
    return createGroupsStore(groupsOnDevice({
      ...onlineGroups,
      fetchPage,
      fetchDeleted: () => Promise.resolve(empty),
      advance: () => {},
    }, localReads))
  }

  for (const via of ["rest", "socket"] as const) {
    it(`drops only lost copies after the last ${via} page, including on reopen`, async () => {
      const version = notesOnDeviceVersion()
      await store((cursor) =>
        Promise.resolve(
          cursor
            ? { groups: [listed, listed], nextCursor: null }
            : { groups: [], nextCursor: "next" },
        )
      ).refresh(via)
      expect(await device.notesOf(7)).toEqual([])
      expect(await device.tagsOf(7)).toEqual([])
      expect(await device.storage.openCopy(7).cursor(groupId)).toBeUndefined()
      expect(await device.notesOf(7, listed.id)).toHaveLength(1)
      expect(await device.tagsOf(7, listed.id)).toHaveLength(1)
      expect(notesOnDeviceVersion()).toBeGreaterThan(version)
    })

    it(`keeps copies at the ${via} page cap with a cursor`, async () => {
      await store(() => Promise.resolve({ groups: [], nextCursor: "next" })).refresh(via)
      expect(await device.notesOf(7)).toHaveLength(1)
    })
  }

  it("drops every copy on an empty answer and keeps both queues", async () => {
    const layer = currentLayer()!
    await layer.loaded
    await layer.tags.outbox.submit({
      kind: "create",
      entityId: "tag",
      payload: { groupId, name: "New", color: "#4b5563" },
    })
    await layer.notes.outbox.submit({
      kind: "create",
      entityId: "note",
      payload: { groupId, title: "New", body: "", tagIds: [] },
    })
    await store(() => Promise.resolve(empty)).refresh()
    expect(await device.storage.openCopy(7).groupIds!()).toEqual([])
    expect(layer.entries.value.map((e) => e.entityId)).toEqual(["note"])
    expect(layer.tagEntries.value.map((e) => e.entityId)).toEqual(["tag"])
  })

  it("keeps copies for the early local list and cached fallback", async () => {
    await localReads.through("groups", () => Promise.resolve([listed]))
    const pending = Promise.withResolvers<never>()
    const groups = store(() => pending.promise)
    const reading = groups.refresh()
    await until(() => groups.groups.value.length > 0)
    expect(await device.notesOf(7)).toHaveLength(1)
    pending.reject(new TypeError("Failed to fetch"))
    await reading
    expect(await device.notesOf(7)).toHaveLength(1)
  })

  for (const page of [1, 2]) {
    it(`keeps copies when page ${page} fails`, async () => {
      const groups = store((cursor) =>
        !cursor && page === 2 ? Promise.resolve({ groups: [], nextCursor: "next" }) : settleNever()
      )
      await expect(groups.refresh()).rejects.toThrow("Failed to fetch")
      expect(await device.notesOf(7)).toHaveLength(1)
    })
  }

  for (const change of ["session", "layer", "disabled", "different user"]) {
    it(`keeps copies after a change of context (${change})`, async () => {
      if (change === "disabled") await stopOffline()
      if (change === "different user") {
        sessionState.value = { ...signedOut, user: { id: 8 } as SessionUser }
      }
      await store(async () => {
        if (change === "session") sessionState.value = signedOut
        if (change === "layer") {
          await stopOffline()
          signIn(device.storage)
        }
        return empty
      }).refresh()
      expect(await device.notesOf(7)).toHaveLength(1)
    })
  }

  it("drops rows written by an earlier pull that is still running", async () => {
    await stopOffline()
    const server = pendingServer()
    const layer = signIn(device.storage, undefined, server.query)
    const pulling = layer.copy.pull("late")
    await until(server.asked)
    const groups = store(() => Promise.resolve({ groups: [listed], nextCursor: null }))
    const prune = layer.pruneCopies
    let requested = false
    layer.pruneCopies = (...args) => {
      requested = true
      return prune(...args)
    }
    const reading = groups.refresh()
    await until(() => requested || !groups.loading.value)
    server.answer(changes(0, 1, { notes: [note("late", "late")] }))
    await Promise.all([pulling, reading])
    expect(await device.notesOf(7, "late")).toEqual([])
  })

  it("keeps a successful answer when cleanup fails", async () => {
    await stopOffline()
    const copy = device.storage.openCopy(7)
    let attempts = 0
    copy.drop = () => {
      attempts++
      return Promise.reject(new Error("blocked"))
    }
    signIn({ ...device.storage, openCopy: () => copy })
    const groups = store(() => Promise.resolve({ groups: [listed], nextCursor: null }))
    await groups.refresh()
    expect(attempts).toBe(1)
    expect(groups.groups.value).toEqual([listed])
  })
})
