/**
 * The member's daily budget message, driven in a browser DOM (happy-dom): the label of each hour,
 * who may change it (every role), what offline does, the time in Arabic, and the dialog.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render } from "preact"
import { act } from "preact/test-utils"
import { createTranslator } from "@spy4x/platform/universal/i18n"
import { FormatContext } from "@spy4x/preact-ui/format"
import { I18nContext } from "@spy4x/preact-ui/i18n"
import { createFormatters } from "@spy4x/time/format"
import uiEn from "@spy4x/preact-ui/i18n/en"
import appEn from "@i18n/app/en.ts"
import appAr from "@i18n/app/ar.ts"
import {
  BUDGET_MESSAGE_DEFAULT_HOUR,
  BudgetMessageSection,
  type BudgetMessageSectionProps,
} from "./budget-message.tsx"

const window = new Window({ url: "http://app.localhost/groups/x/settings" })
const own = {
  document: globalThis.document,
  FormData: globalThis.FormData,
  location: globalThis.location,
  getComputedStyle: globalThis.getComputedStyle,
}

beforeAll(() => {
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

const ENGLISH = createTranslator({
  language: "en",
  catalogs: [{ source: uiEn }, { source: appEn }],
})
const ARABIC = createTranslator({
  language: "ar",
  catalogs: [{ source: uiEn }, { source: appAr }],
})

/** The person's region format and clock; the zone is far from UTC, to show it never moves an hour. */
const US = createFormatters({ locale: "en-US", timeZone: "Asia/Tokyo", hourCycle: "h12" })
const GB = createFormatters({ locale: "en-GB", timeZone: "Asia/Tokyo", hourCycle: "h23" })
const AR = createFormatters({ locale: "ar", timeZone: "Asia/Tokyo", hourCycle: null })

interface Calls {
  opened: number
  closed: number
  chosen: (number | null)[]
  saved: number
}

/** Draws the section with `props` over a closed dialog, and records its callbacks. */
async function draw(
  props: Partial<BudgetMessageSectionProps> = {},
  translator = ENGLISH,
  format = US,
): Promise<Calls> {
  const calls: Calls = { opened: 0, closed: 0, chosen: [], saved: 0 }
  if (!root) {
    root = document.createElement("div")
    document.body.append(root)
  }
  await act(() =>
    render(
      <I18nContext.Provider value={translator}>
        <FormatContext.Provider value={format}>
          <BudgetMessageSection
            view={{ hour: null }}
            offline={false}
            dialogOpen={false}
            choice={null}
            onOpen={() => void calls.opened++}
            onClose={() => void calls.closed++}
            onChoose={(hour) => void calls.chosen.push(hour)}
            onSave={() => void calls.saved++}
            saving={false}
            error={null}
            {...props}
          />
        </FormatContext.Provider>
      </I18nContext.Provider>,
      root!,
    )
  )
  return calls
}

function find<T extends Element = HTMLElement>(selector: string): T {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`nothing matches ${selector}`)
  return element as unknown as T
}

const has = (selector: string) => document.querySelector(selector) !== null
const text = (selector: string) => find(selector).textContent ?? ""
/** The text without the invisible marks that keep a right-to-left sentence whole. */
const visible = (value: string) => value.replace(/[\u2066-\u2069\u200e\u200f]/g, ``)

describe("BudgetMessageSection", () => {
  for (
    const [hour, label] of [[null, "Off"], [0, "12:00 AM"], [8, "8:00 AM"], [
      21,
      "9:00 PM",
    ]] as const
  ) {
    it(`shows the choice ${hour ?? "off"} as "${label}"`, async () => {
      await draw({ view: { hour } })
      expect(visible(text("[data-e2e=budget-message-value]"))).toBe(label)
    })
  }

  it("shows the hour on the person's own clock, whatever their time zone", async () => {
    await draw({ view: { hour: 21 } }, ENGLISH, GB)
    expect(visible(text("[data-e2e=budget-message-value]"))).toBe("21:00")
  })

  it("shows the time as one unit in Arabic, set apart from the sentence around it", async () => {
    await draw({ view: { hour: 21 } }, ARABIC, AR)
    const value = text("[data-e2e=budget-message-value]")
    expect(value).toMatch(/^[\u2066-\u2069]/)
    expect(value).toMatch(/[\u2066-\u2069]$/)
    expect(visible(value)).toBe("9:00 م")
  })

  it("offers Off and On as radios, On checked for an hour, and a time list of 24 hours", async () => {
    await draw({ dialogOpen: true, choice: 21 })
    expect(find<HTMLInputElement>("[data-e2e=budget-message-option-on]").checked).toBe(true)
    expect(find<HTMLInputElement>("[data-e2e=budget-message-option-off]").checked).toBe(false)
    const hours = find<HTMLSelectElement>("[data-e2e=budget-message-hour]")
    expect(hours.disabled).toBe(false)
    expect(hours.value).toBe("21")
    expect(hours.options.length).toBe(24)
    expect(text("dialog")).toContain("Only you see this choice")
  })

  it("disables the time list while the message is off", async () => {
    await draw({ dialogOpen: true, choice: null })
    expect(find<HTMLSelectElement>("[data-e2e=budget-message-hour]").disabled).toBe(true)
  })

  it("turns on at 8:00 when On is picked from off, and keeps the hour when it is already on", async () => {
    const calls = await draw({ dialogOpen: true, choice: null })
    await act(() => find<HTMLInputElement>("[data-e2e=budget-message-option-on]").click())
    expect(calls.chosen).toEqual([BUDGET_MESSAGE_DEFAULT_HOUR])
    expect(BUDGET_MESSAGE_DEFAULT_HOUR).toBe(8)
    await act(() => find<HTMLInputElement>("[data-e2e=budget-message-option-off]").click())
    expect(calls.chosen).toEqual([8, null])
  })

  it("passes a picked hour to the store, and submit to save", async () => {
    const calls = await draw({ dialogOpen: true, choice: 8 })
    const hours = find<HTMLSelectElement>("[data-e2e=budget-message-hour]")
    hours.value = "21"
    await act(() => {
      hours.dispatchEvent(new window.Event("change", { bubbles: true }) as never)
    })
    expect(calls.chosen).toEqual([21])
    // happy-dom takes the form itself as the submitter of a bare requestSubmit(), so name the button.
    const save = find<HTMLButtonElement>("[data-e2e=budget-message-save]")
    await act(() => save.closest("form")!.requestSubmit(save))
    expect(calls.saved).toBe(1)
  })

  it("lets a viewer change their own: Change is there and enabled, named with the visible word", async () => {
    const calls = await draw()
    const change = find<HTMLButtonElement>("[data-e2e=budget-message-change]")
    expect(change.textContent).toBe("Change daily budget message")
    expect(change.disabled).toBe(false)
    await act(() => change.click())
    expect(calls.opened).toBe(1)
  })

  it("disables Change before the first read and offline, says why offline, and still shows the last answer", async () => {
    await draw({ view: null })
    expect(find<HTMLButtonElement>("[data-e2e=budget-message-change]").disabled).toBe(true)
    await draw({ view: { hour: 21 }, offline: true })
    const change = find<HTMLButtonElement>("[data-e2e=budget-message-change]")
    expect(change.disabled).toBe(true)
    expect(change.getAttribute("aria-describedby")).toBe("budget-message-offline")
    expect(text("#budget-message-offline")).toContain("connection")
    expect(visible(text("[data-e2e=budget-message-value]"))).toBe("9:00 PM")
  })

  it("shows the load error, and a refusal in the dialog", async () => {
    await draw({ loadError: "Down", dialogOpen: true, choice: 8, error: "Nope" })
    expect(text("[data-e2e=budget-message-load-error]")).toContain("Down")
    expect(text("[data-e2e=budget-message-error]")).toContain("Nope")
  })

  it("closes on Cancel, and puts focus back on Change once closed", async () => {
    const calls = await draw({ dialogOpen: true, choice: null })
    const cancel = [...document.querySelectorAll<HTMLButtonElement>("dialog button")]
      .find((button) => button.textContent === "Cancel")!
    await act(() => cancel.click())
    expect(calls.closed).toBe(1)
    await draw({ dialogOpen: false })
    expect(has("dialog")).toBe(false)
    expect(document.activeElement).toBe(find("[data-e2e=budget-message-change]"))
  })
})
