import type { JSX } from "preact"
import { useMemo, useState } from "preact/hooks"
import {
  allocate,
  convertMoney,
  currencyDecimals,
  currencyOptions,
  type ExchangeRate,
  formatMoney,
  moneyDecimalString,
  parseMoney,
  sumMoney,
} from "@spy4x/platform/universal/money-core"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { Field } from "@spy4x/preact-ui/field"
import { Input, Select } from "@spy4x/preact-ui/input"
import { type FigureFrame, figureTranslator, PostFigure } from "../../components/post-figure.tsx"

/** The decimals a typed rate may have, enough for a yen or a dong priced in dollars. */
const RATE_DECIMALS = 8

/** The shares are counted in tenths of a percent, so both always add up to 100.0%. */
const WHOLE_SHARE = 1000

/** The month the figure starts at, in the smallest unit of `currency`; one currency for both. */
interface Month {
  currency: string
  you: number
  partner: number
  costs: number
}

/**
 * `<BillSplit currency="USD" you={420000} partner={280000} costs={300000} />`: the post's own
 * month. An arktype definition, which the server compiles.
 */
export const props = {
  currency: `/^[A-Z]{3}$/`,
  you: `1 <= number.integer <= 1000000000`,
  partner: `1 <= number.integer <= 1000000000`,
  costs: `1 <= number.integer <= 1000000000`,
  "+": `reject`,
}

/** A month with a second currency: `partner` is in `partnerCurrency`, all else in `currency`. */
interface Values extends Month {
  partnerCurrency: string
  /** How much `currency` one `partnerCurrency` buys, or `null` while the reader typed none. */
  rate: string | null
}

/** You first, your partner second. */
type Pair = [number, number]

/** One way of splitting: shares in tenths of a percent, the rest in the smallest unit. */
interface Way {
  share: Pair
  pays: Pair
  keeps: Pair
}

/** What the sentence under the tables says about a month. */
type Verdict = `short` | `partnerShort` | `youShort` | `same` | `youMore` | `partnerMore`

/** Both ways of splitting one month. */
interface Split {
  byIncome: Way
  halfEach: Way
  /** Your partner's part by income, in their own currency. */
  partnerPays: number
  verdict: Verdict
}

/** Why there is no split to show. */
type Problem =
  | `invalid`
  | `noYou`
  | `noPartner`
  | `noCosts`
  | `needsRate`
  | `tooLarge`
  | `noIncome`

/** The words for each outcome and person, spelled out so a search for a key finds its use. */
const WORDS: Record<Problem | Verdict | `you` | `partner`, string> = {
  invalid: `PostFigure.BillSplit.invalid`,
  noYou: `PostFigure.BillSplit.noYou`,
  noPartner: `PostFigure.BillSplit.noPartner`,
  noCosts: `PostFigure.BillSplit.noCosts`,
  needsRate: `PostFigure.BillSplit.needsRate`,
  tooLarge: `PostFigure.BillSplit.tooLarge`,
  noIncome: `PostFigure.BillSplit.noIncome`,
  short: `PostFigure.BillSplit.short`,
  partnerShort: `PostFigure.BillSplit.partnerShort`,
  youShort: `PostFigure.BillSplit.youShort`,
  same: `PostFigure.BillSplit.same`,
  youMore: `PostFigure.BillSplit.youMore`,
  partnerMore: `PostFigure.BillSplit.partnerMore`,
  you: `PostFigure.BillSplit.you`,
  partner: `PostFigure.BillSplit.partner`,
}

/** The costs split by `weights`. An odd cent goes to the larger remainder, and a tie to you. */
function way({ costs }: Month, incomes: Pair, weights: Pair): Way {
  const pays = allocate(costs, weights) as Pair
  return {
    share: allocate(WHOLE_SHARE, weights) as Pair,
    pays,
    keeps: [incomes[0] - pays[0], incomes[1] - pays[1]],
  }
}

/** The month split by income and half each, or why it cannot be. */
export function split(month: Values): Split | Problem {
  const { currency, partnerCurrency, costs } = month
  if (currency !== partnerCurrency && month.rate === null) return `needsRate`
  const rate: ExchangeRate | null = month.rate === null ? null : {
    base: partnerCurrency,
    quote: currency,
    rate: month.rate,
    // Both are required and neither changes the sum: the rate is the reader's own.
    date: `2026-12-28`,
    source: `reader`,
  }
  const partner = convertMoney(month.partner, partnerCurrency, currency, rate)
  if (!partner.ok) return `tooLarge`
  const incomes: Pair = [month.you, partner.value]
  const total = sumMoney(incomes.map((amount) => ({ amount, currency })), currency)
  if (!total.ok) return `tooLarge`
  if (total.value === 0) return `noIncome`
  const byIncome = way(month, incomes, incomes)
  const halfEach = way(month, incomes, [1, 1])
  const partnerPays = convertMoney(byIncome.pays[1], currency, partnerCurrency, rate)
  if (!partnerPays.ok) return `tooLarge`
  const verdict = costs > total.value
    ? `short`
    : halfEach.keeps[1] < 0
    ? `partnerShort`
    : halfEach.keeps[0] < 0
    ? `youShort`
    : byIncome.pays[0] === halfEach.pays[0]
    ? `same`
    : byIncome.pays[0] > halfEach.pays[0]
    ? `youMore`
    : `partnerMore`
  return { byIncome, halfEach, partnerPays: partnerPays.value, verdict }
}

/**
 * `text` with full-width characters and all spaces as plain ones, and no direction marks or outer
 * spaces. Anything else stays: the raised one of "1200¹" is no digit.
 */
function plainText(text: string): string {
  return text.replace(/[\uff01-\uffe6\s]/g, (char) => char.normalize(`NFKC`))
    .replace(/[\u061c\u200e\u200f]/g, ``).trim()
}

/** What bank pages write for a currency besides its code and `Intl`'s symbols. */
const LOCAL_WORDS: Record<string, string[]> = { JPY: [`円`], CNY: [`元`], RUB: [`руб.`, `руб`] }

/** The signs `currency` may carry, longest first: "US$" before "$". Many pages write a bare sign. */
function currencySigns(currency: string, language: string): string[] {
  const symbols = [language, `en`].flatMap((locale) =>
    ([`symbol`, `narrowSymbol`] as const).flatMap((currencyDisplay) =>
      new Intl.NumberFormat(locale, { style: `currency`, currency, currencyDisplay })
        .formatToParts(0)
        .filter(({ type }) => type === `currency`).map(({ value }) => plainText(value))
    )
  )
  const own = [`${currency.slice(0, 2)}$`, ...symbols, ...LOCAL_WORDS[currency] ?? []]
  return [...own, `$`, `€`, `¥`].sort((a, b) => b.length - a.length)
}

/** `text` without the first of `names` that it starts or ends with. */
function withoutName(text: string, names: string[]): string {
  const name = names.find((name) => text.startsWith(name) || text.endsWith(name)) ?? ``
  return text.replace(name, ``).trim()
}

/**
 * An amount as pasted from a bank page, without its code and one sign: "$100 MXN". Anything else
 * stays, since it can change the amount ("4k", "2万", "K€5") or name another currency ("US$100" in
 * euros).
 */
function withoutCurrency(text: string, currency: string, language: string): string {
  return withoutName(withoutName(plainText(text), [currency]), currencySigns(currency, language))
}

/** A typed amount in `currency`'s smallest unit, or why it is none: only 0 and more counts. */
export function readAmount(
  text: string,
  currency: string,
  language: string,
): number | `empty` | `invalid` | `tooLarge` {
  if (text.trim() === ``) return `empty`
  const bare = withoutCurrency(text, currency, language)
  // Some phone keypads offer one decimal mark, not always this language's. "4,200" stays grouped.
  const typed = /^(\d+)[.,](\d{1,2})$/.exec(bare)
  const parsed = typed
    ? parseMoney(`${typed[1]}.${typed[2]}`, currency, `en`)
    : parseMoney(bare, currency, language)
  if (!parsed.ok) return parsed.error.type === `too-large` ? `tooLarge` : `invalid`
  return parsed.value < 0 ? `invalid` : parsed.value
}

/**
 * A typed rate as a plain decimal, or `null` unless it is above 0. Either mark is the decimal one,
 * except before exactly three digits: "25,400" and "25.400" are grouped where the language groups
 * so. One digit and a point, as in "1.163", is a decimal in every language.
 */
export function readRate(text: string, language: string): string | null {
  const bare = plainText(text)
  const typed = /^(\d+)([.,])(\d+)$/.exec(bare)
  const isDecimal = typed &&
    (typed[3].length !== 3 || Number(typed[1]) === 0 || typed[2] === `.` && typed[1].length === 1)
  const [number, locale] = isDecimal ? [`${typed[1]}.${typed[3]}`, `en`] : [bare, language]
  const parsed = parseMoney(number, `USD`, locale, { decimals: RATE_DECIMALS })
  return parsed.ok && parsed.value > 0 ? moneyDecimalString(parsed.value, RATE_DECIMALS) : null
}

type AmountName = `you` | `partner` | `costs`

/** What the six fields hold, as typed or picked. */
type Fields = Record<AmountName | `currency` | `partnerCurrency` | `rate`, string>

/** The figure's fields, and the last split they gave with the currencies it was made in. */
interface State {
  fields: Fields
  shown: { currency: string; partnerCurrency: string; result: Split }
  /** Why `shown` is older than `fields`, or `null` when it is their result. */
  problem: Problem | null
}

/** The figure as the server draws it: the post's month, both salaries in one currency. */
export function startState({ currency, you, partner, costs }: Month, language: string): State {
  const plain = (amount: number) =>
    // Without grouping marks: one left behind by an edit ("42,00") would make the text invalid.
    new Intl.NumberFormat(language, {
      useGrouping: false,
      maximumFractionDigits: currencyDecimals(currency),
    }).format(moneyDecimalString(amount, currencyDecimals(currency)) as `${number}`)
  const month = { currency, you, partner, costs, partnerCurrency: currency, rate: null }
  return {
    fields: {
      currency,
      partnerCurrency: currency,
      you: plain(you),
      partner: plain(partner),
      costs: plain(costs),
      rate: ``,
    },
    // The bounds of `props` leave no month that has no split.
    shown: { currency, partnerCurrency: currency, result: split(month) as Split },
    problem: null,
  }
}

/** The split of what the fields hold, or the first reason there is none. */
function splitOf(fields: Fields, language: string): Split | Problem {
  const { currency, partnerCurrency } = fields
  const you = readAmount(fields.you, currency, language)
  const partner = readAmount(fields.partner, partnerCurrency, language)
  const costs = readAmount(fields.costs, currency, language)
  const rate = readRate(fields.rate, language)
  if (you === `invalid` || partner === `invalid` || costs === `invalid`) return `invalid`
  if (fields.rate.trim() !== `` && rate === null) return `invalid`
  if (you === `empty`) return `noYou`
  if (partner === `empty`) return `noPartner`
  if (costs === `empty`) return `noCosts`
  if (you === `tooLarge` || partner === `tooLarge` || costs === `tooLarge`) return `tooLarge`
  return split({ you, partner, costs, currency, partnerCurrency, rate })
}

/**
 * `state` after the reader changed a field. The last split stays until there is a new one. A new
 * currency empties the rate, which priced the old pair.
 */
export function edit(state: State, change: Partial<Fields>, language: string): State {
  const isNewPair = change.currency !== undefined || change.partnerCurrency !== undefined
  const fields = { ...state.fields, ...(isNewPair && { rate: `` }), ...change }
  const result = splitOf(fields, language)
  if (typeof result === `string`) return { fields, shown: state.shown, problem: result }
  const { currency, partnerCurrency } = fields
  return { fields, shown: { currency, partnerCurrency, result }, problem: null }
}

/** An amount in words' form: `$1,800`, and its decimals only when it has some. */
function money(amount: number, currency: string, language: string): string {
  return formatMoney(amount, currency, language, { trailingZeroDisplay: `stripIfInteger` })
}

/** The RSS feed's sentence: the post's month split both ways. */
export function fallback(month: Month, t: Translator<string>): string {
  const { byIncome, halfEach } = startState(month, t.language).shown.result
  const amount = (value: number) => money(value, month.currency, t.language)
  return t.t(`PostFigure.BillSplit.fallback`, {
    you: amount(month.you),
    partner: amount(month.partner),
    costs: amount(month.costs),
    youPay: amount(byIncome.pays[0]),
    partnerPays: amount(byIncome.pays[1]),
    youHalf: amount(halfEach.pays[0]),
    partnerHalf: amount(halfEach.pays[1]),
  })
}

/** The rate as the sum used it, "1 USD = 4,1 COP", or nothing while there is none to use. */
export function rateEquation({ fields }: State, language: string): string {
  const { currency, partnerCurrency } = fields
  const rate = readRate(fields.rate, language)
  if (currency === partnerCurrency || rate === null) return ``
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: RATE_DECIMALS })
    .format(rate as `${number}`)
  return `1 ${partnerCurrency} = ${number} ${currency}`
}

/**
 * The sentence under the tables: each person's part and what the split means, or what the fields
 * still need. The parts come first, since a phone's keyboard hides the tables.
 */
export function sentence({ fields, shown, problem }: State, t: Translator<string>): string {
  if (problem) {
    return t.t(WORDS[problem], {
      currency: fields.currency,
      partnerCurrency: fields.partnerCurrency,
    })
  }
  const { currency, partnerCurrency, result: { byIncome, halfEach, partnerPays, verdict } } = shown
  const amount = (value: number) => money(value, currency, t.language)
  const parts = { youPay: amount(byIncome.pays[0]), partnerPays: amount(byIncome.pays[1]) }
  const verdictWords = t.t(WORDS[verdict], {
    difference: amount(Math.abs(byIncome.pays[0] - halfEach.pays[0])),
    youKeep: amount(byIncome.keeps[0]),
    partnerKeeps: amount(byIncome.keeps[1]),
  })
  if (currency === partnerCurrency) {
    return t.t(`PostFigure.BillSplit.parts`, { ...parts, sentence: verdictWords })
  }
  return t.t(`PostFigure.BillSplit.partsInTheirs`, {
    ...parts,
    sentence: verdictWords,
    inTheirs: money(partnerPays, partnerCurrency, t.language),
  })
}

/** An amount in a table: too narrow a cell breaks it next to the currency, never inside the number. */
function cellMoney(amount: number, currency: string, language: string): string {
  return money(amount, currency, language).replace(/(?<!\p{Nd})\u00a0|\u00a0(?!\p{Nd})/gu, ` `)
}

/**
 * A share with its percent sign where the posts write it: next to the number in Russian, and to
 * the left of it in Arabic, as after an Arabic word.
 */
function sharePercent(share: number, language: string): string {
  const text = new Intl.NumberFormat(language, { style: `percent`, maximumFractionDigits: 1 })
    .format(share / WHOLE_SHARE)
  if (language === `ru`) return text.replace(/\s/g, ``)
  return language === `ar` ? `\u061c${plainText(text)}` : text
}

/** One way of splitting as a table: the share, the part to pay and what is left, for each person. */
function WayTable(
  { title, way, currency, t }: {
    title: string
    way: Way
    currency: string
    t: Translator<string>
  },
): JSX.Element {
  const cell = `py-2 ps-2 text-end font-normal first:ps-0 first:text-start`
  return (
    <table class="w-full text-xs tabular-nums text-foreground group-data-stale:text-muted @xs:text-sm">
      <caption class="pb-1 text-start text-base font-semibold">{title}</caption>
      <thead class="bg-transparent! align-bottom text-muted">
        <tr>
          <td class={cell}></td>
          <th scope="col" class={cell}>{t.t(`PostFigure.BillSplit.share`)}</th>
          <th scope="col" class={cell}>{t.t(`PostFigure.BillSplit.pays`)}</th>
          <th scope="col" class={cell}>{t.t(`PostFigure.BillSplit.keeps`)}</th>
        </tr>
      </thead>
      <tbody>
        {([`you`, `partner`] as const).map((person, index) => (
          <tr key={person} class="h-15 border-t border-subtle @md:h-auto rtl:@max-md:h-17">
            <th scope="row" class={cell}>{t.t(WORDS[person])}</th>
            <td class={cell}>{sharePercent(way.share[index], t.language)}</td>
            <td class={`${cell} font-semibold`}>
              {cellMoney(way.pays[index], currency, t.language)}
            </td>
            <td class={cell}>{cellMoney(way.keeps[index], currency, t.language)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * How two people share a month's costs: by income, and half each next to it. The reader types both
 * salaries, the costs and, when the second salary is in another currency, the exchange rate.
 * Drawn by the server with the post's month, so the tables stand without JavaScript. While a field
 * is empty or invalid the last split stays, dimmed. Nothing typed leaves the page.
 */
export default function BillSplit(
  { figure, ...month }: Month & { figure: FigureFrame },
): JSX.Element {
  const { language } = figure
  const t = useMemo(() => figureTranslator(figure), [figure])
  const currencies = useMemo(
    () =>
      currencyOptions(language)
        .map(({ code, name }) => ({ value: code, label: `${code} – ${name}` }))
        .sort((a, b) => (a.value < b.value ? -1 : 1)),
    [language],
  )
  const [state, setState] = useState(() => startState(month, language))
  const { fields, shown, problem } = state
  const sentenceId = `${figure.id}-sentence`
  const equationId = `${figure.id}-equation`
  const equation = rateEquation(state, language)
  const text = (
    name: AmountName | `rate`,
    label: string,
    state: `fine` | `empty` | `invalid`,
    more: { disabled?: boolean; placeholder?: string; "aria-describedby"?: string } = {},
  ) => (
    <Field id={`${figure.id}-${name}`} label={label}>
      <Input
        inputMode="decimal"
        autocomplete="off"
        maxLength={24}
        class="tabular-nums"
        value={fields[name]}
        onInput={(event) => {
          const change = { [name]: event.currentTarget.value }
          setState((last) => edit(last, change, language))
        }}
        aria-invalid={state === `invalid` || undefined}
        aria-describedby={state === `fine` ? undefined : sentenceId}
        {...more}
      />
    </Field>
  )
  const amount = (name: AmountName, label: string) => {
    const currency = name === `partner` ? fields.partnerCurrency : fields.currency
    const read = readAmount(fields[name], currency, language)
    return text(
      name,
      label,
      typeof read === `number` ? `fine` : read === `empty` ? read : `invalid`,
    )
  }
  const picker = (name: `currency` | `partnerCurrency`, label: string) => (
    <Field id={`${figure.id}-${name}`} label={label}>
      <Select
        options={currencies}
        value={fields[name]}
        onChange={(event) => {
          const change = { [name]: event.currentTarget.value }
          setState((last) =>
            edit(last, change, language)
          )
        }}
      />
    </Field>
  )
  const oneCurrency = fields.currency === fields.partnerCurrency
  return (
    <PostFigure
      frame={figure}
      t={t}
      title={t.t(`PostFigure.BillSplit.title`)}
      lead={t.t(`PostFigure.BillSplit.lead`)}
      caption={t.t(`PostFigure.BillSplit.caption`)}
      controls={
        <div class="grid grid-cols-2 items-end gap-4">
          {amount(`you`, t.t(`PostFigure.BillSplit.yourPay`))}
          {picker(`currency`, t.t(`PostFigure.BillSplit.yourCurrency`))}
          {amount(`partner`, t.t(`PostFigure.BillSplit.partnerPay`))}
          {picker(`partnerCurrency`, t.t(`PostFigure.BillSplit.partnerCurrency`))}
          {amount(`costs`, t.t(`PostFigure.BillSplit.costs`, { currency: fields.currency }))}
          {oneCurrency
            ? text(`rate`, t.t(`PostFigure.BillSplit.rateUnused`), `fine`, {
              disabled: true,
              placeholder: t.t(`PostFigure.BillSplit.oneCurrency`),
            })
            : text(
              `rate`,
              t.t(`PostFigure.BillSplit.rate`, {
                currency: fields.currency,
                partnerCurrency: fields.partnerCurrency,
              }),
              fields.rate.trim() !== `` && readRate(fields.rate, language) === null
                ? `invalid`
                : `fine`,
              equation ? { "aria-describedby": equationId } : {},
            )}
          {/* Always drawn, so the caption below stays put when the equation comes and goes. */}
          <p
            id={equationId}
            role="status"
            dir="ltr"
            class="col-span-2 -mt-2 min-h-[1lh] text-end text-sm tabular-nums text-muted rtl:text-start"
          >
            {equation}
          </p>
        </div>
      }
    >
      <div class="@container">
        {/* A tab stop with a name: amounts of many digits scroll sideways on a small phone. */}
        <div
          class="group space-y-6 overflow-x-auto rounded-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-4 focus-visible:ring-offset-surface"
          role="group"
          tabIndex={0}
          aria-label={t.t(`PostFigure.BillSplit.title`)}
          data-stale={problem !== null || undefined}
        >
          <WayTable
            title={t.t(`PostFigure.BillSplit.byIncome`)}
            way={shown.result.byIncome}
            currency={shown.currency}
            t={t}
          />
          <WayTable
            title={t.t(`PostFigure.BillSplit.halfEach`)}
            way={shown.result.halfEach}
            currency={shown.currency}
            t={t}
          />
        </div>
        {/* Room for the longest sentence, so the fields below stay put when it changes. */}
        <p
          id={sentenceId}
          role="status"
          class="mt-4 min-h-[7lh] text-sm text-foreground @md:min-h-[4lh]"
        >
          {sentence(state, t)}
        </p>
      </div>
    </PostFigure>
  )
}
