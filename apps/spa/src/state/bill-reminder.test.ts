import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import { type BillReminderStore, createBillReminderStore } from "./bill-reminder.ts"
import { memoryReads } from "./memory-reads.ts"
import { READ_KEYS } from "./read-keys.ts"

const HOME = "019a5b0e-1af5-7f04-8ae4-b1ee5d111001"
const WORK = "019a5b0e-1af5-7f04-8ae4-b1ee5d111002"

/** A server holding one member's answer; it records every save it was sent. */
function server(start: unknown = { daysBefore: null, email: false }) {
  let answer = start
  const saves: unknown[] = []
  return {
    saves,
    dependencies: {
      read: () => Promise.resolve(answer),
      save(input: { groupId: string; daysBefore: 0 | 1 | 3 | 7 | null; email?: boolean }) {
        saves.push(input)
        const kept = (answer as { email?: boolean }).email ?? false
        answer = {
          daysBefore: input.daysBefore,
          email: input.daysBefore === null ? false : input.email ?? kept,
        }
        return Promise.resolve(answer)
      },
    },
  }
}

const unreachable = () => Promise.reject(new TypeError("Failed to fetch"))

describe("the bill reminder store", () => {
  for (const daysBefore of [null, 0, 1, 3, 7] as const) {
    it(`shows the answer ${daysBefore}`, async () => {
      const store = createBillReminderStore(server({ daysBefore, email: true }).dependencies)
      await store.open(HOME)
      expect(store.view.value).toEqual({ daysBefore, email: true })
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
    await createBillReminderStore(server({ daysBefore: 3, email: false }).dependencies, device)
      .open(HOME)
    await createBillReminderStore(server({ daysBefore: 2 }).dependencies, device).open(HOME)
    expect((await device.copy(READ_KEYS.billReminder(HOME)))?.value).toEqual({
      daysBefore: 3,
      email: false,
    })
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
    expect(store.view.value).toEqual({ daysBefore: 7, email: false })
  })

  it("paints the device's copy before the server answers, with no error when it is unreachable", async () => {
    const device = memoryReads()
    await createBillReminderStore(server({ daysBefore: 3 }).dependencies, device).open(HOME)
    const store = createBillReminderStore({ read: unreachable, save: unreachable }, device)
    await store.open(HOME)
    expect(store.view.value).toEqual({ daysBefore: 3, email: false })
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
    expect(await store.save()).toEqual({ daysBefore: 3, email: false })
    expect(api.saves).toEqual([{ groupId: HOME, daysBefore: 3 }])
    expect(Object.keys(api.saves[0] as object).sort()).toEqual(["daysBefore", "groupId"])
    expect(store.view.value).toEqual({ daysBefore: 3, email: false })
    expect(store.dialog.value).toBeNull()
  })

  it("turns the reminder off by saving null", async () => {
    const api = server({ daysBefore: 7 })
    const store = createBillReminderStore(api.dependencies)
    await store.open(HOME)
    store.openDialog()
    store.choose(null)
    expect(await store.save()).toEqual({ daysBefore: null, email: false })
    expect(api.saves).toEqual([{ groupId: HOME, daysBefore: null }])
    expect(store.view.value).toEqual({ daysBefore: null, email: false })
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
    expect(store.view.value).toEqual({ daysBefore: 7, email: false })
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
    expect(store.view.value).toEqual({ daysBefore: null, email: false })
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

  it("reads a device copy saved without email as email off", async () => {
    const entries = new Map([[READ_KEYS.billReminder(HOME), {
      value: { daysBefore: 3 },
      savedAt: 0,
    }]])
    const store = createBillReminderStore(
      { read: unreachable, save: unreachable },
      memoryReads(() => 0, entries),
    )
    await store.open(HOME)
    expect(store.view.value).toEqual({ daysBefore: 3, email: false })
  })

  it("ignores a device copy that is not a choice", async () => {
    const entries = new Map([[READ_KEYS.billReminder(HOME), {
      value: { daysBefore: 2 },
      savedAt: 0,
    }]])
    const store = createBillReminderStore(
      { read: unreachable, save: unreachable },
      memoryReads(() => 0, entries),
    )
    await store.open(HOME)
    expect(store.view.value).toBeNull()
    expect(store.loadError.value).not.toBeNull()
  })

  it("reads a server answer without email as email off", async () => {
    const store = createBillReminderStore(server({ daysBefore: 3 }).dependencies)
    await store.open(HOME)
    expect(store.view.value).toEqual({ daysBefore: 3, email: false })
    expect(store.loadError.value).toBeNull()
  })

  it("refuses an answer whose email is not a boolean", async () => {
    const store = createBillReminderStore(server({ daysBefore: 3, email: "yes" }).dependencies)
    await store.open(HOME)
    expect(store.view.value).toBeNull()
    expect(store.loadError.value).not.toBeNull()
  })

  it("keeps the stored email when the dialog saves: it sends no email key", async () => {
    const api = server({ daysBefore: 3, email: true })
    const store = createBillReminderStore(api.dependencies)
    await store.open(HOME)
    store.openDialog()
    store.choose(7)
    await store.save()
    expect(api.saves).toEqual([{ groupId: HOME, daysBefore: 7 }])
    expect(Object.keys(api.saves[0] as object)).not.toContain("email")
    expect(store.view.value).toEqual({ daysBefore: 7, email: true })
  })

  describe("setEmail", () => {
    it("saves the group, the days and email true", async () => {
      const api = server({ daysBefore: 3, email: false })
      const store = createBillReminderStore(api.dependencies)
      await store.open(HOME)
      await store.setEmail(true)
      expect(api.saves).toEqual([{ groupId: HOME, daysBefore: 3, email: true }])
      expect(store.view.value).toEqual({ daysBefore: 3, email: true })
      expect(store.emailSaving.value).toBe(false)
      expect(store.emailError.value).toBeNull()
    })

    it("saves email false when it is on", async () => {
      const api = server({ daysBefore: 3, email: true })
      const store = createBillReminderStore(api.dependencies)
      await store.open(HOME)
      await store.setEmail(false)
      expect(api.saves).toEqual([{ groupId: HOME, daysBefore: 3, email: false }])
      expect(store.view.value).toEqual({ daysBefore: 3, email: false })
    })

    it("sends nothing while reminders are off or before the first read", async () => {
      const api = server({ daysBefore: null, email: false })
      const store = createBillReminderStore(api.dependencies)
      await store.setEmail(true)
      await store.open(HOME)
      await store.setEmail(true)
      expect(api.saves).toEqual([])
    })

    it("ignores a second toggle while the first is under way", async () => {
      const sent: unknown[] = []
      let finish: (value: unknown) => void = () => {}
      const store = createBillReminderStore({
        read: () => Promise.resolve({ daysBefore: 3, email: false }),
        save: (input) => {
          sent.push(input)
          return new Promise((resolve) => (finish = resolve))
        },
      })
      await store.open(HOME)
      const first = store.setEmail(true)
      expect(store.emailSaving.value).toBe(true)
      await store.setEmail(false)
      finish({ daysBefore: 3, email: true })
      await first
      expect(sent).toHaveLength(1)
    })

    it("keeps the view and says why when the save fails", async () => {
      const store = createBillReminderStore({
        ...server({ daysBefore: 3, email: false }).dependencies,
        save: () =>
          Promise.reject(
            new RealtimeRequestError("forbidden", "Not a member", { code: "FORBIDDEN" }),
          ),
      })
      await store.open(HOME)
      await store.setEmail(true)
      expect(store.view.value).toEqual({ daysBefore: 3, email: false })
      expect(store.emailError.value).toBe("Not a member")
      expect(store.emailSaving.value).toBe(false)
      expect(store.saveError.value).toBeNull()
    })

    it("says the e-mail could not be saved when the server is unreachable", async () => {
      const store = createBillReminderStore({
        ...server({ daysBefore: 3, email: false }).dependencies,
        save: unreachable,
      })
      await store.open(HOME)
      await store.setEmail(true)
      expect(store.emailError.value).toBe("Couldn't save the e-mail setting. Try again.")
    })

    it("drops an answer that arrives after the group changed", async () => {
      let finish: (value: unknown) => void = () => {}
      const store = createBillReminderStore({
        read: () => Promise.resolve({ daysBefore: 3, email: false }),
        save: () => new Promise((resolve) => (finish = resolve)),
      })
      await store.open(HOME)
      const saving = store.setEmail(true)
      await store.open(WORK)
      finish({ daysBefore: 3, email: true })
      await saving
      expect(store.view.value).toEqual({ daysBefore: 3, email: false })
      expect(store.groupId.value).toBe(WORK)
    })

    it("clears its state on reset", async () => {
      const store = createBillReminderStore({
        ...server({ daysBefore: 3, email: false }).dependencies,
        save: unreachable,
      })
      await store.open(HOME)
      await store.setEmail(true)
      store.reset()
      expect(store.emailError.value).toBeNull()
      expect(store.emailSaving.value).toBe(false)
    })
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
