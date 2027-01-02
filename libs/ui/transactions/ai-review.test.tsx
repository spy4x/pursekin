/**
 * The overview's AI review, driven in a browser DOM (happy-dom): when it is drawn, the provider's
 * name, the link and figures under each finding, and every state from the press to the answer.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import { act } from "preact/test-utils"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import { FormatContext } from "@spy4x/preact-ui/format"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import uiEn from "@spy4x/preact-ui/i18n/en"
import { createFormatters } from "@spy4x/time/format"
import appEn from "@i18n/app/en.ts"
import type { HouseholdSettingsView } from "@domain/money"
import { type InsightFact, InsightFactKind, type InsightFinding } from "@domain/insights"
import {
  aiProviderName,
  type AiReviewFailure,
  type AiReviewResult,
  AiReviewSection,
  type AiReviewSectionProps,
  aiReviewShown,
  factLines,
  findingHref,
  SKELETON_DELAY_MS,
} from "./ai-review.tsx"

const window = new Window({ url: "http://app.localhost/overview" })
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
  document.body.innerHTML = ``
  root = null
})

const ENGLISH = createTranslator({
  language: `en`,
  catalogs: [{ source: uiEn }, { source: appEn }],
})
const FORMAT = createFormatters({ locale: `en-GB`, timeZone: `UTC`, hourCycle: null })
const GROUP = `019a5b0e-1af5-7f04-8ae4-b1ee5d111001`
const FOOD = `019a5b0e-1af5-7f04-8ae4-b1ee5d111002`

/** The text a person reads: without the marks that keep names and amounts in their direction. */
function plain(text: string | null | undefined): string {
  return (text ?? ``).replace(/[⁨⁩]/g, ``)
}

function view(aiReview: boolean, aiAvailable: boolean): HouseholdSettingsView {
  return {
    settings: {
      groupId: GROUP,
      baseCurrency: `EUR`,
      version: 1,
      chosen: true,
      aiReview,
      aiAsk: false,
      updatedAt: new Date(`2026-11-06T16:02:00.000Z`),
    },
    rates: [],
    ratedCurrencies: [],
    coinPrices: [],
    aiAvailable,
    aiProvider: aiAvailable ? `deepseek` : null,
  }
}

const GROWTH: InsightFact = {
  id: `f1`,
  kind: InsightFactKind.CATEGORY_GROWTH,
  filter: { categoryId: FOOD, from: `2026-08`, to: `2026-11` },
  category: { id: FOOD, name: `Food` },
  currency: `EUR`,
  month: `2026-11`,
  spending: 64_000,
  average: 50_000,
  changeBasisPoints: 2_800,
}

function finding(index: number, fact: InsightFact = GROWTH): InsightFinding {
  return { factId: `f${index}`, title: `Finding ${index}`, text: `Text ${index}`, fact }
}

const at = new Date(`2026-12-15T09:30:00.000Z`)

async function mount(node: VNode): Promise<void> {
  root = document.createElement(`div`)
  document.body.append(root)
  await act(() =>
    render(
      <I18nContext.Provider value={ENGLISH}>
        <FormatContext.Provider value={FORMAT}>{node}</FormatContext.Provider>
      </I18nContext.Provider>,
      root!,
    )
  )
}

function section(overrides: Partial<AiReviewSectionProps> = {}): VNode {
  return (
    <AiReviewSection
      groupId={GROUP}
      provider="deepseek"
      result={null}
      offline={false}
      settingsHref="/groups/x/settings"
      onRequest={() => {}}
      {...overrides}
    />
  )
}

function query(selector: string): HTMLElement | null {
  return document.querySelector(selector) as unknown as HTMLElement | null
}

const live = () => plain(query(`[data-e2e="ai-review-live"]`)?.textContent)
const requestButton = () => query(`[data-e2e="ai-review-request"]`)

describe(`aiReviewShown`, () => {
  const rows: [boolean, boolean, boolean, boolean][] = [
    [true, true, true, true],
    [true, true, false, false],
    [true, false, true, false],
    [true, false, false, false],
    [false, true, true, false],
    [false, true, false, false],
    [false, false, true, false],
    [false, false, false, false],
  ]
  for (const [aiReview, aiAvailable, mayRead, shown] of rows) {
    it(`is ${shown} with the switch ${aiReview}, a provider ${aiAvailable}, reading ${mayRead}`, () => {
      expect(aiReviewShown(view(aiReview, aiAvailable), mayRead)).toBe(shown)
    })
  }

  it(`is false before the settings arrive`, () => {
    expect(aiReviewShown(null, true)).toBe(false)
  })
})

describe(`aiProviderName`, () => {
  const presets: [string, string][] = [
    [`openai`, `OpenAI`],
    [`deepseek`, `DeepSeek`],
    [`gemini`, `Google Gemini`],
    [`ollama`, `Ollama`],
  ]
  for (const [preset, name] of presets) {
    it(`names the ${preset} preset ${name} inside bidi isolation marks`, () => {
      expect(aiProviderName(ENGLISH, preset)).toBe(`\u2068${name}\u2069`)
      expect(aiProviderName(ENGLISH, preset, true)).toBe(`\u2068${name}\u2069`)
    })
  }

  it(`shows a custom host verbatim inside LRI bidi isolation marks without capitalizing`, () => {
    expect(aiProviderName(ENGLISH, `llm.example.com`)).toBe(`\u2066llm.example.com\u2069`)
    expect(aiProviderName(ENGLISH, `ollama:11434`, true)).toBe(`\u2066ollama:11434\u2069`)
    expect(aiProviderName(ENGLISH, `[::1]:11434`, true)).toBe(`\u2066[::1]:11434\u2069`)
  })

  it(`calls a missing or empty provider this server's AI service, capitalised at a sentence's start`, () => {
    expect(aiProviderName(ENGLISH, null)).toBe(`this server's AI service`)
    expect(aiProviderName(ENGLISH, `  `)).toBe(`this server's AI service`)
    expect(aiProviderName(ENGLISH, null, true)).toBe(`This server's AI service`)
  })
})

describe(`findingHref`, () => {
  it(`links the category's transactions from the first day to the last day of the range`, () => {
    expect(findingHref(GROUP, { categoryId: FOOD, from: `2026-08`, to: `2026-11` })).toBe(
      `/transactions?group=${GROUP}&category=${FOOD}&from=2026-08-01&to=2026-11-30`,
    )
  })

  it(`leaves the category out when the finding covers every category`, () => {
    expect(findingHref(GROUP, { categoryId: null, from: `2025-12`, to: `2026-12` })).toBe(
      `/transactions?group=${GROUP}&from=2025-12-01&to=2026-12-31`,
    )
  })

  it(`ends February on the 28th in a common year and on the 29th in a leap year`, () => {
    const filter = { categoryId: null, from: `2027-02` }
    expect(findingHref(GROUP, { ...filter, to: `2027-02` })).toContain(`to=2027-02-28`)
    expect(findingHref(GROUP, { ...filter, to: `2028-02` })).toContain(`to=2028-02-29`)
  })
})

describe(`factLines`, () => {
  const lines = (fact: InsightFact) => factLines(ENGLISH, fact, `en-GB`).map(plain)
  const filter = { categoryId: FOOD, from: `2026-10`, to: `2026-11` }

  it(`says a category grew above its average`, () => {
    expect(lines(GROWTH)).toEqual([
      `Food: €640.00 in November 2026, 28% above its average of €500.00 for the 3 months before.`,
    ])
  })

  it(`says a category fell below its average, without a minus`, () => {
    expect(lines({ ...GROWTH, spending: 40_000, changeBasisPoints: -2_000 })).toEqual([
      `Food: €400.00 in November 2026, 20% below its average of €500.00 for the 3 months before.`,
    ])
  })

  it(`says one month over the limit in one sentence`, () => {
    expect(lines({
      id: `f2`,
      kind: InsightFactKind.BUDGET_OVERRUN,
      filter,
      category: { id: FOOD, name: `Food` },
      months: [{ month: `2026-11`, spending: 52_000, limit: 45_000, currency: `EUR` }],
    })).toEqual([`Food went over its limit in November 2026: €520.00 spent of €450.00.`])
  })

  it(`lists each month over the limit under a count`, () => {
    expect(lines({
      id: `f2`,
      kind: InsightFactKind.BUDGET_OVERRUN,
      filter,
      category: { id: FOOD, name: `Food` },
      months: [
        { month: `2026-10`, spending: 50_000, limit: 45_000, currency: `EUR` },
        { month: `2026-11`, spending: 52_000, limit: 45_000, currency: `EUR` },
      ],
    })).toEqual([
      `Food went over its limit in 2 months:`,
      `October 2026: €500.00 spent of €450.00`,
      `November 2026: €520.00 spent of €450.00`,
    ])
  })

  it(`says what repeating expenses cost a month and a year`, () => {
    expect(lines({
      id: `f3`,
      kind: InsightFactKind.RECURRING_CHARGE,
      filter,
      category: { id: FOOD, name: `Streaming` },
      currency: `USD`,
      monthly: 2_399,
      yearly: 28_788,
    })).toEqual([`Streaming: repeating expenses of US$23.99 a month, US$287.88 a year.`])
  })

  const savings = {
    id: `f4`,
    kind: InsightFactKind.SAVINGS_RATE as const,
    filter: { categoryId: null, from: `2025-12`, to: `2026-11` },
    currency: `EUR`,
  }

  it(`says the share of income kept, with no line for the year before when it had none`, () => {
    expect(lines({
      ...savings,
      income: 100_000,
      spending: 89_000,
      rateBasisPoints: 1_100,
      previous: null,
    })).toEqual([`Last 12 months: you kept 11% of your income (€1,000.00 in, €890.00 out).`])
  })

  it(`says how much spending passed income, then the year before's share kept`, () => {
    expect(lines({
      ...savings,
      income: 100_000,
      spending: 120_000,
      rateBasisPoints: -2_000,
      previous: { income: 100_000, spending: 90_000, rateBasisPoints: 1_000 },
    })).toEqual([
      `Last 12 months: you spent €200.00 more than your income of €1,000.00.`,
      `The 12 months before: you kept 10%.`,
    ])
  })

  it(`says the year before also spent more than its income`, () => {
    expect(
      lines({
        ...savings,
        income: 100_000,
        spending: 90_000,
        rateBasisPoints: 1_000,
        previous: { income: 100_000, spending: 130_000, rateBasisPoints: -3_000 },
      })[1],
    ).toBe(`The 12 months before: you spent €300.00 more than your income.`)
  })
})

describe(`AiReviewSection`, () => {
  it(`offers the review with its cost under an AI review heading before any request`, async () => {
    let asked = 0
    await mount(section({ onRequest: () => asked++ }))
    expect(plain(query(`h2`)?.textContent)).toBe(`AI review`)
    expect(plain(query(`section`)?.textContent)).toContain(
      `DeepSeek reads the group's totals and points out where money is slipping.`,
    )
    expect(query(`section`)?.textContent).toContain(`counts toward the group's monthly allowance`)
    expect(requestButton()?.textContent).toBe(`Get an AI review`)
    await act(() => requestButton()!.click())
    expect(asked).toBe(1)
    expect(live()).toBe(``)
  })

  it(`disables the button offline and links the reason to it`, async () => {
    await mount(section({ offline: true }))
    expect(requestButton()?.hasAttribute(`disabled`)).toBe(true)
    const reason = query(`#${requestButton()!.getAttribute(`aria-describedby`)}`)
    expect(reason?.textContent).toBe(`You need a connection to get a review.`)
  })

  it(`keeps the busy button focusable, says it is reviewing, and draws the skeleton only after 300 ms`, async () => {
    const time = new FakeTime()
    try {
      await mount(section({ result: { status: `loading` } }))
      const button = requestButton()!
      expect(button.getAttribute(`aria-disabled`)).toBe(`true`)
      expect(button.hasAttribute(`disabled`)).toBe(false)
      expect(button.textContent).toContain(`Reviewing…`)
      expect(live()).toBe(`Reviewing…`)
      expect(query(`[data-e2e="ai-review-waiting"]`)?.textContent).toContain(`a minute or two`)
      await act(() => time.tick(SKELETON_DELAY_MS - 1))
      expect(query(`.animate-pulse`)).toBeNull()
      await act(() => time.tick(1))
      expect(query(`.animate-pulse`)).not.toBeNull()
    } finally {
      time.restore()
    }
  })

  for (let count = 1; count <= 7; count++) {
    it(`lists ${count} finding${count === 1 ? `` : `s`} in order and announces the count`, async () => {
      const findings = Array.from({ length: count }, (_, index) => finding(index + 1))
      await mount(section({ result: { status: `ready`, findings, at } }))
      const items = document.querySelectorAll(`ol [data-e2e="ai-review-finding"]`)
      expect(items.length).toBe(count)
      expect(items[count - 1].querySelector(`h3`)?.textContent).toBe(`Finding ${count}`)
      expect(live()).toBe(`Review ready: ${count} finding${count === 1 ? `` : `s`}`)
    })
  }

  it(`shows a finding's words, its figures and a link that names what it opens`, async () => {
    await mount(section({ result: { status: `ready`, findings: [finding(1)], at } }))
    expect(plain(query(`[data-e2e="ai-review-found"]`)?.textContent)).toBe(
      `What the review found`,
    )
    expect(query(`[data-e2e="ai-review-found"]`)?.getAttribute(`tabindex`)).toBe(`-1`)
    expect(query(`[data-e2e="ai-review-at"]`)?.textContent).toBe(`Reviewed at 09:30`)
    expect(requestButton()?.textContent).toBe(`Get a new review`)
    const item = query(`[data-e2e="ai-review-finding"]`)!
    expect(item.querySelector(`p`)?.getAttribute(`dir`)).toBe(`auto`)
    expect(plain(item.querySelector(`[data-e2e="ai-review-fact"]`)?.textContent)).toContain(
      `Food: €640.00 in November 2026`,
    )
    const link = item.querySelector(`[data-e2e="ai-review-link"]`)!
    expect(link.getAttribute(`href`)).toBe(
      `/transactions?group=${GROUP}&category=${FOOD}&from=2026-08-01&to=2026-11-30`,
    )
    expect(plain(link.textContent)).toBe(
      `See these transactions: Food, August 2026 to November 2026`,
    )
    expect(plain(link.querySelector(`.sr-only`)?.textContent)).toBe(
      `: Food, August 2026 to November 2026`,
    )
  })

  it(`says there is nothing to point out when the review found nothing`, async () => {
    await mount(section({ result: { status: `ready`, findings: [], at } }))
    expect(query(`[data-e2e="ai-review-empty"]`)?.textContent).toContain(`Nothing to point out`)
    expect(query(`ol`)).toBeNull()
    expect(query(`[data-e2e="ai-review"]`)?.textContent).not.toContain(`What the review found`)
    expect(query(`[data-e2e="ai-review"]`)?.textContent).not.toContain(`The figures under each`)
    expect(requestButton()?.textContent).toBe(`Get a new review`)
    expect(live()).toBe(`Review ready: nothing to point out`)
  })

  it(`says a request lost offline may still count, not that a connection is needed`, async () => {
    await mount(section({ offline: true, result: { status: `failed`, failure: `OFFLINE` } }))
    const notice = query(`[data-e2e="ai-review-failure"]`)!
    expect(notice.textContent).toContain(`If the review had started, it still counts`)
    expect(notice.textContent).not.toContain(`You need a connection to get a review.`)
  })

  const failures: {
    failure: AiReviewFailure
    tone: string
    title: string
    action: string | null
    button: boolean
  }[] = [
    {
      failure: `HOUSEHOLD_LIMIT`,
      tone: `warning`,
      title: `This group has used all its AI reviews for this month`,
      action: null,
      button: false,
    },
    {
      failure: `SERVER_LIMIT`,
      tone: `warning`,
      title: `This server has used all its AI reviews for this month`,
      action: null,
      button: false,
    },
    {
      failure: `AI_OFF`,
      tone: `info`,
      title: `The AI review is turned off`,
      action: `Open group settings`,
      button: false,
    },
    {
      failure: `AI_UNAVAILABLE`,
      tone: `info`,
      title: `AI reviews aren't available on this server`,
      action: null,
      button: false,
    },
    {
      failure: `PROVIDER_FAILED`,
      tone: `danger`,
      title: `DeepSeek didn't return a review`,
      action: `Try again`,
      button: false,
    },
    { failure: `OFFLINE`, tone: `info`, title: `You're offline`, action: null, button: true },
    {
      failure: `OTHER`,
      tone: `danger`,
      title: `Couldn't get the review`,
      action: `Try again`,
      button: false,
    },
  ]
  for (const row of failures) {
    it(`shows ${row.failure} as a ${row.tone} notice titled "${row.title}"`, async () => {
      await mount(section({ result: { status: `failed`, failure: row.failure } }))
      const notice = query(`[data-e2e="ai-review-failure"]`)!
      expect(notice.className).toContain(`border-${row.tone}`)
      expect(plain(notice.textContent)).toContain(row.title)
      const action = notice.querySelector(`button, a`)
      expect(action?.textContent ?? null).toBe(row.action)
      expect(requestButton() !== null).toBe(row.button)
      expect(live()).toBe(row.title)
    })
  }

  it(`offers no settings link on AI_OFF to a person who may not change settings`, async () => {
    await mount(section({ result: { status: `failed`, failure: `AI_OFF` }, settingsHref: null }))
    expect(query(`[data-e2e="ai-review-settings"]`)).toBeNull()
  })

  it(`names an unknown provider in the failure's title`, async () => {
    await mount(
      section({ provider: null, result: { status: `failed`, failure: `PROVIDER_FAILED` } }),
    )
    expect(query(`[data-e2e="ai-review-failure"]`)?.textContent).toContain(
      `This server's AI service didn't return a review`,
    )
  })

  describe(`focus`, () => {
    async function answer(result: AiReviewResult, focusOnButton: boolean, offline = false) {
      await mount(section({ result: { status: `loading` } }))
      const outside = document.createElement(`button`)
      document.body.append(outside)
      if (focusOnButton) requestButton()!.focus()
      else outside.focus()
      await act(() =>
        render(
          <I18nContext.Provider value={ENGLISH}>
            <FormatContext.Provider value={FORMAT}>
              {section({ result, offline })}
            </FormatContext.Provider>
          </I18nContext.Provider>,
          root!,
        )
      )
      return outside
    }

    it(`moves to the findings heading when the answer comes while focus is on the button`, async () => {
      await answer({ status: `ready`, findings: [finding(1)], at }, true)
      expect(document.activeElement).toBe(query(`[data-e2e="ai-review-found"]`))
    })

    it(`moves to "Nothing to point out" when the review found nothing`, async () => {
      await answer({ status: `ready`, findings: [], at }, true)
      const target = document.activeElement as unknown as HTMLElement
      expect(target.getAttribute(`tabindex`)).toBe(`-1`)
      expect(target.querySelector(`h3`)?.textContent).toBe(`Nothing to point out`)
    })

    it(`stays where the person took it when focus left the button`, async () => {
      const outside = await answer({ status: `ready`, findings: [finding(1)], at }, false)
      expect(document.activeElement).toBe(outside)
    })

    it(`moves to the notice when the review fails offline, where the button is disabled`, async () => {
      await answer({ status: `failed`, failure: `OFFLINE` }, true, true)
      const target = document.activeElement as unknown as HTMLElement
      expect(target.querySelector(`#ai-review-failure`)).not.toBeNull()
    })

    it(`moves to "Try again" when the review fails while focus is on the button`, async () => {
      await answer({ status: `failed`, failure: `OTHER` }, true)
      expect(document.activeElement).toBe(query(`[data-e2e="ai-review-retry"]`))
    })
  })
})
