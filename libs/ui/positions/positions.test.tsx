/**
 * An investment account's positions in a browser DOM (happy-dom): the section below the account
 * editor (rows, the empty page, what a viewer sees) and the position editor (create, save, delete
 * after a confirm, the refusals it shows, and an average cost typed in major units that reaches the
 * request exactly in the currency's smallest unit).
 */
import { expect } from "@std/expect"
import { afterAll, afterEach, beforeAll, describe, it } from "@std/testing/bdd"
import { Window } from "happy-dom"
import { render, type VNode } from "preact"
import type { HoldingPrice } from "@domain/positions"
import { useState } from "preact/hooks"
import { act } from "preact/test-utils"
import {
  newPositionValue,
  NO_POSITION_ERRORS,
  type PositionEditorValue,
  positionRequest,
  type PositionRow,
  positionValueOf,
} from "./position-parts.ts"
import { PositionsSection } from "./positions-section.tsx"
import { PositionEditorScreen, type PositionEditorScreenProps } from "./position-editor-screen.tsx"
import { POSITION_PATHS } from "../shell/progressive.tsx"

const window = new Window({ url: "http://app.localhost/" })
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

async function typeInto(selector: string, value: string): Promise<void> {
  await act(() => {
    const input = find<HTMLInputElement>(selector)
    input.value = value
    input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event)
  })
}

const ACCOUNT = "019a0000-0000-7000-8000-0000000000a1"
const vwrl: PositionRow = {
  id: "p-1",
  ticker: "VWRL",
  exchange: "LSE",
  quantity: "12.5",
  currency: "USD",
  averageCost: 10_050,
  version: 3,
}
const bare: PositionRow = { ...vwrl, id: "p-2", ticker: "BTC", exchange: null, averageCost: null }

/** A Monday: the last trading day is Friday 2026-12-18. */
const MONDAY = new Date("2026-12-21T09:00:00Z")
const priceOf = (ticker: string, exchange: string, over: Partial<HoldingPrice> = {}) => ({
  ticker,
  exchange,
  price: "90",
  currency: "USD",
  date: "2026-12-18",
  ...over,
})

const section = {
  accountId: ACCOUNT,
  positions: [vwrl, bare],
  prices: [] as HoldingPrice[],
  now: MONDAY,
  loading: false,
  listError: null,
  canWrite: true,
}

describe("positionRequest", () => {
  it("upper-cases and trims the ticker, sends no exchange as null, keeps the quantity text", () => {
    expect(
      positionRequest({
        ticker: " brk.b ",
        exchange: "  ",
        quantity: " 12.50 ",
        currency: "USD",
        averageCost: null,
      }),
    ).toEqual({
      ticker: "BRK.B",
      exchange: null,
      quantity: "12.50",
      currency: "USD",
      averageCost: null,
    })
    expect(positionRequest({ ...positionValueOf(vwrl), exchange: " lse " }).exchange).toBe("LSE")
  })
})

describe("PositionsSection", () => {
  it("lists each position with its quantity, exchange, currency and average cost", async () => {
    await mount(<PositionsSection {...section} />)
    expect(text("[data-e2e=position-p-1] [data-e2e=position-ticker]")).toBe("VWRL")
    expect(text("[data-e2e=position-p-1] [data-e2e=position-meta]")).toBe(
      "12.5 · LSE · USD · Average cost $100.50",
    )
    expect(text("[data-e2e=position-p-2] [data-e2e=position-meta]")).toBe("12.5 · USD")
    expect(find<HTMLAnchorElement>("[data-e2e=position-p-1] a").getAttribute("href")).toBe(
      POSITION_PATHS.position(ACCOUNT, "p-1"),
    )
  })

  it("shows a position's value and the date of its price when the price is the last trading day's", async () => {
    await mount(<PositionsSection {...section} prices={[priceOf("VWRL", "LSE")]} />)
    expect(text("[data-e2e=position-p-1] [data-e2e=position-value]")).toBe("$1,125.00")
    expect(text("[data-e2e=position-p-1] [data-e2e=position-price-date]")).toBe(
      "Price of Dec 18, 2026",
    )
    expect(has("[data-e2e=position-p-1] [data-e2e=position-price-old]")).toBe(false)
  })

  it("shows a price of a later day than the last trading day without a note", async () => {
    await mount(
      <PositionsSection {...section} prices={[priceOf("VWRL", "LSE", { date: "2026-12-21" })]} />,
    )
    expect(has("[data-e2e=position-p-1] [data-e2e=position-value]")).toBe(true)
    expect(has("[data-e2e=position-p-1] [data-e2e=position-price-old]")).toBe(false)
  })

  it("keeps showing the last stored price with its date and says it is older", async () => {
    // The server keeps the price of a failed or capped call: Thursday's is all there is.
    await mount(
      <PositionsSection {...section} prices={[priceOf("VWRL", "LSE", { date: "2026-12-17" })]} />,
    )
    expect(text("[data-e2e=position-p-1] [data-e2e=position-value]")).toBe("$1,125.00")
    expect(text("[data-e2e=position-p-1] [data-e2e=position-price-date]")).toBe(
      "Price of Dec 17, 2026",
    )
    expect(text("[data-e2e=position-p-1] [data-e2e=position-price-old]")).toBe("Older price")
  })

  it("says no price yet, with no value and never 0, for a holding without a stored price", async () => {
    await mount(<PositionsSection {...section} prices={[priceOf("BTC", "")]} />)
    expect(text("[data-e2e=position-p-1] [data-e2e=position-no-value]")).toBe("No price yet")
    expect(has("[data-e2e=position-p-1] [data-e2e=position-value]")).toBe(false)
    expect(text("[data-e2e=position-p-1]")).not.toContain("0.00")
  })

  it("matches a position with no exchange to the price stored with none", async () => {
    await mount(<PositionsSection {...section} prices={[priceOf("BTC", "", { price: "2" })]} />)
    expect(text("[data-e2e=position-p-2] [data-e2e=position-value]")).toBe("$25.00")
  })

  it("says too large to show, with no value, when the value passes the safe range", async () => {
    const huge = { ...vwrl, quantity: "90071993" }
    await mount(
      <PositionsSection {...section} positions={[huge]} prices={[priceOf("VWRL", "LSE")]} />,
    )
    expect(text("[data-e2e=position-p-1] [data-e2e=position-no-value]")).toBe("Too large to show")
    expect(has("[data-e2e=position-p-1] [data-e2e=position-value]")).toBe(false)
  })

  it("shows the value in the price's currency, with that currency's decimals", async () => {
    const yen = { ...vwrl, ticker: "7203", exchange: null, currency: "USD" }
    const dinar = { ...vwrl, id: "p-3", ticker: "KWT", exchange: null }
    await mount(
      <PositionsSection
        {...section}
        positions={[yen, dinar]}
        prices={[
          priceOf("7203", "", { price: "2500", currency: "JPY" }),
          priceOf("KWT", "", { price: "1.2345", currency: "KWD" }),
        ]}
      />,
    )
    expect(text("[data-e2e=position-p-1] [data-e2e=position-value]")).toBe("¥31,250")
    expect(text("[data-e2e=position-p-3] [data-e2e=position-value]")).toContain("15.431")
  })

  it("offers adding a position above the rows to an editor", async () => {
    await mount(<PositionsSection {...section} />)
    expect(find<HTMLAnchorElement>("[data-e2e=position-add]").getAttribute("href")).toBe(
      POSITION_PATHS.new(ACCOUNT),
    )
  })

  it("links an editor to the positions import for this account, even with no position yet", async () => {
    await mount(<PositionsSection {...section} />)
    const href = find<HTMLAnchorElement>("[data-e2e=position-import]").getAttribute("href")
    expect(href).toBe(`/imports/new?kind=positions&accountId=${ACCOUNT}`)
    await act(() => render(<PositionsSection {...section} positions={[]} />, root!))
    expect(has("[data-e2e=position-import]")).toBe(true)
  })

  it("shows an editor the empty page with one action to add the first position", async () => {
    await mount(<PositionsSection {...section} positions={[]} />)
    expect(text("[data-e2e=positions-empty]")).toContain("No positions yet")
    expect(has("[data-e2e=position-add-empty]")).toBe(true)
    expect(has("[data-e2e=position-add]")).toBe(false)
  })

  it("lets a viewer open the positions but never add one", async () => {
    await mount(<PositionsSection {...section} canWrite={false} />)
    expect(has("[data-e2e=position-p-1] a")).toBe(true)
    expect(has("[data-e2e=position-add]")).toBe(false)
    expect(has("[data-e2e=position-import]")).toBe(false)
    await act(() =>
      render(<PositionsSection {...section} canWrite={false} positions={[]} />, root!)
    )
    expect(has("[data-e2e=position-add-empty]")).toBe(false)
  })
})

const editor: PositionEditorScreenProps = {
  group: { id: "g-1", name: "Home", canWrite: true },
  accountId: ACCOUNT,
  loading: false,
  notFound: false,
  position: null,
  value: newPositionValue("USD"),
  errors: NO_POSITION_ERRORS,
  saving: false,
  dirty: false,
}

/** The editor with its own state, as the page keeps it, so typing reaches `onSave`. */
function Typed(
  { start, onSaved, ...rest }: Partial<PositionEditorScreenProps> & {
    start: PositionEditorValue
    onSaved: (value: PositionEditorValue) => void
  },
) {
  const [value, setValue] = useState(start)
  return (
    <PositionEditorScreen
      {...editor}
      {...rest}
      value={value}
      onChange={(next) => setValue((current) => ({ ...current, ...next }))}
      onSave={() => onSaved(value)}
    />
  )
}

async function submit(): Promise<void> {
  await act(() => {
    find("form").dispatchEvent(
      new window.Event("submit", { bubbles: true, cancelable: true }) as unknown as Event,
    )
  })
}

describe("PositionEditorScreen", () => {
  it("creates a position from what was typed, upper-cased, with no exchange sent as null", async () => {
    const sent: unknown[] = []
    await mount(
      <Typed start={newPositionValue("USD")} onSaved={(v) => void sent.push(positionRequest(v))} />,
    )
    expect(text("[data-e2e=position-editor-title]")).toBe("New position")
    expect(has("[data-e2e=position-editor-menu]")).toBe(false)
    await typeInto("[data-e2e=position-ticker]", "vwrl")
    await typeInto("[data-e2e=position-quantity]", "12.50")
    await submit()
    expect(sent).toEqual([
      { ticker: "VWRL", exchange: null, quantity: "12.50", currency: "USD", averageCost: null },
    ])
  })

  it("sends the average cost typed in major units exactly, in a currency with no decimals", async () => {
    const sent: unknown[] = []
    await mount(
      <Typed
        start={{ ...newPositionValue("JPY"), ticker: "7203", quantity: "1" }}
        onSaved={(v) => void sent.push(positionRequest(v).averageCost)}
      />,
    )
    await typeInto("#position-cost", "2850")
    await submit()
    expect(sent).toEqual([2850])
  })

  it("sends the average cost exactly in a currency with three decimals", async () => {
    const sent: unknown[] = []
    await mount(
      <Typed
        start={{ ...newPositionValue("KWD"), ticker: "KFH", quantity: "1" }}
        onSaved={(v) => void sent.push(positionRequest(v).averageCost)}
      />,
    )
    await typeInto("#position-cost", "1.005")
    await submit()
    expect(sent).toEqual([1005])
  })

  /** Picks `code` in the currency field the way a person does, then saves; what was saved. */
  async function switchCurrency(
    from: string,
    averageCost: number | null,
    ...codes: string[]
  ): Promise<{ saved: PositionEditorValue; notice: string | null; invalid: string | null }> {
    const sent: PositionEditorValue[] = []
    await mount(
      <Typed
        start={{ ...newPositionValue(from), ticker: "VWRL", quantity: "1", averageCost }}
        onSaved={(v) => void sent.push(v)}
      />,
    )
    for (const code of codes) {
      await typeInto("#position-currency", code)
      await act(() => {
        find("#position-currency").dispatchEvent(
          new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }) as unknown as Event,
        )
      })
    }
    await submit()
    const notice = document.getElementById("position-cost-error")?.textContent ?? null
    return {
      saved: sent[0],
      notice: notice && notice.replace(/[⁨⁩]/g, ""),
      invalid: find("#position-cost").getAttribute("aria-invalid"),
    }
  }

  const rows: [string, number | null, string, number | null, boolean][] = [
    ["USD", 15_000, "JPY", 150, false],
    ["JPY", 150, "USD", 15_000, false],
    ["USD", 15_055, "JPY", null, true],
    ["USD", 15_000, "EUR", 15_000, false],
    ["USD", null, "JPY", null, false],
    ["USD", 15_000, "BHD", 150_000, false],
  ]
  for (const [from, cost, to, kept, cleared] of rows) {
    it(
      `switching ${from} to ${to} with cost ${cost} ${
        cleared ? "clears it and says so" : `keeps it as ${kept}`
      }`,
      async () => {
        const { saved, notice, invalid } = await switchCurrency(from, cost, to)
        expect(saved).toMatchObject({ currency: to, averageCost: kept })
        expect(notice !== null).toBe(cleared)
        expect(invalid === "true").toBe(cleared)
        if (cleared) expect(notice).toContain("does not fit JPY, so it was cleared")
      },
    )
  }

  it("restores 150.00 when the currency goes USD, JPY, USD", async () => {
    const { saved } = await switchCurrency("USD", 15_000, "JPY", "USD")
    expect(saved.averageCost).toBe(15_000)
  })

  it("drops the cleared message when the currency changes again", async () => {
    const { notice } = await switchCurrency("USD", 15_055, "JPY", "EUR")
    expect(notice).toBeNull()
  })

  it("drops the cleared message once a new cost is typed", async () => {
    await switchCurrency("USD", 15_055, "JPY")
    await typeInto("#position-cost", "150")
    expect(document.getElementById("position-cost-error")).toBeNull()
    expect(find("#position-cost").getAttribute("aria-invalid")).not.toBe("true")
  })

  it("names the ticker, never Edit, on a saved position's page, also for a viewer", async () => {
    const props = { ...editor, position: vwrl, value: positionValueOf(vwrl) }
    await mount(<PositionEditorScreen {...props} />)
    expect(text("[data-e2e=position-editor-title]")).toBe("VWRL")
    await act(() =>
      render(
        <PositionEditorScreen {...props} group={{ ...editor.group!, canWrite: false }} />,
        root!,
      )
    )
    expect(text("[data-e2e=position-editor-title]")).toBe("VWRL")
  })

  it("names the account on Back, and says the account is missing instead of a position", async () => {
    await mount(<PositionEditorScreen {...editor} accountName="Broker" />)
    expect(find("[data-e2e=page-back]").getAttribute("aria-label")).toBe("Broker")
    await act(() => render(<PositionEditorScreen {...editor} notFound accountMissing />, root!))
    expect(text("[data-e2e=position-not-found]")).toContain("Account not found")
    await act(() => render(<PositionEditorScreen {...editor} notFound />, root!))
    expect(text("[data-e2e=position-not-found]")).toContain("Position not found")
  })

  it("titles the not-found page with a noun, not Edit, and leads an unknown account to the list", async () => {
    await mount(<PositionEditorScreen {...editor} notFound accountMissing />)
    expect(text("h1")).toBe("Position")
    expect(find("[data-e2e=page-back]").getAttribute("href")).toBe(`/accounts`)
    expect(find("[data-e2e=page-back]").getAttribute("aria-label")).toBe("Back to accounts")
    expect(find("[data-e2e=position-not-found] a").getAttribute("href")).toBe(`/accounts`)
    expect(text("[data-e2e=position-not-found] a")).toBe("Back to accounts")
  })

  it("offers Save on a saved position only once a field changed", async () => {
    const props = { ...editor, position: vwrl, value: positionValueOf(vwrl) }
    await mount(<PositionEditorScreen {...props} />)
    expect(text("[data-e2e=position-editor-title]")).toBe("VWRL")
    expect(has("[data-e2e=position-save]")).toBe(false)
    await act(() => render(<PositionEditorScreen {...props} dirty />, root!))
    expect(text("[data-e2e=position-save]")).toBe("Save")
  })

  it("deletes a position only after the person confirms", async () => {
    const deleted: true[] = []
    await mount(
      <PositionEditorScreen
        {...editor}
        position={vwrl}
        value={positionValueOf(vwrl)}
        onDelete={() => void deleted.push(true)}
      />,
    )
    await click("[data-e2e=position-editor-menu]")
    await click("[data-e2e=position-delete]")
    expect(text("[data-e2e=position-delete-dialog]")).toContain("Delete VWRL?")
    expect(deleted).toEqual([])
    await click("[data-e2e=position-delete-cancel]")
    expect(has("[data-e2e=position-delete-dialog]")).toBe(false)
    await click("[data-e2e=position-editor-menu]")
    await click("[data-e2e=position-delete]")
    await click("[data-e2e=position-delete-confirm]")
    expect(deleted).toEqual([true])
  })

  it("shows a refused field under that field and a refusal of the whole above the buttons", async () => {
    await mount(
      <PositionEditorScreen
        {...editor}
        errors={{
          ...NO_POSITION_ERRORS,
          quantity: "PositionMessages.save",
          form: "PositionMessages.conflict",
        }}
      />,
    )
    expect(text("[data-e2e=position-editor]")).toContain("The position could not be saved")
    expect(text("[role=alert]")).toContain("Someone else changed this position")
  })

  it("shows a viewer the fields read-only, with no Save and no menu", async () => {
    await mount(
      <PositionEditorScreen
        {...editor}
        group={{ id: "g-1", name: "Home", canWrite: false }}
        position={vwrl}
        value={positionValueOf(vwrl)}
      />,
    )
    expect(has("[data-e2e=positions-read-only]")).toBe(true)
    expect(find<HTMLInputElement>("[data-e2e=position-ticker]").value).toBe("VWRL")
    expect(find("[data-e2e=position-editor]").closest("fieldset")?.disabled).toBe(true)
    expect(has("[data-e2e=position-save]")).toBe(false)
    expect(has("[data-e2e=position-editor-menu]")).toBe(false)
  })

  it("says the position is not found", async () => {
    await mount(<PositionEditorScreen {...editor} notFound />)
    expect(has("[data-e2e=position-not-found]")).toBe(true)
    expect(has("form")).toBe(false)
  })
})
