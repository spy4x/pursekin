import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { FormatContext } from "@spy4x/preact-ui/format"
import { createFormatters } from "@spy4x/time/format"
import { AccountKind } from "@domain/accounts"
import { type AccountRow, AccountsScreen, type AccountsScreenProps } from "./accounts-screen.tsx"

const window = new Window()
const own = { document: globalThis.document, HTMLElement: globalThis.HTMLElement }
const group = { id: "019a0000-0000-7000-8000-000000000001", name: "Home", canWrite: true }
const car: AccountRow = {
  id: "019a0000-0000-7000-8000-000000000002",
  name: "سيارة 2026",
  kind: AccountKind.ASSET,
  currency: "EUR",
  startingBalance: 0,
  balance: 900000,
  valueSetOn: "2026-11-20",
  archived: false,
  isDefault: false,
}
const format = createFormatters({ locale: "en-GB", timeZone: "UTC", hourCycle: null })
const noop = () => Promise.resolve()
const entries = `/transactions?account=${car.id}`
const edit = `/accounts/${car.id}`
const card = "[data-hover-card]"
const menu = "[role=menu]"

beforeAll(() => {
  // Enable the card markup. Playwright exercises the browser's actual popover behavior.
  Object.defineProperty(window.HTMLElement.prototype, "showPopover", { value: undefined })
  Object.assign(globalThis, { document: window.document, HTMLElement: window.HTMLElement })
})

afterEach(async () => {
  await act(() => render(null, document.body))
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

async function show(props: Partial<AccountsScreenProps> = {}) {
  await act(() =>
    render(
      <FormatContext.Provider value={format}>
        <AccountsScreen
          group={group}
          accounts={[car]}
          actions={{ onArchive: noop, onDelete: noop, onRestore: noop, onSetDefault: noop }}
          deleted={null}
          showArchived
          loading={false}
          listError={null}
          {...props}
        />
      </FormatContext.Provider>,
      document.body,
    )
  )
}

function links(surface: string) {
  return [...document.querySelectorAll(`[data-e2e=account-${car.id}] ${surface} a`)]
    .map((a) => a.getAttribute("href"))
}

it("previews the full name, kind and regional value date only when known", async () => {
  await show()
  expect(document.querySelector(`${card} bdi`)?.textContent).toBe(car.name)
  expect(document.querySelector(card)?.textContent).toContain("Asset")
  expect(document.querySelector(card)?.textContent).toContain("Value as of 20 Nov 2026")
  await show({ accounts: [{ ...car, valueSetOn: null }] })
  expect(document.querySelector(card)?.textContent).not.toContain("Value as of")
})

it("uses the chosen id for all three preview and menu links even with duplicate names", async () => {
  await show({ accounts: [{ ...car, id: "019a0000-0000-7000-8000-000000000003" }, car] })
  for (const surface of [card, menu]) {
    expect(links(surface)).toEqual([`/transactions/new?account=${car.id}`, entries, edit])
  }
  expect(document.querySelector(`${card} button`)).toBeNull()
})

it("keeps only Transactions in both places when write access is lost", async () => {
  await show()
  await show({ group: { ...group, canWrite: false } })
  expect(document.querySelector<HTMLElement>("[data-e2e=account-name]")?.tabIndex).toBe(0)
  for (const surface of [card, menu]) {
    expect(links(surface)).toEqual([entries])
    expect(document.querySelectorAll(`li ${surface} button`).length).toBe(0)
  }
})

it("leaves out Add transaction for archived accounts on both surfaces", async () => {
  await show({ accounts: [{ ...car, archived: true }] })
  for (const surface of [card, menu]) expect(links(surface)).toEqual([entries, edit])
})

it("keeps pending rows read-only in the preview and menu", async () => {
  await show({ pendingId: car.id })
  for (const surface of [card, menu]) expect(links(surface)).toEqual([entries])
})

it("keeps the trash name plain with no preview or menu", async () => {
  await show({ deleted: [car] })
  expect(document.querySelector("[data-e2e=account-name]")?.textContent).toBe(car.name)
  expect(document.querySelectorAll(`${card}, [data-e2e=account-menu]`).length).toBe(0)
})
