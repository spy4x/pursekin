/** The fake `chrome` and server the popup's tests run against. */
import type { PurchaseDraft } from "@spy4x/bank-statements/purchase"
import { CategoryKind } from "@domain/categories"
import type { Kept } from "../browser.ts"

export const GROUP = "01890a5d-ac96-774b-bcce-b302099a8057"
export const PAGE = "Order confirmed. Bookshop. Total: $12.50"
const DRAFT = {
  merchant: "Bookshop",
  total: 1250,
  currency: "USD",
  date: "2026-12-20",
  items: [],
  repeat: null,
}

/** The browser's connection flag: while off, the fake server cannot be reached. */
export const network = { online: true }

export interface Sent {
  method: string
  path: string
  body: Record<string, unknown> | null
}

/**
 * A fake `chrome` over `store`, counting the page reads, and a fake server: `ai` answers the blank
 * read (`AI_OFF`, `AI_UNAVAILABLE`, or anything else for on), `refuse` refuses the AI check, and
 * `wait` holds the answers of one path until its promise resolves.
 */
export function fakes(
  store: Kept,
  server: {
    ai?: string
    timeZone?: string
    foodKind?: CategoryKind
    refuse?: string
    /** Refuses each save with this status and reason. */
    refuseSave?: [number, string]
    /** What the page's draft says besides {@link DRAFT}, such as its repeat. */
    draft?: Partial<PurchaseDraft>
    wait?: { path: string; until: Promise<void> }
  } = {},
) {
  const pageReads: number[] = []
  const tabs: string[] = []
  const removedOrigins: string[] = []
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
      permissions: {
        request: () => Promise.resolve(true),
        remove: ({ origins }: { origins: string[] }) => {
          removedOrigins.push(...origins)
          return Promise.resolve(true)
        },
      },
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
      if (path === "/clips/read") {
        return json(200, { status: "read", draft: { ...DRAFT, ...server.draft } })
      }
      if (path === ``) return json(200, { group: { timeZone: server.timeZone } })
      if (path === "/accounts") {
        if (server.refuse === "TOKEN_SCOPE") return json(200, { accounts: [] })
        return json(200, {
          accounts: [
            { id: "card", name: "Card", currency: "USD", archivedAt: null },
            { id: `euro`, name: `Euro card`, currency: `EUR`, archivedAt: null },
          ],
        })
      }
      if (path === "/categories") {
        return json(200, {
          categories: [["food", "Food"], ["home", "Home"]].map(([id, name]) => ({
            id,
            name,
            kind: id === `food` && server.foodKind ? server.foodKind : CategoryKind.EXPENSE,
            parentId: null,
            archivedAt: null,
          })),
        })
      }
      const saving = path === "/entries" || path === "/recurring-rules"
      if (saving && server.refuseSave) return refusal(...server.refuseSave)
      if (path === "/recurring-rules") return json(201, { rule: { id: body?.id } })
      if (path === "/entries") return json(201, { transaction: { id: body?.id } })
      return refusal(404, "NOT_FOUND")
    },
  })
  return { pageReads, tabs, removedOrigins, sent }
}
