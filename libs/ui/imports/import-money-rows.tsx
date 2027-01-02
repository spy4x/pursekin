/**
 * The reviewed rows of a money kind, an app's history or a bank statement: one list of line, date,
 * amount, category, payee, account and status. From `lg` it is a table; on a phone or a
 * tablet each row is a card of the same cells in the same order, with the amount at the end of its
 * first line. A field no row of the file has a value in gets no column
 * (`ImportCheckResult.filled`).
 *
 * @module
 */
import type { ComponentChildren, JSX } from "preact"
import { useFormat } from "@spy4x/preact-ui/format"
import { MoneyDisplay } from "@spy4x/preact-ui/money-display"
import { Table } from "@spy4x/preact-ui/table"
import { IconExclamationCircle } from "@spy4x/preact-icons"
import { parseAmount } from "@spy4x/platform/universal/money"
import type { ImportReasonCode, ImportRowReview } from "@domain/imports"
import { amountDecimals } from "@domain/money"
import { useAppText } from "../shell/i18n.ts"
import { EntryAmount } from "../transactions/transaction-parts.tsx"
import { moneyText, TransferAccounts } from "../transfers/transfer-parts.tsx"
import { reasonText } from "./import-reasons.ts"
import {
  choiceControl,
  KeepRow,
  LineHeader,
  type ReviewTableProps,
  willSave,
} from "./import-review-parts.tsx"

/** The skips that say the row does not fit the household, which the person can put right. */
const MISFITS: readonly ImportReasonCode[] = [
  `accountCurrency`,
  `fromCurrency`,
  `toCurrency`,
  `sameAccount`,
]

/** A card below `lg`: line, date and amount on its first line, every other cell on one of its own. */
const CARD = `max-lg:grid! max-lg:grid-cols-[auto_minmax(0,1fr)_auto] max-lg:gap-x-3! ` +
  `max-lg:gap-y-2!`

/** A cell on a card's line of its own; one with nothing to say leaves no gap there. */
const OWN_LINE = `max-lg:col-span-full max-lg:empty:hidden`

/** The rows of a money kind; `kind.moneyDetails` names what goes under the payee. */
export function MoneyTable(props: ReviewTableProps): JSX.Element {
  const { rows, reviews, keep, words, kind, mapping, check, summary } = props
  const t = useAppText()
  const format = useFormat()
  const textOf = (review: ImportRowReview, key: string) =>
    review.cells[mapping[key] ?? -1]?.trim() ?? ``
  // A server from before `filled` leaves it out: every mapped field then has a column.
  const filled = (key: string) => mapping[key] != null && (check.filled?.includes(key) ?? true)
  const choiceFields = summary.fields.filter((field) => field.choice)
  const label = (key: string) => words.field(key, key)
  const texts = [`payee`, ...kind.moneyDetails ?? []].filter(filled)
  const columns = {
    category: choiceFields.length > 0 || filled(`category`) || filled(`toAccount`),
    payee: texts.length > 0,
    account: filled(`account`),
    status: reviews.some((review) => review.skip !== null),
  }
  const uploadCurrency = (summary.options as { currency?: string } | null)?.currency ?? ``
  const dateOf = (text: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(text) ? format.utc().date(`${text}T00:00:00Z`) : text
  /** What the kind calls the record a cell names, or else the file's own text. */
  const named = (review: ImportRowReview, key: string) => {
    const text = textOf(review, key)
    return kind.review?.cell?.(key, { row: review, text }) ?? text
  }
  /** The amount of `key` in smallest units, or its text when it is none in that currency. */
  const amountOf = (review: ImportRowReview, key: string, currency: string) => {
    const text = textOf(review, key)
    if (currency === ``) return text
    const read = parseAmount(text, currency, { decimal: `.`, group: `` })
    return read.ok ? read.value : text
  }
  /** The amount in the second currency, when a row has one: received by a transfer, or abroad. */
  const secondOf = (review: ImportRowReview, transfer: boolean, currency: string) => {
    const other = textOf(review, `foreignCurrency`)
    if (other === `` || other === currency) return null
    const amount = amountOf(review, `foreignAmount`, other)
    const text = typeof amount === `string` ? amount : moneyText(amount, other, format.locale)
    return transfer ? t.t(`TransferRow.received`, { amount: text }) : text
  }
  return (
    <Table
      stacked="lg"
      class={`min-h-0 lg:[&_tr>*]:px-3 ${
        // Beside a tall select the other cells sit at its middle.
        choiceFields.length > 0 ? `` : `lg:[&_tr>*]:align-top`}`}
      caption={t.t(`Import.reviewTable`)}
      captionClass="sr-only"
      rowDataE2E="import-review-row"
      rowProps={(index) => ({
        "aria-current": undefined,
        ref: () => {},
        class: `${CARD} ${willSave(rows[index], keep) ? `` : `text-muted`}`,
      })}
      headerSlot={
        <>
          <th scope="col" class="text-start">{t.t(`Import.line`)}</th>
          <th scope="col" class="text-start">{label(`date`)}</th>
          <th scope="col" class="text-end">{label(`amount`)}</th>
          {columns.category && <th scope="col" class="text-start">{label(`category`)}</th>}
          {columns.payee && <th scope="col" class="text-start">{label(texts[0])}</th>}
          {columns.account && <th scope="col" class="text-start">{label(`account`)}</th>}
          {columns.status && <th scope="col" class="text-start">{t.t(`Import.status`)}</th>}
        </>
      }
      bodyKeys={rows.map((review) => review.row)}
      bodySlots={rows.map((review) => {
        const saving = willSave(review, keep)
        const transfer = textOf(review, `kind`) === `transfer`
        const currency = textOf(review, `currency`) || uploadCurrency
        const amount = amountOf(review, `amount`, currency)
        const second = secondOf(review, transfer, currency)
        const muted = saving ? `` : `text-muted!`
        const [main, ...details] = texts.map((key) => textOf(review, key))
        const under = [...new Set(details)].filter((text) => text !== `` && text !== main)
        const controls = saving
          ? choiceFields.map((field) => choiceControl(t, props, review, field)).filter(Boolean)
          : []
        const category: ComponentChildren = transfer
          ? t.t(`TransferEditor.title`)
          : <bdi>{named(review, `category`)}</bdi>
        return (
          <>
            <LineHeader props={props} review={review} />
            <td class="whitespace-nowrap max-lg:text-muted">{dateOf(textOf(review, `date`))}</td>
            <td
              class={`whitespace-nowrap text-end font-medium ${second ? `max-lg:row-span-2` : ``}`}
            >
              <div class="flex flex-col items-end gap-2 lg:gap-1">
                {typeof amount === `string` ? <bdi>{amount}</bdi> : transfer
                  ? (
                    // A transfer is neither income nor spending: no sign and no green.
                    <MoneyDisplay
                      amount={amount}
                      currency={currency}
                      decimals={amountDecimals(currency)}
                      class={`tabular-nums ${muted}`}
                    />
                  )
                  : <EntryAmount amount={amount} currency={currency} class={muted} />}
                {second && (
                  <>
                    {` `}
                    <bdi class="font-normal text-muted tabular-nums">{second}</bdi>
                  </>
                )}
              </div>
            </td>
            {columns.category && (
              <td class={second ? `max-lg:col-span-2` : OWN_LINE}>
                {controls.length > 0
                  ? (
                    // In the table a select is as wide as its longest value, up to 9 rem, so a
                    // small laptop has room for the status too; from `xl`, up to 14 rem.
                    <div class="flex flex-col gap-1 sm:[&_select]:w-auto sm:[&_select]:max-w-xs lg:[&_select]:max-w-36 xl:[&_select]:max-w-56">
                      {controls}
                    </div>
                  )
                  : category}
              </td>
            )}
            {columns.payee && (
              <td class={`${OWN_LINE} lg:min-w-20`}>
                {main && (
                  <div class="line-clamp-2 wrap-anywhere">
                    <bdi>{main}</bdi>
                  </div>
                )}
                {main && under.length > 0 && ` `}
                {under.length > 0 && (
                  <div class="line-clamp-2 wrap-anywhere text-muted">
                    <bdi>{under.join(` · `)}</bdi>
                  </div>
                )}
              </td>
            )}
            {columns.account && (
              <td class={`${OWN_LINE} *:font-normal!`}>
                {transfer
                  ? (
                    <TransferAccounts
                      from={named(review, `account`)}
                      to={named(review, `toAccount`)}
                    />
                  )
                  : <bdi>{named(review, `account`)}</bdi>}
              </td>
            )}
            {columns.status && (
              <td class={`${OWN_LINE} lg:min-w-44`}>
                {review.skip !== null && (
                  <div class="flex flex-col gap-1">
                    <span
                      class={`flex items-start gap-2 ${
                        MISFITS.includes(review.skip.code) ? `text-danger` : ``
                      }`}
                      data-e2e="import-review-status"
                    >
                      {MISFITS.includes(review.skip.code) && (
                        <IconExclamationCircle class="h-5 w-4 shrink-0" />
                      )}
                      <span class="wrap-anywhere">{reasonText(t, words, review.skip, dateOf)}</span>
                    </span>{" "}
                    <KeepRow props={props} review={review} />
                  </div>
                )}
              </td>
            )}
          </>
        )
      })}
    />
  )
}
