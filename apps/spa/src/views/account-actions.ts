import type { Translator } from "@spy4x/platform/universal/i18n"
import { isolate } from "@spy4x/preact-ui/bdi"
import { AccountKind } from "@domain/accounts"
import type { AccountActions } from "@ui/accounts/accounts-screen.tsx"
import { messageText } from "@ui/shell/message.ts"
import type { accountsStore } from "../state/accounts.ts"
import type { toasts } from "../state/toasts.ts"

/** How long a deleted account's toast offers Undo. */
export const ACCOUNT_UNDO_MS = 8_000

/** The id of the archive toast: a second archive replaces the first instead of stacking on it. */
export const ACCOUNT_ARCHIVED_TOAST_ID = `account-archived`

/**
 * The menu changes of the list and the editor. A change the screen already shows (setting or
 * clearing the default, a restore) shows no toast. An archive does, because the account leaves
 * the list unless archived accounts are shown; repeated archives share one toast
 * ({@link ACCOUNT_ARCHIVED_TOAST_ID}) so they never stack over the list. A delete's toast offers
 * Undo for {@link ACCOUNT_UNDO_MS}, which restores the account.
 */
export function accountActions(
  t: Translator<string>,
  store: typeof accountsStore,
  toastList: typeof toasts,
): AccountActions {
  const actions: AccountActions = {
    async onArchive(id, archived) {
      const account = await store.archive(id, archived)
      if (!account) return
      const name = isolate(account.name)
      toastList.success({
        id: ACCOUNT_ARCHIVED_TOAST_ID,
        title: t.t(`AccountsView.archivedTitle`),
        body: archived
          ? t.t(`AccountsView.archived`, { name })
          : t.t(`AccountsView.unarchived`, { name }),
        dataE2E: "account-archived",
      })
    },
    async onSetDefault(id, isDefault) {
      await store.setDefault(id, isDefault)
    },
    async onDelete(id) {
      const account = await store.remove(id)
      if (!account) return
      const forGroup = account.groupId
      toastList.info({
        id: `account-undo-${id}`,
        title: t.t(`AccountsView.deletedTitle`),
        body: t.t(`AccountsView.deleted`, { name: isolate(account.name) }),
        duration: ACCOUNT_UNDO_MS,
        dataE2E: "account-undo-toast",
        action: {
          label: t.t(`AccountsView.undo`),
          dataE2E: "account-undo",
          onAction: async () => {
            const restored = await store.restore(id, forGroup)
            if (!restored) {
              const error = store.groupId.value === forGroup ? store.listError.value : null
              toastList.error({
                title: t.t(`AccountsView.undo`),
                body: messageText(t, error) ?? t.t(`AccountMessages.change`),
              })
            }
          },
        },
      })
    },
    async onRestore(id) {
      await store.restore(id)
    },
  }
  return actions
}

/**
 * Sets an asset's or a liability's value through the store. On success a toast says so and offers
 * Undo for {@link ACCOUNT_UNDO_MS}, which takes back what this update added, keeping entries added
 * since ({@link accountsStore.undoValue}); the value date stays today. A balance that was too large
 * to show gets no Undo. `changed` runs after each saved change, so the total is read again.
 * Resolves whether the value was saved; a refusal stays in the store's `valueError`.
 */
export async function updateAccountValue(
  t: Translator<string>,
  store: typeof accountsStore,
  toastList: typeof toasts,
  id: string,
  value: number,
  changed: () => void,
): Promise<boolean> {
  const before = store.byId.value.get(id)
  const account = await store.setValue(id, value)
  if (!account || !before) return false
  changed()
  const name = isolate(account.name)
  const liability = account.kind === AccountKind.LIABILITY
  // A balance too large to show is past what a value can be, so no Undo could set it back.
  const undo = before.balance === null ? undefined : {
    label: t.t(`AccountsView.undo`),
    dataE2E: "account-value-undo",
    onAction: async () => {
      if (await store.undoValue(before, account)) changed()
      else {
        toastList.error({
          title: t.t(`AccountValue.failed`),
          body: messageText(t, store.valueError.value) ?? t.t(`AccountMessages.change`),
        })
      }
    },
  }
  toastList.success({
    id: `account-value-${id}`,
    title: liability ? t.t(`AccountValue.doneTitleLiability`) : t.t(`AccountValue.doneTitle`),
    body: liability
      ? t.t(`AccountValue.doneLiability`, { name })
      : t.t(`AccountValue.done`, { name }),
    duration: ACCOUNT_UNDO_MS,
    dataE2E: "account-value-toast",
    action: undo,
  })
  return true
}
