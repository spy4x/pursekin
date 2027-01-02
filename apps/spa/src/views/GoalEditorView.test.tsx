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
import { isUuid } from "@spy4x/platform/universal/uuid"
import { GroupRole } from "@domain/groups"
import { accountsStore } from "../state/accounts.ts"
import { type GoalItem, goalsStore } from "../state/goals.ts"
import { groupsStore } from "../state/groups.ts"
import { householdSettingsStore } from "../state/household-settings.ts"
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
  create: goalsStore.create,
  update: goalsStore.update,
  delete: goalsStore.delete,
  accountsOpen: accountsStore.open,
  settingsOpen: householdSettingsStore.open,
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
  householdSettingsStore.open = () => Promise.resolve()
})

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  root?.remove()
  root = null
  Object.assign(goalsStore, {
    open: real.open,
    refresh: real.refresh,
    create: real.create,
    update: real.update,
    delete: real.delete,
  })
  accountsStore.open = real.accountsOpen
  householdSettingsStore.open = real.settingsOpen
  householdSettingsStore.reset()
  goalsStore.reset()
  accountsStore.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  toasts.clear()
})

async function mount(goalId: string | null): Promise<void> {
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

  it("sends v2 when saving an edit on top of a conflict refill", async () => {
    const versions: number[] = []
    goalsStore.update = (goal, fields) => {
      versions.push(goal.version)
      if (versions.length === 1) {
        return Promise.reject(
          new RealtimeRequestError(`conflict`, `Refused`, { code: `VERSION_CONFLICT` }),
        )
      }
      return Promise.resolve({ ...goal, ...fields, version: 3 })
    }
    goalsStore.refresh = () => {
      goalsStore.goals.value = [theirs]
      return Promise.resolve()
    }
    await mount(trip.id)
    await act(() => {
      nameInput().value = "My trip"
      nameInput().dispatchEvent(new window.Event("input", { bubbles: true }) as never)
    })
    const submit = async () => {
      const form = root!.querySelector("form")!
      await act(async () => {
        form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }) as never)
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
    }
    await submit()
    expect(nameInput().value).toBe("Trip to Japan")
    await act(() => {
      nameInput().value = "Trip to Kyoto"
      nameInput().dispatchEvent(new window.Event("input", { bubbles: true }) as never)
    })
    await submit()
    expect(versions).toEqual([1, 2])
  })

  it("sends the loaded version on save and delete after the store bumps it in the background", async () => {
    const updated: number[] = []
    const deleted: number[] = []
    goalsStore.update = (goal, fields) => {
      updated.push(goal.version)
      return Promise.resolve({ ...goal, ...fields })
    }
    goalsStore.delete = (goal) => {
      deleted.push(goal.version)
      return Promise.resolve()
    }
    await mount(trip.id)
    await act(() => {
      goalsStore.goals.value = [theirs]
    })
    await act(() => {
      nameInput().value = "My trip"
      nameInput().dispatchEvent(new window.Event("input", { bubbles: true }) as never)
    })
    await act(async () => {
      root!.querySelector("form")!.dispatchEvent(
        new window.Event("submit", { bubbles: true, cancelable: true }) as never,
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(updated).toEqual([1])

    const click = (selector: string) =>
      act(() => {
        root!.querySelector<HTMLElement>(selector)!.dispatchEvent(
          new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }) as never,
        )
      })
    await click("[data-e2e=goal-editor-menu]")
    await click("[data-e2e=goal-delete]")
    await click("[data-e2e=goal-delete-confirm]")
    expect(deleted).toEqual([1])
  })

  it("reuses the same UUID v7 id when retrying a failed new goal save", async () => {
    const ids: string[] = []
    goalsStore.create = (input) => {
      ids.push(input.id ?? "")
      if (ids.length === 1) return Promise.reject(new Error("lost answer"))
      return Promise.resolve({ ...trip, ...input, id: input.id ?? "x" })
    }
    householdSettingsStore.groupId.value = groupId
    householdSettingsStore.view.value = {
      settings: { baseCurrency: "EUR" },
    } as never
    await mount(null)
    await act(() => {
      nameInput().value = "Laptop"
      nameInput().dispatchEvent(new window.Event("input", { bubbles: true }) as never)
      const target = root!.querySelector<HTMLInputElement>("#goal-target")!
      target.value = "1000"
      target.dispatchEvent(new window.Event("input", { bubbles: true }) as never)
    })
    const submit = async () => {
      await act(async () => {
        root!.querySelector("form")!.dispatchEvent(
          new window.Event("submit", { bubbles: true, cancelable: true }) as never,
        )
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
    }
    await submit()
    await submit()

    expect(ids).toHaveLength(2)
    expect(isUuid(ids[0], 7)).toBe(true)
    expect(ids[1]).toBe(ids[0])
  })

  it("resets currency and draftId when switching a new goal from a EUR to a USD household", async () => {
    const sent: { groupId: string; currency: string; id?: string }[] = []
    goalsStore.create = (input) => {
      sent.push({ groupId: input.groupId, currency: input.currency, id: input.id })
      if (sent.length === 1) return Promise.reject(new Error("lost answer"))
      return Promise.resolve({ ...trip, ...input, id: input.id ?? "x" })
    }
    householdSettingsStore.groupId.value = groupId
    householdSettingsStore.view.value = {
      settings: { baseCurrency: "EUR" },
    } as never
    await mount(null)
    await act(() => {
      nameInput().value = "Laptop"
      nameInput().dispatchEvent(new window.Event("input", { bubbles: true }) as never)
      const target = root!.querySelector<HTMLInputElement>("#goal-target")!
      target.value = "1000"
      target.dispatchEvent(new window.Event("input", { bubbles: true }) as never)
    })
    const submit = async () => {
      await act(async () => {
        root!.querySelector("form")!.dispatchEvent(
          new window.Event("submit", { bubbles: true, cancelable: true }) as never,
        )
        await new Promise((resolve) => setTimeout(resolve, 0))
      })
    }
    await submit()

    const usdGroup = "019a0000-0000-7000-8000-0000000000e9"
    await act(() => {
      groupsStore.groups.value = [
        ...groupsStore.groups.value,
        {
          id: usdGroup,
          name: "US Home",
          role: GroupRole.OWNER,
          authorizationRevision: "1",
          changeSequence: "1",
          updatedAt: "2026-11-01T00:00:00.000Z",
        },
      ]
      householdSettingsStore.groupId.value = usdGroup
      householdSettingsStore.view.value = {
        settings: { baseCurrency: "USD" },
      } as never
      goalsStore.groupId.value = usdGroup
      selectionStore.groupId.value = usdGroup
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(nameInput().value).toBe("")
    await act(() => {
      nameInput().value = "US Laptop"
      nameInput().dispatchEvent(new window.Event("input", { bubbles: true }) as never)
      const target = root!.querySelector<HTMLInputElement>("#goal-target")!
      target.value = "1000"
      target.dispatchEvent(new window.Event("input", { bubbles: true }) as never)
    })
    await submit()

    expect(sent).toHaveLength(2)
    expect(sent[0]).toMatchObject({ groupId, currency: "EUR" })
    expect(sent[1]).toMatchObject({ groupId: usdGroup, currency: "USD" })
    expect(isUuid(sent[1].id, 7)).toBe(true)
    expect(sent[1].id).not.toBe(sent[0].id)
  })
})
