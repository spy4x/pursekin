/**
 * Repeating entries in a browser DOM (happy-dom): the household's upcoming dates and how Skip asks
 * first, "Repeat this" on an entry (days 29 to 31 become the last day), the monthly day choices,
 * an end date or a count but never both, the live sentence, and what a viewer sees.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import { act } from "preact/test-utils"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import { RruleFreq } from "@spy4x/time/rrule"
import rruleWords from "@spy4x/time/rrule-words/en"
import { CategoryKind } from "@domain/categories"
import { RecurringPauseReason } from "@domain/recurring"
import { entryChange, TransactionKind } from "@domain/transactions"
import app from "@i18n/app/en.ts"
import {
  LAST_DAY,
  MONTH_DAYS,
  NO_RECURRING_ERRORS,
  previewDates,
  type RecurringEditorValue,
  recurringErrors,
  recurringRequest,
  recurringRows,
  recurringValueOf,
  RepeatEnd,
  repeatFromEntry,
  repeatSentence,
  type RuleFacts,
  ruleSentence,
} from "./recurring-parts.tsx"
import { RecurringScreen, type RecurringScreenProps } from "./recurring-screen.tsx"
import {
  RecurringEditorScreen,
  type RecurringEditorScreenProps,
} from "./recurring-editor-screen.tsx"
import { RECURRING_PATHS } from "../shell/progressive.tsx"
import { SellingContext } from "../billing/selling.ts"
import type { TransactionCategory } from "../transactions/transaction-parts.tsx"

/** The app's English with the repeat's words, as a screen without a provider reads it. */
const EN = createTranslator({ language: `en`, catalogs: [{ source: rruleWords }, { source: app }] })

const window = new Window({ url: "http://app.localhost/" })
const own = {
  document: globalThis.document,
  FormData: globalThis.FormData,
  location: globalThis.location,
  getComputedStyle: globalThis.getComputedStyle,
}

beforeAll(() => {
  // Preact draws into `document`; a form is read with the DOM's own FormData, a link is routed
  // only on the page's own origin, and a dialog locks the page's scroll after reading its style.
  Object.assign(globalThis, {
    document: window.document,
    FormData: window.FormData,
    location: window.location,
    getComputedStyle: window.getComputedStyle.bind(window),
  })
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

async function mount(node: VNode): Promise<void> {
  root = document.createElement("div")
  document.body.append(root)
  await act(() => render(node, root!))
}

async function rerender(node: VNode): Promise<void> {
  await act(() => render(node, root!))
}

function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

const has = (selector: string) => document.querySelector(selector) !== null

/** An element's text without the marks that isolate a name's direction. */
function text(selector: string): string {
  return (find(selector).textContent ?? "").replace(/[⁨⁩]/g, "")
}

async function click(selector: string): Promise<void> {
  const event = new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })
  await act(() => {
    find(selector).dispatchEvent(event as unknown as Event)
  })
}

async function clickText(label: string, within: string): Promise<void> {
  const target = [...find(within).querySelectorAll("button, a")]
    .find((candidate) => candidate.textContent?.trim() === label)
  if (!target) throw new Error(`no button or link reads ${label} in ${within}`)
  await act(() => {
    target.dispatchEvent(
      new window.MouseEvent("click", { bubbles: true, cancelable: true }) as unknown as Event,
    )
  })
}

const TODAY = "2026-11-16"
const home = { id: "019a0000-0000-7000-8000-000000000001", name: "Home", canWrite: true }
const viewerOfHome = { ...home, canWrite: false }
const euros = { id: "a-eur", name: "Wallet", currency: "EUR", archived: false }
const housing: TransactionCategory = {
  id: "c-housing",
  name: "Housing",
  parentId: null,
  kind: CategoryKind.EXPENSE,
  archived: false,
}
const sport: TransactionCategory = { ...housing, id: "c-sport", name: "Sport" }

/** A rule that makes the rent on the 1st of every month. */
function rule(over: Partial<RuleFacts> & Pick<RuleFacts, "id">): RuleFacts {
  return {
    kind: TransactionKind.EXPENSE,
    amount: 120000,
    currency: "EUR",
    accountId: euros.id,
    categoryId: housing.id,
    memo: "Rent",
    rrule: "FREQ=MONTHLY;BYMONTHDAY=1",
    startDate: "2026-01-01",
    endDate: null,
    count: null,
    skippedDates: [],
    madeThrough: null,
    pausedReason: null,
    ...over,
  }
}

const rent = rule({ id: "r-rent" })
/** Every Monday; today is one, and the job already made today's entry. */
const gym = rule({
  id: "r-gym",
  amount: 3000,
  categoryId: sport.id,
  memo: "",
  rrule: "FREQ=WEEKLY;BYDAY=MO",
  startDate: "2026-11-02",
  madeThrough: TODAY,
  skippedDates: ["2026-11-30"],
})

function rows(rules: RuleFacts[]) {
  return recurringRows(rules, {
    words: EN,
    today: TODAY,
    accountName: () => euros.name,
    categoryLabel: (id) => (id === sport.id ? sport.name : housing.name),
  })
}

describe("recurringRows", () => {
  it("lists the next 30 days in date order, leaving out skipped days and days already made", () => {
    const { upcoming } = rows([rent, gym])
    expect(upcoming.map((row) => `${row.date} ${row.rule.id}`)).toEqual([
      "2026-11-23 r-gym",
      "2026-12-01 r-rent",
      "2026-12-07 r-gym",
      "2026-12-14 r-gym",
    ])
  })

  it("names a rule by its memo, else by its category, and says its repeat and next date", () => {
    const { rules } = rows([rent, gym])
    expect(rules[0]).toMatchObject({
      title: "Rent",
      amount: -120000,
      next: "2026-12-01",
      repeat: "Monthly on day 1",
    })
    expect(rules[1]).toMatchObject({ title: "Sport", next: "2026-11-23" })
  })

  it("gives a rule past the 30 days its next date but no upcoming row", () => {
    const yearly = rule({ id: "r-tax", rrule: "FREQ=YEARLY", startDate: "2026-03-01" })
    const { rules, upcoming } = rows([yearly])
    expect(upcoming).toEqual([])
    expect(rules[0].next).toBe("2027-03-01")
  })

  it("gives an ended rule no next date", () => {
    const ended = rule({ id: "r-old", endDate: "2026-06-30" })
    expect(rows([ended]).rules[0].next).toBe(null)
  })
})

const screen: RecurringScreenProps = {
  group: home,
  ...rows([rent, gym]),
  today: TODAY,
  loading: false,
  listError: null,
}

describe("RecurringScreen", () => {
  it("skips an upcoming date only after the person confirms", async () => {
    const skips: [string, string][] = []
    await mount(
      <RecurringScreen {...screen} onSkip={(id, date) => void skips.push([id, date])} />,
    )
    await click("[data-e2e=recurring-upcoming-r-rent-2026-12-01] [data-e2e=recurring-skip]")
    expect(skips).toEqual([])
    expect(text("[data-e2e=recurring-skip-dialog]")).toContain("Skip Rent on")

    await clickText("Cancel", "[data-e2e=recurring-skip-dialog]")
    expect(skips).toEqual([])

    await click("[data-e2e=recurring-upcoming-r-rent-2026-12-01] [data-e2e=recurring-skip]")
    await clickText("Skip this date", "[data-e2e=recurring-skip-dialog]")
    expect(skips).toEqual([["r-rent", "2026-12-01"]])
  })

  it("shows each rule's repeat and the reason it is paused", async () => {
    const paused = rows([{ ...rent, pausedReason: RecurringPauseReason.ACCOUNT_ARCHIVED }])
    await mount(<RecurringScreen {...screen} {...paused} />)
    expect(text("[data-e2e=recurring-r-rent] [data-e2e=recurring-repeat]"))
      .toBe("Monthly on day 1")
    expect(text("[data-e2e=recurring-r-rent] [data-e2e=recurring-paused]"))
      .toBe("Paused: the account is archived")
  })

  it("offers one action to start when the household has no rule", async () => {
    await mount(<RecurringScreen {...screen} rules={[]} upcoming={[]} />)
    expect(find("[data-e2e=recurring-new-empty]").getAttribute("href")).toBe(RECURRING_PATHS.new)
    expect(has("[data-e2e=recurring-upcoming]")).toBe(false)
  })

  it("gives a viewer both lists with no create, skip or link to the editor", async () => {
    await mount(<RecurringScreen {...screen} group={viewerOfHome} onSkip={() => {}} />)
    expect(has("[data-e2e=recurring-read-only]")).toBe(true)
    expect(has("[data-e2e=recurring-new]")).toBe(false)
    expect(has("[data-e2e=recurring-skip]")).toBe(false)
    expect(has("[data-e2e=recurring-list] a")).toBe(false)
    expect(has("[data-e2e=recurring-upcoming-r-gym-2026-11-23]")).toBe(true)
  })

  it("shows a standing plan-stopped notice with Billing action for an online owner without stealing focus", async () => {
    await mount(<RecurringScreen {...screen} planStopped={{ canUpgrade: true }} />)
    const notice = find("[data-e2e=recurring-plan-stopped]")
    expect(notice.getAttribute("role")).toBe("status")
    expect(notice.getAttribute("aria-live")).toBe("polite")
    expect(notice.getAttribute("tabindex")).toBe(null)
    expect(document.activeElement).not.toBe(notice)
    expect(text("[data-e2e=recurring-plan-stopped]")).toContain("Home has no paid plan")
    expect(text("[data-e2e=recurring-plan-stopped]")).toContain(
      "Repeating entries aren't being added right now",
    )
    expect(find("[data-e2e=recurring-plan-stopped] a").getAttribute("href"))
      .toBe(`/groups/${home.id}/billing`)
    expect(has("[data-e2e=recurring-upcoming]")).toBe(true)
    expect(has("[data-e2e=recurring-rules]")).toBe(true)
    expect(text("[data-e2e=recurring-r-rent] [data-e2e=recurring-next]")).toContain("Next:")
  })

  it("hides the Billing action while offline", async () => {
    await mount(<RecurringScreen {...screen} planStopped={{ canUpgrade: true }} offline />)
    expect(has("[data-e2e=recurring-plan-stopped]")).toBe(true)
    expect(has("[data-e2e=recurring-plan-stopped] a")).toBe(false)
  })

  it("tells a non-owner to ask the owner without offering Billing", async () => {
    await mount(
      <RecurringScreen
        {...screen}
        group={viewerOfHome}
        planStopped={{ canUpgrade: false }}
      />,
    )
    expect(has("[data-e2e=recurring-read-only]")).toBe(true)
    expect(has("[data-e2e=recurring-plan-stopped] a")).toBe(false)
    expect(text("[data-e2e=recurring-plan-stopped-ask-owner]"))
      .toContain("Ask the group's owner to upgrade the plan.")
  })

  it("leaves out Billing action and ask-owner text when selling is off", async () => {
    await mount(
      <SellingContext.Provider value={false}>
        <RecurringScreen {...screen} planStopped={{ canUpgrade: false }} />
      </SellingContext.Provider>,
    )
    expect(text("[data-e2e=recurring-plan-stopped]")).toContain("Home has no paid plan")
    expect(has("[data-e2e=recurring-plan-stopped] a")).toBe(false)
    expect(has("[data-e2e=recurring-plan-stopped-ask-owner]")).toBe(false)
  })

  it("shows empty plan-stopped copy when there are no rules, and keeps only sr-only region while loading", async () => {
    await mount(
      <RecurringScreen
        {...screen}
        rules={[]}
        upcoming={[]}
        loading
        planStopped={{ canUpgrade: true }}
      />,
    )
    const loadingRegion = find("[data-e2e=recurring-plan-stopped]")
    expect(loadingRegion.className).toContain("sr-only")
    expect(loadingRegion.textContent).toBe("")

    await rerender(
      <RecurringScreen
        {...screen}
        rules={[]}
        upcoming={[]}
        loading={false}
        planStopped={{ canUpgrade: true }}
      />,
    )
    expect(text("[data-e2e=recurring-plan-stopped]"))
      .toContain("Repeating entries aren't added without a paid plan.")
  })

  it("renders only PlanRefusalNotice when both listPlan and planStopped are set", async () => {
    await mount(
      <RecurringScreen
        {...screen}
        listPlan={{
          code: "PLAN_LIMIT_REACHED",
          entitlement: "maxTransactions",
          limit: 0,
          canUpgrade: true,
        }}
        planStopped={{ canUpgrade: true }}
      />,
    )
    expect(has("[data-e2e=plan-refusal]")).toBe(true)
    expect(has("[data-e2e=recurring-plan-stopped]")).toBe(false)
  })

  it("keeps no visible plan-stopped notice when planStopped is null", async () => {
    await mount(<RecurringScreen {...screen} planStopped={null} />)
    const region = find("[data-e2e=recurring-plan-stopped]")
    expect(region.className).toContain("sr-only")
  })
})

const entry = {
  kind: TransactionKind.EXPENSE,
  amount: -120000,
  currency: "EUR",
  accountId: euros.id,
  categoryId: housing.id,
  memo: "Rent",
}

describe("repeatFromEntry", () => {
  it("repeats an entry monthly on its day, from one month after it", () => {
    expect(repeatFromEntry({ ...entry, date: "2026-11-15" })).toMatchObject({
      amount: 120000,
      freq: RruleFreq.Monthly,
      interval: 1,
      monthDay: 15,
      startDate: "2026-12-15",
      end: RepeatEnd.NEVER,
      accountAmount: null,
    })
  })

  it("turns day 29, 30 or 31 into the last day of the month, from the next month's last day", () => {
    for (const date of ["2026-01-29", "2026-01-30", "2026-01-31"]) {
      expect(repeatFromEntry({ ...entry, date })).toMatchObject({
        monthDay: LAST_DAY,
        startDate: "2026-02-28",
      })
    }
    expect(repeatFromEntry({ ...entry, date: "2026-12-31" }).startDate).toBe("2027-01-31")
  })
})

/** A complete monthly rule as the editor holds it. */
const value: RecurringEditorValue = repeatFromEntry({ ...entry, date: "2026-11-15" })

describe("recurringRequest", () => {
  it("keeps every monthly date on takeover until the selected day changes", () => {
    const rrule = `FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=1,15,28`
    const saved = { ...rent, accountAmount: null, rrule }
    const draft = recurringValueOf(saved)
    expect(recurringRequest(draft).rrule).toBe(rrule)
    expect(recurringRequest({ ...draft, memo: `Flat` }).rrule).toBe(rrule)
    expect(previewDates(draft, 3)).toEqual([`2026-01-01`, `2026-01-15`, `2026-01-28`])
    expect(repeatSentence(draft, EN)).toBe(ruleSentence(saved, EN))

    const edited = { ...draft, monthDay: 7 }
    expect(recurringRequest(edited).rrule).toBe(`FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=7`)
    expect(recurringRequest({ ...edited, monthDay: 1 }).rrule).toBe(rrule)
    expect(recurringRequest({ ...draft, freq: RruleFreq.Daily }).rrule).toBe(
      `FREQ=DAILY;INTERVAL=1`,
    )
  })

  it("sends the end date alone when the rule ends on a date", () => {
    const request = recurringRequest({
      ...value,
      end: RepeatEnd.ON_DATE,
      endDate: "2027-06-15",
      count: 12,
    })
    expect(request).toMatchObject({
      endDate: "2027-06-15",
      rrule: "FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=15",
    })
    expect("count" in request).toBe(false)
  })

  it("sends the count alone when the rule ends after a number of entries", () => {
    const request = recurringRequest({
      ...value,
      end: RepeatEnd.AFTER_COUNT,
      endDate: "2027-06-15",
      count: 12,
    })
    expect(request.count).toBe(12)
    expect("endDate" in request).toBe(false)
  })

  it("sends neither when the rule never ends", () => {
    const request = recurringRequest({ ...value, endDate: "2027-06-15", count: 12 })
    expect("endDate" in request || "count" in request).toBe(false)
  })
})

describe("recurringErrors", () => {
  for (
    const [name, startDate, existingStartDate, expected] of [
      [
        "rejects a new start 366 days ago",
        "2025-12-31",
        undefined,
        "RecurringMessages.startTooOld",
      ],
      [
        "rejects a changed start 366 days ago",
        "2025-12-31",
        "2025-01-01",
        "RecurringMessages.startTooOld",
      ],
      ["allows exactly 365 days ago", "2026-01-01", undefined, null],
      ["allows an unchanged older start", "2025-01-01", "2025-01-01", null],
      ["allows a future start", "2027-01-02", undefined, null],
      ["asks for a missing start first", "", undefined, "RecurringMessages.startDate"],
      ["flags an annual leap day first", "2024-02-29", undefined, "RecurringMessages.leapDay"],
    ] as const
  ) {
    it(name, () => {
      const errors = recurringErrors({ ...value, freq: RruleFreq.Yearly, startDate }, {
        accounts: [euros],
        categories: [housing],
      }, {
        today: "2027-01-01",
        existingStartDate,
      })
      expect(errors.startDate).toBe(expected)
    })
  }

  const errorsOf = (rule: RecurringEditorValue) =>
    recurringErrors(rule, { accounts: [euros], categories: [housing, sport] })

  it("finds nothing wrong with a complete rule", () => {
    expect(errorsOf(value)).toEqual(NO_RECURRING_ERRORS)
  })

  it("leaves start age unchecked without a household date", () => {
    expect(errorsOf({ ...value, startDate: "2000-01-01" }).startDate).toBe(null)
  })

  it("asks for a category when none is chosen, it was deleted, or it does not fit the kind", () => {
    const salary = { ...housing, id: "c-salary", kind: CategoryKind.INCOME }
    const lists = { accounts: [euros], categories: [housing, salary] }
    for (const categoryId of [null, "c-deleted", salary.id]) {
      expect(recurringErrors({ ...value, categoryId }, lists).category)
        .toBe("TransactionMessages.categoryRequired")
    }
    expect(recurringErrors({ ...value, categoryId: housing.id }, lists).category).toBe(null)
  })

  it("asks for an account amount above zero when the rule is in another currency", () => {
    const usd = { ...value, currency: "USD" }
    for (const accountAmount of [0, -5]) {
      expect(errorsOf({ ...usd, accountAmount }).accountAmount).toBe("RecurringMessages.amount")
    }
    for (const accountAmount of [5, null]) {
      expect(errorsOf({ ...usd, accountAmount }).accountAmount).toBe(null)
    }
  })

  it("ignores the account amount when the rule is in the account's currency", () => {
    expect(errorsOf({ ...value, accountAmount: 0 }).accountAmount).toBe(null)
  })

  it("asks for an end date that is not before the start, and a count of at least one", () => {
    expect(errorsOf({ ...value, end: RepeatEnd.ON_DATE, endDate: "" }).endDate)
      .toBe("RecurringMessages.endDate")
    expect(errorsOf({ ...value, end: RepeatEnd.ON_DATE, endDate: "2026-12-01" }).endDate)
      .toBe("RecurringMessages.endBeforeStart")
    expect(errorsOf({ ...value, end: RepeatEnd.AFTER_COUNT, count: 0 }).count)
      .toMatchObject({ key: "RecurringMessages.count" })
  })

  it("asks a weekly rule for a day and refuses a yearly rule from 29 February", () => {
    expect(errorsOf({ ...value, freq: RruleFreq.Weekly, weekdays: [] }).weekdays)
      .toBe("RecurringMessages.weekdays")
    expect(
      errorsOf({ ...value, freq: RruleFreq.Yearly, startDate: "2028-02-29" }).startDate,
    ).toBe("RecurringMessages.leapDay")
  })
})

const editor: RecurringEditorScreenProps = {
  group: home,
  loading: false,
  notFound: false,
  rule: null,
  progress: null,
  value,
  errors: NO_RECURRING_ERRORS,
  accounts: [euros],
  categories: [housing, sport],
  words: EN,
  saving: false,
  dirty: false,
}

describe("RecurringEditorScreen", () => {
  const save = "[data-e2e=recurring-save]"
  const paused = { ...rows([rent]).rules[0], paused: RecurringPauseReason.AUTHOR_CANNOT_WRITE }
  const daily = { ...value, freq: RruleFreq.Daily }

  it("lets a writer take over without edits and refuses another submit while saving", async () => {
    let saves = 0
    const props = { ...editor, rule: paused, value: daily, onSave: () => saves++ }
    await mount(<RecurringEditorScreen {...props} />)
    expect(text(save)).toBe("Take over")
    expect(find(save).getAttribute("aria-describedby")).toBe("recurring-takeover")
    expect(text("#recurring-takeover")).toContain("Missed dates will be skipped")
    await click(save)
    expect(saves).toBe(1)
    await rerender(<RecurringEditorScreen {...props} saving />)
    expect(text(save)).toContain("Saving")
    await act(() => {
      const submit = new window.SubmitEvent("submit", { bubbles: true, cancelable: true })
      find("form").dispatchEvent(submit as unknown as Event)
    })
    expect(saves).toBe(1)
  })

  it("keeps edits after a failed takeover, allows retry and restores Take over on undo", async () => {
    let saves = 0
    const props = { ...editor, rule: paused, value: daily, onSave: () => saves++ }
    const edited = { ...props, dirty: true, value: { ...daily, memo: "New rent" } }
    await mount(<RecurringEditorScreen {...edited} />)
    expect(text(save)).toBe("Save and take over")
    await click(save)
    expect(saves).toBe(1)
    await rerender(<RecurringEditorScreen {...edited} saving />)
    await rerender(
      <RecurringEditorScreen {...edited} errors={{ ...editor.errors, form: "Try again" }} />,
    )
    expect(text("form")).toContain("Try again")
    expect(find<HTMLInputElement>("#recurring-memo").value).toBe("New rent")
    expect(text(save)).toBe("Save and take over")
    await click(save)
    expect(saves).toBe(2)
    await rerender(<RecurringEditorScreen {...props} />)
    expect(text(save)).toBe("Take over")
  })

  it("reserves takeover for writers and author pauses", async () => {
    await mount(<RecurringEditorScreen {...editor} rule={paused} group={viewerOfHome} />)
    expect(has(save)).toBe(false)
    for (
      const reason of [
        null,
        RecurringPauseReason.ACCOUNT_ARCHIVED,
        RecurringPauseReason.CATEGORY_ARCHIVED,
      ]
    ) {
      const rule = { ...paused, paused: reason }
      await rerender(<RecurringEditorScreen {...editor} rule={rule} />)
      expect(has(save)).toBe(false)
      await rerender(<RecurringEditorScreen {...editor} rule={rule} dirty />)
      expect(text(save)).toBe("Save")
    }
  })

  it("starts a new rule's preview at the selected date even in the past", async () => {
    await mount(<RecurringEditorScreen {...editor} value={{ ...value, startDate: "2026-11-15" }} />)
    expect(text("[data-e2e=recurring-preview]")).toBe(
      "Next: November 15, 2026, December 15, 2026, January 15, 2027",
    )
  })

  it("includes household today when a saved rule is behind", async () => {
    const saved = {
      ...editor,
      rule: rows([rent]).rules[0],
      progress: { today: TODAY, madeThrough: "2026-08-16", skippedDates: [] },
      value: { ...value, startDate: "2026-01-16", monthDay: 16 },
    }
    await mount(<RecurringEditorScreen {...saved} />)
    expect(text("[data-e2e=recurring-preview]")).toBe(
      "Next: November 16, 2026, December 16, 2026, January 16, 2027",
    )
  })

  it("previews edits after processed and skipped dates until the draft ends", async () => {
    const saved = {
      ...editor,
      rule: rows([rent]).rules[0],
      progress: { today: TODAY, madeThrough: "2026-12-15", skippedDates: ["2027-01-15"] },
    }
    await mount(<RecurringEditorScreen {...saved} />)
    expect(text("[data-e2e=recurring-preview]")).toBe(
      "Next: February 15, 2027, March 15, 2027, April 15, 2027",
    )
    const edited = { ...value, monthDay: 14, end: RepeatEnd.ON_DATE, endDate: "2027-01-14" }
    await rerender(<RecurringEditorScreen {...saved} value={edited} />)
    expect(text("[data-e2e=recurring-preview]")).toBe("Next: January 14, 2027")
    await rerender(
      <RecurringEditorScreen {...saved} value={{ ...edited, endDate: "2027-01-13" }} />,
    )
    expect(has("[data-e2e=recurring-preview]")).toBe(false)
    expect(text("[data-e2e=recurring-sentence] p")).toContain("Monthly on day 14")
  })

  it("offers days 1 to 28 and the last day of the month, never 29 to 31", async () => {
    expect(MONTH_DAYS).toHaveLength(29)
    await mount(<RecurringEditorScreen {...editor} />)
    const options = [...find("[data-e2e=recurring-month-day]").querySelectorAll("option")]
    expect(options.map((option) => option.value)).toEqual(MONTH_DAYS.map(String))
    expect(options.at(-1)!.textContent).toBe("Last day of the month")
  })

  it("shows the end date field or the count field, by how the rule ends", async () => {
    await mount(<RecurringEditorScreen {...editor} />)
    expect(has("[data-e2e=recurring-end-date]") || has("[data-e2e=recurring-count]")).toBe(false)
    await rerender(
      <RecurringEditorScreen {...editor} value={{ ...value, end: RepeatEnd.ON_DATE }} />,
    )
    expect(has("[data-e2e=recurring-end-date]")).toBe(true)
    expect(has("[data-e2e=recurring-count]")).toBe(false)
    await rerender(
      <RecurringEditorScreen {...editor} value={{ ...value, end: RepeatEnd.AFTER_COUNT }} />,
    )
    expect(has("[data-e2e=recurring-end-date]")).toBe(false)
    expect(has("[data-e2e=recurring-count]")).toBe(true)
  })

  it("says the repeat in words under the fields as they change", async () => {
    await mount(<RecurringEditorScreen {...editor} />)
    expect(text("[data-e2e=recurring-sentence] p")).toBe("Monthly on day 15")
    await rerender(
      <RecurringEditorScreen
        {...editor}
        value={{ ...value, monthDay: LAST_DAY, end: RepeatEnd.AFTER_COUNT, count: 12 }}
      />,
    )
    expect(text("[data-e2e=recurring-sentence] p")).toBe("Monthly on the last day, 12 times")
  })

  it(`explains the repeating amount cleared by picking a yen account`, async () => {
    const current = { ...value, currency: `USD`, amount: 1001 }
    const changed = entryChange(current, { accountId: `yen` }, {
      accountCurrency: (id) => id === `yen` ? `JPY` : `USD`,
      categoryKind: () => undefined,
    })
    await mount(<RecurringEditorScreen {...editor} value={current} />)
    const live = document.querySelector(`#recurring-amount-hint [aria-live=polite]`)
    expect(live?.textContent).toBe(``)
    await rerender(<RecurringEditorScreen {...editor} value={changed} />)
    expect(live?.textContent).toContain(`does not fit JPY`)
    expect(find(`#recurring-amount`).getAttribute(`aria-describedby`)).toContain(
      `recurring-amount-hint`,
    )
    expect(text(`#recurring-amount-hint`)).toContain(`does not fit JPY`)
    const references = { accountCurrency: () => `JPY`, categoryKind: () => undefined }
    expect(entryChange(changed, { amount: 10 }, references).clearedAmount).toBeUndefined()
    expect(entryChange(changed, { currency: `BHD` }, references).clearedAmount).toBeUndefined()
  })

  it("moves focus to the first field a refused save newly names", async () => {
    await mount(<RecurringEditorScreen {...editor} />)
    await rerender(
      <RecurringEditorScreen
        {...editor}
        errors={{ ...NO_RECURRING_ERRORS, category: `Pick one`, startDate: `Pick one` }}
      />,
    )
    expect(document.activeElement?.id).toBe(`recurring-category`)
    await rerender(
      <RecurringEditorScreen
        {...editor}
        errors={{ ...NO_RECURRING_ERRORS, amount: `Enter one`, category: `Pick one` }}
      />,
    )
    expect(document.activeElement?.id).toBe(`recurring-amount`)
  })

  it("marks the account amount invalid while it has an error", async () => {
    const usd = { ...value, currency: "USD", accountAmount: 0 }
    await mount(<RecurringEditorScreen {...editor} value={usd} />)
    expect(find("#recurring-account-amount").getAttribute("aria-invalid")).not.toBe("true")
    await rerender(
      <RecurringEditorScreen
        {...editor}
        value={usd}
        errors={{ ...NO_RECURRING_ERRORS, accountAmount: `Enter one` }}
      />,
    )
    expect(find("#recurring-account-amount").getAttribute("aria-invalid")).toBe("true")
  })

  it("lets a writer delete a saved rule from the page's menu", async () => {
    const deleted: true[] = []
    await mount(
      <RecurringEditorScreen
        {...editor}
        rule={rows([rent]).rules[0]}
        onDelete={() => void deleted.push(true)}
      />,
    )
    expect(has("[data-e2e=recurring-save]")).toBe(false)
    await click("[data-e2e=recurring-editor-menu]")
    await click("[data-e2e=recurring-delete]")
    expect(deleted).toEqual([true])
  })

  it("shows a viewer the rule as text, with no form and no menu", async () => {
    await mount(
      <RecurringEditorScreen
        {...editor}
        group={viewerOfHome}
        rule={rows([rent]).rules[0]}
        onDelete={() => {}}
      />,
    )
    expect(text("[data-e2e=recurring-facts]")).toContain("Monthly on day 1")
    expect(has("form")).toBe(false)
    expect(has("[data-e2e=recurring-editor-menu]")).toBe(false)
  })
})
