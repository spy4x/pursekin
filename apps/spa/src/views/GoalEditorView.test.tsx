/**
 * The goal editor wired to the real stores, in a browser DOM (happy-dom): what the form shows
 * after the server refuses a save. The store's reads and writes are replaced so no network is read.
 */
import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { RealtimeRequestError } from "@spy4x/realtime"
import { GroupRole } from "@domain/groups"
import { accountsStore } from "../state/accounts.ts"
import { type GoalItem, goalsStore } from "../state/goals.ts"
import { groupsStore } from "../state/groups.ts"
import { selectionStore } from "../state/selection.ts"
import { toasts } from "../state/toasts.ts"
import { GoalEditorView } from "./GoalEditorView.tsx"

const window = new Window({ url: "http://app.localhost/goals" })
const NAMES = ["document", "location", "history", "getComputedStyle", "FormData", "window"] as const
const own = Object.fromEntries(
  NAMES.map((name) => [name, (globalThis as Record<string, unknown>)[name]]),
)

beforeAll(() => {
  // Preact draws into `document`, the router reads `location` and `history`, a dropdown reads the
  // page's style and the form is read with the DOM's own FormData.
  Object.assign(globalThis, {
    document: window.document,
    location: window.location,
    history: window.history,
    getComputedStyle: window.getComputedStyle.bind(window),
    FormData: window.FormData,
    window,
  })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

const groupId = "019a0000-0000-7000-8000-0000000000e0"
const trip: GoalItem = {
  id: "019a0000-0000-7000-8000-0000000000e1",
  groupId,
  name: "Trip",
  targetAmount: 100_000,
  savedAmount: 25_000,
  currency: "EUR",
  targetDate: null,
  version: 1,
  changeSequence: "1",
  createdByUserId: 1,
  updatedByUserId: 1,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  deletedAt: null,
}
/** The same goal after another member renamed it. */
const theirs: GoalItem = { ...trip, name: "Trip to Japan", version: 2, changeSequence: "2" }

const real = {
  open: goalsStore.open,
  refresh: goalsStore.refresh,
  update: goalsStore.update,
  accountsOpen: accountsStore.open,
}
let root: HTMLElement | null = null

beforeEach(() => {
  groupsStore.groups.value = [{
    id: groupId,
    name: "Home",
    role: GroupRole.OWNER,
    authorizationRevision: "1",
    changeSequence: "1",
    updatedAt: "2026-11-01T00:00:00.000Z",
  }]
  groupsStore.loading.value = false
  selectionStore.groupId.value = groupId
  goalsStore.groupId.value = groupId
  goalsStore.goals.value = [trip]
  goalsStore.open = () => Promise.resolve()
  accountsStore.open = () => Promise.resolve()
})

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  root?.remove()
  root = null
  Object.assign(goalsStore, { open: real.open, refresh: real.refresh, update: real.update })
  accountsStore.open = real.accountsOpen
  goalsStore.reset()
  accountsStore.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  toasts.clear()
})

async function mount(goalId: string): Promise<void> {
  root = window.document.createElement("div") as unknown as HTMLElement
  window.document.body.appendChild(root as never)
  await act(() => render(<GoalEditorView goalId={goalId} />, root!))
}

function nameInput(): HTMLInputElement {
  const input = root!.querySelector<HTMLInputElement>("[data-e2e=goal-name]")
  if (!input) throw new Error("the page shows no name field")
  return input
}

describe("GoalEditorView", () => {
  it("shows the other member's goal and no Save after a save refused as a conflict", async () => {
    goalsStore.update = () =>
      Promise.reject(new RealtimeRequestError(`conflict`, `Refused`, { code: `VERSION_CONFLICT` }))
    goalsStore.refresh = () => {
      goalsStore.goals.value = [theirs]
      return Promise.resolve()
    }
    await mount(trip.id)
    await act(() => {
      nameInput().value = "My trip"
      nameInput().dispatchEvent(new window.Event("input", { bubbles: true }) as never)
    })
    const form = root!.querySelector("form")
    if (!form) throw new Error("the page shows no form")
    await act(async () => {
      form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }) as never)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(nameInput().value).toBe("Trip to Japan")
    expect(root!.querySelector("[data-e2e=goal-save]")).toBe(null)
  })
})
