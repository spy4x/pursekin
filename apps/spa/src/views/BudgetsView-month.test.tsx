/**
 * The Budgets page over the end of a month: it follows the household's current month when that is
 * the month on screen, and stays on a month the person chose.
 */
import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { GroupRole } from "@domain/groups"
import { billingStore } from "../state/billing.ts"
import { budgetMethodStore } from "../state/budget-method.ts"
import { budgetsStore } from "../state/budgets.ts"
import { categoriesStore } from "../state/categories.ts"
import { groupsStore } from "../state/groups.ts"
import { selectionStore } from "../state/selection.ts"
import { BudgetsView } from "./BudgetsView.tsx"

const window = new Window({ url: "http://app.localhost/budgets" })
const { document, location, history } = window
const globals = { window, document, location, history }
const original = Object.fromEntries(
  Object.keys(globals).map((key) => [key, Reflect.get(globalThis, key)]),
)
const root = document.createElement("div") as unknown as HTMLElement
const groupId = "home"
const opens = [budgetsStore, categoriesStore, budgetMethodStore].map((store) => {
  const open = store.open
  return () => {
    store.open = open
  }
})
const load = billingStore.load
let time: FakeTime

beforeEach(() => {
  Object.assign(globalThis, globals)
  time = new FakeTime("2026-11-30T23:30:00Z")
  budgetsStore.open = (group, month) => {
    budgetsStore.groupId.value = group
    budgetsStore.month.value = month
    return Promise.resolve()
  }
  categoriesStore.open = budgetMethodStore.open = () => Promise.resolve()
  billingStore.load = () => Promise.resolve()
  selectionStore.groupId.value = groupId
  groupsStore.groups.value = [{
    id: groupId,
    name: "Home",
    role: GroupRole.OWNER,
    authorizationRevision: "1",
    changeSequence: "1",
    updatedAt: "2026-11-01T00:00:00.000Z",
  }]
})

afterEach(async () => {
  await leave()
  time.restore()
  for (const reset of opens) reset()
  billingStore.load = load
  budgetsStore.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  Object.assign(globalThis, original)
})
afterAll(() => window.happyDOM.close())

const show = () => act(() => render(<BudgetsView />, root))
const leave = () => act(() => render(null, root))
const choose = (month: string) => act(() => void budgetsStore.open(groupId, month))
const past = () => root.querySelector("[data-e2e=budgets-past]") !== null

describe("Budgets over the end of a month", () => {
  it("moves an open page to the new month when the day changes", async () => {
    await show()
    expect(budgetsStore.month.value).toBe("2026-11")
    await act(() => time.tick(31 * 60 * 1000))
    expect([budgetsStore.month.value, past()]).toEqual(["2026-12", false])
  })

  it("moves to the new month when the page becomes visible again", async () => {
    await show()
    // A suspended app runs no timers, so the page's own are dropped with this clock.
    time.restore()
    time = new FakeTime("2026-12-01T08:00:00Z")
    await act(() => void document.dispatchEvent(new window.Event("visibilitychange")))
    expect(budgetsStore.month.value).toBe("2026-12")
  })

  it("opens on the new month when it was left on the month that has ended", async () => {
    await show()
    await leave()
    time.tick(60 * 60 * 1000)
    await show()
    expect(budgetsStore.month.value).toBe("2026-12")
  })

  it("stays on a month the person chose, open or opened again", async () => {
    await show()
    await choose("2026-10")
    await act(() => time.tick(60 * 60 * 1000))
    expect(budgetsStore.month.value).toBe("2026-10")
    await leave()
    await show()
    expect(budgetsStore.month.value).toBe("2026-10")
  })

  it("marks the ended month as past when the person goes back to it", async () => {
    await show()
    await act(() => time.tick(60 * 60 * 1000))
    await choose("2026-11")
    expect(past()).toBe(true)
    await act(() => time.tick(60 * 60 * 1000))
    expect(budgetsStore.month.value).toBe("2026-11")
  })

  it("waits for an open dialog to close before it moves to the new month", async () => {
    await show()
    await act(() => {
      budgetsStore.assignForm.value = {
        categoryId: null,
        amount: 500,
        base: 0,
        conflict: false,
        categoryError: null,
        error: null,
        plan: null,
      }
    })
    await act(() => time.tick(60 * 60 * 1000))
    expect([budgetsStore.month.value, past()]).toEqual(["2026-11", false])
    await act(() => budgetsStore.closeAssign())
    await act(() => time.tick(60 * 1000))
    expect(budgetsStore.month.value).toBe("2026-12")
  })

  it("opens the month a link names, even the month that has ended", async () => {
    await show()
    await leave()
    time.tick(60 * 60 * 1000)
    history.replaceState(null, "", "/budgets?month=2026-11")
    await show()
    expect([budgetsStore.month.value, location.search]).toEqual(["2026-11", ""])
  })
})
