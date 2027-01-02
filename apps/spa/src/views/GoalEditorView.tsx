import { useEffect, useState } from "preact/hooks"
import { useLocation } from "wouter-preact"
import { UnsavedGuard } from "@spy4x/preact-ui/unsaved-guard"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { canWrite } from "@domain/groups"
import { DEFAULT_BASE_CURRENCY } from "@domain/money"
import { GoalEditorScreen } from "@ui/goals/goal-editor-screen.tsx"
import {
  type GoalEditorErrors,
  type GoalEditorValue,
  goalErrors,
  goalRequest,
  goalValueOf,
  hasGoalErrors,
  newGoalValue,
  NO_GOAL_ERRORS,
} from "@ui/goals/goal-parts.ts"
import { GOAL_PATHS } from "@ui/shell/progressive.tsx"
import { useAppText } from "@ui/shell/i18n.ts"
import { isolate } from "@spy4x/preact-ui/bdi"
import { accountsStore } from "../state/accounts.ts"
import { groupsStore } from "../state/groups.ts"
import { GOAL_MESSAGES, goalRefusal, goalsStore } from "../state/goals.ts"
import { householdSettingsStore } from "../state/household-settings.ts"
import { selectionStore } from "../state/selection.ts"
import { toasts } from "../state/toasts.ts"
import { isSpaPath } from "./spa-paths.ts"

/**
 * Wires the goal editor to the stores: `/goals/new` adds a goal in the household's main currency,
 * `/goals/:goalId` changes or deletes one. A save or a delete goes back to the list. Leaving with
 * unsaved changes asks first.
 */
export function GoalEditorView({ goalId = null }: { goalId?: string | null }) {
  const [, navigate] = useLocation()
  const t = useAppText()
  const store = goalsStore
  const groupId = selectionStore.groupId.value
  const scope = groupId === null ? null : `${groupId}:${goalId ?? ``}`
  const [value, setValue] = useState<GoalEditorValue | null>(null)
  const [initial, setInitial] = useState<GoalEditorValue | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [draftId, setDraftId] = useState(() => uuidV7())
  const [errors, setErrors] = useState<GoalEditorErrors>(NO_GOAL_ERRORS)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const active = loadedFor === scope
  const currentValue = active ? value : null
  const currentInitial = active ? initial : null
  const currentVersion = active ? loadedVersion : null
  useEffect(() => {
    setValue(null)
    setInitial(null)
    setLoadedFor(null)
    setLoadedVersion(null)
    setErrors(NO_GOAL_ERRORS)
    setDraftId(uuidV7())
  }, [scope])
  useEffect(() => {
    if (!groupId) return
    void store.open(groupId)
    void accountsStore.open(groupId)
    if (goalId === null) void householdSettingsStore.open(groupId)
  }, [groupId])
  const membership = groupId
    ? groupsStore.groups.value.find((group) => group.id === groupId)
    : undefined
  const writable = membership ? canWrite(membership.role) : false
  const goalsReady = store.groupId.value === groupId && !store.loading.value
  const goal = goalId === null ? undefined : store.goals.value.find((item) => item.id === goalId)
  const settings = householdSettingsStore.groupId.value === groupId
    ? householdSettingsStore.view.value?.settings
    : undefined
  // The main currency once it is read; a failed read falls back to the default.
  const base = settings?.baseCurrency ??
    (householdSettingsStore.loadError.value ? DEFAULT_BASE_CURRENCY : null)

  /** Fills the fields once what they start from is read: the goal, or the main currency. */
  useEffect(() => {
    if (currentValue !== null || !membership) return
    const next = goalId === null ? (base ? newGoalValue(base) : null) : goal && goalValueOf(goal)
    if (!next) return
    setValue(next)
    setInitial(next)
    setLoadedFor(scope)
    setLoadedVersion(goal?.version ?? null)
    setErrors(NO_GOAL_ERRORS)
  }, [scope, goalId, membership?.id, goal, base])

  const dirty = currentValue !== null &&
    JSON.stringify(currentValue) !== JSON.stringify(currentInitial)
  const loading = (!membership && (groupsStore.loading.value || groupId === null)) ||
    (goalId === null ? currentValue === null && writable : !goal && !goalsReady)

  async function save() {
    if (!currentValue || !groupId) return
    const found = goalErrors(currentValue)
    setErrors(found)
    if (hasGoalErrors(found)) return
    setSaving(true)
    try {
      const fields = goalRequest(currentValue)
      if (goalId !== null) {
        const version = currentVersion ?? goal?.version
        if (version === undefined) return
        const target = goal ? { ...goal, version } : { groupId, id: goalId, version }
        await store.update(target as typeof goal & object, fields)
      } else {
        await store.create({ ...fields, groupId, id: draftId })
        setDraftId(uuidV7())
      }
      setInitial(currentValue)
      navigate(GOAL_PATHS.list, { replace: goalId === null })
      toasts.success({
        title: goalId !== null ? t.t(`GoalToasts.savedTitle`) : t.t(`GoalToasts.createdTitle`),
        body: fields.name,
        dataE2E: goalId !== null ? `goal-saved` : `goal-created`,
      })
    } catch (cause) {
      const refusal = goalRefusal(cause, GOAL_MESSAGES.save)
      setErrors(refusal)
      if (goalId === null) return
      await store.refresh()
      // A conflict shows the other member's goal, so Save stays hidden until a change on top of it.
      const latest = store.goals.value.find((item) => item.id === goalId)
      if (refusal.form === GOAL_MESSAGES.conflict && latest) {
        const next = goalValueOf(latest)
        setValue(next)
        setInitial(next)
        setLoadedVersion(latest.version)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <GoalEditorScreen
        group={membership ? { id: membership.id, name: membership.name, canWrite: writable } : null}
        loading={loading}
        notFound={goalId !== null && !goal && goalsReady && !!membership}
        goal={goal ?? null}
        value={currentValue ??
          (goal ? goalValueOf(goal) : newGoalValue(base ?? DEFAULT_BASE_CURRENCY))}
        onChange={(next) =>
          setValue((current) => active && current ? { ...current, ...next } : current)}
        errors={errors}
        saving={saving}
        dirty={dirty}
        onSave={() => void save()}
        onDelete={writable && goal
          ? async () => {
            setDeleting(true)
            try {
              const version = currentVersion ?? goal.version
              await store.delete({ ...goal, version })
              setInitial(currentValue)
              navigate(GOAL_PATHS.list)
              toasts.success({
                title: t.t(`GoalToasts.deletedTitle`),
                body: t.t(`GoalToasts.deleted`, { name: isolate(goal.name) }),
                dataE2E: `goal-deleted`,
              })
            } catch (cause) {
              const refusal = goalRefusal(cause, GOAL_MESSAGES.delete)
              setErrors(refusal)
              await store.refresh()
              const latest = store.goals.value.find((item) => item.id === goal.id)
              if (refusal.form === GOAL_MESSAGES.conflict && latest) {
                const next = goalValueOf(latest)
                setValue(next)
                setInitial(next)
                setLoadedVersion(latest.version)
              }
            } finally {
              setDeleting(false)
            }
          }
          : undefined}
        pending={deleting}
        recentCurrencies={accountsStore.currencies.value}
        navigate={navigate}
      />
      <UnsavedGuard
        when={writable && dirty && !saving}
        owns={(url) => isSpaPath(url.pathname)}
        navigate={navigate}
        labels={{
          title: t.t(`AccountsView.discardTitle`),
          message: t.t(`GoalEditor.discard`),
          leave: t.t(`AccountsView.discardLeave`),
          stay: t.t(`AccountsView.discardStay`),
        }}
        onDiscard={() => setValue(currentInitial)}
      />
    </>
  )
}
