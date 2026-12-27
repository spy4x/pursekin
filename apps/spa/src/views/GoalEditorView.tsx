import { useEffect, useState } from "preact/hooks"
import { useLocation } from "wouter-preact"
import { UnsavedGuard } from "@spy4x/preact-ui/unsaved-guard"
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
  const [value, setValue] = useState<GoalEditorValue | null>(null)
  const [initial, setInitial] = useState<GoalEditorValue | null>(null)
  const [errors, setErrors] = useState<GoalEditorErrors>(NO_GOAL_ERRORS)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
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
    if (value !== null || !membership) return
    const next = goalId === null ? (base ? newGoalValue(base) : null) : goal && goalValueOf(goal)
    if (!next) return
    setValue(next)
    setInitial(next)
    setErrors(NO_GOAL_ERRORS)
  }, [goalId, membership?.id, goal, base])

  const dirty = value !== null && JSON.stringify(value) !== JSON.stringify(initial)
  const loading = (!membership && (groupsStore.loading.value || groupId === null)) ||
    (goalId === null ? value === null && writable : !goal && !goalsReady)

  async function save() {
    if (!value || !groupId) return
    const found = goalErrors(value)
    setErrors(found)
    if (hasGoalErrors(found)) return
    setSaving(true)
    try {
      const fields = goalRequest(value)
      if (goal) await store.update(goal, fields)
      else await store.create({ ...fields, groupId })
      setInitial(value)
      navigate(GOAL_PATHS.list, { replace: goal === undefined })
      toasts.success({
        title: goal ? t.t(`GoalToasts.savedTitle`) : t.t(`GoalToasts.createdTitle`),
        body: fields.name,
        dataE2E: goal ? `goal-saved` : `goal-created`,
      })
    } catch (cause) {
      const refusal = goalRefusal(cause, GOAL_MESSAGES.save)
      setErrors(refusal)
      if (!goal) return
      await store.refresh()
      // A conflict shows the other member's goal, so Save stays hidden until a change on top of it.
      const latest = store.goals.value.find((item) => item.id === goal.id)
      if (refusal.form === GOAL_MESSAGES.conflict && latest) {
        setValue(goalValueOf(latest))
        setInitial(goalValueOf(latest))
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
        value={value ?? (goal ? goalValueOf(goal) : newGoalValue(base ?? DEFAULT_BASE_CURRENCY))}
        onChange={(next) => setValue((current) => current && { ...current, ...next })}
        errors={errors}
        saving={saving}
        dirty={dirty}
        onSave={() => void save()}
        onDelete={writable && goal
          ? async () => {
            setDeleting(true)
            try {
              await store.delete(goal)
              setInitial(value)
              navigate(GOAL_PATHS.list)
              toasts.success({
                title: t.t(`GoalToasts.deletedTitle`),
                body: t.t(`GoalToasts.deleted`, { name: isolate(goal.name) }),
                dataE2E: `goal-deleted`,
              })
            } catch (cause) {
              setErrors(goalRefusal(cause, GOAL_MESSAGES.delete))
              void store.refresh()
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
        onDiscard={() => setValue(initial)}
      />
    </>
  )
}
