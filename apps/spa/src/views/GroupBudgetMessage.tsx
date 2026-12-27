import { useEffect } from "preact/hooks"
import { createOnlineStatus } from "@spy4x/preact-signals/online"
import { useFormat } from "@spy4x/preact-ui/format"
import type { Translator } from "@spy4x/platform/universal/i18n"
import type { Formatters } from "@spy4x/time/format"
import { budgetMessageName, BudgetMessageSection } from "@ui/budgets/budget-message.tsx"
import { useAppText } from "@ui/shell/i18n.ts"
import { type BudgetMessageStore, budgetMessageStore } from "../state/budget-message.ts"
import { toasts } from "../state/toasts.ts"

const network = createOnlineStatus()

/** Saves the dialog's choice and, when it worked, says what it is in a toast. */
export async function saveBudgetMessageAndAnnounce(
  store: Pick<BudgetMessageStore, "save">,
  notices: Pick<typeof toasts, "success">,
  t: Translator<string>,
  format: Formatters,
): Promise<boolean> {
  const saved = await store.save()
  if (saved === null) return false
  notices.success({
    title: t.t(`BudgetMessage.section`),
    body: t.t(`BudgetMessage.saved`, { choice: budgetMessageName(t, format, saved.hour) }),
    dataE2E: "budget-message-saved",
  })
  return true
}

/** The "Daily budget message" section of a group's General tab: the member's own choice, any role. */
export function GroupBudgetMessage(
  { groupId, store = budgetMessageStore }: {
    groupId: string
    /** The store to read and save through; tests pass one over a fake server. */
    store?: BudgetMessageStore
  },
) {
  const t = useAppText()
  const format = useFormat()
  const ours = store.groupId.value === groupId
  useEffect(() => network.watch(), [])
  useEffect(() => {
    void store.open(groupId)
    return () => store.reset()
  }, [groupId])
  return (
    <BudgetMessageSection
      view={ours ? store.view.value : null}
      loadError={ours ? store.loadError.value : null}
      offline={!network.online.value}
      dialogOpen={ours && store.dialog.value !== null}
      choice={store.dialog.value?.hour ?? null}
      onOpen={() => store.openDialog()}
      onClose={() => store.closeDialog()}
      onChoose={(hour) => store.choose(hour)}
      onSave={() => void saveBudgetMessageAndAnnounce(store, toasts, t, format)}
      saving={store.saving.value}
      error={store.saveError.value}
    />
  )
}
