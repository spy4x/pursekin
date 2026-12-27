/**
 * The member's overview page around its money cards: no "No notes yet" card above a household's
 * figures, and card links that name the overview's own household.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { renderToString } from "preact-render-to-string"
import { act } from "preact/test-utils"
import { Router } from "wouter-preact"
import { memoryLocation } from "wouter-preact/memory-location"
import { ACCOUNT_WIDGET_IDS, AccountKind, type AccountWidgetResult } from "@domain/accounts"
import { BUDGET_WIDGET_IDS, BudgetMethod, type BudgetWidgetResult } from "@domain/budgets"
import { GroupRole } from "@domain/groups"
import { NOTE_WIDGET_IDS } from "@domain/notes"
import {
  type CategoryWidgetResult,
  type LedgerFigures,
  MONEY_WIDGET_IDS,
  type MonthWidgetResult,
} from "@domain/transactions"
import { RealtimeRequestError } from "@spy4x/realtime"
import { OVERVIEW_PATHS } from "@ui/shell/progressive.tsx"
import { createAiReviewStore } from "../state/ai-review.ts"
import { groupsStore } from "../state/groups.ts"
import {
  createHouseholdSettingsStore,
  type HouseholdSettingsStore,
} from "../state/household-settings.ts"
import { overviewStore } from "../state/overview.ts"
import { selectionStore } from "../state/selection.ts"
import { OverviewAiReview, OverviewView } from "./OverviewView.tsx"

const A = "019a0000-0000-7000-8000-00000000000a"
const B = "019a0000-0000-7000-8000-00000000000b"

afterEach(() => {
  groupsStore.reset()
  overviewStore.reset()
  selectionStore.groupId.value = null
})

/** A ledger of the range in EUR with nothing in it. */
const EMPTY: LedgerFigures = {
  currency: "EUR",
  from: "2026-11-01",
  to: "2026-11-30",
  income: 0,
  spending: 0,
  net: 0,
  leftOut: [],
  incomeLeftOut: [],
  spendingLeftOut: [],
  rateDate: null,
  incomeRateDate: null,
  spendingRateDate: null,
  tooLarge: false,
}

/** November with no budget set. */
const NO_BUDGETS: BudgetWidgetResult = {
  budgets: {
    month: "2026-11",
    from: "2026-11-01",
    to: "2026-11-30",
    baseCurrency: "EUR",
    rows: [],
    method: BudgetMethod.LIMITS,
    methodVersion: null,
    rateDate: null,
  },
  categories: [],
}

/** One category that spent, and one more behind "and N more". */
const WHERE_IT_WENT: CategoryWidgetResult = {
  currency: `EUR`,
  total: 1500,
  converted: false,
  top: [{
    categoryId: `019a5b0e-1af5-7f04-8ae4-b1ee5d114001`,
    name: `Rent`,
    spending: 1000,
    converted: false,
  }],
  more: 1,
  spendingLeftOut: [],
  spendingRateDate: null,
  tooLarge: false,
}

/** Two days of December, against two days of November. */
const SO_FAR: MonthWidgetResult = {
  currency: `EUR`,
  today: `2026-12-02`,
  days: [`2026-12-01`, `2026-12-02`],
  current: [500, 1000],
  previousDays: [`2026-11-01`, `2026-11-02`],
  previous: [800, 1600],
  compare: { date: `2026-11-02`, amount: 1600, wholeMonth: false },
  converted: false,
  spendingLeftOut: [],
  spendingRateDate: null,
  tooLarge: false,
}

/** One euro account. */
const BALANCES: AccountWidgetResult = {
  accounts: [{
    id: `019a5b0e-1af5-7f04-8ae4-b1ee5d114101`,
    name: `Main`,
    kind: AccountKind.BANK,
    currency: `EUR`,
    balance: 1500,
    archived: false,
  }],
  total: {
    amount: 1500,
    currency: `EUR`,
    rateDate: null,
    coinPriceDate: null,
    priceDate: null,
    positionsLeftOut: 0,
    leftOut: [],
    tooLarge: false,
    assets: 1500,
    debts: 0,
  },
}

/**
 * Household A's overview, with B selected, its notes count 0 and its money, budgets, where the
 * money went and its balances loaded.
 */
function overviewOfA(): string {
  groupsStore.groups.value = [
    { id: A, name: `Home`, role: GroupRole.OWNER },
    { id: B, name: `Work`, role: GroupRole.OWNER },
  ] as unknown as typeof groupsStore.groups.value
  selectionStore.groupId.value = B
  const ready = (data: unknown) => ({ status: "ready" as const, data, savedAt: null })
  overviewStore.loads.value = {
    [NOTE_WIDGET_IDS.total]: ready({ current: 0, previous: null }),
    [MONEY_WIDGET_IDS.net]: ready({ current: EMPTY, previous: null }),
    [MONEY_WIDGET_IDS.income]: ready({ current: EMPTY, previous: null }),
    [MONEY_WIDGET_IDS.spending]: ready({ current: EMPTY, previous: null }),
    [MONEY_WIDGET_IDS.month]: ready(SO_FAR),
    [BUDGET_WIDGET_IDS.month]: ready(NO_BUDGETS),
    [MONEY_WIDGET_IDS.categories]: ready(WHERE_IT_WENT),
    [ACCOUNT_WIDGET_IDS.balances]: ready(BALANCES),
  }
  return renderToString(
    <Router ssrPath={OVERVIEW_PATHS.group(A)}>
      <OverviewView groupId={A} />
    </Router>,
  )
}

describe("the overview with its money cards", () => {
  it("shows no 'No notes yet' card above the money cards of a household with no notes", () => {
    const html = overviewOfA()

    expect(html).toContain(`data-e2e="overview-widget-${MONEY_WIDGET_IDS.net}"`)
    expect(html).not.toContain(`data-e2e="overview-empty-group"`)
  })

  it("links each money card and each category row to the overview's household, not the selected one", () => {
    const hrefs = [...overviewOfA().matchAll(/href="(\/transactions[^"]*)"/g)].map((m) => m[1])

    // Net, Income, Spending, the one category row and "and 1 more".
    expect(hrefs.length).toBe(5)
    for (const href of hrefs) expect(href).toContain(`group=${A}`)
  })

  it("puts this month's spending right after Spending, then the budgets card, then where the money went, linked to the overview's household and month", () => {
    const html = overviewOfA()
    const at = (id: string) => html.indexOf(`data-e2e="overview-widget-${id}"`)

    expect(at(MONEY_WIDGET_IDS.month)).toBeGreaterThan(at(MONEY_WIDGET_IDS.spending))
    expect(at(BUDGET_WIDGET_IDS.month)).toBeGreaterThan(at(MONEY_WIDGET_IDS.month))
    expect(html).toContain(`data-e2e="month-widget-sentence"`)
    expect(at(MONEY_WIDGET_IDS.spending)).toBeGreaterThan(-1)
    expect(at(MONEY_WIDGET_IDS.categories)).toBeGreaterThan(at(BUDGET_WIDGET_IDS.month))
    expect(html).not.toContain(`data-e2e="overview-empty-group"`)
    expect([...html.matchAll(/href="(\/budgets[^"]*)"/g)].map((m) => m[1].replaceAll("&amp;", "&")))
      .toEqual([`/budgets?group=${A}&month=2026-11`])
  })

  it("puts the balances card last of the money cards, before the notes, linked to the overview's household", () => {
    const html = overviewOfA()
    const at = (id: string) => html.indexOf(`data-e2e="overview-widget-${id}"`)

    expect(at(ACCOUNT_WIDGET_IDS.balances)).toBeGreaterThan(at(MONEY_WIDGET_IDS.categories))
    expect(at(MONEY_WIDGET_IDS.categories)).toBeGreaterThan(-1)
    expect(at(NOTE_WIDGET_IDS.total)).toBeGreaterThan(at(ACCOUNT_WIDGET_IDS.balances))
    expect([...html.matchAll(/href="(\/accounts[^"]*)"/g)].map((m) => m[1]))
      .toEqual([`/accounts?group=${A}`])
  })
})

describe("the overview's AI review", () => {
  /** A settings store opened on household A, whose switch is `aiReview` on a server with DeepSeek. */
  async function settingsOfA(aiReview: boolean) {
    const household = createHouseholdSettingsStore({
      read: () =>
        Promise.resolve({
          settings: {
            groupId: A,
            baseCurrency: "EUR",
            version: 1,
            chosen: true,
            aiReview,
            updatedAt: "2026-11-06T16:02:00.000Z",
          },
          rates: [],
          ratedCurrencies: ["EUR"],
          coinPrices: [],
          aiAvailable: true,
          aiProvider: "deepseek",
        }),
      update: () => Promise.reject(new Error("unused")),
    })
    await household.open(A)
    return household
  }

  function page(household: HouseholdSettingsStore): string {
    groupsStore.groups.value = [
      { id: A, name: `Home`, role: GroupRole.OWNER },
    ] as unknown as typeof groupsStore.groups.value
    overviewStore.loads.value = {
      [MONEY_WIDGET_IDS.net]: {
        status: "ready",
        data: { current: EMPTY, previous: null },
        savedAt: null,
      },
    }
    return renderToString(
      <Router ssrPath={OVERVIEW_PATHS.group(A)}>
        <OverviewView groupId={A} household={household} />
      </Router>,
    )
  }

  it("draws the AI review after the widgets for a group that turned it on", async () => {
    const html = page(await settingsOfA(true))
    const widget = html.indexOf(`data-e2e="overview-widget-${MONEY_WIDGET_IDS.net}"`)
    expect(widget).toBeGreaterThan(0)
    expect(html.indexOf(`data-e2e="ai-review"`)).toBeGreaterThan(widget)
    expect(html).toContain("Get an AI review")
  })

  it("draws no AI review for a group that turned it off", async () => {
    expect(page(await settingsOfA(false))).not.toContain(`data-e2e="ai-review"`)
  })

  it("shows a viewer the review the store kept for the group", async () => {
    const reviews = createAiReviewStore({
      query: () => Promise.resolve({ findings: [] }),
      online: () => true,
      now: () => new Date("2026-12-15T09:30:00.000Z"),
    })
    await reviews.request(A)
    const html = renderToString(
      <Router ssrPath={OVERVIEW_PATHS.group(A)}>
        <OverviewAiReview
          groupId={A}
          role={GroupRole.VIEWER}
          household={await settingsOfA(true)}
          reviews={reviews}
        />
      </Router>,
    )
    expect(html).toContain(`data-e2e="ai-review-empty"`)
    expect(html).toContain("Get a new review")
  })

  describe("on the next visit", () => {
    const window = new Window({ url: "http://app.localhost/" })
    const own = { document: globalThis.document, window: globalThis.window }
    beforeAll(() => void Object.assign(globalThis, { document: window.document, window }))
    afterAll(async () => {
      Object.assign(globalThis, own)
      await window.happyDOM.close()
    })

    it("offers a review again after a refusal with nothing to press", async () => {
      const refusal = new RealtimeRequestError("forbidden", "AI_OFF", { code: "AI_OFF" })
      const reviews = createAiReviewStore({
        query: () => Promise.reject(refusal),
        online: () => true,
        now: () => new Date("2026-12-15T09:30:00.000Z"),
      })
      const household = await settingsOfA(true)
      const location = memoryLocation({ path: OVERVIEW_PATHS.group(A) })
      const root = document.createElement("div")
      const visit = () =>
        act(() =>
          render(
            <Router hook={location.hook}>
              <OverviewAiReview
                groupId={A}
                role={GroupRole.OWNER}
                household={household}
                reviews={reviews}
              />
            </Router>,
            root,
          )
        )
      const leave = () => act(() => render(null, root))
      const button = () => root.querySelector(`[data-e2e="ai-review-request"]`)

      // The refusal came while the person was elsewhere, so the first visit still says why.
      await reviews.request(A)
      await visit()
      expect(root.textContent).toContain("The AI review is turned off")
      expect(button()).toBeNull()
      await leave()
      await visit()
      expect(button()?.textContent).toContain("Get an AI review")
      await leave()
    })
  })
})
