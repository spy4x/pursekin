import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { RealtimeRequestError } from "@spy4x/realtime"
import type { HouseholdSettingsView } from "@domain/money"
import type { LocalReads } from "../modules.ts"
import {
  createHouseholdSettingsStore,
  type HouseholdSettingsDependencies,
} from "./household-settings.ts"
import { memoryReads } from "./memory-reads.ts"
import { READ_KEYS } from "./read-keys.ts"

const HOME = "019a5b0e-1af5-7f04-8ae4-b1ee5d111001"
const WORK = "019a5b0e-1af5-7f04-8ae4-b1ee5d111002"

/** The settings as the API sends them: dates are ISO strings. */
const settingsOf = (groupId: string, baseCurrency: string, version: number, aiReview = false) => ({
  groupId,
  baseCurrency,
  version,
  chosen: version > 0,
  aiReview,
  updatedAt: version > 0 ? "2026-11-06T16:02:00.000Z" : null,
})

const viewOf = (groupId: string, baseCurrency = "EUR", version = 0) => ({
  settings: settingsOf(groupId, baseCurrency, version),
  rates: [],
  ratedCurrencies: ["EUR", "USD"],
  coinPrices: [],
  aiAvailable: false,
  aiProvider: null,
})

/** A server holding one group's settings, which counts the saves it was sent. */
function server(
  start: ReturnType<typeof viewOf> & { aiProviderChanged?: boolean } = viewOf(HOME),
) {
  let current = start
  const saves: { baseCurrency: string; version: number }[] = []
  /** The AI review switch's saves, with the currency each one carried. */
  const aiSaves: { baseCurrency: string; version: number; aiReview: boolean }[] = []
  const dependencies: HouseholdSettingsDependencies = {
    read: () => Promise.resolve(current),
    update: (input) => {
      const { baseCurrency, version, aiReview } = input
      if (aiReview === undefined) saves.push({ baseCurrency, version })
      else aiSaves.push({ baseCurrency, version, aiReview })
      if (input.version !== current.settings.version) {
        return Promise.reject(
          new RealtimeRequestError("conflict", "Changed", {
            code: "VERSION_CONFLICT",
            current: current.settings,
          }),
        )
      }
      const settings = settingsOf(
        input.groupId,
        input.baseCurrency,
        input.version + 1,
        aiReview ?? current.settings.aiReview,
      )
      current = { ...current, settings }
      return Promise.resolve({ settings })
    },
  }
  return {
    dependencies,
    saves,
    aiSaves,
    /** Another member saves `baseCurrency`. */
    savedElsewhere(baseCurrency: string) {
      const { version, aiReview } = current.settings
      current = { ...current, settings: settingsOf(HOME, baseCurrency, version + 1, aiReview) }
    },
    /** Another member turns the AI review on or off. */
    switchedElsewhere(aiReview: boolean) {
      const { baseCurrency, version } = current.settings
      current = { ...current, settings: settingsOf(HOME, baseCurrency, version + 1, aiReview) }
    },
    /** The server refuses the next save with `cause`. */
    refuseNext(cause: Error) {
      const update = dependencies.update
      dependencies.update = () => {
        dependencies.update = update
        return Promise.reject(cause)
      }
    },
  }
}

describe("the household settings store", () => {
  it("reads the open group's settings, with the date as a Date", async () => {
    const store = createHouseholdSettingsStore(server(viewOf(HOME, "USD", 3)).dependencies)
    await store.open(HOME)
    expect(store.view.value?.settings.baseCurrency).toBe("USD")
    expect(store.view.value?.settings.updatedAt).toBeInstanceOf(Date)
    expect(store.loadError.value).toBeNull()
  })

  it("saves the chosen currency from the version it holds, and closes the dialog", async () => {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    store.openDialog()
    const saved = await store.save("USD")
    expect(saved?.baseCurrency).toBe("USD")
    expect(api.saves).toEqual([{ baseCurrency: "USD", version: 0 }])
    expect(store.view.value?.settings).toMatchObject({ baseCurrency: "USD", version: 1 })
    expect(store.dialog.value).toBeNull()
  })

  it("names another member's currency after a refused save, and saves over it on the next try", async () => {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    store.openDialog()
    api.savedElsewhere("GBP")
    expect(await store.save("USD")).toBeNull()
    expect(store.changedElsewhere.value).toBe("GBP")
    expect(store.dialog.value).not.toBeNull()
    expect(store.saveError.value).toBeNull()
    expect(await store.save("USD")).not.toBeNull()
    expect(api.saves).toEqual([
      { baseCurrency: "USD", version: 0 },
      { baseCurrency: "USD", version: 1 },
    ])
  })

  it("names another member's currency once a read brings it in while the dialog is open", async () => {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    store.openDialog()
    expect(store.changedElsewhere.value).toBeNull()
    api.savedElsewhere("GBP")
    await store.refresh()
    expect(store.changedElsewhere.value).toBe("GBP")
  })

  it("keeps the dialog open with the server's words when the save is refused", async () => {
    const store = createHouseholdSettingsStore({
      ...server().dependencies,
      update: () =>
        Promise.reject(
          new RealtimeRequestError("forbidden", "Your role in this group doesn't allow this.", {
            code: "ROLE_INSUFFICIENT",
          }),
        ),
    })
    await store.open(HOME)
    store.openDialog()
    expect(await store.save("USD")).toBeNull()
    expect(store.saveError.value).toBe("Your role in this group doesn't allow this.")
    expect(store.dialog.value).not.toBeNull()
    expect(store.saving.value).toBe(false)
  })

  it("says the save failed when the server could not be reached", async () => {
    const store = createHouseholdSettingsStore({
      ...server().dependencies,
      update: () => Promise.reject(new TypeError("Failed to fetch")),
    })
    await store.open(HOME)
    store.openDialog()
    expect(await store.save("USD")).toBeNull()
    expect(store.saveError.value).toBe("Couldn't save the main currency. Try again.")
  })

  it("keeps the last settings and says why when a read fails", async () => {
    let down = false
    const api = server()
    const store = createHouseholdSettingsStore({
      ...api.dependencies,
      read: (id) => down ? Promise.reject(new TypeError("offline")) : api.dependencies.read(id),
    })
    await store.open(HOME)
    down = true
    await store.refresh()
    expect(store.view.value?.settings.baseCurrency).toBe("EUR")
    expect(store.loadError.value).toBe(
      "Couldn't load the main currency. Check your connection and try again.",
    )
  })

  it("drops an answer for a group that is no longer open", async () => {
    const pending: ((value: unknown) => void)[] = []
    const store = createHouseholdSettingsStore({
      read: () => new Promise((resolve) => pending.push(resolve)),
      update: () => Promise.reject(new Error("unused")),
    })
    void store.open(HOME)
    const work = store.open(WORK)
    pending[1](viewOf(WORK, "JPY", 2))
    pending[0](viewOf(HOME, "USD", 1))
    await work
    expect(store.view.value?.settings.groupId).toBe(WORK)
    expect(store.view.value?.settings.baseCurrency).toBe("JPY")
  })

  it("refuses an answer that is not a settings view", async () => {
    const store = createHouseholdSettingsStore({
      read: () => Promise.resolve({ settings: { baseCurrency: 1 } }),
      update: () => Promise.reject(new Error("unused")),
    })
    await store.open(HOME)
    expect(store.view.value).toBeNull()
    expect(store.loadError.value).not.toBeNull()
  })
})

/** The settings view with one ECB rate and one coin price, each with its day. */
const priced = (groupId: string) => ({
  ...viewOf(groupId, "USD", 2),
  rates: [{ base: "EUR", quote: "USD", rate: "1.08", date: "2026-11-05", source: "ecb" }],
  coinPrices: [{ coin: "BTC", price: "91000.5", date: "2026-11-06" }],
})

const unreachable = () => Promise.reject(new TypeError("Failed to fetch"))

/** A store over `device` whose server answers with `read`. */
const storeOver = (device: LocalReads, read: () => Promise<unknown>) =>
  createHouseholdSettingsStore({ read, update: () => Promise.reject(new Error("unused")) }, device)

describe("the household settings store offline", () => {
  it("shows the server's answer online and keeps a copy on the device", async () => {
    const device = memoryReads(() => 1_000)
    const store = storeOver(device, () => Promise.resolve(priced(HOME)))
    await store.open(HOME)
    expect(store.view.value?.rates[0].rate).toBe("1.08")
    const copy = await device.copy<HouseholdSettingsView>(READ_KEYS.householdSettings(HOME))
    expect(copy?.value.coinPrices).toEqual([{ coin: "BTC", price: "91000.5", date: "2026-11-06" }])
  })

  it("shows the device's copy, rates and coin prices with their dates, with no error when the server is unreachable", async () => {
    const device = memoryReads(() => 1_000)
    await storeOver(device, () => Promise.resolve(priced(HOME))).open(HOME)
    const store = storeOver(device, unreachable)
    await store.open(HOME)
    expect(store.view.value?.settings.baseCurrency).toBe("USD")
    expect(store.view.value?.settings.updatedAt).toBeInstanceOf(Date)
    expect(store.view.value?.rates).toEqual([
      { base: "EUR", quote: "USD", rate: "1.08", date: "2026-11-05", source: "ecb" },
    ])
    expect(store.view.value?.coinPrices).toEqual([
      { coin: "BTC", price: "91000.5", date: "2026-11-06" },
    ])
    expect(store.loadError.value).toBeNull()
  })

  it("shows nothing and says why when the server is unreachable and the device has no copy", async () => {
    const store = storeOver(memoryReads(), unreachable)
    await store.open(HOME)
    expect(store.view.value).toBeNull()
    expect(store.loadError.value).not.toBeNull()
  })

  it("never shows one group's copy under another group", async () => {
    const device = memoryReads()
    await storeOver(device, () => Promise.resolve(priced(WORK))).open(WORK)
    const store = storeOver(device, unreachable)
    await store.open(HOME)
    expect(store.view.value).toBeNull()
    expect(store.loadError.value).not.toBeNull()
  })

  it("says the server refused the read, even with the device's copy painted first", async () => {
    const device = memoryReads()
    await storeOver(device, () => Promise.resolve(priced(HOME))).open(HOME)
    const store = storeOver(
      device,
      () => Promise.reject(new RealtimeRequestError("forbidden", "Not a member")),
    )
    await store.open(HOME)
    expect(store.loadError.value).toBe("Not a member")
  })

  it("keeps no copy of an answer that is not a settings view", async () => {
    const device = memoryReads()
    const store = storeOver(device, () => Promise.resolve({ settings: { baseCurrency: 1 } }))
    await store.open(HOME)
    expect(store.loadError.value).not.toBeNull()
    expect(await device.copy(READ_KEYS.householdSettings(HOME))).toBeUndefined()
  })
})

describe("the AI review switch", () => {
  it("saves the switch at once with the main currency and version the page holds", async () => {
    const api = server(viewOf(HOME, "USD", 2))
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    const saving = store.saveAiReview(true)
    expect(store.aiSaving.value).toBe(true)
    await saving
    expect(api.aiSaves).toEqual([{ baseCurrency: "USD", version: 2, aiReview: true }])
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.aiSaving.value).toBeNull()
    expect(store.aiError.value).toBeNull()
  })

  it("saves again at the new version when only the main currency changed meanwhile", async () => {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    api.savedElsewhere("GBP")
    await store.saveAiReview(true)
    expect(api.aiSaves).toEqual([
      { baseCurrency: "EUR", version: 0, aiReview: true },
      { baseCurrency: "GBP", version: 1, aiReview: true },
    ])
    expect(store.view.value?.settings).toMatchObject({ baseCurrency: "GBP", aiReview: true })
    expect(store.aiChangedElsewhere.value).toBeNull()
  })

  it("takes another member's switch over its own when the server refused the save", async () => {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    api.switchedElsewhere(true)
    await store.saveAiReview(false)
    expect(api.aiSaves.length).toBe(1)
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.aiChangedElsewhere.value).toBe(true)
  })

  it("says another member switched it when a read brings the change", async () => {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    api.savedElsewhere("GBP")
    await store.refresh()
    expect(store.aiChangedElsewhere.value).toBeNull()
    api.switchedElsewhere(true)
    await store.refresh()
    expect(store.aiChangedElsewhere.value).toBe(true)
  })

  it("keeps the switch as it was and says why when the save fails", async () => {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    api.refuseNext(new RealtimeRequestError("forbidden", "Not allowed"))
    await store.saveAiReview(true)
    expect(store.view.value?.settings.aiReview).toBe(false)
    expect(store.aiSaving.value).toBeNull()
    expect(store.aiError.value).toBe("Not allowed")
    api.refuseNext(new Error("socket closed"))
    await store.saveAiReview(true)
    expect(store.aiError.value).toBe("Couldn't save the AI review setting. Try again.")
  })

  it("forgets the switch's error and news on reset", async () => {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    api.refuseNext(new Error("socket closed"))
    await store.saveAiReview(true)
    store.reset()
    expect(store.aiError.value).toBeNull()
    expect(store.aiChangedElsewhere.value).toBeNull()
  })
})

/** Lets the store's pending promises run. */
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * Holds every read of `api` until the test answers it, with what the server holds at that moment
 * or with `value`.
 */
function holdReads(api: ReturnType<typeof server>) {
  const held: ((value?: unknown) => Promise<void>)[] = []
  const read = api.dependencies.read
  api.dependencies.read = (id) =>
    new Promise((resolve) =>
      held.push((value) => {
        resolve(value ?? read(id))
        return tick()
      })
    )
  return held
}

/** The server applies the next save at once; its answer reaches the page when the test says. */
function holdSave(api: ReturnType<typeof server>) {
  let release = () => {}
  const update = api.dependencies.update
  api.dependencies.update = (input) => {
    api.dependencies.update = update
    const answer = update(input)
    return new Promise((resolve) => release = () => resolve(answer))
  }
  return () => release()
}

describe("whose AI review switch it was", () => {
  /** A store whose first read the server confirmed: the switch off. */
  async function confirmedOff() {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    return { api, store }
  }

  /** A device that keeps a copy of the settings, with the switch off unless `aiReview`. */
  async function deviceWith(aiReview = false, device = memoryReads()) {
    const view = { ...viewOf(HOME), settings: settingsOf(HOME, "EUR", 0, aiReview) }
    await storeOver(device, () => Promise.resolve(view)).open(HOME)
    return device
  }

  it("says nothing when the first server answer differs from the device's copy", async () => {
    const api = server()
    const store = createHouseholdSettingsStore(api.dependencies, await deviceWith())
    const held = holdReads(api)
    const opened = store.open(HOME)
    await tick()
    expect(store.view.value?.settings.aiReview).toBe(false)
    api.switchedElsewhere(true)
    await held[0]()
    await opened
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.aiChangedElsewhere.value).toBeNull()
  })

  it("takes a server already at the pressed value, over a device copy, with no notice", async () => {
    const api = server()
    api.dependencies.read = unreachable
    const store = createHouseholdSettingsStore(api.dependencies, await deviceWith())
    await store.open(HOME)
    api.switchedElsewhere(true)
    await store.saveAiReview(true)
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.aiChangedElsewhere.value).toBeNull()
  })

  it("says another member switched it when a press runs into their change", async () => {
    const { api, store } = await confirmedOff()
    api.switchedElsewhere(true)
    await store.saveAiReview(true)
    expect(store.aiChangedElsewhere.value).toBe(true)
  })

  it("drops a read begun before a save that answers during it, and reads again", async () => {
    const { api, store } = await confirmedOff()
    const held = holdReads(api)
    void store.refresh()
    await tick()
    const release = holdSave(api)
    const saving = store.saveAiReview(true)
    await held[0]()
    expect(store.view.value?.settings.aiReview).toBe(false)
    release()
    await saving
    await tick()
    await held[1]()
    expect(held.length).toBe(2)
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.aiChangedElsewhere.value).toBeNull()
  })

  it("drops a read that answers during a save, and sees another member's change after it", async () => {
    const { api, store } = await confirmedOff()
    api.refuseNext(new Error("socket closed"))
    const update = api.dependencies.update
    let fail = () => {}
    api.dependencies.update = (input) =>
      new Promise((resolve) => fail = () => resolve(update(input)))
    const held = holdReads(api)
    const saving = store.saveAiReview(true)
    void store.refresh()
    await tick()
    api.switchedElsewhere(true)
    await held[0]()
    expect(store.aiChangedElsewhere.value).toBeNull()
    fail()
    await saving
    await tick()
    await held[1]()
    expect(held.length).toBe(2)
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.aiChangedElsewhere.value).toBe(true)
  })

  it("drops a read begun during a save that answers after it, and reads again", async () => {
    const { api, store } = await confirmedOff()
    const held = holdReads(api)
    const release = holdSave(api)
    const saving = store.saveAiReview(true)
    void store.refresh()
    await tick()
    release()
    await saving
    await held[0](viewOf(HOME))
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.aiChangedElsewhere.value).toBeNull()
    await held[1]()
    expect(held.length).toBe(2)
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.aiChangedElsewhere.value).toBeNull()
  })

  it("says nothing when a later read agrees with the person's own save", async () => {
    const { store } = await confirmedOff()
    await store.saveAiReview(true)
    await store.refresh()
    expect(store.aiChangedElsewhere.value).toBeNull()
  })

  it("says another member switched it off after the person's own save", async () => {
    const { api, store } = await confirmedOff()
    await store.saveAiReview(true)
    api.switchedElsewhere(false)
    await store.refresh()
    expect(store.aiChangedElsewhere.value).toBe(false)
  })

  it("says nothing when the device's copy answers with another value offline", async () => {
    const api = server()
    const device = memoryReads()
    const store = createHouseholdSettingsStore(api.dependencies, device)
    await store.open(HOME)
    await deviceWith(true, device)
    api.dependencies.read = unreachable
    await store.refresh()
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.aiChangedElsewhere.value).toBeNull()
  })

  it("leaves the next group alone when the group changes during a save", async () => {
    const { api, store } = await confirmedOff()
    const read = api.dependencies.read
    let workReads = 0
    api.dependencies.read = (id) => {
      if (id !== WORK) return read(id)
      workReads++
      return Promise.resolve(viewOf(WORK, "JPY", 2))
    }
    const release = holdSave(api)
    const saving = store.saveAiReview(true)
    await store.refresh()
    await store.open(WORK)
    release()
    await saving
    await tick()
    expect(workReads).toBe(1)
    expect(store.view.value?.settings).toMatchObject({ groupId: WORK, aiReview: false })
    expect(store.aiChangedElsewhere.value).toBeNull()
  })

  it("clears aiProviderChanged when turning the AI review back on", async () => {
    const api = server({ ...viewOf(HOME, "EUR", 2), aiProviderChanged: true })
    const store = createHouseholdSettingsStore(api.dependencies)
    await store.open(HOME)
    expect(store.view.value?.aiProviderChanged).toBe(true)
    await store.saveAiReview(true)
    expect(store.view.value?.settings.aiReview).toBe(true)
    expect(store.view.value?.aiProviderChanged).toBe(false)
  })
})
