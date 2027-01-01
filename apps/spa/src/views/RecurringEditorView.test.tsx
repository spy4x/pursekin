/**
 * "Repeat this" on an entry (`/recurring/new?from=`): a split entry's new rule says the split was
 * not copied, and an entry without a split says nothing.
 */
import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeEach, describe, it } from "@std/testing/bdd"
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
import { recurringStore } from "../state/recurring.ts"
import { selectionStore } from "../state/selection.ts"
import { type TransactionItem, transactionsStore } from "../state/transactions.ts"
import { RecurringEditorView } from "./RecurringEditorView.tsx"

const window = new Window({ url: "http://app.localhost/recurring/new?from=shop" })
const { document, location, history } = window
const globals = {
  window,
  document,
  location,
  history,
  FormData: window.FormData,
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
  archivedAt: null,
}
const food = {
  ...common,
  id: "food",
  name: "Food",
  kind: CategoryKind.EXPENSE,
  parentId: null,
  icon: "tag" as const,
  color: "#123456",
}
const shop: TransactionItem = {
  ...common,
  id: "shop",
  kind: TransactionKind.EXPENSE,
  amount: -10000,
  currency: "EUR",
  accountAmount: -10000,
  accountId: "wallet",
  categoryId: "food",
  date: "2026-11-09",
  memo: "Shop",
  tagIds: [],
  converted: false,
  createdByUserId: 1,
  updatedByUserId: 1,
}
const stores = [accountsStore, categoriesStore, transactionsStore, recurringStore]
const opens = stores.map((store) => {
  const open = store.open
  return () => {
    store.open = open
  }
})

beforeEach(() => {
  Object.assign(globalThis, globals)
  for (const store of stores) {
    store.open = () => Promise.resolve()
    store.groupId.value = groupId
  }
  selectionStore.groupId.value = groupId
  groupsStore.groups.value = [{
    id: groupId,
    name: "Home",
    role: GroupRole.OWNER,
    authorizationRevision: "1",
    changeSequence: "1",
    updatedAt,
  }]
  accountsStore.accounts.value = [{
    ...common,
    id: "wallet",
    name: "Wallet",
    kind: AccountKind.CASH,
    currency: "EUR",
    startingBalance: 0,
    balance: 0,
    isDefault: true,
    deletedAt: null,
  }]
  categoriesStore.categories.value = [food, { ...food, id: "household", name: "Household" }]
})

afterEach(async () => {
  await act(() => render(null, root))
  for (const reset of opens) reset()
  for (const store of stores) store.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  Object.assign(globalThis, original)
})
afterAll(() => window.happyDOM.close())

/** Opens the new rule made from `entry`. */
async function repeat(entry: TransactionItem) {
  transactionsStore.transactions.value = [entry]
  await act(() => render(<RecurringEditorView />, root))
  const field = (name: string) =>
    root.querySelector<HTMLInputElement>(`[data-e2e=recurring-${name}]`)?.value
  expect([field("memo"), field("category")]).toEqual(["Shop", "food"])
  return root.querySelector("[data-e2e=recurring-split-dropped]")
}

describe("Repeat this", () => {
  it("says that a split entry's split was not copied", async () => {
    const notice = await repeat({
      ...shop,
      parts: [
        { categoryId: "food", amount: -6000, accountAmount: -6000 },
        { categoryId: "household", amount: -4000, accountAmount: -4000 },
      ],
    })
    expect(notice?.getAttribute("role")).toBe("alert")
    expect(notice?.textContent).toContain("split wasn't copied")
  })

  it("says nothing about a split for an entry without one", async () => {
    expect(await repeat(shop)).toBe(null)
    await act(() => render(null, root))
    expect(await repeat({ ...shop, parts: [] })).toBe(null)
  })
})
