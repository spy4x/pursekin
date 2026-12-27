import { useEffect, useState } from "preact/hooks"
import { useLocation } from "wouter-preact"
import { UnsavedGuard } from "@spy4x/preact-ui/unsaved-guard"
import { isolate } from "@spy4x/preact-ui/bdi"
import { canWrite } from "@domain/groups"
import { DEFAULT_BASE_CURRENCY } from "@domain/money"
import { PositionEditorScreen } from "@ui/positions/position-editor-screen.tsx"
import {
  newPositionValue,
  NO_POSITION_ERRORS,
  type PositionEditorErrors,
  type PositionEditorValue,
  positionRequest,
  positionValueOf,
} from "@ui/positions/position-parts.ts"
import { ACCOUNT_PATHS } from "@ui/shell/progressive.tsx"
import { useAppText } from "@ui/shell/i18n.ts"
import { accountsStore } from "../state/accounts.ts"
import { groupsStore } from "../state/groups.ts"
import { POSITION_MESSAGES, positionRefusal, positionsStore } from "../state/positions.ts"
import { selectionStore } from "../state/selection.ts"
import { toasts } from "../state/toasts.ts"
import { isSpaPath } from "./spa-paths.ts"

/**
 * Wires the position editor to the stores: `/accounts/:accountId/positions/new` adds a position
 * in the account's currency, `.../:positionId` changes or deletes one. A save or a delete goes
 * back to the account's page. Leaving with unsaved changes asks first.
 */
export function PositionEditorView(
  { accountId, positionId = null }: { accountId: string; positionId?: string | null },
) {
  const [, navigate] = useLocation()
  const t = useAppText()
  const store = positionsStore
  const groupId = selectionStore.groupId.value
  const [value, setValue] = useState<PositionEditorValue | null>(null)
  const [initial, setInitial] = useState<PositionEditorValue | null>(null)
  const [errors, setErrors] = useState<PositionEditorErrors>(NO_POSITION_ERRORS)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  useEffect(() => {
    if (!groupId) return
    void store.open(groupId, accountId)
    void accountsStore.open(groupId)
  }, [groupId, accountId])
  const membership = groupId
    ? groupsStore.groups.value.find((group) => group.id === groupId)
    : undefined
  const writable = membership ? canWrite(membership.role) : false
  const shown = store.groupId.value === groupId && store.accountId.value === accountId
  const ready = shown && !store.loading.value
  const position = positionId === null || !shown
    ? undefined
    : store.positions.value.find((item) => item.id === positionId)
  const account = accountsStore.byId.value.get(accountId)

  /** Fills the fields once what they start from is read: the position, or the account's currency. */
  useEffect(() => {
    if (value !== null || !membership) return
    const next = positionId === null
      ? (account ? newPositionValue(account.currency ?? DEFAULT_BASE_CURRENCY) : null)
      : position && positionValueOf(position)
    if (!next) return
    setValue(next)
    setInitial(next)
    setErrors(NO_POSITION_ERRORS)
  }, [positionId, membership?.id, position, account])

  const dirty = value !== null && JSON.stringify(value) !== JSON.stringify(initial)
  const accountMissing = !account && accountsStore.groupId.value === groupId &&
    !accountsStore.loading.value && !accountsStore.listError.value
  const loading = (!membership && (groupsStore.loading.value || groupId === null)) ||
    (!accountMissing &&
      (positionId === null ? value === null && writable : !position && !ready))
  const backTo = ACCOUNT_PATHS.account(accountId)

  async function save() {
    if (!value || !groupId) return
    setSaving(true)
    try {
      const fields = positionRequest(value)
      if (position) await store.update(position, fields)
      else await store.create({ ...fields, groupId, accountId })
      setInitial(value)
      navigate(backTo, { replace: position === undefined })
      toasts.success({
        title: position ? t.t(`PositionToasts.savedTitle`) : t.t(`PositionToasts.createdTitle`),
        body: fields.ticker,
        dataE2E: position ? `position-saved` : `position-created`,
      })
    } catch (cause) {
      const refusal = positionRefusal(cause, POSITION_MESSAGES.save)
      setErrors(refusal)
      if (!position) return
      await store.refresh()
      // A conflict shows the other member's position, so Save stays hidden until a change on it.
      const latest = store.positions.value.find((item) => item.id === position.id)
      if (refusal.form === POSITION_MESSAGES.conflict && latest) {
        setValue(positionValueOf(latest))
        setInitial(positionValueOf(latest))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PositionEditorScreen
        group={membership ? { id: membership.id, name: membership.name, canWrite: writable } : null}
        accountId={accountId}
        accountName={account?.name}
        accountMissing={accountMissing}
        loading={loading}
        notFound={!!membership && (accountMissing || (positionId !== null && !position && ready))}
        position={position ?? null}
        value={value ??
          (position
            ? positionValueOf(position)
            : newPositionValue(account?.currency ?? DEFAULT_BASE_CURRENCY))}
        onChange={(next) => setValue((current) => current && { ...current, ...next })}
        errors={errors}
        saving={saving}
        dirty={dirty}
        onSave={() => void save()}
        onDelete={writable && position
          ? async () => {
            setDeleting(true)
            try {
              await store.delete(position)
              setInitial(value)
              navigate(backTo)
              toasts.success({
                title: t.t(`PositionToasts.deletedTitle`),
                body: t.t(`PositionToasts.deleted`, { name: isolate(position.ticker) }),
                dataE2E: `position-deleted`,
              })
            } catch (cause) {
              setErrors(positionRefusal(cause, POSITION_MESSAGES.delete))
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
          message: t.t(`PositionEditor.discard`),
          leave: t.t(`AccountsView.discardLeave`),
          stay: t.t(`AccountsView.discardStay`),
        }}
        onDiscard={() => setValue(initial)}
      />
    </>
  )
}
