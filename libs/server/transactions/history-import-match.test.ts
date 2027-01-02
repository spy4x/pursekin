/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { type HistoryValue, planHistory, type StoredAccount } from "./history-import.ts"

const entry = (account: { name: string; iban?: string | null }): HistoryValue => ({
  kind: `entry`,
  date: `2024-03-01`,
  amount: -1234,
  currency: `EUR`,
  account: { name: account.name, iban: account.iban ?? null, type: `asset` },
  to: null,
  foreignAmount: null,
  foreignCurrency: null,
  category: `Food`,
  memo: `Cafe`,
})

const account = (id: string, name: string, aliases: string[] = []): StoredAccount => ({
  id,
  name,
  currency: `EUR`,
  aliases,
})

Deno.test("planHistory: matches an account by IBAN even when renamed and alias differs", () => {
  const stored = [
    account(`0199a000-0000-7000-8000-000000000001`, `Renamed`, [
      `DE00123456780000000001`,
      `Old name`,
    ]),
  ]
  const plan = planHistory(
    [entry({ name: `Different`, iban: `DE00123456780000000001` })],
    stored,
    [],
  )
  expect(plan.accounts).toEqual([])
  expect(plan.rows[0].account).toEqual({ existing: stored[0].id })
})

Deno.test("planHistory: matches an account by current name before another account's alias", () => {
  const byAlias = account(`0199a000-0000-7000-8000-000000000001`, `Renamed`, [`Checking`])
  const byName = account(`0199a000-0000-7000-8000-000000000002`, `Checking`, [])
  const plan = planHistory([entry({ name: `Checking` })], [byAlias, byName], [])
  expect(plan.accounts).toEqual([])
  expect(plan.rows[0].account).toEqual({ existing: byName.id })
})

Deno.test("planHistory: matches a renamed account by its non-IBAN alias case-insensitively", () => {
  const stored = [account(`0199a000-0000-7000-8000-000000000001`, `Main Bank`, [`Checking`])]
  const plan = planHistory([entry({ name: `  cHeCkInG  ` })], stored, [])
  expect(plan.accounts).toEqual([])
  expect(plan.rows[0].account).toEqual({ existing: stored[0].id })
})

Deno.test("planHistory: first account in order wins when multiple accounts share an alias", () => {
  const first = account(`0199a000-0000-7000-8000-000000000001`, `First`, [`Shared`])
  const second = account(`0199a000-0000-7000-8000-000000000002`, `Second`, [`shared`])
  const plan = planHistory([entry({ name: `Shared` })], [first, second], [])
  expect(plan.accounts).toEqual([])
  expect(plan.rows[0].account).toEqual({ existing: first.id })
})
