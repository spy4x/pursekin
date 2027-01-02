/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { GroupRole } from "@domain/groups"
import { ImportError } from "@domain/imports"
import { checkRows, type ImportReadContext } from "@server/imports/import-kind.ts"
import { MAPPING, statementImportKind, type StatementOptions } from "./statement-import.ts"
import {
  answerOf,
  assertColumnsAsked,
  columnMapping,
  MAP_COLUMNS,
  statementFormat,
} from "./statement-file.ts"

const encode = (text: string) => new TextEncoder().encode(text)

const EUR: StatementOptions = {
  accountId: `00000000-0000-7000-8000-000000000001`,
  currency: `EUR`,
  expenseCategoryId: `00000000-0000-7000-8000-000000000002`,
  incomeCategoryId: `00000000-0000-7000-8000-000000000003`,
}

const SIGNED_HEADER = `Date,Description,Amount,Currency,Balance`
const UNKNOWN = `Datum;Text;Betrag;Saldo\n02.01.2026;Gehalt;2500,00;3500,00\n` +
  `03.01.2026;Laden;-84,37;3415,63\n`
const DAY_FIRST = `${SIGNED_HEADER}\n05/03/2026,Salary,"2,500.00",EUR,"3,500.00"\n` +
  `13/03/2026,Grocer,-84.37,EUR,"3,415.63"\n`
const WITH_CURRENCY = `Datum;Text;Betrag;Währung;Saldo\n` +
  `02.01.2026;Salary;2500,00;USD;3500,00\n` +
  `03.01.2026;Shop;-84,37;EUR;3415,63\n`

const CONTEXT: ImportReadContext = {
  tx: null as unknown as ImportReadContext[`tx`],
  importId: `0199a000-0000-7000-8000-000000000001`,
  groupId: `0199a000-0000-7000-8000-000000000002`,
  actorId: 1,
  options: null,
}

const LAYOUT = {
  header: [`Datum`, `Text`, `Betrag`, `Saldo`],
  rows: [[`02.01.2026`, `Gehalt`, `2500,00`, `3500,00`], [
    `03.01.2026`,
    `Laden`,
    `-84,37`,
    `3415,63`,
  ]],
  delimiter: `;` as const,
  headerLine: 1,
  encoding: `utf-8` as const,
}

const RAW = {
  headerKey: `0`.repeat(64),
  dateColumn: `0`,
  datePattern: `DD.MM.YYYY`,
  amountColumn: `2`,
  decimalMark: `,`,
}
const ANSWER = RAW as Parameters<typeof columnMapping>[0]

function check(rows: readonly (readonly string[])[], options: StatementOptions = EUR) {
  return checkRows(statementImportKind, rows, MAPPING, options)
}

async function answer(
  text: string,
  options: StatementOptions = EUR,
  formats: unknown[] = [],
) {
  const tx = (() => Promise.resolve(formats.map((profile) => ({ profile })))) as unknown
  return await statementImportKind.read(encode(text), {
    ...CONTEXT,
    tx: tx as ImportReadContext[`tx`],
    options,
  })
}

async function question(text: string, options: StatementOptions = EUR) {
  const read = await answer(text, options)
  if (!(`needsInput` in read)) throw new Error(`the read asked nothing`)
  expect(read.needsInput.reason).toBe(MAP_COLUMNS)
  return read.needsInput.payload as {
    headerKey: string
    headerLine: number
    header: string[]
    rows: string[][]
    guess: Record<string, string> | null
    datePatterns?: string[]
  }
}

function rowsRead(read: Awaited<ReturnType<typeof answer>>) {
  if (`needsInput` in read) throw new Error(`the read asked ${read.needsInput.reason}`)
  if (!read.ok) throw new Error(read.error)
  return read.value.rows
}

function mapped(headerKey: string): StatementOptions {
  return {
    ...EUR,
    columns: {
      headerKey,
      date: 0,
      datePattern: `DD.MM.YYYY`,
      amount: { column: 2 },
      memo: 1,
      balance: 3,
      decimalMark: `,`,
    },
  }
}

const refusal = async (raw: Record<string, string>) => {
  const { accountId, expenseCategoryId, incomeCategoryId } = EUR
  try {
    await statementImportKind.readOptions!(
      CONTEXT.tx,
      { accountId, expenseCategoryId, incomeCategoryId, ...RAW, ...raw },
      { groupId: CONTEXT.groupId, actorId: 1, role: GroupRole.EDITOR },
    )
  } catch (error) {
    return (error as { code?: string }).code
  }
}

Deno.test("statement answer: currencyColumn is kept in columnMapping, answerOf and statementFormat, and duplicate or out-of-bounds is refused", async () => {
  const withCurrency = { ...ANSWER, currencyColumn: `4` } as Parameters<typeof columnMapping>[0]
  const columns = columnMapping(withCurrency)!
  expect(columns).toMatchObject({ currency: 4 })
  const profile = statementFormat(columns, LAYOUT, `EUR`)
  expect(profile.currency).toEqual({ column: 4 })
  expect(answerOf(profile, `k`)).toMatchObject({ currencyColumn: `4` })
  expect(answerOf(statementFormat(columnMapping(ANSWER)!, LAYOUT, `EUR`), `k`))
    .not.toHaveProperty(`currencyColumn`)
  expect(await refusal({ currencyColumn: `2` })).toBe(`INVALID_REQUEST`)
  const asked = (() => Promise.resolve([{ width: 3, line: `1` }])) as unknown
  const tx = asked as Parameters<typeof assertColumnsAsked>[0]
  await expect(assertColumnsAsked(tx, CONTEXT.groupId, { ...columnMapping(ANSWER)!, currency: 3 }))
    .rejects.toBeInstanceOf(ImportError)
})

Deno.test("statement read: answering with currencyColumn refuses rows in another currency", async () => {
  const { headerKey } = await question(WITH_CURRENCY)
  const columns = {
    headerKey,
    date: 0,
    datePattern: `DD.MM.YYYY` as const,
    amount: { column: 2 },
    memo: 1,
    currency: 3,
    balance: 4,
    decimalMark: `,` as const,
  }
  const rows = rowsRead(await answer(WITH_CURRENCY, { ...EUR, columns }))
  expect(check(rows).result.rows[0].errors)
    .toEqual([{ code: `accountCurrency`, values: { held: `EUR`, stated: `USD` } }])
})

Deno.test("statement read: a saved format with a currency column keeps checking each row's currency", async () => {
  const { headerKey } = await question(WITH_CURRENCY)
  const withCol = statementFormat({
    headerKey,
    date: 0,
    datePattern: `DD.MM.YYYY`,
    amount: { column: 2 },
    memo: 1,
    currency: 3,
    balance: 4,
    decimalMark: `,`,
  }, {
    header: `Datum;Text;Betrag;Währung;Saldo`.split(`;`),
    rows: [],
    delimiter: `;`,
    headerLine: 1,
    encoding: `utf-8`,
  }, `EUR`)
  const rows = rowsRead(await answer(WITH_CURRENCY, EUR, [withCol]))
  expect(check(rows).result.rows[0].errors)
    .toEqual([{ code: `accountCurrency`, values: { held: `EUR`, stated: `USD` } }])

  const fixedCode = statementFormat(mapped(headerKey).columns!, {
    header: `Datum;Text;Betrag;Saldo`.split(`;`),
    rows: [],
    delimiter: `;`,
    headerLine: 1,
    encoding: `utf-8`,
  }, `USD`)
  const eurRows = rowsRead(await answer(UNKNOWN, EUR, [fixedCode]))
  expect(eurRows[0][2]).toBe(`EUR`)
})

Deno.test("statement read: a user-chosen currencyColumn wins over a built-in layout's currency", async () => {
  const text = `${SIGNED_HEADER}\n05/03/2026,GBP,"2,500.00",EUR,"3,500.00"\n` +
    `13/03/2026,GBP,-84.37,EUR,"3,415.63"\n`
  const { headerKey } = await question(text)
  const rows = rowsRead(
    await answer(text, {
      ...EUR,
      columns: {
        headerKey,
        date: 0,
        datePattern: `DD/MM/YYYY`,
        amount: { column: 2 },
        currency: 1,
        balance: 4,
      },
    }),
  )
  expect(check(rows).result.rows[0].errors)
    .toEqual([{ code: `accountCurrency`, values: { held: `EUR`, stated: `GBP` } }])
})

Deno.test("statement read: an ambiguous CSV omits datePattern from guess and sends rival datePatterns", async () => {
  const text = `Datum,Text,Betrag,Saldo\n03/05/2026,Salary,2500.00,3500.00\n` +
    `04/06/2026,Shop,-84.37,3415.63\n`
  const payload = await question(text)
  expect(payload.datePatterns).toEqual([`DD/MM/YYYY`, `MM/DD/YYYY`])
  expect(payload.guess?.datePattern).toBeUndefined()
  expect(await refusal({ datePattern: `` })).toBe(`INVALID_REQUEST`)
})

Deno.test("statement read: a built-in layout fallback with ambiguous dates omits datePattern and sends rival datePatterns", async () => {
  const text = `${SIGNED_HEADER}\n03/05/2026,Salary,2500.00,EUR,3500.00\n` +
    `04/06/2026,Shop,-84.37,EUR,3415.63\nTotal,,2415.63,,\n`
  const payload = await question(text)
  expect(payload.datePatterns).toEqual([`DD/MM/YYYY`, `MM/DD/YYYY`])
  expect(payload.guess?.datePattern).toBeUndefined()
})

Deno.test("statement read: an unambiguous CSV omits datePatterns and keeps guess.datePattern", async () => {
  const payload = await question(DAY_FIRST)
  expect(payload.datePatterns).toBeUndefined()
  expect(payload.guess?.datePattern).toBe(`DD/MM/YYYY`)
})
