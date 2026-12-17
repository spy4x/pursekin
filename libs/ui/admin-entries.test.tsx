/** The admin Entries screen in a browser DOM (happy-dom): its counts, its states and its links. */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import { act } from "preact/test-utils"
import { FormatContext } from "@spy4x/preact-ui/format"
import { createFormatters } from "@spy4x/time/format"
import type { AdminEntriesOverview } from "@domain/transactions"
import { AdminEntriesScreen } from "./admin-entries-screen.tsx"

const window = new Window({ url: "http://admin.localhost/entries" })
const own = { document: globalThis.document, location: globalThis.location }

beforeAll(() => {
  Object.assign(globalThis, { document: window.document, location: window.location })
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

const format = createFormatters({
  locale: "en-GB",
  timeZone: "America/Los_Angeles",
  hourCycle: null,
})

async function mount(node: VNode): Promise<void> {
  root = document.createElement("div")
  document.body.append(root)
  await act(() =>
    render(<FormatContext.Provider value={format}>{node}</FormatContext.Provider>, root!)
  )
}

function text(selector: string): string {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element.textContent ?? ""
}

const groupId = "019a0000-0000-7000-8000-000000000001"
const plainId = "019a0000-0000-7000-8000-000000000002"
const months = [`2026-06`, `2026-07`, `2026-08`, `2026-09`, `2026-10`, `2026-11`]
const overview: AdminEntriesOverview = {
  entries: 1234,
  households: 2,
  taggedEntries: 1021,
  splitEntries: 12,
  lastEntryDate: `2026-11-01`,
  months: months.map((month, index) => ({
    month,
    entries: index,
    households: index ? 1 : 0,
    splitEntries: index === 5 ? 12 : 0,
  })),
  topHouseholds: [{
    groupId,
    groupName: "Home",
    entries: 1230,
    taggedEntries: 1021,
    splitEntries: 12,
    months: [0, 1, 2, 3, 4, 5],
    lastEntryDate: `2026-11-01`,
  }, {
    groupId: plainId,
    groupName: "Plain",
    entries: 4,
    taggedEntries: 0,
    splitEntries: 0,
    months: [0, 0, 0, 0, 0, 4],
    lastEntryDate: `2026-11-01`,
  }],
  botDays: botDays(() => 0),
}

/** Thirty UTC days ending 2026-11-30, each with the count `entries` gives its index. */
function botDays(entries: (index: number) => number) {
  return Array.from({ length: 30 }, (_, index) => ({
    day: `2026-11-${String(index + 1).padStart(2, `0`)}`,
    entries: entries(index),
  }))
}

/** The text of each listed household's row, in order. */
function householdRows(): string[] {
  return [...document.querySelectorAll("[data-e2e=admin-entries-household]")]
    .map((row) => row.textContent ?? "")
}

describe("AdminEntriesScreen", () => {
  it("shows the totals, the six months and each household's months, linked to its page", async () => {
    await mount(<AdminEntriesScreen overview={overview} error={null} onRetry={() => {}} />)

    const stats = text("[data-e2e=admin-entries-stats]")
    expect(stats).toContain("Entries1,234")
    expect(stats).toContain("Households2")
    // A date-only value is a calendar day: it shows as itself in every time zone.
    expect(stats).toContain("Latest entry1 Nov 2026")
    const byMonth = [...document.querySelectorAll("[data-e2e=admin-entries-months] dt")]
      .map((row) => row.textContent)
    expect(byMonth).toEqual([
      "June 2026",
      "July 2026",
      "August 2026",
      "September 2026",
      "October 2026",
      "November 2026",
    ])
    expect(text("[data-e2e=admin-entries-months]")).toContain("November 20265 entries1 household")
    expect(text("[data-e2e=admin-entries-months]")).toContain("June 20260 entries0 households")
    const households = text("[data-e2e=admin-entries-households]")
    expect(households).toContain("1,230 entries")
    expect(households).toContain("Latest entry 1 Nov 2026")
    const cells = [
      ...document.querySelectorAll("[data-e2e=admin-entries-household]:first-child ol li"),
    ]
    expect(cells.map((cell) => cell.querySelector(".sr-only")?.textContent)).toEqual([
      "June 2026: 0 entries",
      "July 2026: 1 entry",
      "August 2026: 2 entries",
      "September 2026: 3 entries",
      "October 2026: 4 entries",
      "November 2026: 5 entries",
    ])
    expect(cells[0].textContent).toContain("Jun")
    const link = document.querySelector("[data-e2e=admin-entries-households] a")
    expect(link?.getAttribute("href")).toBe(`/groups/${groupId}`)
    expect(link?.textContent).toBe("Home")
  })

  it("shows the tagged entries as a key number, and a tagged line only for a household with one", async () => {
    await mount(<AdminEntriesScreen overview={overview} error={null} onRetry={() => {}} />)

    const stats = text("[data-e2e=admin-entries-stats]")
    expect(stats).toContain("Tagged entries1,021With at least one tag")
    const [home, plain] = householdRows()
    expect(home).toContain("1,021 tagged")
    expect(plain).toContain("4 entries")
    expect(plain).not.toContain("tagged")
    expect(document.querySelectorAll("[data-e2e=admin-entries-household-tagged]").length).toBe(1)
  })

  it("shows the split entries as a key number, on each month and on each household, 0 included", async () => {
    await mount(<AdminEntriesScreen overview={overview} error={null} onRetry={() => {}} />)

    expect(text("[data-e2e=admin-entries-stats]")).toContain(
      "Split entries12Shared across categories",
    )
    const monthLines = [...document.querySelectorAll("[data-e2e=admin-entries-month-split]")]
      .map((line) => line.textContent)
    expect(monthLines).toEqual(["0 split", "0 split", "0 split", "0 split", "0 split", "12 split"])
    const householdLines = [
      ...document.querySelectorAll("[data-e2e=admin-entries-household-split]"),
    ]
      .map((line) => line.textContent)
    expect(householdLines).toEqual(["12 split", "0 split"])
  })

  it("shows zero tagged entries and no tagged line when no entry has a tag", async () => {
    await mount(
      <AdminEntriesScreen
        overview={{
          ...overview,
          taggedEntries: 0,
          topHouseholds: overview.topHouseholds.map((row) => ({ ...row, taggedEntries: 0 })),
        }}
        error={null}
        onRetry={() => {}}
      />,
    )

    expect(text("[data-e2e=admin-entries-stats]")).toContain("Tagged entries0")
    expect(householdRows()).toHaveLength(2)
    for (const row of householdRows()) expect(row).not.toContain("tagged")
    expect(document.querySelector("[data-e2e=admin-entries-household-tagged]")).toBe(null)
  })

  it("draws no amount, currency or memo, even when the answer carries them", async () => {
    // The server never sends these; a screen that printed whatever it got would show them.
    const leaky = {
      ...overview,
      amount: 987654321,
      memo: "SECRET-MEMO-197",
      topHouseholds: overview.topHouseholds.map((household) => ({
        ...household,
        amount: 987654321,
        currency: "XAU",
        memo: "SECRET-MEMO-197",
      })),
    } as AdminEntriesOverview
    await mount(<AdminEntriesScreen overview={leaky} error={null} onRetry={() => {}} />)

    const html = document.body.innerHTML
    expect(html).toContain("Home")
    expect(html).not.toContain("SECRET-MEMO-197")
    expect(html).not.toContain("987654321")
    expect(html).not.toContain("987,654,321")
    expect(html).not.toContain("XAU")
  })

  it("says the page shows counts only, in a wrapping paragraph under the title", async () => {
    await mount(<AdminEntriesScreen overview={overview} error={null} onRetry={() => {}} />)

    const intro = document.querySelector("[data-e2e=admin-entries-intro]")
    expect(intro?.tagName).toBe("P")
    expect(intro?.textContent).toContain("no amounts or memos")
  })

  it("shows an empty state instead of the lists when no household has an entry", async () => {
    await mount(
      <AdminEntriesScreen
        overview={{
          entries: 0,
          households: 0,
          taggedEntries: 0,
          splitEntries: 0,
          lastEntryDate: null,
          months: months.map((month) => ({ month, entries: 0, households: 0, splitEntries: 0 })),
          topHouseholds: [],
          botDays: botDays(() => 0),
        }}
        error={null}
        onRetry={() => {}}
      />,
    )

    expect(text("[data-e2e=admin-entries-empty]")).toContain("No entries yet")
    expect(document.querySelector("[data-e2e=admin-entries-months]")).toBe(null)
    expect(document.querySelector("[data-e2e=admin-entries-households]")).toBe(null)
  })

  it("charts the bot's entries per day with their total, on whole-number axis steps", async () => {
    await mount(
      <AdminEntriesScreen
        overview={{ ...overview, botDays: botDays((index) => [3, 1234][index - 28] ?? 0) }}
        error={null}
        onRetry={() => {}}
      />,
    )

    const card = text("[data-e2e=admin-entries-bot]")
    expect(card).toContain("Telegram bot, last 30 days")
    expect(card).toContain("1,237 entries")
    expect(document.querySelector("[data-e2e=admin-entries-bot] svg")).not.toBe(null)
    expect(document.querySelector("[data-e2e=admin-entries-bot-empty]")).toBe(null)
    const axis = [
      ...document.querySelectorAll(`[data-e2e=admin-entries-bot] [aria-hidden=true] > span`),
    ]
      .map((label) => label.textContent ?? ``)
      .filter((label) => /^[\d,.]+$/.test(label))
    expect(axis).toEqual([`0`, `400`, `800`, `1,200`, `1,600`, `2,000`])
  })

  it("says the bot saved nothing instead of a flat chart when every day is zero", async () => {
    await mount(<AdminEntriesScreen overview={overview} error={null} onRetry={() => {}} />)

    const card = text("[data-e2e=admin-entries-bot]")
    expect(text("[data-e2e=admin-entries-bot-empty]")).toContain("No entries through the bot")
    expect(card).not.toContain("0 entries")
    expect(document.querySelector("[data-e2e=admin-entries-bot] svg")).toBe(null)
  })

  it("says it is loading until the counts arrive, and offers a retry when they fail", async () => {
    await mount(<AdminEntriesScreen overview={null} error={null} onRetry={() => {}} />)
    expect(document.querySelector("[data-e2e=admin-entries-loading]")).not.toBe(null)

    let retried = 0
    await mount(
      <AdminEntriesScreen overview={null} error="Server error" onRetry={() => retried++} />,
    )
    expect(text("[data-e2e=admin-entries-error]")).toContain("Server error")
    await act(() => {
      ;[...document.querySelectorAll("button")].at(-1)!.dispatchEvent(
        new window.MouseEvent("click", { bubbles: true }) as unknown as Event,
      )
    })
    expect(retried).toBe(1)
  })

  it("gives each household link a phone touch target at least 44 px wide and tall, however short its name", async () => {
    await mount(<AdminEntriesScreen overview={overview} error={null} onRetry={() => {}} />)

    const links = [...document.querySelectorAll("[data-e2e=admin-entries-households] a")]
    expect(links.length).toBeGreaterThan(0)
    for (const link of links) {
      expect(link.classList.contains("min-w-11")).toBe(true)
      expect(link.classList.contains("min-h-11")).toBe(true)
    }
  })

  it("centres the retry button under the centred error box", async () => {
    await mount(<AdminEntriesScreen overview={null} error="Server error" onRetry={() => {}} />)

    const wrapper = document.querySelector("[data-e2e=admin-entries-error]")!.parentElement!
    expect(wrapper.querySelector("button")).not.toBe(null)
    expect(wrapper.classList.contains("items-center")).toBe(true)
    expect(wrapper.classList.contains("items-start")).toBe(false)
  })
})
