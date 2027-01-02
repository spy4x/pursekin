/**
 * The position editor wired to the real stores, in a browser DOM (happy-dom): what a Save, a
 * delete and a refusal do. The store's reads and writes are replaced so no network is read.
 */
import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { RealtimeRequestError } from "@spy4x/realtime"
import { isUuid } from "@spy4x/platform/universal/uuid"
import { AccountKind } from "@domain/accounts"
import { GroupRole } from "@domain/groups"
import { type AccountItem, accountsStore } from "../state/accounts.ts"
import { groupsStore } from "../state/groups.ts"
import { type PositionItem, positionsStore } from "../state/positions.ts"
import { selectionStore } from "../state/selection.ts"
import { toasts } from "../state/toasts.ts"
import { PositionEditorView } from "./PositionEditorView.tsx"

const window = new Window({ url: "http://app.localhost/accounts" })
const NAMES = ["document", "location", "history", "getComputedStyle", "FormData", "window"] as const
const own = Object.fromEntries(
  NAMES.map((name) => [name, (globalThis as Record<string, unknown>)[name]]),
)

beforeAll(() => {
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

const groupId = "019a0000-0000-7000-8000-0000000000f0"
const accountId = "019a0000-0000-7000-8000-0000000000f1"
const broker: AccountItem = {
  id: accountId,
  groupId,
  name: "Broker",
  kind: AccountKind.INVESTMENT,
  currency: "EUR",
  startingBalance: 0,
  balance: 0,
  archivedAt: null,
  isDefault: false,
  version: 1,
  changeSequence: "1",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  deletedAt: null,
}
const vwrl: PositionItem = {
  id: "019a0000-0000-7000-8000-0000000000f2",
  groupId,
  accountId,
  ticker: "VWRL",
  exchange: "LSE",
  quantity: "12.5",
  currency: "USD",
  averageCost: 10_050,
  version: 1,
  changeSequence: "1",
  createdByUserId: 1,
  updatedByUserId: 1,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  deletedAt: null,
}
/** The same position after another member changed its quantity. */
const theirs: PositionItem = { ...vwrl, quantity: "20", version: 2, changeSequence: "2" }

const real = {
  open: positionsStore.open,
  refresh: positionsStore.refresh,
  create: positionsStore.create,
  update: positionsStore.update,
  delete: positionsStore.delete,
  accountsOpen: accountsStore.open,
}
let root: HTMLElement | null = null

function setRole(role: GroupRole): void {
  groupsStore.groups.value = [{
    id: groupId,
    name: "Home",
    role,
    authorizationRevision: "1",
    changeSequence: "1",
    updatedAt: "2026-11-01T00:00:00.000Z",
  }]
}

beforeEach(() => {
  setRole(GroupRole.OWNER)
  groupsStore.loading.value = false
  selectionStore.groupId.value = groupId
  positionsStore.groupId.value = groupId
  positionsStore.accountId.value = accountId
  positionsStore.positions.value = [vwrl]
  accountsStore.accounts.value = [broker]
  positionsStore.open = () => Promise.resolve()
  accountsStore.open = () => Promise.resolve()
  window.history.replaceState(null, ``, `/accounts/${accountId}/positions/${vwrl.id}`)
})

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  root?.remove()
  root = null
  Object.assign(positionsStore, {
    open: real.open,
    refresh: real.refresh,
    create: real.create,
    update: real.update,
    delete: real.delete,
  })
  accountsStore.open = real.accountsOpen
  positionsStore.reset()
  accountsStore.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  toasts.clear()
})

async function mount(positionId: string | null): Promise<void> {
  root = window.document.createElement("div") as unknown as HTMLElement
  window.document.body.appendChild(root as never)
  await act(() =>
    render(<PositionEditorView accountId={accountId} positionId={positionId} />, root!)
  )
}

function input(name: string): HTMLInputElement {
  const found = root!.querySelector<HTMLInputElement>(`[data-e2e=position-${name}]`)
  if (!found) throw new Error(`the page shows no ${name} field`)
  return found
}

async function typeInto(name: string, value: string): Promise<void> {
  await act(() => {
    input(name).value = value
    input(name).dispatchEvent(new window.Event("input", { bubbles: true }) as never)
  })
}

async function submit(): Promise<void> {
  const form = root!.querySelector("form")
  if (!form) throw new Error("the page shows no form")
  await act(async () => {
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }) as never)
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

describe("PositionEditorView", () => {
  it("adds a position in the account's currency, goes back to the account and says so", async () => {
    const sent: unknown[] = []
    positionsStore.create = (input) => {
      sent.push(input)
      return Promise.resolve({ ...vwrl, ...input } as never)
    }
    window.history.replaceState(null, ``, `/accounts/${accountId}/positions/new`)
    await mount(null)
    await typeInto("ticker", "aapl")
    await typeInto("quantity", "3")
    await submit()

    expect(sent).toEqual([{
      id: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      ),
      ticker: "AAPL",
      exchange: null,
      quantity: "3",
      currency: "EUR",
      averageCost: null,
      groupId,
      accountId,
    }])
    expect(window.location.pathname).toBe(`/accounts/${accountId}`)
    expect(toasts.list.value.map((toast) => toast.dataE2E)).toEqual(["position-created"])
  })

  it("saves a change at the version it saw, without the account id", async () => {
    const sent: unknown[] = []
    positionsStore.update = (position, fields) => {
      sent.push({ version: position.version, fields })
      return Promise.resolve({ ...position, ...fields } as never)
    }
    await mount(vwrl.id)
    await typeInto("quantity", "13")
    await submit()

    expect(sent).toEqual([{
      version: 1,
      fields: {
        ticker: "VWRL",
        exchange: "LSE",
        quantity: "13",
        currency: "USD",
        averageCost: 10_050,
      },
    }])
    expect(toasts.list.value.map((toast) => toast.dataE2E)).toEqual(["position-saved"])
  })

  it("shows the other member's position and no Save after a save refused as a conflict", async () => {
    positionsStore.update = () =>
      Promise.reject(new RealtimeRequestError(`conflict`, `Refused`, { code: `VERSION_CONFLICT` }))
    positionsStore.refresh = () => {
      positionsStore.positions.value = [theirs]
      return Promise.resolve()
    }
    await mount(vwrl.id)
    await typeInto("quantity", "13")
    await submit()

    expect(input("quantity").value).toBe("20")
    expect(root!.querySelector("[data-e2e=position-save]")).toBe(null)
    expect(root!.querySelector("[role=alert]")?.textContent).toContain("Someone else changed")
  })

  it("shows a refused quantity under its field and keeps what was typed", async () => {
    positionsStore.update = () =>
      Promise.reject(
        Object.assign(new RealtimeRequestError(`bad_request`, `Refused`, {}), {
          fields: { quantity: { code: `narrow` } },
        }),
      )
    await mount(vwrl.id)
    await typeInto("quantity", "abc")
    await submit()

    expect(input("quantity").value).toBe("abc")
    expect(input("quantity").getAttribute("aria-invalid")).toBe("true")
    expect(window.location.pathname).toBe(`/accounts/${accountId}/positions/${vwrl.id}`)
  })

  it("deletes after a confirm, goes back to the account and says so", async () => {
    const deleted: number[] = []
    positionsStore.delete = (position) => {
      deleted.push(position.version)
      return Promise.resolve(position as never)
    }
    await mount(vwrl.id)
    const click = (selector: string) =>
      act(() => {
        root!.querySelector<HTMLElement>(selector)!.dispatchEvent(
          new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }) as never,
        )
      })
    await click("[data-e2e=position-editor-menu]")
    await click("[data-e2e=position-delete]")
    await click("[data-e2e=position-delete-confirm]")

    expect(deleted).toEqual([1])
    expect(window.location.pathname).toBe(`/accounts/${accountId}`)
    expect(toasts.list.value.map((toast) => toast.dataE2E)).toEqual(["position-deleted"])
  })

  it("shows a viewer the position read-only, with no Save and no menu", async () => {
    setRole(GroupRole.VIEWER)
    await mount(vwrl.id)

    expect(input("ticker").value).toBe("VWRL")
    expect(root!.querySelector("[data-e2e=position-editor]")?.closest("fieldset")?.disabled).toBe(
      true,
    )
    expect(root!.querySelector("[data-e2e=position-save]")).toBe(null)
    expect(root!.querySelector("[data-e2e=position-editor-menu]")).toBe(null)
  })

  it("says the account is not found on the new-position page of an unknown account", async () => {
    accountsStore.accounts.value = []
    accountsStore.groupId.value = groupId
    await mount(null)

    expect(root!.querySelector("[data-e2e=position-not-found]")?.textContent).toContain(
      "Account not found",
    )
    expect(root!.querySelector("[data-e2e=position-loading]")).toBe(null)
  })

  it("shows loading, not not-found, on the new-position page while the accounts are read", async () => {
    accountsStore.accounts.value = []
    accountsStore.groupId.value = groupId
    accountsStore.loading.value = true
    await mount(null)

    expect(root!.querySelector("[data-e2e=position-not-found]")).toBe(null)
  })

  it("does not claim the account is missing when the accounts could not be read", async () => {
    accountsStore.accounts.value = []
    accountsStore.groupId.value = groupId
    accountsStore.listError.value = "Could not load"
    await mount(null)

    expect(root!.querySelector("[data-e2e=position-not-found]") === null).toBe(true)
  })

  it("titles a saved position with its ticker, also for a viewer, and Back with the account", async () => {
    setRole(GroupRole.VIEWER)
    await mount(vwrl.id)

    expect(root!.querySelector("[data-e2e=position-editor-title]")?.textContent).toBe("VWRL")
    expect(root!.querySelector("[data-e2e=page-back]")?.getAttribute("aria-label")).toBe(
      broker.name,
    )
  })

  it("says the position is not found when the account has no such position", async () => {
    positionsStore.positions.value = []
    await mount(vwrl.id)

    expect(root!.querySelector("[data-e2e=position-not-found]")).not.toBe(null)
  })

  it("sends the loaded version on save and delete after the store bumps it in the background", async () => {
    const updated: number[] = []
    const deleted: number[] = []
    positionsStore.update = (position, fields) => {
      updated.push(position.version)
      return Promise.resolve({ ...position, ...fields })
    }
    positionsStore.delete = (position) => {
      deleted.push(position.version)
      return Promise.resolve()
    }
    await mount(vwrl.id)
    await act(() => {
      positionsStore.positions.value = [theirs]
    })
    await typeInto("quantity", "13")
    await submit()
    expect(updated).toEqual([1])

    const click = (selector: string) =>
      act(() => {
        root!.querySelector<HTMLElement>(selector)!.dispatchEvent(
          new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }) as never,
        )
      })
    await click("[data-e2e=position-editor-menu]")
    await click("[data-e2e=position-delete]")
    await click("[data-e2e=position-delete-confirm]")
    expect(deleted).toEqual([1])
  })

  it("sends v2 when saving an edit on top of a conflict refill", async () => {
    const versions: number[] = []
    positionsStore.update = (position, fields) => {
      versions.push(position.version)
      if (versions.length === 1) {
        return Promise.reject(
          new RealtimeRequestError(`conflict`, `Refused`, { code: `VERSION_CONFLICT` }),
        )
      }
      return Promise.resolve({ ...position, ...fields, version: 3 })
    }
    positionsStore.refresh = () => {
      positionsStore.positions.value = [theirs]
      return Promise.resolve()
    }
    await mount(vwrl.id)
    await typeInto("quantity", "13")
    await submit()
    expect(input("quantity").value).toBe("20")

    await typeInto("quantity", "21")
    await submit()
    expect(versions).toEqual([1, 2])
  })

  it("reuses the same UUID v7 id when retrying a failed new position save", async () => {
    const ids: string[] = []
    positionsStore.create = (input) => {
      ids.push(input.id ?? "")
      if (ids.length === 1) return Promise.reject(new Error("lost answer"))
      return Promise.resolve({ ...vwrl, ...input, id: input.id ?? "x" })
    }
    window.history.replaceState(null, ``, `/accounts/${accountId}/positions/new`)
    await mount(null)
    await typeInto("ticker", "AAPL")
    await typeInto("quantity", "3")
    await submit()
    await submit()

    expect(ids).toHaveLength(2)
    expect(isUuid(ids[0], 7)).toBe(true)
    expect(ids[1]).toBe(ids[0])
  })

  it("resets form and draftId when accountId changes on a new position", async () => {
    const sent: { accountId: string; currency: string; id?: string }[] = []
    positionsStore.create = (input) => {
      sent.push({ accountId: input.accountId, currency: input.currency, id: input.id })
      if (sent.length === 1) return Promise.reject(new Error("lost answer"))
      return Promise.resolve({ ...vwrl, ...input, id: input.id ?? "x" })
    }
    const otherAccountId = "019a0000-0000-7000-8000-0000000000f9"
    accountsStore.accounts.value = [
      broker,
      { ...broker, id: otherAccountId, name: "US Broker", currency: "USD" },
    ]
    window.history.replaceState(null, ``, `/accounts/${accountId}/positions/new`)
    await mount(null)
    await typeInto("ticker", "AAPL")
    await typeInto("quantity", "3")
    await submit()

    await act(() => {
      positionsStore.accountId.value = otherAccountId
      render(<PositionEditorView accountId={otherAccountId} positionId={null} />, root!)
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(input("ticker").value).toBe("")
    await typeInto("ticker", "MSFT")
    await typeInto("quantity", "2")
    await submit()

    expect(sent).toHaveLength(2)
    expect(sent[0]).toMatchObject({ accountId, currency: "EUR" })
    expect(sent[1]).toMatchObject({ accountId: otherAccountId, currency: "USD" })
    expect(isUuid(sent[1].id, 7)).toBe(true)
    expect(sent[1].id).not.toBe(sent[0].id)
  })
})
