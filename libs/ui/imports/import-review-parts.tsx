/**
 * What both tables of "Check the rows" draw alike: a row's line number, "Import anyway" and the
 * kind's control for a choice field.
 *
 * @module
 */
import type { ComponentChildren, JSX } from "preact"
import { Checkbox } from "@spy4x/preact-ui/checkbox"
import type { ColumnMap } from "@spy4x/preact-ui/import-mapper"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type {
  ImportCheckResult,
  ImportChoices,
  ImportField,
  ImportRowReview,
  ImportSummary,
} from "@domain/imports"
import { useAppText } from "../shell/i18n.ts"
import type { ImportKindView, ImportKindWords } from "./import-kinds.ts"

/** Whether a save writes this reviewed row: not skipped, or skipped overridably and kept. */
export function willSave(review: ImportRowReview, keep: readonly number[]): boolean {
  return review.skip === null || (review.overridable && keep.includes(review.row))
}

/** A row's line number: the row's header, and where "Show more" puts focus. */
const LINE_HEADER = `text-start font-medium tabular-nums focus-visible:outline-hidden ` +
  `focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset`

export interface ReviewRowsProps {
  kind: ImportKindView
  words: ImportKindWords
  summary: ImportSummary
  mapping: ColumnMap
  check: ImportCheckResult
  reviews: readonly ImportRowReview[]
  /** 1 when the file's first row names the columns, so line numbers count as a spreadsheet's. */
  offset: number
  choices?: ImportChoices
  keep: readonly number[]
  onChoose?: (row: number, field: string, value: string) => void
  onKeep?: (row: number, on: boolean) => void
  disabled: boolean
}

/** What a table of reviewed rows is given: the rows on the page, and their shared parts. */
export interface ReviewTableProps extends ReviewRowsProps {
  rows: readonly ImportRowReview[]
}

/** The line a reviewed row came from: the export's own when a field holds it, else its place. */
export function lineOf({ mapping, offset }: ReviewRowsProps, review: ImportRowReview): number {
  return Number(review.cells[mapping.line ?? -1]) || review.row + offset
}

/** The row's header, "Line 12" on a card and "12" under the column's name in the table. */
export function LineHeader(
  { props, review }: { props: ReviewRowsProps; review: ImportRowReview },
): JSX.Element {
  const t = useAppText()
  // A money kind's rows stay cards up to `lg`, the other kinds' up to `sm`.
  const [inTable, onCard] = props.kind.moneyDetails
    ? [`lg:hidden`, `max-lg:font-semibold`]
    : [`sm:hidden`, `max-sm:font-semibold`]
  return (
    <th
      scope="row"
      id={`import-review-line-${review.row}`}
      tabIndex={-1}
      class={`${LINE_HEADER} ${onCard}`}
      data-e2e="import-review-line"
    >
      <span aria-hidden="true" class={inTable}>{`${t.t(`Import.line`)} `}</span>
      {lineOf(props, review)}
    </th>
  )
}

/** "Import anyway" on a row skipped for a reason the person may override; nothing on another. */
export function KeepRow(
  { props, review }: { props: ReviewRowsProps; review: ImportRowReview },
): JSX.Element | null {
  const t = useAppText()
  if (review.skip === null || !review.overridable) return null
  return (
    <Checkbox
      id={`import-keep-${review.row}`}
      checked={props.keep.includes(review.row)}
      disabled={props.disabled}
      aria-label={t.t(`Import.keepLine`, { line: lineOf(props, review) })}
      labelClass="min-h-11 w-full sm:min-h-9 sm:w-auto"
      data-e2e="import-keep"
      onChange={(event) => props.onKeep?.(review.row, event.currentTarget.checked)}
    >
      {t.t(`Import.keep`)}
    </Checkbox>
  )
}

/** The kind's control for choice field `field` of a row a save writes, if it has one. */
export function choiceControl(
  t: Translator<string>,
  props: ReviewRowsProps,
  review: ImportRowReview,
  field: ImportField,
): ComponentChildren {
  const suggestion = review.suggestions[field.key]
  return props.kind.review?.choice?.(field.key, {
    row: review,
    value: props.choices?.[review.row]?.[field.key] ?? suggestion ?? ``,
    suggestion,
    onChange: (value) => props.onChoose?.(review.row, field.key, value),
    disabled: props.disabled,
    id: `import-choice-${review.row}-${field.key}`,
    label: t.t(`Import.choiceLine`, {
      field: props.words.field(field.key, field.label),
      line: lineOf(props, review),
    }),
  })
}
