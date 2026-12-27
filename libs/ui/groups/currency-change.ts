import { useState } from "preact/hooks"
import { useFormat } from "@spy4x/preact-ui/format"
import { formatMoney } from "@spy4x/platform/universal/money-core"
import { amountDecimals } from "@domain/money"
import { balanceInCurrency } from "../accounts/account-editor-screen.tsx"
import { useAppText } from "../shell/i18n.ts"

/**
 * A form's currency change that keeps each amount's value: 150.00 USD is 150 JPY, never 15000 JPY.
 * An amount the new currency cannot hold exactly (150.55 USD in JPY) is cleared, and `cleared[key]`
 * says so until the person types in that field or changes the currency again.
 */
export function useCurrencyChange<K extends string>(
  value: { currency: string } & Record<K, number | null>,
  keys: readonly K[],
  change: (next: { currency: string } & Record<K, number | null>) => void,
) {
  const t = useAppText()
  const { locale } = useFormat()
  const [cleared, setCleared] = useState<Partial<Record<K, string>>>({})
  return {
    cleared,
    /** The person typed in the field: its message goes. */
    typed(key: K): void {
      setCleared(({ [key]: _, ...rest }) => rest as Partial<Record<K, string>>)
    },
    changeCurrency(currency: string | null): void {
      if (currency === null) return
      const next: Record<string, number | string | null> = { currency }
      const notes: Partial<Record<K, string>> = {}
      for (const key of keys) {
        const amount = value[key]
        const kept = balanceInCurrency(amount, value.currency, currency)
        next[key] = kept ?? null
        if (kept === undefined && amount !== null) {
          notes[key] = t.t(`MoneyField.amountCleared`, {
            amount: formatMoney(amount, value.currency, locale, {
              decimals: amountDecimals(value.currency),
            }),
            currency,
          })
        }
      }
      setCleared(notes)
      change(next as { currency: string } & Record<K, number | null>)
    },
  }
}
