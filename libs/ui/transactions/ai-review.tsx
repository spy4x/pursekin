import type { JSX, RefObject } from "preact"
import { useEffect, useRef, useState } from "preact/hooks"
import { Button } from "@spy4x/preact-ui/button"
import { Card } from "@spy4x/preact-ui/card"
import { EmptyState } from "@spy4x/preact-ui/empty-state"
import { useFormat } from "@spy4x/preact-ui/format"
import { Rich } from "@spy4x/preact-ui/i18n"
import { Cluster, Section, Stack } from "@spy4x/preact-ui/layout"
import { Link } from "@spy4x/preact-ui/link"
import { LoadingSkeleton } from "@spy4x/preact-ui/loading-skeleton"
import { Notice, type NoticeTone } from "@spy4x/preact-ui/notice"
import { isolate } from "@spy4x/preact-ui/bdi"
import { endOfMonth } from "@spy4x/time/date"
import { periodLabel, periodOf, PeriodUnit } from "@spy4x/time/period"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type { HouseholdSettingsView } from "@domain/money"
import {
  type InsightFact,
  InsightFactKind,
  type InsightFilter,
  type InsightFinding,
} from "@domain/insights"
import { categoryLinkHref } from "../categories/category-widgets.tsx"
import { moneyText } from "./money-widgets.tsx"
import { useAppText } from "../shell/i18n.ts"

/**
 * The overview's AI review: a section of its own after the widgets, which asks the server for a
 * review on a press and shows each finding as the model's words over Pursekin's own figures, with
 * a link to the transactions behind them. Every figure comes from the finding's `fact`, never from
 * the model's text.
 */

/** The names of the provider presets the server knows; any other is "this server's AI service". */
const PROVIDER_NAMES: Readonly<Record<string, string>> = {
  openai: `OpenAI`,
  deepseek: `DeepSeek`,
  gemini: `Google Gemini`,
  ollama: `Ollama`,
}

/**
 * The provider's name for a sentence: a preset's brand, a custom host verbatim (isolated for bidi),
 * or "this server's AI service" when empty, with a capital when `start` puts it at the start of a
 * sentence.
 */
export function aiProviderName(
  t: Translator<string>,
  provider: string | null,
  start = false,
): string {
  const trimmed = provider?.trim() ?? ``
  if (trimmed === ``) {
    return t.t(start ? `AiReview.providerUnknownStart` : `AiReview.providerUnknown`)
  }
  if (Object.hasOwn(PROVIDER_NAMES, trimmed)) return isolate(PROVIDER_NAMES[trimmed])
  // LRI…PDI (not FSI) keeps IPv6 and numeric hosts like `[::1]:11434` left-to-right in RTL text.
  return `\u2066${trimmed}\u2069`
}

/**
 * Whether the overview draws the AI review: the group turned it on, the server has a provider, and
 * the person may read the group's entries. Anything else draws nothing, not even a reason.
 */
export function aiReviewShown(
  view: Pick<HouseholdSettingsView, `settings` | `aiAvailable`> | null,
  mayRead: boolean,
): boolean {
  return view !== null && view.settings.aiReview && view.aiAvailable && mayRead
}

/**
 * The transactions behind a finding: the group's list in the filter's category (none: every
 * category), from the first day of its first month to the last day of its last.
 */
export function findingHref(groupId: string, filter: InsightFilter): string {
  return categoryLinkHref(
    filter.categoryId,
    { from: `${filter.from}-01`, to: endOfMonth(`${filter.to}-01`) },
    groupId,
  )
}

/** Why a review did not come back: the server's refusal, no network, or anything else. */
export type AiReviewFailure =
  | `HOUSEHOLD_LIMIT`
  | `SERVER_LIMIT`
  | `AI_OFF`
  | `AI_UNAVAILABLE`
  | `PROVIDER_FAILED`
  | `OFFLINE`
  | `OTHER`

/** Where a group's review stands; no result at all means none was asked for yet. */
export type AiReviewResult =
  | { status: `loading` }
  | { status: `ready`; findings: readonly InsightFinding[]; at: Date }
  | { status: `failed`; failure: AiReviewFailure }

/** How a failure reads: its words, its tone, and what the person can do next. */
interface FailureView {
  title: string
  text: string
  tone: NoticeTone
  /** `retry` offers "Try again", `settings` the group's settings to those who may change them. */
  action: `retry` | `settings` | `none`
  /** The review's own button stays: only offline, where it waits for the connection. */
  keepsButton: boolean
}

/** Each failure's notice, as the spec's error table lists them. */
function failureView(t: Translator<string>, failure: AiReviewFailure, provider: string | null) {
  const views: Record<AiReviewFailure, FailureView> = {
    HOUSEHOLD_LIMIT: {
      title: t.t(`AiReview.householdLimitTitle`),
      text: t.t(`AiReview.householdLimitText`),
      tone: `warning`,
      action: `none`,
      keepsButton: false,
    },
    SERVER_LIMIT: {
      title: t.t(`AiReview.serverLimitTitle`),
      text: t.t(`AiReview.serverLimitText`),
      tone: `warning`,
      action: `none`,
      keepsButton: false,
    },
    AI_OFF: {
      title: t.t(`AiReview.aiOffTitle`),
      text: t.t(`AiReview.aiOffText`),
      tone: `info`,
      action: `settings`,
      keepsButton: false,
    },
    AI_UNAVAILABLE: {
      title: t.t(`AiReview.unavailableTitle`),
      text: t.t(`AiReview.unavailableText`),
      tone: `info`,
      action: `none`,
      keepsButton: false,
    },
    PROVIDER_FAILED: {
      title: t.t(`AiReview.providerFailedTitle`, {
        providerStart: aiProviderName(t, provider, true),
      }),
      text: t.t(`AiReview.providerFailedText`),
      tone: `danger`,
      action: `retry`,
      keepsButton: false,
    },
    OFFLINE: {
      title: t.t(`AiReview.offlineTitle`),
      // A review fails offline only after it was sent, so it may still count.
      text: t.t(`AiReview.failedText`),
      tone: `info`,
      action: `none`,
      keepsButton: true,
    },
    OTHER: {
      title: t.t(`AiReview.failedTitle`),
      text: t.t(`AiReview.failedText`),
      tone: `danger`,
      action: `retry`,
      keepsButton: false,
    },
  }
  return views[failure]
}

/** `November 2026`: a `YYYY-MM` month as the budgets card names it, kept in its own direction. */
function monthText(month: string, language: string): string {
  return isolate(periodLabel(periodOf(PeriodUnit.Month, `${month}-01`), language))
}

/** `28%` from basis points, without its sign: the sentence says above or below. */
function percentText(basisPoints: number, locale: string): string {
  const format = new Intl.NumberFormat(locale, { style: `percent`, maximumFractionDigits: 0 })
  return isolate(format.format(Math.abs(basisPoints) / 10_000))
}

/**
 * The finding's figures, one line each, built from the fact alone: amounts in the region format
 * `locale`, months in the page's language, category names isolated from the sentence around them.
 */
export function factLines(t: Translator<string>, fact: InsightFact, locale: string): string[] {
  const month = (value: string) => monthText(value, t.language)
  switch (fact.kind) {
    case InsightFactKind.CATEGORY_GROWTH: {
      const money = (amount: number) => moneyText(amount, fact.currency, locale)
      const key = fact.changeBasisPoints < 0
        ? `AiReview.factGrowthBelow`
        : `AiReview.factGrowthAbove`
      return [t.t(key, {
        category: isolate(fact.category.name),
        spending: money(fact.spending),
        month: month(fact.month),
        percent: percentText(fact.changeBasisPoints, locale),
        average: money(fact.average),
      })]
    }
    case InsightFactKind.BUDGET_OVERRUN: {
      const category = isolate(fact.category.name)
      const values = (row: BudgetOverrunRow) => ({
        month: month(row.month),
        spending: moneyText(row.spending, row.currency, locale),
        limit: moneyText(row.limit, row.currency, locale),
      })
      if (fact.months.length === 1) {
        return [t.t(`AiReview.factOverrunOne`, { category, ...values(fact.months[0]) })]
      }
      return [
        t.t(`AiReview.factOverrunMany`, { category, count: fact.months.length }),
        ...fact.months.map((row) => t.t(`AiReview.factOverrunMonth`, values(row))),
      ]
    }
    case InsightFactKind.RECURRING_CHARGE:
      return [t.t(`AiReview.factRecurring`, {
        category: isolate(fact.category.name),
        monthly: moneyText(fact.monthly, fact.currency, locale),
        yearly: moneyText(fact.yearly, fact.currency, locale),
      })]
    case InsightFactKind.SAVINGS_RATE: {
      const money = (amount: number) => moneyText(amount, fact.currency, locale)
      const lines = [
        fact.rateBasisPoints < 0
          ? t.t(`AiReview.factSavingsOver`, {
            over: money(fact.spending - fact.income),
            income: money(fact.income),
          })
          : t.t(`AiReview.factSavingsKept`, {
            percent: percentText(fact.rateBasisPoints, locale),
            income: money(fact.income),
            spending: money(fact.spending),
          }),
      ]
      const previous = fact.previous
      if (previous) {
        lines.push(
          previous.rateBasisPoints < 0
            ? t.t(`AiReview.factSavingsPreviousOver`, {
              over: money(previous.spending - previous.income),
            })
            : t.t(`AiReview.factSavingsPrevious`, {
              percent: percentText(previous.rateBasisPoints, locale),
            }),
        )
      }
      return lines
    }
  }
}

type BudgetOverrunRow = Extract<InsightFact, { kind: InsightFactKind.BUDGET_OVERRUN }>[`months`][
  number
]

/** The category a finding is about, or `null` when it covers every category. */
function categoryOf(fact: InsightFact): string | null {
  return fact.kind === InsightFactKind.SAVINGS_RATE ? null : fact.category.name
}

/** What the one live region says for a result. */
function announcement(
  t: Translator<string>,
  result: AiReviewResult | null,
  provider: string | null,
): string {
  if (result === null) return ``
  if (result.status === `loading`) return t.t(`AiReview.loading`)
  if (result.status === `failed`) return failureView(t, result.failure, provider).title
  const count = result.findings.length
  return count === 0 ? t.t(`AiReview.readyNone`) : t.t(`AiReview.readyCount`, { count })
}

/** How long the review waits before it draws the skeleton, so a fast answer never flashes one. */
export const SKELETON_DELAY_MS = 300

export interface AiReviewSectionProps {
  groupId: string
  /** The server's provider preset (`deepseek`…) or custom host, or `null`. */
  provider: string | null
  /** The group's review: `null` before one was asked for. */
  result: AiReviewResult | null
  /** The browser has no network: a review cannot be asked for. */
  offline: boolean
  /** The group's settings, for a person who may turn the review on; `null` for anyone else. */
  settingsHref: string | null
  /** Asks for a review; the app's store owns the request. */
  onRequest: () => void
  navigate?: (href: string) => void
}

/**
 * "AI review" at the end of the overview: the button with what a review costs, then the wait, the
 * findings, "nothing to point out" or what went wrong. One polite live region says each outcome.
 * When the answer comes while focus is still on the button, focus moves to "What the review found"
 * (or to "Nothing to point out", or to the failure's own action); otherwise it stays where the
 * person took it.
 */
export function AiReviewSection(props: AiReviewSectionProps): JSX.Element {
  const { result, provider, offline } = props
  const t = useAppText()
  const format = useFormat()
  const button = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const notice = useRef<HTMLDivElement>(null)
  const empty = useRef<HTMLDivElement>(null)
  const retry = useRef<HTMLButtonElement>(null)
  const status = result?.status ?? null
  const loading = status === `loading`
  const failure = result?.status === `failed` ? failureView(t, result.failure, provider) : null
  const showsButton = failure === null || failure.keepsButton
  const failedOffline = result?.status === `failed` && result.failure === `OFFLINE`

  // Read before this render commits: the state it draws may take away the focused button.
  const wasOnButton = useRef(false)
  const active = (button.current ?? retry.current)?.ownerDocument.activeElement ?? null
  wasOnButton.current = active !== null && (active === button.current || active === retry.current)
  const [skeleton, setSkeleton] = useState(false)
  useEffect(() => {
    if (!loading) return setSkeleton(false)
    const timer = setTimeout(() => setSkeleton(true), SKELETON_DELAY_MS)
    return () => clearTimeout(timer)
  }, [loading])
  const previous = useRef(status)
  useEffect(() => {
    const before = previous.current
    previous.current = status
    if (before === status || !wasOnButton.current) return
    if (status === `loading`) button.current?.focus()
    else if (status === `ready`) (heading.current ?? empty.current)?.focus()
    else if (status === `failed`) {
      // Offline the button is disabled, and a disabled button takes no focus.
      const again = offline ? null : button.current
      ;(retry.current ?? again ?? notice.current)?.focus()
    }
  }, [status])

  const press = () => props.onRequest()
  const providerStart = aiProviderName(t, provider, true)
  return (
    <Section title={t.t(`AiReview.title`)} data-e2e="ai-review">
      <p class="sr-only" aria-live="polite" data-e2e="ai-review-live">
        {announcement(t, result, provider)}
      </p>
      {result?.status === `ready`
        ? result.findings.length > 0 && (
          <Stack gap="xs">
            <h3
              ref={heading}
              tabIndex={-1}
              class="pc-h3 focus:outline-none"
              data-e2e="ai-review-found"
            >
              {t.t(`AiReview.findingsTitle`)}
            </h3>
            <p class="text-sm text-muted wrap-anywhere">
              {t.t(`AiReview.findingsNote`, { provider: aiProviderName(t, provider) })}
            </p>
          </Stack>
        )
        : !loading && (
          <p class="text-muted wrap-anywhere">{t.t(`AiReview.intro`, { providerStart })}</p>
        )}
      {showsButton && (
        <Cluster gap="sm" class="items-center">
          {result?.status === `ready` && (
            <p class="text-sm text-muted tabular-nums" data-e2e="ai-review-at">
              {t.t(`AiReview.reviewedAt`, { time: format.time(result.at) })}
            </p>
          )}
          <Button
            ref={button}
            type="button"
            variant={result?.status === `ready` ? `ghost` : `secondary`}
            class={result?.status === `ready` ? `min-h-11 sm:min-h-9` : `min-h-11 w-full sm:w-auto`}
            busy={loading}
            busyLabel={t.t(`AiReview.loading`)}
            disabled={offline && !loading}
            aria-describedby={offline && !loading
              ? (failedOffline ? `ai-review-failure` : `ai-review-offline`)
              : undefined}
            onClick={press}
            data-e2e="ai-review-request"
          >
            {result?.status === `ready` ? t.t(`AiReview.again`) : t.t(`AiReview.button`)}
          </Button>
          {(status === null || failedOffline) && (
            <p class="text-sm text-muted">{t.t(`AiReview.note`)}</p>
          )}
        </Cluster>
      )}
      {offline && !loading && !failedOffline && showsButton && (
        <p id="ai-review-offline" class="text-sm text-muted" data-e2e="ai-review-offline">
          {t.t(`AiReview.offline`)}
        </p>
      )}
      {loading && (
        <>
          <p class="text-sm text-muted" data-e2e="ai-review-waiting">
            {t.t(`AiReview.loadingText`)}
          </p>
          {skeleton && <LoadingSkeleton rows={3} />}
        </>
      )}
      {result?.status === `ready` && (
        <Findings {...props} findings={result.findings} emptyRef={empty} />
      )}
      {failure && (
        <div ref={notice} tabIndex={-1} class="focus:outline-none">
          <Notice
            id="ai-review-failure"
            tone={failure.tone}
            title={failure.title}
            live={false}
            class="wrap-anywhere"
            data-e2e="ai-review-failure"
            action={failure.action === `retry`
              ? (
                <Button
                  ref={retry}
                  type="button"
                  variant="secondary"
                  size="sm"
                  class="min-h-11 sm:min-h-9"
                  onClick={press}
                  data-e2e="ai-review-retry"
                >
                  {t.t(`AiReview.retry`)}
                </Button>
              )
              : failure.action === `settings` && props.settingsHref !== null
              ? (
                <Button
                  href={props.settingsHref}
                  navigate={props.navigate}
                  variant="secondary"
                  size="sm"
                  class="min-h-11 sm:min-h-9"
                  data-e2e="ai-review-settings"
                >
                  {t.t(`AiReview.openSettings`)}
                </Button>
              )
              : undefined}
          >
            {failure.text}
          </Notice>
        </div>
      )}
    </Section>
  )
}

/** The findings in one card, most important first, or "Nothing to point out". */
function Findings(
  props: AiReviewSectionProps & {
    findings: readonly InsightFinding[]
    emptyRef: RefObject<HTMLDivElement>
  },
): JSX.Element {
  const t = useAppText()
  const format = useFormat()
  const hidden = (text: string) => <span class="sr-only">{text}</span>
  if (props.findings.length === 0) {
    return (
      <div ref={props.emptyRef} tabIndex={-1} class="focus:outline-none">
        <Card data-e2e="ai-review-empty">
          <EmptyState
            inset
            title={t.t(`AiReview.emptyTitle`)}
            description={t.t(`AiReview.emptyText`)}
          />
        </Card>
      </div>
    )
  }
  return (
    <Card>
      <ol class="divide-y divide-subtle" data-e2e="ai-review-findings">
        {props.findings.map((finding) => {
          const { fact } = finding
          const category = categoryOf(fact)
          const range = {
            from: monthText(fact.filter.from, t.language),
            to: monthText(fact.filter.to, t.language),
          }
          return (
            <li key={finding.factId} class="px-4 py-3 sm:px-6" data-e2e="ai-review-finding">
              <Stack gap="xs">
                <h3 class="font-medium" dir="auto">{finding.title}</h3>
                <p dir="auto">{finding.text}</p>
                <div class="text-sm text-muted tabular-nums" data-e2e="ai-review-fact">
                  {factLines(t, fact, format.locale).map((line, index) => (
                    <p key={index}>{line}</p>
                  ))}
                </div>
                <Link
                  href={findingHref(props.groupId, fact.filter)}
                  navigate={props.navigate}
                  class={`pc-link inline-flex min-h-11 items-center self-start text-sm sm:min-h-9`}
                  data-e2e="ai-review-link"
                >
                  <Rich
                    parts={category === null
                      ? t.parts(`AiReview.linkAll`, range)
                      : t.parts(`AiReview.link`, { ...range, category: isolate(category) })}
                    tags={{ hidden }}
                  />
                </Link>
              </Stack>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
