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
import { browser, changes, groupId, note, signIn, stamps, tag } from "./device-copies-fixture.ts"
import { currentLayer, stopOffline } from "./index.ts"

describe("pruning after a groups read", () => {
  const globals = globalThis as { document?: unknown }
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
    globals.document = {
      visibilityState: "visible",
      addEventListener: () => {},
      removeEventListener: () => {},
    }
    sessionState.value = { ...signedOut, user: { id: 7 } as SessionUser }
    device = browser()
    for (const id of [groupId, listed.id]) {
      await device.copyOf(7, [changes(0, 1, { notes: [note(id, id)], tags: [tag(id, id)] })])
        .pull(id)
    }
    signIn(device.storage)
  })
  afterEach(async () => {
    await stopOffline()
    delete globals.document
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
})
