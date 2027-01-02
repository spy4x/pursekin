/**
 * The budgets page in envelope mode, in a browser DOM (happy-dom): ready to assign in each of its
 * states, the envelope rows, who may assign and when, past months under either method, and the
 * assign dialog's figures, warnings and messages.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import {
  type BudgetEnvelope,
  BudgetMethod,
  type BudgetMonth,
  type BudgetRow,
} from "@domain/budgets"
import { CategoryKind } from "@domain/categories"
import type { AssignActions, AssignFormView } from "./budget-envelopes.tsx"
import { type BudgetActions, BudgetsScreen, type BudgetsScreenProps } from "./budgets-screen.tsx"
import type { CategoryRow } from "../categories/category-parts.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = {
  document: globalThis.document,
  FormData: globalThis.FormData,
  location: globalThis.location,
  getComputedStyle: globalThis.getComputedStyle,
}

beforeAll(() => {
  Object.assign(globalThis, {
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

/** Draws the screen with `props`, in place of any screen an earlier call drew. */
async function mount(props: Partial<BudgetsScreenProps> = {}): Promise<void> {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ""
  root = document.createElement("div")
  document.body.append(root)
  await redraw(props)
}

/** Draws the screen again with `props` over the one on screen, keeping its state. */
async function redraw(props: Partial<BudgetsScreenProps>): Promise<void> {
  await act(() => render(<BudgetsScreen {...defaults} {...props} />, root!))
}

/** An element's text without the marks that isolate a name's direction. */
function text(selector: string): string {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return (element.textContent ?? "").replace(/[⁨⁩]/g, "")
}

function count(selector: string): number {
  return document.querySelectorAll(selector).length
}

async function click(selector: string): Promise<void> {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  await act(() => {
    element.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, cancelable: true }) as unknown as Event,
    )
  })
}

function category(id: string, name: string, parentId: string | null = null): CategoryRow {
  return {
    id,
    name,
    kind: CategoryKind.EXPENSE,
    parentId,
    icon: "tag",
    color: "#2563eb",
    archived: false,
  } as CategoryRow
}

const envelope = (
  assigned: number | null,
  spent: number,
  available: number | null,
  moved: Partial<BudgetEnvelope> = {},
): BudgetEnvelope => ({ assigned, movedIn: 0, movedOut: 0, spent, available, ...moved })

function row(categoryId: string, figures: BudgetEnvelope, parentId: string | null = null) {
  return {
    categoryId,
    parentId,
    limit: null,
    source: null,
    spending: figures.spent,
    currency: "EUR",
    band: null,
    percent: null,
    leftOut: [],
    rateDate: null,
    envelope: figures,
  } as BudgetRow
}

const home = { id: "019a0000-0000-7000-8000-000000000001", name: "Home", canWrite: true }
const SNACKS = { ...category("snacks", "Snacks", "food"), archived: true } as CategoryRow
const CATEGORIES = [
  category("food", "Food"),
  category("market", "Market", "food"),
  category("rent", "Rent"),
  SNACKS,
]
/** Food has money left, its Market is overspent, Rent got nothing yet. */
const ROWS = [
  row("food", envelope(15_000, 10_000, 5_000)),
  row("market", envelope(5_000, 6_000, -1_000), "food"),
  row("rent", envelope(0, 0, 0)),
]

function month(over: Partial<BudgetMonth> = {}): BudgetMonth {
  return {
    month: "2026-11",
    from: "2026-11-01",
    to: "2026-11-30",
    baseCurrency: "EUR",
    rows: ROWS,
    method: BudgetMethod.ENVELOPES,
    methodVersion: 1,
    rateDate: null,
    readyToAssign: 20_000,
    envelopeLeftOut: [],
    archivedEnvelopes: [],
    ...over,
  }
}

const noop = () => {}
const actions: BudgetActions = {
  onEdit: noop,
  onChange: noop,
  onSave: () => Promise.resolve(true),
  onRemove: () => Promise.resolve(true),
  onCancel: noop,
}
const assignActions: AssignActions = {
  onAssign: noop,
  onChooseCategory: noop,
  onChange: noop,
  onSave: () => Promise.resolve(true),
  onCancel: noop,
  onAssignSame: noop,
}

const defaults: BudgetsScreenProps = {
  group: home,
  month: "2026-11",
  now: new Date("2026-11-13T12:00:00Z"),
  timeZone: "UTC",
  onMonth: noop,
  budgets: month(),
  categories: CATEGORIES,
  loading: false,
  error: null,
  onRetry: noop,
  savedAt: null,
  plan: { allows: true, canManage: true },
  form: null,
  saving: false,
  actions,
  assignActions,
  assignForm: null,
  currentMethod: BudgetMethod.ENVELOPES,
  canChangeMethod: true,
}

const assignForm = (over: Partial<AssignFormView> = {}): AssignFormView => ({
  categoryId: "rent",
  amount: null,
  base: 0,
  conflict: false,
  categoryError: null,
  error: null,
  plan: null,
  ...over,
})

/** The accessible names of the Assign buttons, in page order. */
function assignButtons(): string[] {
  return [...document.querySelectorAll("[data-e2e=envelope-assign]")]
    .map((button) => (button.textContent ?? "").replace(/[⁨⁩]/g, ""))
}

describe("BudgetsScreen in envelope mode", () => {
  it("keeps a month under monthly limits on its limit bars, with no envelope parts", async () => {
    await mount({
      budgets: month({ method: BudgetMethod.LIMITS, readyToAssign: undefined }),
      currentMethod: BudgetMethod.LIMITS,
    })
    expect(count("[data-e2e=budgets-list]")).toBe(1)
    expect(count("[data-e2e=envelopes-ready]")).toBe(0)
    expect(count("[data-e2e=envelopes-list]")).toBe(0)
    expect(count("[data-e2e=budgets-method]")).toBe(0)
  })

  it("gives an editor this month's ready to assign, every envelope, and an Assign on each", async () => {
    await mount()
    expect(text("[data-e2e=envelopes-ready-amount]")).toBe("€200.00")
    expect(count("[data-e2e=envelopes-assign-money]")).toBe(1)
    expect(assignButtons()).toEqual(["Assign to Food", "Assign to Market", "Assign to Rent"])
    expect(text("[data-e2e=budgets-method]")).toContain("Budgeting method: Envelopes")
    expect(count("[data-e2e=budgets-method-change]")).toBe(1)
  })

  it("says what ready to assign means above zero, at zero, below zero and past the safe range", async () => {
    await mount()
    expect(text("[data-e2e=envelopes-ready-hint]")).toContain("Income not in an envelope yet")

    await mount({ budgets: month({ readyToAssign: 0 }) })
    expect(text("[data-e2e=envelopes-ready-zero]")).toBe(
      "All of November 2026's money is assigned.",
    )
    expect(document.querySelector("[data-e2e=envelopes-ready-amount]")!.className)
      .toContain("text-muted")
    expect(count("[data-e2e=envelopes-ready-hint]")).toBe(0)

    await mount({ budgets: month({ readyToAssign: -4_000 }) })
    expect(text("[data-e2e=envelopes-ready-over]")).toContain("You've assigned €40.00 more")
    expect(text("[data-e2e=envelopes-ready-amount]")).toBe("-€40.00")

    await mount({ budgets: month({ readyToAssign: null }) })
    expect(text("[data-e2e=envelopes-ready-too-large]")).toBe("Too large to show.")
    expect(count("[data-e2e=envelopes-ready-amount]")).toBe(0)
  })

  it("draws a neutral bar for money left, a danger bar and words for overspent, and none for an empty envelope", async () => {
    await mount()
    const food = "[data-e2e=envelope-food]"
    expect(text(`${food} [data-e2e=envelope-available]`)).toBe("€50.00")
    expect(document.querySelector(`${food} [role=progressbar] > div`)!.className)
      .toContain("bg-primary")
    expect(count(`${food} [data-e2e=envelope-overspent]`)).toBe(0)
    expect(document.querySelector(`${food} [role=progressbar]`)!.getAttribute("aria-label"))
      .toContain("Includes its subcategories.")

    const market = "[data-e2e=envelope-market]"
    expect(document.querySelector(`${market} [data-e2e=envelope-available]`)!.className)
      .toContain("text-danger")
    expect(text(`${market} [data-e2e=envelope-overspent]`)).toContain("€10.00 overspent")
    expect(document.querySelector(`${market} [role=progressbar] > div`)!.className)
      .toContain("bg-danger")

    const rent = "[data-e2e=envelope-rent]"
    expect(text(`${rent} [data-e2e=envelope-figures]`)).toBe("Nothing assigned")
    expect(count(`${rent} [role=progressbar]`)).toBe(0)
  })

  it("says too large to show for an envelope with a figure past the safe range", async () => {
    await mount({ budgets: month({ rows: [row("rent", envelope(null, 0, null))] }) })
    expect(text("[data-e2e=envelope-rent] [data-e2e=envelope-too-large]")).toBe(
      "Too large to show.",
    )
    expect(count("[data-e2e=envelope-rent] [role=progressbar]")).toBe(0)
  })

  it("tells an editor how the first month starts, with the help page, and a viewer who can assign", async () => {
    const empty = month({
      rows: [row("food", envelope(0, 2_000, -2_000)), row("rent", envelope(0, 0, 0))],
    })
    await mount({ budgets: empty })
    expect(text("[data-e2e=envelopes-start]")).toContain("Envelopes start in November 2026")
    expect(count("[data-e2e=budgets-help]")).toBe(0)
    const helpHref = "https://www.example.com/docs/household-budgets"
    await mount({ budgets: empty, helpHref })
    expect(document.querySelector("[data-e2e=envelopes-start] a")!.getAttribute("href"))
      .toBe(helpHref)

    await mount({ budgets: empty, group: { ...home, canWrite: false } })
    expect(text("[data-e2e=envelopes-start]")).toBe(
      "Nothing assigned for November 2026 yet. An editor can assign money.",
    )

    await mount()
    expect(count("[data-e2e=envelopes-start]")).toBe(0)
  })

  it("shows a past month as it was with no Assign, and lets a future month take money", async () => {
    await mount({ month: "2026-10", budgets: month({ month: "2026-10" }) })
    expect(text("[data-e2e=budgets-past]")).toBe(
      "October 2026 is over. Its envelopes show as they were.",
    )
    expect(assignButtons()).toEqual([])
    expect(count("[data-e2e=envelopes-assign-money]")).toBe(0)

    await mount({ month: "2026-12", budgets: month({ month: "2026-12" }) })
    expect(text("[data-e2e=budgets-future]")).toBe("December 2026 hasn't started yet.")
    expect(assignButtons().length).toBe(3)
  })

  it("shows a past month under the method it used, and names that method", async () => {
    await mount({
      month: "2026-10",
      budgets: month({ month: "2026-10", method: BudgetMethod.LIMITS, readyToAssign: undefined }),
    })
    expect(count("[data-e2e=budgets-list]")).toBe(1)
    expect(count("[data-e2e=envelopes-list]")).toBe(0)
    expect(text("[data-e2e=budgets-other-method]")).toBe("October 2026 used monthly limits.")

    await mount({
      month: "2026-10",
      budgets: month({ month: "2026-10" }),
      currentMethod: BudgetMethod.LIMITS,
    })
    expect(count("[data-e2e=envelopes-list]")).toBe(1)
    expect(text("[data-e2e=budgets-other-method]")).toBe("October 2026 used envelopes.")

    await mount({ month: "2026-10", budgets: month({ month: "2026-10" }) })
    expect(count("[data-e2e=budgets-other-method]")).toBe(0)
  })

  it("gives a viewer the figures with no Assign and one line that says why", async () => {
    await mount({ group: { ...home, canWrite: false }, actions: undefined, canChangeMethod: false })
    expect(text("[data-e2e=envelopes-ready-amount]")).toBe("€200.00")
    expect(assignButtons()).toEqual([])
    expect(count("[data-e2e=envelopes-assign-money]")).toBe(0)
    expect(count("[data-e2e=budgets-method-change]")).toBe(0)
    expect(count("[data-e2e=budgets-read-only]")).toBe(1)
  })

  it("shows the device's saved copy with its figures and no Assign", async () => {
    await mount({ savedAt: Date.UTC(2026, 10, 12, 9, 30) })
    expect(text("[data-e2e=envelope-food] [data-e2e=envelope-available]")).toBe("€50.00")
    expect(assignButtons()).toEqual([])
    expect(count("[data-e2e=envelopes-assign-money]")).toBe(0)
  })

  it("says which day's rate its converted figures rest on, and nothing when none converted (#525)", async () => {
    await mount({ budgets: month({ rateDate: "2026-11-27" }) })
    expect(text("[data-e2e=budgets-rates]"))
      .toBe("Latest exchange rate used here: Nov 27, 2026")

    await mount()
    expect(count("[data-e2e=budgets-rates]")).toBe(0)
  })

  it("names the currencies the envelopes left out, and folds archived envelopes under a count", async () => {
    await mount({
      budgets: month({
        envelopeLeftOut: ["USD", "GBP"],
        archivedEnvelopes: [{
          categoryId: "snacks",
          parentId: null,
          envelope: envelope(0, 0, 3_000),
        }],
      }),
    })
    expect(text("[data-e2e=budgets-left-out]")).toBe(
      "Amounts in GBP and USD are left out: no exchange rate yet.",
    )
    const archived = document.querySelector("[data-e2e=envelopes-archived]") as HTMLDetailsElement
    expect(archived.tagName).toBe("DETAILS")
    expect(archived.open).toBe(false)
    expect(text("[data-e2e=envelopes-archived] summary")).toBe(
      "Archived categories with money left (1)",
    )
    expect(text("[data-e2e=envelopes-archived] li")).toContain("Snacks")
  })

  it("opens the dialog on a row's category, and Assign money with a category select", async () => {
    const opened: (string | null)[] = []
    await mount({ assignActions: { ...assignActions, onAssign: (id) => opened.push(id) } })
    await click("[data-e2e=envelope-market] [data-e2e=envelope-assign]")
    await click("[data-e2e=envelopes-assign-money]")
    expect(opened).toEqual(["market", null])

    await mount({ assignForm: assignForm({ categoryId: null, base: null }) })
    expect(count("[data-e2e=assign-category]")).toBe(1)
    expect(count("[data-e2e=assign-figures]")).toBe(0)
  })

  it("shows what an amount leaves, and warns past ready to assign while still saving", async () => {
    let saved = 0
    await mount({
      assignForm: assignForm({ amount: 25_000 }),
      assignActions: { ...assignActions, onSave: () => (saved++, Promise.resolve(true)) },
    })
    expect(text("[data-e2e=assign-after]")).toBe(
      `After this: Rent €250.00 available, -\u2060€50.00 left to assign.`,
    )
    expect(text("[data-e2e=assign-over]")).toBe("That's €50.00 more than ready to assign.")
    await click("[data-e2e=assign-save]")
    expect(saved).toBe(1)

    await mount({ assignForm: assignForm({ amount: 5_000 }) })
    expect(count("[data-e2e=assign-over]")).toBe(0)
  })

  it("shows a parent's own balance, now and after, and says it leaves out subcategories (#1026)", async () => {
    const hint = "These amounts leave out subcategories, which have their own envelopes."
    const described = () =>
      document.querySelector("#assign-amount")!.getAttribute("aria-describedby")!.split(" ")
        .map((id) => text(`#${id}`)).join(" ")
    // Food's €50.00 on the page holds Market's -€10.00, so Food itself has €60.00.
    await mount({ assignForm: assignForm({ categoryId: "food", amount: 11_000, base: 10_000 }) })
    expect(text("[data-e2e=assign-figures]")).toContain("Available now €60.00")
    expect(text("[data-e2e=assign-after]")).toBe(
      "After this: Food €70.00 available, €190.00 left to assign.",
    )
    expect(described()).toContain(hint)

    await mount({ assignForm: assignForm({ categoryId: "market", amount: 6_000, base: 5_000 }) })
    expect(text("[data-e2e=assign-figures]")).toContain("Available now -\u2060€10.00")
    expect(described()).not.toContain(hint)
  })

  it("leaves out an archived subcategory's money too, and says so (#1026)", async () => {
    await mount({
      budgets: month({
        rows: [row("food", envelope(5_000, 0, 5_000))],
        archivedEnvelopes: [{
          categoryId: "snacks",
          parentId: "food",
          envelope: envelope(3_000, 0, 3_000),
        }],
      }),
      assignForm: assignForm({ categoryId: "food", amount: 2_000, base: 2_000 }),
    })
    expect(text("[data-e2e=assign-figures]")).toContain("Available now €20.00")
    expect(text("[data-e2e=assign-amount]")).toContain("These amounts leave out subcategories")
  })

  it("says when someone else changed the amount, and why a save failed", async () => {
    await mount({ assignForm: assignForm({ amount: 6_000, base: 6_000, conflict: true }) })
    expect(text("[data-e2e=assign-conflict]")).toBe(
      "Someone else changed this amount. You now see their change.",
    )
    expect(count("[data-e2e=assign-after]")).toBe(0)

    await mount({ assignForm: assignForm({ error: { key: "AssignDialog.gone" } }) })
    expect(text("[data-e2e=assign-error]")).toContain("This category was archived or deleted")

    await mount({ assignForm: assignForm({ error: { key: "AssignDialog.failed" } }) })
    expect(text("[data-e2e=assign-error]")).toContain("The money could not be assigned.")
  })

  it("returns focus to the row's Assign when the dialog closes", async () => {
    await mount()
    await click("[data-e2e=envelope-rent] [data-e2e=envelope-assign]")
    await redraw({ assignForm: assignForm() })
    await redraw({ assignForm: null })
    expect(document.activeElement?.getAttribute("data-e2e")).toBe("envelope-assign")
    expect(document.activeElement?.getAttribute("data-budget-action")).toBe("rent")
  })

  it("moves focus to the heading when a partner's switch to limits took Assign money away", async () => {
    await mount()
    await click("[data-e2e=envelopes-assign-money]")
    await redraw({ assignForm: assignForm({ categoryId: null, base: null }) })
    await redraw({
      assignForm: null,
      budgets: month({ method: BudgetMethod.LIMITS, readyToAssign: undefined }),
      currentMethod: BudgetMethod.LIMITS,
    })
    expect(document.activeElement?.tagName).toBe("H1")
  })
})

/** Last month's assignments: Rent in the main currency, Food in another one. */
const LAST = [
  { month: "2026-10", categoryId: "rent", amount: 40_000, currency: "EUR" },
  { month: "2026-10", categoryId: "food", amount: 30_000, currency: "USD" },
]

describe("BudgetsScreen assigning the same as last month", () => {
  const withLast = (over: Partial<BudgetMonth> = {}) =>
    month({ lastMonthAssignments: LAST, ...over })
  const action = "[data-e2e=envelopes-assign-same]"

  it("offers an editor this month's action named after last month, and sends it once per press", async () => {
    let sent = 0
    await mount({
      budgets: withLast(),
      assignActions: { ...assignActions, onAssignSame: () => void sent++ },
    })
    expect(text(action)).toBe("Assign the same as October 2026")
    expect(document.querySelector(action)?.getAttribute("data-budget-action")).toBe(
      "assign-same",
    )
    await click(action)
    expect(sent).toBe(1)
  })

  it("hides the action when last month has nothing to copy", async () => {
    await mount({ budgets: withLast({ lastMonthAssignments: [] }) })
    expect(count(action)).toBe(0)
    await mount({ budgets: month() })
    expect(count(action)).toBe(0)
  })

  it("hides the action from a viewer", async () => {
    await mount({ budgets: withLast(), group: { ...home, canWrite: false }, actions: undefined })
    expect(count(action)).toBe(0)
  })

  it("hides the action offline, where the page gets no assign changes", async () => {
    await mount({ budgets: withLast(), assignActions: undefined })
    expect(count(action)).toBe(0)
  })

  it("hides the action on the device's saved copy", async () => {
    await mount({ budgets: withLast(), savedAt: Date.UTC(2026, 10, 12, 9, 30) })
    expect(count(action)).toBe(0)
  })

  it("hides the action in a past month", async () => {
    await mount({ month: "2026-10", budgets: withLast({ month: "2026-10" }) })
    expect(count(action)).toBe(0)
  })

  it("offers the action in next month, named after the month before it", async () => {
    const november = LAST.map((entry) => ({ ...entry, month: "2026-11" }))
    await mount({
      month: "2026-12",
      budgets: month({ month: "2026-12", lastMonthAssignments: november }),
    })
    expect(text(action)).toBe("Assign the same as November 2026")
  })

  it("hides the action in a month of limits", async () => {
    await mount({
      budgets: withLast({ method: BudgetMethod.LIMITS, readyToAssign: undefined }),
      currentMethod: BudgetMethod.LIMITS,
    })
    expect(count(action)).toBe(0)
  })

  it("shows the action busy while it sends", async () => {
    await mount({ budgets: withLast(), saving: true })
    expect(document.querySelector(action)?.getAttribute("aria-busy")).toBe("true")
  })

  it("says why the action failed, and shows the plan's refusal instead", async () => {
    await mount({
      budgets: withLast(),
      assignSameFailure: { error: { key: "Envelopes.assignSameFailed" }, plan: null },
    })
    expect(text("[data-e2e=envelopes-assign-same-error]")).toContain(
      "Last month's amounts could not be assigned.",
    )
    await mount({
      budgets: withLast(),
      assignSameFailure: {
        error: null,
        plan: {
          code: "PLAN_FEATURE_MISSING",
          entitlement: "budgets",
          limit: null,
          canUpgrade: true,
        },
      },
    })
    expect(count("[data-e2e=envelopes-assign-same-error]")).toBe(0)
    expect(count("[data-e2e=plan-refusal]")).toBe(1)
  })

  it("offers last month's amount in the dialog when it was in the main currency, and fills it", async () => {
    const changed: (number | null)[] = []
    await mount({
      budgets: withLast(),
      assignForm: assignForm({ categoryId: "rent" }),
      assignActions: { ...assignActions, onChange: (amount) => changed.push(amount) },
    })
    expect(text("[data-e2e=assign-same-fill]")).toBe("Same as October 2026 (€400.00)")
    await click("[data-e2e=assign-same-fill]")
    expect(changed).toEqual([40_000])
  })

  it("offers no quick fill for an envelope last month left empty", async () => {
    await mount({ budgets: withLast(), assignForm: assignForm({ categoryId: "market" }) })
    expect(count("[data-e2e=assign-same-fill]")).toBe(0)
  })

  it("offers no quick fill for last month's amount in another currency", async () => {
    await mount({ budgets: withLast(), assignForm: assignForm({ categoryId: "food" }) })
    expect(count("[data-e2e=assign-same-fill]")).toBe(0)
  })

  it("offers no quick fill before a category is chosen", async () => {
    await mount({
      budgets: withLast(),
      assignForm: assignForm({ categoryId: null, base: null }),
    })
    expect(count("[data-e2e=assign-same-fill]")).toBe(0)
  })
})
