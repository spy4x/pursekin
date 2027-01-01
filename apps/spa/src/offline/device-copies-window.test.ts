/**
 * Tests for the note window sent during full reads of `group.changes` over IndexedDB.
 * Split from `device-copies.test.ts` to stay under the file-size limit.
 */
import { expect } from "@std/expect"
import { afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { browser, changes, groupId, settleNever } from "./device-copies-fixture.ts"
import { startOffline, stopOffline } from "./index.ts"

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

  it("keeps page one's current until a full read restarts, with or without a window", async () => {
    for (const window of [undefined, 500]) {
      const { layer, payloads } = windowed(window, [
        { ...(changes(0, 1) as Record<string, unknown>), current: 4, more: true },
        { ...(changes(1, 2) as Record<string, unknown>), current: 5, more: true },
        { status: "too-old", current: 6 },
        { ...(changes(0, 3) as Record<string, unknown>), current: 6, more: true },
        changes(3, 6),
        changes(6, 7),
      ])
      await layer.copy.pull(groupId)
      await layer.copy.pull(groupId)

      const full = window ? { groupId, window } : { groupId }
      expect(payloads).toStrictEqual([
        { ...full, after: 0 },
        { ...full, after: 1, fullReadSince: 4 },
        { ...full, after: 2, fullReadSince: 4 },
        { ...full, after: 0 },
        { ...full, after: 3, fullReadSince: 6 },
        { groupId, after: 6 },
      ])
      await stopOffline()
    }
  })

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
