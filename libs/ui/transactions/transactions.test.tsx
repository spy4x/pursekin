/**
 * The transactions list and the transaction editor in a browser DOM (happy-dom): the filters, the
 * day headings, each empty state, converted and same-currency rows, the deleted view, the
 * categories an expense or an income may take, the missing rate, and what a viewer sees.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { LIST_GLOBALS } from "../shell/list-testing.ts"
import { render, type VNode } from "preact"
import { useState } from "preact/hooks"
import { act } from "preact/test-utils"
import { CategoryKind } from "@domain/categories"
import { entryChange, TransactionKind } from "@domain/transactions"
import { FormatContext } from "@spy4x/preact-ui/format"
import { createFormatters } from "@spy4x/time/format"
import { TransactionsScreen, type TransactionsScreenProps } from "./transactions-screen.tsx"
import {
  categoryGroups,
  type TransactionEditorErrors,
  TransactionEditorScreen,
  type TransactionEditorScreenProps,
} from "./transaction-editor-screen.tsx"
import {
  byDay,
  filterTransactions,
  hasFilters,
  NO_FILTERS,
  type TransactionCategory,
  type TransactionRow,
} from "./transaction-parts.tsx"
import type { TagRow } from "../notes/tag-parts.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = {
  document: globalThis.document,
  FormData: globalThis.FormData,
  location: globalThis.location,
  getComputedStyle: globalThis.getComputedStyle,
}

beforeAll(() => {
  // Preact draws into `document`; a form is read with the DOM's own FormData, a link is routed
  // only on the page's own origin, and a dropdown reads styles.
  Object.assign(globalThis, {
    ...LIST_GLOBALS,
    document: window.document,
    FormData: window.FormData,
    location: window.location,
    getComputedStyle: window.getComputedStyle.bind(window),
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

async function mount(node: VNode): Promise<void> {
  root = document.createElement("div")
  document.body.append(root)
  await act(() => render(node, root!))
}

/** An element's text without the marks that isolate a name's direction. */
function text(element: Element | null): string {
  return (element?.textContent ?? "").replace(/[⁨⁩]/g, "")
}

const has = (selector: string) => document.querySelector(selector) !== null

/** What the link of a row is described by: the text of each element it names, in order. */
function description(row: string): string[] | null {
  const ids = document.querySelector(`[data-e2e=${row}] a`)!.getAttribute("aria-describedby")
  return ids === null ? null : ids.split(" ").map((id) => {
    const named = document.querySelectorAll(`[id="${id}"]`)
    expect(named.length).toBe(1)
    return text(named[0])
  })
}

async function click(element: Element): Promise<void> {
  await act(() => {
    element.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, cancelable: true }) as unknown as Event,
    )
  })
}

const home = { id: "019a0000-0000-7000-8000-000000000001", name: "Home", canWrite: true }
const viewerOfHome = { ...home, canWrite: false }

const euros = { id: "a-eur", name: "Wallet", currency: "EUR", archived: false }
const dollars = { id: "a-usd", name: "Card", currency: "USD", archived: false }

const food: TransactionCategory = {
  id: "c-food",
  name: "Food",
  parentId: null,
  kind: CategoryKind.EXPENSE,
  archived: false,
}
const coffee: TransactionCategory = { ...food, id: "c-coffee", name: "Coffee", parentId: food.id }
const travel: TransactionCategory = { ...food, id: "c-travel", name: "Travel" }
const oldHobby: TransactionCategory = { ...food, id: "c-hobby", name: "Hobby", archived: true }
const salary: TransactionCategory = {
  ...food,
  id: "c-salary",
  name: "Salary",
  kind: CategoryKind.INCOME,
}
const categories = [food, coffee, travel, oldHobby, salary]

function row(over: Partial<TransactionRow> & Pick<TransactionRow, "id">): TransactionRow {
  return {
    kind: TransactionKind.EXPENSE,
    amount: -450,
    currency: "EUR",
    accountAmount: -450,
    accountCurrency: "EUR",
    converted: false,
    memo: "",
    date: "2026-11-13",
    accountId: euros.id,
    accountName: euros.name,
    categoryId: coffee.id,
    categoryParentId: food.id,
    categoryName: "Food › Coffee",
    author: "You",
    queued: false,
    createdAt: "2026-11-13T08:00:00.000Z",
    ...over,
  }
}

const latte = row({ id: "t-latte", memo: "Oat latte at the corner" })
const train = row({
  id: "t-train",
  amount: -2000,
  currency: "USD",
  accountAmount: -1850,
  converted: true,
  memo: "Train to the airport",
  date: "2026-11-12",
  categoryId: travel.id,
  categoryParentId: null,
  categoryName: "Travel",
})
const pay = row({
  id: "t-pay",
  kind: TransactionKind.INCOME,
  amount: 300000,
  accountAmount: 300000,
  date: "2026-11-01",
  accountId: dollars.id,
  accountName: dollars.name,
  currency: "USD",
  accountCurrency: "USD",
  categoryId: salary.id,
  categoryParentId: null,
  categoryName: "Salary",
})

const householdTags: TagRow[] = [
  { id: "tag-a", name: "Trip", color: "#2563eb" },
  { id: "tag-b", name: "Work", color: "#16a34a" },
  { id: "tag-c", name: "Gifts", color: "#db2777" },
  { id: "tag-d", name: "Rent", color: "#4b5563" },
]

const listDefaults: TransactionsScreenProps = {
  group: home,
  rows: [latte, train, pay],
  deleted: null,
  accounts: [euros, dollars],
  categories,
  loading: false,
  loaded: true,
  offline: false,
  listError: null,
  filters: NO_FILTERS,
  today: "2026-11-13",
  newKey: "T",
}

const noErrors: TransactionEditorErrors = {
  amount: null,
  currency: null,
  accountAmount: null,
  account: null,
  category: null,
  date: null,
  memo: null,
  parts: null,
  form: null,
  noRate: false,
  plan: null,
}

/** A fixed locale for a date in words: the default follows the machine, and CI's differs. */
const britishFormat = createFormatters({
  locale: `en-GB`,
  timeZone: `Europe/Berlin`,
  hourCycle: `h23`,
})

const editorDefaults: TransactionEditorScreenProps = {
  group: home,
  loading: false,
  notFound: false,
  transaction: null,
  value: {
    kind: TransactionKind.EXPENSE,
    amount: null,
    currency: "EUR",
    accountAmount: null,
    accountId: euros.id,
    categoryId: coffee.id,
    date: "2026-11-13",
    memo: "",
    tagIds: [],
    parts: [],
  },
  errors: noErrors,
  accounts: [euros, dollars],
  categories,
  saving: false,
  dirty: false,
}

describe("filterTransactions", () => {
  it("finds every word of the search in a memo, ignoring case and order", () => {
    const found = filterTransactions([latte, train, pay], { ...NO_FILTERS, q: "  CORNER oat " })
    expect(found.map((r) => r.id)).toEqual([latte.id])
  })

  it("keeps a subcategory's entries under its parent's filter", () => {
    const found = filterTransactions([latte, train, pay], { ...NO_FILTERS, categoryId: food.id })
    expect(found.map((r) => r.id)).toEqual([latte.id])
  })

  describe("an entry split into parts (#709)", () => {
    // Travel (own category) and Coffee, a subcategory of Food: the row lists both and Food.
    const split = row({
      id: "t-split",
      categoryId: travel.id,
      categoryParentId: null,
      partCategoryIds: [travel.id, coffee.id, food.id],
    })
    const kept = (categoryId: string, rows = [split, train, pay]) =>
      filterTransactions(rows, { ...NO_FILTERS, categoryId }).map((r) => r.id)

    it("keeps it under the category of one of its parts", () => {
      expect(kept(coffee.id)).toEqual([split.id])
    })

    it("keeps it under the parent of one of its parts' categories", () => {
      expect(kept(food.id)).toEqual([split.id])
    })

    it("leaves it out under a category none of its parts use", () => {
      expect(kept(oldHobby.id)).toEqual([])
    })

    it("filters an entry with no parts, as an old copy has it, by its own category only", () => {
      expect(kept(coffee.id, [latte])).toEqual([latte.id])
      expect(kept(travel.id, [latte])).toEqual([])
    })
  })

  it("keeps the entries on both ends of the date range", () => {
    const found = filterTransactions([latte, train, pay], {
      ...NO_FILTERS,
      from: "2026-11-01",
      to: "2026-11-12",
    })
    expect(found.map((r) => r.id)).toEqual([train.id, pay.id])
  })

  it("keeps only the chosen account and kind", () => {
    const rows = [latte, train, pay]
    expect(filterTransactions(rows, { ...NO_FILTERS, accountId: dollars.id }).map((r) => r.id))
      .toEqual([pay.id])
    expect(
      filterTransactions(rows, { ...NO_FILTERS, kind: TransactionKind.INCOME }).map((r) => r.id),
    ).toEqual([pay.id])
  })

  describe("counted as the ledger counts, by the kind of the category", () => {
    // Groceries cost 200 and 50 was refunded into the same expense category; pay is income.
    const bought = row({ id: "t-buy", categoryKinds: [CategoryKind.EXPENSE] })
    const refund = row({
      id: "t-refund",
      kind: TransactionKind.INCOME,
      categoryKinds: [CategoryKind.EXPENSE],
    })
    const salary = row({
      id: "t-salary",
      kind: TransactionKind.INCOME,
      categoryKinds: [CategoryKind.INCOME],
    })
    const transfer = {
      id: "t-move",
      date: bought.date,
      memo: "",
      fromAccountId: euros.id,
      toAccountId: dollars.id,
    } as unknown as TransactionRow
    const kept = (counts: CategoryKind) =>
      filterTransactions([bought, refund, salary, transfer], { ...NO_FILTERS, counts })
        .map((r) => r.id)

    it("lists a refund with the spending", () => {
      expect(kept(CategoryKind.EXPENSE)).toEqual(["t-buy", "t-refund"])
    })

    it("leaves a refund out of the income", () => {
      expect(kept(CategoryKind.INCOME)).toEqual(["t-salary"])
    })

    it("lists a split entry under each side one of its parts counts on", () => {
      const split = row({
        id: "t-split",
        kind: TransactionKind.INCOME,
        categoryKinds: [CategoryKind.INCOME, CategoryKind.EXPENSE],
      })
      for (const counts of [CategoryKind.INCOME, CategoryKind.EXPENSE]) {
        expect(filterTransactions([split], { ...NO_FILTERS, counts })).toEqual([split])
      }
    })

    it("counts as a filter that Clear filters takes away", () => {
      expect(hasFilters({ ...NO_FILTERS, counts: CategoryKind.EXPENSE })).toBe(true)
    })
  })

  it("keeps only the entries that carry the chosen tag, and no transfer", () => {
    // Only what `filterTransactions` reads of a transfer: its id, date, memo and accounts.
    const transfer = {
      id: "t-move",
      date: "2026-11-13",
      memo: "",
      fromAccountId: euros.id,
      toAccountId: dollars.id,
    } as unknown as TransactionRow
    const rows = [{ ...latte, tagIds: ["tag-trip", "tag-work"] }, train, transfer, {
      ...pay,
      tagIds: ["tag-work"],
    }]
    expect(filterTransactions(rows, { ...NO_FILTERS, tagId: "tag-trip" }).map((r) => r.id))
      .toEqual([latte.id])
    expect(filterTransactions(rows, { ...NO_FILTERS, tagId: "tag-work" }).map((r) => r.id))
      .toEqual([latte.id, pay.id])
  })
})

describe("byDay", () => {
  it("puts each day's entries under one heading, in the list's order", () => {
    const second = row({ id: "t-second" })
    expect(byDay([latte, second, train]).map((day) => [day.date, day.rows.map((r) => r.id)]))
      .toEqual([["2026-11-13", [latte.id, second.id]], ["2026-11-12", [train.id]]])
  })
})

describe("categoryGroups", () => {
  it("offers an expense its live expense categories only, by full name", () => {
    const groups = categoryGroups(TransactionKind.EXPENSE, [...categories].reverse(), null)
    expect(groups.own.map((c) => c.label)).toEqual(["Food", "Food › Coffee", "Travel"])
    expect(groups.refund).toEqual([])
  })

  it("offers an income its income categories, then the expense ones as a refund", () => {
    const groups = categoryGroups(TransactionKind.INCOME, categories, null)
    expect(groups.own.map((c) => c.label)).toEqual(["Salary"])
    expect(groups.refund.map((c) => c.label)).toEqual(["Food", "Food › Coffee", "Travel"])
  })

  it("keeps an archived category the entry already has", () => {
    const groups = categoryGroups(TransactionKind.EXPENSE, categories, oldHobby.id)
    expect(groups.own.map((c) => c.id)).toContain(oldHobby.id)
  })
})

describe("TransactionsScreen", () => {
  it("draws each day under Today, Yesterday or its date, and names each row for a screen reader", async () => {
    await mount(<TransactionsScreen {...listDefaults} />)
    const headings = [...document.querySelectorAll("section h2")].map(text)
    expect(headings[0]).toBe("Today")
    expect(headings[1]).toBe("Yesterday")
    expect(headings).toHaveLength(3)
    const first = document.querySelector("[data-e2e=transaction-t-latte] a")!
    expect(first.getAttribute("aria-label")).toBe("Expense of €4.50 in Food › Coffee, Today")
    expect(first.getAttribute("href")).toBe("/transactions/t-latte")
  })

  it("shows a split row's first category with how many others, in the row and its name", async () => {
    const split = row({ id: "t-split", otherParts: 2 })
    await mount(<TransactionsScreen {...listDefaults} rows={[split, latte]} />)
    // The category is isolated for bidirectional text; those marks are not read aloud or drawn.
    const plain = (value: string | null | undefined) =>
      (value ?? ``).replace(/[\u2066-\u2069]/g, ``)
    const category = (id: string) =>
      plain(
        text(
          document.querySelector(`[data-e2e=transaction-${id}] [data-e2e=transaction-category]`),
        ),
      )
    expect(category(`t-split`)).toBe("Food › Coffee + 2 more")
    expect(
      plain(document.querySelector("[data-e2e=transaction-t-split] a")!.getAttribute("aria-label")),
    ).toBe("Expense of €4.50 in Food › Coffee + 2 more, Today")
    expect(category(`t-latte`)).toBe("Food › Coffee")
    // A <bdi> around the whole text would lay "+ 2 more" out left to right in Arabic.
    expect(
      document.querySelector("[data-e2e=transaction-t-split] [data-e2e=transaction-category] bdi"),
    )
      .toBeNull()
  })

  it("shows a converted entry's account amount marked converted, and none for the account's own currency", async () => {
    await mount(<TransactionsScreen {...listDefaults} />)
    expect(
      text(
        document.querySelector(
          "[data-e2e=transaction-t-train] [data-e2e=transaction-account-amount]",
        ),
      ),
    )
      .toBe("-€18.50 in Wallet · converted")
    expect(has("[data-e2e=transaction-t-latte] [data-e2e=transaction-account-amount]")).toBe(false)
  })

  it("says a queued converted entry is converted once back online", async () => {
    await mount(
      <TransactionsScreen
        {...listDefaults}
        rows={[{ ...train, queued: true, accountAmount: 0 }]}
      />,
    )
    expect(text(document.querySelector("[data-e2e=transaction-account-amount]")))
      .toBe("Converted when back online")
  })

  it("marks an entry refused for a deleted account, offering another account or Discard", async () => {
    const discarded: string[] = []
    await mount(
      <TransactionsScreen
        {...listDefaults}
        rows={[{ ...latte, queued: true, gone: "account" }, train]}
        onDiscard={(id) => {
          discarded.push(id)
          return Promise.resolve()
        }}
      />,
    )
    const conflicts = document.querySelectorAll("[data-e2e=transaction-conflict]")
    expect(conflicts.length).toBe(1)
    const message = document.querySelector("[data-e2e=transaction-conflict-message]")!
    expect(text(message)).toBe(
      "Its account was deleted while you were offline. Pick another account, or discard this transaction.",
    )
    expect(description(`transaction-${latte.id}`)).toEqual([
      "Oat latte at the corner · Wallet · You",
      text(message),
    ])
    const pick = document.querySelector("[data-e2e=transaction-conflict-pick]")!
    expect(text(pick)).toBe("Pick another account")
    // The editor opens on the account field, the one to fix.
    expect(pick.getAttribute("href")).toBe(`/transactions/${latte.id}?field=account`)
    // Discard asks first; Cancel keeps the entry.
    const discard = document.querySelector("[data-e2e=transaction-conflict-discard]")!
    await click(discard)
    expect(has("[data-e2e=transaction-discard-dialog]")).toBe(true)
    await click(document.querySelector("[data-e2e=transaction-discard-cancel]")!)
    expect(has("[data-e2e=transaction-discard-dialog]")).toBe(false)
    expect(discarded).toEqual([])
    // Confirming discards it.
    await click(discard)
    await click(document.querySelector("[data-e2e=transaction-discard-confirm]")!)
    expect(has("[data-e2e=transaction-discard-dialog]")).toBe(false)
    expect(discarded).toEqual([latte.id])
  })

  it("moves focus to the next row after a discard, and to the heading when no row is left", async () => {
    const gone = { ...latte, queued: true, gone: "account" as const }
    const list = (rows: TransactionRow[]) => (
      <TransactionsScreen
        {...listDefaults}
        rows={rows}
        onDiscard={() => Promise.resolve()}
      />
    )
    const discardFirst = async () => {
      await click(document.querySelector("[data-e2e=transaction-conflict-discard]")!)
      await click(document.querySelector("[data-e2e=transaction-discard-confirm]")!)
    }
    await mount(list([gone, train]))
    await discardFirst()
    await act(() => render(list([train]), root!))
    // Compared by name: a failed match of two elements would print the whole DOM.
    const focused = () => document.activeElement
    expect(focused()?.getAttribute("data-e2e")).toBe("transaction-row")
    expect(focused()?.closest("li")?.getAttribute("data-e2e")).toBe(`transaction-${train.id}`)

    await act(() => render(list([gone]), root!))
    await discardFirst()
    await act(() => render(list([]), root!))
    const heading = document.querySelector("h1")!
    expect(focused()?.tagName).toBe("H1")
    // A heading takes focus in a browser only with a tabindex; happy-dom does not check.
    expect(heading.getAttribute("tabindex")).toBe("-1")
  })

  it("keeps an entry whose discard failed and says so under it", async () => {
    await mount(
      <TransactionsScreen
        {...listDefaults}
        rows={[{ ...latte, queued: true, gone: "account" }]}
        onDiscard={() => Promise.reject(new Error("IndexedDB is gone"))}
      />,
    )
    await click(document.querySelector("[data-e2e=transaction-conflict-discard]")!)
    await click(document.querySelector("[data-e2e=transaction-discard-confirm]")!)
    await act(() => Promise.resolve())
    const failed = document.querySelector("[data-e2e=transaction-discard-failed]")
    expect(failed?.getAttribute("role")).toBe("alert")
    expect(text(failed)).toBe("Couldn't discard the transaction. Try again.")
    expect(has(`[data-e2e=transaction-${latte.id}]`)).toBe(true)
  })

  it("names the category, not the account, for an entry refused for a deleted category", async () => {
    await mount(
      <TransactionsScreen
        {...listDefaults}
        rows={[{ ...latte, queued: true, gone: "category" }]}
      />,
    )
    expect(text(document.querySelector("[data-e2e=transaction-conflict-message]")))
      .toContain("Its category was deleted")
    expect(text(document.querySelector("[data-e2e=transaction-conflict-pick]")))
      .toBe("Pick another category")
    // A viewer, or a list with nothing to discard with, offers no Discard.
    expect(has("[data-e2e=transaction-conflict-discard]")).toBe(false)
  })

  it("shows and announces T on New transaction while its key works", async () => {
    await mount(<TransactionsScreen {...listDefaults} />)
    const action = document.querySelector("[data-e2e=transaction-new]")!
    expect(action.getAttribute("aria-keyshortcuts")).toBe("T")
    expect(action.nextElementSibling?.querySelector("[data-hotkey-hint]")?.textContent).toBe("T")
  })

  it("shows and announces no key on New transaction where its key does nothing", async () => {
    await mount(<TransactionsScreen {...listDefaults} newKey={undefined} />)
    const action = document.querySelector("[data-e2e=transaction-new]")!
    expect(action.hasAttribute("aria-keyshortcuts")).toBe(false)
    expect(document.querySelector("[data-hotkey-hint]")).toBe(null)
  })

  it("offers a viewer no New transaction, so no key either, while the key works", async () => {
    await mount(<TransactionsScreen {...listDefaults} group={viewerOfHome} />)
    expect(document.querySelectorAll("[data-hotkey-hint], [aria-keyshortcuts]").length).toBe(0)
  })

  it("offers an editor Add transaction and the deleted view, and a viewer neither", async () => {
    await mount(<TransactionsScreen {...listDefaults} />)
    expect(has("[data-e2e=transaction-new]")).toBe(true)
    expect(has("[data-e2e=transactions-show-deleted]")).toBe(true)
    expect(has("[data-e2e=transactions-read-only]")).toBe(false)
    await act(() => render(null, root!))

    await mount(<TransactionsScreen {...listDefaults} group={viewerOfHome} />)
    expect(has("[data-e2e=transaction-new]")).toBe(false)
    expect(has("[data-e2e=transactions-show-deleted]")).toBe(false)
    expect(has("[data-e2e=transactions-read-only]")).toBe(true)
  })

  it("asks an editor with no entries for the first one, naming its key", async () => {
    await mount(<TransactionsScreen {...listDefaults} rows={[]} />)
    const empty = text(document.querySelector("[data-e2e=transactions-empty]"))
    expect(empty).toContain("Add your first transaction")
    expect(empty).toContain("Press T on any page to add one.")
    expect(has("[data-e2e=transaction-new-empty]")).toBe(true)
    expect(has("[data-e2e=transactions-filter-bar]")).toBe(false)
  })

  it("names no key in the first-run hint where the key does nothing", async () => {
    await mount(<TransactionsScreen {...listDefaults} rows={[]} newKey={undefined} />)
    const empty = text(document.querySelector("[data-e2e=transactions-empty]"))
    expect(empty).toContain("a coffee, the rent, a salary.")
    expect(empty).not.toContain("Press")
    expect(has("[data-e2e=transaction-new-empty]")).toBe(true)
  })

  it("tells a viewer with no entries there are none, with nothing to add", async () => {
    await mount(<TransactionsScreen {...listDefaults} rows={[]} group={viewerOfHome} />)
    expect(text(document.querySelector("[data-e2e=transactions-empty]"))).toBe(
      "No transactions yet",
    )
    expect(has("[data-e2e=transaction-new-empty]")).toBe(false)
  })

  it("sends an editor without a live account to add one first", async () => {
    await mount(
      <TransactionsScreen {...listDefaults} rows={[]} accounts={[{ ...euros, archived: true }]} />,
    )
    expect(has("[data-e2e=transactions-no-account]")).toBe(true)
    expect(document.querySelector("[data-e2e=transactions-add-account]")?.getAttribute("href"))
      .toBe("/accounts/new")
  })

  it("names the card's filter as a chip that can be taken off", async () => {
    const changes: unknown[] = []
    await mount(
      <TransactionsScreen
        {...listDefaults}
        filters={{ ...NO_FILTERS, counts: CategoryKind.EXPENSE }}
        onFiltersChange={(next) => changes.push(next)}
      />,
    )
    const remove = document.querySelector("[aria-label='Remove the Spending filter']")!
    expect(text(remove.parentElement)).toBe("Counted as: Spending")

    await click(remove)

    expect(changes).toEqual([{ counts: null }])
  })

  it("names the search that found nothing and clears it on Clear search", async () => {
    const changes: unknown[] = []
    await mount(
      <TransactionsScreen
        {...listDefaults}
        filters={{ ...NO_FILTERS, q: "pizza" }}
        onFiltersChange={(next) => changes.push(next)}
      />,
    )
    expect(text(document.querySelector("[data-e2e=transactions-search-empty]"))).toContain(
      `No transactions match "pizza"`,
    )
    await click(document.querySelector("[data-e2e=transactions-clear-search]")!)
    expect(changes).toEqual([{ q: "" }])
  })

  it("shows a row's first three tags and +N, reads their names after the row's name, and offers a Tag filter", async () => {
    await mount(
      <TransactionsScreen
        {...listDefaults}
        rows={[{ ...latte, tagIds: ["tag-a", "tag-b", "tag-c", "tag-d"] }, train, pay]}
        tags={householdTags}
      />,
    )
    const tagged = "[data-e2e=transaction-t-latte]"
    expect(document.querySelectorAll(`${tagged} [data-e2e=note-tag]`)).toHaveLength(3)
    expect(text(document.querySelector(`${tagged} [data-e2e=note-tags-more]`))).toContain("1")
    expect(description("transaction-t-latte")).toEqual([
      "Oat latte at the corner · Wallet · You",
      "Trip, Work, Gifts, Rent",
    ])
    expect(has("[data-e2e=transaction-t-train] [data-e2e=transaction-tags]")).toBe(false)
    expect(has("[data-e2e=filter-tag]")).toBe(true)
  })

  it("describes a row by its memo line, then the account's amount, tags and refusal", async () => {
    const byHand = { ...train, id: "t-hand", converted: false, memo: "" }
    const queued = { ...train, id: "t-queued", queued: true, accountAmount: 0 }
    const all = { ...queued, id: "t-all", gone: "account" as const, tagIds: ["tag-a"] }
    await mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionsScreen
          {...listDefaults}
          rows={[latte, train, byHand, queued, all]}
          tags={householdTags}
        />
      </FormatContext.Provider>,
    )
    const meta = "Train to the airport · Wallet · You"
    expect(description("transaction-t-latte")).toEqual(["Oat latte at the corner · Wallet · You"])
    expect(description("transaction-t-train")).toEqual([meta, "-€18.50 in Wallet · converted"])
    expect(description("transaction-t-hand")).toEqual(["Wallet · You", "-€18.50 in Wallet"])
    expect(description("transaction-t-queued")).toEqual([meta, "Converted when back online"])
    expect(description("transaction-t-all")).toEqual([
      meta,
      "Converted when back online",
      "Trip",
      "Its account was deleted while you were offline. Pick another account, or discard this transaction.",
    ])
  })

  it("offers no Tag filter to a household without tags", async () => {
    await mount(<TransactionsScreen {...listDefaults} />)
    expect(has("[data-e2e=filter-tag]")).toBe(false)
  })

  it("says the filters match nothing and clears them on Clear filters", async () => {
    let cleared = 0
    await mount(
      <TransactionsScreen
        {...listDefaults}
        filters={{ ...NO_FILTERS, from: "2027-01-01" }}
        onClearFilters={() => cleared++}
      />,
    )
    expect(has("[data-e2e=transactions-filtered-empty]")).toBe(true)
    await click(document.querySelector("[data-e2e=transactions-clear-filters]")!)
    expect(cleared).toBe(1)
  })

  it("says the device has no copy yet when it is offline and never read the list", async () => {
    await mount(<TransactionsScreen {...listDefaults} rows={[]} loaded={false} offline />)
    expect(has("[data-e2e=transactions-no-copy]")).toBe(true)
  })

  it("shows no-copy when offlineUnavailable is true even if loaded is false and offline is false", async () => {
    await mount(
      <TransactionsScreen {...listDefaults} rows={[]} loaded={false} offlineUnavailable />,
    )
    expect(has("[data-e2e=transactions-no-copy]")).toBe(true)
  })

  it("shows the normal empty state for a saved empty copy offline", async () => {
    await mount(
      <TransactionsScreen
        {...listDefaults}
        rows={[]}
        loaded
        offline
        offlineUnavailable={false}
      />,
    )
    expect(has("[data-e2e=transactions-no-copy]")).toBe(false)
    expect(has("[data-e2e=transactions-empty]")).toBe(true)
  })

  it("shows filtered-empty instead of no-copy when offline has rows that filters hide", async () => {
    await mount(
      <TransactionsScreen
        {...listDefaults}
        loaded={false}
        offline
        filters={{ ...NO_FILTERS, from: "2027-01-01" }}
      />,
    )
    expect(has("[data-e2e=transactions-no-copy]")).toBe(false)
    expect(has("[data-e2e=transactions-filtered-empty]")).toBe(true)
  })

  it("lists deleted entries with Restore, naming each, and restores the one pressed", async () => {
    const restored: string[] = []
    await mount(
      <TransactionsScreen
        {...listDefaults}
        deleted={[{ ...latte, deletedAt: "2026-11-13T09:00:00.000Z" }]}
        onRestore={(id) => restored.push(id)}
      />,
    )
    expect(text(document.querySelector("h1"))).toBe("Deleted transactions")
    expect(text(document.querySelector("[data-e2e=transactions-deleted-hint]"))).toContain(
      "after 30 days",
    )
    const restore = document.querySelector("[data-e2e=transaction-restore]")!
    expect(restore.getAttribute("aria-label")).toBe("Restore €4.50 in Food › Coffee")
    await click(restore)
    expect(restored).toEqual([latte.id])
  })

  it("says a full deleted list leaves older ones out, and how to bring back a large import", async () => {
    const deleted = [{ ...latte, deletedAt: "2026-11-13T09:00:00.000Z" }]
    await mount(<TransactionsScreen {...listDefaults} deleted={deleted} deletedFull />)
    const note = text(document.querySelector("[data-e2e=transactions-deleted-full]"))
    expect(note).toContain("latest 200 transactions and 200 transfers")
    expect(note).toContain("import its file again")
  })

  it("says nothing about a limit while the deleted list is not full", async () => {
    const deleted = [{ ...latte, deletedAt: "2026-11-13T09:00:00.000Z" }]
    await mount(<TransactionsScreen {...listDefaults} deleted={deleted} />)
    expect(has("[data-e2e=transactions-deleted-hint]")).toBe(true)
    expect(has("[data-e2e=transactions-deleted-full]")).toBe(false)
  })

  it("says there are no deleted entries when the deleted view is empty", async () => {
    await mount(<TransactionsScreen {...listDefaults} deleted={[]} />)
    expect(text(document.querySelector("[data-e2e=transactions-filter-bar]"))).toBe("")
    expect(text(root!)).toContain("No deleted transactions")
  })
})

describe("TransactionEditorScreen", () => {
  it("puts focus on the amount, so typing an amount and pressing Enter adds the entry", async () => {
    await mount(<TransactionEditorScreen {...editorDefaults} />)
    expect(document.activeElement?.closest("[data-e2e=transaction-amount-field]")).not.toBe(null)
    expect(text(document.querySelector("[data-e2e=transaction-save]"))).toBe("Add transaction")
  })

  it("puts focus on the currency picker when the entry opens with no currency", async () => {
    await mount(
      <TransactionEditorScreen
        {...editorDefaults}
        value={{ ...editorDefaults.value, currency: null }}
      />,
    )
    expect(document.activeElement?.id).toBe("transaction-currency")
    await act(() => render(null, root!))

    // With a currency the amount still takes the focus.
    await mount(<TransactionEditorScreen {...editorDefaults} />)
    expect(document.activeElement?.closest("[data-e2e=transaction-amount-field]")).not.toBe(null)
  })

  it("puts focus on the account or category to fix, when opened for that", async () => {
    await mount(<TransactionEditorScreen {...editorDefaults} focusField="account" />)
    expect(document.activeElement?.getAttribute("data-e2e")).toBe("transaction-account")
    await act(() => render(null, root!))
    await mount(<TransactionEditorScreen {...editorDefaults} focusField="category" />)
    expect(document.activeElement?.id).toBe("transaction-category")
  })

  it("moves focus to the currency picker when a refused save lacks a currency", async () => {
    const editor = (over: Partial<TransactionEditorScreenProps>) => (
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen {...editorDefaults} {...over} />
      </FormatContext.Provider>
    )
    const currency = { text: "Choose a currency." }
    const amount = { text: "Enter an amount." }
    const noCurrency = { ...editorDefaults.value, amount: 450, currency: null }
    await mount(editor({ value: noCurrency }))
    await act(() => render(editor({ value: noCurrency, errors: { ...noErrors, currency } }), root!))
    expect(document.activeElement?.id).toBe("transaction-currency")
    expect(document.activeElement?.getAttribute("aria-invalid")).toBe("true")
    expect(text(document.querySelector("#transaction-currency-error"))).toBe("Choose a currency.")
    await act(() => render(null, root!))

    // With no currency the amount is disabled and cannot take the focus.
    const empty = { ...noCurrency, amount: null }
    await mount(editor({ value: empty }))
    await act(() =>
      render(editor({ value: empty, errors: { ...noErrors, amount, currency } }), root!)
    )
    expect(document.activeElement?.id).toBe("transaction-currency")
    await act(() => render(null, root!))

    // The currency comes before the account, so it is asked for first.
    await mount(editor({ value: noCurrency }))
    const account = { text: "Choose an account." }
    await act(() =>
      render(editor({ value: noCurrency, errors: { ...noErrors, currency, account } }), root!)
    )
    expect(document.activeElement?.id).toBe("transaction-currency")
  })

  /** The select's chosen option: its value, its words and whether it can be picked. */
  const chosen = (selector: string) => {
    const select = document.querySelector<HTMLSelectElement>(selector)!
    const option = select.options[select.selectedIndex]
    return { value: select.value, text: option?.textContent, disabled: option?.disabled }
  }

  it("shows a disabled Choose an account, focused, when the entry's account was deleted", async () => {
    await mount(
      <TransactionEditorScreen
        {...editorDefaults}
        value={{ ...editorDefaults.value, accountId: "a-gone" }}
        focusField="account"
      />,
    )
    expect(chosen("[data-e2e=transaction-account]")).toEqual({
      value: "",
      text: "Choose an account",
      disabled: true,
    })
    expect(document.activeElement?.getAttribute("data-e2e")).toBe("transaction-account")
  })

  it("shows Choose an account on a new entry with no account yet", async () => {
    await mount(
      <TransactionEditorScreen
        {...editorDefaults}
        value={{ ...editorDefaults.value, accountId: null }}
      />,
    )
    expect(chosen("[data-e2e=transaction-account]")).toEqual({
      value: "",
      text: "Choose an account",
      disabled: true,
    })
  })

  it("selects the entry's account and offers no placeholder when the account exists", async () => {
    await mount(<TransactionEditorScreen {...editorDefaults} />)
    expect(chosen("[data-e2e=transaction-account]").value).toBe(euros.id)
    expect(has("[data-e2e=transaction-account] option[value='']")).toBe(false)
  })

  it("leaves the account check to the editor, not the browser's bubble, so Save says what to fix", async () => {
    await mount(<TransactionEditorScreen {...editorDefaults} />)
    const select = document.querySelector<HTMLSelectElement>("[data-e2e=transaction-account]")!
    expect(select.required).toBe(false)
    expect(select.getAttribute("aria-required")).toBe("true")
  })

  it("selects Choose a category when the entry's category was deleted", async () => {
    await mount(
      <TransactionEditorScreen
        {...editorDefaults}
        value={{ ...editorDefaults.value, categoryId: "c-gone" }}
      />,
    )
    expect(chosen("[data-e2e=transaction-category]")).toMatchObject({
      value: "",
      text: "Choose a category",
    })
  })

  it("asks for no account amount in the account's own currency", async () => {
    await mount(<TransactionEditorScreen {...editorDefaults} />)
    expect(has("[data-e2e=transaction-account-amount-field]")).toBe(false)
  })

  it("asks for the account amount, required, when the server has no rate for the date", async () => {
    await mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen
          {...editorDefaults}
          value={{ ...editorDefaults.value, currency: "USD", amount: 2000 }}
          errors={{ ...noErrors, noRate: true }}
        />
      </FormatContext.Provider>,
    )
    const field = document.querySelector("[data-e2e=transaction-account-amount-field]")!
    expect(text(field)).toContain(
      "There's no exchange rate for USD on 13 November 2026 yet. Type what Wallet was charged in EUR.",
    )
    // The hint would tell the person to leave the field empty, which the error just refused.
    expect(text(field)).not.toContain("Leave it empty")
    expect(field.querySelector("input")?.required).toBe(true)
    expect(field.querySelector("label [aria-hidden=true]")?.textContent).toBe("*")
  })

  it("writes the date in words in the hint of a new foreign-currency entry, never as 2026-11-13", async () => {
    await mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen
          {...editorDefaults}
          value={{ ...editorDefaults.value, currency: "USD", amount: 2000 }}
        />
      </FormatContext.Provider>,
    )
    expect(text(document.querySelector("[data-e2e=transaction-account-amount-field]")))
      .toContain("convert at the rate of 13 November 2026.")
  })

  it("asks for the account's amount, never offering to leave it empty, where no rate converts it", async () => {
    await mount(
      <TransactionEditorScreen
        {...editorDefaults}
        value={{ ...editorDefaults.value, currency: "USD", amount: 2000 }}
        accountAmountRequired
      />,
    )
    const field = document.querySelector("[data-e2e=transaction-account-amount-field]")!
    expect(text(field)).not.toContain("Leave it empty")
    expect(text(field)).toContain("Type what the account was charged in its currency.")
    expect(field.querySelector("input")!.required).toBe(true)
  })

  it("writes the date in words in a converted entry's rate hint, never as 2026-11-12", async () => {
    await mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen
          {...editorDefaults}
          transaction={train}
          value={{
            ...editorDefaults.value,
            amount: 2000,
            currency: "USD",
            date: train.date,
          }}
        />
      </FormatContext.Provider>,
    )
    expect(text(document.querySelector("[data-e2e=transaction-account-amount-field]")))
      .toContain("Converted at the rate of 12 November 2026:")
  })

  it("lists expense categories under Refund on an income", async () => {
    await mount(
      <TransactionEditorScreen
        {...editorDefaults}
        value={{ ...editorDefaults.value, kind: TransactionKind.INCOME }}
      />,
    )
    const group = document.querySelector("[data-e2e=transaction-category] optgroup")!
    expect(group.getAttribute("label")).toBe("Refund to an expense category")
    expect([...group.querySelectorAll("option")].map(text)).toEqual([
      "Food",
      "Food › Coffee",
      "Travel",
    ])
  })

  it("offers the household's tags under the memo, and a tap adds one to the entry", async () => {
    const changes: unknown[] = []
    await mount(
      <TransactionEditorScreen
        {...editorDefaults}
        value={{ ...editorDefaults.value, tagIds: ["tag-a", "tag-gone"] }}
        tags={householdTags}
        onChange={(next) => changes.push(next)}
      />,
    )
    const picker = document.querySelector("[data-e2e=transaction-tags-picker]")!
    const chips = [...picker.querySelectorAll("button")]
    expect(chips.map(text)).toEqual(["Trip", "Work", "Gifts", "Rent"])
    await click(chips[1])
    expect(changes).toEqual([{ tagIds: ["tag-a", "tag-b"] }])
  })

  it("offers no tag picker to a household without tags", async () => {
    await mount(<TransactionEditorScreen {...editorDefaults} />)
    expect(has("[data-e2e=transaction-tags-picker]")).toBe(false)
  })

  it("hides Save on a saved entry until something changes", async () => {
    const saved = {
      ...editorDefaults,
      transaction: latte,
      value: { ...editorDefaults.value, amount: 450 },
    }
    await mount(<TransactionEditorScreen {...saved} />)
    expect(has("[data-e2e=transaction-save]")).toBe(false)
    await act(() => render(<TransactionEditorScreen {...saved} dirty />, root!))
    expect(text(document.querySelector("[data-e2e=transaction-save]"))).toBe("Save transaction")
  })

  it("offers Repeat this in a saved entry's menu, leading to the prefilled new rule", async () => {
    const saved = {
      ...editorDefaults,
      transaction: latte,
      value: { ...editorDefaults.value, amount: 450 },
    }
    await mount(<TransactionEditorScreen {...saved} repeatHref="/recurring/new?from=t-latte" />)
    await click(document.querySelector("[data-e2e=transaction-editor-menu]")!)
    const item = document.querySelector("[data-e2e=transaction-repeat]")!
    expect(text(item)).toBe("Repeat this")
    expect(item.getAttribute("href")).toBe("/recurring/new?from=t-latte")
  })

  it("shows a viewer the entry as text, its date in words, with no field, Save or menu", async () => {
    // A fixed locale: the default follows the machine, and CI's formats the date another way.
    const format = createFormatters({
      locale: `en-GB`,
      timeZone: `Europe/Berlin`,
      hourCycle: `h23`,
    })
    await mount(
      <FormatContext.Provider value={format}>
        <TransactionEditorScreen
          {...editorDefaults}
          group={viewerOfHome}
          transaction={train}
          value={{
            ...editorDefaults.value,
            amount: 2000,
            currency: "USD",
            categoryId: travel.id,
            memo: train.memo,
          }}
        />
      </FormatContext.Provider>,
    )
    expect(document.querySelectorAll("input, select, textarea")).toHaveLength(0)
    expect(has("[data-e2e=transaction-save]")).toBe(false)
    expect(has("[data-e2e=transaction-editor-menu]")).toBe(false)
    const facts = [...document.querySelectorAll("[data-e2e=transaction-facts] dt")].map(text)
    expect(facts).toEqual([
      "Kind",
      "Amount",
      "Amount in EUR",
      "Account",
      "Category",
      "Date",
      "Memo",
    ])
    const shown = [...document.querySelectorAll("[data-e2e=transaction-facts] dd")].map(text)
    expect(shown[facts.indexOf("Date")]).toBe("13 November 2026")
  })

  it("tells a viewer on the new page that only editors add entries", async () => {
    await mount(<TransactionEditorScreen {...editorDefaults} group={viewerOfHome} />)
    expect(text(document.querySelector("[data-e2e=transaction-read-only]"))).toBe(
      "Only editors can add transactions to Home.",
    )
    expect(has("[data-e2e=transaction-amount-field]")).toBe(false)
  })

  it("says an entry outside the household is not found", async () => {
    await mount(<TransactionEditorScreen {...editorDefaults} notFound />)
    expect(text(document.querySelector("[data-e2e=transaction-not-found]"))).toContain(
      "Transaction not found",
    )
  })
})

describe("TransactionEditorScreen, split into parts", () => {
  const part = (categoryId: string | null, amount: number | null) => ({ categoryId, amount })
  const split = (
    parts: ReturnType<typeof part>[],
    over: Partial<TransactionEditorScreenProps["value"]> = {},
  ) => ({ ...editorDefaults.value, amount: 1000, parts, ...over })
  const saveOf = () => document.querySelector<HTMLButtonElement>("[data-e2e=transaction-save]")!
  const mountSplit = (
    parts: ReturnType<typeof part>[],
    props: Partial<TransactionEditorScreenProps> = {},
    over: Partial<TransactionEditorScreenProps["value"]> = {},
  ) =>
    mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen {...editorDefaults} value={split(parts, over)} {...props} />
      </FormatContext.Provider>,
    )
  const left = () => text(document.querySelector("[data-e2e=transaction-parts-left]"))

  it(`explains a cleared total and split only under their own inputs`, async () => {
    const current = split([part(coffee.id, 401), part(food.id, 600)], {
      amount: 1001,
      currency: `USD`,
    })
    const value = entryChange(current, { currency: `JPY` }, {
      accountCurrency: () => `USD`,
      categoryKind: () => undefined,
    })
    const changes: Partial<TransactionEditorScreenProps["value"]>[] = []
    await mount(<TransactionEditorScreen {...editorDefaults} value={current} />)
    const total = document.querySelector(`#transaction-amount-hint [aria-live=polite]`)
    const first = document.querySelector(`#transaction-part-amount-0-hint [aria-live=polite]`)
    expect(total?.textContent).toBe(``)
    expect(first?.textContent).toBe(``)
    await act(() =>
      render(
        <TransactionEditorScreen
          {...editorDefaults}
          value={value}
          onChange={(next) => changes.push(next)}
        />,
        root!,
      )
    )
    expect(total?.textContent).toContain(`10.01`)
    expect(first?.textContent).toContain(`4.01`)
    for (
      const [id, amount] of [[`transaction-amount`, `10.01`], [`transaction-part-amount-0`, `4.01`]]
    ) {
      const hint = `${id}-hint`
      expect(document.getElementById(id)!.getAttribute(`aria-describedby`)).toContain(hint)
      expect(text(document.getElementById(hint))).toContain(`does not fit JPY`)
      expect(text(document.getElementById(hint))).toContain(amount)
    }
    expect(document.body.textContent?.match(/does not fit/g)).toHaveLength(2)
    const input = document.querySelector<HTMLInputElement>(`#transaction-part-amount-0`)!
    await act(() => {
      input.value = `4`
      input.dispatchEvent(new window.Event(`input`, { bubbles: true }) as unknown as Event)
    })
    expect(changes.at(-1)?.parts).toEqual([part(coffee.id, 4), part(food.id, 6)])
  })

  it("shows the create page with no parts, and one Split button as its only addition", async () => {
    await mount(<TransactionEditorScreen {...editorDefaults} />)
    expect(has("[data-e2e=transaction-parts]")).toBe(false)
    expect(text(document.querySelector("[data-e2e=transaction-split]"))).toBe("Split")
    expect(document.querySelector("[data-e2e=transaction-category]")).not.toBeNull()
  })

  it("opens the split with the entry's category first and an empty second part on Split", async () => {
    const changes: unknown[] = []
    await mount(
      <TransactionEditorScreen
        {...editorDefaults}
        value={{ ...editorDefaults.value, amount: 1000 }}
        onChange={(next) => changes.push(next)}
      />,
    )
    await click(document.querySelector("[data-e2e=transaction-split]")!)
    expect(changes).toEqual([{
      parts: [{ categoryId: coffee.id, amount: null }, { categoryId: null, amount: null }],
    }])
  })

  it("makes the first part's category the entry's category, in one select", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)])
    const selects = document.querySelectorAll<HTMLSelectElement>(
      "[data-e2e=transaction-category], [data-e2e^=transaction-part-category]",
    )
    expect(selects).toHaveLength(2)
    expect(document.querySelectorAll("[data-e2e=transaction-category]")).toHaveLength(1)
    expect(document.querySelector("[data-e2e=transaction-category]")).toBe(selects[0])
    expect(selects[0].value).toBe(coffee.id)
    expect(selects[1].value).toBe(travel.id)
    expect(has("[data-e2e=transaction-split]")).toBe(false)
  })

  it("says how much is left while the parts do not add up", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 300)], { dirty: true })
    expect(left()).toBe("Left to assign: €1.00")
  })

  it("says by how much the parts add up to more than the entry", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 450)])
    expect(left()).toBe("€0.50 over")
  })

  it("says nothing is left when the parts add up to the entry", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)])
    expect(left()).toBe("Left to assign: €0.00")
  })

  it("announces what is left politely, in a live region that is always there while split", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)])
    expect(document.querySelector("[data-e2e=transaction-parts-left]")!.getAttribute("aria-live"))
      .toBe("polite")
  })

  it("names the row when a category is used twice", async () => {
    await mountSplit([part(coffee.id, 600), part(coffee.id, 400)])
    const rows = [...document.querySelectorAll("[data-e2e=transaction-part]")]
    expect(text(rows[0])).not.toContain("already in another part")
    expect(text(rows[1])).toContain("This category is already in another part.")
  })

  it("shows nothing to assign while the entry has no amount", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)], {}, { amount: null })
    expect(left()).toBe("")
  })

  it("follows a changed entry amount: what is left updates", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)])
    await act(() =>
      render(
        <FormatContext.Provider value={britishFormat}>
          <TransactionEditorScreen
            {...editorDefaults}
            value={split([part(coffee.id, 600), part(travel.id, 400)], { amount: 1250 })}
          />
        </FormatContext.Provider>,
        root!,
      )
    )
    expect(left()).toBe("Left to assign: €2.50")
  })

  it("writes what is left in the entry's currency, with its decimals", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 300)], {}, {
      currency: "JPY",
      amount: 1000,
    })
    expect(left()).toBe("Left to assign: JP¥100")
  })

  it("offers Add a part until 20 parts, and then hides it", async () => {
    const changes: unknown[] = []
    const rows = (count: number) =>
      Array.from({ length: count }, (_, at) => part(at === 0 ? coffee.id : null, null))
    await mountSplit(rows(19), { onChange: (next) => changes.push(next) })
    await click(document.querySelector("[data-e2e=transaction-part-add]")!)
    expect(changes).toEqual([{ parts: [...rows(19), part(null, null)] }])
    await act(() =>
      render(<TransactionEditorScreen {...editorDefaults} value={split(rows(20))} />, root!)
    )
    expect(has("[data-e2e=transaction-part-add]")).toBe(false)
  })

  it("names each remove button for its row", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)])
    const names = [...document.querySelectorAll("[data-e2e^=transaction-part-remove]")]
      .map((button) => button.getAttribute("aria-label"))
    expect(names).toEqual(["Remove part 1", "Remove part 2"])
  })

  it("removes one row of three and keeps the split", async () => {
    const changes: unknown[] = []
    await mountSplit([part(coffee.id, 500), part(travel.id, 300), part(food.id, 200)], {
      onChange: (next) => changes.push(next),
    })
    await click(document.querySelector("[data-e2e=transaction-part-remove-1]")!)
    expect(changes).toEqual([{ parts: [part(coffee.id, 500), part(food.id, 200)] }])
  })

  it("closes the split when the removal leaves one row, keeping the entry's category", async () => {
    const changes: unknown[] = []
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)], {
      onChange: (next) => changes.push(next),
    })
    await click(document.querySelector("[data-e2e=transaction-part-remove-0]")!)
    expect(changes).toEqual([{ parts: [], categoryId: travel.id }])
  })

  it("closes the split on Don't split", async () => {
    const changes: unknown[] = []
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)], {
      onChange: (next) => changes.push(next),
    })
    await click(document.querySelector("[data-e2e=transaction-unsplit]")!)
    expect(changes).toEqual([{ parts: [] }])
  })

  it("sets the entry's category from the first row and a part's from its own row", async () => {
    const changes: unknown[] = []
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)], {
      onChange: (next) => changes.push(next),
    })
    const select = (at: number) =>
      document.querySelectorAll<HTMLSelectElement>(
        "[data-e2e=transaction-category], [data-e2e^=transaction-part-category]",
      )[at]
    select(0).value = food.id
    await act(() => {
      select(0).dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event)
    })
    select(1).value = food.id
    await act(() => {
      select(1).dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event)
    })
    expect(changes).toEqual([
      { categoryId: food.id },
      { parts: [part(coffee.id, 600), part(food.id, 400)] },
    ])
  })

  it("shows the server's refusal of the parts in words under the split section", async () => {
    await mountSplit([part(coffee.id, 600), part(travel.id, 400)], {
      errors: { ...noErrors, parts: { text: "The parts must add up to the amount." } },
    })
    expect(text(document.querySelector("[data-e2e=transaction-parts]"))).toContain(
      "The parts must add up to the amount.",
    )
  })

  const partSelect = (at: number) =>
    document.querySelectorAll<HTMLSelectElement>("[data-e2e=transaction-parts] select")[at]
  const rowText = (at: number) =>
    text(document.querySelectorAll("[data-e2e=transaction-part]")[at] ?? null)
  const offers = (at: number, id: string) =>
    [...partSelect(at).querySelectorAll("option")].some((option) => option.value === id)
  const gone = "This category no longer exists. Pick another one."
  const required = "Choose a category."
  const noAmount = "Type an amount."
  const partAmount = (at: number) =>
    document.querySelector<HTMLInputElement>(`#transaction-part-amount-${at}`)!
  /** Mounts the split and resolves how many saves it asked for. */
  const mountSaving = async (
    parts: ReturnType<typeof part>[],
    over: Partial<TransactionEditorScreenProps["value"]> = {},
    props: Partial<TransactionEditorScreenProps> = {},
  ) => {
    let saves = 0
    await mountSplit(parts, { onSave: () => void saves++, ...props }, over)
    return () => saves
  }
  /** What Enter in a field and a press of Save both do, as the browser does: nothing when off. */
  const submit = async () => {
    if (saveOf().disabled) return
    await act(async () => {
      document.querySelector("form")!.dispatchEvent(
        new window.Event("submit", { bubbles: true, cancelable: true }) as unknown as Event,
      )
      await Promise.resolve()
    })
  }

  it("offers a later part its archived category and saves it", async () => {
    const saves = await mountSaving([part(coffee.id, 600), part(oldHobby.id, 400)])
    expect(offers(1, oldHobby.id)).toBe(true)
    await submit()
    expect(saves()).toBe(1)
    expect(rowText(1)).not.toContain(gone)
  })

  it("offers the first part its archived category and saves it", async () => {
    const saves = await mountSaving([part(oldHobby.id, 600), part(travel.id, 400)], {
      categoryId: oldHobby.id,
    })
    expect(offers(0, oldHobby.id)).toBe(true)
    await submit()
    expect(saves()).toBe(1)
  })

  it("offers one part's archived category to no other part", async () => {
    await mountSplit([part(coffee.id, 500), part(oldHobby.id, 300), part(food.id, 200)])
    expect([0, 1, 2].map((at) => offers(at, oldHobby.id))).toEqual([false, true, false])
  })

  for (const [name, at] of [["a later", 1], ["the first", 0]] as const) {
    it(`says next to ${name} part that its deleted category is gone`, async () => {
      const ids = [coffee.id, travel.id]
      ids[at] = "c-deleted"
      const saves = await mountSaving([part(ids[0], 600), part(ids[1], 400)], {
        categoryId: ids[0],
      })
      expect(rowText(at)).toContain(gone)
      expect(rowText(1 - at)).not.toContain(gone)
      expect(partSelect(at).getAttribute("aria-invalid")).toBe("true")
      await submit()
      expect(saves()).toBe(0)
      expect(rowText(at)).toContain(gone)
      expect(document.activeElement?.id).toBe(partSelect(at).id)
    })
  }

  it("says nothing about an unfinished part before Save is pressed", async () => {
    await mountSplit([part(coffee.id, null), part(null, 400)])
    expect(saveOf().disabled).toBe(false)
    expect(rowText(0)).not.toContain(noAmount)
    expect(partAmount(0).getAttribute("aria-invalid")).not.toBe("true")
    expect(rowText(1)).not.toContain(required)
    expect(partSelect(1).getAttribute("aria-invalid")).toBe("false")
  })

  it("asks for the missing category on its part when Save is pressed, and goes there", async () => {
    const saves = await mountSaving([part(coffee.id, 600), part(null, 400)])
    await submit()
    expect(saves()).toBe(0)
    expect(rowText(0)).not.toContain(required)
    expect(rowText(1)).toContain(required)
    expect(rowText(1)).not.toContain(noAmount)
    expect(partSelect(1).getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement?.id).toBe(partSelect(1).id)
  })

  it("asks for the missing amount on its part when Save is pressed, and goes there", async () => {
    const saves = await mountSaving([part(coffee.id, 1000), part(travel.id, null)])
    await submit()
    expect(saves()).toBe(0)
    expect(rowText(0)).not.toContain(noAmount)
    expect(rowText(1)).toContain(noAmount)
    expect(partAmount(1).getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement?.id).toBe(partAmount(1).id)
  })

  it("names every unfinished part and goes to the first, again on each press", async () => {
    await mountSaving([part(coffee.id, 0), part(null, null)])
    for (let press = 0; press < 2; press++) {
      await submit()
      expect(rowText(0)).toContain(noAmount)
      expect(rowText(1)).toContain(required)
      expect(rowText(1)).toContain(noAmount)
      expect(document.activeElement?.id).toBe(partAmount(0).id)
      await act(() => saveOf().focus())
    }
  })

  it("goes to a category used twice when Save is pressed", async () => {
    const saves = await mountSaving([part(coffee.id, 600), part(coffee.id, 400)])
    await submit()
    expect(saves()).toBe(0)
    expect(document.activeElement?.id).toBe(partSelect(1).id)
  })

  for (const [amount, words] of [[300, "Left to assign: €1.00"], [450, "€0.50 over"]] as const) {
    it(`goes to "${words}" when Save is pressed and only the total is wrong`, async () => {
      const saves = await mountSaving([part(coffee.id, 600), part(travel.id, amount)])
      await submit()
      expect(saves()).toBe(0)
      expect(text(document.activeElement)).toBe(words)
    })
  }

  it("saves a finished split", async () => {
    const saves = await mountSaving([part(coffee.id, 600), part(travel.id, 400)])
    await submit()
    expect(saves()).toBe(1)
  })

  it("leaves a missing entry amount or currency to the save, which says so", async () => {
    for (
      const [over, field] of [
        [{ amount: null }, "amount"],
        [{ amount: 0 }, "amount"],
        [{ currency: null }, "currency"],
      ] as const
    ) {
      const saves = await mountSaving([part(coffee.id, 600), part(null, null)], over)
      for (const press of [1, 2]) {
        await act(() => saveOf().focus())
        await submit()
        expect(saves()).toBe(press)
        expect(rowText(1)).toContain(required)
        expect(document.activeElement?.id).toBe(`transaction-${field}`)
      }
      await act(() => render(null, root!))
    }
  })

  it("says a missing category or amount on its part only, not again under the parts", async () => {
    for (const key of ["categoryRequired", "amountRequired"]) {
      await mountSplit([part(coffee.id, 600), part(null, null)], {
        errors: { ...noErrors, parts: `TransactionMessages.${key}` },
      })
      expect(has("#transaction-parts-error")).toBe(false)
      await act(() => render(null, root!))
    }
  })

  it("says only that a category is in another part when it is a duplicate", async () => {
    await mountSplit([part("c-deleted", 600), part("c-deleted", 400)], {}, {
      categoryId: "c-deleted",
    })
    expect(rowText(1)).toContain("This category is already in another part.")
    expect(rowText(1)).not.toContain(gone)
  })

  it("calls no category gone while the categories are not read yet", async () => {
    const saves = await mountSaving([part(coffee.id, 600), part(travel.id, 400)], {}, {
      categories: [],
    })
    expect(rowText(0)).not.toContain(gone)
    expect(rowText(1)).not.toContain(gone)
    await submit()
    expect(saves()).toBe(0)
    expect(rowText(0)).toContain(required)
    expect(rowText(1)).not.toContain(gone)
  })

  it("lists an income split's archived expense part under refunds and saves it", async () => {
    const saves = await mountSaving([part(salary.id, 600), part(oldHobby.id, 400)], {
      kind: TransactionKind.INCOME,
      categoryId: salary.id,
    })
    expect(partSelect(1).querySelector(`optgroup option[value=${oldHobby.id}]`)).not.toBe(null)
    await submit()
    expect(saves()).toBe(1)
  })

  describe("moves focus when the pressed button leaves the page", () => {
    /** The screen with its value held in state, as the app does, so a press re-renders it. */
    function Held({ parts }: { parts: ReturnType<typeof part>[] }): VNode {
      const [value, setValue] = useState(split(parts, { categoryId: parts[0]?.categoryId ?? null }))
      return (
        <FormatContext.Provider value={britishFormat}>
          <TransactionEditorScreen
            {...editorDefaults}
            value={value}
            onChange={(next) => setValue((current) => ({ ...current, ...next }))}
          />
        </FormatContext.Provider>
      )
    }
    const press = (selector: string) => click(document.querySelector(selector)!)
    const focused = () => document.activeElement?.getAttribute("data-e2e")

    it("goes to the first part's category select on Split", async () => {
      await mount(<Held parts={[]} />)
      await press("[data-e2e=transaction-split]")
      expect(document.activeElement?.id).toBe("transaction-category")
      expect(has("[data-e2e=transaction-parts]")).toBe(true)
    })

    it("goes to the Category select that comes back on Don't split", async () => {
      await mount(<Held parts={[part(coffee.id, 600), part(travel.id, 400)]} />)
      await press("[data-e2e=transaction-unsplit]")
      expect(has("[data-e2e=transaction-parts]")).toBe(false)
      expect(document.activeElement?.id).toBe("transaction-category")
    })

    it("goes to the Category select that comes back when a removal leaves one part", async () => {
      await mount(<Held parts={[part(coffee.id, 600), part(travel.id, 400)]} />)
      await press("[data-e2e=transaction-part-remove-1]")
      expect(has("[data-e2e=transaction-parts]")).toBe(false)
      expect(document.activeElement?.id).toBe("transaction-category")
    })

    it("goes to the remove button of the row now at that position", async () => {
      await mount(
        <Held parts={[part(coffee.id, 500), part(travel.id, 300), part(food.id, 200)]} />,
      )
      await press("[data-e2e=transaction-part-remove-1]")
      expect(document.querySelectorAll("[data-e2e=transaction-part]").length).toBe(2)
      expect(focused()).toBe("transaction-part-remove-1")
    })

    it("goes to the previous row's remove button when the last row is removed", async () => {
      await mount(
        <Held parts={[part(coffee.id, 500), part(travel.id, 300), part(food.id, 200)]} />,
      )
      await press("[data-e2e=transaction-part-remove-2]")
      expect(document.querySelectorAll("[data-e2e=transaction-part]").length).toBe(2)
      expect(focused()).toBe("transaction-part-remove-1")
    })

    it("starts a new part without errors after a refused Save", async () => {
      await mount(<Held parts={[part(coffee.id, 600), part(travel.id, 300)]} />)
      await submit()
      await press("[data-e2e=transaction-part-add]")
      expect(rowText(2)).not.toContain(required)
      expect(rowText(2)).not.toContain(noAmount)
      expect(focused()).toBe("transaction-part-category-2")
    })

    it("shows the remaining parts without errors when one is removed after a refused Save", async () => {
      await mount(<Held parts={[part(coffee.id, 600), part(travel.id, null), part(null, 100)]} />)
      await submit()
      expect(rowText(1)).toContain(noAmount)
      await press("[data-e2e=transaction-part-remove-0]")
      expect(rowText(0)).not.toContain(noAmount)
      expect(rowText(1)).not.toContain(required)
    })

    it("goes to the new row's category select on Add a part", async () => {
      await mount(<Held parts={[part(coffee.id, 600), part(travel.id, 400)]} />)
      await press("[data-e2e=transaction-part-add]")
      expect(document.querySelectorAll("[data-e2e=transaction-part]").length).toBe(3)
      expect(focused()).toBe("transaction-part-category-2")
    })
  })

  it("shows a deleted part category as gone on a viewer's page, not as a blank", async () => {
    await mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen
          {...editorDefaults}
          group={viewerOfHome}
          transaction={latte}
          value={split([part(coffee.id, 600), part("c-deleted", 400)])}
        />
      </FormatContext.Provider>,
    )
    expect(text(document.querySelector("[data-e2e=transaction-facts]")))
      .toContain("This category is no longer in this household.")
  })

  it("lists each part's category and amount on a viewer's page, and nothing on an unsplit entry", async () => {
    const saved = { ...editorDefaults, group: viewerOfHome, transaction: latte }
    await mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen
          {...saved}
          value={split([part(coffee.id, 600), part(travel.id, 400)])}
        />
      </FormatContext.Provider>,
    )
    const facts = [...document.querySelectorAll("[data-e2e=transaction-facts] dt")].map(text)
    const shown = [...document.querySelectorAll("[data-e2e=transaction-facts] dd")].map(text)
    expect(shown[facts.indexOf("Split")]).toContain("Food › Coffee")
    expect(shown[facts.indexOf("Split")]).toContain("€6.00")
    expect(shown[facts.indexOf("Split")]).toContain("Travel")
    expect(shown[facts.indexOf("Split")]).toContain("€4.00")
    await act(() =>
      render(
        <TransactionEditorScreen
          {...saved}
          value={{ ...editorDefaults.value, amount: 450 }}
        />,
        root!,
      )
    )
    expect([...document.querySelectorAll("[data-e2e=transaction-facts] dt")].map(text))
      .not.toContain("Split")
  })

  it("omits Back and renders a Cancel button when onCancel is provided", async () => {
    let canceled = 0
    await mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen
          {...editorDefaults}
          onCancel={() => canceled++}
          stickyFooter
        />
      </FormatContext.Provider>,
    )

    expect(has("[data-e2e=page-back]")).toBe(false)
    const cancel = document.querySelector<HTMLButtonElement>("[data-e2e=transaction-cancel]")!
    expect(cancel.tagName).toBe("BUTTON")
    expect(cancel.type).toBe("button")
    await click(cancel)
    expect(canceled).toBe(1)
    expect(document.querySelector(".sticky.bottom-0")).not.toBeNull()
  })

  it("isolates account option name and currency and sets title on the select", async () => {
    await mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen {...editorDefaults} />
      </FormatContext.Provider>,
    )

    const select = document.querySelector<HTMLSelectElement>("[data-e2e=transaction-account]")!
    expect(select.getAttribute("title")).toBe("Wallet · EUR")
    const option = select.querySelector(`option[value="${euros.id}"]`)!
    expect(option.textContent).toBe("\u2068Wallet\u2069 · \u2068EUR\u2069")
  })

  it("moves focus to the form error when one appears", async () => {
    await mount(
      <FormatContext.Provider value={britishFormat}>
        <TransactionEditorScreen {...editorDefaults} />
      </FormatContext.Provider>,
    )
    await act(() =>
      render(
        <FormatContext.Provider value={britishFormat}>
          <TransactionEditorScreen
            {...editorDefaults}
            errors={{ ...editorDefaults.errors, form: "Clipper.notSaved" }}
          />
        </FormatContext.Provider>,
        root!,
      )
    )

    expect(document.activeElement?.textContent).toContain("couldn't be saved")
  })
})
