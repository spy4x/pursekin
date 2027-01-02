/**
 * The bank statement kind's column choice for a CSV Pursekin does not know, drawn in a browser DOM
 * (happy-dom): its first value, when it can be sent, the fields "Amounts are" swaps, and the
 * preview's rows and the sentences of a row that would not read.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { useState } from "preact/hooks"
import { act } from "preact/test-utils"
import { FormatContext } from "@spy4x/preact-ui/format"
import { createFormatters } from "@spy4x/time/format"
import { DATE_PATTERNS } from "@spy4x/time/date"
import { AccountKind } from "@domain/accounts"
import { MAP_COLUMNS } from "@domain/transactions"
import type { ImportOptions } from "./import-kinds.ts"
import { columnsInitial, columnsReady, datePatternLabel } from "./statement-columns.tsx"
import { type StatementImportData, statementImportView } from "./statement-import.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = { document: globalThis.document }

beforeAll(() => {
  Object.assign(globalThis, { document: window.document })
})

afterAll(async () => {
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

let root: HTMLElement | null = null

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ""
  root = null
})

const HEADER_KEY = `a`.repeat(64)
const ACCOUNT = `0190a000-0000-7000-8000-000000000001`
const EXPENSE = `0190a000-0000-7000-8000-000000000002`
const INCOME = `0190a000-0000-7000-8000-000000000003`

/** The stored options of an upload, as the server keeps them, with a column choice before. */
const SAVED = {
  accountId: ACCOUNT,
  currency: `EUR`,
  expenseCategoryId: EXPENSE,
  incomeCategoryId: INCOME,
  columns: { headerKey: `b`.repeat(64) },
}

/** A file with one amount column, comma decimals, and the server's guess for it. */
const ONE = {
  headerKey: HEADER_KEY,
  headerLine: 3,
  header: [`Booked`, `Payee`, `Details`, `Amount`, `Balance`],
  rows: [
    [`03.11.2026`, `Corner shop`, `Card`, `-12,40`, `987,60`],
    [`31.12.2026`, `Employer`, `Pay`, `2.500,00`, `3.487,60`],
  ],
  guess: {
    headerKey: HEADER_KEY,
    dateColumn: `0`,
    datePattern: `DD.MM.YYYY`,
    amountColumn: `3`,
    payeeColumn: `1`,
    memoColumn: `2`,
    balanceColumn: `4`,
    decimalMark: `,`,
  },
}

/** A file with money out and money in apart, and a guess naming both. */
const TWO = {
  headerKey: HEADER_KEY,
  header: [`Date`, `Text`, `Out`, `In`],
  rows: [
    [`2026-12-31`, `Rent`, `900.00`, ``],
    [`2026-12-30`, `Refund`, ``, `15.00`],
  ],
  guess: {
    headerKey: HEADER_KEY,
    dateColumn: `0`,
    datePattern: `YYYY-MM-DD`,
    debitColumn: `2`,
    creditColumn: `3`,
    memoColumn: `1`,
    decimalMark: `.`,
  },
}

function data(patch: Partial<StatementImportData> = {}): StatementImportData {
  return {
    accounts: [{
      id: ACCOUNT,
      name: `Main`,
      currency: `EUR`,
      kind: AccountKind.BANK,
      archived: false,
      isDefault: true,
    }],
    categories: [],
    saved: SAVED,
    ...patch,
  }
}

/** The column choice as the import page holds it: `initial`, then every change kept. */
async function mapper(payload: unknown, statement = data(), locale = `en-GB`) {
  const input = statementImportView(statement).input!
  const values: ImportOptions[] = []
  function Host() {
    const [value, setValue] = useState(() => input.initial(MAP_COLUMNS, payload))
    values.push(value)
    return (
      <FormatContext.Provider
        value={createFormatters({ locale, timeZone: `UTC`, hourCycle: null })}
      >
        {input.render({ reason: MAP_COLUMNS, payload, value, onChange: setValue, disabled: false })}
      </FormatContext.Provider>
    )
  }
  root = document.createElement(`div`)
  document.body.append(root)
  await act(() => render(<Host />, root!))
  return { value: () => values.at(-1)!, ready: () => input.ready(values.at(-1)!) }
}

function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

async function change(selector: string, value: string): Promise<void> {
  const element = find<HTMLSelectElement>(selector)
  await act(() => {
    element.value = value
    element.dispatchEvent(new window.Event(`change`, { bubbles: true }) as unknown as Event)
  })
}

/** The labels of the column selects, in order. */
function fieldLabels(): string[] {
  return [...document.querySelectorAll(`[data-e2e=statement-columns] label[for*=Column]`)]
    .map((label) => label.textContent!.replace(`*`, ``).trim())
}

/** The preview's body rows as the text of their cells. */
function previewText(): string[] {
  return [...document.querySelectorAll(`tbody tr`)].map((row) =>
    [...row.querySelectorAll(`th, td`)].map((cell) => cell.textContent!.trim()).join(` | `)
  )
}

/** One answer with every part `ready` checks, in one column. */
const COMPLETE: ImportOptions = {
  headerKey: HEADER_KEY,
  dateColumn: `0`,
  datePattern: `DD.MM.YYYY`,
  amountColumn: `3`,
  decimalMark: `,`,
}

describe(`when the column choice can be sent`, () => {
  it(`is ready with the date and the amount column in one-column mode`, () => {
    expect(columnsReady(COMPLETE)).toBe(true)
  })

  it(`is not ready without the date column`, () => {
    const { dateColumn: _, ...rest } = COMPLETE
    expect(columnsReady(rest)).toBe(false)
  })

  it(`is not ready without the amount column in one-column mode`, () => {
    const { amountColumn: _, ...rest } = COMPLETE
    expect(columnsReady(rest)).toBe(false)
  })

  it(`is ready with the date, money out and money in in two-column mode`, () => {
    const { amountColumn: _, ...rest } = COMPLETE
    expect(columnsReady({ ...rest, debitColumn: `2`, creditColumn: `3` })).toBe(true)
  })

  it(`is not ready with only money out or only money in in two-column mode`, () => {
    const { amountColumn: _, ...rest } = COMPLETE
    expect(columnsReady({ ...rest, debitColumn: `2` })).toBe(false)
    expect(columnsReady({ ...rest, creditColumn: `3` })).toBe(false)
  })

  it(`is not ready when one column is chosen for two fields`, () => {
    expect(columnsReady({ ...COMPLETE, payeeColumn: `3` })).toBe(false)
    expect(columnsReady({ ...COMPLETE, currencyColumn: `3` })).toBe(false)
  })
})

describe(`the column choice's first value`, () => {
  it(`keeps the upload's account and categories, since the answer replaces the stored options`, () => {
    const value = columnsInitial(SAVED, MAP_COLUMNS, ONE)
    expect(value).toEqual({
      accountId: ACCOUNT,
      expenseCategoryId: EXPENSE,
      incomeCategoryId: INCOME,
      ...ONE.guess,
    })
  })

  it(`starts a guess with one amount column in one-column mode`, async () => {
    await mapper(ONE)
    expect(find<HTMLSelectElement>(`#statement-columns-setting-amounts`).value).toBe(`one`)
    expect(fieldLabels()).toEqual([`Date`, `Amount`, `Currency`, `Payee`, `Memo`, `Balance`])
  })

  it(`starts a guess with money out and money in apart in two-column mode`, async () => {
    const { value } = await mapper(TWO)
    expect(find<HTMLSelectElement>(`#statement-columns-setting-amounts`).value).toBe(`two`)
    expect(fieldLabels()).toEqual([
      `Date`,
      `Money out`,
      `Money in`,
      `Currency`,
      `Payee`,
      `Memo`,
      `Balance`,
    ])
    expect(value().amountColumn).toBeUndefined()
  })

  it(`starts without a guess in one-column mode, the first date order, a point for decimals and no column`, async () => {
    const { value, ready } = await mapper({ ...ONE, guess: null })
    expect(value()).toEqual({
      accountId: ACCOUNT,
      expenseCategoryId: EXPENSE,
      incomeCategoryId: INCOME,
      headerKey: HEADER_KEY,
      datePattern: `YYYY-MM-DD`,
      decimalMark: `.`,
    })
    expect(find<HTMLSelectElement>(`#statement-columns-setting-amounts`).value).toBe(`one`)
    for (const key of [`dateColumn`, `amountColumn`, `payeeColumn`, `memoColumn`]) {
      expect(find<HTMLSelectElement>(`#statement-columns-${key}`).value).toBe(``)
    }
    expect(ready()).toBe(false)
  })

  it(`takes the date order that reads the date column once one is chosen`, async () => {
    const { value } = await mapper({ ...ONE, guess: null })
    await change(`#statement-columns-dateColumn`, `0`)
    expect(value().datePattern).toBe(`DD.MM.YYYY`)
  })

  it(`writes each date order as 31 December 2026 in it, each one different`, () => {
    expect(datePatternLabel(`DD.MM.YYYY`).replace(/[⁦⁩]/g, ``)).toBe(`31.12.2026`)
    expect(datePatternLabel(`MM/DD/YY`).replace(/[⁦⁩]/g, ``)).toBe(`12/31/26`)
    expect(new Set(DATE_PATTERNS.map(datePatternLabel)).size).toBe(DATE_PATTERNS.length)
  })
})

describe(`"Amounts are"`, () => {
  it(`swaps the amount for money out and money in, sending only the shown choice's columns`, async () => {
    const { value, ready } = await mapper(ONE)
    await change(`#statement-columns-setting-amounts`, `two`)
    expect(fieldLabels()).toEqual([
      `Date`,
      `Money out`,
      `Money in`,
      `Currency`,
      `Payee`,
      `Memo`,
      `Balance`,
    ])
    expect(value().amountColumn).toBeUndefined()
    expect(ready()).toBe(false)
    expect(find(`[data-e2e=statement-columns]`).textContent)
      .toContain(`Choose the column that holds this.`)
  })

  it(`keeps the columns chosen for each choice when switched back and forth`, async () => {
    const { value } = await mapper(TWO)
    await change(`#statement-columns-setting-amounts`, `one`)
    expect(value().debitColumn).toBeUndefined()
    await change(`#statement-columns-amountColumn`, `2`)
    await change(`#statement-columns-setting-amounts`, `two`)
    expect([value().debitColumn, value().creditColumn, value().amountColumn])
      .toEqual([`2`, `3`, undefined])
    await change(`#statement-columns-setting-amounts`, `one`)
    expect([value().amountColumn, value().debitColumn]).toEqual([`2`, undefined])
  })
})

describe(`the column choice's preview`, () => {
  it(`reads the rows by their file line, the date in the person's format and amounts as signed money in the account's currency`, async () => {
    await mapper(ONE)
    expect(previewText()).toEqual([
      `4 | 3 Nov 2026 | -€12.40 | Corner shop | Card | €987.60`,
      `5 | 31 Dec 2026 | €2,500.00 | Employer | Pay | €3,487.60`,
    ])
  })

  it(`writes money out as negative and money in as positive in two-column mode`, async () => {
    await mapper(TWO)
    expect(previewText()).toEqual([
      `2 | 31 Dec 2026 | -€900.00 | Empty | Rent`,
      `3 | 30 Dec 2026 | Empty | €15.00 | Refund`,
    ])
  })

  it(`names a date the chosen order does not read`, async () => {
    await mapper(ONE)
    await change(`#statement-columns-setting-datePattern`, `MM/DD/YYYY`)
    expect(find(`[data-e2e=statement-columns]`).textContent)
      .toContain(`“⁨03.11.2026⁩” isn't a date in the chosen date order.`)
  })

  it(`names an amount that is no number in the chosen number format`, async () => {
    await mapper({ ...ONE, rows: [[`03.11.2026`, `Shop`, ``, `twelve`, ``]] })
    expect(find(`[data-e2e=statement-columns]`).textContent)
      .toContain(`“⁨twelve⁩” isn't a number. Check the number format.`)
  })

  it(`reads amounts with digit groups beside a total line that holds no number`, async () => {
    await mapper({
      ...ONE,
      rows: [[`03.11.2026`, `Shop`, ``, `-1.234,56`, ``], [
        `Summe`,
        ``,
        ``,
        `1.234,56 EUR netto`,
        ``,
      ]],
    })
    expect(previewText()[0]).toContain(`-€1,234.56`)
  })

  it(`names a row whose money out and money in are both empty`, async () => {
    await mapper({ ...TWO, rows: [[`2026-12-31`, `Nothing`, ``, ``]] })
    expect(find(`[data-e2e=statement-columns]`).textContent)
      .toContain(`Money out and money in are both empty.`)
  })

  it(`names a row whose money out and money in are both filled`, async () => {
    await mapper({ ...TWO, rows: [[`2026-12-31`, `Both`, `1.00`, `2.00`]] })
    expect(find(`[data-e2e=statement-columns]`).textContent)
      .toContain(`Money out and money in are both filled. A row can have only one.`)
  })

  it(`shows the file's cells as text, never as markup`, async () => {
    const markup = `<img src=x onerror="globalThis.hacked=1">`
    await mapper({
      ...ONE,
      header: [markup, ...ONE.header.slice(1)],
      rows: [[`03.11.2026`, markup, markup, `-1,00`, ``]],
    })
    expect(document.querySelector(`[data-e2e=statement-columns] img`)).toBeNull()
    expect(find(`[data-e2e=statement-columns]`).textContent).toContain(markup)
  })
})

describe(`the column question on the import page`, () => {
  it(`says Pursekin does not know the bank's columns yet and that the group keeps the choice`, () => {
    const input = statementImportView(data()).input!
    const t = { t: (key: string) => key } as never
    expect(input.describe(t, MAP_COLUMNS, ONE)).toBe(`ImportStatement.describeColumns`)
  })

  it(`draws no form for a payload that is not a column question`, () => {
    const input = statementImportView(data()).input!
    const node = input.render({
      reason: MAP_COLUMNS,
      payload: { header: `not a list` },
      value: {},
      onChange: () => {},
      disabled: false,
    })
    expect(node).toBeNull()
  })
})

describe(`the currency column and ambiguous date order`, () => {
  const AMBIGUOUS = {
    headerKey: HEADER_KEY,
    headerLine: 1,
    header: [`Date`, `Payee`, `Amount`, `Currency`],
    rows: [
      [`03/05/2026`, `Shop`, `-12.40`, `USD`],
      [`04/06/2026`, `Cafe`, `-5.00`, `XX`],
    ],
    datePatterns: [`DD/MM/YYYY`, `MM/DD/YYYY`],
    guess: {
      headerKey: HEADER_KEY,
      dateColumn: `0`,
      amountColumn: `2`,
      payeeColumn: `1`,
      currencyColumn: `3`,
      decimalMark: `.`,
    },
  }

  it(`keeps currencyColumn from the guess and validates currency rows even while datePattern is empty`, async () => {
    const { value, ready } = await mapper(AMBIGUOUS)
    expect(value().currencyColumn).toBe(`3`)
    expect(value().datePattern).toBe(``)
    expect(ready()).toBe(false)
    const text = find(`[data-e2e=statement-columns]`).textContent!
    expect(text).toContain(`The account is in ⁨EUR⁩, the row in ⁨USD⁩`)
    expect(text).toContain(`“⁨XX⁩” isn't a 3-letter currency code, like EUR.`)
    expect(text).not.toContain(`isn't a date in the chosen date order.`)
  })

  it(`shows localized rival readings with the distinguishing sample cell and clears the error once picked`, async () => {
    const { value, ready } = await mapper(AMBIGUOUS)
    const select = find<HTMLSelectElement>(`#statement-columns-setting-datePattern`)
    expect(select.value).toBe(``)
    const labels = [...select.options].map((option) => option.textContent!)
    expect(labels[0]).toBe(`Choose date order`)
    expect(labels[1]).toContain(`3 May 2026`)
    expect(labels[1]).toContain(`03/05/2026`)
    expect(labels[2]).toContain(`5 March 2026`)
    expect(labels[2]).toContain(`03/05/2026`)
    expect(find(`[data-e2e=statement-columns]`).textContent)
      .toContain(`Choose which reading matches ⁨03/05/2026⁩.`)

    await change(`#statement-columns-setting-datePattern`, `MM/DD/YYYY`)
    expect(value().datePattern).toBe(`MM/DD/YYYY`)
    expect(ready()).toBe(true)
    expect([...select.options].some((option) => option.value === ``)).toBe(false)
    expect(find(`[data-e2e=statement-columns]`).textContent)
      .not.toContain(`Choose which reading matches`)
    expect(previewText()[0]).toContain(`5 Mar 2026`)
  })

  it(`clears datePattern when choosing an ambiguous dateColumn and picks the only order when unambiguous`, async () => {
    const both = {
      headerKey: HEADER_KEY,
      header: [`Ambiguous`, `Unambiguous`, `Amount`],
      rows: [
        [`03/05/2026`, `13/05/2026`, `-10.00`],
        [`04/06/2026`, `14/06/2026`, `-5.00`],
      ],
      guess: null,
    }
    const { value } = await mapper(both)
    await change(`#statement-columns-dateColumn`, `0`)
    expect(value().datePattern).toBe(``)
    await change(`#statement-columns-dateColumn`, `1`)
    expect(value().datePattern).toBe(`DD/MM/YYYY`)
  })

  it(`names the month in ambiguous date order options in Arabic`, async () => {
    await mapper(AMBIGUOUS, data(), `ar`)
    const select = find<HTMLSelectElement>(`#statement-columns-setting-datePattern`)
    const labels = [...select.options].map((option) => option.textContent!)
    expect(labels[1]).toContain(`مايو`)
    expect(labels[2]).toContain(`مارس`)
    expect(labels[1]).not.toBe(labels[2])
  })

  it(`restores datePattern when switching an ambiguous dateColumn to a non-date column or clearing it`, async () => {
    const { value } = await mapper(AMBIGUOUS)
    expect(value().datePattern).toBe(``)
    await change(`#statement-columns-dateColumn`, `1`)
    expect(value().datePattern).toBe(DATE_PATTERNS[0])
    expect(find<HTMLSelectElement>(`#statement-columns-setting-datePattern`).value)
      .toBe(DATE_PATTERNS[0])

    await change(`#statement-columns-dateColumn`, `0`)
    expect(value().datePattern).toBe(``)
    await change(`#statement-columns-dateColumn`, ``)
    expect(value().datePattern).toBe(DATE_PATTERNS[0])
    expect(find<HTMLSelectElement>(`#statement-columns-setting-datePattern`).value)
      .toBe(DATE_PATTERNS[0])
  })

  it(`drops stale rival datePatterns when an AI refused guess chooses another dateColumn with a datePattern`, async () => {
    const payload = {
      headerKey: HEADER_KEY,
      headerLine: 1,
      header: [`OldDate`, `IsoDate`, `Amount`],
      rows: [
        [`03/05/2026`, `2026-05-03`, `-10.00`],
        [`04/06/2026`, `2026-06-04`, `-5.00`],
      ],
      datePatterns: [`DD/MM/YYYY`, `MM/DD/YYYY`],
      aiProvider: `deepseek`,
      guess: {
        headerKey: HEADER_KEY,
        dateColumn: `0`,
        amountColumn: `2`,
        decimalMark: `.`,
      },
    }
    const ai = {
      sample: () => Promise.resolve({ provider: `deepseek`, prompt: `x` }),
      send: () =>
        Promise.resolve({
          status: `refused` as const,
          failure: `failed` as const,
          guess: {
            headerKey: HEADER_KEY,
            dateColumn: `1`,
            datePattern: `YYYY-MM-DD`,
            amountColumn: `2`,
            decimalMark: `.`,
          },
        }),
    }
    const { value, ready } = await mapper(payload, data({ ai }))
    expect(value().datePattern).toBe(``)
    await act(async () => {
      find<HTMLButtonElement>(`[data-e2e=statement-ai-offer]`).click()
      await Promise.resolve()
    })
    await act(async () => {
      find<HTMLButtonElement>(`[data-e2e=statement-ai-send]`).click()
      await Promise.resolve()
    })
    expect(value().datePattern).toBe(`YYYY-MM-DD`)
    expect(find<HTMLSelectElement>(`#statement-columns-setting-datePattern`).value)
      .toBe(`YYYY-MM-DD`)
    expect(ready()).toBe(true)
  })

  it(`passes updated question to ColumnsForm when an AI refused guess keeps dateColumn and supplies a datePattern outside datePatterns`, async () => {
    const payload = {
      ...AMBIGUOUS,
      aiProvider: `deepseek`,
    }
    const ai = {
      sample: () => Promise.resolve({ provider: `deepseek`, prompt: `x` }),
      send: () =>
        Promise.resolve({
          status: `refused` as const,
          failure: `failed` as const,
          guess: {
            headerKey: HEADER_KEY,
            dateColumn: `0`,
            datePattern: `DD.MM.YYYY`,
            amountColumn: `2`,
            decimalMark: `.`,
          },
        }),
    }
    const { value, ready } = await mapper(payload, data({ ai }))
    await act(async () => {
      find<HTMLButtonElement>(`[data-e2e=statement-ai-offer]`).click()
      await Promise.resolve()
    })
    await act(async () => {
      find<HTMLButtonElement>(`[data-e2e=statement-ai-send]`).click()
      await Promise.resolve()
    })
    const select = find<HTMLSelectElement>(`#statement-columns-setting-datePattern`)
    expect(value().datePattern).toBe(`DD.MM.YYYY`)
    expect(select.value).toBe(`DD.MM.YYYY`)
    expect([...select.options].map((option) => option.value)).toEqual([...DATE_PATTERNS])
    expect(ready()).toBe(true)
  })

  it(`falls back to datePatternLabel and chooseDateOrder when no row distinguishes rival date orders`, async () => {
    const noDistinguishing = {
      ...AMBIGUOUS,
      rows: [[`01/01/2026`, `Shop`, `-12.40`, `EUR`]],
    }
    await mapper(noDistinguishing)
    const select = find<HTMLSelectElement>(`#statement-columns-setting-datePattern`)
    const labels = [...select.options].map((option) => option.textContent!)
    expect(labels).toEqual([
      `Choose date order`,
      datePatternLabel(`DD/MM/YYYY`),
      datePatternLabel(`MM/DD/YYYY`),
    ])
    const text = find(`[data-e2e=statement-columns]`).textContent!
    expect(text).not.toContain(`⁨⁩`)
    expect(text).toContain(`Choose date order`)
    expect(text).not.toContain(`Choose which reading matches`)
  })
})
