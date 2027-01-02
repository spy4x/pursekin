import { useEffect } from "preact/hooks"
import type { StatementImportData } from "@ui/imports/statement-import.tsx"
import type { Navigate } from "@ui/shell/progressive.tsx"
import { accountsStore } from "../state/accounts.ts"
import { categoriesStore } from "../state/categories.ts"
import { siteOrigin } from "../state/demo.ts"
import { importsStore } from "../state/imports.ts"
import { createStatementAiPort } from "../state/statement-ai.ts"
import { callCommandOverHttp, callQuery } from "../modules.ts"
import { transactionsStore } from "../state/transactions.ts"
import { HELP_SLUGS, helpHref } from "./help-href.ts"
import { transactionCategories } from "./transaction-rows.ts"

/**
 * What the bank statement kind of the import pages reads from the app: the selected household's
 * accounts and categories, opened here so the form and the review have them, and the account of
 * an entry a transfer proposal names. `saved` is the open import's stored options, and
 * `importId` the open import, which the AI read of its columns asks about.
 */
export function useStatementImportData(
  groupId: string | null,
  { saved, importId, navigate }: {
    saved?: unknown
    importId?: string
    navigate?: Navigate
  },
): StatementImportData {
  useEffect(() => {
    if (!groupId) return
    void accountsStore.open(groupId)
    void categoriesStore.open(groupId)
    void transactionsStore.open(groupId)
  }, [groupId])
  return {
    accounts: accountsStore.accounts.value.map((account) => ({
      id: account.id,
      name: account.name,
      currency: account.currency,
      kind: account.kind,
      archived: account.archivedAt !== null,
      isDefault: account.isDefault,
    })),
    categories: transactionCategories(categoriesStore.categories.value),
    saved,
    entryAccount(entryId) {
      const entry = transactionsStore.byId.value.get(entryId)
      return entry ? accountsStore.byId.value.get(entry.accountId)?.name ?? null : null
    },
    navigate,
    helpHref: helpHref(siteOrigin.value, HELP_SLUGS.importStatement),
    ai: groupId && importId
      ? createStatementAiPort(
        groupId,
        importId,
        { query: callQuery, command: callCommandOverHttp },
        () => importsStore.refresh(),
      )
      : undefined,
  }
}
