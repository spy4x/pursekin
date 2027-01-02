/**
 * The account editor wired to the real stores, in a browser DOM (happy-dom): what a Save shows
 * afterwards. The store's `save` is replaced for each test so no network is read.
 */
import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { AccountKind } from "@domain/accounts"
import { GroupRole } from "@domain/groups"
import { ACCOUNT_MESSAGES, type AccountItem, accountsStore } from "../state/accounts.ts"
import { groupsStore } from "../state/groups.ts"
import { positionsStore } from "../state/positions.ts"
import { selectionStore } from "../state/selection.ts"
import { toasts } from "../state/toasts.ts"
import { AccountEditorView, accountPageActions } from "./AccountEditorView.tsx"

const window = new Window({ url: "http://app.localhost/accounts/new" })
const NAMES = ["document", "location", "history", "getComputedStyle", "FormData", "window"] as const
const own = Object.fromEntries(
  NAMES.map((name) => [name, (globalThis as Record<string, unknown>)[name]]),
)

beforeAll(() => {
  // Preact draws into `document`, the router reads `location` and `history`, a dropdown reads the
  // page's style and the form is read with the DOM's own FormData. The page follows the network
  // through `online` and `offline` events on `window`.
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

const groupId = "019a0000-0000-7000-8000-0000000000d0"
const wallet: AccountItem = {
  id: "019a0000-0000-7000-8000-0000000000d1",
  groupId,
  name: "Wallet",
  kind: AccountKind.CASH,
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

const realSave = accountsStore.save
const realRemove = accountsStore.remove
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
  // The household is open already, so `open` returns at once and reads nothing.
  accountsStore.groupId.value = groupId
  accountsStore.accounts.value = [wallet]
  accountsStore.save = () => Promise.resolve(wallet)
})

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  root?.remove()
  root = null
  accountsStore.save = realSave
  accountsStore.remove = realRemove
  accountsStore.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  toasts.clear()
})

async function mount(accountId: string | null): Promise<void> {
  root = window.document.createElement("main") as unknown as HTMLElement
  window.document.body.appendChild(root as never)
  await act(() => render(<AccountEditorView accountId={accountId} />, root!))
}

/** Submits the editor's form the way the Save button does. */
async function save(): Promise<void> {
  const form = root!.querySelector("form")
  if (!form) throw new Error("the page shows no form")
  await act(async () => {
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }) as never)
    await Promise.resolve()
  })
}

describe("AccountEditorView", () => {
  it("shows no toast after creating an account and opens the new account's page instead", async () => {
    await mount(null)
    await save()

    expect(window.location.pathname).toBe(`/accounts/${wallet.id}`)
    expect(toasts.list.value).toEqual([])
  })

  it("shows no errors of a refused account that was left untouched", async () => {
    accountsStore.save = realSave
    await mount(null)
    await save()
    expect(root!.querySelectorAll("[aria-invalid=true]").length).toBeGreaterThan(0)
    await act(() => render(null, root!))
    root!.remove()

    await mount(null)
    expect(root!.querySelectorAll("[aria-invalid=true]").length).toBe(0)
  })

  it("keeps a changed draft after leaving the page", async () => {
    await mount(null)
    await act(() => accountsStore.change({ ...accountsStore.form.value!, name: "Purse" }))
    await act(() => render(null, root!))
    root!.remove()

    await mount(null)
    expect(root!.querySelector<HTMLInputElement>("#account-name")?.value).toBe("Purse")
  })

  it("shows a toast after saving an edit, since the page stays the same", async () => {
    await mount(wallet.id)
    // Save sends an edit only once something changed.
    await act(() =>
      accountsStore.change({
        name: "Purse",
        kind: wallet.kind,
        currency: "EUR",
        startingBalance: 0,
        aliases: [],
      })
    )
    await save()

    expect(toasts.list.value.map((toast) => toast.dataE2E)).toEqual(["account-saved"])
  })

  describe("deleting the account", () => {
    /** Clicks Delete; the store drops the account and holds `reason`, as its real `remove` does. */
    async function remove(answer: AccountItem | null, reason: string | null): Promise<void> {
      window.history.replaceState(null, ``, `/accounts/${wallet.id}`)
      accountsStore.remove = () => {
        accountsStore.accounts.value = []
        accountsStore.listError.value = reason
        accountsStore.loading.value = false
        return Promise.resolve(answer)
      }
      await mount(wallet.id)
      root!.querySelector<HTMLElement>("[data-e2e=account-editor-delete]")!.focus()
      await act(async () => {
        root!.querySelector<HTMLElement>("[data-e2e=account-editor-delete]")!.click()
        await Promise.resolve()
      })
    }

    afterEach(() => window.history.replaceState(null, ``, `/accounts/new`))

    it("opens the list once it is deleted", async () => {
      await remove(wallet, null)

      expect(window.location.pathname).toBe(`/accounts`)
    })

    it("stays and says that the account does not exist when it was deleted already", async () => {
      await remove(null, ACCOUNT_MESSAGES.gone)

      expect(window.location.pathname).toBe(`/accounts/${wallet.id}`)
      expect(root!.querySelector("[data-e2e=account-not-found]")?.textContent)
        .toContain("This account no longer exists.")
      // The menu that had the focus is gone, so the page's heading takes it.
      expect(document.activeElement?.tagName).toBe("H1")
    })

    it("shows why it was refused above the fields, next to the menu that asked", async () => {
      await mount(wallet.id)
      await act(() => void (accountsStore.listError.value = ACCOUNT_MESSAGES.conflict))

      const alert = root!.querySelector("[role=alert]")
      expect(alert?.textContent).toContain("Someone else changed this account.")
      expect(alert?.closest("form") === null).toBe(true)
      expect(root!.innerHTML.indexOf(`role="alert"`)).toBeLessThan(root!.innerHTML.indexOf("<form"))
    })
  })

  describe("positions", () => {
    const broker: AccountItem = {
      ...wallet,
      id: "019a0000-0000-7000-8000-0000000000d2",
      kind: AccountKind.INVESTMENT,
      name: "Broker",
    }
    const realOpen = positionsStore.open
    const shown = (e2e: string) => root!.querySelector(`[data-e2e=${e2e}]`) !== null

    beforeEach(() => {
      // The account's positions are read already, none yet.
      positionsStore.open = () => Promise.resolve()
      positionsStore.groupId.value = groupId
      positionsStore.accountId.value = broker.id
      accountsStore.accounts.value = [broker, wallet]
    })

    afterEach(() => {
      positionsStore.open = realOpen
      positionsStore.reset()
    })

    it("shows the positions below an investment account's editor", async () => {
      await mount(broker.id)

      expect(shown("positions")).toBe(true)
      expect(shown("position-add-empty")).toBe(true)
    })

    it("shows no positions on any other kind of account", async () => {
      await mount(wallet.id)

      expect(shown("positions")).toBe(false)
    })

    it("shows no positions on the page that adds an account", async () => {
      await mount(null)

      expect(shown("positions")).toBe(false)
    })

    it("shows a viewer the positions but no way to add one", async () => {
      groupsStore.groups.value = [{ ...groupsStore.groups.value[0], role: GroupRole.VIEWER }]
      await mount(broker.id)

      expect(shown("positions")).toBe(true)
      expect(shown("positions-empty")).toBe(true)
      expect(shown("position-add-empty")).toBe(false)
      expect(shown("position-add")).toBe(false)
    })
  })

  it("binds the Update value key only while online, like the page's own button", async () => {
    const car: AccountItem = { ...wallet, kind: AccountKind.ASSET, name: "Car" }
    accountsStore.accounts.value = [car]
    const network = (event: "online" | "offline") =>
      act(() => {
        window.dispatchEvent(new window.Event(event))
      })
    try {
      await mount(car.id)
      expect(accountPageActions.value).not.toBe(null)

      await network("offline")
      expect(accountPageActions.value).toBe(null)

      await network("online")
      expect(accountPageActions.value).not.toBe(null)
    } finally {
      await network("online")
    }
  })

  describe("opened from the palette's Update value, with `?value`", () => {
    const car: AccountItem = { ...wallet, kind: AccountKind.ASSET, name: "Car" }
    const dialogShown = () => root!.querySelector("[data-e2e=account-value-submit]") !== null

    beforeEach(() => {
      accountsStore.accounts.value = [car]
      window.history.replaceState(null, ``, `/accounts/${car.id}?value`)
    })

    afterEach(() => {
      Reflect.deleteProperty(globalThis.navigator, `onLine`)
      window.history.replaceState(null, ``, `/accounts/new`)
    })

    it("opens the value dialog while online and drops the query", async () => {
      await mount(car.id)

      expect(dialogShown()).toBe(true)
      expect(window.location.search).toBe(``)
    })

    it("opens no dialog offline, where Update cannot save, and still drops the query", async () => {
      Object.defineProperty(globalThis.navigator, `onLine`, { value: false, configurable: true })
      await mount(car.id)

      expect(dialogShown()).toBe(false)
      expect(window.location.search).toBe(``)
    })
  })
})
