/**
 * The manual rate value an entry or transfer save sends: the typed amount when set, `null` to clear
 * an unchanged saved manual rate or while an offline clear still waits for conversion, or
 * `undefined` to omit the field so the server keeps what it stored.
 */
export function manualRateValue(
  across: boolean,
  isUpdate: boolean,
  current: number | null,
  base: number | null,
  moneyUnchanged: boolean,
  waitingForRate: boolean,
): number | null | undefined {
  if (!across) return undefined
  if (current !== null) return current
  return isUpdate && ((moneyUnchanged && base !== null) || waitingForRate) ? null : undefined
}

/**
 * The `accountAmount` field an entry save carries ({@link manualRateValue}).
 */
export function transactionRateField(
  converted: boolean,
  current: {
    id: string | null
    accountAmount: number | null
    accountId: string | null
    amount: number | null
    currency: string | null
    date: string
    base: {
      accountAmount: number | null
      accountId: string | null
      amount: number | null
      currency: string | null
      date: string
    }
  },
  existing: { converted: boolean; accountAmount: number } | undefined,
): { accountAmount?: number | null } {
  const moneyUnchanged = current.accountId === current.base.accountId &&
    current.amount === current.base.amount && current.currency === current.base.currency &&
    current.date === current.base.date
  const value = manualRateValue(
    converted,
    current.id !== null,
    current.accountAmount,
    current.base.accountAmount,
    moneyUnchanged,
    Boolean(existing?.converted && existing.accountAmount === 0),
  )
  return value === undefined ? {} : { accountAmount: value }
}

/**
 * The `receivedAmount` field a transfer save carries ({@link manualRateValue}).
 */
export function transferRateField(
  across: boolean,
  current: {
    id: string | null
    receivedAmount: number | null
    fromAccountId: string | null
    toAccountId: string | null
    sentAmount: number | null
    date: string
    base: {
      receivedAmount: number | null
      fromAccountId: string | null
      toAccountId: string | null
      sentAmount: number | null
      date: string
    }
  },
  existing: { converted: boolean; receivedAmount: number } | undefined,
): { receivedAmount?: number | null } {
  const moneyUnchanged = current.fromAccountId === current.base.fromAccountId &&
    current.toAccountId === current.base.toAccountId &&
    current.sentAmount === current.base.sentAmount && current.date === current.base.date
  const value = manualRateValue(
    across,
    current.id !== null,
    current.receivedAmount,
    current.base.receivedAmount,
    moneyUnchanged,
    Boolean(existing?.converted && existing.receivedAmount === 0),
  )
  return value === undefined ? {} : { receivedAmount: value }
}
