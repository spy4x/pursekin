/**
 * The overview's budgets widget as a member sees it: the card names its month, one sentence counts
 * the budgets on track and names the one most over, a currency with no rate is named instead of a
 * sentence, the Budgets screen's bars are drawn read-only, and the link opens that month's Budgets
 * screen of the overview's household. Rendered as server HTML and read in a browser DOM
 * (happy-dom).
 */
import { expect } from "@std/expect"
import { afterAll, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { renderToString } from "preact-render-to-string"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import { createFormatters } from "@spy4x/time/format"
import {
  type ArchivedEnvelope,
  BUDGET_WIDGET_IDS,
  BUDGET_WIDGETS,
  budgetBand,
  BudgetLimitSource,
  BudgetMethod,
  type BudgetMonth,
  type BudgetRow,
  type BudgetWidgetResult,
  countedEnvelopes,
} from "@domain/budgets"
import { overviewPeriods } from "@domain/groups"
import { MONEY_WIDGET_IDS, MONEY_WIDGETS } from "@domain/transactions"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import app from "@i18n/app/en.ts"
import appFr from "@i18n/app/fr.ts"
import { BUDGET_WIDGET_VIEWS, budgetSentence, budgetsLinkHref } from "./budget-widgets.tsx"
import { OVERVIEW_VIEWS, OVERVIEW_WIDGETS } from "../overview/overview-widgets.ts"
import type { WidgetDrawContext } from "../notes/note-widgets.tsx"
import { ENGLISH } from "../shell/i18n-testing.ts"

const window = new Window({ url: "http://app.localhost/" })
const own = { document: globalThis.document, location: globalThis.location }

beforeAll(() => {
  // A link reads the page's origin when it is clicked.
  Object.assign(globalThis, { document: window.document, location: window.location })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

const CONTEXT: WidgetDrawContext = {
  periods: overviewPeriods({ from: "2026-11-01", to: "2026-11-30" })!,
  endsToday: true,
  groupId: "g-a",
  format: createFormatters({ locale: "en-GB", timeZone: "UTC", hourCycle: null }),
}
const FOOD = "019a5b0e-1af5-7f04-8ae4-b1ee5d114001"
const GROCERIES = "019a5b0e-1af5-7f04-8ae4-b1ee5d114002"
const RENT = "019a5b0e-1af5-7f04-8ae4-b1ee5d114003"
const CAFES = "019a5b0e-1af5-7f04-8ae4-b1ee5d114004"
const NAMES: Record<string, string> = {
  [FOOD]: "Food",
  [GROCERIES]: "Groceries",
  [RENT]: "Rent",
  [CAFES]: "Cafes",
}

/** A row of `categoryId` with its own limit `limit` and `spending`, in USD, changed by `extra`. */
function limitRow(
  categoryId: string,
  spending: number | null,
  limit: number,
  extra: Partial<BudgetRow> = {},
): BudgetRow {
  const banded = spending === null ? null : budgetBand(spending, limit)
  return {
    categoryId,
    parentId: null,
    limit: { amount: limit, currency: "USD" },
    source: BudgetLimitSource.OWN,
    spending,
    currency: "USD",
    band: banded?.band ?? null,
    percent: banded?.percent ?? null,
    leftOut: [],
    rateDate: null,
    ...extra,
  }
}

/** A row with no limit: the category's spending only. */
function bareRow(categoryId: string, spending = 0, parentId: string | null = null): BudgetRow {
  return {
    ...limitRow(categoryId, spending, 1),
    parentId,
    limit: null,
    source: null,
    band: null,
    percent: null,
  }
}

/** November 2026 with `rows`, and its categories named, changed by `extra`. */
function result(rows: BudgetRow[], extra: Partial<BudgetMonth> = {}): BudgetWidgetResult {
  const budgets: BudgetMonth = {
    month: "2026-11",
    from: "2026-11-01",
    to: "2026-11-30",
    baseCurrency: "USD",
    rows,
    method: BudgetMethod.LIMITS,
    methodVersion: null,
    rateDate: null,
    ...extra,
  }
  return {
    budgets,
    categories: rows.map((row) => ({
      id: row.categoryId,
      name: NAMES[row.categoryId],
      icon: "tag",
      color: "#336699",
      parentId: row.parentId,
    })),
  }
}

/** The card body for `data`, drawn and read as a person reads it. */
function card(data: BudgetWidgetResult, context = CONTEXT) {
  const drawing = BUDGET_WIDGET_VIEWS[BUDGET_WIDGET_IDS.month].draw(data, context)
  expect(drawing.status).toBe("ready")
  const html = renderToString(
    <I18nContext.Provider value={ENGLISH}>{drawing.content}</I18nContext.Provider>,
  )
  const root = document.createElement("div")
  root.innerHTML = html
  // Names and amounts sit in their own direction (FSI … PDI): the sentence is the text around them.
  const read = (element: Element | null) =>
    element === null ? null : (element.textContent ?? "").replaceAll(/[⁨⁩]/g, "")
  return {
    root,
    line: (name: string) => read(root.querySelector(`[data-e2e=budget-widget-${name}]`)),
    link: root.querySelector<HTMLAnchorElement>("[data-e2e=budget-widget-link]")!,
    bars: [...root.querySelectorAll("[data-e2e=budget-widget-bars] > li")].map((item) =>
      item.getAttribute("data-e2e")
    ),
  }
}

describe("the overview's budgets widget", () => {
  it("comes right after the money widgets and this month's spending, across the overview, and never on the operator's page", () => {
    expect(OVERVIEW_WIDGETS.slice(0, MONEY_WIDGETS.length + 2).map((widget) => widget.id))
      .toEqual([
        ...MONEY_WIDGETS.map((widget) => widget.id),
        MONEY_WIDGET_IDS.month,
        BUDGET_WIDGET_IDS.month,
      ])
    expect(BUDGET_WIDGETS).toMatchObject([{ size: "full", operatorView: "never" }])
    expect(OVERVIEW_VIEWS[BUDGET_WIDGET_IDS.month]).toBe(
      BUDGET_WIDGET_VIEWS[BUDGET_WIDGET_IDS.month],
    )
  })

  it("names its month and says every budget is on track, at exactly its limit too", () => {
    const drawn = card(result([limitRow(FOOD, 500, 500), limitRow(RENT, 100, 1200)]))

    expect(drawn.line("month")).toBe("November 2026")
    expect(drawn.line("sentence")).toBe("All 2 budgets on track.")
  })

  it("names the one budget over and by how much", () => {
    const drawn = card(result([limitRow(FOOD, 58000, 50000), limitRow(RENT, 100000, 120000)]))

    expect(drawn.line("sentence")).toBe("1 of 2 budgets on track; Food is US$80.00 over.")
  })

  it("names the budget most over and counts the rest when several are over", () => {
    const drawn = card(result([
      limitRow(FOOD, 52000, 50000),
      limitRow(RENT, 150000, 120000),
      limitRow(CAFES, 9000, 5000),
      limitRow(GROCERIES, 100, 5000),
    ]))

    expect(drawn.line("sentence")).toBe(
      "1 of 4 budgets on track; Rent is US$300.00 over, and 2 more.",
    )
  })

  it("says about before the over amount when that budget's figures were converted, and names the newest rate's day", () => {
    const converted = { rateDate: "2026-11-28" }
    const one = card(result(
      [limitRow(FOOD, 58000, 50000, converted), limitRow(RENT, 100000, 120000)],
      converted,
    ))
    const more = card(result(
      [
        limitRow(FOOD, 52000, 50000),
        limitRow(RENT, 150000, 120000, converted),
        limitRow(CAFES, 9000, 5000),
      ],
      converted,
    ))

    expect(one.line("sentence")).toBe("1 of 2 budgets on track; Food is about US$80.00 over.")
    expect(more.line("sentence")).toBe(
      "0 of 3 budgets on track; Rent is about US$300.00 over, and 2 more.",
    )
    expect(one.line("rates")).toBe("Converted at each day's exchange rate, the latest from 28 Nov")
    expect(one.root.querySelector(`[data-e2e=budget-${FOOD}] [role=meter] p`)?.textContent)
      .toBe("About $80.00 over the limit")
  })

  it("keeps the over amount plain and has no rates line when nothing was converted", () => {
    const drawn = card(result(
      [limitRow(FOOD, 58000, 50000), limitRow(RENT, 100000, 120000, { rateDate: "2026-11-28" })],
      { rateDate: "2026-11-28" },
    ))
    const none = card(result([limitRow(FOOD, 58000, 50000)]))

    expect(drawn.line("sentence")).toBe("1 of 2 budgets on track; Food is US$80.00 over.")
    expect(none.line("rates")).toBe(null)
  })

  it("does not say all on track above a parent's bar that is over its children's sum", () => {
    // Food has no limit of its own, Groceries under it has $300.00, and $200.00 was spent on each.
    const drawn = card(result([
      limitRow(FOOD, 40000, 30000, { source: BudgetLimitSource.CHILDREN }),
      limitRow(GROCERIES, 20000, 30000, { parentId: FOOD }),
    ]))

    expect(drawn.line("sentence")).toBe("1 of 2 budgets on track; Food is US$100.00 over.")
  })

  it("leaves its rate note to the range row only when both name the same date", () => {
    const converted = { rateDate: "2026-11-28" }
    const data = result([limitRow(FOOD, 58000, 50000, converted)], converted)
    const { rateDate } = BUDGET_WIDGET_VIEWS[BUDGET_WIDGET_IDS.month]

    expect(rateDate!(data)).toBe("2026-11-28")
    expect(rateDate!(result([], converted))).toBe(null)
    expect(rateDate!(result([limitRow(FOOD, 100, 500)]))).toBe(null)
    expect(
      rateDate!(result([], { ...converted, method: BudgetMethod.ENVELOPES })),
    ).toBe(null)
    expect(card(data, { ...CONTEXT, sharedRateDate: "2026-11-28" }).line("rates")).toBe(null)
    expect(card(data, { ...CONTEXT, sharedRateDate: "2026-11-20" }).line("rates"))
      .toContain("28 Nov")
  })

  it("draws a copy saved before months carried a rate date, with no rates line", () => {
    const saved = result([limitRow(FOOD, 100, 500)])
    delete (saved.budgets as Partial<BudgetMonth>).rateDate

    expect(card(saved, { ...CONTEXT, sharedRateDate: null }).line("rates")).toBe(null)
  })

  it("counts an envelope with less than nothing left as over, in the main currency", () => {
    const envelope = (available: number, assigned = 0) => ({
      assigned,
      movedIn: 0,
      movedOut: 0,
      spent: assigned - available,
      available,
    })
    const drawn = card(result([
      { ...bareRow(FOOD), envelope: envelope(-3000, 10000) },
      { ...bareRow(RENT), envelope: envelope(500, 120000) },
    ], { method: BudgetMethod.ENVELOPES, envelopeLeftOut: [] }))

    expect(drawn.line("sentence")).toBe("1 of 2 budgets on track; Food is US$30.00 over.")
  })

  it("still names an overspent envelope after its category is archived (#478)", () => {
    const gifts = "019a5b0e-1af5-7f04-8ae4-b1ee5d114005"
    const envelope = (available: number, assigned = 0) => ({
      assigned,
      movedIn: 0,
      movedOut: 0,
      spent: assigned - available,
      available,
    })
    const data = result([{ ...bareRow(FOOD), envelope: envelope(500, 10000) }], {
      method: BudgetMethod.ENVELOPES,
      envelopeLeftOut: [],
      archivedEnvelopes: [{ categoryId: gifts, parentId: null, envelope: envelope(-1000, 5000) }],
    })
    data.categories.push({
      id: gifts,
      name: "Gifts",
      icon: "tag",
      color: "#336699",
      parentId: null,
    })

    expect(card(data).line("sentence")).toBe("1 of 2 budgets on track; Gifts is US$10.00 over.")
  })

  it("says the month has no budgets and offers to set one, on the household's Budgets screen", () => {
    const drawn = card(result([bareRow(FOOD, 4000), bareRow(RENT)]))

    expect(drawn.line("none")).toBe("No budgets for November 2026.")
    expect(drawn.line("sentence")).toBe(null)
    expect(drawn.bars).toEqual([])
    expect(drawn.link.textContent).toBe("Set a budget")
    expect(drawn.link.getAttribute("href")).toBe("/budgets?group=g-a&month=2026-11")
  })

  it("takes a number's height when the month has no budgets, and its widget's own with any", () => {
    const draw = BUDGET_WIDGET_VIEWS[BUDGET_WIDGET_IDS.month].draw

    expect(draw(result([bareRow(FOOD, 4000)]), CONTEXT).size).toBe("stat")
    expect(draw(result([limitRow(FOOD, 500, 500)]), CONTEXT).size).toBe(undefined)
  })

  it("names a currency with no rate instead of a sentence that would be untrue", () => {
    const drawn = card(result([
      limitRow(FOOD, 58000, 50000, { leftOut: ["VND"] }),
      limitRow(RENT, 100, 1200, { leftOut: ["VND"] }),
    ]))

    expect(drawn.line("sentence")).toBe(null)
    expect(drawn.line("left-out")).toContain("VND")
    expect(drawn.bars).toEqual([`budget-${FOOD}`, `budget-${RENT}`])
  })

  it("writes no sentence when a figure is past the safe range, and still draws the bars", () => {
    const drawn = card(result([limitRow(FOOD, null, 50000), limitRow(RENT, 100, 1200)]))

    expect(drawn.line("sentence")).toBe(null)
    expect(drawn.bars).toEqual([`budget-${FOOD}`, `budget-${RENT}`])
  })

  it("draws the Budgets screen's bars for the rows with a limit, read-only and flat in the card", () => {
    const drawn = card(result([
      limitRow(FOOD, 58000, 50000),
      bareRow(GROCERIES, 58000, FOOD),
      bareRow(CAFES, 2000),
      limitRow(RENT, 100, 1200),
    ]))

    expect(drawn.bars).toEqual([`budget-${FOOD}`, `budget-${RENT}`])
    expect(drawn.root.querySelector("[data-budget-action], button")).toBe(null)
    // No card inside the overview's card: the list has no border, rounding or padding of its own.
    expect(drawn.root.querySelector("[data-e2e=budgets-list], .pc-card, .rounded-lg")).toBe(null)
    const bar = drawn.root.querySelector(`[data-e2e=budget-${FOOD}]`)!
    expect(bar.className.split(" ")).not.toContain("px-4")
  })

  it("links to that month's Budgets screen of the overview's household, saying limits change and other months open there, with a touch-sized target", () => {
    const drawn = card(result([limitRow(FOOD, 100, 500)]))

    expect(drawn.link.textContent).toBe("Change limits or see other months")
    expect(drawn.link.getAttribute("href")).toBe("/budgets?group=g-a&month=2026-11")
    expect(drawn.link.className.split(" ")).toEqual(
      expect.arrayContaining(["min-h-11", "sm:min-h-9"]),
    )
    expect(budgetsLinkHref("2026-10")).toBe("/budgets?month=2026-10")
  })

  it("follows its link through the app's navigate, not a page load", async () => {
    const opened: string[] = []
    const drawing = BUDGET_WIDGET_VIEWS[BUDGET_WIDGET_IDS.month].draw(
      result([limitRow(FOOD, 100, 500)]),
      { ...CONTEXT, navigate: (href) => opened.push(href) },
    )
    const root = document.createElement("div")
    document.body.append(root)
    await act(() =>
      render(<I18nContext.Provider value={ENGLISH}>{drawing.content}</I18nContext.Provider>, root)
    )
    const click = new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })

    root.querySelector("[data-e2e=budget-widget-link]")!.dispatchEvent(click as unknown as Event)

    expect(opened).toEqual(["/budgets?group=g-a&month=2026-11"])
    expect(click.defaultPrevented).toBe(true)
    await act(() => render(null, root))
    root.remove()
  })

  it("names its loading and failing lines from the catalog", () => {
    const view = BUDGET_WIDGET_VIEWS[BUDGET_WIDGET_IDS.month]
    expect(ENGLISH.t(view.loadingKey)).toBe("Loading the budgets…")
    expect(ENGLISH.t(view.errorKey)).toBe("The budgets could not be loaded.")
  })
})

describe("the overview's budgets widget on an envelope month (#524)", () => {
  const GIFTS = "019a5b0e-1af5-7f04-8ae4-b1ee5d114005"
  const BOOKS = "019a5b0e-1af5-7f04-8ae4-b1ee5d114006"
  /** An envelope with `assigned` in it and `available` left, the rest spent. */
  const envelope = (available: number | null, assigned = 0) => ({
    assigned,
    movedIn: 0,
    movedOut: 0,
    spent: available === null ? 0 : assigned - available,
    available,
  })
  /** A row of `categoryId` under `parentId` holding {@link envelope}. */
  const held = (
    categoryId: string,
    available: number | null,
    assigned = 0,
    parentId: string | null = null,
  ): BudgetRow => ({ ...bareRow(categoryId, 0, parentId), envelope: envelope(available, assigned) })
  /** November 2026 under envelopes with `rows` and `archived`, every category named. */
  const envelopes = (
    rows: BudgetRow[],
    archived: ArchivedEnvelope[] = [],
    extra: Partial<BudgetMonth> = {},
  ) => {
    const data = result(rows, {
      method: BudgetMethod.ENVELOPES,
      envelopeLeftOut: [],
      archivedEnvelopes: archived,
      ...extra,
    })
    for (const { categoryId, parentId } of archived) {
      data.categories.push({
        id: categoryId,
        name: categoryId === GIFTS ? "Gifts" : "Books",
        icon: "tag",
        color: "#336699",
        parentId,
      })
    }
    return data
  }

  it("draws one envelope row for each envelope the sentence counts, and no limit bars", () => {
    const data = envelopes([held(RENT, 500, 120000), held(FOOD, 2000, 10000)])
    const drawn = card(data)

    expect(drawn.line("sentence")).toBe("All 2 budgets on track.")
    expect(drawn.bars).toEqual([`envelope-${FOOD}`, `envelope-${RENT}`])
    expect(drawn.root.querySelector(`[data-e2e=budget-${FOOD}], [data-e2e=budget-${RENT}]`))
      .toBe(null)
    expect(drawn.bars.toSorted()).toEqual(
      countedEnvelopes(data.budgets).map(({ categoryId }) => `envelope-${categoryId}`).toSorted(),
    )
  })

  it("draws an overspent envelope with the danger bar and its words, and the sentence names it over", () => {
    const drawn = card(envelopes([held(FOOD, -3000, 10000), held(RENT, 500, 120000)]))
    const food = drawn.root.querySelector(`[data-e2e=envelope-${FOOD}]`)!

    expect(drawn.line("sentence")).toBe("1 of 2 budgets on track; Food is US$30.00 over.")
    expect(food.querySelector("[role=progressbar] > div")!.className).toContain("bg-danger")
    expect(
      food.querySelector("[data-e2e=envelope-overspent]")?.textContent?.replaceAll(/[⁨⁩]/g, ""),
    ).toContain("$30.00 overspent")
  })

  it("draws no row for an idle envelope and does not count it", () => {
    const drawn = card(envelopes([held(FOOD, 2000, 10000), held(RENT, 0)]))

    expect(drawn.bars).toEqual([`envelope-${FOOD}`])
    expect(drawn.line("sentence")).toBe("1 budget, on track.")
  })

  it("draws no row for a child whose parent is listed, and says the parent includes it", () => {
    const drawn = card(envelopes([held(FOOD, 2000, 10000), held(GROCERIES, 500, 0, FOOD)]))

    expect(drawn.bars).toEqual([`envelope-${FOOD}`])
    expect(
      drawn.root.querySelector(`[data-e2e=envelope-${FOOD}] [role=progressbar]`)!
        .getAttribute("aria-label"),
    ).toContain("Includes its subcategories.")
  })

  it("says a live envelope includes its archived subcategory's", () => {
    const drawn = card(envelopes([held(GIFTS, 500, 1000)], [
      { categoryId: BOOKS, parentId: GIFTS, envelope: envelope(-1000, 0) },
    ]))

    expect(drawn.bars).toEqual([`envelope-${GIFTS}`])
    expect(
      drawn.root.querySelector(`[data-e2e=envelope-${GIFTS}] [role=progressbar]`)!
        .getAttribute("aria-label"),
    ).toContain("Includes its subcategories.")
  })

  it("draws a row for a child whose parent is not listed", () => {
    const drawn = card(envelopes([held(GROCERIES, 500, 1000, FOOD)]))

    expect(drawn.bars).toEqual([`envelope-${GROCERIES}`])
  })

  it("draws an archived top-level envelope with its name after the live ones, and none for an archived child", () => {
    const drawn = card(envelopes([held(RENT, 500, 120000)], [
      { categoryId: GIFTS, parentId: null, envelope: envelope(-1000, 5000) },
      { categoryId: BOOKS, parentId: GIFTS, envelope: envelope(-1000, 0) },
    ]))

    expect(drawn.bars).toEqual([`envelope-${RENT}`, `envelope-${GIFTS}`])
    expect(drawn.root.querySelector(`[data-e2e=envelope-${GIFTS}] bdi`)?.textContent).toBe(
      "Gifts",
    )
    expect(drawn.line("sentence")).toBe("1 of 2 budgets on track; Gifts is US$10.00 over.")
  })

  it("draws an envelope whose category it cannot name with an empty name instead of failing", () => {
    const data = envelopes([held(RENT, 500, 120000)], [
      { categoryId: GIFTS, parentId: null, envelope: envelope(300, 300) },
    ])
    data.categories = data.categories.filter((category) => category.id !== GIFTS)
    const drawn = card(data)

    expect(drawn.bars).toEqual([`envelope-${RENT}`, `envelope-${GIFTS}`])
    expect(drawn.root.querySelector(`[data-e2e=envelope-${GIFTS}] bdi`)?.textContent).toBe("")
  })

  it("says an envelope is too large to show and writes no sentence", () => {
    const drawn = card(envelopes([held(FOOD, null, 5), held(RENT, 500, 120000)]))

    expect(drawn.line("sentence")).toBe(null)
    expect(
      drawn.root.querySelector(`[data-e2e=envelope-${FOOD}] [data-e2e=envelope-too-large]`)
        ?.textContent,
    ).toBe("Too large to show.")
  })

  it("says the month has no budgets, at a number's height, when every envelope is idle", () => {
    const data = envelopes([held(FOOD, 0), held(RENT, 0)])
    const drawn = card(data)

    expect(drawn.line("none")).toBe("No budgets for November 2026.")
    expect(drawn.bars).toEqual([])
    expect(BUDGET_WIDGET_VIEWS[BUDGET_WIDGET_IDS.month].draw(data, CONTEXT).size).toBe("stat")
  })

  it("offers to assign money when nothing is budgeted, never to set a budget (#658)", () => {
    const drawn = card(envelopes([held(FOOD, 0), held(RENT, 0)]))

    expect(drawn.link.textContent).toBe("Assign money")
    expect(drawn.link.getAttribute("href")).toBe("/budgets?group=g-a&month=2026-11")
  })

  it("links to the Budgets screen in envelope words, never saying limits (#658)", () => {
    const drawn = card(envelopes([held(RENT, 500, 120000)]))

    expect(drawn.link.textContent).toBe("Assign money or see other months")
    expect(drawn.link.getAttribute("href")).toBe("/budgets?group=g-a&month=2026-11")
  })

  it("has no rates line, as the Budgets screen has none under envelopes", () => {
    const drawn = card(envelopes([held(FOOD, 2000, 10000)], [], { rateDate: "2026-11-28" }))

    expect(drawn.line("rates")).toBe(null)
  })

  it("is read-only and flat in the card: no button, and rows without their own side padding", () => {
    const drawn = card(envelopes([held(FOOD, -3000, 10000)], [
      { categoryId: GIFTS, parentId: null, envelope: envelope(300, 300) },
    ]))

    expect(drawn.root.querySelector("[data-budget-action], button")).toBe(null)
    const row = drawn.root.querySelector(`[data-e2e=envelope-${FOOD}]`)!
    expect(row.className.split(" ")).not.toContain("px-4")
  })
})

describe("the budgets sentence in French", () => {
  const FRENCH = createTranslator({
    language: `fr`,
    catalogs: [{ source: app, translation: appFr }],
  })
  const say = (data: BudgetWidgetResult) =>
    budgetSentence(FRENCH, data, "fr-FR")?.replaceAll(/[\u2068\u2069]/g, "").replaceAll(
      /[\u202f\u00a0]/g,
      " ",
    )

  it("puts the plural noun after the total and needs no plural for the rest over", () => {
    const one = result([
      limitRow(FOOD, 58000, 50000),
      limitRow(RENT, 100000, 120000),
      limitRow(CAFES, 1000, 5000),
    ])
    const more = result([
      limitRow(FOOD, 58000, 50000),
      limitRow(RENT, 150000, 120000),
      limitRow(CAFES, 1000, 5000),
    ])
    const converted = { rateDate: "2026-11-28" }
    const about = result(
      [limitRow(FOOD, 58000, 50000, converted), limitRow(RENT, 100, 120000), limitRow(CAFES, 1, 5)],
      converted,
    )
    const aboutMore = result(
      [
        limitRow(FOOD, 58000, 50000),
        limitRow(RENT, 150000, 120000, converted),
        limitRow(CAFES, 1, 5),
      ],
      converted,
    )

    expect(say(one)).toBe("2 sur 3 budgets dans les clous ; Food dépasse de 80,00 $US.")
    expect(say(more)).toBe(
      "1 sur 3 budgets dans les clous ; Rent dépasse de 300,00 $US, et 1 de plus.",
    )
    expect(say(about)).toBe("2 sur 3 budgets dans les clous ; Food dépasse d'environ 80,00 $US.")
    expect(say(aboutMore)).toBe(
      "1 sur 3 budgets dans les clous ; Rent dépasse d'environ 300,00 $US, et 1 de plus.",
    )
  })

  it("keeps the noun singular when there is one budget", () => {
    expect(say(result([limitRow(FOOD, 58000, 50000)]))).toBe(
      "0 sur 1 budget dans les clous ; Food dépasse de 80,00 $US.",
    )
  })
})
