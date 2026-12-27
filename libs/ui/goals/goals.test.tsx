/**
 * Savings goals in a browser DOM (happy-dom): each goal's saved and left amounts and its progress,
 * capped at 100% with "Reached" once saved passes the target, what a viewer sees, the empty page,
 * and the editor's create, save, delete after a confirm, and the refusals it shows.
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import { useState } from "preact/hooks"
import { act } from "preact/test-utils"
import { type } from "arktype"
import { dayLabel } from "@spy4x/time/locale"
import { GOAL_MAX_PER_GROUP, goalCreatePayloadSchema } from "@domain/goals"
import {
  goalCurrencyOptions,
  type GoalEditorValue,
  goalErrors,
  goalProgress,
  goalRequest,
  type GoalRow,
  goalValueOf,
  newGoalValue,
  NO_GOAL_ERRORS,
} from "./goal-parts.ts"
import { GoalsScreen, type GoalsScreenProps } from "./goals-screen.tsx"
import { GoalEditorScreen, type GoalEditorScreenProps } from "./goal-editor-screen.tsx"
import { GOAL_PATHS } from "../shell/progressive.tsx"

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

const home = { id: "g-1", name: "Home", canWrite: true }
const viewerOfHome = { ...home, canWrite: false }

const trip: GoalRow = {
  id: "s-1",
  name: "Trip to Japan",
  targetAmount: 100_000,
  savedAmount: 25_000,
  currency: "EUR",
  targetDate: "2027-06-01",
  version: 3,
}
const laptop: GoalRow = {
  id: "s-2",
  name: "Laptop",
  targetAmount: 150_000,
  savedAmount: 180_000,
  currency: "USD",
  targetDate: null,
  version: 1,
}

const list: GoalsScreenProps = {
  group: home,
  goals: [trip, laptop],
  loading: false,
  listError: null,
}

describe("goalProgress", () => {
  it("is saved over target in whole percent, rounded down below the target", () => {
    expect(goalProgress(25_000, 100_000)).toEqual({ percent: 25, reached: false, left: 75_000 })
    expect(goalProgress(99_999, 100_000)).toEqual({ percent: 99, reached: false, left: 1 })
  })

  it("stops at 100% with nothing left once saved reaches or passes the target", () => {
    expect(goalProgress(100_000, 100_000)).toEqual({ percent: 100, reached: true, left: 0 })
    expect(goalProgress(180_000, 150_000)).toEqual({ percent: 100, reached: true, left: 0 })
  })
})

describe("the goal editor's fields", () => {
  it("asks for a name and a target above zero before anything is sent", () => {
    const errors = goalErrors({ ...newGoalValue("EUR"), name: "  " })
    expect(errors.name).toBe("GoalMessages.name")
    expect(errors.targetAmount).toBe("GoalMessages.target")
    expect(goalErrors(goalValueOf(trip))).toEqual(NO_GOAL_ERRORS)
  })

  it("sends a trimmed name, zero for an empty saved amount and null for no date", () => {
    expect(
      goalRequest({ ...newGoalValue("EUR"), name: " Car ", targetAmount: 5, savedAmount: null }),
    )
      .toEqual({ name: "Car", targetAmount: 5, savedAmount: 0, currency: "EUR", targetDate: null })
  })

  it("offers only currencies a goal can be saved in, so no coin", () => {
    const codes = goalCurrencyOptions("en").map((option) => option.code)
    const refused = codes.filter((currency) =>
      goalCreatePayloadSchema({
        groupId: "019a0000-0000-7000-8000-0000000000f0",
        id: "019a0000-0000-7000-8000-0000000000f1",
        name: "Car",
        targetAmount: 5,
        savedAmount: 0,
        currency,
      }) instanceof type.errors
    )
    expect(codes).toContain("EUR")
    expect(refused).toEqual([])
  })
})

describe("GoalsScreen", () => {
  it("shows each goal's saved and left amounts, its date, and its progress", async () => {
    await mount(<GoalsScreen {...list} />)
    expect(text("[data-e2e=goal-s-1] [data-e2e=goal-meta]")).toBe(
      `€250.00 saved · €750.00 left · By ${dayLabel("2027-06-01", "en")}`.replace(/[⁨⁩]/g, ""),
    )
    expect(text("[data-e2e=goal-s-1] [data-e2e=goal-percent]")).toBe("25%")
    const bar = find("[data-e2e=goal-s-1] [role=progressbar]")
    expect(bar.getAttribute("aria-valuenow")).toBe("25")
    expect(bar.getAttribute("aria-label")?.replace(/[⁨⁩]/g, "")).toBe("Trip to Japan: 25% saved")
  })

  it("isolates the date and the name it puts into a sentence", async () => {
    await mount(<GoalsScreen {...list} />)
    expect(find("[data-e2e=goal-s-1] [data-e2e=goal-meta]").textContent)
      .toContain(`By ⁨${dayLabel("2027-06-01", "en")}⁩`)
    expect(find("[data-e2e=goal-s-1] [role=progressbar]").getAttribute("aria-label"))
      .toBe("⁨Trip to Japan⁩: 25% saved")
  })

  it("caps a goal saved past its target at 100% and says it is reached, with no date", async () => {
    await mount(<GoalsScreen {...list} />)
    expect(text("[data-e2e=goal-s-2] [data-e2e=goal-meta]")).toBe("$1,800.00 saved")
    expect(text("[data-e2e=goal-s-2] [data-e2e=goal-reached]")).toBe("Reached")
    expect(text("[data-e2e=goal-s-2] [data-e2e=goal-percent]")).toBe("100%")
    expect(find("[data-e2e=goal-s-2] [role=progressbar]").getAttribute("aria-valuenow"))
      .toBe("100")
    expect(has("[data-e2e=goal-s-1] [data-e2e=goal-reached]")).toBe(false)
  })

  it("offers an editor New goal and a link to each goal's editor", async () => {
    await mount(<GoalsScreen {...list} />)
    expect(find("[data-e2e=goals-new]").getAttribute("href")).toBe(GOAL_PATHS.new)
    expect(find("[data-e2e=goal-s-1] a").getAttribute("href")).toBe(GOAL_PATHS.goal("s-1"))
  })

  it("shows a viewer the goals with no New goal and no links", async () => {
    await mount(<GoalsScreen {...list} group={viewerOfHome} />)
    expect(has("[data-e2e=goals-new]")).toBe(false)
    expect(has("[data-e2e=goals-list] a")).toBe(false)
    expect(text("[data-e2e=goal-s-1] [data-e2e=goal-name]")).toBe("Trip to Japan")
    expect(has("[data-e2e=goals-read-only]")).toBe(true)
  })

  it("offers an editor New goal on the empty page", async () => {
    await mount(<GoalsScreen {...list} goals={[]} />)
    expect(text("[data-e2e=goals-empty]")).toContain("No goals yet")
    expect(find("[data-e2e=goals-new-empty]").getAttribute("href")).toBe(GOAL_PATHS.new)
  })

  it("shows a viewer the empty page with no New goal", async () => {
    await mount(<GoalsScreen {...list} goals={[]} group={viewerOfHome} />)
    expect(text("[data-e2e=goals-empty]")).toContain("No goals yet")
    expect(has("[data-e2e=goals-new-empty]")).toBe(false)
    expect(has("[data-e2e=goals-new]")).toBe(false)
  })
})

const editor: GoalEditorScreenProps = {
  group: home,
  loading: false,
  notFound: false,
  goal: null,
  value: { ...newGoalValue("EUR"), name: "Car", targetAmount: 500_000 },
  errors: NO_GOAL_ERRORS,
  saving: false,
  dirty: false,
}

describe("GoalEditorScreen", () => {
  it("creates a goal from its fields", async () => {
    const saved: true[] = []
    await mount(<GoalEditorScreen {...editor} onSave={() => void saved.push(true)} />)
    expect(text("[data-e2e=goal-editor-title]")).toBe("New goal")
    expect(find<HTMLInputElement>("[data-e2e=goal-name]").value).toBe("Car")
    expect(has("[data-e2e=goal-editor-menu]")).toBe(false)
    await click("[data-e2e=goal-save]")
    expect(saved).toEqual([true])
  })

  it("offers Save on a saved goal only once a field changed", async () => {
    const saved: true[] = []
    const props = { ...editor, goal: trip, value: goalValueOf(trip) }
    await mount(<GoalEditorScreen {...props} />)
    expect(has("[data-e2e=goal-save]")).toBe(false)
    await act(() =>
      render(<GoalEditorScreen {...props} dirty onSave={() => void saved.push(true)} />, root!)
    )
    expect(text("[data-e2e=goal-save]")).toBe("Save")
    await click("[data-e2e=goal-save]")
    expect(saved).toEqual([true])
  })

  /** The editor with its own state; `seen` gets every value, so a test reads what was kept. */
  function Typed({ start, seen }: { start: GoalEditorValue; seen: GoalEditorValue[] }) {
    const [value, setValue] = useState(start)
    seen.push(value)
    return (
      <GoalEditorScreen
        {...editor}
        value={value}
        onChange={(next) => setValue((current) => ({ ...current, ...next }))}
      />
    )
  }

  async function pickCurrency(code: string): Promise<void> {
    const input = find<HTMLInputElement>("#goal-currency")
    await act(() => {
      input.value = code
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
    })
    await act(() => {
      input.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as unknown as Event,
      )
    })
  }

  const noticeOf = (id: string) => document.getElementById(id)?.textContent ?? null

  it("converts the target and the saved amount on their own when the currency changes", async () => {
    const seen: GoalEditorValue[] = []
    const start = { ...newGoalValue("USD"), name: "Car", targetAmount: 15_000, savedAmount: 15_055 }
    await mount(<Typed start={start} seen={seen} />)
    await pickCurrency("JPY")
    expect(seen.at(-1)).toMatchObject({ currency: "JPY", targetAmount: 150, savedAmount: null })
    expect(noticeOf("goal-target-error")).toBeNull()
    expect(noticeOf("goal-saved-error")).toContain("does not fit JPY, so it was cleared")
    expect(find("#goal-saved").getAttribute("aria-invalid")).toBe("true")
    expect(find("#goal-target").getAttribute("aria-invalid")).not.toBe("true")
  })

  it("restores the amounts when the currency goes USD, JPY, USD", async () => {
    const seen: GoalEditorValue[] = []
    const start = { ...newGoalValue("USD"), name: "Car", targetAmount: 15_000, savedAmount: 2_000 }
    await mount(<Typed start={start} seen={seen} />)
    await pickCurrency("JPY")
    expect(seen.at(-1)).toMatchObject({ targetAmount: 150, savedAmount: 20 })
    await pickCurrency("USD")
    expect(seen.at(-1)).toMatchObject({ targetAmount: 15_000, savedAmount: 2_000 })
  })

  it("drops a cleared message when the person types in that field or changes currency", async () => {
    const start = { ...newGoalValue("USD"), name: "Car", targetAmount: 15_055, savedAmount: 15_055 }
    await mount(<Typed start={start} seen={[]} />)
    await pickCurrency("JPY")
    expect(noticeOf("goal-target-error")).not.toBeNull()
    await act(() => {
      const input = find<HTMLInputElement>("#goal-target")
      input.value = "150"
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
    })
    expect(noticeOf("goal-target-error")).toBeNull()
    expect(noticeOf("goal-saved-error")).not.toBeNull()
    await pickCurrency("EUR")
    expect(noticeOf("goal-saved-error")).toBeNull()
  })

  it("deletes a goal only after the person confirms", async () => {
    const deleted: true[] = []
    await mount(
      <GoalEditorScreen
        {...editor}
        goal={trip}
        value={goalValueOf(trip)}
        onDelete={() => void deleted.push(true)}
      />,
    )
    await click("[data-e2e=goal-editor-menu]")
    await click("[data-e2e=goal-delete]")
    expect(text("[data-e2e=goal-delete-dialog]")).toContain("Delete Trip to Japan?")
    expect(deleted).toEqual([])
    await click("[data-e2e=goal-delete-cancel]")
    expect(has("[data-e2e=goal-delete-dialog]")).toBe(false)
    await click("[data-e2e=goal-editor-menu]")
    await click("[data-e2e=goal-delete]")
    await click("[data-e2e=goal-delete-confirm]")
    expect(deleted).toEqual([true])
  })

  it("says above the buttons that someone else changed the goal", async () => {
    await mount(
      <GoalEditorScreen
        {...editor}
        goal={trip}
        dirty
        errors={{ ...NO_GOAL_ERRORS, form: "GoalMessages.conflict" }}
      />,
    )
    expect(text("[role=alert]")).toContain("Someone else changed this goal")
  })

  it("says the household holds as many goals as it may", async () => {
    await mount(
      <GoalEditorScreen
        {...editor}
        errors={{
          ...NO_GOAL_ERRORS,
          form: { key: "GoalMessages.limit", values: { count: GOAL_MAX_PER_GROUP } },
        }}
      />,
    )
    expect(text("[role=alert]")).toContain(`${GOAL_MAX_PER_GROUP} goals`)
  })

  it("shows a refused field under that field", async () => {
    await mount(
      <GoalEditorScreen {...editor} errors={{ ...NO_GOAL_ERRORS, name: "GoalMessages.name" }} />,
    )
    expect(text("[data-e2e=goal-editor]")).toContain("Enter a name.")
  })

  it("shows a viewer the goal as text, with no form and no menu", async () => {
    await mount(
      <GoalEditorScreen {...editor} group={viewerOfHome} goal={trip} value={goalValueOf(trip)} />,
    )
    expect(text("[data-e2e=goal-facts]")).toContain("€1,000.00")
    expect(has("form")).toBe(false)
    expect(has("[data-e2e=goal-editor-menu]")).toBe(false)
  })

  it("shows a viewer on the create page only that they cannot change goals", async () => {
    await mount(<GoalEditorScreen {...editor} group={viewerOfHome} />)
    expect(has("[data-e2e=goals-read-only]")).toBe(true)
    expect(has("form")).toBe(false)
    expect(has("[data-e2e=goal-facts]")).toBe(false)
  })
})
