/**
 * The website's sample household: the money every picture and clip shows, on one date and at fixed
 * exchange rates, so the same accounts always add up to the same total. `capture.ts` writes it into
 * the stack and checks the screens against it; `sample.test.ts` checks the arithmetic. Invented.
 */

/** The moment the pictures and clips are taken at: the browser's clock and the entries' day. */
export const SAMPLE_NOW = new Date(`2026-12-15T12:00:00Z`)

/** What one euro buys, stored as the only rates the stack holds, dated `SAMPLE_NOW`. */
export const SAMPLE_RATES = { USD: `1.17`, GBP: `0.87`, THB: `36.5` } as const

/** The accounts and their starting balances, in each currency's smallest unit. */
export const SAMPLE_ACCOUNTS = [
  { name: `Salary account`, kind: 2, currency: `EUR`, startingBalance: 420_000 },
  { name: `Dollar savings`, kind: 4, currency: `USD`, startingBalance: 1_250_000 },
  { name: `London account`, kind: 2, currency: `GBP`, startingBalance: 184_000 },
  { name: `Thai bank`, kind: 2, currency: `THB`, startingBalance: 8_650_000 },
] as const

/** The payments and income, all from the Salary account. `kind` 1 spends, 2 earns. */
export const SAMPLE_ENTRIES = [
  { category: `Salary`, kind: 2, amount: 380_000, currency: `EUR`, memo: `Monthly salary` },
  { category: `Rent`, kind: 1, amount: 110_000, currency: `EUR`, memo: `Rent` },
  { category: `Groceries`, kind: 1, amount: 28_640, currency: `EUR`, memo: `Weekly groceries` },
  {
    category: `Travel`,
    kind: 1,
    amount: 185_000,
    currency: `THB`,
    accountAmount: 4_920,
    memo: `Hotel in Bangkok`,
  },
  {
    category: `Travel`,
    kind: 1,
    amount: 8_400,
    currency: `GBP`,
    accountAmount: 9_860,
    memo: `Train in London`,
  },
] as const

/** Money moved from the Salary account to the Thai bank. */
export const SAMPLE_TRANSFER = {
  sentAmount: 50_000,
  receivedAmount: 1_825_000,
  memo: `Money for Bangkok`,
} as const

/** The month's limits, in euro cents. */
export const SAMPLE_LIMITS = { Groceries: 25_000, Rent: 120_000, Travel: 40_000 } as const

/** Each account's balance as its screen writes it. */
export const SAMPLE_BALANCES: Record<typeof SAMPLE_ACCOUNTS[number]["name"], string> = {
  "Salary account": `€5,965.80`,
  "Dollar savings": `US$12,500.00`,
  "London account": `£1,840.00`,
  "Thai bank": `THB 104,750.00`,
}

/** The household's total at `SAMPLE_RATES`, as the accounts screen writes it. */
export const SAMPLE_TOTAL = `€21,634.36`
