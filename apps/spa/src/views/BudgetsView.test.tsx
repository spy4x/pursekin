/**
 * The budgets page wired to the real stores, in a browser DOM (happy-dom): what the message after
 * assigning money says. The stores' reads and the assignment are stubbed, so the page never reaches
 * the server; `BudgetsScreen` itself is tested in `libs/ui/budgets`.
 */
import "@preact/signals"
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { currentPeriod, PeriodUnit } from "@spy4x/time/period"
import { BudgetMethod, type BudgetMonth, type BudgetRow } from "@domain/budgets"
import { GroupRole } from "@domain/groups"
import { billingStore } from "../state/billing.ts"
import { budgetMethodStore } from "../state/budget-method.ts"
import { budgetsStore } from "../state/budgets.ts"
import { categoriesStore } from "../state/categories.ts"
import { groupsStore } from "../state/groups.ts"
import { selectionStore } from "../state/selection.ts"
import { toasts } from "../state/toasts.ts"
import { BudgetsView } from "./BudgetsView.tsx"

const window = new Window({ url: "http://app.localhost/budgets" })
const NAMES = ["document", "location", "history", "getComputedStyle", "FormData"] as const
const own = Object.fromEntries(
  NAMES.map((name) => [name, (globalThis as Record<string, unknown>)[name]]),
)
const real = {
  open: budgetsStore.open,
  assign: budgetsStore.assign,
  categories: categoriesStore.open,
  method: budgetMethodStore.open,
  billing: billingStore.load,
}

const groupId = "019a0000-0000-7000-8000-00000000000a"
const thisMonth = currentPeriod(PeriodUnit.Month, { now: new Date(), timeZone: "UTC" })
  .from.slice(0, 7)

function row(categoryId: string, available: number, parentId: string | null = null): BudgetRow {
  return {
    categoryId,
    parentId,
    limit: null,
    source: null,
    spending: 0,
    currency: "EUR",
    band: null,
    percent: null,
    leftOut: [],
    rateDate: null,
    envelope: { assigned: available, movedIn: 0, movedOut: 0, spent: 0, available },
  }
}

/** Food holds €80.00 with its Market's €50.00 in it, and €30.00 itself; Rent has no subcategory. */
const assigned = {
  month: thisMonth,
  from: `${thisMonth}-01`,
  to: `${thisMonth}-28`,
  baseCurrency: "EUR",
  rows: [row("food", 8_000), row("market", 5_000, "food"), row("rent", 4_000)],
  method: BudgetMethod.ENVELOPES,
  methodVersion: 1,
  rateDate: null,
  readyToAssign: 20_000,
  envelopeLeftOut: [],
  archivedEnvelopes: [],
} as BudgetMonth

beforeAll(() => {
  Object.assign(globalThis, {
    document: window.document,
    location: window.location,
    history: window.history,
    getComputedStyle: window.getComputedStyle.bind(window),
    FormData: window.FormData,
  })
  const nothing = () => Promise.resolve()
  Object.assign(budgetsStore, { open: nothing, assign: () => Promise.resolve(true) })
  Object.assign(categoriesStore, { open: nothing })
  Object.assign(budgetMethodStore, { open: nothing })
  Object.assign(billingStore, { load: nothing })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  Object.assign(budgetsStore, { open: real.open, assign: real.assign })
  Object.assign(categoriesStore, { open: real.categories })
  Object.assign(budgetMethodStore, { open: real.method })
  Object.assign(billingStore, { load: real.billing })
  await window.happyDOM.close()
})

let root: HTMLElement | null = null

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  root?.remove()
  root = null
  toasts.clear()
  budgetsStore.reset()
  groupsStore.reset()
  selectionStore.groupId.value = null
})

/** Saves the assign dialog opened on `categoryId`; resolves the message that follows. */
async function messageAfterAssigning(categoryId: string): Promise<string> {
  groupsStore.groups.value = [{
    id: groupId,
    name: "Home",
    role: GroupRole.OWNER,
    authorizationRevision: "1",
    changeSequence: "1",
    updatedAt: "2026-10-01T00:00:00.000Z",
  }]
  groupsStore.loading.value = false
  selectionStore.groupId.value = groupId
  budgetsStore.groupId.value = groupId
  budgetsStore.month.value = thisMonth
  budgetsStore.budgets.value = assigned
  budgetsStore.startAssign(categoryId)
  root = window.document.createElement("div") as unknown as HTMLElement
  window.document.body.appendChild(root as never)
  await act(() => render(<BudgetsView />, root!))
  const save = document.querySelector("[data-e2e=assign-save]")
  if (!save) throw new Error("the assign dialog is not open")
  await act(async () => {
    save.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, cancelable: true }) as unknown as Event,
    )
    await Promise.resolve()
  })
  const message = toasts.list.value.find((toast) => toast.dataE2E === "budget-assigned")
  return String(message?.body).replace(/[⁨⁩]/g, "")
}

describe("the message after assigning money", () => {
  it("names a parent's own balance, without its subcategories' (#1026)", async () => {
    expect(await messageAfterAssigning("food")).toBe("€30.00 available, €200.00 left to assign.")
  })

  it("names the whole balance of a category without subcategories", async () => {
    expect(await messageAfterAssigning("rent")).toBe("€40.00 available, €200.00 left to assign.")
  })

  it("skips the move toast when the household changed while moving", async () => {
    const moveDone = Promise.withResolvers<
      {
        groupId: string
        month: string
        fromCategoryId: string
        toCategoryId: string
        amount: number
      } | null
    >()
    const prevMove = budgetsStore.move
    budgetsStore.move = () => moveDone.promise
    try {
      groupsStore.groups.value = [{
        id: groupId,
        name: "Home",
        role: GroupRole.OWNER,
        authorizationRevision: "1",
        changeSequence: "1",
        updatedAt: "2026-10-01T00:00:00.000Z",
      }]
      groupsStore.loading.value = false
      selectionStore.groupId.value = groupId
      budgetsStore.groupId.value = groupId
      budgetsStore.month.value = thisMonth
      budgetsStore.budgets.value = assigned
      budgetsStore.startMove("rent")
      budgetsStore.changeMove({ fromCategoryId: "food", amount: 1_000 })
      root = window.document.createElement("div") as unknown as HTMLElement
      window.document.body.appendChild(root as never)
      await act(() => render(<BudgetsView />, root!))
      const save = document.querySelector("[data-e2e=move-save]")
      if (!save) throw new Error("the move dialog is not open")
      await act(async () => {
        save.dispatchEvent(
          new window.MouseEvent("click", { bubbles: true, cancelable: true }) as unknown as Event,
        )
        budgetsStore.groupId.value = "other"
        moveDone.resolve({
          groupId,
          month: thisMonth,
          fromCategoryId: "food",
          toCategoryId: "rent",
          amount: 1_000,
        })
        await Promise.resolve()
      })
      expect(toasts.list.value.some((toast) => toast.dataE2E === "budget-moved")).toBe(false)
    } finally {
      budgetsStore.move = prevMove
    }
  })
})
