import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import { createBudgetMessageStore } from "./budget-message.ts"
import { memoryReads } from "./memory-reads.ts"
import { READ_KEYS } from "./read-keys.ts"

const HOME = "019a5b0e-1af5-7f04-8ae4-b1ee5d111001"
const WORK = "019a5b0e-1af5-7f04-8ae4-b1ee5d111002"

/** A server holding one member's answer; it records every save it was sent. */
function server(start: unknown = { hour: null }) {
  let answer = start
  const saves: unknown[] = []
  return {
    saves,
    dependencies: {
      read: () => Promise.resolve(answer),
      save(input: { groupId: string; hour: number | null }) {
        saves.push(input)
        answer = { hour: input.hour }
        return Promise.resolve(answer)
      },
    },
  }
}

const unreachable = () => Promise.reject(new TypeError("Failed to fetch"))

describe("the budget message store", () => {
  for (const hour of [null, 0, 8, 23] as const) {
    it(`shows the answer ${hour}`, async () => {
      const store = createBudgetMessageStore(server({ hour }).dependencies)
      await store.open(HOME)
      expect(store.view.value).toEqual({ hour })
      expect(store.loadError.value).toBeNull()
    })
  }

  it("refuses an answer that is not an hour from 0 to 23 or null, and keeps no device copy of it", async () => {
    const device = memoryReads()
    for (const hour of [24, -1, 7.5, "8", undefined]) {
      const store = createBudgetMessageStore(server({ hour }).dependencies, device)
      await store.open(HOME)
      expect(store.view.value).toBeNull()
      expect(store.loadError.value).not.toBeNull()
    }
    expect(await device.copy(READ_KEYS.budgetMessage(HOME))).toBeUndefined()
  })

  it("drops an answer for a group that is no longer open", async () => {
    const pending: ((value: unknown) => void)[] = []
    const store = createBudgetMessageStore({
      read: () => new Promise((resolve) => pending.push(resolve)),
      save: () => Promise.reject(new Error("unused")),
    })
    void store.open(HOME)
    const work = store.open(WORK)
    pending[1]({ hour: 7 })
    pending[0]({ hour: 1 })
    await work
    expect(store.view.value).toEqual({ hour: 7 })
  })

  it("paints the device's copy before the server answers, with no error when it is unreachable", async () => {
    const device = memoryReads()
    await createBudgetMessageStore(server({ hour: 21 }).dependencies, device).open(HOME)
    const store = createBudgetMessageStore({ read: unreachable, save: unreachable }, device)
    await store.open(HOME)
    expect(store.view.value).toEqual({ hour: 21 })
    expect(store.loadError.value).toBeNull()
  })

  it("shows nothing and says why when the server is unreachable and the device has no copy", async () => {
    const store = createBudgetMessageStore(
      { read: unreachable, save: unreachable },
      memoryReads(),
    )
    await store.open(HOME)
    expect(store.view.value).toBeNull()
    expect(store.loadError.value).toBe(
      "Couldn't load the daily budget message. Check your connection and try again.",
    )
  })

  it("never shows one group's copy under another group", async () => {
    const device = memoryReads()
    await createBudgetMessageStore(server({ hour: 21 }).dependencies, device).open(WORK)
    const store = createBudgetMessageStore({ read: unreachable, save: unreachable }, device)
    await store.open(HOME)
    expect(store.view.value).toBeNull()
  })

  it("saves exactly the group and the hour, never a user", async () => {
    const api = server()
    const store = createBudgetMessageStore(api.dependencies)
    await store.open(HOME)
    store.openDialog()
    store.choose(21)
    expect(await store.save()).toEqual({ hour: 21 })
    expect(api.saves).toEqual([{ groupId: HOME, hour: 21 }])
    expect(Object.keys(api.saves[0] as object).sort()).toEqual(["groupId", "hour"])
    expect(store.view.value).toEqual({ hour: 21 })
    expect(store.dialog.value).toBeNull()
  })

  it("turns the message off by saving null", async () => {
    const api = server({ hour: 7 })
    const store = createBudgetMessageStore(api.dependencies)
    await store.open(HOME)
    store.openDialog()
    store.choose(null)
    expect(await store.save()).toEqual({ hour: null })
    expect(api.saves).toEqual([{ groupId: HOME, hour: null }])
    expect(store.view.value).toEqual({ hour: null })
  })

  it("starts the dialog on the current choice", async () => {
    const store = createBudgetMessageStore(server({ hour: 6 }).dependencies)
    await store.open(HOME)
    store.openDialog()
    expect(store.dialog.value).toEqual({ hour: 6 })
  })

  it("does not open the dialog before the first read", () => {
    const store = createBudgetMessageStore(server().dependencies)
    store.openDialog()
    expect(store.dialog.value).toBeNull()
  })

  it("keeps the value and the dialog, and says why, when the save is refused", async () => {
    const store = createBudgetMessageStore({
      ...server({ hour: 7 }).dependencies,
      save: () =>
        Promise.reject(
          new RealtimeRequestError("forbidden", "Not a member", { code: "FORBIDDEN" }),
        ),
    })
    await store.open(HOME)
    store.openDialog()
    store.choose(9)
    expect(await store.save()).toBeNull()
    expect(store.view.value).toEqual({ hour: 7 })
    expect(store.dialog.value).not.toBeNull()
    expect(store.saveError.value).toBe("Not a member")
    expect(store.saving.value).toBe(false)
  })

  it("says the save failed when the server could not be reached", async () => {
    const store = createBudgetMessageStore({ ...server().dependencies, save: unreachable })
    await store.open(HOME)
    store.openDialog()
    store.choose(1)
    expect(await store.save()).toBeNull()
    expect(store.saveError.value).toBe("Couldn't save the daily budget message. Try again.")
  })

  it("refuses a saved answer that is not a choice, and keeps the value shown", async () => {
    const store = createBudgetMessageStore({
      ...server().dependencies,
      save: () => Promise.resolve({ hour: 24 }),
    })
    await store.open(HOME)
    store.openDialog()
    store.choose(1)
    expect(await store.save()).toBeNull()
    expect(store.view.value).toEqual({ hour: null })
    expect(store.saveError.value).not.toBeNull()
  })

  it("ignores a second save while the first is under way", async () => {
    const sent: unknown[] = []
    let finish: (value: unknown) => void = () => {}
    const store = createBudgetMessageStore({
      read: () => Promise.resolve({ hour: null }),
      save: (input) => {
        sent.push(input)
        return new Promise((resolve) => (finish = resolve))
      },
    })
    await store.open(HOME)
    store.openDialog()
    store.choose(3)
    const first = store.save()
    expect(await store.save()).toBeNull()
    finish({ hour: 3 })
    await first
    expect(sent).toHaveLength(1)
  })

  it("ignores a device copy that is not a choice", async () => {
    const entries = new Map([[READ_KEYS.budgetMessage(HOME), {
      value: { hour: 24 },
      savedAt: 0,
    }]])
    const store = createBudgetMessageStore(
      { read: unreachable, save: unreachable },
      memoryReads(() => 0, entries),
    )
    await store.open(HOME)
    expect(store.view.value).toBeNull()
    expect(store.loadError.value).not.toBeNull()
  })
})
