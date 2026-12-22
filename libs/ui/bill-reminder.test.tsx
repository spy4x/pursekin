/**
 * The member's bill reminder, driven in a browser DOM (happy-dom): each choice's label, who may
 * change it (every role), what offline does, and the dialog's keyboard.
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
import type { BillReminderDays } from "@domain/money"
import {
  BILL_REMINDER_CHOICES,
  BillReminderSection,
  type BillReminderSectionProps,
} from "./bill-reminder.tsx"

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

interface Calls {
  opened: number
  closed: number
  chosen: (BillReminderDays | null)[]
  saved: number
  emailed: boolean[]
}

/** Draws the section with `props` over a closed dialog, and records its callbacks. */
async function draw(props: Partial<BillReminderSectionProps> = {}): Promise<Calls> {
  const calls: Calls = { opened: 0, closed: 0, chosen: [], saved: 0, emailed: [] }
  if (!root) {
    root = document.createElement("div")
    document.body.append(root)
  }
  await act(() =>
    render(
      <I18nContext.Provider value={ENGLISH}>
        <BillReminderSection
          view={{ daysBefore: null, email: false }}
          offline={false}
          dialogOpen={false}
          choice={null}
          onOpen={() => void calls.opened++}
          onClose={() => void calls.closed++}
          onChoose={(days) => void calls.chosen.push(days)}
          onSave={() => void calls.saved++}
          saving={false}
          error={null}
          onEmail={(on) => void calls.emailed.push(on)}
          emailError={null}
          {...props}
        />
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

describe("BillReminderSection", () => {
  const labels = [
    [null, "Off"],
    [0, "On the day"],
    [1, "1 day before"],
    [3, "3 days before"],
    [7, "7 days before"],
  ] as const
  for (const [days, label] of labels) {
    it(`shows the choice ${days ?? "off"} as "${label}"`, async () => {
      await draw({ view: { daysBefore: days, email: false } })
      expect(text("[data-e2e=bill-reminder-value]")).toBe(label)
    })
  }

  it("offers every choice as a radio in the dialog, the current one checked, each named", async () => {
    await draw({ dialogOpen: true, choice: 3 })
    expect(BILL_REMINDER_CHOICES).toEqual([null, 0, 1, 3, 7])
    for (const [days, label] of labels) {
      const radio = find<HTMLInputElement>(`[data-e2e=bill-reminder-option-${days ?? "off"}]`)
      expect(radio.checked).toBe(days === 3)
      expect(radio.closest("label")?.textContent).toBe(label)
    }
    expect(text("dialog")).toContain("Only you see this choice")
  })

  it("lets a viewer change their own: Change is there and enabled, named with the visible word", async () => {
    const calls = await draw()
    const change = find<HTMLButtonElement>("[data-e2e=bill-reminder-change]")
    expect(change.textContent).toBe("Change bill reminder")
    expect(change.disabled).toBe(false)
    await act(() => change.click())
    expect(calls.opened).toBe(1)
  })

  it("disables Change before the first read and offline, and says why offline", async () => {
    await draw({ view: null })
    expect(find<HTMLButtonElement>("[data-e2e=bill-reminder-change]").disabled).toBe(true)
    await draw({ offline: true })
    const change = find<HTMLButtonElement>("[data-e2e=bill-reminder-change]")
    expect(change.disabled).toBe(true)
    expect(change.getAttribute("aria-describedby")).toBe("bill-reminder-offline")
    expect(text("#bill-reminder-offline")).toContain("connection")
  })

  it("passes a picked radio to the store, and submit to save", async () => {
    const calls = await draw({ dialogOpen: true, choice: null })
    await act(() => find<HTMLInputElement>("[data-e2e=bill-reminder-option-7]").click())
    expect(calls.chosen).toEqual([7])
    // happy-dom takes the form itself as the submitter of a bare requestSubmit(), so name the button.
    const save = find<HTMLButtonElement>("[data-e2e=bill-reminder-save]")
    await act(() => save.closest("form")!.requestSubmit(save))
    expect(calls.saved).toBe(1)
  })

  it("shows the load error, and a refusal in the dialog", async () => {
    await draw({ loadError: "Down", dialogOpen: true, error: "Nope" })
    expect(text("[data-e2e=bill-reminder-load-error]")).toContain("Down")
    expect(text("[data-e2e=bill-reminder-error]")).toContain("Nope")
  })

  describe("the e-mail switch", () => {
    const toggle = () => find<HTMLButtonElement>("[data-e2e=bill-reminder-email-row] [role=switch]")
    const row = "[data-e2e=bill-reminder-email-row]"
    const on = { daysBefore: 3, email: true } as const
    const off = { daysBefore: 3, email: false } as const

    it("is disabled and unchecked before the first read", async () => {
      await draw({ view: null })
      expect(toggle().disabled).toBe(true)
      expect(toggle().getAttribute("aria-checked")).toBe("false")
    })

    it("is disabled and unchecked while reminders are off, and says to turn them on first", async () => {
      const calls = await draw({ view: { daysBefore: null, email: false } })
      expect(toggle().disabled).toBe(true)
      expect(toggle().getAttribute("aria-checked")).toBe("false")
      expect(text(row)).toContain("Turn reminders on first.")
      await act(() => toggle().click())
      expect(calls.emailed).toEqual([])
    })

    it("is enabled and off with reminders on, and asks for on when toggled", async () => {
      const calls = await draw({ view: off })
      expect(toggle().disabled).toBe(false)
      expect(toggle().getAttribute("aria-checked")).toBe("false")
      expect(text(row)).toContain("E-mail me too")
      expect(text(row)).toContain("first confirmed e-mail address")
      await act(() => toggle().click())
      expect(calls.emailed).toEqual([true])
    })

    it("is on when e-mail is on, and asks for off when toggled", async () => {
      const calls = await draw({ view: on })
      expect(toggle().getAttribute("aria-checked")).toBe("true")
      await act(() => toggle().click())
      expect(calls.emailed).toEqual([false])
    })

    it("is disabled offline", async () => {
      await draw({ view: on, offline: true })
      expect(toggle().disabled).toBe(true)
    })

    it("is named by its row and described by the hint", async () => {
      await draw({ view: off })
      expect(toggle().getAttribute("aria-label")).toBe("E-mail me too")
      const hint = find(`#${toggle().getAttribute("aria-describedby")}`)
      expect(hint.textContent).toContain("first confirmed e-mail address")
    })

    it("shows a failed save under the list", async () => {
      await draw({ view: off, emailError: "Nope" })
      expect(text("[data-e2e=bill-reminder-email-error]")).toContain("Nope")
    })
  })

  // Escape is the dialog's own (`Modal`, tested in preact-components); e2e presses the real key.
  it("closes on Cancel, and puts focus back on Change once closed", async () => {
    const calls = await draw({ dialogOpen: true, choice: null })
    const cancel = [...document.querySelectorAll<HTMLButtonElement>("dialog button")]
      .find((button) => button.textContent === "Cancel")!
    await act(() => cancel.click())
    expect(calls.closed).toBe(1)
    await draw({ dialogOpen: false })
    expect(has("dialog")).toBe(false)
    expect(document.activeElement).toBe(find("[data-e2e=bill-reminder-change]"))
  })
})
