import { useEffect } from "preact/hooks"
import { useLocation } from "wouter-preact"
import { canWrite } from "@domain/groups"
import { GoalsScreen } from "@ui/goals/goals-screen.tsx"
import { groupsStore } from "../state/groups.ts"
import { GOAL_MESSAGES, goalRefusal, goalsStore } from "../state/goals.ts"
import { selectionStore } from "../state/selection.ts"
import { OfflineStatus } from "../modules.ts"
import { reviewGroup } from "./review-entries.ts"

/**
 * Wires the savings goals page to the store for `/goals`: the goals of the person's selected
 * household. Whoever may write notes may add a goal and open its editor; a viewer reads the list.
 */
export function GoalsView() {
  const [, navigate] = useLocation()
  const store = goalsStore
  const groupId = selectionStore.groupId.value
  useEffect(() => {
    if (groupId) void store.open(groupId)
  }, [groupId])
  const membership = groupId
    ? groupsStore.groups.value.find((group) => group.id === groupId)
    : undefined
  const writable = membership ? canWrite(membership.role) : false
  const goals = store.groupId.value === groupId ? store.goals.value : []
  return (
    <GoalsScreen
      intro={groupId && (
        <OfflineStatus
          groupId={groupId}
          groups={groupsStore.groups.value}
          onResolved={() => void store.refresh().catch(() => {})}
          onReview={(id, reviewAt) => reviewGroup(id, reviewAt, navigate)}
        />
      )}
      group={membership ? { id: membership.id, name: membership.name, canWrite: writable } : null}
      goals={goals}
      loading={(store.loading.value && goals.length === 0) || groupsStore.loading.value ||
        groupId === null}
      listError={store.error.value ? goalRefusal(store.error.value, GOAL_MESSAGES.load).form : null}
      navigate={navigate}
    />
  )
}
