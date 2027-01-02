/**
 * "Check the rows" of the two money kinds, an app's history and a bank statement, drawn in a
 * browser DOM (happy-dom): the rows as amounts, dates and names, the rows with a problem, and a
 * preview that is out of date. The kinds' own controls are tested beside each kind.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { type ComponentChildren, render } from "preact"
import { useState } from "preact/hooks"
import { act } from "preact/test-utils"
import { FormatContext } from "@spy4x/preact-ui/format"
import { createFormatters } from "@spy4x/time/format"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import { type Catalog, createTranslator } from "@spy4x/platform/universal/i18n"
import app from "@i18n/app/en.ts"
import ar from "@i18n/app/ar.ts"
import { AccountKind } from "@domain/accounts"
import { CategoryKind } from "@domain/categories"
import type {
  ImportCheckResult,
  ImportReason,
  ImportRowErrors,
  ImportRowReview,
  ImportSummary,
} from "@domain/imports"
import { historyImportView } from "./history-import.tsx"
import { summary } from "./import-fixtures.tsx"
import { ImportScreen, type ImportScreenProps } from "./import-screen.tsx"
import { type StatementImportData, statementImportView } from "./statement-import.tsx"

const window = new Window({ url: "http://app.localhost/" })
const own = { document: globalThis.document }
const FORMAT = createFormatters({ locale: `en-GB`, timeZone: `UTC`, hourCycle: null })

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
  document.body.innerHTML = ``
  root = null
})

async function mount(node: ComponentChildren): Promise<void> {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ``
  root = document.createElement(`div`)
  document.body.append(root)
  await act(() =>
    render(<FormatContext.Provider value={FORMAT}>{node}</FormatContext.Provider>, root!)
  )
}

function has(selector: string): boolean {
  return document.querySelector(selector) !== null
}

function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

/** An element's words, with no-break spaces read as spaces and no direction marks. */
function said(element: Element): string {
  return element.textContent!.replace(/[\u200e\u200f\u2066-\u2069]/g, ``).replace(/\s+/g, ` `)
    .trim()
}

function texts(selector: string): string[] {
  return [...document.querySelectorAll(selector)].map(said)
}

/** The list's column names. */
const heads = () => texts(`[data-e2e="import-review"] thead th`)

/** What the row at `index` says under column `name`. */
function cell(name: string, index = 0): string {
  const at = heads().indexOf(name)
  if (at < 0) throw new Error(`no column ${name}, only ${heads().join(`, `)}`)
  return said(document.querySelectorAll(`[data-e2e="import-review-row"]`)[index].children[at])
}

const CHECKING = `019a0000-0000-7000-8000-0000000000a1`
const FOOD = `019a0000-0000-7000-8000-0000000000c1`
const DINING = `019a0000-0000-7000-8000-0000000000c2`
const ENTRY = `019a0000-0000-7000-8000-0000000000e1`

const DATA: StatementImportData = {
  accounts: [{
    id: CHECKING,
    name: `Checking`,
    currency: `EUR`,
    kind: AccountKind.BANK,
    archived: false,
    isDefault: true,
  }],
  categories: [
    { id: FOOD, name: `Food`, parentId: null, kind: CategoryKind.EXPENSE, archived: false },
    { id: DINING, name: `Dining`, parentId: FOOD, kind: CategoryKind.EXPENSE, archived: false },
  ],
  entryAccount: () => `Savings`,
}

/** The keys of an app history's columns, in the server's order (`history-import.ts`, `COLUMNS`). */
const HISTORY = [
  `kind`,
  `date`,
  `amount`,
  `currency`,
  `account`,
  `accountIban`,
  `accountType`,
  `toAccount`,
  `toAccountIban`,
  `toAccountType`,
  `foreignAmount`,
  `foreignCurrency`,
  `category`,
  `payee`,
  `description`,
  `notes`,
  `line`,
]
const HISTORY_REQUIRED = [`kind`, `date`, `amount`, `account`]
const STATEMENT = [`date`, `amount`, `currency`, `payee`, `memo`, `reference`]

type Cells = Record<string, string>

const EXPENSE: Cells = {
  kind: `entry`,
  date: `2026-11-03`,
  amount: `-54.20`,
  currency: `EUR`,
  account: `checking`,
  category: `Dining`,
  payee: `Cafe Mila`,
  line: `12`,
}
const TRANSFER: Cells = {
  kind: `transfer`,
  date: `2026-11-04`,
  amount: `500.00`,
  currency: `EUR`,
  account: `checking`,
  toAccount: `Dollar savings`,
  line: `13`,
}

function reviewed(
  keys: readonly string[],
  cells: Cells,
  row: number,
  rest: Partial<ImportRowReview> = {},
): ImportRowReview {
  return {
    row,
    cells: keys.map((key) => cells[key] ?? ``),
    skip: null,
    suggestions: {},
    overridable: false,
    ...rest,
  }
}

function checkOf(
  keys: readonly string[],
  reviews: ImportRowReview[],
  rest: Partial<ImportCheckResult> = {},
): ImportCheckResult {
  return {
    rowCount: reviews.length,
    valid: reviews.length,
    withErrors: 0,
    rows: [],
    reviews,
    filled: keys.filter((_, at) => reviews.some((review) => review.cells[at] !== ``)),
    ...rest,
  }
}

function history(
  rows: { cells: Cells; rest?: Partial<ImportRowReview> }[],
  rest: Partial<ImportCheckResult> = {},
  props: Partial<ImportScreenProps> = {},
) {
  // The refused rows near the top are on it, as they are in a real preview.
  const sample = [HISTORY.map((key) => EXPENSE[key] ?? ``)]
  const mapping = Object.fromEntries(HISTORY.map((key, column) => [key, column]))
  const fields = HISTORY.map((key) => ({
    key,
    label: key,
    required: HISTORY_REQUIRED.includes(key),
  }))
  return (
    <ImportScreen
      kind={historyImportView(DATA)}
      groupName="Family"
      summary={summary({
        kind: `app-history`,
        fields,
        preview: { columns: HISTORY, sample, mapping, choices: {}, keep: [] },
        options: { currency: `EUR` },
      })}
      mapping={mapping}
      check={checkOf(
        HISTORY,
        rows.map(({ cells, rest }, index) => reviewed(HISTORY, cells, index + 1, rest)),
        rest,
      )}
      {...props}
    />
  )
}

function statement(
  rows: { cells: Cells; rest?: Partial<ImportRowReview> }[],
  props: Partial<ImportScreenProps> = {},
  preview: Partial<NonNullable<ImportSummary["preview"]>> = {},
) {
  const mapping = Object.fromEntries(STATEMENT.map((key, column) => [key, column]))
  return (
    <ImportScreen
      kind={statementImportView(DATA)}
      groupName="Family"
      summary={summary({
        kind: `bank-statement`,
        fields: [
          { key: `date`, label: `Date`, required: true },
          { key: `amount`, label: `Amount`, required: true },
          ...STATEMENT.slice(2).map((key) => ({ key, label: key })),
          { key: `category`, label: `Category`, choice: true },
          { key: `transfer`, label: `Transfer`, choice: true },
        ],
        preview: { columns: STATEMENT, sample: [], mapping, choices: {}, keep: [], ...preview },
        options: { accountId: CHECKING, currency: `EUR` },
      })}
      mapping={mapping}
      check={checkOf(
        STATEMENT,
        rows.map(({ cells, rest }, index) => reviewed(STATEMENT, cells, index + 1, rest)),
      )}
      {...props}
    />
  )
}

const SAVED: ImportReason = { code: `savedBefore` }

describe("an amount in the list", () => {
  it("has separators, its currency and that currency's own decimals", async () => {
    await mount(history([
      { cells: { ...EXPENSE, amount: `-1234567.89` } },
      { cells: { ...EXPENSE, amount: `-54200`, currency: `JPY` } },
      { cells: { ...EXPENSE, amount: `2000.00` } },
    ]))
    expect(cell(`Amount`, 0)).toBe(`-€1,234,567.89`)
    expect(cell(`Amount`, 1)).toMatch(/^-(JP)?¥54,200$/)
    expect(cell(`Amount`, 2)).toBe(`+€2,000.00`)
  })

  it("takes the upload's currency when the file's row names none", async () => {
    await mount(history([{ cells: { ...EXPENSE, currency: `` } }]))
    expect(cell(`Amount`)).toBe(`-€54.20`)
  })

  it("shows the received amount of a transfer only when the two currencies differ", async () => {
    await mount(history([
      { cells: { ...TRANSFER, foreignAmount: `540.10`, foreignCurrency: `USD` } },
      { cells: { ...TRANSFER, foreignAmount: `500.00`, foreignCurrency: `EUR` } },
      { cells: TRANSFER },
    ]))
    expect(cell(`Amount`, 0)).toMatch(/^€500\.00 (US)?\$540\.10 received$/)
    expect(cell(`Amount`, 1)).toBe(`€500.00`)
    expect(cell(`Amount`, 2)).toBe(`€500.00`)
  })

  it("shows what an entry cost abroad under its amount, without calling it received", async () => {
    await mount(
      history([{ cells: { ...EXPENSE, foreignAmount: `-60.00`, foreignCurrency: `USD` } }]),
    )
    expect(cell(`Amount`)).toMatch(/^-€54\.20 -(US)?\$60\.00$/)
  })
})

describe("a row of an app's history", () => {
  it("shows the export's line, the date, the category's path, the payee and the account", async () => {
    await mount(history([{
      cells: { ...EXPENSE, description: `Lunch`, notes: `Cafe Mila` },
      rest: { suggestions: { accountId: CHECKING, categoryId: DINING } },
    }]))
    expect(heads()).toEqual([`Line`, `Date`, `Amount`, `Category`, `Payee`, `Account`])
    expect(cell(`Line`)).toBe(`Line 12`)
    expect(cell(`Date`)).toBe(`3 Nov 2026`)
    expect(cell(`Category`)).toBe(`Food › Dining`)
    expect(cell(`Account`)).toBe(`Checking`)
    // The payee, then the rest without the text it already said.
    expect(cell(`Payee`).replaceAll(` `, ``)).toBe(`CafeMilaLunch`)
  })

  it("shows a transfer's two accounts, from and to, with no sign on its amount", async () => {
    await mount(history([{
      cells: TRANSFER,
      rest: { suggestions: { accountId: CHECKING, toAccountId: `new` } },
    }]))
    expect(cell(`Category`)).toBe(`Transfer`)
    expect(cell(`Account`)).toBe(`Checking to New: Dollar savings`)
    expect(cell(`Amount`)).toBe(`€500.00`)
  })

  it("says only New for a record the save creates and the file does not name", async () => {
    await mount(history([
      {
        cells: { ...EXPENSE, category: ``, account: `` },
        rest: { suggestions: { accountId: `new`, categoryId: `new` } },
      },
      { cells: EXPENSE },
    ]))
    expect(cell(`Category`)).toBe(`New`)
    expect(cell(`Account`)).toBe(`New`)
  })

  it("draws no column for a field no row of the file has a value in", async () => {
    await mount(history([{ cells: { ...EXPENSE, payee: ``, category: `` } }]))
    expect(heads()).toEqual([`Line`, `Date`, `Amount`, `Account`])
  })

  it("draws a column whose only value is further down than the rows shown", async () => {
    await mount(history([{ cells: { ...EXPENSE, payee: `` } }], { filled: [`payee`] }))
    expect(heads()).toContain(`Payee`)
  })

  it("draws no column matcher and is headed by the check itself", async () => {
    await mount(history([{ cells: EXPENSE }]))
    expect(has(`#import-mapper`)).toBe(false)
    expect(find(`[data-e2e="import-heading"]`).textContent).toBe(`Check the rows`)
    expect(texts(`h2, h3`)).toEqual([`Check the rows`])
  })
})

describe("a row that is left out", () => {
  it("says why, and the status column shows only then", async () => {
    await mount(history([{ cells: EXPENSE, rest: { skip: SAVED } }, { cells: EXPENSE }]))
    expect(heads()).toContain(`Status`)
    expect(cell(`Status`, 0)).toBe(`Saved before`)
    expect(cell(`Status`, 1)).toBe(``)
    expect(has(`[data-e2e="import-keep"]`)).toBe(false)
  })

  it("names both currencies when the account holds another one", async () => {
    await mount(history([{
      cells: EXPENSE,
      rest: { skip: { code: `accountCurrency`, values: { held: `USD`, stated: `EUR` } } },
    }]))
    expect(cell(`Status`)).toBe(`The account is in USD, the row in EUR`)
  })

  it("reads Skipped for a code or an old sentence this page does not know", async () => {
    await mount(history([
      { cells: EXPENSE, rest: { skip: { code: `later` } as unknown as ImportReason } },
      { cells: EXPENSE, rest: { skip: `Saved before` as unknown as ImportReason } },
    ]))
    expect(cell(`Status`, 0)).toBe(`Skipped`)
    expect(cell(`Status`, 1)).toBe(`Skipped`)
  })

  it("can be imported anyway when the skip allows it, which counts one row more", async () => {
    const rows = [
      { cells: { date: `2026-11-01`, amount: `-12.50`, payee: `Cafe` } },
      {
        cells: { date: `2026-11-02`, amount: `-50.00`, payee: `Savings` },
        rest: { skip: { code: `matchesTransfer` } as ImportReason, overridable: true },
      },
      { cells: { date: `2026-11-03`, amount: `-9.00`, payee: `Shop` }, rest: { skip: SAVED } },
    ]
    function Page() {
      const [keep, setKeep] = useState<number[]>([])
      return statement(rows, { keep, onKeep: (row, on) => setKeep(on ? [row] : []) })
    }
    await mount(<Page />)
    expect(find(`[data-e2e="import-submit"]`).textContent).toBe(`Import 1 transaction`)
    const boxes = document.querySelectorAll<HTMLElement>(`[data-e2e="import-keep"]`)
    expect(boxes.length).toBe(1)
    await act(() => {
      boxes[0].click()
    })
    expect(find(`[data-e2e="import-submit"]`).textContent).toBe(`Import 2 transactions`)
    expect(cell(`Status`, 1)).toBe(`Matches a transfer Import anyway`)
  })

  it("names the likely matched entry and formatted date and lets the person import it anyway", async () => {
    const rows = [
      {
        cells: { date: `2026-01-11`, amount: `-4.50`, payee: `CARD COFFEE SHOP` },
        rest: {
          skip: {
            code: `matchesEntry` as const,
            values: { entry: `Morning coffee`, date: `2026-01-10` },
          },
          overridable: true,
        },
      },
    ]
    function Page() {
      const [keep, setKeep] = useState<number[]>([])
      return statement(rows, { keep, onKeep: (row, on) => setKeep(on ? [row] : []) })
    }
    await mount(<Page />)
    expect(find(`[data-e2e="import-submit"]`).textContent).toBe(`Import 0 transactions`)
    expect(cell(`Status`, 0)).toBe(`Likely matches “Morning coffee” (10 Jan 2026) Import anyway`)
    const box = find<HTMLElement>(`[data-e2e="import-keep"]`)
    await act(() => {
      box.click()
    })
    expect(find(`[data-e2e="import-submit"]`).textContent).toBe(`Import 1 transaction`)
  })
})

describe("a row of a bank statement", () => {
  it("has the category to choose with the transfer under it, and the memo under the payee", async () => {
    await mount(statement([{
      cells: { date: `2026-11-01`, amount: `-50.00`, payee: `Bank`, memo: `Save`, reference: `R7` },
      rest: { suggestions: { transfer: ENTRY } },
    }]))
    expect(heads()).toEqual([`Line`, `Date`, `Amount`, `Category`, `Payee`])
    expect(cell(`Line`)).toBe(`Line 2`)
    expect(cell(`Payee`)).toBe(`Bank Save · R7`)
    const category = document.querySelectorAll(`[data-e2e="import-review-row"] td`)[2]
    expect([...category.querySelectorAll(`select, input`)].map((el) => el.id)).toEqual([
      `import-choice-1-category`,
      `import-choice-1-transfer`,
    ])
  })
})

describe("the rows with a problem", () => {
  const empty: ImportRowErrors = {
    row: 1,
    line: 4,
    errors: [{ code: `amountInvalid`, values: { field: `amount`, currency: `EUR` } }, {
      code: `fieldEmpty`,
      values: { field: `account` },
    }],
  }

  it("lists each refused row once with the export's line, also one near the top", async () => {
    await mount(history([{ cells: EXPENSE }], {
      rowCount: 1238,
      valid: 1235,
      withErrors: 3,
      rows: [empty, { row: 30, errors: [{ code: `dateInvalid` }] }],
    }))
    expect(find(`#import-problems`).textContent).toBe(`Rows with a problem`)
    expect(texts(`[data-e2e="import-line"]`)).toEqual([`4`, `31`])
    expect(texts(`[data-e2e="import-problem"] p`)).toEqual([
      `Amount: not an amount in EUR`,
      `Account: empty`,
      `The date is not valid`,
    ])
    expect(find(`[data-e2e="import-more"]`).textContent).toContain(`1`)
    // A refused row is no skipped one.
    expect(find(`[data-e2e="import-review-summary"]`).textContent).toContain(`0 skipped`)
  })

  it("are one press away from the count, which moves focus to their heading", async () => {
    await mount(
      history([{ cells: EXPENSE }], { rowCount: 2, valid: 1, withErrors: 1, rows: [empty] }),
    )
    expect(find(`[data-e2e="import-see-problems"]`).textContent).toBe(`See 1 row with a problem`)
    await act(() => {
      find(`[data-e2e="import-see-problems"]`).click()
    })
    expect(document.activeElement?.id).toBe(`import-problems`)
  })

  it("are not mentioned when there are none", async () => {
    await mount(history([{ cells: EXPENSE }]))
    expect(has(`[data-e2e="import-see-problems"]`)).toBe(false)
    expect(has(`#import-problems`)).toBe(false)
  })
})

describe("before the check answers", () => {
  it("says the rows are being checked", async () => {
    await mount(history([], {}, { check: null, checking: true }))
    expect(find(`[data-e2e="import-checking"]`).textContent).toBe(`Checking the rows…`)
    expect(find(`[data-e2e="import-heading"]`).textContent).toBe(`Check the rows`)
  })
})

describe("a preview that is out of date", () => {
  function expectOutdated() {
    expect(find(`[data-e2e="import-outdated"]`).textContent).toContain(
      `This preview is out of date. Upload the file again.`,
    )
    expect(find(`[data-e2e="import-outdated"] a`).textContent).toBe(`Choose another file`)
    expect(has(`[data-e2e="import-submit"]`)).toBe(false)
    expect(has(`[data-e2e="import-review"]`)).toBe(false)
    expect(has(`[data-e2e="import-cancel"]`)).toBe(true)
  }

  it("takes the list's place when the saved match names a field the kind no longer has", async () => {
    await mount(statement([], { mapping: { date: 0, amount: 1, iban: 2 } }))
    expectOutdated()
  })

  it("takes the list's place when the saved match names a column the file lacks", async () => {
    await mount(statement([], { mapping: { date: 0, amount: 9 } }))
    expectOutdated()
  })

  it("takes the list's place when a required field has no column", async () => {
    await mount(statement([], { mapping: { date: 0 } }))
    expectOutdated()
  })

  it("takes the list's place when the server refuses the match", async () => {
    await mount(history([{ cells: EXPENSE }], {}, { check: null, outdated: true }))
    expectOutdated()
  })
})

describe("the list in Arabic", () => {
  it("leaves no English word of the app beside the file's own text", async () => {
    const t = createTranslator({
      language: `ar`,
      catalogs: [{ source: app as Catalog, translation: ar as Catalog }],
    })
    await mount(
      <I18nContext.Provider value={t}>
        {history([
          { cells: EXPENSE, rest: { skip: SAVED, suggestions: { categoryId: `new` } } },
          { cells: { ...TRANSFER, foreignAmount: `540.10`, foreignCurrency: `USD` } },
        ], {
          withErrors: 1,
          rows: [{ row: 3, errors: [{ code: `fieldEmpty`, values: { field: `account` } }] }],
        })}
      </I18nContext.Provider>,
    )
    const own = /Cafe Mila|checking|Dollar savings|Dining|EUR|USD|US|Nov(ember)?/g
    const page = said(find(`[data-e2e="import-step"]`)).replaceAll(`notes.csv`, ``)
      .replace(own, ``)
    expect(page.match(/[A-Za-z]{2,}/g) ?? []).toEqual([])
  })
})
