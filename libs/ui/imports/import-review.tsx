/**
 * "Check the rows": what a kind's review said of each valid row, in the ready step of
 * `/imports/:id`. {@link ReviewRows} holds what every kind shares, the summary, the filter and the
 * rows 50 at a time; {@link FieldTable} draws a kind whose columns the person matched, one column
 * per field, and `import-money-rows.tsx` a kind of money rows.
 *
 * @module
 */
import type { JSX } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { useFormat } from "@spy4x/preact-ui/format"
import { SegmentedControl } from "@spy4x/preact-ui/segmented-control"
import { Table, TableCellLabel } from "@spy4x/preact-ui/table"
import type { ImportField, ImportRowReview } from "@domain/imports"
import { useAppText } from "../shell/i18n.ts"
import { MoneyTable } from "./import-money-rows.tsx"
import { reasonText } from "./import-reasons.ts"
import {
  choiceControl,
  KeepRow,
  LineHeader,
  type ReviewRowsProps,
  type ReviewTableProps,
  willSave,
} from "./import-review-parts.tsx"

/** The classes of a button alone on its line: full width and 44 px tall on a phone. */
export const IMPORT_WIDE_BUTTON = "min-h-11 w-full sm:min-h-9 sm:w-auto"

/** How many reviewed rows the table shows at first, and how many more each press adds. */
export const IMPORT_REVIEW_PAGE = 50

type ReviewFilter = `all` | `import` | `skipped`

/** The longest value a review column keeps on one line: a date with its time fits. */
const ONE_LINE_MAX = 16

/**
 * The review of a check: how many rows a save writes and skips, a filter, and the rows 50 at a
 * time. "Show more" moves focus to the first row it adds.
 */
export function ReviewRows(props: ReviewRowsProps): JSX.Element {
  const { reviews, keep, kind } = props
  const t = useAppText()
  const [filter, setFilter] = useState<ReviewFilter>(`all`)
  const [shown, setShown] = useState(IMPORT_REVIEW_PAGE)
  const table = useRef<HTMLDivElement>(null)
  const focusRow = useRef<number | null>(null)
  useEffect(() => {
    if (focusRow.current === null) return
    table.current?.querySelector<HTMLElement>(`#import-review-line-${focusRow.current}`)?.focus()
    focusRow.current = null
  }, [shown])
  const saved = reviews.filter((review) => willSave(review, keep)).length
  const listed = filter === `all`
    ? reviews
    : reviews.filter((review) => (review.skip === null) === (filter === `import`))
  const visible = listed.slice(0, shown)
  const left = listed.length - visible.length
  const Rows = kind.moneyDetails ? MoneyTable : FieldTable
  return (
    <section
      aria-label={t.t(`Import.review`)}
      class="flex flex-col gap-3"
      data-e2e="import-review"
    >
      {/* A kind without the matcher has these words as the step's own heading. */}
      {!kind.moneyDetails && (
        <h3 id="import-review" class="text-base font-semibold text-foreground">
          {t.t(`Import.review`)}
        </h3>
      )}
      <p class="text-sm text-muted" data-e2e="import-review-summary">
        {t.t(`Import.toImport`, { count: saved })}
        <span aria-hidden="true">{` · `}</span>
        {t.t(`Import.skipped`, { count: reviews.length - saved })}
      </p>
      <SegmentedControl<ReviewFilter>
        ariaLabel={t.t(`Import.filter`)}
        class="self-start"
        value={filter}
        onChange={(value) => {
          setFilter(value)
          setShown(IMPORT_REVIEW_PAGE)
        }}
        options={[
          { value: `all`, label: t.t(`Import.filterAll`) },
          { value: `import`, label: t.t(`Import.filterToImport`) },
          { value: `skipped`, label: t.t(`Import.filterSkipped`) },
        ]}
      />
      {visible.length === 0
        ? <p class="text-sm text-muted" data-e2e="import-review-none">{t.t(`Import.reviewNone`)}</p>
        : (
          <div ref={table}>
            <Rows {...props} rows={visible} />
          </div>
        )}
      {left > 0 && (
        <div>
          <Button
            type="button"
            variant="secondary"
            class={IMPORT_WIDE_BUTTON}
            data-e2e="import-review-more"
            onClick={() => {
              focusRow.current = listed[visible.length].row
              setShown(shown + IMPORT_REVIEW_PAGE)
            }}
          >
            {t.t(`Import.showMore`, { count: Math.min(left, IMPORT_REVIEW_PAGE) })}
          </Button>
        </div>
      )}
    </section>
  )
}

/** The rows as the file has them: a column for each matched field, the status, then the choices. */
function FieldTable(props: ReviewTableProps): JSX.Element {
  const { rows, keep, words, kind, mapping } = props
  const t = useAppText()
  const format = useFormat()
  const dateOf = (text: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(text) ? format.utc().date(`${text}T00:00:00Z`) : text
  const columns = props.summary.fields.filter((field) =>
    !field.choice && mapping[field.key] != null
  )
  const choiceFields = props.summary.fields.filter((field) => field.choice)
  const label = (field: ImportField) => words.field(field.key, field.label)
  const cell = (review: ImportRowReview, field: ImportField) =>
    review.cells[mapping[field.key] as number] ?? ``
  // From `sm`, a column of short values with no space (dates, amounts) stays on one line; a long
  // value, such as a reference, may still break at its hyphens, and a phone's card always wraps.
  const oneLine = new Set(
    columns
      .filter((field) =>
        rows.every((review) => {
          const value = cell(review, field)
          return value.length <= ONE_LINE_MAX && !/\s/.test(value)
        })
      )
      .map((field) => field.key),
  )
  const nowrap = (field: ImportField) => oneLine.has(field.key) ? `sm:whitespace-nowrap` : ``
  // A cell with no value says so, as the mapper's preview does.
  const empty = () => <span class="text-muted">{t.t(`Import.emptyCell`)}</span>
  return (
    <Table
      stacked
      class="mt-3 min-h-0 sm:[&_tr>*]:px-3"
      caption={t.t(`Import.reviewTable`)}
      captionClass="sr-only"
      rowDataE2E="import-review-row"
      headerSlot={
        <>
          <th scope="col" class="text-start">{t.t(`Import.line`)}</th>
          {columns.map((field) => (
            <th key={field.key} scope="col" class="text-start">{label(field)}</th>
          ))}
          <th scope="col" class="text-start">{t.t(`Import.status`)}</th>
          {choiceFields.map((field) => (
            <th key={field.key} scope="col" class="text-start">{label(field)}</th>
          ))}
        </>
      }
      bodyKeys={rows.map((review) => review.row)}
      bodySlots={rows.map((review) => (
        <>
          <LineHeader props={props} review={review} />
          {columns.map((field) => (
            <td
              key={field.key}
              class={`max-sm:flex max-sm:justify-between max-sm:gap-4 ${nowrap(field)}`}
            >
              <TableCellLabel>{label(field)}</TableCellLabel>
              <bdi class="max-sm:text-end">
                {kind.review?.cell?.(field.key, { row: review, text: cell(review, field) }) ??
                  (cell(review, field) || empty())}
              </bdi>
            </td>
          ))}
          <td>
            <div class="flex flex-col gap-2">
              <div class="max-sm:flex max-sm:justify-between max-sm:gap-4">
                <TableCellLabel>{t.t(`Import.status`)}</TableCellLabel>
                <span
                  class={review.skip === null
                    ? `text-muted max-sm:text-end`
                    : `font-medium text-foreground max-sm:text-end`}
                  data-e2e="import-review-status"
                >
                  {review.skip === null
                    ? t.t(`Import.willImport`)
                    : reasonText(t, words, review.skip, dateOf)}
                </span>
              </div>
              <KeepRow props={props} review={review} />
            </div>
          </td>
          {choiceFields.map((field) => {
            const suggestion = review.suggestions[field.key]
            const saving = willSave(review, keep)
            const control = saving ? choiceControl(t, props, review, field) : null
            // A skipped row, or a field with neither a control nor a suggestion, says
            // Empty from `sm`, and shows no line at all in a phone's card.
            const shows = saving && (control != null || !!suggestion)
            return (
              <td key={field.key} class={shows ? `` : `max-sm:hidden`}>
                {!shows && empty()}
                {shows && (
                  // From `sm`, a kind's control is as wide as its longest value, up to
                  // 12 rem, so two choice columns still leave the file's columns room.
                  <div class="flex flex-col gap-1 sm:[&_select]:w-auto sm:[&_select]:max-w-48">
                    <TableCellLabel>{label(field)}</TableCellLabel>
                    {control ?? <bdi data-e2e="import-suggestion">{suggestion}</bdi>}
                  </div>
                )}
              </td>
            )
          })}
        </>
      ))}
    />
  )
}
