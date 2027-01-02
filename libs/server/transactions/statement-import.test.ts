/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { BANK_STATEMENT_IMPORT_KIND } from "@domain/transactions"
import { GroupRole } from "@domain/groups"
import { IMPORT_INPUT_PAYLOAD_MAX_BYTES, ImportError } from "@domain/imports"
import { checkRows, type ImportReadContext, readRows } from "@server/imports/import-kind.ts"
import {
  type Counterpart,
  counterpartFits,
  createStatementImportKind,
  MAPPING,
  SKIP_TRANSFER,
  statementImportKind,
  type StatementOptions,
  type StatementValue,
  transferSides,
} from "./statement-import.ts"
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

/** What the flow hands a read; the statement kind reads only the bytes, so no transaction is needed. */
const CONTEXT: ImportReadContext = {
  tx: null as unknown as ImportReadContext[`tx`],
  importId: `0199a000-0000-7000-8000-000000000001`,
  groupId: `0199a000-0000-7000-8000-000000000002`,
  actorId: 1,
  options: null,
}

async function read(text: string | Uint8Array) {
  return await readRows(
    statementImportKind,
    typeof text === `string` ? encode(text) : text,
    CONTEXT,
  )
}

async function rowsOf(text: string) {
  const result = await read(text)
  if (!result.ok) throw new Error(result.error)
  return result.value
}

function check(rows: readonly (readonly string[])[], options: StatementOptions = EUR) {
  return checkRows(statementImportKind, rows, MAPPING, options)
}

Deno.test("statement read: a CSV of a built-in profile reads into the kind's fixed columns", async () => {
  const value = await rowsOf(
    `${SIGNED_HEADER}\n2026-01-02,Salary,2500.00,EUR,3500.00\n2026-01-03,Grocer,-84.37,EUR,3415.63\n`,
  )
  expect(value.columns).toEqual([
    `Date`,
    `Amount`,
    `Currency`,
    `Payee`,
    `Memo`,
    `Reference`,
    `Line`,
  ])
  expect(value.rows).toEqual([
    [`2026-01-02`, `2500.00`, `EUR`, ``, `Salary`, ``, `2`],
    [`2026-01-03`, `-84.37`, `EUR`, ``, `Grocer`, ``, `3`],
  ])
})

Deno.test("statement read: balances that do not add up refuse the file, naming the line and no cell", async () => {
  const result = await read(
    `${SIGNED_HEADER}\n2026-01-02,Secret Payee,2500.00,EUR,3500.00\n2026-01-03,Grocer,-84.37,EUR,9999.00\n`,
  )
  expect(result.ok).toBe(false)
  if (result.ok) return
  expect(result.error).toContain(`do not add up on line 3`)
  expect(result.error).not.toContain(`Secret`)
})

Deno.test("statement read: a file without balances is read", async () => {
  const result = await read(`!Type:Bank\nD01/15'26\nT12.50\nPCafe\n^\n`)
  expect(result.ok).toBe(true)
})

const UNKNOWN = `Datum;Text;Betrag;Saldo\n02.01.2026;Gehalt;2500,00;3500,00\n` +
  `03.01.2026;Laden;-84,37;3415,63\n`

/** A read of `text` as the kind answers it, needs input included, with `options` and saved `formats`. */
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

/** The question a read of `text` asks; fails the test when it asks none. */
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
  }
}

/** The stored options of an answer naming the columns of {@link UNKNOWN}. */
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

Deno.test("statement read: a CSV whose header matches no built-in profile asks for its columns, with its header, rows and a guess", async () => {
  const payload = await question(UNKNOWN)
  expect(payload.headerKey).toMatch(/^[0-9a-f]{64}$/)
  expect(payload.headerLine).toBe(1)
  expect(payload.header).toEqual([`Datum`, `Text`, `Betrag`, `Saldo`])
  expect(payload.rows).toEqual([
    [`02.01.2026`, `Gehalt`, `2500,00`, `3500,00`],
    [`03.01.2026`, `Laden`, `-84,37`, `3415,63`],
  ])
  expect(payload.guess).toEqual({
    headerKey: payload.headerKey,
    dateColumn: `0`,
    datePattern: `DD.MM.YYYY`,
    amountColumn: `2`,
    balanceColumn: `3`,
    decimalMark: `,`,
    headerLine: `1`,
    delimiter: `;`,
    group: ``,
  })
  // Four of five header names is not enough: a misread column would save wrong amounts.
  const partial = await answer(
    `Date,Description,Amount,Currency,Saldo\n2026-01-02,A,1.00,EUR,1.00\n`,
  )
  expect(`needsInput` in partial).toBe(true)
})

Deno.test("statement read: the column question names the server's AI provider, so the page can offer the AI read", async () => {
  const read = await createStatementImportKind(`deepseek`).read(encode(UNKNOWN), {
    ...CONTEXT,
    tx: (() => Promise.resolve([])) as unknown as ImportReadContext[`tx`],
    options: EUR,
  })
  if (!(`needsInput` in read)) throw new Error(`the read asked nothing`)
  expect((read.needsInput.payload as { aiProvider?: string }).aiProvider).toBe(`deepseek`)
})

Deno.test("statement read: the column question names no AI provider when the server has none", async () => {
  expect(`aiProvider` in await question(UNKNOWN)).toBe(false)
})

Deno.test("statement read: the header key ignores case and spacing, and differs by delimiter and cells", async () => {
  const key = (await question(UNKNOWN)).headerKey
  expect((await question(UNKNOWN.replace(`Datum;Text`, ` DATUM ;text`))).headerKey).toBe(key)
  expect((await question(UNKNOWN.replace(`Saldo`, `Rest`))).headerKey).not.toBe(key)
  expect((await question(UNKNOWN.replaceAll(`;`, `\t`))).headerKey).not.toBe(key)
})

Deno.test("statement read: an answer naming this header's columns reads the rows", async () => {
  const { headerKey } = await question(UNKNOWN)
  const read = await answer(UNKNOWN, mapped(headerKey))
  if (`needsInput` in read || !read.ok) throw new Error(`not read`)
  expect(read.value.rows).toEqual([
    [`2026-01-02`, `2500.00`, `EUR`, ``, `Gehalt`, ``, `2`],
    [`2026-01-03`, `-84.37`, `EUR`, ``, `Laden`, ``, `3`],
  ])
})

Deno.test("statement read: an answer for another header is not applied, and the read asks again", async () => {
  const other = await question(UNKNOWN.replace(`Saldo`, `Rest`))
  const read = await answer(UNKNOWN, mapped(other.headerKey))
  expect(`needsInput` in read).toBe(true)
})

Deno.test("statement read: a format the household saved for the header reads without asking", async () => {
  const { headerKey } = await question(UNKNOWN)
  const saved = statementFormat(mapped(headerKey).columns!, {
    header: [`Datum`, `Text`, `Betrag`, `Saldo`],
    rows: [[`02.01.2026`, `Gehalt`, `2500,00`, `3500,00`]],
    delimiter: `;`,
    headerLine: 1,
    encoding: `utf-8`,
  }, `EUR`)
  const read = await answer(UNKNOWN, EUR, [saved])
  if (`needsInput` in read || !read.ok) throw new Error(`not read`)
  expect(read.value.rows.length).toBe(2)
})

Deno.test("statement read: an answer whose balances do not add up refuses the file, quoting nothing", async () => {
  const text = UNKNOWN.replace(`3415,63`, `9999,00`).replace(`Laden`, `Secret Shop`)
  const { headerKey } = await question(text)
  const read = await answer(text, mapped(headerKey))
  if (`needsInput` in read || read.ok) throw new Error(`not refused`)
  expect(read.error).toContain(`do not add up on line 3`)
  expect(read.error).not.toContain(`Secret`)
})

Deno.test("statement read: the question stays within the payload cap, trimming rows, and a header past it is refused in words", async () => {
  const long = `x`.repeat(5_000)
  const many = `Datum;Text;Betrag\n` + `02.01.2026;${long};1,00\n`.repeat(20)
  const payload = await question(many)
  const bytes = new TextEncoder().encode(JSON.stringify(payload)).byteLength
  expect(bytes).toBeLessThanOrEqual(IMPORT_INPUT_PAYLOAD_MAX_BYTES)
  expect(payload.rows.length).toBeGreaterThan(0)
  expect(payload.rows.length).toBeLessThan(20)

  // 20 cells of 1,000 characters: past the 16 KiB cap, within the 64 KiB a format is told by.
  const wide = Array.from({ length: 20 }, (_, index) => `${`x`.repeat(1_000)}${index}`).join(`;`)
  const read = await answer(`${wide}\n${`1;`.repeat(19)}1\n`)
  if (`needsInput` in read || read.ok) throw new Error(`not refused`)
  expect(read.error).toContain(`header is too long`)
  expect(read.error).not.toContain(`xxx`)
})

/** The common header with its dates written day first, which the built-in layout does not read. */
const DAY_FIRST = `${SIGNED_HEADER}\n05/03/2026,Salary,"2,500.00",EUR,"3,500.00"\n` +
  `13/03/2026,Grocer,-84.37,EUR,"3,415.63"\n`

/** The stored options of an answer naming the columns of {@link SIGNED_HEADER}. */
function dayFirst(headerKey: string): StatementOptions {
  return {
    ...EUR,
    columns: {
      headerKey,
      date: 0,
      datePattern: `DD/MM/YYYY`,
      amount: { column: 2 },
      memo: 1,
      balance: 4,
    },
  }
}

/** The rows a read answered; fails the test when it asks or refuses. */
function rowsRead(read: Awaited<ReturnType<typeof answer>>) {
  if (`needsInput` in read) throw new Error(`the read asked ${read.needsInput.reason}`)
  if (!read.ok) throw new Error(read.error)
  return read.value.rows
}

// spy4x/pursekin#968: ordinary CSV statements refused whole.
Deno.test("statement read: a built-in layout's header over rows it cannot read asks for the columns, and the answer reads them", async () => {
  const asked = await question(DAY_FIRST)
  expect(asked.header).toEqual(SIGNED_HEADER.split(`,`))
  expect(asked.guess).toMatchObject({ datePattern: `DD/MM/YYYY`, amountColumn: `2` })
  expect(rowsRead(await answer(DAY_FIRST, dayFirst(asked.headerKey))).map((row) => row.slice(0, 3)))
    .toEqual([[`2026-03-05`, `2500.00`, `EUR`], [`2026-03-13`, `-84.37`, `EUR`]])
})

Deno.test("statement read: a built-in layout's header over rows it cannot read goes through the household's saved format", async () => {
  const { headerKey } = await question(DAY_FIRST)
  const saved = statementFormat(dayFirst(headerKey).columns!, {
    header: SIGNED_HEADER.split(`,`),
    rows: [[`05/03/2026`, `Salary`, `2,500.00`, `EUR`, `3,500.00`]],
    delimiter: `,`,
    headerLine: 1,
    encoding: `utf-8`,
  }, `EUR`)
  expect(rowsRead(await answer(DAY_FIRST, EUR, [saved]))).toHaveLength(2)
})

Deno.test("statement read: a built-in layout's currency column still counts once the person answers, so another currency is refused", async () => {
  const text = DAY_FIRST.replaceAll(`EUR`, `USD`)
  const { headerKey } = await question(text)
  const rows = rowsRead(await answer(text, dayFirst(headerKey)))
  expect(check(rows).result.rows[0].errors)
    .toEqual([{ code: `accountCurrency`, values: { held: `EUR`, stated: `USD` } }])
})

/** {@link UNKNOWN} with `memo` in a first row and enough rows after it to pass the 64 KiB sample. */
function long(header: string, memo: (index: number) => string, rows = 1_500): string {
  return `${header}\n` +
    Array.from({ length: rows }, (_, i) => `02.01.2026;${memo(i)};-1,00;${5_000 - i},00\n`).join(``)
}

Deno.test("statement read: a file past the sample asks the same question when the cut falls inside a Cyrillic letter", async () => {
  const header = `Дата;Описание;Сумма;Остаток`
  const short = await question(long(header, () => `Магазин`, 3))
  const file = (pad: number) =>
    long(header, (index) => index === 0 ? `x`.repeat(pad) : `Магазин у дома на углу`)
  // UTF-8 continues a letter with bytes from 0x80 to 0xBF: pad the first memo until one is cut.
  const pad = Array.from({ length: 80 }, (_, index) => index)
    .find((index) => encode(file(index))[65_536] >> 6 === 0b10)
  const text = file(pad!)
  const asked = await question(text)
  expect(asked.header).toEqual(header.split(`;`))
  expect(asked.headerKey).toBe(short.headerKey)
  expect(rowsRead(await answer(text, mapped(asked.headerKey)))).toHaveLength(1_500)
})

Deno.test("statement read: a file past the sample asks the same question when the cut falls inside a quoted cell with line breaks", async () => {
  const header = `Datum;Text;Betrag;Saldo`
  // Row 1,101 holds line breaks across character 65,536, however long the rows before it are.
  const text = long(
    header,
    (index) => index === 1_100 ? `"${`Zeile\n`.repeat(1_600)}"` : `Laden im Zentrum der Stadt`,
  )
  const row = text.indexOf(`"`)
  expect(row < 65_536 && text.indexOf(`"`, row + 1) > 65_536).toBe(true)
  const asked = await question(text)
  expect(asked.headerKey).toBe((await question(UNKNOWN)).headerKey)
  expect(rowsRead(await answer(text, mapped(asked.headerKey)))).toHaveLength(1_500)
})

const TOTAL = `Total;;2.415,63 EUR;\n`

Deno.test("statement read: a total line asks for the columns first, then is a refused row naming its line, and the other rows can be saved", async () => {
  const { headerKey } = await question(UNKNOWN + TOTAL)
  const { result, values } = check(
    rowsRead(await answer(UNKNOWN + TOTAL, mapped(headerKey))),
  )
  expect(result).toMatchObject({ rowCount: 3, valid: 2, withErrors: 1 })
  expect(result.rows).toEqual([{ row: 3, line: 4, errors: [{ code: `lineUnreadable` }] }])
  expect(values).toHaveLength(2)
})

Deno.test("statement read: a total line under a built-in layout's header asks, with that layout as the guess", async () => {
  const text = `${SIGNED_HEADER}\n2026-01-02,Salary,2500.00,EUR,3500.00\nTotal,,2500.00,,\n`
  const { guess } = await question(text)
  expect(guess).toMatchObject({
    dateColumn: `0`,
    datePattern: `YYYY-MM-DD`,
    amountColumn: `2`,
    memoColumn: `1`,
    balanceColumn: `4`,
  })
})

Deno.test("statement read: a total that is no number leaves the other amounts' digit groups readable", async () => {
  const text = `Datum;Text;Betrag;Saldo\n02.01.2026;Gehalt;2.500,00;3.500,00\n` + TOTAL
  const { headerKey } = await question(text)
  expect(rowsRead(await answer(text, mapped(headerKey)))[0][1]).toBe(`2500.00`)
})

Deno.test("statement read: a total line under a built-in layout's header leaves the guess the date order of the other rows", async () => {
  const { guess } = await question(`${DAY_FIRST}Total,,"2,415.63",,\n`)
  expect(guess).toMatchObject({ datePattern: `DD/MM/YYYY`, amountColumn: `2` })
})

Deno.test("statement read: a built-in layout's own date order stays the guess beside a total line when it reads every date", async () => {
  // Every day is 12 or lower, so day first fits too and would save 5 March as 3 May.
  const text = `Card export\nAccount 1\n\n` +
    `Posted Date,Payee,Reference,Amount,Original Amount,Original Currency\n` +
    `03/05/2026,Shop,R1,-5.00,,\n03/09/2026,Cafe,R2,-6.00,,\nTotal,,,-11.00,,\n`
  const { guess } = await question(text, { ...EUR, currency: `USD` })
  expect(guess).toMatchObject({ datePattern: `MM/DD/YYYY`, headerLine: `4` })
})

Deno.test("statement read: a stray quote that swallows the lines after it refuses the file, since only its first line could be named", async () => {
  const header = `Datum;Text;Betrag;Saldo`
  const { headerKey } = await question(UNKNOWN)
  // Before and after the end of the sample; a later quoted cell ends the second one.
  for (const [at, close] of [[100, -1], [1_400, -1], [1_400, 1_450]]) {
    const text = long(
      header,
      (index) => index === at ? `"Laden` : index === close ? `"Bar"` : `Laden im Zentrum der Stadt`,
    )
    expect(await answer(text, mapped(headerKey)))
      .toEqual({ ok: false, error: `The statement could not be read on line ${at + 2}.` })
  }
})

Deno.test("statement read: a line whose date or amount reads in another format refuses the file instead of being left out", async () => {
  const { headerKey } = await question(UNKNOWN)
  // 04/13 reads only month first, 12.50 only with a point for decimals.
  for (const line of [`04/13/2026;Kino;-12,00;3403,63`, `04.01.2026;Kino;-12.50;3403,13`]) {
    expect(await answer(`${UNKNOWN}${line}\n`, mapped(headerKey)))
      .toEqual({ ok: false, error: `The statement could not be read on line 4.` })
  }
})

Deno.test("statement read: a built-in layout's fixed currency still counts once the person answers", async () => {
  const text = `Buchungstag;Empfänger;Verwendungszweck;Soll;Haben;Saldo\n` +
    `02.01.2026;Laden;Einkauf;5,00;;95,00\nSumme;;;5,00;;\n`
  const francs = { ...EUR, currency: `CHF` }
  const { headerKey } = await question(text, francs)
  const rows = rowsRead(
    await answer(text, {
      ...francs,
      columns: {
        headerKey,
        date: 0,
        datePattern: `DD.MM.YYYY`,
        amount: { debit: 3, credit: 4 },
        decimalMark: `,`,
      },
    }),
  )
  expect(check(rows, francs).result.rows[0].errors)
    .toEqual([{ code: `accountCurrency`, values: { held: `CHF`, stated: `EUR` } }])
})

Deno.test("statement read: a line left out does not fail the balances around it, but a wrong balance elsewhere still does", async () => {
  // The unread line moved the balance, so the rows before and after it do not add up across it.
  const around = UNKNOWN + `offen;Kiosk;-15,63;3400,00\n04.01.2026;Kino;-12,00;3388,00\n`
  const { headerKey } = await question(around)
  expect(rowsRead(await answer(around, mapped(headerKey))).map((row) => row[MAPPING.line]))
    .toEqual([`2`, `3`, `4`, `5`])
  const wrong = await answer(`${around}05.01.2026;Bar;-5,00;9999,00\n`, mapped(headerKey))
  expect(wrong).toMatchObject({
    ok: false,
    error: expect.stringContaining(`do not add up on line 6`),
  })
})

Deno.test("statement read: an answer that reads no line refuses the file, and a saved format with an unread line asks again", async () => {
  const { headerKey } = await question(UNKNOWN)
  const columns = { ...mapped(headerKey).columns!, datePattern: `YYYY-MM-DD` as const }
  expect(await answer(UNKNOWN, { ...EUR, columns }))
    .toEqual({ ok: false, error: `The statement could not be read on lines 2, 3.` })
  const saved = statementFormat(mapped(headerKey).columns!, {
    header: `Datum;Text;Betrag;Saldo`.split(`;`),
    rows: [],
    delimiter: `;`,
    headerLine: 1,
    encoding: `utf-8`,
  }, `EUR`)
  const again = await answer(UNKNOWN + TOTAL, EUR, [saved])
  expect(again).toMatchObject({
    needsInput: { payload: { problem: `The statement could not be read on line 4.` } },
  })
})

Deno.test("statement read: a PDF, an unknown file and an empty statement are refused in words", async () => {
  for (
    const [file, words] of [
      [`%PDF-1.7\n`, `PDF statements cannot be imported yet`],
      [`just some text`, `not a bank statement`],
      [`${SIGNED_HEADER}\n`, `no entries to import`],
    ] as const
  ) {
    const result = await read(file)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain(words)
  }
})

Deno.test("statement read: a file of more rows than the kind takes is refused before its rows are kept", async () => {
  const line = `2026-01-02,Coffee,-1.00,EUR,\n`
  const result = await read(
    `${SIGNED_HEADER}\n${line.repeat(BANK_STATEMENT_IMPORT_KIND.maxRows + 1)}`,
  )
  expect(result.ok).toBe(false)
  if (!result.ok) expect(result.error).toContain(`more than 5000 entries`)
})

Deno.test("statement read: an XML file with a DTD is refused", async () => {
  const result = await read(
    `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]>` +
      `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">&a;</Document>`,
  )
  expect(result.ok).toBe(false)
})

Deno.test("statement check: a row in another currency than the account's is refused", () => {
  const { result, values } = check([[`2026-01-02`, `10.00`, `USD`, ``, `Cafe`, ``]])
  expect(values).toEqual([])
  expect(result.rows[0].errors).toEqual([
    { code: `accountCurrency`, values: { held: `EUR`, stated: `USD` } },
  ])
})

Deno.test("statement check: a QIF amount takes the account's decimals, and digits it lacks are refused", async () => {
  const value = await rowsOf(
    `!Type:Bank\nD01/15'26\nT1,250.50\nPCafe\n^\nD01/16'26\nT-3\nPShop\n^\n`,
  )
  expect(value.rows.map((row) => row[2])).toEqual([``, ``])
  expect(check(value.rows).values).toEqual([
    { date: `2026-01-15`, amount: 125050, memo: `Cafe`, reference: null, payee: `Cafe` },
    { date: `2026-01-16`, amount: -300, memo: `Shop`, reference: null, payee: `Shop` },
  ])
  const yen = check(value.rows, { ...EUR, currency: `JPY` })
  expect(yen.values).toEqual([{
    date: `2026-01-16`,
    amount: -3,
    memo: `Shop`,
    reference: null,
    payee: `Shop`,
  }])
  expect(yen.result.rows[0]).toEqual({
    row: 1,
    line: 2,
    errors: [{ code: `amountInvalid`, values: { field: `amount`, currency: `JPY` } }],
  })
})

Deno.test("statement check: payee and memo join on one line, the payee is kept on one line, and a zero, a bad date or a long reference is refused", () => {
  const { values, result } = check([
    [`2026-01-02`, `-5.00`, `EUR`, `Cafe\nCentral`, `Latte`, `REF-1`],
    [`2026-01-02`, `0.00`, `EUR`, ``, ``, ``],
    [`2026-02-30`, `-1.00`, `EUR`, ``, ``, ``],
    [`2026-01-02`, `-1.00`, `EUR`, ``, ``, `R`.repeat(256)],
    [`2026-01-02`, `-1.00`, `EUR`, `Bad\u0000`, ``, ``],
  ])
  expect(values).toEqual([
    {
      date: `2026-01-02`,
      amount: -500,
      memo: `Cafe Central · Latte`,
      reference: `REF-1`,
      payee: `Cafe Central`,
    },
  ])
  expect(result.rows.map((row) => row.errors)).toEqual([
    [{ code: `amountZero` }],
    [{ code: `dateInvalid` }],
    [{ code: `fieldTooLong`, values: { field: `reference`, max: 255 } }],
    [{ code: `fieldUnsafe`, values: { field: `payee` } }],
  ])
})

Deno.test("statement check: a memo past 500 characters is cut, not refused", () => {
  const { values } = check([[`2026-01-02`, `-1.00`, `EUR`, `P`.repeat(400), `M`.repeat(400), ``]])
  expect((values[0] as { memo: string }).memo.length).toBe(500)
})

const SAVINGS = `00000000-0000-7000-8000-000000000009`
const ROW: StatementValue = {
  date: `2026-01-10`,
  amount: -250_00,
  memo: `To savings`,
  reference: null,
  payee: ``,
}
const OTHER: Counterpart = {
  id: `00000000-0000-7000-8000-00000000000a`,
  account: SAVINGS,
  date: `2026-01-11`,
  amount: 250_00,
  currency: `EUR`,
  open: true,
}

const day = Date.parse(ROW.date) / 86_400_000

/** Supply the review's stored entries, saved transfer sides and proposals in query order. */
async function reviewTransfers(
  rows: StatementValue[],
  candidates: { id: string; day: number; amount: string }[],
  sides: { day: number; amount: string }[] = [],
) {
  const results = [[], sides, candidates]
  const tx = (() => Promise.resolve(results.shift())) as unknown as ImportReadContext[`tx`]
  return await statementImportKind.review!(tx, rows, {
    ...CONTEXT,
    options: EUR,
    role: GroupRole.EDITOR,
  })
}

Deno.test("statement transfer: reviewing thousands of repeated amounts finishes within one second", async () => {
  const sides = Array.from({ length: 40_000 }, () => ({ day, amount: String(ROW.amount) }))
  const rows = Array.from({ length: 5_000 }, () => ROW)
  const start = performance.now()
  const reviews = await reviewTransfers(rows, [], sides)
  expect(performance.now() - start).toBeLessThan(1000)
  expect(reviews.filter((review) => review.skip === SKIP_TRANSFER)).toHaveLength(rows.length)
})

Deno.test("statement transfer: the kind offers a transfer choice per row", () => {
  expect(statementImportKind.fields.find((field) => field.key === `transfer`)).toEqual({
    key: `transfer`,
    label: `Transfer`,
    choice: true,
  })
})

const candidate = { id: SAVINGS, day, amount: String(-ROW.amount) }

Deno.test("statement transfer: no candidates leaves the row unmatched", async () => {
  const [row] = await reviewTransfers([ROW], [])
  expect(row.suggestions.transfer).toBeUndefined()
})

Deno.test("statement transfer: four days away is too far in either direction", async () => {
  const [row] = await reviewTransfers([ROW], [
    { ...candidate, day: day - 4 },
    { ...candidate, day: day + 4, id: OTHER.id },
  ])
  expect(row.suggestions.transfer).toBeUndefined()
})

Deno.test("statement transfer: three days away still matches", async () => {
  const [row] = await reviewTransfers([ROW], [{ ...candidate, day: day - 3 }])
  expect(row.suggestions.transfer).toBe(SAVINGS)
})

Deno.test("statement transfer: the nearest wins, then the first of equally near entries", async () => {
  const rows = await reviewTransfers([ROW, ROW, ROW], [
    { ...candidate, day: day + 2 },
    { ...candidate, day: day - 2, id: OTHER.id },
    { ...candidate, id: EUR.accountId },
  ])
  expect(rows.map((row) => row.suggestions.transfer)).toEqual([EUR.accountId, SAVINGS, OTHER.id])
})

Deno.test("statement transfer: entries of the same day are consumed once in order", async () => {
  const rows = await reviewTransfers([ROW, ROW, ROW], [candidate, { ...candidate, id: OTHER.id }])
  expect(rows.map((row) => row.suggestions.transfer)).toEqual([SAVINGS, OTHER.id, undefined])
})

Deno.test("statement transfer: a different amount leaves the candidate for the next row", async () => {
  const rows = await reviewTransfers([{ ...ROW, amount: -1 }, ROW], [candidate])
  expect(rows.map((row) => row.suggestions.transfer)).toEqual([undefined, SAVINGS])
})

Deno.test("statement transfer: a skipped row does not take the next row's proposal", async () => {
  const rows = await reviewTransfers([ROW, ROW], [candidate], [{ day, amount: String(ROW.amount) }])
  expect(rows.map((row) => row.skip)).toEqual([SKIP_TRANSFER, null])
  expect(rows.map((row) => row.suggestions.transfer)).toEqual([undefined, SAVINGS])
})

Deno.test("statement transfer: an entry fits a row only in another open account of the currency, with the opposite amount, within three days", () => {
  expect(counterpartFits(ROW, OTHER, EUR)).toBe(true)
  expect(counterpartFits(ROW, { ...OTHER, date: `2026-01-13` }, EUR)).toBe(true)
  expect(counterpartFits(ROW, { ...OTHER, date: `2026-01-14` }, EUR)).toBe(false)
  expect(counterpartFits(ROW, { ...OTHER, date: `2026-01-06` }, EUR)).toBe(false)
  expect(counterpartFits(ROW, { ...OTHER, account: EUR.accountId }, EUR)).toBe(false)
  expect(counterpartFits(ROW, { ...OTHER, open: false }, EUR)).toBe(false)
  expect(counterpartFits(ROW, { ...OTHER, currency: `USD` }, EUR)).toBe(false)
  expect(counterpartFits(ROW, { ...OTHER, amount: -250_00 }, EUR)).toBe(false)
  expect(counterpartFits(ROW, { ...OTHER, amount: 250_01 }, EUR)).toBe(false)
})

Deno.test("statement transfer: money out goes from the import account on the row's date; money in reaches it on the other side's date", () => {
  expect(transferSides(ROW, OTHER, EUR.accountId)).toEqual({
    from: EUR.accountId,
    to: SAVINGS,
    date: `2026-01-10`,
  })
  expect(transferSides({ ...ROW, amount: 250_00 }, OTHER, EUR.accountId)).toEqual({
    from: SAVINGS,
    to: EUR.accountId,
    date: `2026-01-11`,
  })
})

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

/** The raw answer of {@link columnMapping}, as the options schema checked it. */
const RAW = {
  headerKey: `0`.repeat(64),
  dateColumn: `0`,
  datePattern: `DD.MM.YYYY`,
  amountColumn: `2`,
  decimalMark: `,`,
}
const ANSWER = RAW as Parameters<typeof columnMapping>[0]

/** The code the options of {@link ANSWER} with `raw` over them are refused with, if any. */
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

Deno.test("statement answer: a proposed profile's delimiter and group, even none, are written into the answer", () => {
  const profile = statementFormat({ ...columnMapping(ANSWER)!, group: `` }, LAYOUT, `EUR`)
  expect(answerOf(profile, `k`)).toMatchObject({ delimiter: `;`, group: `` })
  const grouped = statementFormat({ ...columnMapping(ANSWER)!, group: `.` }, LAYOUT, `EUR`)
  expect(answerOf({ ...grouped, delimiter: `|` }, `k`)).toMatchObject({
    delimiter: `|`,
    group: `.`,
  })
})

Deno.test("statement answer: the delimiter and group are copied into the column choice, and a bad one, or a group equal to the decimal mark, is refused", async () => {
  expect(columnMapping({ ...ANSWER, delimiter: `\t`, group: `` })).toMatchObject({
    delimiter: `\t`,
    group: ``,
  })
  expect(columnMapping(ANSWER)).not.toHaveProperty(`delimiter`)
  expect(await refusal({ delimiter: `;`, group: `.` })).toBeUndefined()
  expect(await refusal({ delimiter: `:` })).toBe(`INVALID_REQUEST`)
  expect(await refusal({ group: `x` })).toBe(`INVALID_REQUEST`)
  expect(await refusal({ group: `,` })).toBe(`INVALID_REQUEST`)
})

Deno.test("statement format: a given group is the number format's, else it is detected from the sample", () => {
  const columns = { ...columnMapping(ANSWER)!, balance: 3 }
  expect(statementFormat(columns, LAYOUT, `EUR`).numberFormat).toEqual({ decimal: `,`, group: `` })
  expect(statementFormat({ ...columns, group: `.` }, LAYOUT, `EUR`).numberFormat).toEqual({
    decimal: `,`,
    group: `.`,
  })
})

Deno.test("statement read: an answer naming the asked delimiter reads the rows; another delimiter re-reads the header and fails in words when a column is past it", async () => {
  const { headerKey } = await question(UNKNOWN)
  const columns = mapped(headerKey).columns!
  const same = await answer(UNKNOWN, { ...EUR, columns: { ...columns, delimiter: `;` } })
  if (`needsInput` in same || !same.ok) throw new Error(`not read`)
  expect(same.value.rows.length).toBe(2)
  const other = await answer(UNKNOWN, { ...EUR, columns: { ...columns, delimiter: `|` } })
  if (`needsInput` in other || other.ok) throw new Error(`not refused`)
  expect(other.error).toBe(`A chosen column is past the end of the chosen header line.`)
})

Deno.test("statement answer: a column past the asked header is refused, unless the answer names a delimiter", async () => {
  const asked = (() => Promise.resolve([{ width: 3, line: `1` }])) as unknown
  const tx = asked as Parameters<typeof assertColumnsAsked>[0]
  const columns = { ...columnMapping(ANSWER)!, balance: 3 }
  await assertColumnsAsked(tx, CONTEXT.groupId, { ...columns, delimiter: `;` })
  await expect(assertColumnsAsked(tx, CONTEXT.groupId, columns)).rejects.toBeInstanceOf(ImportError)
})

Deno.test("statement read: an ambiguous QIF asks for the date order in day-first order", async () => {
  const qif = `!Type:Bank\nD03/04/2026\nT-10.00\nPCafe\n^\n`
  const result = await answer(qif, EUR)
  expect(`needsInput` in result).toBe(true)
  if (!(`needsInput` in result)) return
  expect(result.needsInput.reason).toBe(`pick-date-order`)
  expect(result.needsInput.payload).toEqual({
    sample: `03/04/2026`,
    candidates: [
      { pattern: `DD/MM/YYYY`, date: `2026-04-03` },
      { pattern: `MM/DD/YYYY`, date: `2026-03-04` },
    ],
  })
})

Deno.test("statement read: a symmetric first QIF date is skipped in favor of an ambiguous one", async () => {
  const qif = `!Type:Bank\nD04/04/2026\nT-5.00\nPCafe\n^\nD03/04/2026\nT-10.00\nPShop\n^\n`
  const result = await answer(qif, EUR)
  expect(`needsInput` in result).toBe(true)
  if (!(`needsInput` in result)) return
  expect(result.needsInput.payload).toEqual({
    sample: `03/04/2026`,
    candidates: [
      { pattern: `DD/MM/YYYY`, date: `2026-04-03` },
      { pattern: `MM/DD/YYYY`, date: `2026-03-04` },
    ],
  })
})

Deno.test("statement read: QIF question skips !Account blocks, handles apostrophe years and spaces", async () => {
  const qif = `!Account\nNChecking\nD01/02/2026\n^\n!Type:Bank\nD 3/ 4'26\nT-10.00\nPCafe\n^\n`
  const result = await answer(qif, EUR)
  expect(`needsInput` in result).toBe(true)
  if (!(`needsInput` in result)) return
  expect(result.needsInput.payload).toEqual({
    sample: `3/ 4'26`,
    candidates: [
      { pattern: `DD/MM/YY`, date: `2026-04-03` },
      { pattern: `MM/DD/YY`, date: `2026-03-04` },
    ],
  })
})

Deno.test("statement read: a QIF read with an explicit datePattern parses directly without asking", async () => {
  const qif = `!Type:Bank\nD03/04/2026\nT-10.00\nPCafe\n^\n`
  const dayFirst = await answer(qif, { ...EUR, datePattern: `DD/MM/YYYY` } as StatementOptions)
  expect(`needsInput` in dayFirst).toBe(false)
  if (`needsInput` in dayFirst || !dayFirst.ok) throw new Error(`expected ok`)
  expect(dayFirst.value.rows[0][0]).toBe(`2026-04-03`)

  const monthFirst = await answer(qif, { ...EUR, datePattern: `MM/DD/YYYY` } as StatementOptions)
  expect(`needsInput` in monthFirst).toBe(false)
  if (`needsInput` in monthFirst || !monthFirst.ok) throw new Error(`expected ok`)
  expect(monthFirst.value.rows[0][0]).toBe(`2026-03-04`)
})

Deno.test("statement read: unambiguous QIF files with day > 12 or ISO dates read directly", async () => {
  const dayOver12 = await answer(`!Type:Bank\nD15/04/2026\nT-10.00\nPCafe\n^\n`, EUR)
  expect(`needsInput` in dayOver12).toBe(false)
  if (`needsInput` in dayOver12 || !dayOver12.ok) throw new Error(`expected ok`)
  expect(dayOver12.value.rows[0][0]).toBe(`2026-04-15`)

  const monthFirstOver12 = await answer(`!Type:Bank\nD04/15/2026\nT-10.00\nPCafe\n^\n`, EUR)
  expect(`needsInput` in monthFirstOver12).toBe(false)
  if (`needsInput` in monthFirstOver12 || !monthFirstOver12.ok) throw new Error(`expected ok`)
  expect(monthFirstOver12.value.rows[0][0]).toBe(`2026-04-15`)

  const iso = await answer(`!Type:Bank\nD2026-03-01\nT-10.00\nPCafe\n^\n`, EUR)
  expect(`needsInput` in iso).toBe(false)
  if (`needsInput` in iso || !iso.ok) throw new Error(`expected ok`)
  expect(iso.value.rows[0][0]).toBe(`2026-03-01`)
})

Deno.test("statement options: datePattern is accepted only when offered for a waiting QIF import", async () => {
  const base = {
    accountId: EUR.accountId,
    expenseCategoryId: EUR.expenseCategoryId,
    incomeCategoryId: EUR.incomeCategoryId,
  }
  const mockTx = (waiting: { offered: boolean } | null) =>
    ((strings: TemplateStringsArray) => {
      const sql = strings.join(` `)
      if (sql.includes(`FROM accounts`)) return Promise.resolve([{ currency: `EUR` }])
      if (sql.includes(`FROM categories`)) {
        return Promise.resolve([
          { id: EUR.expenseCategoryId, kind: 1, archived: false },
          { id: EUR.incomeCategoryId, kind: 2, archived: false },
        ])
      }
      if (sql.includes(`FROM imports`)) return Promise.resolve(waiting ? [waiting] : [])
      return Promise.resolve([])
    }) as unknown as Parameters<NonNullable<typeof statementImportKind.readOptions>>[0]

  const context = { groupId: CONTEXT.groupId, actorId: 1, role: GroupRole.EDITOR }
  const accepted = await statementImportKind.readOptions!(
    mockTx({ offered: true }),
    { ...base, datePattern: `DD/MM/YYYY` },
    context,
  )
  expect(accepted).toEqual({ ...EUR, datePattern: `DD/MM/YYYY` })

  await expect(
    statementImportKind.readOptions!(mockTx(null), { ...base, datePattern: `DD/MM/YYYY` }, context),
  ).rejects.toThrow(`No statement of the household asks for a date order`)

  await expect(
    statementImportKind.readOptions!(
      mockTx({ offered: false }),
      { ...base, datePattern: `DD/MM/YYYY` },
      context,
    ),
  ).rejects.toThrow(`Choose one of the date orders offered for this file`)

  await expect(
    statementImportKind.readOptions!(
      mockTx({ offered: true }),
      { ...base, datePattern: `DD/MM/YYYY`, dateColumn: `0` },
      context,
    ),
  ).rejects.toThrow(`Choose the date column`)

  await expect(
    statementImportKind.readOptions!(
      mockTx({ offered: true }),
      { ...base, datePattern: `BAD` },
      context,
    ),
  ).rejects.toThrow(`Choose the account, the categories, and a valid date order`)
})
