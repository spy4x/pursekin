import type { TransactionEditorValue } from "./transaction-editor-screen.tsx"

/** The field of the form that each error is about. */
const FIELD_OF = {
  amount: `amount`,
  currency: `currency`,
  accountAmount: `accountAmount`,
  account: `accountId`,
  category: `categoryId`,
  date: `date`,
  memo: `memo`,
  parts: `parts`,
} as const

type FieldErrorName = keyof typeof FIELD_OF
type FormFields = Pick<TransactionEditorValue, (typeof FIELD_OF)[FieldErrorName]>

/**
 * The editor's errors after a change: what was said about a field that changed no longer holds, so
 * it goes, and the next save checks the field again. While the server has no rate for the date
 * (`noRate`), the account amount stays required whatever is typed into it.
 */
export function errorsAfterChange<E extends Record<FieldErrorName, unknown> & { noRate: boolean }>(
  errors: E,
  before: FormFields,
  after: FormFields,
): E {
  const changed = (Object.keys(FIELD_OF) as FieldErrorName[]).filter((name) =>
    before[FIELD_OF[name]] !== after[FIELD_OF[name]] && !(name === `accountAmount` && errors.noRate)
  )
  return { ...errors, ...Object.fromEntries(changed.map((name) => [name, null])) }
}
