import { useEffect } from "preact/hooks"
import { useLocation, useSearch } from "wouter-preact"
import { createOnlineStatus } from "@spy4x/preact-signals/online"
import { useFormat, When } from "@spy4x/preact-ui/format"
import { Rich } from "@spy4x/preact-ui/i18n"
import { UnsavedGuard } from "@spy4x/preact-ui/unsaved-guard"
import { todayInTz } from "@spy4x/time/tz"
import { CategoryKind } from "@domain/categories"
import { canWrite, groupTimeZone } from "@domain/groups"
import { TransactionKind } from "@domain/transactions"
import { TransactionEditorScreen } from "@ui/transactions/transaction-editor-screen.tsx"
import {
  readNext,
  RECURRING_PATHS,
  TRANSACTION_PATHS,
  TRANSFER_PATHS,
} from "@ui/shell/progressive.tsx"
import { useAppText } from "@ui/shell/i18n.ts"
import { accountsStore } from "../state/accounts.ts"
import { categoriesStore } from "../state/categories.ts"
import { groupsStore } from "../state/groups.ts"
import { membersStore } from "../state/members.ts"
import { selectionStore } from "../state/selection.ts"
import { sessionState } from "../state/session.ts"
import { tagsStore } from "../state/tags.ts"
import { toasts } from "../state/toasts.ts"
import { prefillEntry, transactionsStore } from "../state/transactions.ts"
import { prefillTransfer, transferFromEntry, transfersStore } from "../state/transfers.ts"
import { isSpaPath } from "./spa-paths.ts"
import { personName } from "./note-people.ts"
import {
  amountInCategory,
  transactionAccounts,
  transactionCategories,
  transactionRow,
} from "./transaction-rows.ts"

const network = createOnlineStatus()

/**
 * Wires the transaction editor to the stores: `/transactions/new` (no `transactionId`) is the
 * quick entry, prefilled from the person's last entry in the selected household;
 * `/transactions/:transactionId` edits one. A save goes back to `?next=`, the page the person came
 * from, or the list, and says so in a toast; an added entry's toast offers Undo, which deletes it.
 * Leaving with unsaved changes asks first.
 */
export function TransactionEditorView(
  { transactionId = null }: { transactionId?: string | null },
) {
  const [, navigate] = useLocation()
  const t = useAppText()
  const { locale } = useFormat()
  const store = transactionsStore
  const groupId = selectionStore.groupId.value
  const search = new URLSearchParams(useSearch())
  const back = readNext(search) ?? TRANSACTION_PATHS.list
  const field = search.get("field")
  const accountId = search.get("account")
  const categoryId = search.get("category")
  useEffect(() => network.watch(), [])
  useEffect(() => {
    if (!groupId) return
    void store.open(groupId)
    void accountsStore.open(groupId)
    void categoriesStore.open(groupId)
    void tagsStore.open(groupId)
    void membersStore.open(groupId)
  }, [groupId])
  const membership = groupId
    ? groupsStore.groups.value.find((group) => group.id === groupId)
    : undefined
  const writable = membership ? canWrite(membership.role) : false
  const youId = sessionState.value.user?.id ?? null
  const entry = transactionId === null ? undefined : store.byId.value.get(transactionId)
  const linkedAccount = accountId ? accountsStore.byId.value.get(accountId) : undefined
  const usableAccount = linkedAccount && linkedAccount.groupId === groupId &&
      !linkedAccount.archivedAt
    ? linkedAccount
    : undefined
  const accountsReady = accountsStore.groupId.value === groupId &&
    (!accountsStore.loading.value ||
      (accountsStore.accounts.value.length > 0 && (!accountId || !!usableAccount)))
  const linkedCategory = categoryId ? categoriesStore.byId.value.get(categoryId) : undefined
  const usableCategory = linkedCategory && linkedCategory.groupId === groupId &&
      !linkedCategory.archivedAt
    ? linkedCategory
    : undefined
  // A device copy already here opens the form while the read refreshes; a link choice missing,
  // archived or from another household still waits for the read.
  const categoriesReady = categoriesStore.groupId.value === groupId &&
    (!categoriesStore.loading.value ||
      (categoriesStore.categories.value.length > 0 && (!categoryId || !!usableCategory)))
  const entriesReady = store.groupId.value === groupId &&
    (store.loaded.value || !store.loading.value)
  const createEntriesReady = entriesReady ||
    (store.groupId.value === groupId && store.transactions.value.length > 0)
  const form = store.form.value
  // Apply link choices only to a fresh form. A refresh must never replace a draft.
  useEffect(() => {
    if (transactionId !== null || !membership || store.form.value?.id === null) return
    if (!accountsReady || !categoriesReady || !createEntriesReady) return
    const initial = prefillEntry({
      transactions: store.transactions.value,
      accounts: accountsStore.accounts.value,
      categories: categoriesStore.categories.value,
      userId: youId,
      today: todayInTz(groupTimeZone(membership)),
    })
    if (usableAccount) {
      initial.accountId = usableAccount.id
      initial.currency = usableAccount.currency
    }
    if (usableCategory) {
      initial.categoryId = usableCategory.id
      initial.kind = usableCategory.kind === CategoryKind.INCOME
        ? TransactionKind.INCOME
        : TransactionKind.EXPENSE
    }
    store.startCreate(initial)
  }, [
    transactionId,
    membership?.id,
    accountsReady,
    categoriesReady,
    createEntriesReady,
    accountId,
    categoryId,
  ])
  // A new entry left untouched is dropped, so the next one opens with that day's date.
  useEffect(() => () => {
    if (store.form.value?.id === null && !store.unsaved.value) store.closeForm()
  }, [])
  useEffect(() => {
    if (transactionId !== null && entry) store.startEdit(entry.id)
  }, [transactionId, entry, form === null])

  const accounts = transactionAccounts(accountsStore.accounts.value)
  const categories = transactionCategories(categoriesStore.categories.value)
  const members = membersStore.groupId.value === groupId ? membersStore.members.value : null
  const context = { t, accounts, categories, youId, members }
  const row = entry ? transactionRow(entry, context) : null
  const editing = transactionId !== null && form?.id === transactionId ? form : null
  const creating = transactionId === null && form?.id === null ? form : null
  const value = editing ?? creating
  const loading = !membership && (groupsStore.loading.value || groupId === null) ||
    (transactionId === null ? value === null : !entry && !entriesReady)
  return (
    <>
      <TransactionEditorScreen
        group={membership ? { id: membership.id, name: membership.name, canWrite: writable } : null}
        loading={loading}
        notFound={transactionId !== null && !entry && entriesReady && !!membership}
        transaction={row}
        stamp={entry && membership && (
          <Stamp
            entry={entry}
            name={entry.version > 1
              ? personName(t, entry.updatedByUserId, youId, members)
              : row?.author}
            groupName={membership.name}
          />
        )}
        value={value ?? {
          kind: entry?.kind ?? 1,
          amount: entry ? Math.abs(entry.amount) : null,
          currency: entry?.currency ?? null,
          accountAmount: null,
          accountId: entry?.accountId ?? null,
          categoryId: entry?.categoryId ?? null,
          date: entry?.date ?? "",
          memo: entry?.memo ?? "",
          tagIds: entry?.tagIds ?? [],
          parts: (entry?.parts ?? []).map((part) => ({
            categoryId: part.categoryId,
            amount: Math.abs(part.amount),
          })),
        }}
        onChange={(next) => store.change(next)}
        errors={{
          ...store.formErrors.value,
          form: store.formErrors.value.form ?? (entry ? store.listError.value : null),
        }}
        accounts={accounts}
        categories={categories}
        tags={tagsStore.groupId.value === groupId ? tagsStore.tags.value : []}
        saving={store.saving.value}
        dirty={store.unsaved.value}
        onSave={async () => {
          const created = transactionId === null
          const before = store.form.value
          const saved = await store.save()
          if (!saved) return
          const same = store.groupId.value === groupId &&
            store.form.value !== null &&
            store.form.value !== before &&
            store.form.value.id === saved.id &&
            !store.unsaved.value
          if (same) {
            store.closeForm()
            navigate(back, { replace: created })
          }
          if (store.groupId.value !== groupId) return
          const what = amountInCategory(t, transactionRow(saved, context), locale)
          if (created) {
            toasts.success({
              title: t.t(`TransactionToasts.addedTitle`),
              body: t.t(`TransactionToasts.added`, { what }),
              dataE2E: "transaction-added",
              action: {
                label: t.t(`UndoToast.undo`),
                dataE2E: "transaction-added-undo",
                onAction: () => void store.remove(saved.id),
              },
            })
          } else {
            toasts.success({
              title: t.t(`TransactionToasts.savedTitle`),
              body: t.t(`TransactionToasts.saved`, { what }),
              dataE2E: "transaction-saved",
            })
          }
        }}
        onDelete={writable && entry
          ? async () => {
            if (await store.remove(entry.id)) navigate(TRANSACTION_PATHS.list)
          }
          : undefined}
        repeatHref={writable && entry ? RECURRING_PATHS.fromEntry(entry.id) : undefined}
        pending={store.pendingId.value !== null}
        backHref={back}
        focusField={field === "account" || field === "category" ? field : null}
        onTransfer={transactionId === null && groupId && membership
          ? () => {
            const today = todayInTz(groupTimeZone(membership))
            const carried = form
              ? transferFromEntry(form, (id) => accountsStore.byId.value.get(id)?.currency)
              : {}
            store.closeForm()
            void transfersStore.open(groupId)
            transfersStore.startCreate(
              prefillTransfer(accountsStore.accounts.value, today),
              creating ?? undefined,
            )
            transfersStore.change(carried)
            navigate(TRANSFER_PATHS.new, { replace: true })
          }
          : undefined}
        recentCurrencies={accountsStore.currencies.value}
        offline={writable && !network.online.value}
        navigate={navigate}
      />
      <UnsavedGuard
        when={writable && store.unsaved.value}
        owns={(url) => isSpaPath(url.pathname)}
        navigate={navigate}
        labels={{
          title: t.t(`AccountsView.discardTitle`),
          message: entry ? t.t(`TransactionEditor.discard`) : t.t(`TransactionEditor.discardNew`),
          leave: t.t(`AccountsView.discardLeave`),
          stay: t.t(`AccountsView.discardStay`),
        }}
        onDiscard={() => store.closeForm()}
      />
    </>
  )
}

/** "Added by Anna, 12 Nov", or "Changed by …" once someone edited it: an entry's or a transfer's. */
export function Stamp(
  { entry, name, groupName, dataE2E = "transaction-stamp" }: {
    entry: { createdAt: string; updatedAt: string; version: number }
    name?: string
    groupName: string
    dataE2E?: string
  },
) {
  const t = useAppText()
  if (name === undefined) return <>{groupName}</>
  const changed = entry.version > 1
  return (
    <span data-e2e={dataE2E}>
      <Rich
        parts={t.parts(changed ? `TransactionEditor.changedBy` : `TransactionEditor.addedBy`, {
          name,
          date: ``,
        })}
        tags={{ date: () => <When at={changed ? entry.updatedAt : entry.createdAt} /> }}
      />
    </span>
  )
}
