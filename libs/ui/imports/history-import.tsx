/**
 * The app history import kind on the import pages (`docs/imports.md`, "The app history kind"): the
 * apps whose exports it reads and the export's currency above the picker, and, in "Check the
 * rows", the household's account and category each row goes to, or "New: …" for one the save
 * creates. The server takes no choice for those, so they are shown, never offered.
 *
 * @module
 */
import type { JSX } from "preact"
import { useMemo } from "preact/hooks"
import { CurrencyField } from "@spy4x/preact-ui/currency-field"
import { Field } from "@spy4x/preact-ui/field"
import { currencyOptions } from "@spy4x/platform/universal/money-core"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { canWrite } from "@domain/groups"
import { APP_HISTORY_IMPORT_KIND, TRANSACTION_RESTORE_DAYS } from "@domain/transactions"
import { useAppText } from "../shell/i18n.ts"
import type { ImportKindView, ImportKindWords, ImportOptions } from "./import-kinds.ts"
import { TRANSACTION_PATHS } from "../shell/progressive.tsx"
import type { StatementImportData } from "./statement-import.tsx"
import { categoryLabel } from "../transactions/transaction-parts.tsx"

/** The apps whose exports the server's kind reads, by their own names, which stay untranslated. */
export const HISTORY_APPS: readonly string[] = [
  `Firefly III`,
  `YNAB`,
  `Actual Budget`,
  `Wallet by BudgetBakers`,
  `Toshl`,
  `Spendee`,
  `Cashew`,
  `Zenmoney`,
]

/** What the server's review suggests for a record the save creates (`NEW_RECORD`). */
const NEW_RECORD = `new`

/** The review's suggestion key of each column that names an account or a category. */
const SUGGESTED: Record<string, string> = {
  account: `accountId`,
  toAccount: `toAccountId`,
  category: `categoryId`,
}

/** The app history kind's words, every key written out so the catalog check finds it. */
function historyWords(t: Translator<string>): ImportKindWords {
  const fields: Record<string, string> = {
    kind: t.t(`ImportHistory.fieldKind`),
    date: t.t(`ImportStatement.fieldDate`),
    amount: t.t(`ImportStatement.fieldAmount`),
    wholeAmount: t.t(`ImportHistory.fieldWholeAmount`),
    currency: t.t(`ImportStatement.fieldCurrency`),
    account: t.t(`ImportHistory.fieldAccount`),
    accountIban: t.t(`ImportHistory.fieldAccountIban`),
    accountType: t.t(`ImportHistory.fieldAccountType`),
    toAccount: t.t(`ImportHistory.fieldToAccount`),
    toAccountIban: t.t(`ImportHistory.fieldToAccountIban`),
    toAccountType: t.t(`ImportHistory.fieldToAccountType`),
    foreignAmount: t.t(`ImportHistory.fieldForeignAmount`),
    foreignCurrency: t.t(`ImportHistory.fieldForeignCurrency`),
    category: t.t(`ImportStatement.fieldCategory`),
    payee: t.t(`ImportStatement.fieldPayee`),
    description: t.t(`ImportHistory.fieldDescription`),
    notes: t.t(`ImportHistory.fieldNotes`),
    line: t.t(`ImportHistory.fieldLine`),
    twoDecimalAmount: t.t(`ImportHistory.fieldTwoDecimalAmount`),
  }
  return {
    title: t.t(`ImportHistory.title`),
    submit: (count) => t.t(`ImportHistory.submit`, { count }),
    committing: (count) => t.t(`ImportHistory.committing`, { count }),
    committingUncounted: t.t(`ImportHistory.committingUncounted`),
    committed: (count) => t.t(`ImportHistory.committed`, { count }),
    undoTitle: (count) => t.t(`ImportHistory.undoTitle`, { count }),
    undoText: (days) => t.t(`ImportHistory.undoText`, { count: days }),
    undoConfirm: (count) => t.t(`ImportHistory.undoConfirm`, { count }),
    // No total: the undo keeps what was used since and skips entries deleted since.
    undone: () => t.t(`ImportHistory.undone`),
    showRemoved: t.t(`ImportStatement.showRemoved`),
    goTo: t.t(`ImportStatement.goTo`),
    viewerTitle: t.t(`ImportHistory.viewerTitle`),
    field: (key, label) => fields[key] ?? label,
  }
}

interface OptionsFormProps {
  value: ImportOptions
  onChange(value: ImportOptions): void
  disabled: boolean
}

/**
 * The part above the picker: the apps whose exports it reads, each with the export to make, then
 * the export's currency, which
 * only a YNAB or Actual Budget export needs. Cleared, the upload sends no option at all, since
 * the server refuses an empty currency and uses the household's own.
 */
function OptionsForm({ value, onChange, disabled }: OptionsFormProps): JSX.Element {
  const t = useAppText()
  const options = useMemo(() => currencyOptions(t.language, []), [t.language])
  // The export to make in each app; the phone apps share one.
  const exports: Record<string, string> = {
    "Firefly III": t.t(`ImportHistory.exportFirefly`),
    "YNAB": t.t(`ImportHistory.exportYnab`),
    "Actual Budget": t.t(`ImportHistory.exportActual`),
  }
  const csv = t.t(`ImportHistory.exportCsv`)
  return (
    <>
      <div class="flex flex-col gap-2 text-sm">
        <p>{t.t(`ImportHistory.apps`)}</p>
        <ul class="list-disc ps-6" data-e2e="history-apps">
          {HISTORY_APPS.map((app) => (
            <li key={app}>
              <span translate={false} data-e2e="history-app">{app}</span> — {exports[app] ?? csv}
            </li>
          ))}
        </ul>
      </div>
      <Field
        id="history-currency"
        label={t.t(`ImportHistory.currency`)}
        hint={t.t(`ImportHistory.currencyHint`)}
      >
        {(wiring) => (
          // The field takes no `disabled`; a disabled fieldset disables its input and buttons.
          <fieldset class="contents" disabled={disabled} data-e2e="history-currency">
            <CurrencyField
              id={wiring.id}
              aria-describedby={wiring["aria-describedby"]}
              value={value.currency || null}
              onChange={(code) => onChange(code ? { currency: code } : {})}
              options={options}
            />
          </fieldset>
        )}
      </Field>
    </>
  )
}

/** The name a review's `suggestion` stands for, or `null` for none this device can name. */
function suggestedName(
  t: Translator<string>,
  data: StatementImportData,
  field: string,
  suggestion: string,
  text: string,
): string | null {
  if (suggestion === NEW_RECORD) return t.t(`ImportHistory.newRecord`, { name: text })
  if (field === `category`) {
    const category = data.categories.find((candidate) => candidate.id === suggestion)
    return category ? categoryLabel(category, data.categories) : null
  }
  return data.accounts.find((account) => account.id === suggestion)?.name ?? null
}

/** The suggestion of `field` in one row, as its name in the person's language. */
function SuggestedName(
  { data, field, suggestion, text }: {
    data: StatementImportData
    field: string
    suggestion: string
    text: string
  },
): JSX.Element {
  const t = useAppText()
  // An id this device has not read yet shows the file's own name, never the id.
  return <>{suggestedName(t, data, field, suggestion, text) ?? text}</>
}

/** The app history kind as the import pages draw it, with the household's `data`. */
export function historyImportView(data: StatementImportData): ImportKindView {
  return {
    limits: APP_HISTORY_IMPORT_KIND,
    canCreate: canWrite,
    restoreDays: TRANSACTION_RESTORE_DAYS,
    href: TRANSACTION_PATHS.list,
    // An undo moves the entries to the deleted transactions, which have their own page.
    removed: { href: TRANSACTION_PATHS.deleted },
    words: historyWords,
    fixedColumns: true,
    options: {
      initial: {},
      render: (props) => <OptionsForm {...props} />,
      ready: () => true,
    },
    review: {
      cell(field, { row, text }) {
        const key = SUGGESTED[field]
        const suggestion = key ? row.suggestions[key] : undefined
        if (!suggestion) return null
        return <SuggestedName data={data} field={field} suggestion={suggestion} text={text} />
      },
    },
  }
}
