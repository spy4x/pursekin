/// <reference lib="deno.ns" />
import { expect } from "@std/expect"
import { zipSync } from "fflate"
import { AccountKind } from "@domain/accounts"
import { CategoryKind } from "@domain/categories"
import { APP_HISTORY_IMPORT_KIND } from "@domain/transactions"
import {
  assertMapping,
  checkRows,
  type ImportReadContext,
  readRows,
} from "@server/imports/import-kind.ts"
import {
  actualZip,
  FIREFLY_IBAN,
  FIREFLY_ROWS,
  fireflyCsv,
  PHONE_APP_EXPORTS,
  ynabCsv,
  ynabZip,
} from "./history-fixtures.ts"
import {
  ACTUAL_DATABASE_MAX_BYTES,
  detectHistoryFormat,
  historyImportKind,
  historyReads,
  type HistoryValue,
  planHistory,
  type StoredAccount,
  type StoredCategory,
  UNCATEGORIZED,
} from "./history-import.ts"

const encode = (text: string) => new TextEncoder().encode(text)
const MAPPING = Object.fromEntries(
  historyImportKind.fields.map((field, index) => [field.key, index]),
)

/** What the flow hands a read; the history kind reads no records, so no transaction is needed. */
const CONTEXT: ImportReadContext = {
  tx: null as unknown as ImportReadContext[`tx`],
  importId: `0199a000-0000-7000-8000-000000000001`,
  groupId: `0199a000-0000-7000-8000-000000000002`,
  actorId: 1,
  options: { currency: `EUR` },
}

/** The kind's read of `bytes`, as the flow calls it, with `currency` as the upload's option. */
function readFile(bytes: Uint8Array, currency = `EUR`) {
  return readRows(historyImportKind, bytes, { ...CONTEXT, options: { currency } })
}

async function rowsOf(bytes: Uint8Array, currency = `EUR`) {
  const read = await readFile(bytes, currency)
  if (!read.ok) throw new Error(read.error)
  return read.value.rows
}

async function refusalOf(bytes: Uint8Array): Promise<string> {
  const read = await readFile(bytes)
  if (read.ok) throw new Error(`the file was read`)
  return read.error
}

/** The values and refusals of `bytes`, checked with `currency` as the upload's option. */
async function checked(bytes: Uint8Array, currency = `EUR`) {
  return checkRows(historyImportKind, await rowsOf(bytes, currency), MAPPING, { currency })
}

async function valuesOf(bytes: Uint8Array, currency = `EUR`): Promise<HistoryValue[]> {
  const result = await checked(bytes, currency)
  expect(result.result.rows).toEqual([])
  return result.values as HistoryValue[]
}

Deno.test("history format: a zip, Firefly III's header and YNAB's header are told apart by bytes", async () => {
  expect(detectHistoryFormat(ynabZip())).toBe(`zip`)
  expect(detectHistoryFormat(actualZip())).toBe(`zip`)
  expect(detectHistoryFormat(fireflyCsv(FIREFLY_ROWS))).toBe(`firefly-iii`)
  expect(detectHistoryFormat(ynabCsv())).toBe(`ynab`)
  expect(detectHistoryFormat(encode(`Date,Amount\n2024-01-01,1\n`))).toBe(`unknown`)
})

Deno.test("history read: a file of no app Pursekin reads is refused, quoting nothing from it", async () => {
  const error = await refusalOf(encode(`Secret,Columns\n1,2\n`))
  expect(error).toContain(`not an export Pursekin reads`)
  expect(error).not.toContain(`Secret`)
})

Deno.test("history read: a zip of neither YNAB nor Actual Budget is refused", async () => {
  const error = await refusalOf(zipSync({ "notes.txt": encode(`Secret`) }))
  expect(error).toContain(`not a YNAB or Actual Budget export`)
  expect(error).not.toContain(`Secret`)
})

Deno.test("history read: Firefly III rows keep their currency and amounts in it, in line order", async () => {
  const rows = await rowsOf(fireflyCsv(FIREFLY_ROWS))
  expect(rows.map((row) => [row[0], row[2], row[3], row[4], row[16]])).toEqual([
    [`entry`, `-12.34`, `EUR`, `Checking`, `2`],
    [`entry`, `2500.00`, `EUR`, `Checking`, `3`],
    [`transfer`, `100.00`, `EUR`, `Checking`, `4`],
    [`entry`, `-9.20`, `EUR`, `Checking`, `5`],
  ])
  expect(rows[0][5]).toBe(FIREFLY_IBAN)
  expect([rows[3][10], rows[3][11]]).toEqual([`-10.00`, `USD`])
})

Deno.test("history read: YNAB amounts are read in the upload's currency and Actual Budget's in hundredths, with no currency", async () => {
  for (const file of [ynabCsv(), ynabZip()]) {
    const rows = await rowsOf(file)
    expect(rows.map((row) => [row[0], row[2], row[3]])).toEqual([
      [`entry`, `-12.34`, ``],
      [`transfer`, `100.00`, ``],
      [`entry`, `1500.00`, ``],
    ])
  }
  // Actual stores hundredths whatever the budget's currency.
  const actual = await rowsOf(actualZip(), `KWD`)
  expect(actual.map((row) => [row[0], row[2], row[3], row[12]])).toEqual([
    [`entry`, `-1500.00`, ``, `Rent`],
    [`transfer`, `100.00`, ``, ``],
  ])
})

// The currency, the register's outflow, and the `Amount` cell the preview shows for it.
const SHOWN = [
  [`IDR`, `Rp150,000`, `-150000.00`],
  [`IDR`, `Rp1,500,000`, `-1500000.00`],
  [`JPY`, `¥1,500,000`, `-1500000`],
  [`KWD`, `KD1.234`, `-1.234`],
]

for (const [currency, written, shown] of SHOWN) {
  Deno.test(`history read: the Amount cell of YNAB's ${written} in ${currency} is the amount saved`, async () => {
    const file = ynabWritten(written, `0`, written, `0`)
    const rows = await rowsOf(file, currency)
    const [value] = checkRows(historyImportKind, rows.slice(0, 1), MAPPING, { currency })
      .values as HistoryValue[]
    expect(rows[0][MAPPING.amount]).toBe(shown)
    expect(value.amount).toBe(Number(shown.replace(`.`, ``)))
  })
}

Deno.test("history read: no column is named after a second reading of the amount", async () => {
  const read = await readFile(ynabCsv())
  if (!read.ok) throw new Error(read.error)
  expect(read.value.columns?.filter((name) => /amount/i.test(name)))
    .toEqual([`Amount`, `Foreign amount`])
})

Deno.test("history check: a preview mapped with the removed whole-amount column is refused", () => {
  expect(() => assertMapping(historyImportKind, { ...MAPPING, wholeAmount: 3 }, 18))
    .toThrow(`have no field "wholeAmount"`)
})

for (const { app, format, csv, required } of PHONE_APP_EXPORTS) {
  Deno.test(`history format: ${app}'s export is told by its header`, () => {
    expect(detectHistoryFormat(csv())).toBe(format)
  })

  Deno.test(`history check: ${app}'s export becomes its entries, categories and one transfer, in its own currency`, async () => {
    const values = await valuesOf(csv(), `JPY`)
    expect(values.map((value) => ({
      kind: value.kind,
      date: value.date,
      amount: value.amount,
      currency: value.currency,
      account: value.account.name,
      to: value.to?.name ?? null,
      category: value.category,
    }))).toEqual([
      {
        kind: `entry`,
        date: `2024-03-15`,
        amount: -1234,
        currency: `EUR`,
        account: `Checking`,
        to: null,
        category: `Food`,
      },
      {
        kind: `entry`,
        date: `2024-03-16`,
        amount: 250000,
        currency: `EUR`,
        account: `Checking`,
        to: null,
        category: `Salary`,
      },
      {
        kind: `transfer`,
        date: `2024-03-17`,
        amount: 10000,
        currency: `EUR`,
        account: `Checking`,
        to: `Savings`,
        category: null,
      },
    ])
  })

  Deno.test(`history read: ${app}'s export without its ${required} column is refused, naming the app`, async () => {
    const file = csv(required)
    expect(detectHistoryFormat(file)).toBe(format)
    const error = await refusalOf(file)
    expect(error).toContain(`The file is not a ${app} export Pursekin can read.`)
    expect(error).toContain(`Use the export of Firefly III, YNAB, Actual Budget`)
  })

  Deno.test(`history read: ${app}'s export over the row cap is refused whole`, async () => {
    const [header, line] = new TextDecoder().decode(csv()).split(/\r?\n/)
    const text = [header, ...Array(APP_HISTORY_IMPORT_KIND.maxRows + 1).fill(line)].join(`\n`)
    const error = await refusalOf(encode(text))
    expect(error).toContain(`more than ${APP_HISTORY_IMPORT_KIND.maxRows} rows`)
  })
}

Deno.test("history check: Toshl's export headed Expense and Income reads as the one headed Expense amount and Income amount", async () => {
  const toshl = PHONE_APP_EXPORTS.find(({ format }) => format === `toshl`)!
  const amounts = toshl.csv()
  const [header, ...rest] = new TextDecoder().decode(amounts).split(`\n`)
  const short = encode([header.replace(/ amount/g, ``), ...rest].join(`\n`))
  expect(header).toContain(`Expense amount`)
  expect(detectHistoryFormat(short)).toBe(`toshl`)
  expect(await valuesOf(short)).toEqual(await valuesOf(amounts))
})

Deno.test("history check: an export that names no currency is saved in the upload's", async () => {
  const values = await valuesOf(ynabCsv(), `USD`)
  expect(values.map(({ kind, amount, currency }) => ({ kind, amount, currency }))).toEqual([
    { kind: `entry`, amount: -1234, currency: `USD` },
    { kind: `transfer`, amount: 10000, currency: `USD` },
    { kind: `entry`, amount: 150000, currency: `USD` },
  ])
})

Deno.test("history check: an amount with more decimals than the upload's currency has is refused", async () => {
  const result = await checked(ynabCsv(`$12.3456`), `KWD`)
  expect(result.result.rows).toEqual([
    { row: 1, line: 2, errors: [{ code: `lineUnreadable` }] },
  ])
  expect(result.values).toHaveLength(2)
})

/** YNAB's register with the lunch, the transfer and the income written as given. */
function ynabWritten(lunch: string, transfer: string, income: string, zero: string) {
  const text = new TextDecoder().decode(ynabCsv(lunch, income))
  return encode(text.replaceAll(`$0.00`, zero).replaceAll(`$100.00`, transfer))
}

// The lunch, the transfer (two rows of the register) and the income, in the smallest unit.
const WRITTEN: [string, string, string, string, string, number[]][] = [
  [`IDR`, `Rp150,000`, `Rp2,500`, `Rp1,234`, `Rp0`, [-15_000_000, 250_000, 123_400]],
  [
    `IDR`,
    `Rp1,500,000`,
    `Rp2,500,000`,
    `Rp3,500,000`,
    `Rp0`,
    [-150_000_000, 250_000_000, 350_000_000],
  ],
  [
    `HUF`,
    `150 000 Ft`,
    `150.000 Ft`,
    `1.500.000 Ft`,
    `0 Ft`,
    [-15_000_000, 15_000_000, 150_000_000],
  ],
  [`USD`, `$1,234.56`, `$12.50`, `$1.234`, `$0.00`, [-123_456, 1_250, 123_400]],
  [`EUR`, `$12.345`, `$100.00`, `$0.01`, `$0.00`, [-1_234_500, 10_000, 1]],
  [`JPY`, `¥1,000`, `¥2,500,000`, `¥1,500,000`, `¥0`, [-1_000, 2_500_000, 1_500_000]],
  [`KWD`, `1.234`, `100.000`, `1,500.000`, `0.000`, [-1_234, 100_000, 1_500_000]],
]

for (const [currency, lunch, transfer, income, zero, amounts] of WRITTEN) {
  Deno.test(`history check: YNAB's ${lunch}, ${transfer} and ${income} read at full size in ${currency}`, async () => {
    const result = await checked(ynabWritten(lunch, transfer, income, zero), currency)
    expect(result.result.rows).toEqual([])
    const values = result.values as HistoryValue[]
    expect(values.map(({ kind, amount }) => [kind, amount]))
      .toEqual([[`entry`, amounts[0]], [`transfer`, amounts[1]], [`entry`, amounts[2]]])
    // An account only the transfer names keeps its type.
    expect(values[1].to).toEqual({ name: `Savings`, iban: null, type: `asset` })
  })
}

Deno.test("history check: a YNAB amount that does not read in a two-decimal currency is refused", async () => {
  const result = await checked(ynabCsv(`$1.2345`), `EUR`)
  expect(result.result.rows).toEqual([{
    row: 1,
    line: 2,
    errors: [{ code: `lineUnreadable` }],
  }])
})

Deno.test("history check: every YNAB row the upload's currency cannot read is listed, both halves of a transfer too", async () => {
  const file = ynabWritten(`1,500,000`, `2,500,000`, `1.234`, `0`)
  const result = await checked(file, `KWD`)
  expect(result.result.rows).toEqual(
    [2, 3, 4].map((line, index) => ({
      row: index + 1,
      line,
      errors: [{ code: `lineUnreadable` }],
    })),
  )
  expect((result.values as HistoryValue[]).map(({ amount }) => amount)).toEqual([1_234])
})

Deno.test("history check: YNAB's thousands in a currency without decimals read as whole amounts", async () => {
  const yen = encode(
    new TextDecoder().decode(ynabCsv(`¥1,000`, `¥5,000`)).replaceAll(`$0.00`, `¥0`)
      .replaceAll(`$100.00`, `¥100`),
  )
  const values = await valuesOf(yen, `JPY`)
  expect(values.map(({ amount }) => amount)).toEqual([-1000, 100, 5000])
})

Deno.test("history check: a YNAB amount that does not read without decimals is refused in such a currency", async () => {
  const result = await checked(ynabCsv(), `JPY`)
  expect(result.result.rows[0])
    .toEqual({ row: 1, line: 2, errors: [{ code: `lineUnreadable` }] })
})

Deno.test("history check: an export that names no currency needs the upload's", async () => {
  const result = checkRows(historyImportKind, await rowsOf(ynabCsv()), MAPPING, null)
  expect(result.result.rows[0].errors).toEqual([{ code: `currencyMissing` }])
})

Deno.test("history check: a Firefly III currency beats the upload's, the payee goes into the memo, a foreign amount is kept", async () => {
  const values = await valuesOf(fireflyCsv(FIREFLY_ROWS), `JPY`)
  expect(values[0]).toEqual({
    kind: `entry`,
    date: `2024-03-01`,
    amount: -1234,
    currency: `EUR`,
    account: { name: `Checking`, iban: FIREFLY_IBAN, type: `asset` },
    to: null,
    foreignAmount: null,
    foreignCurrency: null,
    category: `Food`,
    memo: `Cafe · Lunch`,
  })
  expect(values[3]).toMatchObject({ foreignAmount: -1000, foreignCurrency: `USD` })
  expect(values[2]).toMatchObject({
    kind: `transfer`,
    amount: 10000,
    to: { name: `Savings`, iban: null, type: `asset` },
    category: null,
  })
})

Deno.test("history check: a transfer with a negative amount is refused", async () => {
  const rows = await rowsOf(fireflyCsv(FIREFLY_ROWS))
  const transfer = [...rows[2]]
  expect(transfer[0]).toBe(`transfer`)
  transfer[2] = `-${transfer[2]}`
  const result = checkRows(historyImportKind, [transfer], MAPPING, { currency: `EUR` })
  expect(result.result.rows).toEqual([{
    row: 1,
    line: 4,
    errors: [{ code: `transferNegative` }],
  }])
})

Deno.test("history check: a foreign amount going the other way from the amount is refused", async () => {
  const rows = await rowsOf(fireflyCsv(FIREFLY_ROWS))
  const foreign = [...rows[3]]
  expect(foreign[10].startsWith(`-`)).toBe(true)
  foreign[10] = foreign[10].slice(1)
  const result = checkRows(historyImportKind, [foreign], MAPPING, { currency: `EUR` })
  expect(result.result.rows).toEqual([{
    row: 1,
    line: 5,
    errors: [{ code: `foreignSign` }],
  }])
})

/** The Zenmoney export with `sent` leaving Checking and `income` reaching Savings. */
function zenmoneyReceiving(sent: string, income: string, currency: string) {
  const csv = PHONE_APP_EXPORTS.find(({ format }) => format === `zenmoney`)!.csv()
  return encode(
    new TextDecoder().decode(csv).replace(
      `;Checking;100;EUR;Savings;100;EUR;`,
      `;Checking;${sent};EUR;Savings;${income};${currency};`,
    ),
  )
}

for (
  const [difference, sent, income, account, amount] of [
    [`less than was sent saves the fee as an expense`, `1010`, `1000`, `Checking`, -1000],
    [`more than was sent saves the rest as an income`, `1000`, `1010`, `Savings`, 1000],
  ] as const
) {
  Deno.test(`history check: a one-currency transfer that arrived ${difference}`, async () => {
    const values = await valuesOf(zenmoneyReceiving(sent, income, `EUR`))
    expect(values.slice(2)).toMatchObject([
      {
        kind: `transfer`,
        date: `2024-03-17`,
        amount: 100000,
        foreignAmount: null,
        account: { name: `Checking` },
        to: { name: `Savings` },
      },
      {
        kind: `entry`,
        date: `2024-03-17`,
        amount,
        currency: `EUR`,
        account: { name: account },
        category: null,
        memo: `Saving`,
      },
    ])
  })
}

Deno.test("history check: a transfer into another currency keeps what arrived, in one row", async () => {
  const values = await valuesOf(zenmoneyReceiving(`1010`, `1100`, `USD`))
  expect(values).toHaveLength(3)
  expect(values[2]).toMatchObject({
    kind: `transfer`,
    amount: 101000,
    foreignAmount: 110000,
    foreignCurrency: `USD`,
  })
})

Deno.test("history check: a transfer stating zero in its own currency stays one transfer", async () => {
  const values = await valuesOf(fireflyCsv([
    { ...FIREFLY_ROWS[2], foreign_currency_code: `EUR`, foreign_amount: `0.00` },
  ]))
  expect(values).toMatchObject([{ kind: `transfer`, amount: 10000, foreignAmount: null }])
})

Deno.test("history check: an entry's foreign amount in its own currency is ignored", async () => {
  const values = await valuesOf(fireflyCsv([
    { ...FIREFLY_ROWS[0], foreign_currency_code: `EUR`, foreign_amount: `'-99.00` },
  ]))
  expect(values).toMatchObject([{ amount: -1234, foreignAmount: null, foreignCurrency: null }])
})

Deno.test("history check: a row on the export's expense or revenue account is refused: it is a payee", async () => {
  const rows = await rowsOf(fireflyCsv(FIREFLY_ROWS))
  const row = [...rows[0]]
  row[6] = `expense`
  const result = checkRows(historyImportKind, [row], MAPPING, { currency: `EUR` })
  expect(result.result.rows[0].errors).toEqual([
    { code: `accountIsPayee`, values: { field: `account` } },
  ])
})

Deno.test("history check: a transfer to its own account and a row the reader could not read are refused", async () => {
  const rows = await rowsOf(fireflyCsv(FIREFLY_ROWS))
  const loop = [...rows[2]]
  loop[7] = ` checking `
  const unread = Array.from({ length: 17 }, () => ``)
  unread[0] = `unreadable`
  unread[16] = `7`
  const result = checkRows(historyImportKind, [loop, unread], MAPPING, { currency: `EUR` })
  expect(result.result.rows).toEqual([
    { row: 1, line: 4, errors: [{ code: `sameAccount` }] },
    { row: 2, line: 7, errors: [{ code: `lineUnreadable` }] },
  ])
})

Deno.test("history read: a Firefly III row that does not read becomes a refused row, the rest stay", async () => {
  const rows = await rowsOf(fireflyCsv([...FIREFLY_ROWS, { ...FIREFLY_ROWS[0], type: `Secret` }]))
  expect(rows).toHaveLength(5)
  const result = checkRows(historyImportKind, rows, MAPPING, { currency: `EUR` })
  expect(result.result.rows).toEqual([{
    row: 5,
    line: 6,
    errors: [{ code: `lineUnreadable` }],
  }])
  expect(result.values).toHaveLength(4)
})

Deno.test("history read: a file over the row cap is refused whole", async () => {
  const header = `type,amount,currency_code,date,source_name,destination_name,description`
  const line = `Withdrawal,'-1,EUR,2024-01-01,A,B,x`
  const text = [header, ...Array(APP_HISTORY_IMPORT_KIND.maxRows + 1).fill(line)].join(`\n`)
  const error = await refusalOf(encode(text))
  expect(error).toContain(`more than ${APP_HISTORY_IMPORT_KIND.maxRows} rows`)
})

Deno.test("history read: an Actual Budget database that inflates past 32 MiB is refused before it is read", async () => {
  expect(ACTUAL_DATABASE_MAX_BYTES).toBe(32 * 1024 * 1024)
  const bomb = zipSync({ "db.sqlite": new Uint8Array(ACTUAL_DATABASE_MAX_BYTES + 1) })
  expect(bomb.length).toBeLessThan(APP_HISTORY_IMPORT_KIND.maxBytes)
  const error = await refusalOf(bomb)
  expect(error).toContain(`larger than Pursekin reads`)
})

Deno.test("history read: two Actual Budget reads at once run one after the other", async () => {
  const zip = actualZip()
  const first = readFile(zip)
  const second = readFile(zip)
  expect(historyReads.locked).toBe(true)
  expect(historyReads.queued).toBe(1)
  const reads = await Promise.all([first, second])
  expect(reads.map((read) => read.ok)).toEqual([true, true])
  expect(historyReads.locked).toBe(false)
})

/**
 * Runs `run` with every `DecompressionStream` logged: `+` when one starts, then the bytes it
 * inflated when it ends. The zip readers inflate through it, so the log shows which reads were in
 * flight at once.
 */
async function withInflations(run: (log: (string | number)[]) => Promise<void>) {
  const Inflate = globalThis.DecompressionStream
  const log: (string | number)[] = []
  globalThis.DecompressionStream = class {
    readonly writable: WritableStream<BufferSource>
    readonly readable: ReadableStream<Uint8Array>
    constructor(format: CompressionFormat) {
      const inflate = new Inflate(format)
      let bytes = 0
      log.push(`+`)
      this.writable = inflate.writable
      this.readable = inflate.readable.pipeThrough(
        new TransformStream<Uint8Array, Uint8Array>({
          transform(chunk, controller) {
            bytes += chunk.length
            controller.enqueue(chunk)
          },
          flush() {
            log.push(bytes)
          },
        }),
      )
    }
  } as unknown as typeof DecompressionStream
  try {
    await run(log)
  } finally {
    globalThis.DecompressionStream = Inflate
  }
}

Deno.test("history read: two YNAB zip reads at once never parse at the same time: one inflates its register once, then the other", async () => {
  const [small, large] = [ynabCsv(), ynabCsv(`$1,012.34`)]
  await withInflations(async (log) => {
    const reads = await Promise.all([
      readFile(ynabZip(small)),
      readFile(ynabZip(large)),
    ])
    expect(reads.map((read) => read.ok)).toEqual([true, true])
    expect(log).toEqual([`+`, small.length, `+`, large.length])
  })
})

Deno.test("history read: a Firefly III read waits until a YNAB zip read in flight has parsed its register", async () => {
  const register = ynabCsv()
  await withInflations(async (log) => {
    const logged = async (name: string, read: ReturnType<typeof readFile>) => {
      const result = await read
      log.push(name)
      return result
    }
    const reads = await Promise.all([
      logged(`ynab`, readFile(ynabZip(register))),
      logged(`firefly`, readFile(fireflyCsv(FIREFLY_ROWS))),
    ])
    expect(reads.map((read) => read.ok)).toEqual([true, true])
    expect(log).toEqual([`+`, register.length, `ynab`, `firefly`])
  })
})

Deno.test("history read: every app's export is read under the lock, and only its rows leave it", async () => {
  const runExclusive = historyReads.runExclusive.bind(historyReads)
  const left: unknown[] = []
  historyReads.runExclusive = (async (fn: () => unknown) => {
    const value = await runExclusive(fn)
    left.push(value)
    return value
  }) as typeof historyReads.runExclusive
  try {
    const files = [
      fireflyCsv(FIREFLY_ROWS),
      ynabCsv(),
      ynabZip(),
      actualZip(),
      ...PHONE_APP_EXPORTS.map(({ csv }) => csv()),
    ]
    for (const file of files) {
      left.length = 0
      const read = await readFile(file)
      expect(read.ok && read.value.rows.length).toBeGreaterThan(0)
      expect(left).toHaveLength(1)
      expect(left[0]).toBe(read)
    }
  } finally {
    historyReads.runExclusive = runExclusive
  }
})

const STORED_ACCOUNTS: StoredAccount[] = [
  { id: `a-iban`, name: `Main`, currency: `EUR`, aliases: [`de00 1234 5678 0000 0000 01`] },
  { id: `a-name`, name: `SAVINGS`, currency: `EUR`, aliases: [] },
  { id: `a-usd`, name: `Dollars`, currency: `USD`, aliases: [] },
]

const STORED_CATEGORIES: StoredCategory[] = [
  { id: `c-food`, name: `food`, kind: CategoryKind.EXPENSE, archived: false },
  { id: `c-salary`, name: `Salary`, kind: CategoryKind.INCOME, archived: false },
  { id: `c-books`, name: `Books`, kind: CategoryKind.INCOME, archived: false },
]

Deno.test("history plan: an account matches by IBAN alias, then by name in any case, else is created once", async () => {
  const values = await valuesOf(fireflyCsv(FIREFLY_ROWS))
  const plan = planHistory(values, STORED_ACCOUNTS, STORED_CATEGORIES)
  // Checking's IBAN is Main's alias, written with spaces; Savings is "SAVINGS".
  expect(plan.rows.map((row) => row.account)).toEqual(Array(4).fill({ existing: `a-iban` }))
  expect(plan.rows[2].to).toEqual({ existing: `a-name` })
  const unknown = planHistory(values, [], [])
  expect(unknown.accounts).toEqual([
    { name: `Checking`, kind: AccountKind.BANK, currency: `EUR`, iban: FIREFLY_IBAN },
    { name: `Savings`, kind: AccountKind.BANK, currency: `EUR`, iban: null },
  ])
  expect(unknown.rows.map((row) => row.account)).toEqual(Array(4).fill({ created: 0 }))
})

Deno.test("history plan: a category matches by name and kind, takes a refund, else is created per kind", async () => {
  const values = await valuesOf(fireflyCsv(FIREFLY_ROWS))
  const plan = planHistory(values, STORED_ACCOUNTS, STORED_CATEGORIES)
  // Food matches "food"; Salary matches; the Books expense cannot go to an income category.
  expect(plan.rows.map((row) => row.category)).toEqual([
    { existing: `c-food` },
    { existing: `c-salary` },
    null,
    { created: 0 },
  ])
  expect(plan.categories).toEqual([{ name: `Books`, kind: CategoryKind.EXPENSE }])
  const refund = planHistory(
    [{ ...values[0], amount: 500 }, { ...values[0], amount: 700 }],
    STORED_ACCOUNTS,
    STORED_CATEGORIES,
  )
  // Money back in an expense category is a refund: it fits, and nothing is created.
  expect(refund.rows.map((row) => row.category)).toEqual([
    { existing: `c-food` },
    { existing: `c-food` },
  ])
  expect(refund.categories).toEqual([])
})

Deno.test("history plan: an entry without a category goes to one Uncategorized of its kind", async () => {
  const values = await valuesOf(ynabCsv(), `EUR`)
  const plan = planHistory(values, [], [])
  expect(plan.categories).toEqual([
    { name: `Food: Eating out`, kind: CategoryKind.EXPENSE },
    { name: UNCATEGORIZED, kind: CategoryKind.INCOME },
  ])
})

Deno.test("history plan: a row in another currency than its account has a problem, the rest none", async () => {
  const values = await valuesOf(fireflyCsv(FIREFLY_ROWS))
  const dollars = { ...values[0], account: { name: `Dollars`, iban: null, type: null } }
  const intoDollars = { ...values[2], to: { name: `Dollars`, iban: null, type: null } }
  const plan = planHistory([values[0], dollars, intoDollars], STORED_ACCOUNTS, [])
  expect(plan.rows.map((row) => row.problem)).toEqual([
    null,
    { code: `accountCurrency`, values: { held: `USD`, stated: `EUR` } },
    { code: `toCurrency`, values: { held: `USD`, stated: `EUR` } },
  ])
})

Deno.test("history plan: a transfer whose sides resolve to one stored account has a problem", async () => {
  const values = await valuesOf(fireflyCsv(FIREFLY_ROWS))
  const sameIban = { ...values[2], to: { name: `Other`, iban: FIREFLY_IBAN, type: null } }
  const plan = planHistory([sameIban], STORED_ACCOUNTS, [])
  expect(plan.rows[0].problem).toEqual({ code: `sameAccount` })
})

Deno.test("history plan: a new account takes the currency of the first row naming it", async () => {
  const values = await valuesOf(fireflyCsv(FIREFLY_ROWS))
  const inDollars = { ...values[0], currency: `USD` }
  const plan = planHistory([inDollars, values[0]], [], [])
  expect(plan.accounts[0].currency).toBe(`USD`)
  expect(plan.rows[1].problem).toEqual({
    code: `accountCurrency`,
    values: { held: `USD`, stated: `EUR` },
  })
})

Deno.test("history plan: a Firefly III loan payment and payout are transfers, and the loan is created once as a liability", async () => {
  const loanRow = { currency_code: `EUR`, date: `2024-03-05T00:00:00+01:00` }
  const values = await valuesOf(fireflyCsv([
    {
      ...loanRow,
      type: `Withdrawal`,
      amount: `'-250.00`,
      description: `Loan payment`,
      source_name: `Checking`,
      source_type: `Asset account`,
      destination_name: `Car loan`,
      destination_type: `Loan`,
    },
    {
      ...loanRow,
      type: `Deposit`,
      amount: `5000.00`,
      description: `Loan payout`,
      source_name: `Car loan`,
      source_type: `Loan`,
      destination_name: `Checking`,
      destination_type: `Asset account`,
    },
  ]))
  expect(
    values.map((
      { kind, account, to, amount, category },
    ) => [kind, account.name, to?.name, amount, category]),
  ).toEqual([
    [`transfer`, `Checking`, `Car loan`, 25000, null],
    [`transfer`, `Car loan`, `Checking`, 500000, null],
  ])
  expect(planHistory(values, [], []).accounts.map(({ name, kind }) => [name, kind])).toEqual([
    [`Checking`, AccountKind.BANK],
    [`Car loan`, AccountKind.LIABILITY],
  ])
})
