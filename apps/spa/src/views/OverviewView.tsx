import { signal } from "@preact/signals"
import { useEffect, useMemo, useRef, useState } from "preact/hooks"
import { useLocation, useSearch } from "wouter-preact"
import { LoadingSpinner } from "@spy4x/preact-ui/loading-spinner"
import { type LayoutEntry, mergeLayout, setLayoutHidden } from "@spy4x/preact-ui/layout-customiser"
import { rangeForPreset } from "@spy4x/preact-ui/date-range"
import { rangeFromSearch, rangeToSearch } from "@spy4x/preact-ui/date-range-search"
import { createOnlineStatus } from "@spy4x/preact-signals/online"
import {
  canRead,
  canRename,
  canWrite,
  type CountWidgetResult,
  type GroupRole,
  groupTimeZone,
} from "@domain/groups"
import { needsFirstPlan } from "@domain/billing"
import { NOTE_WIDGET_IDS } from "@domain/notes"
import { MONEY_WIDGET_IDS } from "@domain/transactions"
import { BUDGET_WIDGET_IDS } from "@domain/budgets"
import {
  OVERVIEW_DEFAULT_PRESET,
  OVERVIEW_PRESETS,
  OverviewScreen,
} from "@ui/overview/overview-screen.tsx"
import { OVERVIEW_VIEWS, overviewWidgets } from "@ui/overview/overview-widgets.ts"
import { GROUP_PATHS, OVERVIEW_PATHS, SCREEN_PATHS } from "@ui/shell/progressive.tsx"
import { useAppText } from "@ui/shell/i18n.ts"
import { AiReviewSection, aiReviewShown } from "@ui/transactions/ai-review.tsx"
import { singleKeys } from "@platform/shortcuts.ts"
import { type AiReviewStore, aiReviewStore } from "../state/ai-review.ts"
import { viewOnlyRefusal } from "../i18n.ts"
import { billingStore } from "../state/billing.ts"
import { type HouseholdSettingsStore, householdSettingsStore } from "../state/household-settings.ts"
import { languages } from "../i18n.ts"
import { groupsStore } from "../state/groups.ts"
import { isGuestSession } from "../state/guest.ts"
import { overviewStore } from "../state/overview.ts"
import { preferencesState } from "../state/preferences.ts"
import { selectionStore } from "../state/selection.ts"
import { toasts } from "../state/toasts.ts"
import { onboardingStore } from "../state/onboarding.ts"
import { notesOn } from "../modules.ts"
import { sellingOn } from "../native-app.ts"
import { asksForFirstPlan } from "./HomeView.tsx"
import { OnboardingView } from "./OnboardingView.tsx"

/** The page's own keys, `d` and `c`, while the overview is open; `null` on every other page. */
export const overviewPageActions = signal<{ openRange(): void; openCustomise(): void } | null>(
  null,
)

/** The `data-e2e` of the range picker's button, which `d` presses. */
const RANGE_E2E = "overview-range"

/** The widgets of the household's own figures: its money and its budgets. */
const MONEY_IDS: ReadonlySet<string> = new Set([
  ...Object.values(MONEY_WIDGET_IDS),
  ...Object.values(BUDGET_WIDGET_IDS),
])

/** The message under the Customise list when a change did not reach the server, by its key. */
const SAVE_FAILED = `OverviewView.saveFailed`

/** The Undo message on screen, by its toast id. Kept here because the view is redrawn per group. */
let undoToast: string | null = null

/** How many hides and resets were started, so that only the newest one shows its Undo message. */
let changes = 0

function clearUndo(): void {
  if (undoToast) toasts.remove(undoToast)
  undoToast = null
}

/**
 * `/overview`: the selected group's overview, once the selection is known. The groups often arrive
 * before the selection does, so only a selection read as none sends the person to the groups page.
 */
export function OverviewRedirect() {
  const [, navigate] = useLocation()
  const selected = selectionStore.groupId.value
  const waiting = groupsStore.loading.value || !selectionStore.known.value
  const t = useAppText()
  useEffect(() => {
    if (selected !== null) navigate(OVERVIEW_PATHS.group(selected), { replace: true })
    else if (!waiting) navigate(SCREEN_PATHS.groups, { replace: true })
  }, [selected, waiting])
  return <LoadingSpinner size="lg" label={t.t(`OverviewView.opening`)} class="min-h-[50vh]" />
}

/**
 * Wires `/overview/:groupId` to the overview store, the person's preferences (where the layout is
 * kept) and the address (where the range is kept). A person who is not a member sees "This group
 * does not exist." without a request, as on the other group pages. With the notes off it is where a
 * new account lands, so it draws the first steps under its header; `onboarding` is their store,
 * which tests replace.
 */
export function OverviewView(
  { groupId, onboarding = onboardingStore, household = householdSettingsStore }: {
    groupId: string
    onboarding?: typeof onboardingStore
    /** The group's settings, which say whether the AI review is on; tests pass their own. */
    household?: HouseholdSettingsStore
  },
) {
  const [location, navigate] = useLocation()
  const search = useSearch()
  const membership = groupsStore.groups.value.find((group) => group.id === groupId)
  const format = preferencesState.format.value
  // Days are cut in the group's zone, the same for every member. A list stored before
  // groups had a zone falls back to the person's own until the server's answer arrives.
  const timeZone = membership ? groupTimeZone(membership, format.timeZone) : format.timeZone
  const [customising, setCustomising] = useState(false)
  const [layoutError, setLayoutError] = useState<string | null>(null)
  /** The sentence of the last failed layout save, for its toast. */
  const saveFailure = useRef("")
  const t = useAppText()
  // One clock per range read: a render a minute later must not move "Last 30 days" under the page.
  const now = useMemo(() => new Date(), [search, timeZone])
  const choice = rangeFromSearch(new URLSearchParams(search), {
    now,
    timeZone,
    defaultPreset: OVERVIEW_DEFAULT_PRESET,
    presets: OVERVIEW_PRESETS.map((option) => option.preset),
  })

  // With the notes off their widgets are not registered (`overviewWidgets`): none is asked for.
  const available = membership
    ? overviewWidgets(notesOn()).filter((widget) => widget.canView(membership.role))
    : []
  // With no widget at all the page has no range, no Customise and so no keys of its own.
  const hasWidgets = available.length > 0
  const layout = mergeLayout(
    preferencesState.value.value.overview,
    available.map((widget) => widget.id),
  )
  const shown = layout.flatMap((entry) =>
    entry.hidden ? [] : available.filter((widget) => widget.id === entry.id)
  )
  const shownKey = shown.map((widget) => widget.id).join(",")

  useEffect(() => {
    if (!membership) return
    overviewStore.open({ groupId, range: choice.range, timeZone }, shown)
  }, [groupId, membership?.role, choice.range.from, choice.range.to, timeZone, shownKey])
  // While the page is closed its group's hints read nothing (`overviewStore.groupId`).
  useEffect(() => () => overviewStore.close(), [])
  // The settings say whether the AI review is drawn.
  useEffect(() => {
    if (!membership) return
    void household.open(groupId)
    return () => household.reset()
  }, [groupId, membership !== undefined])

  // The page of the selected group follows the selection (the picker, another device, a guest's
  // sample group); a group opened by its address while another is selected stays open. A group this
  // page has not read yet would say "This group does not exist.", so the move waits for the list.
  const selected = selectionStore.groupId.value
  const unread = selected !== null &&
    !groupsStore.groups.value.some((group) => group.id === selected)
  const lastSelected = useRef(selected)
  useEffect(() => {
    if (unread) return
    const wasSelected = lastSelected.current === groupId
    lastSelected.current = selected
    if (!wasSelected || selected === null || selected === groupId) return
    navigate(OVERVIEW_PATHS.group(selected) + (search ? `?${search}` : ""), { replace: true })
  }, [selected, unread])

  // Leaving forgets the answers, so coming back reads every widget again, never the old numbers.
  useEffect(() => () => overviewStore.reset(), [])

  // The owner of a new group under a free plan that allows nothing is told to choose a plan, as the
  // home page tells them on sign-in, and with the same exceptions (`landingPath`).
  const asksForPlan = asksForFirstPlan({
    role: membership?.role,
    groups: groupsStore.groups.value,
    guest: isGuestSession(),
  })
  useEffect(() => {
    if (asksForPlan) void billingStore.load(groupId)
  }, [asksForPlan, groupId, membership?.changeSequence])
  const billing = billingStore.current.value
  const choosePlan = asksForPlan && billing?.groupId === groupId && needsFirstPlan(billing.billing)

  useEffect(() => {
    if (!hasWidgets) return
    overviewPageActions.value = {
      openRange: () =>
        document.querySelector<HTMLButtonElement>(`[data-e2e="${RANGE_E2E}"]`)?.click(),
      openCustomise: () => setCustomising(true),
    }
    return () => overviewPageActions.value = null
  }, [hasWidgets])

  /** Saves `next` as the layout; a failure stays under the Customise list until the next save. */
  async function saveLayout(next: LayoutEntry[]): Promise<boolean> {
    const outcome = await preferencesState.save({ overview: next })
    if (outcome.ok) setLayoutError(null)
    else {
      const refused = outcome.reason === "failed" ? viewOnlyRefusal(outcome.error) : null
      saveFailure.current = t.t(refused?.key ?? SAVE_FAILED)
      setLayoutError(saveFailure.current)
    }
    return outcome.ok
  }

  /** The saved layout with every change still on its way, read now and not when this was drawn. */
  const currentLayout = () =>
    mergeLayout(preferencesState.value.peek().overview, available.map((widget) => widget.id))

  function saveFailed(): void {
    toasts.error({ body: saveFailure.current, dataE2E: "overview-save-failed" })
  }

  /** Shows the one Undo message in place of the last; `undone` gives the layout Undo saves. */
  function offerUndo(body: string, undone: () => LayoutEntry[]): void {
    clearUndo()
    undoToast = toasts.info({
      body,
      duration: 8000,
      dataE2E: "overview-undo-toast",
      action: {
        label: t.t(`OverviewView.undo`),
        dataE2E: "overview-undo",
        onAction: async () => {
          if (!await saveLayout(undone())) saveFailed()
        },
      },
    })
  }

  async function hide(id: string): Promise<void> {
    clearUndo()
    const latest = ++changes
    const widget = available.find((candidate) => candidate.id === id)
    const title = widget ? t.t(widget.titleKey) : t.t(`OverviewView.widget`)
    if (!await saveLayout(setLayoutHidden(currentLayout(), id, true))) return saveFailed()
    if (latest !== changes) return
    offerUndo(
      t.t(`OverviewView.hidden`, { widget: title }),
      () => setLayoutHidden(currentLayout(), id, false),
    )
  }

  async function reset(): Promise<void> {
    clearUndo()
    const latest = ++changes
    const before = currentLayout()
    if (!await saveLayout([])) return
    if (latest === changes) offerUndo(t.t(`OverviewView.restored`), () => before)
  }

  const loads = overviewStore.loads.value
  const total = loads[NOTE_WIDGET_IDS.total]
  // The count at the end of today is the group's notes now: none, and the page says so.
  const endsToday = choice.range.to === rangeForPreset("today", { now, timeZone }).to
  const totalNow = total?.status === "ready" && endsToday
    ? (total.data as CountWidgetResult).current
    : null
  // "No notes yet" is about the page only while notes are all it shows: above the household's
  // money or budgets it would call a page full of figures empty.
  const showsMoney = shown.some((widget) => MONEY_IDS.has(widget.id))
  const isSelected = selectionStore.groupId.value === groupId

  return (
    <OverviewScreen
      group={membership ? { id: membership.id, name: membership.name } : null}
      loading={groupsStore.loading.value}
      range={choice}
      timeZone={timeZone}
      viewerTimeZone={format.timeZone}
      now={now}
      onRangeChange={(next) => {
        const query = rangeToSearch(new URLSearchParams(search), next, OVERVIEW_DEFAULT_PRESET)
        const text = query.toString()
        navigate(`${location}${text ? `?${text}` : ""}`, { replace: true })
      }}
      widgets={shown.map((widget) => ({
        id: widget.id,
        titleKey: widget.titleKey,
        size: widget.size,
        load: loads[widget.id] ?? { status: "loading" },
      }))}
      views={OVERVIEW_VIEWS}
      onRetry={overviewStore.retry}
      onHide={(id) => void hide(id)}
      layout={layout.flatMap((entry) => {
        const widget = available.find((candidate) => candidate.id === entry.id)
        return widget ? [{ ...entry, titleKey: widget.titleKey }] : []
      })}
      layoutLoading={!preferencesState.loaded.value}
      customising={customising}
      onCustomise={() => setCustomising(true)}
      onCloseCustomise={() => setCustomising(false)}
      onLayoutChange={(next) => void saveLayout(next)}
      onResetLayout={() => void reset()}
      layoutError={layoutError}
      onCopyLink={() =>
        void navigator.clipboard.writeText(globalThis.location.href).then(
          () =>
            toasts.success({
              body: t.t(`OverviewView.linkCopied`),
              dataE2E: "overview-link-copied",
            }),
          () => {},
        )}
      emptyGroup={totalNow === 0 && !showsMoney && membership
        ? { canCreate: isSelected && canWrite(membership.role) && !choosePlan }
        : null}
      // The native apps sell nothing: no notice that leads to the Billing tab.
      choosePlanHref={choosePlan && sellingOn() ? GROUP_PATHS.billing(groupId) : null}
      rangeDataE2E={RANGE_E2E}
      singleKeys={singleKeys.on.value}
      navigate={navigate}
      intro={notesOn() ? null : <OnboardingView store={onboarding} />}
      after={membership && (
        <OverviewAiReview groupId={groupId} role={membership.role} household={household} />
      )}
    />
  )
}

const network = createOnlineStatus()

/**
 * The AI review at the end of the overview, drawn only when the group turned it on, the server has
 * a provider and the person may read the group's entries. The review lives in `aiReviewStore`, so
 * an answer that comes while the person is elsewhere waits for them here.
 */
export function OverviewAiReview(
  { groupId, role, household, reviews = aiReviewStore }: {
    groupId: string
    role: GroupRole
    household: HouseholdSettingsStore
    /** The store that asks for reviews; tests pass one over a fake server. */
    reviews?: AiReviewStore
  },
) {
  const [, navigate] = useLocation()
  useEffect(() => network.watch(), [])
  // Some refusals leave nothing to press, and what caused them may change before the next visit.
  useEffect(() => () => reviews.forgetFailure(groupId), [groupId])
  const view = household.groupId.value === groupId ? household.view.value : null
  if (!aiReviewShown(view, canRead(role))) return null
  return (
    <AiReviewSection
      groupId={groupId}
      provider={view?.aiProvider ?? null}
      result={reviews.results.value[groupId] ?? null}
      offline={!network.online.value}
      settingsHref={canRename(role) ? GROUP_PATHS.settings(groupId) : null}
      onRequest={() => void reviews.request(groupId, languages.translator.peek().language)}
      navigate={navigate}
    />
  )
}
