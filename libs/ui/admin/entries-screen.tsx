import type { JSX } from "preact"
import { Kpi, KpiGrid } from "@spy4x/preact-charts/kpi"
import { LineChart } from "@spy4x/preact-charts/line-chart"
import { Button } from "@spy4x/preact-ui/button"
import { Card, CardBody, CardHeader } from "@spy4x/preact-ui/card"
import { EmptyState } from "@spy4x/preact-ui/empty-state"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { useFormat } from "@spy4x/preact-ui/format"
import { Stack } from "@spy4x/preact-ui/layout"
import { Link } from "@spy4x/preact-ui/link"
import { LoadingSkeleton } from "@spy4x/preact-ui/loading-skeleton"
import { PageHeader } from "@spy4x/preact-ui/page-header"
import { periodLabel, periodOf, PeriodUnit } from "@spy4x/time/period"
import type { AdminBotDay, AdminEntriesOverview } from "@domain/transactions"
import { COUNT_AXIS_STEPS, countAxisTop } from "./dashboard-screen.tsx"
import { ADMIN_GROUP_PATHS } from "./groups-list.tsx"
import type { Navigate } from "../shell/progressive.tsx"
import { useAdminText } from "../shell/i18n.ts"

/** The entries module's page in the admin app. */
export const ADMIN_ENTRIES_PATH = `/entries`

export interface AdminEntriesScreenProps {
  /** The counts, or `null` while they load or when they could not be read. */
  overview: AdminEntriesOverview | null
  /** Why the counts could not be read, or `null`. */
  error: string | null
  onRetry: () => void
  navigate?: Navigate
}

/**
 * How households use the ledger: how many entries, per month and per household, how many have a
 * tag, how many are split, the latest entry day, and how many entries the Telegram bot saved each
 * day. Counts and dates only: never an amount, a currency, a memo or a tag's name, since they say
 * what a household spends and on what.
 */
export function AdminEntriesScreen(props: AdminEntriesScreenProps): JSX.Element {
  const t = useAdminText()
  const { overview, error } = props
  return (
    <Stack>
      {/* The intro wraps in its own paragraph: the library's subtitle truncates on a phone. */}
      <div class="flex min-w-0 flex-col gap-1">
        <PageHeader title={t.t(`AdminEntries.title`)} titleDataE2E="admin-entries-title" />
        <p dir="auto" class="text-sm text-muted break-words" data-e2e="admin-entries-intro">
          {t.t(`AdminEntries.subtitle`)}
        </p>
      </div>
      {overview === null
        ? error
          ? (
            <div class="flex flex-col items-center gap-3">
              <ErrorState message={error} dataE2E="admin-entries-error" />
              <Button variant="secondary" class="max-sm:min-h-11" onClick={props.onRetry}>
                {t.t(`AdminEntries.retry`)}
              </Button>
            </div>
          )
          : (
            <div
              role="status"
              aria-label={t.t(`AdminEntries.loading`)}
              data-e2e="admin-entries-loading"
            >
              <LoadingSkeleton rows={6} />
            </div>
          )
        : overview.entries === 0
        ? (
          <div data-e2e="admin-entries-empty">
            <EmptyState
              title={t.t(`AdminEntries.none`)}
              description={t.t(`AdminEntries.noneHint`)}
              headingLevel={2}
            />
          </div>
        )
        : <Body overview={overview} navigate={props.navigate} />}
    </Stack>
  )
}

/**
 * Entries saved through the Telegram bot per UTC day, as a line over the last days with their
 * total in the header, or a short note when the bot saved none in those days.
 */
function BotDays({ days }: { days: readonly AdminBotDay[] }): JSX.Element {
  const t = useAdminText()
  const format = useFormat()
  // The server counts each UTC day, so its label is that UTC day, in the operator's format.
  const utc = format.utc()
  const title = t.t(`AdminEntries.byBotDay`)
  const total = days.reduce((sum, day) => sum + day.entries, 0)
  return (
    <Card data-e2e="admin-entries-bot">
      <CardHeader
        title={title}
        headingLevel={2}
        action={total > 0 && (
          <span class="text-sm text-muted tabular-nums">
            {t.t(`AdminEntries.entryCount`, { count: total })}
          </span>
        )}
      />
      <CardBody>
        {total === 0
          ? (
            <div data-e2e="admin-entries-bot-empty">
              <EmptyState
                title={t.t(`AdminEntries.botNone`)}
                description={t.t(`AdminEntries.botNoneHint`)}
                headingLevel={3}
              />
            </div>
          )
          : (
            <LineChart
              series={[{
                name: t.t(`AdminEntries.entries`),
                points: days.map((day) => ({ x: day.day, y: day.entries })),
              }]}
              height={200}
              yDomain={[0, countAxisTop(days.map((day) => day.entries))]}
              yTicks={COUNT_AXIS_STEPS}
              xFormat={(x) => utc.dayMonth(typeof x === `string` ? `${x}T00:00:00Z` : x)}
              valueFormat={(value) => format.number(value)}
              ariaLabel={title}
            />
          )}
      </CardBody>
    </Card>
  )
}

function Body(
  { overview, navigate }: { overview: AdminEntriesOverview; navigate?: Navigate },
): JSX.Element {
  const t = useAdminText()
  const format = useFormat()
  const utc = format.utc()
  const months = overview.months.map((row) => ({
    ...row,
    long: periodLabel(periodOf(PeriodUnit.Month, `${row.month}-01`), format.locale),
    short: utc.month(`${row.month}-01`),
  }))
  return (
    <>
      <section aria-label={t.t(`AdminEntries.keyNumbers`)} data-e2e="admin-entries-stats">
        <KpiGrid minWidth="11rem">
          <Kpi
            label={t.t(`AdminEntries.entries`)}
            value={format.number(overview.entries)}
            tone="accent"
          />
          <Kpi
            label={t.t(`AdminEntries.households`)}
            value={format.number(overview.households)}
            sub={t.t(`AdminEntries.householdsHint`)}
            tone="neutral"
          />
          <Kpi
            label={t.t(`AdminEntries.taggedEntries`)}
            value={format.number(overview.taggedEntries)}
            sub={t.t(`AdminEntries.taggedEntriesHint`)}
            tone="neutral"
          />
          <Kpi
            label={t.t(`AdminEntries.splitEntries`)}
            value={format.number(overview.splitEntries)}
            sub={t.t(`AdminEntries.splitEntriesHint`)}
            tone="neutral"
          />
          <Kpi
            label={t.t(`AdminEntries.lastEntry`)}
            value={overview.lastEntryDate ? utc.date(overview.lastEntryDate) : `-`}
            sub={t.t(`AdminEntries.lastEntryHint`)}
            tone="neutral"
          />
        </KpiGrid>
      </section>
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div class="flex min-w-0 flex-col gap-4">
          <Card data-e2e="admin-entries-months">
            <CardHeader title={t.t(`AdminEntries.byMonth`)} headingLevel={2} />
            <CardBody>
              <dl class="flex flex-col divide-y divide-subtle">
                {months.map((row) => (
                  <div
                    key={row.month}
                    class="flex min-h-10 flex-wrap items-center justify-between gap-x-3 py-2"
                  >
                    <dt class="text-sm">{row.long}</dt>
                    <dd class="flex flex-col items-end text-sm tabular-nums">
                      <span class="font-medium">
                        {t.t(`AdminEntries.entryCount`, { count: row.entries })}
                      </span>
                      <span class="text-xs text-muted">
                        {t.t(`AdminEntries.householdCount`, { count: row.households })}
                      </span>
                      <span class="text-xs text-muted" data-e2e="admin-entries-month-split">
                        {t.t(`AdminEntries.splitCount`, { count: row.splitEntries })}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>
          <BotDays days={overview.botDays} />
        </div>
        <Card data-e2e="admin-entries-households">
          <CardHeader title={t.t(`AdminEntries.topHouseholds`)} headingLevel={2} />
          <CardBody>
            <ul class="flex flex-col divide-y divide-subtle">
              {overview.topHouseholds.map((household) => (
                <li
                  key={household.groupId}
                  class="flex flex-col gap-2 py-3"
                  data-e2e="admin-entries-household"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <Link
                      href={ADMIN_GROUP_PATHS.group(household.groupId)}
                      navigate={navigate}
                      class="inline-flex min-h-11 min-w-11 items-center font-medium sm:min-h-9"
                    >
                      <bdi class="min-w-0 line-clamp-2 break-words">{household.groupName}</bdi>
                    </Link>
                    <span class="ms-auto shrink-0 text-sm tabular-nums">
                      {t.t(`AdminEntries.entryCount`, { count: household.entries })}
                    </span>
                  </div>
                  <ol
                    class="grid grid-cols-6 gap-1"
                    aria-label={t.t(`AdminEntries.perMonth`)}
                  >
                    {household.months.map((count, index) => (
                      <li
                        key={months[index].month}
                        class={`flex flex-col items-center rounded-md py-1 ${
                          count ? `bg-selected-soft` : `border border-subtle`
                        }`}
                      >
                        <span aria-hidden="true" class={`text-xs ${count ? `` : `text-muted`}`}>
                          {months[index].short}
                        </span>
                        <span
                          aria-hidden="true"
                          class={`text-sm tabular-nums ${count ? `font-medium` : `text-muted`}`}
                        >
                          {format.number(count)}
                        </span>
                        <span class="sr-only">
                          {t.t(`AdminEntries.monthCount`, {
                            month: months[index].long,
                            count,
                          })}
                        </span>
                      </li>
                    ))}
                  </ol>
                  <p class="flex flex-wrap gap-x-3 text-xs text-muted">
                    <span>
                      {t.t(`AdminEntries.householdLastEntry`, {
                        date: utc.date(household.lastEntryDate),
                      })}
                    </span>
                    {household.taggedEntries > 0 && (
                      <span data-e2e="admin-entries-household-tagged">
                        {t.t(`AdminEntries.taggedCount`, { count: household.taggedEntries })}
                      </span>
                    )}
                    <span data-e2e="admin-entries-household-split">
                      {t.t(`AdminEntries.splitCount`, { count: household.splitEntries })}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </>
  )
}
