import type { JSX } from "preact"
import { useMemo, useState } from "preact/hooks"
import {
  convertMoney,
  currencyDecimals,
  moneyDecimalString,
  parseMoney,
  sumMoney,
} from "@spy4x/platform/universal/money-core"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { Field } from "@spy4x/preact-ui/field"
import { Input } from "@spy4x/preact-ui/input"
import { type FigureFrame, figureTranslator, PostFigure } from "../../components/post-figure.tsx"
import { sitePrice } from "../../site-price.ts"

/** The decimals a typed rate may have: 1.15 dollars for one euro is held as 11500. */
const RATE_DECIMALS = 4

/** What the four fields hold: balances in cents, rates in ten-thousandths of a dollar per euro. */
interface Values {
  dollars: number
  euros: number
  rateBefore: number
  rateAfter: number
}

type FieldName = keyof Values

/** The numbers the figure starts at, the same as in the post. */
export const START: Values = { dollars: 400000, euros: 200000, rateBefore: 11000, rateAfter: 11500 }

/** The rates of the table a reader without JavaScript gets, the first of `START` in the middle. */
const TABLE_RATES = [10000, 10500, 11000, 11500, 12000]

/** `<CurrencySwing />` takes no props. An arktype definition, which the server compiles. */
export const props = { "+": `reject` }

/** Why the total moved or stayed; `underCent` is a real change that rounds to nothing. */
type Verdict = `up` | `down` | `sameRate` | `noEuros` | `underCent`

/** Both totals and their difference, in US cents. */
interface Swing {
  before: number
  after: number
  change: number
  verdict: Verdict
}

/** Euro cents in US cents at `rate`, rounded to the cent, or `null` past what a number holds. */
function inDollars(euros: number, rate: number): number | null {
  const converted = convertMoney(euros, `EUR`, `USD`, {
    base: `EUR`,
    quote: `USD`,
    rate: moneyDecimalString(rate, RATE_DECIMALS),
    // Both are required and neither changes the sum: the rate is the reader's own.
    date: `2026-12-27`,
    source: `reader`,
  })
  return converted.ok ? converted.value : null
}

/** The whole balance in US cents at `rate`, or `null` when it is too large to count exactly. */
function totalAt({ dollars, euros }: Values, rate: number): number | null {
  const converted = inDollars(euros, rate)
  if (converted === null) return null
  const total = sumMoney(
    [{ amount: dollars, currency: `USD` }, { amount: converted, currency: `USD` }],
    `USD`,
  )
  return total.ok ? total.value : null
}

/** What the change of rate does to the total, or `null` when a total is too large to count. */
export function swing(values: Values): Swing | null {
  const before = totalAt(values, values.rateBefore)
  const after = totalAt(values, values.rateAfter)
  if (before === null || after === null) return null
  const change = after - before
  const verdict = change > 0
    ? `up`
    : change < 0
    ? `down`
    : values.rateBefore === values.rateAfter
    ? `sameRate`
    : values.euros === 0
    ? `noEuros`
    : `underCent`
  return { before, after, change, verdict }
}

/** A field's text as `Values` holds it, or `null` unless it is a balance of 0 or more or a rate above 0. */
export function readField(name: FieldName, text: string, language: string): number | null {
  const isRate = name === `rateBefore` || name === `rateAfter`
  // Some phone keypads offer one decimal mark, not always this language's. "4,000" stays grouped.
  const typed = (isRate ? /^(\d+)[.,](\d{1,4})$/ : /^(\d+)[.,](\d{1,2})$/).exec(text.trim())
  const [number, locale] = typed ? [`${typed[1]}.${typed[2]}`, `en`] : [text, language]
  const parsed = isRate
    ? parseMoney(number, `USD`, locale, { decimals: RATE_DECIMALS })
    : parseMoney(number, name === `euros` ? `EUR` : `USD`, locale)
  return parsed.ok && parsed.value >= (isRate ? 1 : 0) ? parsed.value : null
}

/** What the figure shows: the four fields' text, and the last result they gave. */
interface State {
  texts: Record<FieldName, string>
  shown: Swing
  /** Whether `shown` is the result of `texts`; `false` while a field is empty or invalid. */
  valid: boolean
}

/** The figure as the server draws it: the post's numbers and their result. */
export function startState(language: string): State {
  return {
    texts: {
      dollars: plainNumber(START.dollars, currencyDecimals(`USD`), language),
      euros: plainNumber(START.euros, currencyDecimals(`EUR`), language),
      rateBefore: plainNumber(START.rateBefore, RATE_DECIMALS, language),
      rateAfter: plainNumber(START.rateAfter, RATE_DECIMALS, language),
    },
    shown: swing(START)!,
    valid: true,
  }
}

/** `state` after a person typed `text` in field `name`: the last valid result stays until a new one. */
export function edit(state: State, name: FieldName, text: string, language: string): State {
  const texts = { ...state.texts, [name]: text }
  const read = (field: FieldName) => readField(field, texts[field], language)
  const dollars = read(`dollars`)
  const euros = read(`euros`)
  const rateBefore = read(`rateBefore`)
  const rateAfter = read(`rateAfter`)
  const result = dollars === null || euros === null || rateBefore === null || rateAfter === null
    ? null
    : swing({ dollars, euros, rateBefore, rateAfter })
  return { texts, shown: result ?? state.shown, valid: result !== null }
}

/**
 * A number as a person types it in `language`, without grouping marks: one left behind by an edit
 * ("40,00.00") would make the text invalid.
 */
function plainNumber(units: number, decimals: number, language: string): string {
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: currencyDecimals(`USD`),
    maximumFractionDigits: decimals,
    useGrouping: false,
  }).format(moneyDecimalString(units, decimals) as `${number}`)
}

/** The RSS feed's sentence: both totals at the post's two rates. */
export function fallback(_props: Record<string, never>, t: Translator<string>): string {
  const dollars = (amount: number) => sitePrice(amount, `USD`, t.language)
  const oneEuro = 10 ** currencyDecimals(`EUR`)
  const { before, after } = swing(START)!
  return t.t(`PostFigure.CurrencySwing.fallback`, {
    dollars: dollars(START.dollars),
    euros: sitePrice(START.euros, `EUR`, t.language),
    rateBefore: dollars(inDollars(oneEuro, START.rateBefore)!),
    rateAfter: dollars(inDollars(oneEuro, START.rateAfter)!),
    before: dollars(before),
    after: dollars(after),
  })
}

/** The sentence under the totals: why they moved or stayed, or what to type in an invalid field. */
export function sentence({ shown, valid }: State, t: Translator<string>): string {
  if (!valid) return t.t(`PostFigure.CurrencySwing.invalid`)
  const amount = sitePrice(Math.abs(shown.change), `USD`, t.language)
  switch (shown.verdict) {
    case `up`:
      return t.t(`PostFigure.CurrencySwing.up`, { amount })
    case `down`:
      return t.t(`PostFigure.CurrencySwing.down`, { amount })
    case `sameRate`:
      return t.t(`PostFigure.CurrencySwing.sameRate`)
    case `noEuros`:
      return t.t(`PostFigure.CurrencySwing.noEuros`)
    case `underCent`:
      return t.t(`PostFigure.CurrencySwing.underCent`)
  }
}

/** The post's balances at five rates, for a reader whose browser runs no script. */
function RateTable({ t }: { t: Translator<string> }): JSX.Element {
  const rate = (units: number) => plainNumber(units, RATE_DECIMALS, t.language)
  const cell = `py-2 ps-3 text-end first:ps-0`
  return (
    <table class="mt-6 w-full text-sm tabular-nums text-foreground">
      <thead class="align-bottom text-muted">
        <tr>
          <th scope="col" class={cell}>{t.t(`PostFigure.CurrencySwing.rate`)}</th>
          <th scope="col" class={cell}>{t.t(`PostFigure.CurrencySwing.converted`)}</th>
          <th scope="col" class={cell}>{t.t(`PostFigure.CurrencySwing.total`)}</th>
          <th scope="col" class={cell}>
            {t.t(`PostFigure.CurrencySwing.changeFrom`, { rate: rate(START.rateBefore) })}
          </th>
        </tr>
      </thead>
      <tbody>
        {TABLE_RATES.map((units) => {
          const { after, change } = swing({ ...START, rateAfter: units })!
          return (
            <tr key={units} class="border-t border-subtle">
              <th scope="row" class={cell}>{rate(units)}</th>
              <td class={cell}>
                {sitePrice(inDollars(START.euros, units)!, `USD`, t.language)}
              </td>
              <td class={cell}>{sitePrice(after, `USD`, t.language)}</td>
              <td class={cell}>
                {sitePrice(change, `USD`, t.language, { signDisplay: `exceptZero` })}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/**
 * What a change of the exchange rate does to a total of dollars and euros: four fields, the total
 * before and after, and one sentence that says why it moved. While a field is empty or invalid the
 * last valid result stays, dimmed. Drawn by the server with the post's numbers; the fields work
 * once the page has hydrated, and nothing typed leaves the page.
 */
export default function CurrencySwing({ figure }: { figure: FigureFrame }): JSX.Element {
  const { language } = figure
  const t = useMemo(() => figureTranslator(figure), [figure])
  const [state, setState] = useState(() => startState(language))
  const { texts, shown, valid } = state
  const sentenceId = `${figure.id}-sentence`
  const field = (name: FieldName, label: string) => {
    const invalid = readField(name, texts[name], language) === null
    return (
      <Field id={`${figure.id}-${name}`} label={label}>
        <Input
          inputMode="decimal"
          autocomplete="off"
          maxLength={name === `dollars` || name === `euros` ? 10 : 7}
          class="tabular-nums"
          value={texts[name]}
          onInput={(event) => {
            const text = event.currentTarget.value
            setState((last) => edit(last, name, text, language))
          }}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? sentenceId : undefined}
        />
      </Field>
    )
  }
  const dollars = (amount: number) => sitePrice(amount, `USD`, language)
  const money = (label: string, amount: string, tone = ``) => (
    <div class="flex min-w-0 flex-col gap-1">
      <dt class="text-sm text-muted">{label}</dt>
      <dd class="text-xl font-semibold wrap-anywhere text-foreground group-data-stale:text-muted">
        <span class={`tabular-nums ${tone} group-data-stale:text-muted`}>{amount}</span>
      </dd>
    </div>
  )
  return (
    <PostFigure
      frame={figure}
      t={t}
      title={t.t(`PostFigure.CurrencySwing.title`)}
      lead={t.t(`PostFigure.CurrencySwing.lead`)}
      caption={t.t(`PostFigure.CurrencySwing.caption`)}
      controls={
        <div class="grid grid-cols-2 items-end gap-4">
          {field(`dollars`, t.t(`PostFigure.CurrencySwing.dollars`))}
          {field(`euros`, t.t(`PostFigure.CurrencySwing.euros`))}
          {field(`rateBefore`, t.t(`PostFigure.CurrencySwing.rateBefore`))}
          {field(`rateAfter`, t.t(`PostFigure.CurrencySwing.rateAfter`))}
        </div>
      }
    >
      <div class="@container">
        <dl class="group grid grid-cols-2 gap-4 @md:grid-cols-3" data-stale={!valid || undefined}>
          {money(t.t(`PostFigure.CurrencySwing.totalBefore`), dollars(shown.before))}
          {money(t.t(`PostFigure.CurrencySwing.totalAfter`), dollars(shown.after))}
          {money(
            t.t(`PostFigure.CurrencySwing.change`),
            sitePrice(shown.change, `USD`, language, { signDisplay: `exceptZero` }),
            shown.change < 0 ? `text-danger` : shown.change > 0 ? `text-success` : undefined,
          )}
        </dl>
        {/* Room for the longest sentence, so the fields below stay put when it changes. */}
        <p
          id={sentenceId}
          role="status"
          class="mt-4 min-h-[3lh] text-sm text-foreground @md:min-h-[2lh]"
        >
          {sentence(state, t)}
        </p>
        <noscript>
          <RateTable t={t} />
        </noscript>
      </div>
    </PostFigure>
  )
}
