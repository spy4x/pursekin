import { useEffect, useState } from "preact/hooks"
import { useLocation, useSearch } from "wouter-preact"
import { UnsavedGuard } from "@spy4x/preact-ui/unsaved-guard"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { todayInTz } from "@spy4x/time/tz"
import type { PlanRefusal } from "@domain/billing"
import { canWrite, groupTimeZone } from "@domain/groups"
import { entryChange, type EntryFormReferences, TransactionKind } from "@domain/transactions"
import { RecurringEditorScreen } from "@ui/recurring/recurring-editor-screen.tsx"
import {
  hasRecurringErrors,
  newRecurringValue,
  NO_RECURRING_ERRORS,
  pairHasRate,
  type RecurringEditorErrors,
  type RecurringEditorValue,
  recurringErrors,
  recurringRequest,
  recurringValueOf,
  repeatFromEntry,
  repeatSentence,
} from "@ui/recurring/recurring-parts.tsx"
import { RECURRING_PATHS } from "@ui/shell/progressive.tsx"
import { useAppText } from "@ui/shell/i18n.ts"
import { accountsStore } from "../state/accounts.ts"
import { categoriesStore } from "../state/categories.ts"
import { groupsStore } from "../state/groups.ts"
import { householdSettingsStore } from "../state/household-settings.ts"
import { recurringStore } from "../state/recurring.ts"
import { RECURRING_MESSAGES, recurringPlan, recurringRefusal } from "../state/recurring-refusal.ts"
import { selectionStore } from "../state/selection.ts"
import { toasts } from "../state/toasts.ts"
import { prefillEntry, transactionsStore } from "../state/transactions.ts"
import { isSpaPath } from "./spa-paths.ts"
import { transactionAccounts, transactionCategories } from "./transaction-rows.ts"
import { recurringScreenRows } from "./recurring-rows.ts"

/**
 * Wires the repeating entry editor to the stores: `/recurring/new` makes a rule, prefilled from
 * the entry `?from=` names ("Repeat this" on a transaction) or else from the household's default
 * account; `/recurring/:ruleId` changes or deletes one. A save or a delete goes back to the list,
 * where a delete's Undo shows. Leaving with unsaved changes asks first.
 */
export function RecurringEditorView({ ruleId = null }: { ruleId?: string | null }) {
  const [, navigate] = useLocation()
  const t = useAppText()
  const store = recurringStore
  const groupId = selectionStore.groupId.value
  const fromId = new URLSearchParams(useSearch()).get(`from`)
  const scope = groupId === null ? null : `${groupId}:${ruleId ?? `new:${fromId ?? ``}`}`
  const [value, setValue] = useState<RecurringEditorValue | null>(null)
  const [initial, setInitial] = useState<RecurringEditorValue | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null)
  const [draftId, setDraftId] = useState(() => uuidV7())
  const [splitDropped, setSplitDropped] = useState(false)
  const [errors, setErrors] = useState<RecurringEditorErrors>(NO_RECURRING_ERRORS)
  const [plan, setPlan] = useState<PlanRefusal | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const active = loadedFor === scope
  const currentValue = active ? value : null
  const currentInitial = active ? initial : null
  const currentVersion = active ? loadedVersion : null
  const currentSplitDropped = active ? splitDropped : false
  useEffect(() => {
    setValue(null)
    setInitial(null)
    setLoadedFor(null)
    setLoadedVersion(null)
    setSplitDropped(false)
    setErrors(NO_RECURRING_ERRORS)
    setPlan(null)
    setDraftId(uuidV7())
  }, [scope])
  useEffect(() => {
    if (!groupId) return
    void store.open(groupId)
    void accountsStore.open(groupId)
    void categoriesStore.open(groupId)
    void householdSettingsStore.open(groupId)
    if (fromId) void transactionsStore.open(groupId)
  }, [groupId])
  const membership = groupId
    ? groupsStore.groups.value.find((group) => group.id === groupId)
    : undefined
  const writable = membership ? canWrite(membership.role) : false
  const timeZone = groupTimeZone(membership ?? {})
  const today = todayInTz(timeZone)
  const rulesReady = store.groupId.value === groupId && !store.loading.value
  const accountsReady = accountsStore.groupId.value === groupId && !accountsStore.loading.value
  const entriesReady = transactionsStore.groupId.value === groupId &&
    (transactionsStore.loaded.value || !transactionsStore.loading.value)
  const rule = ruleId === null ? undefined : store.rules.value.find((item) => item.id === ruleId)
  const source = fromId ? transactionsStore.byId.value.get(fromId) : undefined

  /** Fills the fields once what they start from is read: the rule, the entry or the accounts. */
  function start(next: RecurringEditorValue, version: number | null) {
    setValue(next)
    setInitial(next)
    setLoadedFor(scope)
    setLoadedVersion(version)
    setErrors(NO_RECURRING_ERRORS)
  }
  useEffect(() => {
    if (currentValue !== null || !membership) return
    if (ruleId !== null) {
      if (rule) start(recurringValueOf(rule), rule.version)
      return
    }
    if (!accountsReady || (fromId && !source && !entriesReady)) return
    setSplitDropped((source?.parts ?? []).length > 0)
    start(
      source ? repeatFromEntry(source) : newRecurringValue(
        prefillEntry({
          transactions: [],
          categories: [],
          accounts: accountsStore.accounts.value,
          userId: null,
          today,
        }),
        today,
      ),
      null,
    )
  }, [scope, ruleId, membership?.id, rule, accountsReady, entriesReady, source])

  const accounts = transactionAccounts(accountsStore.accounts.value)
  const categories = transactionCategories(categoriesStore.categories.value)
  const ratedCurrencies = householdSettingsStore.groupId.value === groupId
    ? (householdSettingsStore.view.value?.ratedCurrencies ?? null)
    : null
  const accountCurrency = accounts.find((candidate) => candidate.id === currentValue?.accountId)
    ?.currency ?? null
  const accountAmountRequired =
    pairHasRate(currentValue?.currency ?? null, accountCurrency, ratedCurrencies) === false
  const references: EntryFormReferences = {
    accountCurrency: (id) => accounts.find((account) => account.id === id)?.currency,
    categoryKind: (id) => categories.find((category) => category.id === id)?.kind,
  }
  const row = rule ? recurringScreenRows([rule], { t, accounts, categories, today }).rules[0] : null
  const dirty = currentValue !== null &&
    JSON.stringify(currentValue) !== JSON.stringify(currentInitial)
  const loading = (!membership && (groupsStore.loading.value || groupId === null)) ||
    (ruleId === null ? currentValue === null : !rule && !rulesReady)

  async function save() {
    if (!currentValue || !groupId) return
    const found = recurringErrors(currentValue, { accounts, categories }, {
      today: todayInTz(timeZone),
      existingStartDate: rule?.startDate,
      accountAmountRequired,
    })
    setErrors(found)
    setPlan(null)
    if (hasRecurringErrors(found)) return
    setSaving(true)
    try {
      const fields = recurringRequest(currentValue)
      if (ruleId !== null) {
        const version = currentVersion ?? rule?.version
        if (version === undefined) return
        await store.update({ ...fields, groupId, id: ruleId, version })
      } else {
        await store.create({ ...fields, groupId, id: draftId })
        setDraftId(uuidV7())
      }
      setInitial(currentValue)
      navigate(RECURRING_PATHS.list, { replace: ruleId === null })
      toasts.success({
        title: ruleId !== null
          ? t.t(`RecurringToasts.savedTitle`)
          : t.t(`RecurringToasts.createdTitle`),
        body: repeatSentence(currentValue, t) ?? ``,
        dataE2E: ruleId !== null ? `recurring-saved` : `recurring-created`,
      })
    } catch (cause) {
      const refusal = recurringRefusal(cause, RECURRING_MESSAGES.save)
      setPlan(recurringPlan(cause))
      setErrors(refusal)
      if (ruleId === null) return
      await store.refresh()
      const latest = store.rules.value.find((item) => item.id === ruleId)
      if (refusal.form === RECURRING_MESSAGES.conflict && latest) {
        const next = recurringValueOf(latest)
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
      <RecurringEditorScreen
        group={membership ? { id: membership.id, name: membership.name, canWrite: writable } : null}
        loading={loading}
        notFound={ruleId !== null && !rule && rulesReady && !!membership}
        rule={row}
        progress={rule
          ? { today, madeThrough: rule.madeThrough, skippedDates: rule.skippedDates }
          : null}
        value={currentValue ??
          (rule ? recurringValueOf(rule) : newRecurringValue(EMPTY_ENTRY, today))}
        onChange={(next) => {
          setValue((current) =>
            active && current
              ? entryChange(current, next, references, currentInitial ?? undefined)
              : current
          )
          if (`currency` in next || `accountId` in next) {
            setErrors((current) =>
              current.noRate ? { ...current, noRate: false, accountAmount: null } : current
            )
          }
        }}
        splitDropped={currentSplitDropped}
        accountAmountRequired={accountAmountRequired}
        errors={errors}
        plan={plan}
        accounts={accounts}
        categories={categories}
        words={t}
        saving={saving}
        dirty={dirty}
        onSave={() => void save()}
        onDelete={writable && rule && groupId
          ? async () => {
            setDeleting(true)
            try {
              const version = currentVersion ?? rule.version
              await store.delete({ groupId, id: rule.id, version })
              setInitial(currentValue)
              navigate(RECURRING_PATHS.list)
            } catch (cause) {
              const refusal = recurringRefusal(cause, RECURRING_MESSAGES.delete)
              setErrors(refusal)
              await store.refresh()
              const latest = store.rules.value.find((item) => item.id === rule.id)
              if (refusal.form === RECURRING_MESSAGES.conflict && latest) {
                const next = recurringValueOf(latest)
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
          message: t.t(`RecurringEditor.discard`),
          leave: t.t(`AccountsView.discardLeave`),
          stay: t.t(`AccountsView.discardStay`),
        }}
        onDiscard={() => setValue(currentInitial)}
      />
    </>
  )
}

/** The fields shown for the one render before the real ones are read. */
const EMPTY_ENTRY = {
  kind: TransactionKind.EXPENSE,
  amount: null,
  currency: null,
  accountId: null,
  categoryId: null,
  memo: ``,
}
