/**
 * The accounts page wired to the real stores, in a browser DOM (happy-dom): what it says about
 * figures that come from the device's copy, and about changes still waiting in the queue.
 */
import { type Signal } from "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { AccountKind } from "@domain/accounts"
import { GroupRole } from "@domain/groups"
import { deviceCopyChanged } from "../modules.ts"
import { accountsStore } from "../state/accounts.ts"
import { groupsStore } from "../state/groups.ts"
import { householdTotalStore } from "../state/household-total.ts"
import { selectionStore } from "../state/selection.ts"
import { AccountsView } from "./AccountsView.tsx"

const window = new Window({ url: "http://app.localhost/accounts" })
const NAMES = [
  "document",
  "HTMLElement",
  "location",
  "history",
  "getComputedStyle",
  "window",
] as const
const own = Object.fromEntries(
  NAMES.map((name) => [name, (globalThis as Record<string, unknown>)[name]]),
)
const real = { accountsOpen: accountsStore.open, totalOpen: householdTotalStore.open }
/** The running offline layer, which a test replaces with a queue of its own. */
const layer = deviceCopyChanged as Signal<unknown>

const HOME = "019a0000-0000-7000-8000-0000000000e0"
const OTHER = "019a0000-0000-7000-8000-0000000000e1"
const EARLIER = Date.UTC(2026, 10, 12, 9, 30)
const LATER = Date.UTC(2026, 10, 12, 11, 0)

let root: HTMLElement

beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
    HTMLElement: window.HTMLElement,
    location: window.location,
    history: window.history,
    getComputedStyle: window.getComputedStyle.bind(window),
    window,
  })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

beforeEach(async () => {
  groupsStore.groups.value = [{
    id: HOME,
    name: "Home",
    role: GroupRole.OWNER,
    authorizationRevision: "1",
    changeSequence: "1",
    updatedAt: "2026-11-01T00:00:00.000Z",
  }]
  groupsStore.loading.value = false
  selectionStore.groupId.value = HOME
  accountsStore.open = () => Promise.resolve()
  householdTotalStore.open = () => Promise.resolve()
  accountsStore.accounts.value = [{
    id: "019a0000-0000-7000-8000-0000000000e2",
    groupId: HOME,
    name: "Wallet",
    kind: AccountKind.CASH,
    currency: "EUR",
    startingBalance: 0,
    balance: 10_000,
    archivedAt: null,
    isDefault: false,
    version: 1,
    changeSequence: "1",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    deletedAt: null,
  }]
  root = document.createElement("div")
  document.body.append(root)
  await act(() => render(<AccountsView />, root))
})

afterEach(async () => {
  await act(() => render(null, root))
  root.remove()
  layer.value = null
  accountsStore.reset()
  householdTotalStore.reset()
  groupsStore.groups.value = []
  selectionStore.groupId.value = null
  Object.assign(accountsStore, { open: real.accountsOpen })
  Object.assign(householdTotalStore, { open: real.totalOpen })
})

const savedAt = () =>
  root.querySelector("[data-e2e=accounts-saved-copy]")?.getAttribute("data-saved-at") ?? null
const waiting = () => root.querySelector("[data-e2e=accounts-waiting]")?.textContent

/** A queue holding one write per household id named. */
const queue = (...groupIds: string[]) => ({
  value: groupIds.map((groupId) => ({ payload: { groupId } })),
})

describe("the accounts page's figures", () => {
  it("say nothing about a copy or a queue while they are the server's and nothing waits", () => {
    expect(savedAt()).toBeNull()
    expect(waiting()).toBe("")
  })

  it("are dated by the older of the two copies when the balances and the total are saved ones", async () => {
    await act(() => {
      accountsStore.savedAt.value = LATER
      householdTotalStore.savedAt.value = EARLIER
    })
    expect(savedAt()).toBe(new Date(EARLIER).toISOString())
  })

  it("are dated when only the balances or only the total is a copy", async () => {
    await act(() => void (accountsStore.savedAt.value = LATER))
    expect(savedAt()).toBe(new Date(LATER).toISOString())
    await act(() => {
      accountsStore.savedAt.value = null
      householdTotalStore.savedAt.value = EARLIER
    })
    expect(savedAt()).toBe(new Date(EARLIER).toISOString())
  })

  it("leave out this household's waiting transactions and transfers, and the page counts them", async () => {
    await act(() =>
      void (layer.value = {
        transactionEntries: queue(HOME, OTHER),
        transferEntries: queue(HOME),
      })
    )
    expect(waiting()).toMatch(/^2 changes .* aren't in these balances yet\.$/)
  })
})
