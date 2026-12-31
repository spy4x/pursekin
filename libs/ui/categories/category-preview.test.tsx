import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { CategoryKind } from "@domain/categories"
import type { Ledger } from "@domain/transactions"
import { moneyText } from "../transactions/money-widgets.tsx"
import {
  CategoriesScreen,
  type CategoriesScreenProps,
  type CategoryRow,
} from "./categories-screen.tsx"

const window = new Window()
const own = { document: globalThis.document, HTMLElement: globalThis.HTMLElement }
const group = { id: "019a0000-0000-7000-8000-000000000001", name: "Home", canWrite: true }
const food: CategoryRow = {
  id: "019a0000-0000-7000-8000-000000000002",
  name: "Food",
  kind: CategoryKind.EXPENSE,
  parentId: null,
  icon: "tag" as CategoryRow["icon"],
  color: "#2563eb" as CategoryRow["color"],
  archived: false,
}
const salary: CategoryRow = {
  ...food,
  id: "019a0000-0000-7000-8000-000000000003",
  name: "Salary",
  kind: CategoryKind.INCOME,
}
const twin = { ...food, id: "019a0000-0000-7000-8000-000000000004" }

const month = (parts: Partial<Ledger> = {}): Ledger => ({
  currency: "EUR",
  from: "2026-12-01",
  to: "2026-12-31",
  income: 0,
  spending: 0,
  net: 0,
  categories: [],
  incomeCategories: [],
  leftOut: [],
  incomeLeftOut: [],
  spendingLeftOut: [],
  rateDate: null,
  incomeRateDate: null,
  spendingRateDate: null,
  tooLarge: false,
  ...parts,
})

const card = (id: string) => `[data-e2e=category-${id}] [data-hover-card]`
const menu = (id: string) => `[data-e2e=category-${id}] [role=menu]`
const clean = (text: string) => text.replace(/[\u2066-\u2069\u200e\u200f]/g, "")
const text = (selector: string) => clean(document.querySelector(selector)?.textContent ?? "")
const total = (id: string) =>
  document.querySelector(`${card(id)} [data-e2e=category-month]`) === null
    ? null
    : text(`${card(id)} [data-e2e=category-month]`)
const money = (amount: number) => clean(moneyText(amount, "EUR", "en-US"))
const links = (surface: string) =>
  [...document.querySelectorAll(`${surface} a`)].map((a) => a.getAttribute("href"))
const linksOf = (id: string) => [
  `/transactions/new?category=${id}`,
  `/transactions?category=${id}`,
  `/categories/${id}`,
]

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

async function show(props: Partial<CategoriesScreenProps> = {}) {
  await act(() =>
    render(
      <CategoriesScreen
        group={group}
        categories={[food, salary]}
        actions={{ onArchive: () => Promise.resolve() }}
        showArchived
        loading={false}
        listError={null}
        {...props}
      />,
      document.body,
    )
  )
}

it("previews the name, the kind and this month's total", async () => {
  await show({
    month: month({ categories: [{ categoryId: food.id, spending: 1250, converted: false }] }),
  })
  expect(text(`${card(food.id)} bdi`)).toBe("Food")
  expect(text(card(food.id))).toContain("Expense")
  expect(total(food.id)).toBe(`This month${money(1250)}`)
})

it("reads an income category's total from the income list only", async () => {
  await show({
    month: month({
      categories: [{ categoryId: salary.id, spending: 1, converted: false }],
      incomeCategories: [{ categoryId: salary.id, income: 300000, converted: false }],
    }),
  })
  expect(total(salary.id)).toBe(`This month${money(300000)}`)
})

it("has no total line until the month is read", async () => {
  await show({ month: null })
  expect(total(food.id)).toBeNull()
  expect(text(card(food.id))).not.toContain("This month")
})

it("shows zero in the ledger's currency for a category with no entries", async () => {
  await show({ month: month() })
  expect(total(food.id)).toBe(`This month${money(0)}`)
  expect(total(salary.id)).toBe(`This month${money(0)}`)
})

it("marks a converted total as about", async () => {
  await show({
    month: month({ categories: [{ categoryId: food.id, spending: 1250, converted: true }] }),
  })
  expect(total(food.id)).toBe(`This monthabout ${money(1250)}`)
})

it("shows a net refund as a negative total", async () => {
  await show({
    month: month({ categories: [{ categoryId: food.id, spending: -500, converted: false }] }),
  })
  expect(total(food.id)).toBe(`This month${money(-500)}`)
})

it("says a month is too large by kind, with no amount", async () => {
  await show({ month: month({ tooLarge: true, income: null, spending: null, net: null }) })
  expect(total(food.id)).toContain("spending")
  expect(total(salary.id)).toContain("income")
  for (const id of [food.id, salary.id]) expect(total(id)).not.toContain("€")
})

it("names the currencies left out of the category's own side", async () => {
  await show({ month: month({ spendingLeftOut: ["THB"] }) })
  expect(total(food.id)).toContain(money(0))
  expect(total(food.id)).toContain("THB")
  expect(total(salary.id)).not.toContain("THB")
  await show({ month: month({ incomeLeftOut: ["GBP"] }) })
  expect(total(salary.id)).toContain("GBP")
  expect(total(food.id)).not.toContain("GBP")
})

it("links the card and the menu to the chosen id even with duplicate names", async () => {
  await show({ categories: [twin, food] })
  for (const surface of [card(food.id), menu(food.id)]) {
    expect(links(surface).filter((href) => !href?.includes("parent="))).toEqual(linksOf(food.id))
  }
  expect(document.querySelector(`${card(food.id)} button`)).toBeNull()
  expect(
    document.querySelector(`${menu(food.id)} [data-e2e=category-menu-edit]`),
  ).not.toBeNull()
})

it("keeps only Transactions in both places for a viewer", async () => {
  await show()
  await show({ group: { ...group, canWrite: false } })
  for (const surface of [card(food.id), menu(food.id)]) {
    expect(links(surface)).toEqual([`/transactions?category=${food.id}`])
    expect(document.querySelectorAll(`${surface} button`).length).toBe(0)
  }
  expect(
    document.querySelector(`[data-e2e=category-${food.id}] [data-e2e=category-name]`)
      ?.getAttribute("href"),
  ).toBe(`/categories/${food.id}`)
})

it("leaves out Add transaction for an archived category on both surfaces", async () => {
  await show({ categories: [{ ...food, archived: true }] })
  for (const surface of [card(food.id), menu(food.id)]) {
    expect(links(surface)).toEqual(linksOf(food.id).slice(1))
  }
})
