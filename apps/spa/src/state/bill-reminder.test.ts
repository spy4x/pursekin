import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import { type BillReminderStore, createBillReminderStore } from "./bill-reminder.ts"
import { memoryReads } from "./memory-reads.ts"
import { READ_KEYS } from "./read-keys.ts"

const HOME = "019a5b0e-1af5-7f04-8ae4-b1ee5d111001"
const WORK = "019a5b0e-1af5-7f04-8ae4-b1ee5d111002"

/** A server holding one member's answer; it records every save it was sent. */
function server(start: unknown = { daysBefore: null }) {
  let answer = start
  const saves: unknown[] = []
  return {
    saves,
    dependencies: {
      read: () => Promise.resolve(answer),
      save(input: { groupId: string; daysBefore: 0 | 1 | 3 | 7 | null }) {
        saves.push(input)
        answer = { daysBefore: input.daysBefore }
        return Promise.resolve(answer)
      },
    },
  }
}

const unreachable = () => Promise.reject(new TypeError("Failed to fetch"))

describe("the bill reminder store", () => {
  for (const daysBefore of [null, 0, 1, 3, 7] as const) {
    it(`shows the answer ${daysBefore}`, async () => {
      const store = createBillReminderStore(server({ daysBefore }).dependencies)
      await store.open(HOME)
      expect(store.view.value).toEqual({ daysBefore })
      expect(store.loadError.value).toBeNull()
    })
  }

  it("refuses an answer that is not 0, 1, 3, 7 or null, and keeps no device copy of it", async () => {
    const device = memoryReads()
    for (const daysBefore of [2, "3", -1, undefined]) {
      const store = createBillReminderStore(server({ daysBefore }).dependencies, device)
      await store.open(HOME)
      expect(store.view.value).toBeNull()
      expect(store.loadError.value).not.toBeNull()
    }
    expect(await device.copy(READ_KEYS.billReminder(HOME))).toBeUndefined()
  })

  it("keeps the device's earlier copy when a later answer is invalid", async () => {
    const device = memoryReads()
    await createBillReminderStore(server({ daysBefore: 3 }).dependencies, device).open(HOME)
    await createBillReminderStore(server({ daysBefore: 2 }).dependencies, device).open(HOME)
    expect((await device.copy(READ_KEYS.billReminder(HOME)))?.value).toEqual({ daysBefore: 3 })
  })

  it("drops an answer for a group that is no longer open", async () => {
    const pending: ((value: unknown) => void)[] = []
    const store = createBillReminderStore({
      read: () => new Promise((resolve) => pending.push(resolve)),
      save: () => Promise.reject(new Error("unused")),
    })
    void store.open(HOME)
    const work = store.open(WORK)
    pending[1]({ daysBefore: 7 })
    pending[0]({ daysBefore: 1 })
    await work
    expect(store.view.value).toEqual({ daysBefore: 7 })
  })

  it("paints the device's copy before the server answers, with no error when it is unreachable", async () => {
    const device = memoryReads()
    await createBillReminderStore(server({ daysBefore: 3 }).dependencies, device).open(HOME)
    const store = createBillReminderStore({ read: unreachable, save: unreachable }, device)
    await store.open(HOME)
    expect(store.view.value).toEqual({ daysBefore: 3 })
    expect(store.loadError.value).toBeNull()
  })

  it("shows nothing and says why when the server is unreachable and the device has no copy", async () => {
    const store = createBillReminderStore(
      { read: unreachable, save: unreachable },
      memoryReads(),
    )
    await store.open(HOME)
    expect(store.view.value).toBeNull()
    expect(store.loadError.value).toBe(
      "Couldn't load the bill reminder. Check your connection and try again.",
    )
  })

  it("never shows one group's copy under another group", async () => {
    const device = memoryReads()
    await createBillReminderStore(server({ daysBefore: 3 }).dependencies, device).open(WORK)
    const store = createBillReminderStore({ read: unreachable, save: unreachable }, device)
    await store.open(HOME)
    expect(store.view.value).toBeNull()
  })

  it("saves exactly the group and the days, never a user", async () => {
    const api = server()
    const store = createBillReminderStore(api.dependencies)
    await store.open(HOME)
    store.openDialog()
    store.choose(3)
    expect(await store.save()).toEqual({ daysBefore: 3 })
    expect(api.saves).toEqual([{ groupId: HOME, daysBefore: 3 }])
    expect(Object.keys(api.saves[0] as object).sort()).toEqual(["daysBefore", "groupId"])
    expect(store.view.value).toEqual({ daysBefore: 3 })
    expect(store.dialog.value).toBeNull()
  })

  it("turns the reminder off by saving null", async () => {
    const api = server({ daysBefore: 7 })
    const store = createBillReminderStore(api.dependencies)
    await store.open(HOME)
    store.openDialog()
    store.choose(null)
    expect(await store.save()).toEqual({ daysBefore: null })
    expect(api.saves).toEqual([{ groupId: HOME, daysBefore: null }])
    expect(store.view.value).toEqual({ daysBefore: null })
  })

  it("starts the dialog on the current choice", async () => {
    const store = createBillReminderStore(server({ daysBefore: 1 }).dependencies)
    await store.open(HOME)
    store.openDialog()
    expect(store.dialog.value).toEqual({ choice: 1 })
  })

  it("does not open the dialog before the first read", () => {
    const store = createBillReminderStore(server().dependencies)
    store.openDialog()
    expect(store.dialog.value).toBeNull()
  })

  it("keeps the value and the dialog, and says why, when the save is refused", async () => {
    const store = createBillReminderStore({
      ...server({ daysBefore: 7 }).dependencies,
      save: () =>
        Promise.reject(
          new RealtimeRequestError("forbidden", "Not a member", { code: "FORBIDDEN" }),
        ),
    })
    await store.open(HOME)
    store.openDialog()
    store.choose(0)
    expect(await store.save()).toBeNull()
    expect(store.view.value).toEqual({ daysBefore: 7 })
    expect(store.dialog.value).not.toBeNull()
    expect(store.saveError.value).toBe("Not a member")
    expect(store.saving.value).toBe(false)
  })

  it("says the save failed when the server could not be reached", async () => {
    const store = createBillReminderStore({ ...server().dependencies, save: unreachable })
    await store.open(HOME)
    store.openDialog()
    store.choose(1)
    expect(await store.save()).toBeNull()
    expect(store.saveError.value).toBe("Couldn't save the bill reminder. Try again.")
  })

  it("refuses a saved answer that is not a choice, and keeps the value shown", async () => {
    const store = createBillReminderStore({
      ...server().dependencies,
      save: () => Promise.resolve({ daysBefore: 2 }),
    })
    await store.open(HOME)
    store.openDialog()
    store.choose(1)
    expect(await store.save()).toBeNull()
    expect(store.view.value).toEqual({ daysBefore: null })
    expect(store.saveError.value).not.toBeNull()
  })

  it("ignores a second save while the first is under way", async () => {
    const sent: unknown[] = []
    let finish: (value: unknown) => void = () => {}
    const store = createBillReminderStore({
      read: () => Promise.resolve({ daysBefore: null }),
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
    finish({ daysBefore: 3 })
    await first
    expect(sent).toHaveLength(1)
  })

  it("forgets the group, the value and the dialog on reset", async () => {
    const store: BillReminderStore = createBillReminderStore(server({ daysBefore: 3 }).dependencies)
    await store.open(HOME)
    store.openDialog()
    store.reset()
    expect(store.groupId.value).toBeNull()
    expect(store.view.value).toBeNull()
    expect(store.dialog.value).toBeNull()
  })
})
