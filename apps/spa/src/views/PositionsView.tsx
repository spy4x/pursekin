import { useEffect } from "preact/hooks"
import { useLocation } from "wouter-preact"
import { canMutateNotes } from "@domain/groups"
import { PositionsSection } from "@ui/positions-section.tsx"
import { groupsStore } from "../state/groups.ts"
import { POSITION_MESSAGES, positionRefusal, positionsStore } from "../state/positions.ts"
import { selectionStore } from "../state/selection.ts"

/**
 * Wires the positions section of an investment account's page to the store: the account's
 * positions, offline from the device's copy. Whoever may write notes may add a position.
 */
export function PositionsView({ accountId }: { accountId: string }) {
  const [, navigate] = useLocation()
  const store = positionsStore
  const groupId = selectionStore.groupId.value
  useEffect(() => {
    if (groupId) void store.open(groupId, accountId)
  }, [groupId, accountId])
  const membership = groupId
    ? groupsStore.groups.value.find((group) => group.id === groupId)
    : undefined
  const shown = store.groupId.value === groupId && store.accountId.value === accountId
  const positions = shown ? store.positions.value : []
  return (
    <PositionsSection
      accountId={accountId}
      positions={positions}
      prices={shown ? store.prices.value : []}
      now={new Date()}
      loading={!shown || (store.loading.value && positions.length === 0)}
      listError={shown && store.error.value
        ? positionRefusal(store.error.value, POSITION_MESSAGES.load).form
        : null}
      canWrite={membership ? canMutateNotes(membership.role) : false}
      navigate={navigate}
    />
  )
}
