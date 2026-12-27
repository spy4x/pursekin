/**
 * The group's budgeting method, driven in a browser DOM (happy-dom): who gets "Change", what
 * offline does, and the dialog's choice, effects, "In use", clash and refusal.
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
import { BudgetMethod } from "@domain/budgets"
import {
  BudgetMethodSection,
  type BudgetMethodSectionProps,
  type BudgetMethodSectionView,
} from "./budget-method.tsx"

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

const LIMITS_VIEW: BudgetMethodSectionView = {
  month: "2026-12",
  method: BudgetMethod.LIMITS,
  version: null,
  previous: null,
}

interface Calls {
  opened: number
  chosen: BudgetMethod[]
  saved: number
}

/** Draws the section with `props` over an admin's defaults, and records its callbacks. */
async function draw(props: Partial<BudgetMethodSectionProps> = {}): Promise<Calls> {
  const calls: Calls = { opened: 0, chosen: [], saved: 0 }
  if (!root) {
    root = document.createElement("div")
    document.body.append(root)
  }
  await act(() =>
    render(
      <I18nContext.Provider value={ENGLISH}>
        <BudgetMethodSection
          view={LIMITS_VIEW}
          canChange
          offline={false}
          choice={null}
          onOpen={() => void calls.opened++}
          onClose={() => {}}
          onChoose={(method) => void calls.chosen.push(method)}
          onSave={() => void calls.saved++}
          saving={false}
          error={null}
          changedElsewhere={false}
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

describe("BudgetMethodSection", () => {
  it("gives an admin or the owner Change, named with the visible word, which opens the dialog", async () => {
    const calls = await draw()
    expect(text("[data-e2e=budget-method-value]")).toBe("Monthly limits")
    const change = find<HTMLButtonElement>("[data-e2e=budget-method-change]")
    expect(change.textContent).toBe("Change budgeting method")
    expect(change.disabled).toBe(false)
    await act(() => change.click())
    expect(calls.opened).toBe(1)
  })

  it("shows a member the method and who may change it, with no button", async () => {
    await draw({ canChange: false, choice: BudgetMethod.ENVELOPES })
    expect(has("[data-e2e=budget-method-change]")).toBe(false)
    expect(text("[data-e2e=budget-method-read-only]")).toContain("Only admins and the owner")
    expect(has("dialog")).toBe(false)
  })

  it("disables Change offline and says why", async () => {
    await draw({ offline: true })
    const change = find<HTMLButtonElement>("[data-e2e=budget-method-change]")
    expect(change.disabled).toBe(true)
    expect(change.getAttribute("aria-describedby")).toBe("budget-method-offline")
    expect(text("#budget-method-offline")).toContain("connection")
  })

  it("lists what envelopes change from December, starting empty, and switches on submit", async () => {
    const calls = await draw({ choice: BudgetMethod.ENVELOPES })
    const effects = text("[data-e2e=budget-method-effects]")
    expect(effects).toContain("From December 2026:")
    expect(effects).toContain("Months before December 2026 stay as they were.")
    expect(effects).toContain("Envelopes start empty")
    expect(effects).toContain("Money already in accounts is not counted.")
    const use = find<HTMLButtonElement>("[data-e2e=budget-method-use]")
    expect(use.textContent).toBe("Use envelopes from December 2026")
    // happy-dom takes the form itself as the submitter of a bare requestSubmit(), so name the button.
    await act(() => use.closest("form")!.requestSubmit(use))
    expect(calls.saved).toBe(1)
  })

  it("says envelopes continue from November when December switched away from November's envelopes", async () => {
    await draw({
      view: { ...LIMITS_VIEW, version: 1, previous: BudgetMethod.ENVELOPES },
      choice: BudgetMethod.ENVELOPES,
    })
    const effects = text("[data-e2e=budget-method-effects]")
    expect(effects).toContain("Envelopes continue from November 2026")
    expect(effects).not.toContain("start empty")
  })

  it("lists what monthly limits change when switching away from envelopes", async () => {
    await draw({
      view: { ...LIMITS_VIEW, method: BudgetMethod.ENVELOPES },
      choice: BudgetMethod.LIMITS,
    })
    expect(text("[data-e2e=budget-method-effects]")).toContain(
      "Envelope balances stop carrying over.",
    )
    expect(text("[data-e2e=budget-method-use]")).toBe("Use monthly limits from December 2026")
  })

  it("reads In use with submit disabled and no effects when the method in use is chosen", async () => {
    const calls = await draw({ choice: BudgetMethod.LIMITS })
    const use = find<HTMLButtonElement>("[data-e2e=budget-method-use]")
    expect(use.textContent).toBe("In use")
    expect(use.disabled).toBe(true)
    expect(has("[data-e2e=budget-method-effects]")).toBe(false)
    await act(() => use.closest("form")!.requestSubmit())
    expect(calls.saved).toBe(0)
  })

  it("passes a picked radio to the store", async () => {
    const calls = await draw({ choice: BudgetMethod.ENVELOPES })
    await act(() => find<HTMLInputElement>("[data-e2e=budget-method-limits]").click())
    expect(calls.chosen).toEqual([BudgetMethod.LIMITS])
  })

  it("says another member switched, and shows a refusal", async () => {
    await draw({ choice: BudgetMethod.ENVELOPES, changedElsewhere: true, error: "Nope" })
    expect(text("[data-e2e=budget-method-elsewhere]")).toContain("Someone else changed")
    expect(text("[data-e2e=budget-method-error]")).toContain("Nope")
  })
})
