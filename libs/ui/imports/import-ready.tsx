/**
 * The ready step of `/imports/:id`: column mapping, "Check the rows" and the refused rows. A kind
 * of money rows (`moneyDetails`) has no column mapping: its list is the step.
 *
 * @module
 */
import type { JSX } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { ConfirmDialog } from "@spy4x/preact-ui/confirm-dialog"
import { useFormat } from "@spy4x/preact-ui/format"
import { type ColumnMap, ImportMapper, type ImportPreviewRow } from "@spy4x/preact-ui/import-mapper"
import { LoadingSkeleton } from "@spy4x/preact-ui/loading-skeleton"
import { Notice } from "@spy4x/preact-ui/notice"
import { Table } from "@spy4x/preact-ui/table"
import type {
  ImportCheckResult,
  ImportChoices,
  ImportRowErrors,
  ImportSummary,
} from "@domain/imports"
import { useAppText } from "../shell/i18n.ts"
import type { ImportKindView, ImportKindWords } from "./import-kinds.ts"
import { type Message, messageText } from "../shell/message.ts"
import { type Navigate, ScreenForm } from "../shell/progressive.tsx"
import { ImportSaveRefusal } from "./import-plan.tsx"
import { reasonText } from "./import-reasons.ts"
import { IMPORT_WIDE_BUTTON, ReviewRows } from "./import-review.tsx"
import { willSave } from "./import-review-parts.tsx"

/** The mapper's root id: a field's select is `import-mapper-<key>`, which the main button focuses. */
export const IMPORT_MAPPER_ID = "import-mapper"

/**
 * The rows a save writes: the valid ones, less those the review skips, plus the overridable skips
 * the person kept.
 */
export function toSave(check: ImportCheckResult, keep: readonly number[]): number {
  const skipped = check.reviews?.filter((review) => !willSave(review, keep)).length ?? 0
  return check.valid - skipped
}

/** Why the last save or undo failed, over the buttons, said at once. */
export function ImportActionError({ error }: { error?: Message | null }): JSX.Element | null {
  const t = useAppText()
  const shown = messageText(t, error)
  if (!shown) return null
  return (
    <div data-e2e="import-error">
      <Notice tone="danger" urgent>{shown}</Notice>
    </div>
  )
}

/** Props for the ready step (`ImportReadyStep`). */
export interface ImportReadyProps {
  kind: ImportKindView
  summary: ImportSummary
  words: ImportKindWords
  mapping: ColumnMap
  onMap?: (key: string, column: number | null) => void
  check: ImportCheckResult | null
  checking?: boolean
  committing?: boolean
  offline?: boolean
  /** The server refused the saved column match: the file has to be uploaded again. */
  outdated?: boolean
  /** "Choose another file", the way out of a preview that is out of date. */
  another?: JSX.Element
  error?: Message | null
  onCommit?: () => void
  choices?: ImportChoices
  keep?: readonly number[]
  onChoose?: (row: number, field: string, value: string) => void
  onKeep?: (row: number, on: boolean) => void
  /** The cancel was asked for and has not answered yet. */
  cancelling?: boolean
  /** Deletes the import with its file, once the person confirmed it. */
  onCancel?: () => void
  groupName: string
  /** The person may choose the group's plan: its owner. */
  mayUpgrade?: boolean
  /** The plan refused the save just now, on this page: its notice takes focus. */
  refused?: boolean
  navigate?: Navigate
}

/**
 * "Cancel import" behind a confirmation, for an import read but not saved: the server deletes it
 * with its file. Dismissing the dialog returns focus to the button (the dialog restores it).
 */
export function CancelImport(
  props: { cancelling?: boolean; disabled?: boolean; onCancel?: () => void },
): JSX.Element {
  const t = useAppText()
  const [confirming, setConfirming] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        class={IMPORT_WIDE_BUTTON}
        busy={props.cancelling}
        busyLabel={t.t(`Import.cancelling`)}
        disabled={props.disabled}
        data-e2e="import-cancel"
        onClick={() => setConfirming(true)}
      >
        {t.t(`Import.cancelImport`)}
      </Button>
      {confirming && (
        <ConfirmDialog
          title={t.t(`Import.cancelTitle`)}
          message={t.t(`Import.cancelText`)}
          confirmLabel={t.t(`Import.cancelImport`)}
          cancelLabel={t.t(`Import.cancelKeep`)}
          tone="danger"
          dataE2E="import-cancel-dialog"
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            props.onCancel?.()
          }}
        />
      )}
    </>
  )
}

/**
 * Whether an import's saved column match no longer fits the kind or its file, as after a release
 * that changed the kind's fields: it names a field the kind lacks or a column past the file's, or,
 * for a kind without the mapper, leaves a required field without a column.
 */
function isOutdated({ kind, summary, mapping }: ImportReadyProps): boolean {
  const { columns, sample } = summary.preview ?? { columns: null, sample: [] }
  const width = columns?.length ?? 0
  const keys = new Set(summary.fields.map((field) => field.key))
  return Object.entries(mapping).some(([key, column]) =>
    column !== null &&
    (!keys.has(key) || width > 0 && column >= Math.max(width, ...sample.map((row) => row.length)))
  ) ||
    kind.moneyDetails !== undefined &&
      summary.fields.some((field) => field.required && !field.choice && mapping[field.key] == null)
}

/**
 * A read import: the mapper unless the kind has none, the check's line, the review's rows when the
 * kind has a review, the refused rows, the plan's notice after a save it refused, the main button
 * and "Cancel import". A preview that is out of date shows only that, another file and "Cancel
 * import". The main button is disabled only offline or while a cancel runs: with a
 * required field unmapped it moves focus to that field, and with no row to save it says why.
 */
export function ImportReadyStep(props: ImportReadyProps): JSX.Element {
  const { kind, summary, words, check, mapping, committing = false, keep = [] } = props
  const t = useAppText()
  const format = useFormat()
  const [noValid, setNoValid] = useState(false)
  const noValidRef = useRef<HTMLDivElement>(null)
  const form = useRef<HTMLDivElement>(null)
  const problems = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (noValid) noValidRef.current?.focus()
  }, [noValid])
  // A new check or a kept row changes the count: the message waits for the next press.
  useEffect(() => setNoValid(false), [check, props.keep])
  const listed = kind.moneyDetails !== undefined
  const cancel = (
    <CancelImport
      cancelling={props.cancelling}
      disabled={props.offline || committing}
      onCancel={props.onCancel}
    />
  )
  if (props.outdated || isOutdated(props)) {
    return (
      <div class="flex flex-col gap-6">
        <div data-e2e="import-outdated">
          <Notice tone="warning" urgent action={props.another}>{t.t(`Import.outdated`)}</Notice>
        </div>
        <div>{cancel}</div>
      </div>
    )
  }
  const preview = summary.preview
  const offset = preview?.columns ? 1 : 0
  const sample = preview?.sample ?? []
  const errorsOf = new Map(
    check?.rows.map((row) => [row.row, row.errors.map((error) => reasonText(t, words, error))]),
  )
  // A choice field is the review's, never a column of the file: the mapper leaves it out.
  const fields = summary.fields.filter((field) => !field.choice).map((field) => ({
    key: field.key,
    label: words.field(field.key, field.label),
    required: field.required,
  }))
  const rows: ImportPreviewRow[] = sample.map((cells, index) => ({
    line: index + 1 + offset,
    values: Object.fromEntries(
      fields.map((field) => {
        const column = mapping[field.key]
        return [field.key, column === null || column === undefined ? `` : cells[column] ?? ``]
      }),
    ),
    errors: errorsOf.get(index + 1),
  }))
  // Without the mapper no preview row shows its problem, so every refused row is listed.
  const further = check?.rows.filter((row) => listed || row.row > sample.length) ?? []
  const more = check ? check.withErrors - check.rows.length : 0
  const total = summary.rowCount ?? check?.rowCount ?? 0
  return (
    <ScreenForm
      pending={committing}
      onSubmit={() => {
        const missing = fields.find((field) => field.required && mapping[field.key] == null)
        if (missing) {
          form.current?.querySelector<HTMLElement>(`#${IMPORT_MAPPER_ID}-${missing.key}`)?.focus()
          return
        }
        if (check && toSave(check, keep) === 0) {
          setNoValid(true)
          noValidRef.current?.focus()
          return
        }
        props.onCommit?.()
      }}
    >
      <div ref={form} class="flex flex-col gap-6">
        {!listed && (
          <ImportMapper
            id={IMPORT_MAPPER_ID}
            header={preview?.columns ?? null}
            sample={sample}
            fields={fields}
            value={mapping}
            onChange={(key, column) => props.onMap?.(key, column)}
            preview={rows}
            rowCount={total}
            pending={props.checking}
          />
        )}
        {listed && !check && props.checking
          ? (
            <div class="flex flex-col gap-3">
              <p class="text-sm text-muted" data-e2e="import-checking">
                {t.t(`Import.checkingRows`)}
              </p>
              {/* Cards like the rows to come, without the skeleton's page header. */}
              <LoadingSkeleton rows={3} class="[&>:first-child]:hidden" />
            </div>
          )
          : (
            <div class="flex flex-wrap items-center gap-x-3 text-sm">
              <p class="text-muted" data-e2e="import-check">
                {check &&
                  t.t(`Import.checked`, {
                    valid: format.number(check.valid),
                    count: check.rowCount,
                  })}
              </p>
              {listed && check !== null && check.withErrors > 0 && (
                <a
                  href="#import-problems"
                  class="inline-flex min-h-11 items-center text-link underline sm:min-h-9"
                  data-e2e="import-see-problems"
                  onClick={(event) => {
                    event.preventDefault()
                    problems.current?.focus()
                  }}
                >
                  {t.t(`Import.seeProblems`, { count: check.withErrors })}
                </a>
              )}
            </div>
          )}
        {check?.reviews && (
          <ReviewRows
            {...props}
            check={check}
            reviews={check.reviews}
            offset={offset}
            keep={keep}
            disabled={committing || props.offline === true}
          />
        )}
        {(further.length > 0 || more > 0) && (
          <section
            aria-labelledby={listed ? `import-problems` : `import-further`}
            data-e2e="import-further"
          >
            <h3
              ref={problems}
              id={listed ? `import-problems` : `import-further`}
              tabIndex={listed ? -1 : undefined}
              class="text-base font-semibold text-foreground outline-none"
            >
              {listed ? t.t(`Import.problems`) : t.t(`Import.further`)}
            </h3>
            <RefusedRows
              caption={listed ? t.t(`Import.problems`) : t.t(`Import.further`)}
              words={words}
              rows={further}
              offset={offset}
              more={more}
            />
          </section>
        )}
        <ImportActionError error={props.error} />
        {noValid && (
          <div ref={noValidRef} tabIndex={-1} class="outline-none" data-e2e="import-no-valid">
            <Notice tone="danger" live={false}>
              {check?.valid !== 0
                ? t.t(`Import.allSkipped`)
                : listed
                ? t.t(`Import.noValidFixed`)
                : t.t(`Import.noValid`)}
            </Notice>
          </div>
        )}
        <ImportSaveRefusal {...props} />
        <div class="flex flex-col gap-2 sm:flex-row sm:justify-end">
          {cancel}
          <Button
            type="submit"
            class={IMPORT_WIDE_BUTTON}
            busy={committing}
            busyLabel={t.t(`Import.committing`)}
            disabled={props.offline || props.cancelling}
            data-e2e="import-submit"
          >
            {words.submit(check ? toSave(check, keep) : total)}
          </Button>
        </div>
      </div>
    </ScreenForm>
  )
}

/**
 * Rows the check refused, as Line and Problem, and "and N more" when the
 * check stopped listing them. Local here: a list of problems by line, beside the library's mapper.
 */
export function RefusedRows(
  { caption, words, rows, offset, more }: {
    caption: string
    words: ImportKindWords
    rows: readonly ImportRowErrors[]
    /** 1 when the file's first row names the columns, so line numbers count as a spreadsheet's. */
    offset: number
    /** How many refused rows the check did not list. */
    more: number
  },
): JSX.Element {
  const t = useAppText()
  return (
    <>
      {rows.length > 0 && (
        <Table
          // The library holds a table 300 px tall for a list; a few refused rows need no room.
          class="mt-3 min-h-0"
          caption={caption}
          captionClass="sr-only"
          headerSlot={
            <>
              <th scope="col" class="text-start">{t.t(`Import.line`)}</th>
              <th scope="col" class="text-start">{t.t(`Import.problem`)}</th>
            </>
          }
          bodyKeys={rows.map((row) => row.row)}
          bodySlots={rows.map((row) => (
            <>
              <th scope="row" class="text-start font-normal tabular-nums" data-e2e="import-line">
                {row.line ?? row.row + offset}
              </th>
              <td class="break-words" data-e2e="import-problem">
                {row.errors.map((error, index) => <p key={index}>{reasonText(t, words, error)}</p>)}
              </td>
            </>
          ))}
        />
      )}
      {more > 0 && (
        <p class="mt-2 text-sm text-muted" data-e2e="import-more">
          {t.t(`Import.more`, { count: more })}
        </p>
      )}
    </>
  )
}
