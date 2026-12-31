/**
 * "Spending this month" as a member sees it: one sentence that says what the household spent by
 * today and how that compares with last month by the same day, then a line per month of the
 * running total. A converted figure says "about" and names its rate date, a currency with no rate
 * is named, and a total too large to count shows a message and no chart. Rendered as server HTML
 * and read in a browser DOM (happy-dom).
 */
import { expect } from "@std/expect"
import { afterAll, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { renderToString } from "preact-render-to-string"
import { type Catalog, createTranslator } from "@spy4x/platform/universal/i18n"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import { createFormatters } from "@spy4x/time/format"
import { overviewPeriods } from "@domain/groups"
import { MONEY_WIDGET_IDS, MONTH_WIDGETS, type MonthWidgetResult } from "@domain/transactions"
import app from "@i18n/app/en.ts"
import german from "@i18n/app/de.ts"
import russian from "@i18n/app/ru.ts"
import { MONTH_WIDGET_VIEWS, monthSentence } from "./month-widgets.tsx"
import { OVERVIEW_VIEWS, OVERVIEW_WIDGETS } from "../overview/overview-widgets.ts"
import type { WidgetDrawContext } from "../notes/note-widgets.tsx"
import { ENGLISH } from "../shell/i18n-testing.ts"

const window = new Window({ url: "http://app.localhost/" })
const own = { document: globalThis.document, location: globalThis.location }

beforeAll(() => {
  Object.assign(globalThis, { document: window.document, location: window.location })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

const CONTEXT: WidgetDrawContext = {
  periods: overviewPeriods({ from: "2026-12-01", to: "2026-12-31" })!,
  endsToday: true,
  groupId: "g-a",
  format: createFormatters({ locale: "en-GB", timeZone: "UTC", hourCycle: null }),
}

/** Every day from `from` to `to`, both included. */
function daysFrom(from: string, to: string): string[] {
  const days: string[] = []
  for (let at = Date.parse(`${from}T00:00:00Z`);; at += 86_400_000) {
    const day = new Date(at).toISOString().slice(0, 10)
    days.push(day)
    if (day === to) return days
  }
}

/**
 * 8 December in EUR: 30.00 a day this month (240.00 by today) and 40.00 a day in November
 * (320.00 by the 8th), nothing converted and nothing left out, changed by `extra`.
 */
function result(extra: Partial<MonthWidgetResult> = {}): MonthWidgetResult {
  const days = daysFrom("2026-12-01", "2026-12-08")
  const previousDays = daysFrom("2026-11-01", "2026-11-30")
  return {
    currency: "EUR",
    today: "2026-12-08",
    days,
    current: days.map((_, i) => (i + 1) * 3000),
    previousDays,
    previous: previousDays.map((_, i) => (i + 1) * 4000),
    compare: { date: "2026-11-08", amount: 32000, wholeMonth: false },
    converted: false,
    spendingLeftOut: [],
    spendingRateDate: null,
    tooLarge: false,
    ...extra,
  }
}

/** The card for `data`, drawn and read as a person reads it. */
function card(data: MonthWidgetResult, context = CONTEXT) {
  const drawing = MONTH_WIDGET_VIEWS[MONEY_WIDGET_IDS.month].draw(data, context)
  const html = renderToString(
    <I18nContext.Provider value={ENGLISH}>{drawing.content}</I18nContext.Provider>,
  )
  const root = document.createElement("div")
  root.innerHTML = html
  // Amounts sit in their own direction (FSI … PDI): the text is what is around them.
  const read = (element: Element | null) =>
    element === null ? null : (element.textContent ?? "").replaceAll(/[⁨⁩]/g, "")
  const table = root.querySelector("[data-chart-table] table")
  return {
    drawing,
    line: (name: string) => read(root.querySelector(`[data-e2e=month-widget-${name}]`)),
    label: root.querySelector("[role=img]")?.getAttribute("aria-label")?.replaceAll(/[⁨⁩]/g, "") ??
      null,
    chart: root.querySelector("[data-chart=line]"),
    /** The chart's hidden table: its column names, then each row's cells. */
    columns: [...(table?.querySelectorAll("thead th") ?? [])].map(read),
    rows: [...(table?.querySelectorAll("tbody tr") ?? [])].map((tr) =>
      [...tr.querySelectorAll("th, td")].map(read)
    ),
    yLabels: [...root.querySelectorAll("[data-chart=line] [aria-hidden=true] > span")].map(read),
    legend: root.querySelector("[data-chart=line] .flex-wrap"),
  }
}

describe(`the overview's "Spending this month" widget`, () => {
  it("comes right after Spending, full width, and never on the operator's page", () => {
    const ids = OVERVIEW_WIDGETS.map((widget) => widget.id)
    expect(ids.indexOf(MONEY_WIDGET_IDS.month)).toBe(ids.indexOf(MONEY_WIDGET_IDS.spending) + 1)
    expect(MONTH_WIDGETS).toMatchObject([{ size: "full", operatorView: "never" }])
    expect(OVERVIEW_VIEWS[MONEY_WIDGET_IDS.month]).toBe(MONTH_WIDGET_VIEWS[MONEY_WIDGET_IDS.month])
  })

  it("says nothing was spent yet when neither month has spending", () => {
    const zeros = result()
    const drawing = card(result({
      current: zeros.current.map(() => 0),
      previous: null,
      compare: null,
    })).drawing

    expect(drawing).toMatchObject({ status: "empty", emptyKey: "MoneyWidgets.monthEmpty" })
  })

  it("says how much less was spent than by the same day last month, and draws both months", () => {
    const c = card(result())

    expect(c.line("sentence")).toBe("By 8 Dec you spent €240.00, €80.00 less than by 8 Nov.")
    // In a browser the chart adds ". Use the arrow keys…", so the label drops the full stop.
    expect(c.label).toBe("By 8 Dec you spent €240.00, €80.00 less than by 8 Nov")
    expect(c.columns).toEqual(["Day of the month", "December 2026", "November 2026"])
    expect(c.rows[0]).toEqual(["1", "€30.00", "€40.00"])
    expect(c.rows[7]).toEqual(["8", "€240.00", "€320.00"])
    expect(c.rows[29]).toEqual(["30", "–", "€1,200.00"])
    expect(c.rows).toHaveLength(30)
    expect(c.legend?.textContent).toBe("December 2026November 2026")
    expect(c.line("rates")).toBeNull()
    expect(c.line("left-out")).toBeNull()
  })

  it("says how much more was spent than by the same day last month", () => {
    const c = card(result({ compare: { date: "2026-11-08", amount: 20000, wholeMonth: false } }))

    expect(c.line("sentence")).toBe("By 8 Dec you spent €240.00, €40.00 more than by 8 Nov.")
  })

  it("says the spending is the same as by the same day last month", () => {
    const c = card(result({ compare: { date: "2026-11-08", amount: 24000, wholeMonth: false } }))

    expect(c.line("sentence")).toBe("By 8 Dec you spent €240.00, the same as by 8 Nov.")
  })

  it("ends with one full stop when the language's short month already ends in one", () => {
    const ending = (language: string, locale: string, translation: Catalog) => {
      const t = createTranslator({
        language,
        catalogs: [{ source: app as Catalog, translation }],
      })
      const format = createFormatters({ locale, timeZone: "UTC", hourCycle: null })
      return monthSentence(t, result(), { ...CONTEXT, format }).replaceAll(/[⁨⁩]/g, "").slice(-8)
    }
    expect(ending("de", "de-DE", german as Catalog)).toBe(" 8. Nov.")
    expect(ending("ru", "ru-RU", russian as Catalog)).toBe(" 8 нояб.")
  })

  it("compares the 31st with the whole of a shorter last month, and says so", () => {
    const days = daysFrom("2027-03-01", "2027-03-31")
    const previousDays = daysFrom("2027-02-01", "2027-02-28")
    const base = {
      today: "2027-03-31",
      days,
      current: days.map((_, i) => (i + 1) * 1000),
      previousDays,
      previous: previousDays.map((_, i) => (i + 1) * 1000),
    }
    const whole = (amount: number) => ({ date: "2027-02-28", amount, wholeMonth: true })

    expect(card(result({ ...base, compare: whole(28000) })).line("sentence")).toBe(
      "By 31 Mar you spent €310.00, €30.00 more than in all of February 2027.",
    )
    expect(card(result({ ...base, compare: whole(40000) })).line("sentence")).toBe(
      "By 31 Mar you spent €310.00, €90.00 less than in all of February 2027.",
    )
    expect(card(result({ ...base, compare: whole(31000) })).line("sentence")).toBe(
      "By 31 Mar you spent €310.00, the same as in all of February 2027.",
    )
    expect(card(result({ ...base, compare: whole(28000) })).columns).toEqual([
      "Day of the month",
      "March 2027",
      "February 2027",
    ])
  })

  it("says only this month's spending, one line and no legend, for a household new this month", () => {
    const c = card(result({ previous: null, compare: null }))

    expect(c.line("sentence")).toBe("By 8 Dec you spent €240.00.")
    expect(c.columns).toEqual(["Day of the month", "December 2026"])
    expect(c.rows).toHaveLength(8)
    expect(c.legend).toBeNull()
  })

  it("draws today alone on the 1st, against all of last month's line", () => {
    const c = card(result({
      today: "2026-12-01",
      days: ["2026-12-01"],
      current: [3000],
      compare: { date: "2026-11-01", amount: 4000, wholeMonth: false },
    }))

    expect(c.line("sentence")).toBe("By 1 Dec you spent €30.00, €10.00 less than by 1 Nov.")
    expect(c.rows[0]).toEqual(["1", "€30.00", "€40.00"])
    expect(c.rows[1]).toEqual(["2", "–", "€80.00"])
  })

  it("says about for converted amounts and names the newest rate date", () => {
    const c = card(result({ converted: true, spendingRateDate: "2026-12-07" }))

    expect(c.line("sentence")).toBe(
      "By 8 Dec you spent about €240.00, about €80.00 less than by 8 Nov.",
    )
    expect(c.line("rates")).toBe("Latest exchange rate used here: 7 Dec")
  })

  it("leaves its rate note to the range row only when both name the same date", () => {
    const data = result({ converted: true, spendingRateDate: "2026-12-07" })
    const { rateDate } = MONTH_WIDGET_VIEWS[MONEY_WIDGET_IDS.month]

    expect(rateDate!(data)).toBe("2026-12-07")
    expect(rateDate!(result())).toBe(null)
    expect(rateDate!({ ...data, tooLarge: true })).toBe(null)
    const zeros = data.current.map(() => 0)
    expect(rateDate!({ ...data, current: zeros, previous: null })).toBe(null)
    expect(card(data, { ...CONTEXT, sharedRateDate: "2026-12-07" }).line("rates")).toBeNull()
    expect(card(data, { ...CONTEXT, sharedRateDate: "2026-12-05" }).line("rates"))
      .toContain("7 Dec")
  })

  it("names a currency it could not count instead of counting it as zero", () => {
    const c = card(result({ spendingLeftOut: ["THB"] }))

    expect(c.line("left-out")).toBe(
      "Leaves out spending in THB: no exchange rate for it yet.",
    )
    expect(c.line("sentence")).toBe("By 8 Dec you spent €240.00, €80.00 less than by 8 Nov.")
  })

  it("names a currency left out even when nothing else was spent", () => {
    const zeros = result()
    const c = card(result({
      current: zeros.current.map(() => 0),
      previous: null,
      compare: null,
      spendingLeftOut: ["THB"],
    }))

    expect(c.drawing.status).toBe("ready")
    expect(c.line("left-out")).toBe("Leaves out spending in THB: no exchange rate for it yet.")
  })

  it("shows a message and no chart when the total is too large to count", () => {
    const c = card(result({ tooLarge: true, current: [], previous: null, compare: null }))

    expect(c.drawing.status).toBe("ready")
    expect(c.line("too-large")).toBe("The spending is too large to show.")
    expect(c.line("sentence")).toBeNull()
    expect(c.chart).toBeNull()
  })

  it("lets the axis go below zero when refunds outweigh the spending", () => {
    const days = daysFrom("2026-12-01", "2026-12-03")
    const c = card(result({
      days,
      today: "2026-12-03",
      current: [-5000, -2000, 1000],
      previous: null,
      compare: null,
    }))

    expect(c.line("sentence")).toBe("By 3 Dec you spent €10.00.")
    expect(c.yLabels.some((label) => label?.startsWith("−"))).toBe(true)
    expect(c.yLabels).toContain("€0.00")
  })
})
