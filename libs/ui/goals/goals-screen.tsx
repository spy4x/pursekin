import type { ComponentChildren, JSX } from "preact"
import { Badge } from "@spy4x/preact-ui/badge"
import { isolate } from "@spy4x/preact-ui/bdi"
import { Button } from "@spy4x/preact-ui/button"
import { ErrorState } from "@spy4x/preact-ui/error-state"
import { useFormat } from "@spy4x/preact-ui/format"
import { Stack } from "@spy4x/preact-ui/layout"
import { Link } from "@spy4x/preact-ui/link"
import { PageAction, PageHeader } from "@spy4x/preact-ui/page-header"
import { Progress } from "@spy4x/preact-ui/progress"
import { IconPlus } from "@spy4x/preact-icons"
import { dayLabel } from "@spy4x/time/locale"
import { ListCard, ListEmpty, NoGroup, type NotesGroup } from "../notes/notes-screen.tsx"
import { goalAmount, goalProgress, type GoalRow } from "./goal-parts.ts"
import { GOAL_PATHS, type Navigate } from "../shell/progressive.tsx"
import { useAppText } from "../shell/i18n.ts"
import { type Message, messageText } from "../shell/message.ts"

export interface GoalsScreenProps {
  /** `null` while the group is not known yet (loading), or when the person is not a member. */
  group: NotesGroup | null
  goals: readonly GoalRow[]
  loading: boolean
  /** A failed read. */
  listError: Message | null
  navigate?: Navigate
  /** Drawn right under the page header, in every state of the page: the app's offline status. */
  intro?: ComponentChildren
}

/**
 * A household's savings goals at `/goals`: each goal with what is saved, what is left, the date
 * it should be reached by, and a bar of its progress. "New goal" and each goal's name lead to the
 * editor; a viewer reads the list with no action.
 */
export function GoalsScreen(props: GoalsScreenProps): JSX.Element {
  const { group, navigate } = props
  const t = useAppText()
  if (!group) {
    return (
      <Stack gap="xl">
        <PageHeader title={t.t(`Goals.title`)} />
        {props.intro}
        <NoGroup loading={props.loading} navigate={navigate} />
      </Stack>
    )
  }
  const canWrite = group.canWrite
  return (
    <Stack gap="xl">
      <PageHeader
        title={t.t(`Goals.title`)}
        subtitle={group.name}
        subtitleDataE2E="goals-group"
        action={canWrite && (
          <PageAction
            label={t.t(`Goals.new`)}
            Icon={IconPlus}
            href={GOAL_PATHS.new}
            navigate={navigate}
            dataE2E="goals-new"
          />
        )}
      />
      {props.intro}
      <Stack>
        {!canWrite && (
          <p class="text-sm text-muted" data-e2e="goals-read-only">{t.t(`Goals.readOnly`)}</p>
        )}
        <ErrorState message={messageText(t, props.listError)} />
        {props.goals.length === 0
          ? (
            <div data-e2e="goals-empty">
              <ListEmpty
                title={props.loading ? t.t(`Goals.loading`) : t.t(`Goals.empty`)}
                description={props.loading || !canWrite ? undefined : t.t(`Goals.emptyHint`)}
                action={!props.loading && canWrite && (
                  <Button
                    href={GOAL_PATHS.new}
                    navigate={navigate}
                    class="min-h-11 sm:min-h-9"
                    data-e2e="goals-new-empty"
                  >
                    {t.t(`Goals.new`)}
                  </Button>
                )}
              />
            </div>
          )
          : (
            <ListCard dataE2E="goals-list">
              {props.goals.map((goal) => (
                <GoalItem key={goal.id} goal={goal} canWrite={canWrite} navigate={navigate} />
              ))}
            </ListCard>
          )}
      </Stack>
    </Stack>
  )
}

/**
 * One goal: its name (a link to the editor for an editor) and its percent, then what is saved and
 * left and the date, then the bar, which a screen reader hears as the goal's name and percent.
 */
function GoalItem(
  { goal, canWrite, navigate }: { goal: GoalRow; canWrite: boolean; navigate?: Navigate },
): JSX.Element {
  const t = useAppText()
  const { locale } = useFormat()
  const { percent, reached, left } = goalProgress(goal.savedAmount, goal.targetAmount)
  const percentText = new Intl.NumberFormat(locale, { style: `percent` }).format(percent / 100)
  const saved = goalAmount(goal.savedAmount, goal.currency, locale)
  const meta = [
    reached
      ? t.t(`Goals.savedOnly`, { saved })
      : t.t(`Goals.savedLeft`, { saved, left: goalAmount(left, goal.currency, locale) }),
    goal.targetDate && t.t(`Goals.by`, { date: isolate(dayLabel(goal.targetDate, locale)) }),
  ].filter(Boolean).join(` · `)
  const name = <bdi>{goal.name}</bdi>
  return (
    <li class="flex min-h-14 flex-col gap-2 px-4 py-3 sm:px-6" data-e2e={`goal-${goal.id}`}>
      <div class="flex items-start gap-3">
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          {canWrite
            ? (
              <Link
                href={GOAL_PATHS.goal(goal.id)}
                navigate={navigate}
                class="min-w-0 line-clamp-2 break-words rounded-sm font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus"
                data-e2e="goal-name"
              >
                {name}
              </Link>
            )
            : (
              <span class="min-w-0 line-clamp-2 break-words font-medium" data-e2e="goal-name">
                {name}
              </span>
            )}
          <span class="text-sm text-muted" data-e2e="goal-meta">{meta}</span>
          {reached && (
            <span class="self-start" data-e2e="goal-reached">
              <Badge tone="success">{t.t(`Goals.reached`)}</Badge>
            </span>
          )}
        </div>
        <span class="shrink-0 font-medium tabular-nums" data-e2e="goal-percent">
          {percentText}
        </span>
      </div>
      <Progress
        value={percent}
        showValue={false}
        tone={reached ? `success` : `primary`}
        ariaLabel={t.t(`Goals.progressLabel`, { name: isolate(goal.name), percent: percentText })}
      />
    </li>
  )
}
