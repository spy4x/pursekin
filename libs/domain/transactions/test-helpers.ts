import { type ExchangeRate } from "@spy4x/platform/universal/money"
import { type EntryRateLookup, type TransactionFields } from "./fields.ts"
import { TransactionKind } from "./transaction.ts"

export const groupId = "019a5b0e-1af5-7f04-8ae4-b1ee5d111002"
export const id = "019a5b0e-1af5-7f04-8ae4-b1ee5d113001"
export const accountId = "019a5b0e-1af5-7f04-8ae4-b1ee5d112001"
export const categoryId = "019a5b0e-1af5-7f04-8ae4-b1ee5d114001"
export const base = {
  groupId,
  id,
  accountId,
  categoryId,
  kind: TransactionKind.EXPENSE,
  amount: 1234,
  currency: "USD",
}

export function rate(
  base: string,
  quote: string,
  value: string,
  date = "2026-11-01",
): ExchangeRate {
  return { base, quote, rate: value, date, source: "test" }
}

/** A lookup that answers from `table`, keyed `BASE:QUOTE:DATE`, and records every call. */
export function lookupFrom(table: Record<string, string>): EntryRateLookup & { calls: string[] } {
  const calls: string[] = []
  const lookup = (base: string, quote: string, date: string) => {
    calls.push(`${base}:${quote}:${date}`)
    const value = table[`${base}:${quote}:${date}`]
    return Promise.resolve(value === undefined ? null : rate(base, quote, value, date))
  }
  return Object.assign(lookup, { calls })
}

/** The code of the error `run` throws, or `undefined` when it does not throw. */
export function codeOf(run: () => unknown): string | undefined {
  try {
    run()
  } catch (error) {
    return (error as { code?: string }).code
  }
}

/** The code `promise` rejects with, or `undefined` when it resolves. */
export async function asyncCodeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise
  } catch (error) {
    return (error as { code?: string }).code
  }
}

export const fields = (overrides: Partial<TransactionFields> = {}): TransactionFields => ({
  accountId,
  categoryId,
  kind: TransactionKind.EXPENSE,
  amount: 1000,
  currency: "USD",
  memo: "",
  date: "2026-11-05",
  ...overrides,
})
