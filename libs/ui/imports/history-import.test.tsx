/**
 * The app history kind's parts of the import pages, drawn in a browser DOM (happy-dom): its words,
 * the apps the picker lists, the optional currency above the picker, and how "Check the rows"
 * names the account and category each row goes to.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { type ComponentChildren, render } from "preact"
import { act } from "preact/test-utils"
import { AccountKind } from "@domain/accounts"
import { CategoryKind } from "@domain/categories"
import { GroupRole } from "@domain/groups"
import { type ImportRowReview, ImportStatus, type ImportSummary } from "@domain/imports"
import { TRANSACTION_RESTORE_DAYS } from "@domain/transactions"
import { importKindView, type ImportOptions } from "./import-kinds.ts"
import { ImportNewScreen, ImportScreen } from "./import-screen.tsx"
import { HISTORY_APPS, historyImportView } from "./history-import.tsx"
import type { StatementImportData } from "./statement-import.tsx"
import { ENGLISH } from "../shell/i18n-testing.ts"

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

async function mount(node: ComponentChildren): Promise<HTMLElement> {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ""
  root = document.createElement("div")
  document.body.append(root)
  await act(() => render(node, root!))
  return root
}

function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

function texts(selector: string): string[] {
  return [...document.querySelectorAll(selector)].map((element) => element.textContent!.trim())
}

const CHECKING = `019a0000-0000-7000-8000-0000000000a1`
const FOOD = `019a0000-0000-7000-8000-0000000000c1`
const DINING = `019a0000-0000-7000-8000-0000000000c2`

const DATA: StatementImportData = {
  accounts: [{
    id: CHECKING,
    name: `Main checking`,
    currency: `EUR`,
    kind: AccountKind.BANK,
    archived: false,
    isDefault: true,
  }],
  categories: [
    { id: FOOD, name: `Food`, parentId: null, kind: CategoryKind.EXPENSE, archived: false },
    { id: DINING, name: `Dining`, parentId: FOOD, kind: CategoryKind.EXPENSE, archived: false },
  ],
}

const VIEW = historyImportView(DATA)

/** The columns every export is read into (`history-import.ts`, `COLUMNS`), in order. */
const KEYS = [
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

/** One row as the server reads it: `cells` by column key, the rest empty. */
function row(
  cells: Record<string, string>,
  suggestions: Record<string, string>,
  number = 1,
): ImportRowReview {
  return {
    row: number,
    cells: KEYS.map((key) => cells[key] ?? ``),
    skip: null,
    suggestions,
    overridable: false,
  }
}

/** What the review shows in `field`'s column of `review`, as text. */
async function cell(field: string, review: ImportRowReview): Promise<string> {
  const text = review.cells[KEYS.indexOf(field)]
  await mount(<span>{VIEW.review?.cell?.(field, { row: review, text }) ?? text}</span>)
  return document.body.textContent!
}

/** Draws the upload form with `value`, recording every change it makes. */
async function form(value: ImportOptions = VIEW.options!.initial) {
  const changes: ImportOptions[] = []
  await mount(
    VIEW.options!.render({ value, onChange: (next) => changes.push(next), disabled: false }),
  )
  return changes
}

describe("the app history import kind", () => {
  it("is the kind the import pages draw for app-history, editors and up only", () => {
    const view = importKindView(`app-history`, { notes: false })!
    expect(view.limits.id).toBe(`app-history`)
    expect(view.restoreDays).toBe(TRANSACTION_RESTORE_DAYS)
    expect(view.canCreate(GroupRole.VIEWER)).toBe(false)
    expect(view.canCreate(GroupRole.EDITOR)).toBe(true)
    expect(view.href).toBe(`/transactions`)
    expect(view.removed).toEqual({ href: `/transactions?deleted=1` })
    expect(importKindView(`another-app`, { notes: false })).toBeNull()
  })

  it("counts the rows to import and the rows saved as entries, the count choosing the plural", () => {
    const words = VIEW.words(ENGLISH)
    expect(words.title).toBe(`Import from another app`)
    expect([words.submit(1), words.submit(18)]).toEqual([`Import 1 entry`, `Import 18 entries`])
    expect([words.committed(1), words.committed(21)]).toEqual([
      `1 entry imported`,
      `21 entries imported`,
    ])
    expect([words.undoTitle(1), words.undoTitle(3)]).toEqual([
      `Delete the entry from this import?`,
      `Delete the 3 entries from this import?`,
    ])
    expect([words.undoConfirm(1), words.undoConfirm(3)]).toEqual([
      `Delete 1 entry`,
      `Delete 3 entries`,
    ])
    expect(words.field(`toAccount`, `To account`)).toBe(`To account`)
    expect(words.field(`unknown`, `Server label`)).toBe(`Server label`)
  })

  it("says the undo removed the entries without a total, since it keeps what was used since", () => {
    const words = VIEW.words(ENGLISH)
    const removed =
      `The entries from this import were removed. Accounts and categories you used since stay.`
    expect([words.undone(1), words.undone(6)]).toEqual([removed, removed])
  })

  it("lists every supported app by its untranslated name and the export to upload from it", async () => {
    await mount(<ImportNewScreen kind={VIEW} groupName="Family" recent={[]} />)
    const csv = `its CSV export`
    expect(texts(`[data-e2e="history-apps"] li`)).toEqual([
      `Firefly III — its transactions CSV export`,
      `YNAB — its register as CSV or TSV, or the “Export Plan” zip`,
      `Actual Budget — its “Export data” zip`,
      `Wallet by BudgetBakers — ${csv}`,
      `Toshl — ${csv}`,
      `Spendee — ${csv}`,
      `Cashew — ${csv}`,
      `Zenmoney — ${csv}`,
    ])
    // Each name is its own element, kept from the browser's translation (`e2e/imports.e2e.ts`
    // checks the attribute, which happy-dom does not draw), so the hints can be translated.
    expect(texts(`[data-e2e="history-app"]`)).toEqual([...HISTORY_APPS])
    expect(HISTORY_APPS).toHaveLength(8)
    const options = find(`[data-e2e="import-options"]`)
    expect(options.compareDocumentPosition(find(`input[type=file]`)))
      .toBe(window.Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it("gives a viewer neither the list nor the upload", async () => {
    await mount(<ImportNewScreen kind={VIEW} groupName="Family" recent={[]} forbidden />)
    expect(document.querySelectorAll(`[data-e2e="history-apps"]`).length).toBe(0)
    expect(document.querySelectorAll(`input[type=file]`).length).toBe(0)
    expect(find(`[data-e2e="import-viewer"]`).textContent).toContain(
      `You can't import history here`,
    )
  })

  it("asks for the currency as optional, saying who needs it, and is ready without it", async () => {
    expect(VIEW.options!.initial).toEqual({})
    expect(VIEW.options!.ready({})).toBe(true)
    expect(VIEW.options!.ready({ currency: `JPY` })).toBe(true)
    await form()
    const input = find<HTMLInputElement>(`#history-currency`)
    expect(input.required).toBe(false)
    const hint = find(`#${input.getAttribute(`aria-describedby`)!.split(` `)[0]}`).textContent
    expect(hint).toBe(
      `Only for a YNAB or Actual Budget export, which names no currency. Left empty, it is the household's main currency. Firefly III, Wallet by BudgetBakers, Toshl, Spendee, Cashew and Zenmoney name each row's currency.`,
    )
  })

  it("describes the file without saying its first row can name the columns, since each app's are known", async () => {
    await mount(<ImportNewScreen kind={VIEW} groupName="Family" recent={[]} />)
    expect(document.body.textContent).toContain(
      `A .csv, .tsv, or .zip file, up to 5 MB and 20,000 rows.`,
    )
    expect(document.body.textContent).not.toContain(`The first row can name the columns.`)
  })

  it("sends the currency chosen, and no option at all once it is cleared", async () => {
    const chosen = await form()
    const input = find<HTMLInputElement>(`#history-currency`)
    input.value = `JPY`
    await act(() => {
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
    })
    const option = [...document.querySelectorAll<HTMLElement>(`[role=option]`)]
      .find((element) => element.textContent!.includes(`JPY`))!
    await act(() => {
      option.dispatchEvent(new window.MouseEvent("click", { bubbles: true }) as unknown as Event)
    })
    expect(chosen.at(-1)).toEqual({ currency: `JPY` })

    const cleared = await form({ currency: `JPY` })
    const clear = find(`[aria-label="Clear currency"]`)
    await act(() => {
      clear.dispatchEvent(new window.MouseEvent("click", { bubbles: true }) as unknown as Event)
    })
    expect(cleared.at(-1)).toEqual({})
  })
})

describe("the app history rows to check", () => {
  it("names the household's account and category a row matched, never their ids", async () => {
    const matched = row(
      { account: `checking`, category: `Restaurants` },
      { accountId: CHECKING, categoryId: DINING },
    )
    expect(await cell(`account`, matched)).toBe(`Main checking`)
    expect(await cell(`category`, matched)).toBe(`Food › Dining`)
    expect(document.body.textContent).not.toContain(DINING)
  })

  it("says New with the file's name for an account or category the save creates", async () => {
    const created = row(
      { account: `Savings`, toAccount: `Brokerage`, category: `Pets` },
      { accountId: `new`, toAccountId: `new`, categoryId: `new` },
    )
    expect(await cell(`account`, created)).toBe(`New: Savings`)
    expect(await cell(`toAccount`, created)).toBe(`New: Brokerage`)
    expect(await cell(`category`, created)).toBe(`New: Pets`)
  })

  it("shows the file's text where the review suggested nothing or an id this device lacks", async () => {
    const plain = row(
      { account: `Cash`, payee: `Cafe` },
      { accountId: `019a0000-0000-7000-8000-0000000000ff` },
    )
    expect(await cell(`account`, plain)).toBe(`Cash`)
    expect(await cell(`payee`, plain)).toBe(`Cafe`)
    expect(await cell(`category`, plain)).toBe(``)
  })

  it("draws the names in the review table in place of the file's text", async () => {
    const summary: ImportSummary = {
      id: `0190a000-0000-7000-8000-000000000001`,
      groupId: `0190a000-0000-7000-8000-0000000000aa`,
      kind: `app-history`,
      status: ImportStatus.READY,
      userId: 1,
      fileName: `wallet.csv`,
      fileSize: 120,
      fields: KEYS.map((key) => ({ key, label: key })),
      preview: {
        columns: KEYS,
        sample: [],
        mapping: { account: 5, payee: 14 },
        choices: {},
        keep: [],
      },
      rowCount: 1,
      savedCount: null,
      errorCount: null,
      skippedCount: null,
      options: null,
      input: null,
      failure: null,
      createdAt: new Date(`2026-11-15T10:00:00Z`),
      readAt: new Date(`2026-11-15T10:00:01Z`),
      failedAt: null,
      commitRequestedAt: null,
      committedAt: null,
      undoneAt: null,
      refusal: null,
      keptUntil: null,
    }
    await mount(
      <ImportScreen
        kind={VIEW}
        groupName="Family"
        summary={summary}
        mapping={{ account: 4, payee: 13 }}
        check={{
          rowCount: 1,
          valid: 1,
          withErrors: 0,
          rows: [],
          filled: [`account`, `payee`],
          reviews: [row({ account: `checking`, payee: `Cafe` }, { accountId: CHECKING })],
        }}
      />,
    )
    expect(texts(`[data-e2e="import-review-row"] td bdi`).filter(Boolean))
      .toEqual([`Cafe`, `Main checking`])
  })
})
