import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeEach, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { AccountKind } from "@domain/accounts"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import { TransactionKind } from "@domain/transactions"
import { accountsStore } from "../state/accounts.ts"
import { categoriesStore } from "../state/categories.ts"
import { groupsStore } from "../state/groups.ts"
import { type RecurringRuleItem, recurringStore } from "../state/recurring.ts"
import { selectionStore } from "../state/selection.ts"
import { RecurringEditorView } from "./RecurringEditorView.tsx"

const window = new Window({ url: "http://app.localhost/recurring/rent" })
const { document, location, history } = window
const globals = {
  window,
  document,
  location,
  history,
  getComputedStyle: window.getComputedStyle.bind(window),
}
const original = Object.fromEntries(
  Object.keys(globals).map((key) => [key, Reflect.get(globalThis, key)]),
)
const root = document.createElement("div") as unknown as HTMLElement
const groupId = "home"
const updatedAt = "2026-11-01T00:00:00.000Z"
const common = {
  groupId,
  version: 1,
  changeSequence: "1",
  updatedAt,
  createdAt: updatedAt,
  deletedAt: null,
}
const rule: RecurringRuleItem = {
  ...common,
  id: "rent",
  accountId: "bank",
  categoryId: "home",
  kind: TransactionKind.EXPENSE,
  amount: 10000,
  currency: "EUR",
  accountAmount: 10800,
  memo: "Rent",
  rrule: "FREQ=MONTHLY;BYMONTHDAY=1",
  startDate: "2026-11-01",
  endDate: null,
  count: null,
  madeThrough: null,
  skippedDates: [],
  pausedReason: null,
  createdByUserId: null,
  updatedByUserId: null,
}
const stores = [accountsStore, categoriesStore, recurringStore]
const restore = stores.map((s) => {
  const open = s.open
  return () => {
    s.open = open
  }
})

beforeEach(async () => {
  Object.assign(globalThis, globals)
  for (const s of stores) s.open = () => Promise.resolve()
  selectionStore.groupId.value = groupId
  groupsStore.groups.value = [{
    id: groupId,
    name: "Home",
    role: GroupRole.OWNER,
    authorizationRevision: "1",
    changeSequence: "1",
    updatedAt,
  }]
  for (const s of stores) s.groupId.value = groupId
  accountsStore.accounts.value = [{
    ...common,
    id: "bank",
    name: "Bank",
    kind: AccountKind.BANK,
    currency: "USD",
    startingBalance: 0,
    balance: 0,
    isDefault: true,
    archivedAt: null,
  }]
  categoriesStore.categories.value = [{
    ...common,
    id: "home",
    name: "Home",
    kind: CategoryKind.EXPENSE,
    parentId: null,
    icon: "tag",
    color: "#123456",
    archivedAt: null,
  }]
  recurringStore.rules.value = [rule]
  await act(() => render(<RecurringEditorView ruleId="rent" />, root))
})

afterEach(async () => {
  await act(() => render(null, root))
  for (const reset of restore) reset()
  for (const s of stores) s.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  Object.assign(globalThis, original)
})
afterAll(() => window.happyDOM.close())

const accountAmount = () => root.querySelector<HTMLInputElement>("#recurring-account-amount")!.value

async function type(id: string, text: string) {
  const field = root.querySelector<HTMLInputElement>(id)!
  await act(() => {
    field.value = text
    field.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
  })
}

it("empties the saved account amount when the amount changes, and brings it back with the amount", async () => {
  expect(accountAmount()).toContain("108")

  await type("#recurring-amount", "50")
  expect(accountAmount()).toBe("")

  await type("#recurring-amount", "100")
  expect(accountAmount()).toContain("108")
})

it("keeps an account amount typed before the amount changes", async () => {
  await type("#recurring-account-amount", "54")
  await type("#recurring-amount", "50")

  expect(accountAmount()).toContain("54")
})
