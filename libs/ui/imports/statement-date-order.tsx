/**
 * The bank statement kind's answer to {@link PICK_QIF_DATE_ORDER} (`docs/imports.md`, "The bank
 * statement kind"): when a QIF file's dates fit more than one order, the person picks the order
 * their bank uses from one sample date rendered each way.
 *
 * @module
 */
import type { JSX } from "preact"
import { type } from "arktype"
import { useFormat } from "@spy4x/preact-ui/format"
import { RadioGroup } from "@spy4x/preact-ui/radio"
import { DATE_PATTERNS, type DatePattern } from "@spy4x/time/date"
import {
  PICK_QIF_DATE_ORDER,
  type QifDateOrderQuestion,
  qifDateOrderQuestionSchema,
} from "@domain/transactions"
import { useAppText } from "../shell/i18n.ts"
import type { ImportOptions } from "./import-kinds.ts"

/** The upload's options the answer keeps, since it replaces the stored options. */
const UPLOAD_KEYS = [`accountId`, `expenseCategoryId`, `incomeCategoryId`] as const

/** The question's payload, `null` when it is not one the page can draw. */
export function qifDateOrderQuestionOf(
  reason: string,
  payload: unknown,
): QifDateOrderQuestion | null {
  if (reason !== PICK_QIF_DATE_ORDER) return null
  const question = qifDateOrderQuestionSchema(payload)
  return question instanceof type.errors ? null : question
}

/**
 * The answer before the person touched it: keeps the upload's account and categories from `saved`,
 * with no `datePattern` chosen so "Read again" stays disabled until one is picked.
 */
export function qifDateOrderInitial(saved: unknown): ImportOptions {
  const value: ImportOptions = {}
  const stored = typeof saved === `object` && saved !== null ? saved as Record<string, unknown> : {}
  for (const key of UPLOAD_KEYS) {
    if (typeof stored[key] === `string`) value[key] = stored[key]
  }
  return value
}

/** Whether the answer has a valid date pattern and can be sent. */
export function qifDateOrderReady(value: ImportOptions): boolean {
  return typeof value.datePattern === `string` &&
    DATE_PATTERNS.includes(value.datePattern as DatePattern)
}

/** Orders candidates by {@link DATE_PATTERNS}, appending unknown patterns in payload order. */
function orderedCandidates(
  candidates: readonly QifDateOrderQuestion[`candidates`][number][],
): QifDateOrderQuestion[`candidates`][number][] {
  const rank = new Map<string, number>(DATE_PATTERNS.map((pattern, index) => [pattern, index]))
  const known: QifDateOrderQuestion[`candidates`][number][] = []
  const unknown: QifDateOrderQuestion[`candidates`][number][] = []
  for (const candidate of candidates) {
    if (rank.has(candidate.pattern)) known.push(candidate)
    else unknown.push(candidate)
  }
  known.sort((a, b) => rank.get(a.pattern)! - rank.get(b.pattern)!)
  return [...known, ...unknown]
}

/** The translated label for the leading component of a date pattern, or `""` if unknown. */
function orderLabel(t: ReturnType<typeof useAppText>, pattern: string): string {
  if (pattern.startsWith(`DD`)) return t.t(`ImportStatement.qifOrderDayFirst`)
  if (pattern.startsWith(`MM`)) return t.t(`ImportStatement.qifOrderMonthFirst`)
  if (pattern.startsWith(`YY`)) return t.t(`ImportStatement.qifOrderYearFirst`)
  return ``
}

export interface QifDateOrderStepProps {
  question: QifDateOrderQuestion
  value: ImportOptions
  onChange(value: ImportOptions): void
  disabled: boolean
}

/** Radio choice asking which date the sample `D` line represents in the uploaded QIF file. */
export function QifDateOrderStep({
  question,
  value,
  onChange,
  disabled,
}: QifDateOrderStepProps): JSX.Element {
  const t = useAppText()
  const utc = useFormat().utc()
  const options = orderedCandidates(question.candidates).map((candidate) => {
    const label = orderLabel(t, candidate.pattern)
    return {
      value: candidate.pattern,
      label: (
        <span class="flex min-w-0 flex-col">
          <bdi class="font-medium text-foreground">{utc.date(`${candidate.date}T00:00:00Z`)}</bdi>
          <span class="text-sm font-normal text-muted">
            {label ? `${label} · ` : ``}
            <bdi dir="ltr" class="font-mono tabular-nums">{candidate.pattern}</bdi>
          </span>
        </span>
      ),
    }
  })

  return (
    <RadioGroup
      id="statement-date-order"
      name="datePattern"
      legend={t.t(`ImportStatement.qifDateOrderLegend`, {
        sample: `\u2066${question.sample}\u2069`,
      })}
      options={options}
      value={value.datePattern ?? null}
      onChange={(datePattern) => onChange({ ...value, datePattern })}
      required
      disabled={disabled}
      class="max-w-lg"
      data-e2e="statement-date-order"
    />
  )
}
