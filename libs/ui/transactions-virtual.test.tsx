/**
 * The entries list with 10,000 entries in a browser DOM (happy-dom): only the days near the top
 * are drawn, in date order, and a filter keeps that bound.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { TransactionKind } from "@domain/transactions"
import { TransactionsScreen, type TransactionsScreenProps } from "./transactions-screen.tsx"
import { stubVirtualListGlobals } from "./virtual-list-stubs.ts"
import { NO_FILTERS, type TransactionRow } from "./transaction-parts.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = {
  document: globalThis.document,
  location: globalThis.location,
  getComputedStyle: globalThis.getComputedStyle,
}

beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
    location: window.location,
    getComputedStyle: window.getComputedStyle.bind(window),
  })
  stubVirtualListGlobals()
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

const DAYS = 2000
const PER_DAY = 5
const start = Date.UTC(2026, 10, 13)

/** `DAYS` days, newest first, `PER_DAY` entries each: 10,000 entries. */
const rows: TransactionRow[] = Array.from({ length: DAYS * PER_DAY }, (_, i) => {
  const day = Math.floor(i / PER_DAY)
  return {
    id: `t-${i}`,
    kind: TransactionKind.EXPENSE,
    amount: -450,
    currency: "EUR",
    accountAmount: -450,
    accountCurrency: "EUR",
    converted: false,
    memo: i % 2 === 0 ? `coffee ${i}` : `tea ${i}`,
    date: new Date(start - day * 86_400_000).toISOString().slice(0, 10),
    accountId: "a-eur",
    accountName: "Wallet",
    categoryId: "c-coffee",
    categoryParentId: null,
    categoryName: "Coffee",
    author: "You",
    queued: false,
    createdAt: "2026-11-13T08:00:00.000Z",
  }
})

const props: TransactionsScreenProps = {
  group: { id: "g-home", name: "Home", canWrite: true },
  rows,
  deleted: null,
  accounts: [{ id: "a-eur", name: "Wallet", currency: "EUR", archived: false }],
  categories: [],
  loading: false,
  loaded: true,
  offline: false,
  listError: null,
  filters: NO_FILTERS,
  today: "2026-11-13",
  newKey: "T",
}

const drawnRows = () => document.querySelectorAll("li[data-e2e^=transaction-]").length
const drawnDays = () => document.querySelectorAll("section h2").length

describe("TransactionsScreen with 10,000 entries", () => {
  it("draws only the days near the top, newest first", async () => {
    root = document.createElement("div")
    document.body.append(root)
    await act(() => render(<TransactionsScreen {...props} />, root!))
    expect(drawnDays()).toBeGreaterThan(0)
    expect(drawnDays()).toBeLessThan(40)
    expect(drawnRows()).toBeLessThan(200)
    expect(document.querySelector("section h2")!.textContent).toBe("Today")
  })

  it("keeps that bound when a filter narrows the list", async () => {
    root = document.createElement("div")
    document.body.append(root)
    await act(() => render(<TransactionsScreen {...props} />, root!))
    const filters = { ...NO_FILTERS, q: "coffee" }
    await act(() => render(<TransactionsScreen {...props} filters={filters} />, root!))
    expect(drawnRows()).toBeGreaterThan(0)
    expect(drawnRows()).toBeLessThan(200)
    expect(drawnDays()).toBeLessThan(40)
  })
})
