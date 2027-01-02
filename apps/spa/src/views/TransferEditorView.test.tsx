/**
 * The kind control's round trip through the two create pages: an entry moved to Transfer and back
 * keeps what the transfer page has no field for, and takes what the person changed there.
 */
import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import { act } from "preact/test-utils"
import { AccountKind } from "@domain/accounts"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import { TransactionKind } from "@domain/transactions"
import { accountsStore } from "../state/accounts.ts"
import { categoriesStore } from "../state/categories.ts"
import { groupsStore } from "../state/groups.ts"
import { membersStore } from "../state/members.ts"
import { selectionStore } from "../state/selection.ts"
import { tagsStore } from "../state/tags.ts"
import { transactionsStore } from "../state/transactions.ts"
import { transfersStore } from "../state/transfers.ts"
import { TransactionEditorView } from "./TransactionEditorView.tsx"
import { TransferEditorView } from "./TransferEditorView.tsx"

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
const food = {
  ...common,
  id: "food",
  name: "Food",
  kind: CategoryKind.EXPENSE,
  parentId: null,
  icon: "tag" as const,
  color: "#123456",
}
const stores = [accountsStore, categoriesStore, transactionsStore, transfersStore, membersStore]
const opens = [...stores, tagsStore].map((s) => {
  const open = s.open
  return () => {
    s.open = open
  }
})

beforeEach(() => {
  Object.assign(globalThis, globals)
  for (const s of [...stores, tagsStore]) s.open = () => Promise.resolve()
  selectionStore.groupId.value = groupId
  groupsStore.groups.value = [{
    id: groupId,
    name: "Home",
    role: GroupRole.OWNER,
    authorizationRevision: "1",
    changeSequence: "1",
    updatedAt,
  }]
  for (const s of [transactionsStore, transfersStore, accountsStore, categoriesStore]) {
    s.groupId.value = groupId
  }
  accountsStore.accounts.value = [
    wallet,
    { ...wallet, id: "bank", currency: "USD", isDefault: false },
  ]
  categoriesStore.categories.value = [
    food,
    { ...food, id: "fun", name: "Fun" },
    { ...food, id: "pay", name: "Pay", kind: CategoryKind.INCOME },
    { ...food, id: "tips", name: "Tips", kind: CategoryKind.INCOME },
  ]
})

afterEach(async () => {
  await act(() => render(null, root))
  for (const reset of opens) reset()
  transactionsStore.reset()
  transfersStore.reset()
  accountsStore.reset()
  categoriesStore.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
  Object.assign(globalThis, original)
})
afterAll(() => window.happyDOM.close())

async function show(page: VNode) {
  await act(() => render(null, root))
  await act(() => render(page, root))
}

/** Presses a segment of the kind control shown. */
async function kind(name: "Expense" | "Income" | "Transfer") {
  const radio = [...root.querySelectorAll("[role=radio]")].find((r) => r.textContent === name)!
  await act(() => {
    radio.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, cancelable: true }) as unknown as Event,
    )
  })
}

/** Opens a new entry, types `typed` into it and moves to the transfer page. */
async function toTransfer(typed: Parameters<typeof transactionsStore.change>[0] = {}) {
  await show(<TransactionEditorView />)
  await act(() => transactionsStore.change(typed))
  await kind("Transfer")
  await show(<TransferEditorView />)
}

async function back(to: "Expense" | "Income" = "Expense") {
  await kind(to)
  await show(<TransactionEditorView />)
  return transactionsStore.form.value!
}

const split = {
  amount: 1000,
  categoryId: "food",
  tagIds: ["trip"],
  memo: "Dinner",
  date: "2026-11-09",
  parts: [{ categoryId: "food", amount: 600 }, { categoryId: "fun", amount: 400 }],
}

describe("Expense, Transfer and back", () => {
  it("restores the split, tags and category, with one form open at a time", async () => {
    await toTransfer(split)
    expect(transactionsStore.form.value).toBe(null)
    const form = await back()
    expect(transfersStore.form.value).toBe(null)
    expect(form).toMatchObject({ ...split, kind: TransactionKind.EXPENSE, accountId: "wallet" })
    expect(transactionsStore.unsaved.value).toBe(true)
  })

  it("keeps the expense category as a refund, the split and the tags on Income", async () => {
    await toTransfer(split)
    const form = await back("Income")
    expect(form).toMatchObject({ ...split, kind: TransactionKind.INCOME })
  })

  it("clears an income category, in the entry and its parts, and keeps the tags", async () => {
    await toTransfer({
      ...split,
      kind: TransactionKind.INCOME,
      categoryId: "pay",
      parts: [{ categoryId: "pay", amount: 600 }, { categoryId: "tips", amount: 400 }],
    })
    const form = await back()
    expect([form.categoryId, form.parts.map((part) => part.categoryId), form.tagIds])
      .toEqual([null, [null, null], ["trip"]])
  })

  it("brings back the memo, date, amount and From changed on the transfer page", async () => {
    await toTransfer(split)
    await act(() =>
      transfersStore.change({ memo: "Cash", date: "2026-11-08", fromAccountId: "bank" })
    )
    await act(() => transfersStore.change({ sentAmount: 1200 }))
    const form = await back()
    expect(form).toMatchObject({
      memo: "Cash",
      date: "2026-11-08",
      accountId: "bank",
      currency: "USD",
      amount: 1200,
      parts: split.parts,
      tagIds: ["trip"],
    })
    // The parts add up to 10.00: the page says what is left, and Save is there to say it too.
    expect(root.querySelector("[data-e2e=transaction-parts-left]")!.textContent).toContain("2.00")
    expect(root.querySelector<HTMLButtonElement>("[data-e2e=transaction-save]")!.disabled)
      .toBe(false)
  })

  it("keeps a foreign entry's account, currency, amount and parts when untouched", async () => {
    await toTransfer({ ...split, currency: "USD" })
    const form = await back()
    expect(form).toMatchObject({
      accountId: "wallet",
      currency: "USD",
      amount: 1000,
      parts: split.parts,
    })
  })

  it("keeps a foreign entry's stated account amount when untouched", async () => {
    await show(<TransactionEditorView />)
    await act(() => transactionsStore.change({ currency: "USD", amount: 1000 }))
    await act(() => transactionsStore.change({ accountAmount: 900 }))
    await kind("Transfer")
    await show(<TransferEditorView />)
    expect((await back()).accountAmount).toBe(900)
  })

  it("takes a sent amount typed for a foreign entry in From's currency", async () => {
    await toTransfer({ ...split, currency: "USD" })
    await act(() => transfersStore.change({ sentAmount: 700 }))
    const form = await back()
    expect([form.currency, form.amount]).toEqual(["EUR", 700])
  })

  it("does not count an untouched entry as unsaved", async () => {
    await toTransfer()
    await back()
    expect(transactionsStore.unsaved.value).toBe(false)
  })

  it("opens an entry as before from a transfer page reached directly", async () => {
    await show(<TransferEditorView />)
    const form = await back()
    expect(form).toMatchObject({ categoryId: null, tagIds: [], parts: [], accountId: "wallet" })
  })

  for (const end of ["saved", "discarded"]) {
    it(`carries nothing from the old entry after the transfer is ${end}`, async () => {
      await toTransfer(split)
      // Saving and discarding both end with the form closed.
      await act(() => transfersStore.closeForm())
      await show(<TransferEditorView />)
      const form = await back()
      expect(form).toMatchObject({ categoryId: null, tagIds: [], parts: [], memo: "" })
    })
  }

  it("carries nothing into another household", async () => {
    await toTransfer(split)
    await act(() => {
      transfersStore.reset()
      transfersStore.groupId.value = "other"
      selectionStore.groupId.value = "other"
      groupsStore.groups.value = [{ ...groupsStore.groups.value[0], id: "other" }]
      accountsStore.groupId.value = "other"
      accountsStore.accounts.value = [
        { ...wallet, id: "away", groupId: "other" },
        { ...wallet, id: "away-2", groupId: "other", isDefault: false },
      ]
    })
    await show(<TransferEditorView />)
    await kind("Expense")
    expect(transactionsStore.form.value).toMatchObject({ tagIds: [], parts: [], memo: "" })
  })
})
