/**
 * The popup's flow with a fake `chrome` and a fake server: what is read from the page and when,
 * what reaches the server before Save, what is kept on connect, and the saved entry.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import { CategoryKind } from "@domain/categories"
import { ENGLISH } from "@ui/i18n-testing.ts"
import type { Kept } from "../browser.ts"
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
  server: { ai?: string; refuse?: string; wait?: { path: string; until: Promise<void> } } = {},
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
      if (path === "/entries") return json(201, { transaction: {} })
      return refusal(404, "NOT_FOUND")
    },
  })
  return { pageReads, tabs, sent }
}

/** Renders the popup and lets every call it starts settle. */
async function popup(): Promise<void> {
  root = document.createElement("div")
  document.body.append(root)
  await act(() =>
    render(
      <I18nContext.Provider value={ENGLISH}>
        <ClipperView />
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
