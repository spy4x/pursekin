/**
 * Moving money between envelopes on the budgets page, in a browser DOM (happy-dom): who gets Move
 * money and where, the dialog's choices, its live figures, warning, note and messages, and where
 * focus goes when it closes.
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
import type { AssignActions } from "./budget-envelopes.tsx"
import type { MoveActions, MoveFormView } from "./budget-move.tsx"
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

const envelope = (assigned: number, spent: number, available: number): BudgetEnvelope => ({
  assigned,
  movedIn: 0,
  movedOut: 0,
  spent,
  available,
})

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
const CATEGORIES = [
  category("food", "Food"),
  category("market", "Market", "food"),
  category("rent", "Rent"),
]
/** Food has money left, its Market is overspent by 10.00, Rent got nothing yet. */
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
}
const moveActions: MoveActions = {
  onMove: noop,
  onChange: noop,
  onSave: () => Promise.resolve(true),
  onCancel: noop,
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
  moveActions,
  moveForm: null,
  currentMethod: BudgetMethod.ENVELOPES,
  canChangeMethod: true,
}

const moveForm = (over: Partial<MoveFormView> = {}): MoveFormView => ({
  id: "019a0000-0000-7000-8000-0000000000aa",
  fromCategoryId: null,
  toCategoryId: null,
  amount: null,
  fromError: null,
  toError: null,
  amountError: null,
  error: null,
  plan: null,
  ...over,
})

/** The accessible names of the rows' Move buttons, in page order. */
function rowMoveButtons(): string[] {
  return [...document.querySelectorAll("[data-e2e=envelope-move]")]
    .map((button) => (button.textContent ?? "").replace(/[⁨⁩]/g, ""))
}

/** The values a select offers, the empty choice left out. */
function choices(selector: string): string[] {
  return [...document.querySelectorAll(`${selector} option`)]
    .map((option) => option.getAttribute("value") ?? "")
    .filter((value) => value !== "")
}

describe("Move money on the budgets page", () => {
  it("gives an editor Move money next to Assign money, and a Move named after each overspent envelope", async () => {
    await mount()
    expect(count("[data-e2e=envelopes-move-money]")).toBe(1)
    expect(text("[data-e2e=envelopes-move-money]")).toBe("Move money")
    expect(rowMoveButtons()).toEqual(["Move money to Market"])
  })

  it("offers no Move money while the page passes no move changes, or to a viewer", async () => {
    await mount({ moveActions: undefined })
    expect(count("[data-e2e=envelopes-move-money]")).toBe(0)
    expect(rowMoveButtons()).toEqual([])

    await mount({ group: { ...home, canWrite: false }, actions: undefined })
    expect(count("[data-e2e=envelopes-move-money]")).toBe(0)
    expect(rowMoveButtons()).toEqual([])
  })

  it("opens Move money with nothing chosen from the page, and from an overspent row on that row", async () => {
    const opened: (string | null)[] = []
    await mount({ moveActions: { ...moveActions, onMove: (id) => opened.push(id) } })
    await click("[data-e2e=envelopes-move-money]")
    await click("[data-e2e=envelope-market] [data-e2e=envelope-move]")
    expect(opened).toEqual([null, "market"])
  })

  it("lists each envelope with what it holds in From, leaves From out of To, and marks From to take focus", async () => {
    await mount({ moveForm: moveForm({ fromCategoryId: "food" }) })
    expect(text("#move-from option[value=market]")).toBe("— Market · -€10.00")
    expect(choices("#move-from")).toEqual(["food", "market", "rent"])
    expect(choices("#move-to")).toEqual(["market", "rent"])
    // happy-dom does not move focus on `autofocus`; the browser test checks the focus itself.
    expect((document.querySelector("#move-from") as HTMLSelectElement).autofocus).toBe(true)
  })

  it("shows what both envelopes hold after the move, and warns when From goes below zero while still sending", async () => {
    let saved = 0
    await mount({
      moveForm: moveForm({ fromCategoryId: "rent", toCategoryId: "market", amount: 1_000 }),
      moveActions: { ...moveActions, onSave: () => (saved++, Promise.resolve(true)) },
    })
    expect(text("[data-e2e=move-after]")).toBe("After this: Rent -⁠€10.00 · Market €0.00")
    expect(text("[data-e2e=move-below]")).toBe("This takes Rent below zero.")
    await click("[data-e2e=move-save]")
    expect(saved).toBe(1)

    // A parent's own balance is €60.00 here (its €50.00 total less Market's -€10.00): the move
    // takes from that, not from the family total.
    await mount({
      moveForm: moveForm({ fromCategoryId: "food", toCategoryId: "rent", amount: 1_000 }),
    })
    expect(text("[data-e2e=move-after]")).toBe("After this: Food €50.00 · Rent €10.00")
    expect(count("[data-e2e=move-below]")).toBe(0)
  })

  it("moves by a parent's own balance, not its family's", async () => {
    // Food itself holds 0.00; its Market is at -50.00, so Food's family total is -50.00 too.
    await mount({
      budgets: month({
        rows: [
          row("food", envelope(0, 5_000, -5_000)),
          row("market", envelope(0, 5_000, -5_000), "food"),
          row("rent", envelope(0, 0, 0)),
        ],
      }),
      moveForm: moveForm({ fromCategoryId: "rent", toCategoryId: "food", amount: 5_000 }),
    })
    // Food gets no Move button: only Market's overspend has one.
    expect(rowMoveButtons()).toEqual(["Move money to Market"])
    expect(text("#move-to option[value=food]")).toBe("Food · €0.00")
    // The €50.00 lands in Food itself, so Food ends at €50.00, not at its family's €0.00.
    expect(text("[data-e2e=move-after]")).toContain("Food €50.00")

    // Market holds 50.00 that belongs to it, so Food's own 0.00 cannot give any away: a move out
    // of Food warns, and its family total of 50.00 does not offer that money.
    await mount({
      budgets: month({
        rows: [
          row("food", envelope(5_000, 0, 5_000)),
          row("market", envelope(5_000, 0, 5_000), "food"),
          row("rent", envelope(0, 0, 0)),
        ],
      }),
      moveForm: moveForm({ fromCategoryId: "food", toCategoryId: "rent", amount: 5_000 }),
    })
    expect(text("#move-from option[value=food]")).toBe("Food · €0.00")
    expect(text("[data-e2e=move-below]")).toBe("This takes Food below zero.")
    expect(rowMoveButtons()).toEqual([])

    // Food itself is overspent by 10.00, which Market's 50.00 hides in the family total.
    await mount({
      budgets: month({
        rows: [
          row("food", envelope(5_000, 1_000, 4_000)),
          row("market", envelope(5_000, 0, 5_000), "food"),
          row("rent", envelope(0, 0, 0)),
        ],
      }),
    })
    expect(rowMoveButtons()).toEqual(["Move money to Food"])
  })

  it("says its amounts leave out subcategories, only where there are any", async () => {
    const hint = "These amounts leave out subcategories, which have their own envelopes."
    await mount({ moveForm: moveForm() })
    const from = document.querySelector("#move-from")!
    const described = from.getAttribute("aria-describedby")!.split(" ")
    expect(described.map((id) => text(`#${id}`))).toContain(hint)

    const rows = [row("food", envelope(0, 0, 0)), row("rent", envelope(0, 0, 0))]
    await mount({ budgets: month({ rows }), moveForm: moveForm() })
    expect(document.body.textContent).not.toContain(hint)
  })

  it("says what each field lacks, that a move is final, and why a move failed", async () => {
    await mount({
      moveForm: moveForm({
        fromError: { key: "MoveDialog.fromRequired" },
        toError: { key: "MoveDialog.toRequired" },
        amountError: { key: "MoveDialog.amountAboveZero" },
      }),
    })
    expect(text("[data-e2e=move-dialog]")).toContain("Choose where the money comes from.")
    expect(text("[data-e2e=move-dialog]")).toContain("Choose where the money goes.")
    expect(text("[data-e2e=move-dialog]")).toContain("Type an amount above zero.")
    expect(text("[data-e2e=move-note]")).toBe(
      "A move can't be edited or deleted. To undo it, move the money back.",
    )
    expect(count("[data-e2e=move-after]")).toBe(0)

    await mount({ moveForm: moveForm({ error: { key: "MoveDialog.gone" } }) })
    expect(text("[data-e2e=move-error]")).toContain("archived or deleted")
  })

  const held = (categoryId: string, available: number | null, parentId: string | null = null) => ({
    categoryId,
    parentId,
    envelope: { ...envelope(0, 0, 0), available },
  })
  const archivedCategories = [
    ...CATEGORIES,
    ...[
      category("gym", "Gym"),
      category("fruit", "Fruit", "food"),
      category("old", "Old"),
      category("part", "Part", "old"),
      category("empty", "Empty"),
      category("minus", "Minus"),
      category("big", "Big"),
    ].map((one) => ({ ...one, archived: true })),
  ]
  /** Archived Fruit's 20.00 is also inside Food's 50.00; Part's is inside Old's. */
  const archivedMonth = month({
    archivedEnvelopes: [
      held("gym", 3_000),
      held("fruit", 2_000, "food"),
      held("old", 700),
      held("part", 400, "old"),
      held("empty", 0),
      held("minus", -100),
      held("big", null),
    ],
  })
  const mountArchived = (over: Partial<MoveFormView> = {}) =>
    mount({ categories: archivedCategories, budgets: archivedMonth, moveForm: moveForm(over) })

  it("offers archived envelopes that hold money in From under Archived, and never in To", async () => {
    await mountArchived()
    expect(document.querySelector("#move-from optgroup")?.getAttribute("label")).toBe("Archived")
    expect(choices("#move-from")).toEqual([
      "food",
      "market",
      "rent",
      "fruit",
      "gym",
      "old",
      "part",
    ])
    expect(choices("#move-from optgroup")).toEqual(["fruit", "gym", "old", "part"])
    expect(text("#move-from option[value=gym]")).toBe("Gym · €30.00")
    expect(text("#move-from option[value=part]")).toBe("— Part · €4.00")
    expect(choices("#move-to")).toEqual(["food", "market", "rent"])
  })

  it("offers an archived parent by its own money, not its family's", async () => {
    const offered = async (family: number, child: number) => {
      const archivedEnvelopes = [held("old", family), held("part", child, "old")]
      const budgets = month({ archivedEnvelopes })
      await mount({ categories: archivedCategories, budgets, moveForm: moveForm() })
      return choices("#move-from optgroup")
    }
    expect(await offered(400, 400)).toEqual(["part"])
    expect(await offered(-100, -600)).toEqual(["old"])
    expect(text("#move-from option[value=old]")).toBe("Old · €5.00")
  })

  it("draws no Archived group while no archived envelope holds money", async () => {
    for (const archivedEnvelopes of [undefined, [], [held("empty", 0), held("minus", -100)]]) {
      await mount({
        categories: archivedCategories,
        budgets: month({ archivedEnvelopes }),
        moveForm: moveForm(),
      })
      expect(count("#move-from optgroup")).toBe(0)
      expect(choices("#move-from")).toEqual(["food", "market", "rent"])
    }
  })

  it("keeps the chosen archived envelope in From once it holds nothing", async () => {
    await mountArchived({ fromCategoryId: "minus" })
    expect(choices("#move-from optgroup")).toEqual(["fruit", "gym", "minus", "old", "part"])
  })

  it("shows what a move out of an archived subcategory leaves it and its parent, and warns below zero", async () => {
    await mountArchived({ fromCategoryId: "fruit", toCategoryId: "rent", amount: 2_500 })
    expect(text("[data-e2e=move-after]")).toBe("After this: Fruit -⁠€5.00 · Rent €25.00")
    expect(text("[data-e2e=move-below]")).toBe("This takes Fruit below zero.")

    // Food's own €40.00 gains the €10.00 Fruit gives it; its family total stays at €50.00.
    await mountArchived({ fromCategoryId: "fruit", toCategoryId: "food", amount: 1_000 })
    expect(text("[data-e2e=move-after]")).toBe("After this: Fruit €10.00 · Food €50.00")
  })

  it("says a move out of an archived envelope can't be moved back", async () => {
    await mountArchived({ fromCategoryId: "gym" })
    expect(text("[data-e2e=move-note]")).toBe(
      "A move can't be edited or deleted. Gym is archived, so the money can't be moved back into it.",
    )
    await mountArchived({ fromCategoryId: "food" })
    expect(text("[data-e2e=move-note]")).toBe(
      "A move can't be edited or deleted. To undo it, move the money back.",
    )
  })

  it("returns focus to Move money, and to it as well when the row that opened the dialog is covered", async () => {
    await mount()
    await click("[data-e2e=envelopes-move-money]")
    await redraw({ moveForm: moveForm() })
    await redraw({ moveForm: null })
    expect(document.activeElement?.getAttribute("data-e2e")).toBe("envelopes-move-money")

    await mount()
    await click("[data-e2e=envelope-market] [data-e2e=envelope-move]")
    await redraw({ moveForm: moveForm({ toCategoryId: "market", amount: 1_000 }) })
    const covered = [ROWS[0], row("market", envelope(5_000, 6_000, 0), "food"), ROWS[2]]
    await redraw({ moveForm: null, budgets: month({ rows: covered }) })
    expect(document.activeElement?.getAttribute("data-e2e")).toBe("envelopes-move-money")
  })

  it("hands focus to Move money when the month read after the move takes the row's Move away", async () => {
    await mount()
    // The store opens the dialog in the same render as the click, as the app's signal does.
    const opened = moveForm({ toCategoryId: "market", amount: 1_000 })
    await act(() => {
      document.querySelector<HTMLElement>("[data-e2e=envelope-market] [data-e2e=envelope-move]")!
        .click()
      render(<BudgetsScreen {...defaults} moveForm={opened} />, root!)
    })
    await redraw({ moveForm: null })
    expect(document.activeElement?.getAttribute("data-e2e")).toBe("envelope-move")
    const covered = [ROWS[0], row("market", envelope(5_000, 6_000, 0), "food"), ROWS[2]]
    await redraw({ budgets: month({ rows: covered }) })
    expect(document.activeElement?.getAttribute("data-e2e")).toBe("envelopes-move-money")
  })
})
