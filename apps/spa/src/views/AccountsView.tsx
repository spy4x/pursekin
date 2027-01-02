import { useEffect, useState } from "preact/hooks"
import { useLocation } from "wouter-preact"
import { createOnlineStatus } from "@spy4x/preact-signals/online"
import { canWrite } from "@domain/groups"
import { AccountsScreen } from "@ui/accounts/accounts-screen.tsx"
import type { AccountRow } from "@ui/accounts/account-parts.tsx"
import { useAppText } from "@ui/shell/i18n.ts"
import { waitingEntryCount } from "../modules.ts"
import { type AccountItem, accountsStore } from "../state/accounts.ts"
import { siteOrigin } from "../state/demo.ts"
import { groupsStore } from "../state/groups.ts"
import { householdTotalStore } from "../state/household-total.ts"
import { HELP_SLUGS, helpHref } from "./help-href.ts"
import { useLinkedGroup } from "./linked-group.ts"
import { toasts } from "../state/toasts.ts"
import { accountActions } from "./account-actions.ts"
import { AccountValueView } from "./AccountValueView.tsx"

const network = createOnlineStatus()

/** What the screens draw of an account as the store holds it. */
export function accountRow(account: AccountItem): AccountRow {
  return {
    id: account.id,
    name: account.name,
    kind: account.kind,
    currency: account.currency,
    startingBalance: account.startingBalance,
    balance: account.balance === undefined ? account.startingBalance : account.balance,
    isDefault: account.isDefault,
    archived: account.archivedAt !== null,
    valueSetOn: account.valueSetOn ?? null,
  }
}

/**
 * Wires the accounts page to the accounts store for `/accounts`: the accounts of the person's
 * selected household, or the one the address names (the overview's balances card links here with
 * its household, `useLinkedGroup`). Whoever may write notes may change accounts; a viewer reads
 * them.
 */
export function AccountsView() {
  const [, navigate] = useLocation()
  const t = useAppText()
  const store = accountsStore
  const groupId = useLinkedGroup()
  useEffect(() => {
    if (groupId) void Promise.all([store.open(groupId), householdTotalStore.open(groupId)])
  }, [groupId])
  // The trash closes when the page is left, so the list is what a return shows.
  useEffect(() => () => void store.showDeleted(false), [])
  const membership = groupId
    ? groupsStore.groups.value.find((group) => group.id === groupId)
    : undefined
  const writable = membership ? canWrite(membership.role) : false
  const total = householdTotalStore.total.value
  // The page shows one time for both reads: the older copy's, so neither looks newer than it is.
  const copies = [store.savedAt.value, householdTotalStore.savedAt.value]
    .filter((savedAt) => savedAt !== null)
  const [valueFor, setValueFor] = useState<string | null>(null)
  useEffect(() => network.watch(), [])
  return (
    <>
      <AccountsScreen
        group={membership ? { id: membership.id, name: membership.name, canWrite: writable } : null}
        accounts={store.accounts.value.map(accountRow)}
        deleted={store.deleted.value?.map(accountRow) ?? null}
        total={total === null && householdTotalStore.failed.value ? undefined : total}
        savedAt={copies.length > 0 ? Math.min(...copies) : null}
        waiting={groupId ? waitingEntryCount(groupId) : 0}
        showArchived={store.showArchived.value}
        onShowArchived={(show) => void (store.showArchived.value = show)}
        onShowDeleted={(show) => void store.showDeleted(show)}
        loading={store.loading.value || groupsStore.loading.value || groupId === null}
        listError={store.listError.value}
        listPlan={store.listPlan.value}
        pendingId={store.pendingId.value}
        actions={writable
          ? { ...accountActions(t, store, toasts), onUpdateValue: setValueFor }
          : undefined}
        offline={!network.online.value}
        helpHref={helpHref(siteOrigin.value, HELP_SLUGS.accounts)}
        navigate={navigate}
      />
      {writable && <AccountValueView accountId={valueFor} onClose={() => setValueFor(null)} />}
    </>
  )
}
