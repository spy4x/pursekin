/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { zipSync } from "fflate"
import { checkRows, readRows } from "@server/imports/import-kind.ts"
import { ynabCsv, ynabZip } from "./history-fixtures.ts"
import { detectHistoryFormat, historyImportKind, type HistoryValue } from "./history-import.ts"

const encode = (text: string) => new TextEncoder().encode(text)
const COMMAS = ynabCsv(`12,34€`, `1.500,00€`)
/** The register as YNAB writes it for a euro plan: tabs between the quoted cells. */
const TABS = encode(new TextDecoder().decode(COMMAS).replaceAll(`","`, `"\t"`))

async function read(bytes: Uint8Array) {
  const currency = `EUR`
  const result = await readRows(historyImportKind, bytes, {
    tx: null as never,
    importId: `0199a000-0000-7000-8000-000000000001`,
    groupId: `0199a000-0000-7000-8000-000000000002`,
    actorId: 1,
    options: { currency },
  })
  if (!result.ok) return result.error
  const mapping = Object.fromEntries(historyImportKind.fields.map(({ key }, index) => [key, index]))
  const checked = checkRows(historyImportKind, result.value.rows, mapping, { currency })
  expect(checked.result.rows).toEqual([])
  return (checked.values as HistoryValue[]).map(({ kind, amount, currency }) => ({
    kind,
    amount,
    currency,
  }))
}

const FILES: [string, Uint8Array][] = [
  [`commas`, COMMAS],
  [`tabs`, TABS],
  [`a zip with a Register.csv`, ynabZip(COMMAS)],
  [
    `a zip with a Register.tsv`,
    zipSync({
      "Home as of 2024-03-20 Plan.tsv": encode(`"Month"\t"Category"\n`),
      "Home as of 2024-03-20 Register.tsv": TABS,
    }),
  ],
]

for (const [name, bytes] of FILES) {
  Deno.test(`history import: YNAB's euro register in ${name} keeps its amounts`, async () => {
    expect(await read(bytes)).toEqual([
      { kind: `entry`, amount: -1234, currency: `EUR` },
      { kind: `transfer`, amount: 10000, currency: `EUR` },
      { kind: `entry`, amount: 150000, currency: `EUR` },
    ])
  })
}

Deno.test("history import: a tab-separated file of no known app is refused", async () => {
  const file = encode(`Date\tAmount\n2024-01-01\t12,34€\n`)
  expect(detectHistoryFormat(TABS)).toBe(`ynab`)
  expect(detectHistoryFormat(file)).toBe(`unknown`)
  expect(await read(file)).toContain(`not an export Pursekin reads`)
})
