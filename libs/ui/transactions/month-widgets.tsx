import type { JSX } from "preact"
import { isolate } from "@spy4x/preact-ui/bdi"
import { LineChart } from "@spy4x/preact-charts/line-chart"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { periodLabel, periodOf, PeriodUnit } from "@spy4x/time/period"
import { MONEY_WIDGET_IDS, type MonthWidgetResult } from "@domain/transactions"
import { moneyText, rateDay } from "./money-widgets.tsx"
import type { WidgetDrawContext, WidgetView } from "../notes/note-widgets.tsx"
import { useAppText } from "../shell/i18n.ts"

/**
 * "Spending this month" on the household overview: one sentence with what the household spent
 * from the first of this month to today, against last month by the same day, then a line per month
 * of the running total by day of the month. The figures are the server's (`MonthWidgetResult`),
 * never a sum made here. The sentence states a fact and gives no advice; it is also the chart's
 * accessible name. A converted figure says "about" and the newest rate date is named, and a
 * currency with no rate is named, never counted as zero.
 */

/** A calendar day (`YYYY-MM-DD`) as the overview writes days: "8 Dec". */
function day({ format, days }: WidgetDrawContext, iso: string): string {
  return (days ?? format.utc()).dayMonth(`${iso}T00:00:00Z`)
}

/** The month `iso` falls in, as the budgets card names it: "November 2026". */
function monthName(t: Translator<string>, iso: string): string {
  return periodLabel(periodOf(PeriodUnit.Month, `${iso.slice(0, 7)}-01`), t.language)
}

/** The sentence's keys by change: against the same day, then against the whole of last month. */
const SENTENCE_KEYS = {
  less: [`MoneyWidgets.monthLess`, `MoneyWidgets.monthLessWhole`],
  more: [`MoneyWidgets.monthMore`, `MoneyWidgets.monthMoreWhole`],
  same: [`MoneyWidgets.monthSame`, `MoneyWidgets.monthSameWhole`],
} as const

/**
 * "By 8 Dec you spent €240.00, €80.00 less than by 8 Nov." and its variants: more, the same, the
 * whole of a shorter last month, and no last month at all. Converted amounts say "about".
 */
export function monthSentence(
  t: Translator<string>,
  result: MonthWidgetResult,
  context: WidgetDrawContext,
): string {
  const { locale } = context.format
  const money = (value: number) => {
    const text = moneyText(value, result.currency, locale)
    return result.converted ? t.t(`MoneyWidgets.about`, { amount: text }) : text
  }
  const spent = result.current.at(-1) ?? 0
  const words = { date: day(context, result.today), amount: money(spent) }
  const { compare } = result
  if (!compare) return t.t(`MoneyWidgets.monthSoFar`, words)
  const change = spent < compare.amount ? `less` : spent > compare.amount ? `more` : `same`
  return t.t(SENTENCE_KEYS[change][compare.wholeMonth ? 1 : 0], {
    ...words,
    difference: money(Math.abs(spent - compare.amount)),
    previous: day(context, compare.date),
    month: monthName(t, compare.date),
    // A short month can end in a full stop of its own ("8. Nov."): the sentence keeps one.
  }).replace(/\.\.$/, `.`)
}

/** The newest rate date the card prints, or `null` when it prints none. */
function printedRateDate(result: MonthWidgetResult): string | null {
  return !result.tooLarge && result.converted && !isEmpty(result) ? result.spendingRateDate : null
}

/** The card's body: the sentence, the chart, then the muted lines. */
export function MonthBody(
  { result, context }: { result: MonthWidgetResult; context: WidgetDrawContext },
): JSX.Element {
  const t = useAppText()
  const { locale } = context.format
  const lines: JSX.Element[] = []
  const rateDate = printedRateDate(result)
  if (rateDate !== null && rateDate !== context.sharedRateDate) {
    lines.push(
      <p class="text-sm text-muted" data-e2e="month-widget-rates">
        {t.t(`MoneyWidgets.rates`, { date: rateDay(context, rateDate) })}
      </p>,
    )
  }
  if (result.tooLarge) {
    lines.push(
      <p class="text-sm text-muted" data-e2e="month-widget-too-large">
        {t.t(`MoneyWidgets.spendingTooLarge`)}
      </p>,
    )
  }
  if (result.spendingLeftOut.length > 0) {
    lines.push(
      <p class="text-sm text-muted" data-e2e="month-widget-left-out">
        {t.t(`MoneyWidgets.spendingLeftOut`, {
          count: result.spendingLeftOut.length,
          currencies: new Intl.ListFormat(t.language, { type: `conjunction` })
            .format(result.spendingLeftOut.map(isolate)),
        })}
      </p>,
    )
  }
  if (result.tooLarge) return <div class="flex min-w-0 flex-col gap-2">{lines}</div>
  const sentence = monthSentence(t, result, context)
  // The x axis is the day of the month, so both months share it: "8" is the 8th of each.
  const points = (days: readonly string[], values: readonly number[]) =>
    days.map((iso, i) => ({ x: String(Number(iso.slice(8))), y: values[i] }))
  return (
    <div class="flex min-w-0 flex-col gap-2">
      <p class="text-sm text-foreground" data-e2e="month-widget-sentence">{sentence}</p>
      <LineChart
        series={[
          {
            name: monthName(t, result.today),
            points: points(result.days, result.current),
            showPoints: true,
          },
          ...(result.previous
            ? [{
              name: monthName(t, result.previousDays[0]),
              points: points(result.previousDays, result.previous),
              dashed: true,
              showPoints: false,
              color: `var(--color-muted-foreground)`,
            }]
            : []),
        ]}
        height={220}
        // Starts at zero and grows to hold every value, below zero too when refunds outweigh. A
        // top of 100 smallest units keeps every tick a whole one, which a money format needs.
        yDomain={[0, 100]}
        xFormat={(x) => context.format.number(Number(x))}
        valueFormat={(value) => moneyText(value, result.currency, locale)}
        // The chart ends its label with its own ". Use the arrow keys…": no full stop twice.
        ariaLabel={sentence.replace(/[.。]$/, ``)}
        xLabel={t.t(`MoneyWidgets.monthDay`)}
        showLegend={result.previous !== null}
      />
      {lines}
    </div>
  )
}

/** Whether there is nothing to draw: no spending in either month and nothing left out. */
function isEmpty(result: MonthWidgetResult): boolean {
  return !result.tooLarge && result.spendingLeftOut.length === 0 &&
    [...result.current, ...(result.previous ?? [])].every((value) => value === 0)
}

/** How the overview draws "Spending this month", by widget id. */
export const MONTH_WIDGET_VIEWS: Readonly<Record<string, WidgetView>> = {
  [MONEY_WIDGET_IDS.month]: {
    loadingKey: `MoneyWidgets.monthLoading`,
    errorKey: `MoneyWidgets.monthError`,
    draw: (data, context) => {
      const result = data as MonthWidgetResult
      return isEmpty(result)
        ? { status: "empty", emptyKey: `MoneyWidgets.monthEmpty` }
        : { status: "ready", content: <MonthBody result={result} context={context} /> }
    },
    rateDate: (data) => printedRateDate(data as MonthWidgetResult),
  },
}
