/**
 * The group's main currency, driven in a browser DOM (happy-dom): who gets "Change", what offline
 * does, and the dialog's focus, choice, clash, refusal and no-rate marks.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import uiEn from "@spy4x/preact-ui/i18n/en"
import appEn from "@i18n/app/en.ts"
import type { HouseholdSettingsView } from "@domain/money"
import {
  GroupAiReviewSettings,
  type GroupAiReviewSettingsProps,
  GroupCurrencySection,
  type GroupCurrencySectionProps,
} from "./group-currency.tsx"

const window = new Window({ url: "http://app.localhost/groups/x/settings" })
const own = {
  document: globalThis.document,
  FormData: globalThis.FormData,
  location: globalThis.location,
  getComputedStyle: globalThis.getComputedStyle,
}

const dialogs = window.HTMLDialogElement.prototype
const showModal = dialogs.showModal

beforeAll(() => {
  // EnhancedForm reads a form with the DOM's own FormData; a dialog reads the page's style to
  // lock its scroll.
  Object.assign(globalThis, {
    document: window.document,
    FormData: window.FormData,
    location: window.location,
    getComputedStyle: window.getComputedStyle.bind(window),
  })
  // What the browser does on `showModal()`, which happy-dom's skips: focus the control marked
  // `autofocus`, else the first one that takes focus.
  dialogs.showModal = function (this: typeof dialogs) {
    showModal.call(this)
    const first = this.querySelector(`[autofocus]`) ?? this.querySelector(`button, input`)
    ;(first as unknown as HTMLElement | null)?.focus()
  }
})

afterAll(async () => {
  dialogs.showModal = showModal
  Object.assign(globalThis, own)
  await window.happyDOM.close()
})

let root: HTMLElement | null = null

afterEach(async () => {
  if (root) await act(() => render(null, root!))
  document.body.innerHTML = ""
  root = null
})

const VIEW: HouseholdSettingsView = {
  settings: {
    groupId: "019a5b0e-1af5-7f04-8ae4-b1ee5d111001",
    baseCurrency: "EUR",
    version: 2,
    chosen: true,
    aiReview: false,
    aiAsk: false,
    updatedAt: new Date("2026-11-06T16:02:00.000Z"),
  },
  rates: [],
  ratedCurrencies: ["EUR", "USD"],
  coinPrices: [],
  aiAvailable: false,
  aiProvider: null,
}

/** The app's English, with the components' words, as the SPA builds it. */
const ENGLISH = createTranslator({
  language: "en",
  catalogs: [{ source: uiEn }, { source: appEn }],
})

interface Calls {
  opened: number
  closed: number
  saved: string[]
}

/** The section with `props` over an admin's defaults, recording its callbacks in `record`. */
function section(props: Partial<GroupCurrencySectionProps>, record: Calls) {
  return (
    <I18nContext.Provider value={ENGLISH}>
      <GroupCurrencySection
        view={VIEW}
        canChange
        offline={false}
        dialogOpen={false}
        onOpen={() => void record.opened++}
        onClose={() => void record.closed++}
        onSave={(code) => void record.saved.push(code)}
        saving={false}
        error={null}
        changedElsewhere={null}
        {...props}
      />
    </I18nContext.Provider>
  )
}

/** Draws the section with `props` over an admin's defaults, and records its callbacks. */
async function draw(props: Partial<GroupCurrencySectionProps> = {}, calls?: Calls) {
  const record = calls ?? { opened: 0, closed: 0, saved: [] }
  if (!root) {
    root = document.createElement("div")
    document.body.append(root)
  }
  await act(() => render(section(props, record), root!))
  return record
}

function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

const has = (selector: string) => document.querySelector(selector) !== null

describe("GroupCurrencySection", () => {
  it("gives an admin or the owner Change, which opens the dialog", async () => {
    const calls = await draw()
    expect(find("[data-e2e=group-currency-value]").textContent).toBe("Euro (EUR)")
    const change = find<HTMLButtonElement>("[data-e2e=group-currency-change]")
    expect(change.disabled).toBe(false)
    expect(change.textContent).toBe("Change main currency")
    expect(has("[data-e2e=group-currency-read-only]")).toBe(false)
    await act(() => change.click())
    expect(calls.opened).toBe(1)
  })

  it("shows an editor or viewer the currency and who may change it, with no button at all", async () => {
    await draw({ canChange: false })
    expect(find("[data-e2e=group-currency-value]").textContent).toBe("Euro (EUR)")
    expect(has("[data-e2e=group-currency-change]")).toBe(false)
    expect(find("[data-e2e=group-currency-read-only]").textContent).toContain("admin")
  })

  it("draws no dialog for an editor or viewer, even when the dialog is asked open", async () => {
    await draw({ canChange: false, dialogOpen: true })
    expect(has("[data-e2e=group-currency-field]")).toBe(false)
    expect(has("dialog")).toBe(false)
  })

  it("disables Change offline and says why, linked to the button", async () => {
    await draw({ offline: true })
    const change = find<HTMLButtonElement>("[data-e2e=group-currency-change]")
    expect(change.disabled).toBe(true)
    expect(change.getAttribute("aria-describedby")).toBe("group-currency-offline")
    expect(find("#group-currency-offline").textContent).not.toBe("")
  })

  it("says why the currency could not be read", async () => {
    await draw({ view: null, loadError: "Couldn't load the main currency." })
    expect(find("[data-e2e=group-currency-load-error]").textContent).toContain(
      "Couldn't load the main currency.",
    )
    expect(find<HTMLButtonElement>("[data-e2e=group-currency-change]").disabled).toBe(true)
  })

  it("opens the dialog with the field focused and the saved currency chosen", async () => {
    await draw({ dialogOpen: true })
    const input = find<HTMLInputElement>("[data-e2e=group-currency-field] input")
    // Compared as a flag: a diff of two DOM nodes runs out of memory.
    expect(document.activeElement === input).toBe(true)
    // Focus alone opens nothing. A click opens the list, with the saved currency as its selected row.
    expect(has("[role=option]")).toBe(false)
    await act(() => input.click())
    expect(find("[role=option][aria-selected=true]").textContent).toMatch(/^EUR/)
    expect(find("[data-e2e=group-currency-use]").textContent).toBe("Use \u2068Euro\u2069")
  })

  it("focuses the field even when the section draws again before the opening's effects run", async () => {
    const calls = await draw()
    // A second draw before the frame's effects run, as when the settings read answers right after
    // the dialog opened: Preact then runs the dialog's effects before the Modal's own, which is
    // the one that opens it.
    render(section({ dialogOpen: true }, calls), root!)
    render(section({ dialogOpen: true }, calls), root!)
    await act(() => {})
    const input = find<HTMLInputElement>("[data-e2e=group-currency-field] input")
    expect(document.activeElement === input).toBe(true)
  })

  it("saves the chosen currency on Use", async () => {
    const calls = await draw({ dialogOpen: true })
    const form = find("[data-e2e=group-currency-use]").closest("form")!
    await act(async () => {
      form.dispatchEvent(
        new window.SubmitEvent("submit", { bubbles: true, cancelable: true }) as unknown as Event,
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(calls.saved).toEqual(["EUR"])
  })

  it("marks a currency with no daily rate on this server in the list, and not a rated one", async () => {
    await draw({ dialogOpen: true })
    const input = find<HTMLInputElement>("[data-e2e=group-currency-field] input")
    input.value = "ARS"
    await act(() => {
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
    })
    const rows = [...document.querySelectorAll("[role=option]")].map((row) => row.textContent)
    expect(rows.find((row) => row?.includes("ARS"))).toContain("No daily rate here")
    input.value = "USD"
    await act(() => {
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
    })
    const usd = [...document.querySelectorAll("[role=option]")]
      .map((row) => row.textContent).find((row) => row?.startsWith("USD"))
    expect(usd).toBeDefined()
    expect(usd).not.toContain("No daily rate here")
  })

  it("names the currency another member saved while the dialog was open", async () => {
    await draw({ dialogOpen: true, changedElsewhere: "GBP" })
    expect(find("[data-e2e=group-currency-elsewhere]").textContent).toContain("GBP")
  })

  it("shows a refused save in the dialog", async () => {
    await draw({ dialogOpen: true, error: "Your role in this group doesn't allow this." })
    expect(find("[data-e2e=group-currency-error]").textContent).toContain(
      "Your role in this group doesn't allow this.",
    )
  })

  it("hands focus back to Change when the dialog closes", async () => {
    const calls = await draw({ dialogOpen: true })
    await draw({ dialogOpen: false }, calls)
    expect(document.activeElement?.getAttribute("data-e2e")).toBe("group-currency-change")
  })
})

describe("GroupAiReviewSettings", () => {
  const AI_VIEW: HouseholdSettingsView = { ...VIEW, aiAvailable: true, aiProvider: "deepseek" }

  /** Draws the switch group with `props` over an admin's defaults; resolves the values it sent. */
  async function drawSwitch(props: Partial<GroupAiReviewSettingsProps> = {}) {
    const sent: boolean[] = []
    root = document.createElement("div")
    document.body.append(root)
    await act(() =>
      render(
        <I18nContext.Provider value={ENGLISH}>
          <GroupAiReviewSettings
            view={AI_VIEW}
            canChange
            offline={false}
            saving={null}
            error={null}
            changedElsewhere={null}
            onChange={(on) => void sent.push(on)}
            {...props}
          />
        </I18nContext.Provider>,
        root!,
      )
    )
    return sent
  }
  const toggle = () => document.querySelector(`[role="switch"]`) as unknown as HTMLButtonElement

  it("draws nothing on a server with no AI provider", async () => {
    await drawSwitch({ view: VIEW })
    expect(has("[data-e2e=group-ai-review]")).toBe(false)
  })

  it("draws nothing before the settings are read", async () => {
    await drawSwitch({ view: null })
    expect(has("[data-e2e=group-ai-review]")).toBe(false)
  })

  it("names the provider and what is sent, then saves the switch at once", async () => {
    const sent = await drawSwitch()
    expect(find("[data-e2e=group-ai-review] h2").textContent).toBe("AI review")
    expect(find("[data-e2e=group-ai-review]").textContent).toContain(
      "Reviews are written by \u2068DeepSeek\u2069. \u2068DeepSeek\u2069 receives your category names",
    )
    const paragraphs = [...find("[data-e2e=group-ai-review]").querySelectorAll("p")]
      .map((paragraph) => paragraph.textContent?.replace(/[\u2068\u2069]/g, ""))
    expect(paragraphs).toContain(
      "A review never includes descriptions, memos, payees, account names or member names. " +
        "Each review counts toward the group's monthly allowance.",
    )
    expect(paragraphs).toContain(
      "With this on, an app connected with your API token can also send DeepSeek the text of a " +
        "shop page, to draft an expense from it.",
    )
    expect(find("[data-e2e=group-ai-review-value]").textContent).toBe("Off")
    expect(toggle().getAttribute("aria-label")).toBe("AI review")
    expect(toggle().getAttribute("aria-checked")).toBe("false")
    await act(() => toggle().click())
    expect(sent).toEqual([true])
  })

  it("holds the switch at the value being saved", async () => {
    await drawSwitch({ saving: true })
    expect(toggle().getAttribute("aria-checked")).toBe("true")
    expect(find("[data-e2e=group-ai-review-value]").textContent).toBe("On")
  })

  it("shows a member who may not change settings the value and who may, with no switch", async () => {
    await drawSwitch({
      canChange: false,
      view: { ...AI_VIEW, settings: { ...VIEW.settings, aiReview: true } },
    })
    expect(toggle()).toBeNull()
    expect(find("[data-e2e=group-ai-review-value]").textContent).toBe("On")
    expect(find("[data-e2e=group-ai-review-read-only]").textContent).toBe(
      "Only admins and the owner can turn the AI review on or off.",
    )
  })

  it("disables the switch offline and says why, linked to it", async () => {
    const sent = await drawSwitch({ offline: true })
    expect(toggle().disabled).toBe(true)
    const reason = find(`#${toggle().getAttribute("aria-describedby")}`)
    expect(reason.textContent).toBe("You need a connection to turn the AI review on or off.")
    await act(() => toggle().click())
    expect(sent).toEqual([])
  })

  it("keeps the switch enabled online, with nothing describing it", async () => {
    await drawSwitch()
    expect(toggle().disabled).toBe(false)
    expect(toggle().hasAttribute("aria-describedby")).toBe(false)
  })

  it("shows why a save failed, under the row", async () => {
    await drawSwitch({ error: "Couldn't save the AI review setting. Try again." })
    expect(find("[data-e2e=group-ai-review-error]").textContent).toContain("Couldn't save")
  })

  it("says another member turned it on while the page was open", async () => {
    await drawSwitch({ changedElsewhere: true })
    expect(find("[data-e2e=group-ai-review-changed]").textContent).toContain(
      "Someone else turned the AI review on while you were here.",
    )
  })

  it("shows a warning when the AI provider changed, linked to the switch, with admin and member copy", async () => {
    await drawSwitch({
      view: { ...AI_VIEW, aiProvider: "llm.example.com", aiProviderChanged: true },
    })
    const warning = find("[data-e2e=group-ai-review-provider-changed]")
    expect(warning.textContent).toContain("The AI service changed")
    expect(warning.textContent).toContain(
      "The AI review is off so nothing is sent to \u2066llm.example.com\u2069. Turn it back on to use it.",
    )
    expect(toggle().getAttribute("aria-describedby")).toBe("group-ai-review-provider-changed")

    await act(() => render(null, root!))
    await drawSwitch({
      canChange: false,
      view: { ...AI_VIEW, aiProvider: "llm.example.com", aiProviderChanged: true },
    })
    expect(find("[data-e2e=group-ai-review-provider-changed]").textContent).toContain(
      "The AI review is off so nothing is sent to \u2066llm.example.com\u2069. Ask an admin or the owner to turn it back on.",
    )
  })

  it("links both the provider-changed warning and the offline hint when offline", async () => {
    await drawSwitch({
      offline: true,
      view: { ...AI_VIEW, aiProvider: "llm.example.com", aiProviderChanged: true },
    })
    expect(toggle().getAttribute("aria-describedby")).toBe(
      "group-ai-review-provider-changed group-ai-review-offline",
    )
  })

  it("hides the provider-changed warning once turned back on", async () => {
    await drawSwitch({
      view: {
        ...AI_VIEW,
        aiProvider: "llm.example.com",
        aiProviderChanged: true,
        settings: { ...VIEW.settings, aiReview: true },
      },
    })
    expect(document.querySelector("[data-e2e=group-ai-review-provider-changed]")).toBeNull()
  })

  it("draws after Money when given as the section's child", async () => {
    root = document.createElement("div")
    document.body.append(root)
    await act(() =>
      render(
        section({
          children: (
            <GroupAiReviewSettings
              view={AI_VIEW}
              canChange
              offline={false}
              saving={null}
              error={null}
              changedElsewhere={null}
              onChange={() => {}}
            />
          ),
        }, { opened: 0, closed: 0, saved: [] }),
        root!,
      )
    )
    const groups = [...document.querySelectorAll("section[data-e2e]")]
    expect(groups.map((group) => group.getAttribute("data-e2e"))).toEqual([
      "group-currency",
      "group-ai-review",
    ])
  })
})
