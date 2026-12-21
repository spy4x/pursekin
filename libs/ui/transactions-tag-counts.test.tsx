/** The Tag filter's counts: how many entries carry each tag, counted in one pass. */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { TransactionKind } from "@domain/transactions"
import { TransactionsScreen } from "./transactions-screen.tsx"
import { stubVirtualListGlobals } from "./virtual-list-stubs.ts"
import { NO_FILTERS, type TransactionRow } from "./transaction-parts.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = { document: globalThis.document, location: globalThis.location }
const wallet = { id: "a-eur", name: "Wallet", currency: "EUR", archived: false }
let root: HTMLElement | null = null

beforeAll(() => {
  stubVirtualListGlobals()
  Object.assign(globalThis, {
    document: window.document,
    location: window.location,
    getComputedStyle: window.getComputedStyle.bind(window),
  })
})
afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})
afterEach(async () => {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ""
  root = null
})

const row = (id: string, tagIds: string[]): TransactionRow => ({
  id,
  kind: TransactionKind.EXPENSE,
  amount: -100,
  currency: "EUR",
  accountAmount: -100,
  accountCurrency: "EUR",
  converted: false,
  memo: "",
  date: "2026-11-13",
  accountId: wallet.id,
  accountName: wallet.name,
  categoryId: "c-1",
  categoryParentId: null,
  categoryName: "Food",
  author: "You",
  queued: false,
  createdAt: "2026-11-13T08:00:00.000Z",
  tagIds,
})

describe("the Tag filter's counts", () => {
  it("counts each entry once per tag, even when it lists a tag twice, and 0 for an unused tag", async () => {
    root = document.createElement("div")
    document.body.append(root)
    await act(() =>
      render(
        <TransactionsScreen
          group={{ id: "g-1", name: "Home", canWrite: true }}
          rows={[row("t-1", ["tag-a", "tag-a", "tag-b"]), row("t-2", ["tag-a"]), row("t-3", [])]}
          deleted={null}
          accounts={[wallet]}
          categories={[]}
          tags={[
            { id: "tag-a", name: "Trip", color: "#2563eb" },
            { id: "tag-b", name: "Work", color: "#16a34a" },
            { id: "tag-c", name: "Gifts", color: "#db2777" },
          ]}
          loading={false}
          loaded
          offline={false}
          listError={null}
          filters={NO_FILTERS}
          today="2026-11-13"
          newKey="T"
        />,
        root!,
      )
    )
    const menu = document.querySelector("[data-e2e=filter-tag]")!
    await act(() => {
      menu.dispatchEvent(new window.MouseEvent("click", { bubbles: true }) as unknown as Event)
    })
    const items = [...document.querySelectorAll("[role=menuitemradio]")]
    expect(items.slice(1, 4).map((item) => item.textContent)).toEqual([`Trip2`, `Work1`, `Gifts0`])
  })
})
