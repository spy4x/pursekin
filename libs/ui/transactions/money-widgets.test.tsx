/**
 * The overview's money widgets (Net, Income, Spending) as a member sees them: the figure is the
 * ledger read's, words come before the number, a converted figure says "about" and names its rate
 * date, a currency with no rate is named, and each card links to the same range's transactions.
 * Rendered as server HTML and read in a browser DOM (happy-dom).
 */
import { expect } from "@std/expect"
import { afterAll, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { renderToString } from "preact-render-to-string"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import { createFormatters } from "@spy4x/time/format"
import { overviewPeriods } from "@domain/groups"
import { type LedgerFigures, MONEY_WIDGET_IDS, MONEY_WIDGETS } from "@domain/transactions"
import { MONEY_WIDGET_VIEWS } from "./money-widgets.tsx"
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

const NOVEMBER = { from: "2026-11-01", to: "2026-11-30" }
const CONTEXT: WidgetDrawContext = {
  periods: overviewPeriods(NOVEMBER)!,
  endsToday: true,
  groupId: "g-a",
  format: createFormatters({ locale: "en-GB", timeZone: "UTC", hourCycle: null }),
}
const { net, income, spending } = MONEY_WIDGET_IDS

/** A ledger of November in EUR with nothing in it, changed by `parts`. */
function ledger(parts: Partial<LedgerFigures> = {}): LedgerFigures {
  return {
    currency: "EUR",
    ...NOVEMBER,
    income: 0,
    spending: 0,
    net: 0,
    leftOut: [],
    incomeLeftOut: [],
    spendingLeftOut: [],
    rateDate: null,
    incomeRateDate: null,
    spendingRateDate: null,
    tooLarge: false,
    ...parts,
  }
}

/** Ledger figures with every rate date set, as when every sum converted something. */
const CONVERTED = {
  rateDate: "2026-11-14",
  incomeRateDate: "2026-11-12",
  spendingRateDate: "2026-11-14",
}

/** The card body of widget `id` for `current` and `previous`, drawn and read as a person reads it. */
function card(
  id: string,
  current: LedgerFigures,
  previous: LedgerFigures | null = null,
  context = CONTEXT,
) {
  const drawing = MONEY_WIDGET_VIEWS[id].draw({ current, previous }, context)
  expect(drawing.status).toBe("ready")
  const html = renderToString(
    <I18nContext.Provider value={ENGLISH}>{drawing.content}</I18nContext.Provider>,
  )
  const root = document.createElement("div")
  root.innerHTML = html
  // Amounts and codes sit in their own direction (FSI … PDI): the sentence is the text around them.
  const read = (element: Element | null) =>
    element === null ? null : (element.textContent ?? "").replaceAll(/[⁨⁩]/g, "")
  return {
    html,
    // A shortened figure is printed (aria-hidden) beside the text a screen reader reads.
    figure: read(
      root.querySelector("p.tabular-nums [aria-hidden]") ?? root.querySelector("p.tabular-nums"),
    ),
    line: (name: string) => read(root.querySelector(`[data-e2e=money-widget-${name}]`)),
    link: root.querySelector<HTMLAnchorElement>("[data-e2e=money-widget-link]")!,
  }
}

describe("the overview's money widgets", () => {
  it("come first on the overview, in the order Net, Income, Spending, and never on the operator's page", () => {
    expect(OVERVIEW_WIDGETS.slice(0, 3).map((widget) => widget.id)).toEqual([net, income, spending])
    expect(MONEY_WIDGETS.every((widget) => widget.operatorView === "never")).toBe(true)
    for (const { id } of MONEY_WIDGETS) expect(OVERVIEW_VIEWS[id]).toBe(MONEY_WIDGET_VIEWS[id])
  })

  it("draws each card's figure from the ledger read for a month of EUR, USD and VND (legacy §4 item 2)", () => {
    const month = ledger({ income: 300000, spending: 12700, net: 287300, ...CONVERTED })

    expect(card(income, month).figure).toBe("about €3,000.00")
    expect(card(spending, month).figure).toBe("about €127.00")
    expect(card(net, month).figure).toBe("about €2,873.00")
  })

  it("says about and names the newest rate date on a converted figure only (R6)", () => {
    const converted = card(spending, ledger({ spending: 12700, net: -12700, ...CONVERTED }))
    expect(converted.figure).toBe("about €127.00")
    expect(converted.line("rates")).toBe("Latest exchange rate used here: 14 Nov")
    // The income was all in the base currency, so its card neither says about nor names a date.
    const plain = card(
      income,
      ledger({ income: 5000, net: 5000, rateDate: "2026-11-14", spendingRateDate: "2026-11-14" }),
    )
    expect(plain.figure).toBe("€50.00")
    expect(plain.line("rates")).toBe(null)
  })

  it("writes the rate's year when it is not the range's", () => {
    const old = card(
      income,
      ledger({ income: 5000, net: 5000, rateDate: "2025-12-31", incomeRateDate: "2025-12-31" }),
    )
    expect(old.line("rates")).toContain("31 Dec 2025")
  })

  it("names one currency with no rate, and several, and never shows them as zero (R8)", () => {
    const one = card(
      spending,
      ledger({ spending: 1200, net: -1200, leftOut: ["THB"], spendingLeftOut: ["THB"] }),
    )
    expect(one.figure).toBe("€12.00")
    expect(one.line("left-out")).toBe("Leaves out spending in THB: no exchange rate for it yet.")

    const two = card(
      income,
      ledger({ income: 500, net: 500, leftOut: ["LAK", "THB"], incomeLeftOut: ["LAK", "THB"] }),
    )
    expect(two.line("left-out")).toBe(
      "Leaves out income in LAK and THB: no exchange rate for them yet.",
    )
    // The spending card is not affected by the income's missing rates.
    expect(card(spending, ledger({ leftOut: ["THB"], incomeLeftOut: ["THB"] })).line("left-out"))
      .toBe(null)
  })

  it("shows no figure when every entry lacked a rate, only what was left out", () => {
    const all = card(spending, ledger({ leftOut: ["THB"], spendingLeftOut: ["THB"] }))
    expect(all.figure).toBe(null)
    expect(all.line("none")).toBe(null)
    expect(all.line("left-out")).toBe("Leaves out spending in THB: no exchange rate for it yet.")

    const net0 = card(net, ledger({ leftOut: ["THB"], incomeLeftOut: ["THB"] }))
    expect(net0.figure).toBe(null)
    expect(net0.line("sentence")).toBe(null)
    expect(net0.line("left-out")).toBe(
      "Leaves out income and spending in THB: no exchange rate for it yet.",
    )
  })

  it("shows no figure and says so when the sum is too large", () => {
    const huge = ledger({ income: null, spending: null, net: null, tooLarge: true })
    for (const [id, words] of [[net, "net"], [income, "income"], [spending, "spending"]]) {
      const drawn = card(id, huge)
      expect(drawn.figure).toBe(null)
      expect(drawn.line("too-large")).toBe(`The ${words} is too large to show.`)
    }
  })

  it("shows a real zero and says the range had none", () => {
    expect(card(income, ledger())).toMatchObject({ figure: "€0.00" })
    expect(card(income, ledger()).line("none")).toBe("No income in this range")
    expect(card(spending, ledger()).line("none")).toBe("No spending in this range")
    expect(card(net, ledger()).line("none")).toBe("No income or spending in this range")
    expect(card(net, ledger()).line("sentence")).toBe(null)
  })

  it("compares with the period before in words, with a typographic minus and no colour or arrow", () => {
    const now = ledger({ spending: 12700, net: -12700 })
    const up = card(spending, now, ledger({ spending: 11500, net: -11500 }))
    expect(up.line("change")).toBe("+€12.00 vs previous 30 days")

    const down = card(net, now, ledger({ spending: 11500, net: -11500 }))
    expect(down.figure).toBe("−€127.00")
    expect(down.line("change")).toBe("−€12.00 vs previous 30 days")
    expect(down.html).not.toMatch(/text-(success|danger|green|red)|[↑↓▲▼]/)

    expect(card(spending, now, now).line("change")).toBe("No change vs previous 30 days")
  })

  it("says about in the change when either period was converted on that card's side", () => {
    const now = { spending: 12700, net: -12700 }
    const before = { spending: 11500, net: -11500 }
    const spent = { rateDate: "2026-11-14", spendingRateDate: "2026-11-14" }
    const change = (current: Partial<LedgerFigures>, previous: Partial<LedgerFigures>) =>
      card(spending, ledger(current), ledger(previous)).line("change")

    expect(change({ ...now, ...spent }, before)).toBe("about +€12.00 vs previous 30 days")
    expect(change(now, { ...before, ...spent })).toBe("about +€12.00 vs previous 30 days")
    expect(change(before, { ...now, ...spent })).toBe("about −€12.00 vs previous 30 days")
    expect(change(now, before)).toBe("+€12.00 vs previous 30 days")
    // Equal sums of converted amounts are only about equal.
    expect(change({ ...now, ...spent }, now)).toBe("About the same as the previous 30 days")
    expect(change(now, { ...now, ...spent })).toBe("About the same as the previous 30 days")
    // Only the spending was converted, so the income's change stays exact.
    expect(
      card(income, ledger({ income: 5000, ...spent }), ledger({ income: 4000, ...spent }))
        .line("change"),
    ).toBe("+€10.00 vs previous 30 days")
  })

  it("leaves the comparison out when the household has no entries as old as the period before", () => {
    expect(card(spending, ledger({ spending: 12700, net: -12700 }), null).line("change")).toBe(null)
  })

  it("says what was kept, rounding the share down and calling a sliver less than 1%", () => {
    const kept = card(net, ledger({ income: 100000, spending: 88950, net: 11050 }))
    expect(kept.line("sentence")).toBe("You kept €110.50 of €1,000.00 (11%).")
    expect(card(net, ledger({ income: 1000, spending: 1, net: 999 })).line("sentence")).toBe(
      "You kept €9.99 of €10.00 (99%).",
    )
    expect(card(net, ledger({ income: 100000, spending: 99950, net: 50 })).line("sentence")).toBe(
      "You kept €0.50 of €1,000.00 (less than 1%).",
    )
  })

  it("says by how much the spending passed the income, that there was no income, or that both were even", () => {
    expect(card(net, ledger({ income: 1000, spending: 1500, net: -500 })).line("sentence")).toBe(
      "You spent €5.00 more than your income.",
    )
    expect(card(net, ledger({ spending: 1500, net: -1500 })).line("sentence")).toBe(
      "You spent €15.00 and had no income in this range.",
    )
    expect(card(net, ledger({ income: 1500, spending: 1500 })).line("sentence")).toBe(
      "You spent exactly your income of €15.00.",
    )
  })

  it("says about in each sentence when a sum was converted", () => {
    const about = (parts: Partial<LedgerFigures>) =>
      card(net, ledger({ ...parts, ...CONVERTED })).line("sentence")
    expect(about({ income: 100000, spending: 88950, net: 11050 })).toBe(
      "You kept about €110.50 of roughly €1,000.00 (11%).",
    )
    expect(about({ income: 100000, spending: 99950, net: 50 })).toBe(
      "You kept about €0.50 of roughly €1,000.00 (less than 1%).",
    )
    expect(about({ income: 1000, spending: 1500, net: -500 })).toBe(
      "You spent about €5.00 more than your income.",
    )
    expect(about({ spending: 1500, net: -1500 })).toBe(
      "You spent about €15.00 and had no income in this range.",
    )
    expect(about({ income: 1500, spending: 1500 })).toBe(
      "You spent about all of your income of roughly €15.00.",
    )
  })

  it("marks the income in the sentence only when the income itself was converted", () => {
    const sentence = (parts: Partial<LedgerFigures>) =>
      card(net, ledger({ rateDate: "2026-11-14", ...parts })).line("sentence")
    const kept = { income: 100000, spending: 88950, net: 11050 }
    const tiny = { income: 100000, spending: 99950, net: 50 }
    const even = { income: 1500, spending: 1500 }
    const incomeOnly = { incomeRateDate: "2026-11-14" }
    const spendingOnly = { spendingRateDate: "2026-11-14" }

    expect(sentence({ ...kept, ...incomeOnly })).toBe(
      "You kept about €110.50 of roughly €1,000.00 (11%).",
    )
    expect(sentence({ ...kept, ...spendingOnly })).toBe(
      "You kept about €110.50 of €1,000.00 (11%).",
    )
    expect(sentence({ ...tiny, ...incomeOnly })).toBe(
      "You kept about €0.50 of roughly €1,000.00 (less than 1%).",
    )
    expect(sentence({ ...tiny, ...spendingOnly })).toBe(
      "You kept about €0.50 of €1,000.00 (less than 1%).",
    )
    expect(sentence({ ...even, ...incomeOnly })).toBe(
      "You spent about all of your income of roughly €15.00.",
    )
    expect(sentence({ ...even, ...spendingOnly })).toBe(
      "You spent about all of your income of €15.00.",
    )
  })

  it("writes no sentence when a currency was left out of the income or the spending", () => {
    const noRateIncome = card(
      net,
      ledger({ spending: 120000, net: -120000, leftOut: ["USD"], incomeLeftOut: ["USD"] }),
    )
    expect(noRateIncome.line("sentence")).toBe(null)
    expect(noRateIncome.line("left-out")).not.toBe(null)
    const noRateSpending = card(
      net,
      ledger({ income: 300000, net: 300000, leftOut: ["VND"], spendingLeftOut: ["VND"] }),
    )
    expect(noRateSpending.line("sentence")).toBe(null)
    expect(noRateSpending.line("left-out")).not.toBe(null)
  })

  it("compares neither figure when either period has money without a rate on that card's side", () => {
    // €12.00 of spending now, and last period €10.00 plus spending in THB that has no rate.
    const whole = ledger({ income: 5000, spending: 1200, net: 3800 })
    const partial = ledger({
      income: 5000,
      spending: 1000,
      net: 4000,
      leftOut: ["THB"],
      spendingLeftOut: ["THB"],
    })

    for (const id of [spending, net]) {
      expect(card(id, whole, partial).line("change")).toBe(null)
      expect(card(id, partial, whole).line("change")).toBe(null)
    }
    // The income was whole in both periods, so it still compares.
    expect(card(income, whole, partial).line("change")).toBe("No change vs previous 30 days")
  })

  it("never says more than all the income was kept when refunds were larger than the spending", () => {
    // €1,000.00 of income and a €200.00 refund: €1,200.00 net of €1,000.00.
    const refunded = card(net, ledger({ income: 100000, spending: -20000, net: 120000 }))
    expect(refunded.figure).toBe("€1,200.00")
    expect(refunded.line("sentence")).toBe(null)
    // Nothing spent at all is exactly 100%, which is true.
    expect(card(net, ledger({ income: 100000, net: 100000 })).line("sentence")).toBe(
      "You kept €1,000.00 of €1,000.00 (100%).",
    )
  })

  it("leaves a card's rate note out only when the range row names that same date", () => {
    const month = ledger({ spending: 12700, net: -12700, ...CONVERTED })
    const shared = (date: string) =>
      card(spending, month, null, { ...CONTEXT, sharedRateDate: date })

    expect(shared("2026-11-14").line("rates")).toBe(null)
    expect(shared("2026-11-14").figure).toBe("about €127.00")
    expect(shared("2026-11-20").line("rates")).toContain("14 Nov")
  })

  it("tells the overview the rate date a card prints, and none when it prints none", () => {
    const date = (id: string, current: LedgerFigures) =>
      MONEY_WIDGET_VIEWS[id].rateDate!({ current, previous: null })

    const month = ledger({ income: 5000, spending: 100, net: 4900, ...CONVERTED })
    expect(date(income, month)).toBe("2026-11-12")
    expect(date(net, month)).toBe("2026-11-14")
    expect(date(income, ledger({ income: 5000, net: 5000 }))).toBe(null)
    expect(date(income, ledger({ income: null, tooLarge: true, ...CONVERTED }))).toBe(null)
    // All the spending lacked a rate, so there is no figure and no note.
    expect(date(spending, ledger({ spendingLeftOut: ["THB"], ...CONVERTED }))).toBe(null)
  })

  it("follows a card's link through the app's navigate, not a page load", async () => {
    const opened: string[] = []
    const drawing = MONEY_WIDGET_VIEWS[income].draw(
      { current: ledger(), previous: null },
      { ...CONTEXT, navigate: (href) => opened.push(href) },
    )
    const root = document.createElement("div")
    document.body.append(root)
    await act(() =>
      render(<I18nContext.Provider value={ENGLISH}>{drawing.content}</I18nContext.Provider>, root)
    )
    const click = new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })

    root.querySelector("[data-e2e=money-widget-link]")!.dispatchEvent(click as unknown as Event)

    expect(opened).toEqual(["/transactions?group=g-a&counts=2&from=2026-11-01&to=2026-11-30"])
    expect(click.defaultPrevented).toBe(true)
    await act(() => render(null, root))
    root.remove()
  })

  it("links each card to the overview's household's transactions of the same days, income, expenses or all, with a touch-sized target", () => {
    const month = ledger()
    const href = (id: string) => card(id, month).link.getAttribute("href")
    // By the kind of the category, as the ledger counts, so a refund is listed with the spending.
    expect(href(income)).toBe("/transactions?group=g-a&counts=2&from=2026-11-01&to=2026-11-30")
    expect(href(spending)).toBe("/transactions?group=g-a&counts=1&from=2026-11-01&to=2026-11-30")
    expect(href(net)).toBe("/transactions?group=g-a&from=2026-11-01&to=2026-11-30")
    expect(card(net, month).link.className.split(" ")).toEqual(
      expect.arrayContaining(["min-h-11", "sm:min-h-9"]),
    )
    expect(card(net, month).link.textContent).toBe("See all transactions in this range")
  })

  it("names its loading and failing lines from the catalog, per card", () => {
    expect(ENGLISH.t(MONEY_WIDGET_VIEWS[net].loadingKey)).toBe("Loading the net…")
    expect(ENGLISH.t(MONEY_WIDGET_VIEWS[income].errorKey)).toBe("The income could not be loaded.")
    expect(ENGLISH.t(MONEY_WIDGET_VIEWS[spending].loadingKey)).toBe("Loading the spending…")
  })
})
