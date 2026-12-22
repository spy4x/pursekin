/**
 * The popup's flow with a fake `chrome` and a fake server: what is read from the page and when,
 * what reaches the server before Save, what is kept on connect, and the saved entry.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, beforeEach, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import { CategoryKind } from "@domain/categories"
import { ENGLISH } from "@ui/i18n-testing.ts"
import { createMemoryOutboxStore, createPromiseLock } from "@spy4x/realtime/outbox"
import type { Kept } from "../browser.ts"
import type { DraftPayload, QueuePorts } from "../entry-queue.ts"
import { ClipperView } from "./clipper-view.tsx"

const window = new Window({ url: "http://clipper.localhost/popup.html" })
const own = {
  chrome: (globalThis as { chrome?: unknown }).chrome,
  document: globalThis.document,
  fetch: globalThis.fetch,
  FormData: globalThis.FormData,
  getComputedStyle: globalThis.getComputedStyle,
  location: globalThis.location,
}

beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
    FormData: window.FormData,
    getComputedStyle: window.getComputedStyle.bind(window),
    location: window.location,
  })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

let root: HTMLElement | null = null

/** This device's queue storage, new for each test; `network.online` is the browser's flag. */
let network = { online: true }
let ports: QueuePorts
let store: ReturnType<typeof createMemoryOutboxStore<DraftPayload, { version: number }>>
beforeEach(() => {
  network = { online: true }
  store = createMemoryOutboxStore()
  ports = {
    store,
    lock: createPromiseLock(),
    canSend: () => network.online,
    deleteStore: async () => {
      for (const draft of await store.readOutbox()) await store.removeEntry(draft.seq!)
    },
  }
})

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ""
  root = null
})

const SERVER = "https://app.pursekin.com"
const TOKEN = "tpl_secret-token-0000"
const GROUP = "01890a5d-ac96-774b-bcce-b302099a8057"
const CONNECTION = { server: SERVER, token: TOKEN, groupId: GROUP }
const PAGE = "Order confirmed. Bookshop. Total: $12.50"
const DRAFT = {
  merchant: "Bookshop",
  total: 1250,
  currency: "USD",
  date: "2026-12-20",
  items: [],
  repeat: null,
}

/** The part of `chrome.storage.local` a test replaces. */
type Area = { set: (items: Kept) => Promise<void> }

interface Sent {
  method: string
  path: string
  body: Record<string, unknown> | null
}

/**
 * A fake `chrome` over `store`, counting the page reads, and a fake server: `ai` answers the blank
 * read (`AI_OFF`, `AI_UNAVAILABLE`, or anything else for on), `refuse` refuses the AI check, and
 * `wait` holds the answers of one path until its promise resolves.
 */
function fakes(
  store: Kept,
  server: {
    ai?: string
    refuse?: string
    /** Refuses each save with this status and reason. */
    refuseSave?: [number, string]
    wait?: { path: string; until: Promise<void> }
  } = {},
) {
  const pageReads: number[] = []
  const tabs: string[] = []
  const sent: Sent[] = []
  Object.assign(globalThis, {
    chrome: {
      storage: {
        local: {
          get: () => Promise.resolve(structuredClone(store)),
          set: (items: Kept) => Promise.resolve(void Object.assign(store, items)),
          clear: () =>
            Promise.resolve(
              void Object.keys(store).forEach((key) => delete store[key as keyof Kept]),
            ),
        },
      },
      tabs: {
        query: () => Promise.resolve([{ id: 7 }]),
        create: ({ url }: { url: string }) => Promise.resolve(void tabs.push(url)),
      },
      scripting: {
        executeScript: ({ target }: { target: { tabId: number } }) => {
          pageReads.push(target.tabId)
          return Promise.resolve([{ result: PAGE }])
        },
      },
      permissions: { request: () => Promise.resolve(true) },
    },
    fetch: async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname.replace(`/api/v1/groups/${GROUP}`, "")
      const body = init.body ? JSON.parse(String(init.body)) : null
      if (!network.online) throw new TypeError(`Failed to fetch`)
      sent.push({ method: init.method ?? "GET", path, body })
      if (server.wait?.path === path) await server.wait.until
      const json = (status: number, data: unknown) =>
        Promise.resolve(new Response(JSON.stringify(data), { status }))
      const refusal = (status: number, reason: string) =>
        json(status, { error: { code: "x", message: "m", reason, requestId: "r" } })
      if (path === "/clips/read" && body?.text === "") {
        if (server.refuse) return refusal(403, server.refuse)
        if (server.ai) return refusal(403, server.ai)
        return json(200, { status: "refused", failure: { code: "empty-text" } })
      }
      if (path === "/clips/read") return json(200, { status: "read", draft: DRAFT })
      if (path === "/accounts") {
        if (server.refuse === "TOKEN_SCOPE") return json(200, { accounts: [] })
        return json(200, {
          accounts: [{ id: "card", name: "Card", currency: "USD", archivedAt: null }],
        })
      }
      if (path === "/categories") {
        return json(200, {
          categories: [{
            id: "food",
            name: "Food",
            kind: CategoryKind.EXPENSE,
            parentId: null,
            archivedAt: null,
          }],
        })
      }
      if (path === "/entries" && server.refuseSave) return refusal(...server.refuseSave)
      if (path === "/entries") return json(201, { transaction: { id: body?.id } })
      return refusal(404, "NOT_FOUND")
    },
  })
  return { pageReads, tabs, sent }
}

/** Renders the popup and lets every call it starts settle. */
async function popup(): Promise<void> {
  if (root) await act(() => render(null, root!))
  root?.remove()
  root = document.createElement("div")
  document.body.append(root)
  await act(() =>
    render(
      <I18nContext.Provider value={ENGLISH}>
        <ClipperView queuePorts={ports} />
      </I18nContext.Provider>,
      root!,
    )
  )
  await settle()
}

async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
  }
}

function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

async function type(selector: string, value: string): Promise<void> {
  const field = find<HTMLInputElement>(selector)
  field.value = value
  await act(() => {
    field.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
  })
}

async function submit(selector: string): Promise<void> {
  await act(() => {
    find(selector).closest("form")!.dispatchEvent(
      new window.SubmitEvent("submit", { bubbles: true, cancelable: true }) as unknown as Event,
    )
  })
  await settle()
}

const pageTextSent = (sent: Sent[]) =>
  sent.filter((call) => call.path === "/clips/read" && call.body?.text !== "")

describe("ClipperView with the household's AI off", () => {
  for (const [ai, says] of [["AI_OFF", "AI is off"], ["AI_UNAVAILABLE", "no AI provider"]]) {
    it(`never reads the page and offers a blank entry (${ai})`, async () => {
      const { pageReads, sent } = fakes({ connection: CONNECTION }, { ai })

      await popup()

      expect(pageReads).toEqual([])
      expect(pageTextSent(sent)).toEqual([])
      expect(find(`[data-e2e="clipper-notice"]`).textContent).toContain(says)
      expect(find<HTMLInputElement>(`#transaction-amount`).value).toBe("")
      expect(find<HTMLTextAreaElement>(`[data-e2e="transaction-memo"]`).value).toBe("")
    })
  }
})

describe("ClipperView with the household's AI on", () => {
  it("reads the clicked tab and prefills the entry from the draft", async () => {
    const { pageReads, sent } = fakes({ connection: CONNECTION })

    await popup()

    expect(pageReads).toEqual([7])
    expect(pageTextSent(sent).map((call) => call.body)).toEqual([{ text: PAGE }])
    expect(find<HTMLInputElement>(`#transaction-amount`).value).toContain("12.50")
    expect(find<HTMLTextAreaElement>(`[data-e2e="transaction-memo"]`).value).toBe("Bookshop")
    expect(find(`[data-e2e="clipper-notice"]`).textContent).toContain("Filled in from this page")
  })

  it("sends nothing but the AI check, the two lists and the page text before Save", async () => {
    const { sent } = fakes({ connection: CONNECTION })

    await popup()

    expect(sent.map((call) => `${call.method} ${call.path}`).sort()).toEqual([
      "GET /accounts",
      "GET /categories",
      "POST /clips/read",
      "POST /clips/read",
    ])
  })

  it("saves one entry on a double press, keeps the last account and category, and says so", async () => {
    const store: Kept = { connection: CONNECTION, categoryId: "food" }
    const { sent } = fakes(store)
    await popup()

    await act(() => {
      find(`[data-e2e="transaction-save"]`).click()
      find(`[data-e2e="transaction-save"]`).click()
    })
    await settle()

    const saves = sent.filter((call) => call.path === "/entries")
    expect(saves.length).toBe(1)
    expect(saves[0].body).toMatchObject({
      accountId: "card",
      categoryId: "food",
      kind: 1,
      amount: 1250,
      currency: "USD",
      date: "2026-12-20",
      memo: "Bookshop",
    })
    expect(store).toMatchObject({ accountId: "card", categoryId: "food" })
    expect(find<HTMLAnchorElement>(`[data-e2e="clipper-open"]`).getAttribute("href")).toBe(
      `${SERVER}/transactions?group=${GROUP}`,
    )
  })

  it("stays connected when Disconnect is pressed while a save runs", async () => {
    const store: Kept = { connection: CONNECTION, categoryId: "food" }
    const answer = Promise.withResolvers<void>()
    const { sent } = fakes(store, { wait: { path: "/entries", until: answer.promise } })
    await popup()
    await act(() => find(`[data-e2e="transaction-save"]`).click())
    await settle()
    expect(sent.at(-1)?.path).toBe("/entries")

    await act(() => find(`[data-e2e="clipper-disconnect"]`).click())
    await settle()

    expect(store.connection).toEqual(CONNECTION)
    expect(document.querySelector(`[data-e2e="clipper-connect"]`)).toBeNull()
    answer.resolve()
    await settle()
    expect(document.querySelector(`[data-e2e="clipper-saved"]`)).not.toBeNull()
  })
})

describe("ClipperView loading", () => {
  it("has the product's name as its heading", async () => {
    const wait = { path: "/clips/read", until: new Promise<void>(() => {}) }
    fakes({ connection: CONNECTION }, { wait })

    await popup()

    expect(document.querySelector(`[role="status"]`)).not.toBeNull()
    expect(document.querySelector("h1")?.textContent).toBe("Pursekin Clipper")
  })
})

describe("ClipperView connecting", () => {
  it("keeps the connection only after the server accepted it, and never shows the token", async () => {
    const store: Kept = {}
    fakes(store)
    await popup()

    await type(`[data-e2e="clipper-token"]`, ` ${TOKEN} `)
    await type(`[data-e2e="clipper-group"]`, `${SERVER}/groups/${GROUP}/settings`)
    await submit(`[data-e2e="clipper-connect"]`)

    expect(store.connection).toEqual(CONNECTION)
    expect(document.querySelector(`[data-e2e="transaction-save"]`)).not.toBeNull()
    expect(document.body.innerHTML).not.toContain(TOKEN)
  })

  it("tells a read-only token from another household's, and keeps neither", async () => {
    const store: Kept = {}
    fakes(store, { refuse: "TOKEN_SCOPE" })
    await popup()

    await type(`[data-e2e="clipper-token"]`, TOKEN)
    await type(`[data-e2e="clipper-group"]`, GROUP)
    await submit(`[data-e2e="clipper-connect"]`)

    expect(document.body.textContent).toContain("This token can only read")
    expect(store).toEqual({})
  })

  it("forgets the connection on Disconnect", async () => {
    const store: Kept = { connection: CONNECTION, accountId: "card" }
    fakes(store, { ai: "AI_OFF" })
    await popup()

    await act(() => find(`[data-e2e="clipper-disconnect"]`).click())
    await settle()

    expect(store).toEqual({})
    expect(document.querySelector(`[data-e2e="clipper-connect"]`)).not.toBeNull()
  })
})

describe("ClipperView when the kept connection fails", () => {
  it("says a revoked token is revoked, without Try again", async () => {
    fakes({ connection: CONNECTION }, { refuse: "TOKEN_INVALID" })

    await popup()

    expect(find(`[data-e2e="clipper-problem"]`).textContent).toContain("revoked")
    expect(document.querySelector(`[data-e2e="clipper-retry"]`)).toBeNull()
  })
})

/** The text of an element, `null` when absent: a failed assertion never prints a DOM node. */
const shown = (name: string) => document.querySelector(`[data-e2e="${name}"]`)?.textContent ?? null
const press = async (name: string) => {
  await act(() => find(`[data-e2e="${name}"]`).click())
  await settle()
}
const saves = (sent: Sent[]) => sent.filter((call) => call.path === "/entries")

/** Opens once with a connection, so the lists are kept, then again without one. */
async function openOffline(kept: Kept = { connection: CONNECTION, categoryId: "food" }) {
  const server = fakes(kept, { ai: "AI_OFF" })
  await popup()
  network.online = false
  await popup()
  return server
}

/** Saves the form with `amount`, offline. */
async function saveOffline(amount: string): Promise<void> {
  await type(`#transaction-amount`, amount)
  await press("transaction-save")
}

describe("ClipperView without a connection", () => {
  it("offers a blank entry from the kept lists without reading the page", async () => {
    const { pageReads } = fakes({ connection: CONNECTION })
    await popup()
    network.online = false

    await popup()

    expect(pageReads).toEqual([7])
    expect(find(`[data-e2e="clipper-notice"]`).textContent).toContain("No connection")
    expect(find<HTMLInputElement>(`#transaction-amount`).value).toBe("")
  })

  it("opens the live form when the lists cannot be stored", async () => {
    fakes({ connection: CONNECTION })
    const { storage } = (globalThis as unknown as { chrome: { storage: { local: Area } } }).chrome
    storage.local.set = () => Promise.reject(new Error(`quota`))

    await popup()

    expect(shown("clipper-notice")).toContain("Filled in from this page")
  })

  it("says it cannot reach the server when no lists were kept", async () => {
    fakes({ connection: CONNECTION })
    network.online = false

    await popup()

    expect(shown("clipper-problem")).not.toBeNull()
  })

  it("shows a connection refusal, not the kept lists' form", async () => {
    const kept: Kept = { connection: CONNECTION }
    fakes(kept, { ai: "AI_OFF" })
    await popup()
    fakes(kept, { refuse: "TOKEN_INVALID" })

    await popup()

    expect(shown("clipper-problem")).not.toBeNull()
    expect(shown("transaction-save")).toBeNull()
  })

  it("sends what waits on Retry", async () => {
    const kept: Kept = { connection: CONNECTION, categoryId: "food" }
    await openOffline(kept)
    await saveOffline("5")
    const server: Parameters<typeof fakes>[1] = {
      refuse: "RATE_LIMITED",
      refuseSave: [429, "RATE_LIMITED"],
    }
    const { sent } = fakes(kept, server)
    network.online = true
    await popup()
    expect(shown("clipper-waiting")).toBe("1 entry waiting to be sent")
    delete server.refuse
    delete server.refuseSave

    await press("clipper-retry")

    expect(saves(sent).length).toBe(2)
    expect(shown("clipper-waiting")).toBeNull()
  })

  it("keeps a saved draft, counts it, and says saved once the connection is back", async () => {
    const { sent } = await openOffline()

    await saveOffline("5")

    expect(shown("clipper-kept")).not.toBeNull()
    expect(shown("clipper-waiting")).toBe("1 entry waiting to be sent")
    network.online = true
    await act(() => void globalThis.dispatchEvent(new Event("online")))
    await settle()

    expect(shown("clipper-saved")).not.toBeNull()
    expect(shown("clipper-waiting")).toBeNull()
    expect(saves(sent).length).toBe(1)
  })

  it("sends a waiting draft when the popup is opened again", async () => {
    const { sent } = await openOffline()
    await saveOffline("5")
    await popup()
    await saveOffline("6")
    expect(shown("clipper-waiting")).toBe("2 entries waiting to be sent")
    network.online = true

    await popup()

    expect(saves(sent).map((call) => call.body?.amount)).toEqual([500, 600])
    expect(shown("clipper-waiting")).toBeNull()
  })

  it("stops listening for the connection once closed", async () => {
    const { sent } = await openOffline()
    await saveOffline("5")
    await act(() => render(null, root!))
    network.online = true

    globalThis.dispatchEvent(new Event("online"))
    await settle()

    expect(saves(sent)).toEqual([])
  })

  it("says the entry is not saved, never kept, when the device's storage fails", async () => {
    store.putEntry = () => Promise.reject(new Error(`full`))
    await openOffline()

    await saveOffline("5")

    expect(shown("clipper-kept")).toBeNull()
    expect(document.body.textContent).toContain("couldn't be saved on this device")
  })
})

describe("ClipperView with refused drafts", () => {
  it("shows why a connection refusal keeps the draft waiting", async () => {
    fakes({ connection: CONNECTION, categoryId: "food" }, {
      refuseSave: [403, "ROLE_INSUFFICIENT"],
    })
    await popup()

    await press("transaction-save")

    expect(shown("clipper-problem")).toContain("role")
    expect(shown("clipper-waiting")).toBe("1 entry waiting to be sent")
  })

  it("puts a draft refused while its kept screen is up back into the form", async () => {
    fakes({ connection: CONNECTION, categoryId: "food" }, {
      ai: "AI_OFF",
      refuseSave: [404, "ACCOUNT_NOT_FOUND"],
    })
    await popup()
    network.online = false
    await popup()
    await saveOffline("5")

    network.online = true
    await act(() => void globalThis.dispatchEvent(new Event("online")))
    await settle()

    expect(shown("clipper-kept")).toBeNull()
    expect(find<HTMLInputElement>(`#transaction-amount`).value).toContain("5")
    expect(find(`form`).textContent).toContain("account no longer exists")
  })

  it("lists a draft refused later, reopens it on Edit and drops it on Delete", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")

    const listed = find(`[data-e2e="clipper-refused"]`).textContent!
    expect(listed).toContain("Train ticket")
    expect(listed).toContain("5.00")
    expect(listed).toContain("account")
    await press("clipper-draft-edit")
    expect(find<HTMLTextAreaElement>(`[data-e2e="transaction-memo"]`).value).toBe("Train ticket")
    await press("transaction-save")
    expect(shown("transaction-save")).not.toBeNull()
    await popup()
    await press("clipper-draft-delete")
    await press("clipper-delete-confirm")

    expect(shown("clipper-refused")).toBeNull()
    expect(await store.readOutbox()).toEqual([])
  })

  for (
    const [reason, field] of [
      ["ACCOUNT_NOT_FOUND", "transaction-account"],
      ["CATEGORY_NOT_FOUND", "transaction-category"],
      ["PLAN_LIMIT_REACHED", "transaction-amount"],
    ]
  ) {
    it(`moves focus into the form on Edit, to ${field} after ${reason}`, async () => {
      await refusedLater(reason)
      find(`[data-e2e="clipper-draft-edit"]`).focus()

      await press("clipper-draft-edit")

      expect(document.activeElement?.id).toBe(field)
    })
  }

  it("focuses the field to fix when the kept screen's draft comes back", async () => {
    fakes({ connection: CONNECTION, categoryId: "food" }, {
      ai: "AI_OFF",
      refuseSave: [404, "ACCOUNT_NOT_FOUND"],
    })
    await popup()
    network.online = false
    await popup()
    await saveOffline("5")

    network.online = true
    await act(() => void globalThis.dispatchEvent(new Event("online")))
    await settle()

    expect(document.activeElement?.id).toBe("transaction-account")
  })

  it("leaves the draft open in the form out of the list until the next opening", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")

    await press("clipper-draft-edit")

    expect(shown("clipper-refused")).toBeNull()
    await popup()
    expect(shown("clipper-refused")).toContain("Train ticket")
  })

  it("draws no notice above a reopened draft", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")

    await press("clipper-draft-edit")

    expect(shown("clipper-notice")).toBeNull()
  })

  it("asks before deleting a draft, naming it, and keeps it on Cancel", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")

    await press("clipper-draft-delete")

    const asked = shown("clipper-delete")
    expect(asked).toContain("Train ticket")
    expect(asked).toContain("5.00")
    expect(asked).toContain("never added to your household")
    expect(shown("clipper-delete-confirm")).toBe("Delete entry")
    await press("clipper-delete-cancel")
    expect(shown("clipper-delete")).toBeNull()
    expect((await store.readOutbox()).length).toBe(1)
  })

  it("moves focus to Disconnect after a deletion", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")
    await press("clipper-draft-delete")

    await press("clipper-delete-confirm")

    expect(shown("clipper-delete")).toBeNull()
    expect(document.activeElement?.getAttribute("data-e2e")).toBe("clipper-disconnect")
  })

  it("keeps the delete dialog open with an error when the storage rejects", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")
    // The queue copies the store when it is made, so the popup is opened again.
    store.removeEntry = () => Promise.reject(new Error(`blocked`))
    await popup()
    await press("clipper-draft-delete")

    await press("clipper-delete-confirm")

    expect(shown("clipper-delete")).toContain("Couldn't delete it")
    expect((await store.readOutbox()).length).toBe(1)
  })
})

describe("ClipperView summary and safety", () => {
  it("says it saved when the last account and category cannot be kept", async () => {
    fakes({ connection: CONNECTION, categoryId: "food" })
    await popup()
    const { storage } = (globalThis as unknown as { chrome: { storage: { local: Area } } }).chrome
    storage.local.set = () => Promise.reject(new Error(`quota`))

    await press("transaction-save")

    expect(shown("clipper-saved")).not.toBeNull()
  })

  for (const other of [{ server: "https://other.example.com" }, { groupId: "other" }]) {
    it(`offers no kept lists of another ${Object.keys(other)[0]}`, async () => {
      const kept: Kept = { connection: CONNECTION }
      fakes(kept, { ai: "AI_OFF" })
      await popup()
      Object.assign(kept.lists!, other)
      network.online = false

      await popup()

      expect(shown("clipper-problem")).not.toBeNull()
      expect(shown("transaction-save")).toBeNull()
    })
  }

  it("disables Edit and Delete of a refused draft while a save runs", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")
    const answer = Promise.withResolvers<void>()
    fakes({ connection: CONNECTION, categoryId: "food" }, {
      wait: { path: "/entries", until: answer.promise },
    })
    await popup()
    await act(() => find(`[data-e2e="transaction-save"]`).click())
    await settle()

    const disabled = ["edit", "delete"].map((action) =>
      find<HTMLButtonElement>(`[data-e2e="clipper-draft-${action}"]`).disabled
    )
    answer.resolve()
    await settle()

    expect(disabled).toEqual([true, true])
  })

  it("keeps one live region from loading on, and says there what wasn't added", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")
    const answer = Promise.withResolvers<void>()
    fakes({ connection: CONNECTION }, { wait: { path: "/clips/read", until: answer.promise } })
    await popup()
    const region = find(`[data-e2e="clipper-summary"] [aria-live="polite"]`)
    expect(document.querySelector(`[role="status"]`)).not.toBeNull()

    answer.resolve()
    await settle()

    expect(region.isConnected).toBe(true)
    expect(region.textContent).toContain("1 entry wasn't added")
    // Above the screen's title.
    expect(
      region.compareDocumentPosition(find(`h1`)) & window.Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0)
  })

  it("moves focus to the Not added heading on See why", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")

    await press("clipper-see-why")

    expect(document.activeElement?.id).toBe("clipper-refused")
  })

  it("does not count the draft open in the form as not added", async () => {
    await refusedLater("ACCOUNT_NOT_FOUND")

    await press("clipper-draft-edit")

    expect(shown("clipper-summary")).toBe("")
  })
})

/** Saves "Train ticket" offline, then reopens online where the server refuses it for `reason`. */
async function refusedLater(reason: string): Promise<void> {
  await openOffline()
  await type(`[data-e2e="transaction-memo"]`, "Train ticket")
  await saveOffline("5")
  fakes({ connection: CONNECTION }, { refuseSave: [404, reason] })
  network.online = true
  await popup()
}

describe("ClipperView disconnecting with drafts waiting", () => {
  for (
    const [button, left] of [["clipper-drafts-keep", 1], ["clipper-drafts-delete", 0]] as const
  ) {
    it(`leaves ${left} drafts on the device with ${button}`, async () => {
      const kept: Kept = { connection: CONNECTION, categoryId: "food" }
      await openOffline(kept)
      await saveOffline("5")

      await press("clipper-disconnect")
      expect(kept.connection).toEqual(CONNECTION)
      await press(button)

      expect(kept).toEqual({})
      expect((await store.readOutbox()).length).toBe(left)
      expect(shown("clipper-connect")).not.toBeNull()
    })
  }

  it("stays connected, drafts and all, when the dialog is closed", async () => {
    const kept: Kept = { connection: CONNECTION, categoryId: "food" }
    await openOffline(kept)
    await saveOffline("5")
    await press("clipper-disconnect")
    expect(shown("clipper-drafts-keep")).not.toBeNull()

    await act(() => find(`[aria-label="Stay connected"]`).click())
    await settle()

    expect(shown("clipper-drafts-keep")).toBeNull()
    expect(kept.connection).toEqual(CONNECTION)
    expect(shown("clipper-kept")).not.toBeNull()
    expect((await store.readOutbox()).length).toBe(1)
  })

  it("stays connected and says so when the drafts cannot be deleted", async () => {
    const kept: Kept = { connection: CONNECTION, categoryId: "food" }
    ports.deleteStore = () => Promise.reject(new Error(`blocked`))
    await openOffline(kept)
    await saveOffline("5")
    await press("clipper-disconnect")

    await press("clipper-drafts-delete")

    expect(shown("clipper-leave")).toContain("Couldn't delete them")
    expect(kept.connection).toEqual(CONNECTION)
  })

  for (
    const [button, deletions] of [["clipper-drafts-keep", 0], ["clipper-drafts-delete", 1]] as const
  ) {
    it(`asks about storage it cannot read, then obeys ${button}`, async () => {
      const kept: Kept = { connection: CONNECTION }
      let deleted = 0
      ports.deleteStore = () => Promise.resolve(void deleted++)
      store.readOutbox = () => Promise.reject(new Error(`cannot open`))
      fakes(kept, { ai: "AI_OFF" })
      await popup()

      await press("clipper-disconnect")
      expect(shown("clipper-leave")).toContain("couldn't be read")
      expect(kept.connection).toEqual(CONNECTION)
      await press(button)

      expect(deleted).toBe(deletions)
      expect(shown("clipper-connect")).not.toBeNull()
    })
  }

  it("disconnects even when the empty storage cannot be deleted", async () => {
    ports.deleteStore = () => Promise.reject(new Error(`blocked`))
    fakes({ connection: CONNECTION }, { ai: "AI_OFF" })
    await popup()

    await press("clipper-disconnect")

    expect(shown("clipper-connect")).not.toBeNull()
  })

  it("disconnects at once when nothing waits, deleting the queue's storage", async () => {
    const kept: Kept = { connection: CONNECTION }
    let deleted = 0
    ports.deleteStore = () => Promise.resolve(void deleted++)
    fakes(kept, { ai: "AI_OFF" })
    await popup()

    await press("clipper-disconnect")

    expect(deleted).toBe(1)
    expect(kept).toEqual({})
    expect(shown("clipper-connect")).not.toBeNull()
  })
})
