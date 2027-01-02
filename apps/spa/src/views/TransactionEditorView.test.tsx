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
import { categoriesStore, CATEGORY_MESSAGES } from "../state/categories.ts"
import { groupsStore } from "../state/groups.ts"
import { membersStore } from "../state/members.ts"
import { selectionStore } from "../state/selection.ts"
import { tagsStore } from "../state/tags.ts"
import { transactionsStore as store } from "../state/transactions.ts"
import { TransactionEditorView } from "./TransactionEditorView.tsx"

const window = new Window({ url: "http://app.localhost/transactions/new" })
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
const wallet = {
  ...common,
  id: "wallet",
  name: "Wallet",
  kind: AccountKind.CASH,
  currency: "EUR",
  startingBalance: 0,
  balance: 0,
  isDefault: true,
  deletedAt: null,
}
const salary = {
  ...common,
  id: "salary",
  name: "Salary",
  kind: CategoryKind.INCOME,
  parentId: null,
  icon: "tag" as const,
  color: "#123456",
}
const stores = [accountsStore, categoriesStore, store, membersStore, tagsStore]
const restore = stores.map((s) => {
  const open = s.open
  return () => {
    s.open = open
  }
})

beforeEach(() => {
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
  store.groupId.value = accountsStore.groupId.value = categoriesStore.groupId.value = groupId
  accountsStore.accounts.value = [
    wallet,
    { ...wallet, id: "bank", currency: "USD", isDefault: false },
    { ...wallet, id: "old", archivedAt: updatedAt },
    { ...wallet, id: "away", groupId: "other" },
  ]
  categoriesStore.categories.value = [
    salary,
    { ...salary, id: "food", kind: CategoryKind.EXPENSE },
    { ...salary, id: "old", archivedAt: updatedAt },
    { ...salary, id: "away", groupId: "other" },
  ]
  store.transactions.value = [{
    ...common,
    id: "last",
    accountId: "wallet",
    categoryId: "food",
    kind: TransactionKind.EXPENSE,
    currency: "JPY",
    amount: -100,
    accountAmount: -60,
    converted: true,
    date: "2026-11-01",
    memo: "",
    tagIds: [],
    createdByUserId: null,
    updatedByUserId: null,
  }]
})

afterEach(async () => {
  await act(() => render(null, root))
  for (const reset of restore) reset()
  store.reset()
  accountsStore.reset()
  categoriesStore.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  Object.assign(globalThis, original)
})
afterAll(() => window.happyDOM.close())

async function mount(query: string, transactionId: string | null = null) {
  history.replaceState(null, "", `/transactions/${transactionId ?? "new"}?${query}`)
  await act(() => render(<TransactionEditorView transactionId={transactionId} />, root))
}

function choices() {
  const form = store.form.value
  return form && [form.accountId, form.currency, form.categoryId, form.kind]
}

const ordinary = ["wallet", "JPY", "food", TransactionKind.EXPENSE]
it("takes the first account and its currency even with an unknown category", async () => {
  await mount("account=bank&account=wallet&category=missing")
  expect(choices()).toEqual(["bank", "USD", "food", TransactionKind.EXPENSE])
})
it("takes the first category and its kind even with an unknown account", async () => {
  await mount("category=salary&category=food&account=missing")
  expect(choices()).toEqual(["wallet", "JPY", "salary", TransactionKind.INCOME])
})
it("applies both choices and switches from income to expense", async () => {
  store.transactions.value = [{
    ...store.transactions.value[0],
    categoryId: "salary",
    kind: TransactionKind.INCOME,
  }]
  await mount("account=bank&category=food")
  expect(choices()).toEqual(["bank", "USD", "food", TransactionKind.EXPENSE])
})
for (const id of [null, "", "missing", "old", "away"]) {
  it(`keeps the last entry defaults for ${id === null ? "absent" : id || "empty"} choices`, async () => {
    await mount(id === null ? "" : `account=${id}&category=${id}`)
    expect(choices()).toEqual(ordinary)
  })
}
it("leaves edits alone", async () => {
  await mount("account=bank&category=salary", "missing")
  expect(choices()).toBeNull()
  await mount("account=bank&category=salary", "last")
  expect(store.form.value?.id).toBe("last")
  expect(choices()).toEqual(ordinary)
})
it("keeps a returned draft through late updates", async () => {
  await mount("")
  await act(() => store.change({ memo: "Draft" }))
  await act(() => render(null, root))
  await mount("account=bank&category=salary")
  expect(choices()).toEqual(ordinary)
  await act(() => {
    accountsStore.loading.value = true
  })
  await act(() => {
    accountsStore.loading.value = false
  })
  expect(choices()).toEqual(ordinary)
  expect(store.form.value?.memo).toBe("Draft")
})
it("waits for this household's categories and falls back after a failed read", async () => {
  categoriesStore.groupId.value = "other"
  await mount("category=salary")
  expect(choices()).toBeNull()
  await act(() => {
    categoriesStore.groupId.value = groupId
    categoriesStore.loading.value = true
    categoriesStore.categories.value = []
  })
  expect(choices()).toBeNull()
  await act(() => {
    categoriesStore.listError.value = CATEGORY_MESSAGES.load
    categoriesStore.loading.value = false
  })
  expect(choices()).toEqual(ordinary)
})
it("opens after categories arrive, without the last entry's archived one", async () => {
  const known = categoriesStore.categories.value
  categoriesStore.categories.value = []
  categoriesStore.loading.value = true
  await mount("")
  expect(choices()).toBeNull()
  await act(() => {
    categoriesStore.categories.value = known.map((category) => ({
      ...category,
      archivedAt: category.id === "food" ? updatedAt : category.archivedAt,
    }))
    categoriesStore.loading.value = false
  })
  expect(choices()).toEqual(["wallet", "JPY", null, TransactionKind.EXPENSE])
})
it("does not wait for categories without a category choice", async () => {
  categoriesStore.loading.value = true
  await mount("account=bank")
  expect(choices()).toEqual(["bank", "USD", "food", TransactionKind.EXPENSE])
})

it("does not close the form or navigate when the user edits while save is in flight", async () => {
  const originalSave = store.save
  let saveCalls = 0
  const answer = Promise.withResolvers<typeof store.transactions.value[0] | null>()
  store.save = () => {
    saveCalls++
    return answer.promise
  }
  try {
    await mount("")
    await act(() => store.change({ amount: 500, memo: "First" }))
    const form = root.querySelector("form")!
    await act(() => {
      form.dispatchEvent(
        new window.Event("submit", { bubbles: true, cancelable: true }) as unknown as Event,
      )
    })
    expect(saveCalls).toBe(1)
    await act(() => store.change({ memo: "Second" }))
    answer.resolve({ ...store.transactions.value[0], id: "saved-1", memo: "First" })
    await act(() => Promise.resolve())
    await act(() => Promise.resolve())
    expect(store.form.value?.memo).toBe("Second")
    expect(location.pathname).toBe("/transactions/new")
  } finally {
    store.save = originalSave
  }
})

it("opens a new entry from device copies while accounts and transactions refresh", async () => {
  accountsStore.loading.value = true
  store.loading.value = true
  store.loaded.value = false
  await mount("")
  expect(choices()).toEqual(ordinary)
})

it("keeps choices and draft edits when late server answers arrive after user edits", async () => {
  accountsStore.loading.value = true
  categoriesStore.loading.value = true
  store.loading.value = true
  store.loaded.value = false
  await mount("")
  expect(choices()).toEqual(ordinary)
  await act(() => store.change({ memo: "Coffee", amount: 450 }))
  await act(() => {
    accountsStore.accounts.value = [
      { ...wallet, isDefault: false },
      { ...wallet, id: "bank", currency: "USD", isDefault: true },
    ]
    categoriesStore.categories.value = [
      { ...salary, id: "food", kind: CategoryKind.EXPENSE, archivedAt: updatedAt },
      salary,
    ]
    store.transactions.value = [{
      ...store.transactions.value[0],
      accountId: "bank",
      currency: "USD",
      categoryId: "salary",
      kind: TransactionKind.INCOME,
    }]
    accountsStore.loading.value = false
    categoriesStore.loading.value = false
    store.loading.value = false
    store.loaded.value = true
  })
  expect(choices()).toEqual(ordinary)
  expect(store.form.value?.memo).toBe("Coffee")
  expect(store.form.value?.amount).toBe(450)
})

it("opens immediately with active linked account and category from device copy while loading", async () => {
  accountsStore.loading.value = true
  categoriesStore.loading.value = true
  store.loading.value = true
  store.loaded.value = false
  await mount("account=bank&category=salary")
  expect(choices()).toEqual(["bank", "USD", "salary", TransactionKind.INCOME])
  await act(() => store.change({ memo: "Paycheck" }))
  await act(() => {
    accountsStore.loading.value = false
    categoriesStore.loading.value = false
    store.loading.value = false
    store.loaded.value = true
  })
  expect(choices()).toEqual(["bank", "USD", "salary", TransactionKind.INCOME])
  expect(store.form.value?.memo).toBe("Paycheck")
})

it("waits for the server when a linked account is absent locally and selects it when it arrives", async () => {
  accountsStore.loading.value = true
  await mount("account=savings")
  expect(choices()).toBeNull()
  await act(() => {
    accountsStore.accounts.value = [
      ...accountsStore.accounts.value,
      { ...wallet, id: "savings", currency: "GBP", isDefault: false },
    ]
    accountsStore.loading.value = false
  })
  expect(choices()).toEqual(["savings", "GBP", "food", TransactionKind.EXPENSE])
})

it("waits for the server when device accounts or device transactions are empty while loading", async () => {
  accountsStore.accounts.value = []
  accountsStore.loading.value = true
  store.loading.value = true
  store.loaded.value = false
  await mount("")
  expect(choices()).toBeNull()
  await act(() => {
    accountsStore.accounts.value = [wallet]
    store.transactions.value = []
  })
  expect(choices()).toBeNull()
  await act(() => {
    accountsStore.loading.value = false
    store.loading.value = false
    store.loaded.value = true
  })
  expect(choices()).toEqual(["wallet", "EUR", null, TransactionKind.EXPENSE])
})

it("stays loading instead of showing not found while editing a missing entry with other device entries present", async () => {
  store.loading.value = true
  store.loaded.value = false
  await mount("", "missing")
  expect(root.querySelector("[data-e2e=transaction-not-found]") === null).toBe(true)
  expect(root.querySelector("form") === null).toBe(true)
  await act(() => {
    store.loading.value = false
    store.loaded.value = true
  })
  expect(root.querySelector("[data-e2e=transaction-not-found]") !== null).toBe(true)
})
