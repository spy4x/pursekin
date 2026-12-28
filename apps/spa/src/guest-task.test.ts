import { expect } from "@std/expect"
import { afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import type { OverviewWidgetLoad } from "@ui/overview/overview-screen.tsx"
import { guestTask } from "./guest-task.ts"
import { guestBannerTask } from "./state/guest.ts"
import { overviewStore } from "./state/overview.ts"
import { selectionStore } from "./state/selection.ts"

const GROUP = "0190-group"
const TASK = { href: "/recurring", message: "GuestScreens.demoTask" }

describe("the demo guest's task", () => {
  const items = new Map<string, string>()
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  } as Storage
  const on = (path: string) => guestBannerTask(guestTask, 7, path, storage)
  const showLoads = (loads: Record<string, OverviewWidgetLoad>) => overviewStore.loads.value = loads

  beforeEach(() => {
    selectionStore.groupId.value = GROUP
    const request = { groupId: GROUP, range: { from: "2027-01-01", to: "2027-01-31" } }
    overviewStore.open({ ...request, timeZone: "UTC" }, [])
    showLoads({ balance: { status: "ready", data: {}, savedAt: null }, bills: { status: "error" } })
  })

  afterEach(() => {
    items.clear()
    overviewStore.reset()
    selectionStore.groupId.value = null
  })

  it("points at the repeating entries once the selected group's overview has loaded", () => {
    expect(on("/overview")).toEqual(TASK)
  })

  it("waits while the loaded overview is another group's", () => {
    selectionStore.groupId.value = "0190-other"
    expect(on("/overview")).toBeNull()
  })

  it("waits while no part of the overview has loaded", () => {
    showLoads({ balance: { status: "loading" }, bills: { status: "error" } })
    expect(on("/overview")).toBeNull()
  })

  it("is not done by the page that writes a new repeating entry", () => {
    on("/recurring/new")
    expect(on("/overview")).toEqual(TASK)
  })

  it("is gone on the repeating entries' page and stays gone after it", () => {
    expect(on("/recurring")).toBeNull()
    expect(on("/overview")).toBeNull()
  })
})
