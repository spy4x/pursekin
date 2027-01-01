/**
 * The positions import kind on the import pages (`docs/imports.md`, "The positions kind"): the
 * investment account the file's positions go into, chosen before the upload. The pages stay the
 * generic ones; once saved, "Go to" and "Show removed" lead to that account's page.
 *
 * @module
 */
import type { JSX } from "preact"
import { Button } from "@spy4x/preact-ui/button"
import { Field } from "@spy4x/preact-ui/field"
import { Notice } from "@spy4x/preact-ui/notice"
import type { Translator } from "@spy4x/platform/universal/i18n"
import { AccountKind } from "@domain/accounts"
import { canWrite } from "@domain/groups"
import { POSITION_IMPORT_KIND } from "@domain/positions"
import { useAppText } from "../shell/i18n.ts"
import type { ImportKindView, ImportKindWords, ImportOptions } from "../imports/import-kinds.ts"
import { ACCOUNT_PATHS } from "../shell/progressive.tsx"
import type { StatementImportData } from "../imports/statement-import.tsx"

/** The positions kind's words, every key written out so the catalog check finds it. */
function positionWords(t: Translator<string>): ImportKindWords {
  const fields: Record<string, string> = {
    ticker: t.t(`ImportPositions.fieldTicker`),
    exchange: t.t(`ImportPositions.fieldExchange`),
    quantity: t.t(`ImportPositions.fieldQuantity`),
    averageCost: t.t(`ImportPositions.fieldAverageCost`),
    currency: t.t(`ImportStatement.fieldCurrency`),
  }
  return {
    title: t.t(`ImportPositions.title`),
    submit: (count) => t.t(`ImportPositions.submit`, { count }),
    committing: (count) => t.t(`ImportPositions.committing`, { count }),
    committingUncounted: t.t(`ImportPositions.committingUncounted`),
    committed: (count) => t.t(`ImportPositions.committed`, { count }),
    undoTitle: (count) => t.t(`ImportPositions.undoTitle`, { count }),
    undoText: () => t.t(`ImportPositions.undoText`),
    undoConfirm: (count) => t.t(`ImportPositions.undoConfirm`, { count }),
    undone: (count) => t.t(`ImportPositions.undone`, { count }),
    showRemoved: t.t(`ImportPositions.goTo`),
    goTo: t.t(`ImportPositions.goTo`),
    viewerTitle: t.t(`ImportPositions.viewerTitle`),
    field: (key, label) => fields[key] ?? label,
  }
}

interface OptionsFormProps {
  data: StatementImportData
  value: ImportOptions
  onChange(value: ImportOptions): void
  disabled: boolean
}

/** The account the positions go into: the household's live investment accounts. */
function OptionsForm({ data, value, onChange, disabled }: OptionsFormProps): JSX.Element {
  const t = useAppText()
  const accounts = data.accounts.filter((account) =>
    account.kind === AccountKind.INVESTMENT && !account.archived || account.id === value.accountId
  )
  return (
    <>
      {accounts.length === 0 && (
        <div data-e2e="position-import-no-accounts">
          <Notice
            action={
              <Button href={ACCOUNT_PATHS.new} navigate={data.navigate} variant="outline">
                {t.t(`ImportStatement.addAccount`)}
              </Button>
            }
          >
            {t.t(`ImportPositions.noAccounts`)}
          </Notice>
        </div>
      )}
      <Field
        id="position-import-account"
        label={t.t(`ImportStatement.account`)}
        hint={t.t(`ImportPositions.accountHint`)}
        required
      >
        <select
          class="pc-select"
          name="accountId"
          data-e2e="position-import-account"
          value={value.accountId ?? ``}
          disabled={disabled}
          onChange={(event) => onChange({ accountId: event.currentTarget.value })}
        >
          <option value="">{t.t(`ImportStatement.chooseAccount`)}</option>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {`${account.name} · ${account.currency}`}
            </option>
          ))}
        </select>
      </Field>
    </>
  )
}

/** The account an open import saved into, from the options the server stored. */
function savedAccountId(saved: unknown): string | null {
  const id = (saved as { accountId?: unknown } | null | undefined)?.accountId
  return typeof id === `string` ? id : null
}

/** The positions kind as the import pages draw it, with the household's `data`. */
export function positionImportView(data: StatementImportData): ImportKindView {
  const accountId = savedAccountId(data.saved)
  const account = { href: accountId ? ACCOUNT_PATHS.account(accountId) : ACCOUNT_PATHS.list }
  return {
    limits: POSITION_IMPORT_KIND,
    canCreate: canWrite,
    restoreDays: 0,
    href: account.href,
    // An undo deletes the positions: the account's page shows what is left.
    removed: account,
    words: positionWords,
    options: {
      initial: { accountId: `` },
      render: (props) => <OptionsForm data={data} {...props} />,
      ready: (value) => !!value.accountId,
    },
  }
}
