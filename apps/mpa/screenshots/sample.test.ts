import { describe, it } from "@std/testing/bdd"
import { expect } from "@std/expect"
import { householdTotal } from "@domain/accounts"
import { formatMoney } from "@spy4x/platform/universal/money"
import en from "../../../i18n/site/en.ts"
import {
  SAMPLE_ACCOUNTS,
  SAMPLE_BALANCES,
  SAMPLE_ENTRIES,
  SAMPLE_NOW,
  SAMPLE_RATES,
  SAMPLE_TOTAL,
  SAMPLE_TRANSFER,
} from "./sample.ts"

/** Each account's balance once the entries and the transfer are in. */
function balances() {
  return SAMPLE_ACCOUNTS.map(({ name, currency, startingBalance }) => {
    let balance: number = startingBalance
    if (name === `Salary account`) {
      for (const entry of SAMPLE_ENTRIES) {
        const amount = `accountAmount` in entry ? entry.accountAmount : entry.amount
        balance += entry.kind === 2 ? amount : -amount
      }
      balance -= SAMPLE_TRANSFER.sentAmount
    }
    if (name === `Thai bank`) balance += SAMPLE_TRANSFER.receivedAmount
    return { name, currency, balance }
  })
}

/** An amount as the English accounts screen writes it, with plain spaces. */
const shown = (amount: number, currency: string) =>
  formatMoney(amount, currency, `en-GB`).replace(/\s/g, ` `)

describe(`the website's sample household`, () => {
  it(`shows the balances its entries add up to`, () => {
    for (const { name, currency, balance } of balances()) {
      expect(shown(balance, currency)).toBe(SAMPLE_BALANCES[name])
    }
  })

  it(`totals those balances at the fixed rates`, () => {
    const date = SAMPLE_NOW.toISOString().slice(0, 10)
    const rates = new Map(
      Object.entries(SAMPLE_RATES).map((
        [quote, rate],
      ) => [quote, { base: `EUR`, quote, rate, date, source: `sample` }]),
    )
    const total = householdTotal(balances(), `EUR`, rates)
    expect(shown(total.amount!, `EUR`)).toBe(SAMPLE_TOTAL)
  })

  it(`names the same accounts and balances in the accounts picture's words`, () => {
    for (const [name, balance] of Object.entries(SAMPLE_BALANCES)) {
      expect(en[`FeaturePageMultiCurrency.alt`]).toContain(`${name} ${balance}`)
    }
  })
})
