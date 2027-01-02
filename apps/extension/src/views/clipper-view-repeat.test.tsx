/** The popup on a subscription's page: the repeat switch, what Save sends and what it says. */
import { expect } from "@std/expect"
import { afterEach, beforeEach, describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import { act } from "preact/test-utils"
import { fakes, GROUP, network, type Sent } from "./clipper-view.fakes.ts"
import {
  CONNECTION,
  find,
  popup,
  press,
  SERVER,
  settle,
  shown,
  type,
  window,
} from "./clipper-view.harness.tsx"
import type { Kept } from "../browser.ts"

/** The calls that add something: entries and repeating entries. */
const added = (sent: Sent[]) =>
  sent.filter((call) => call.path === "/entries" || call.path === "/recurring-rules")
const repeatSwitch = () => find(`#clipper-repeat`)

describe("ClipperView on a subscription's page", () => {
  const kept = (): Kept => ({ connection: CONNECTION, categoryId: "food" })

  // The fake page's date must stay recent, whenever these tests run.
  let clock: FakeTime
  beforeEach(() => {
    clock = new FakeTime(Date.parse(`2026-12-20T10:30Z`), { advanceRate: 1 })
  })
  afterEach(() => clock.restore())

  it(`compares the page date with the household day in the repeat preview`, async () => {
    for (const timeZone of [`Pacific/Pago_Pago`, `Pacific/Kiritimati`]) {
      fakes(kept(), { timeZone, draft: { repeat: `month` } })
      await popup()
      expect(shown(`clipper-repeat`)).toContain(`starting December 20, 2026.`)
      expect(shown(`clipper-repeat`)?.includes(`since then`)).toBe(
        timeZone === `Pacific/Kiritimati`,
      )
    }
  })

  async function choose(id: string) {
    const account = find<HTMLSelectElement>(`#transaction-account`)
    account.value = id
    const { Event } = account.ownerDocument.defaultView!
    await act(() => void account.dispatchEvent(new Event(`change`, { bubbles: true })))
  }

  it(`follows the account when the page has no currency`, async () => {
    const { sent } = fakes(kept(), { draft: { currency: undefined } })
    await popup()
    await choose(`euro`)
    await press(`transaction-save`)
    expect(added(sent)).toMatchObject([{ body: { accountId: `euro`, currency: `EUR` } }])
  })

  it(`keeps the person's currency edit over the page and the next account`, async () => {
    const { sent } = fakes(kept())
    await popup()
    await choose(`euro`)
    await type(`#transaction-currency`, `EUR`)
    await act(() => find(`[role=option]`).click())
    await choose(`card`)
    await type(`#transaction-account-amount`, `13`)
    await press(`transaction-save`)
    expect(added(sent)[0].body).toMatchObject({ accountId: `card`, currency: `EUR` })
  })

  it(`keeps a page price across account switches and discards old conversions`, async () => {
    const { sent } = fakes(kept(), { draft: { repeat: `month` } })
    await popup()
    await choose(`euro`)
    expect(shown(`transaction-account-amount-field`)).toContain(`EUR`)
    await type(`#transaction-account-amount`, `11`)
    await choose(`card`)
    expect(shown(`transaction-account-amount-field`)).toBeNull()
    await choose(`euro`)
    expect(find<HTMLInputElement>(`#transaction-account-amount`).value).toBe(``)
    await press(`transaction-save`)
    expect(added(sent)).toEqual([])
    await type(`#transaction-account-amount`, `10`)
    await press(`transaction-save`)
    expect(added(sent)[0].body).toMatchObject({
      accountId: `euro`,
      amount: 1250,
      currency: `USD`,
      accountAmount: 1000,
    })
  })

  it("offers the page's monthly repeat switched on, and says when it starts", async () => {
    fakes(kept(), { draft: { repeat: "month" } })

    await popup()

    expect(repeatSwitch().getAttribute("aria-checked")).toBe("true")
    expect(shown("clipper-repeat")).toContain("Repeat monthly")
    expect(shown("clipper-repeat")).toContain("Monthly on day 20, starting December 20, 2026.")
  })

  it("adds one repeating entry on a double press, and no entry", async () => {
    const { sent } = fakes(kept(), { draft: { repeat: "month" } })
    await popup()

    await act(() => {
      find(`[data-e2e="transaction-save"]`).click()
      find(`[data-e2e="transaction-save"]`).click()
    })
    await settle()

    expect(added(sent).map((call) => call.path)).toEqual(["/recurring-rules"])
    expect(added(sent)[0].body).toMatchObject({
      accountId: "card",
      categoryId: "food",
      kind: 1,
      amount: 1250,
      currency: "USD",
      memo: "Bookshop",
      rrule: "FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=20",
      startDate: "2026-12-20",
    })
    expect(shown("clipper-saved")).toContain("The repeating transaction was added")
    expect(find(`[data-e2e="clipper-open"]`).getAttribute("href")).toBe(
      `${SERVER}/recurring?group=${GROUP}`,
    )
  })

  it("adds one entry with the switch off, and says nothing of a repeat", async () => {
    const { sent } = fakes(kept(), { draft: { repeat: "month" } })
    await popup()

    await act(() => repeatSwitch().click())
    expect(repeatSwitch().getAttribute("aria-checked")).toBe("false")
    expect(shown("clipper-repeat")).toBe("Repeat monthly")
    await press("transaction-save")

    expect(added(sent).map((call) => call.path)).toEqual(["/entries"])
    expect(shown("clipper-saved")).toContain("The entry was added")
  })

  it("follows the form's date, and stays readable with the amount empty", async () => {
    fakes({ connection: CONNECTION }, { draft: { repeat: "month", total: undefined } })
    await popup()
    const date = find<HTMLInputElement>(`[data-e2e="transaction-date"]`)

    date.value = "2099-01-31"
    await act(() =>
      void date.dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event)
    )

    expect(shown("clipper-repeat")).toContain("starting January 31, 2099.")
    expect(shown("clipper-repeat")).not.toContain("since then")
  })

  it("shows no switch on a page without a repeat, or with the AI off", async () => {
    fakes(kept())
    await popup()
    expect(shown("clipper-repeat")).toBeNull()

    fakes(kept(), { ai: "AI_OFF", draft: { repeat: "month" } })
    await popup()
    expect(shown("clipper-repeat")).toBeNull()
  })

  it("keeps the form after a plan refusal, and then adds one entry with the switch off", async () => {
    const server: Parameters<typeof fakes>[1] = {
      draft: { repeat: "month" },
      refuseSave: [402, "PLAN_LIMIT_REACHED"],
    }
    const { sent } = fakes(kept(), server)
    await popup()
    await press("transaction-save")
    expect(find("form").textContent).toContain("reached its plan's limit")
    expect(find("form").textContent).toContain("Switch off the repeat to add it once.")
    expect(find<HTMLInputElement>(`#transaction-amount`).value).toContain("12.50")
    delete server.refuseSave

    await act(() => repeatSwitch().click())
    await press("transaction-save")

    expect(added(sent).map((call) => call.path)).toEqual(["/recurring-rules", "/entries"])
    expect(shown("clipper-saved")).toContain("The entry was added")
  })

  it("does not mention the repeat when a single entry hits the plan limit", async () => {
    fakes(kept(), { refuseSave: [402, "PLAN_LIMIT_REACHED"] })
    await popup()
    await type("#transaction-amount", "12.50")
    await press("transaction-save")

    expect(find("form").textContent).toContain("reached its plan's limit")
    expect(find("form").textContent).not.toContain("Switch off the repeat")
  })

  it("badges a refused repeating draft and tells you to switch off repeat", async () => {
    const server: Parameters<typeof fakes>[1] = {
      draft: { repeat: "month" },
      refuseSave: [402, "PLAN_LIMIT_REACHED"],
    }
    fakes(kept(), server)
    await popup()
    network.online = false
    await press("transaction-save")
    network.online = true
    delete server.draft
    await popup()

    expect(shown("clipper-not-added")).toContain("1 repeating transaction wasn't added")
    expect(shown("clipper-refused")).toContain("Repeating")
    expect(shown("clipper-refused")).toContain("Switch off the repeat to add it once.")
  })

  it("uses entries wording in the summary when refused drafts are mixed", async () => {
    const server: Parameters<typeof fakes>[1] = {
      draft: { repeat: "month" },
      refuseSave: [404, "ACCOUNT_NOT_FOUND"],
    }
    fakes(kept(), server)
    await popup()
    network.online = false
    await press("transaction-save")
    delete server.draft
    await popup()
    await type("#transaction-amount", "5")
    await press("transaction-save")
    network.online = true
    await popup()

    expect(shown("clipper-not-added")).toContain("2 entries weren't added")
    const rows = document.querySelectorAll(`[data-e2e="clipper-refused"] li`)
    expect(rows.length).toBe(2)
    expect([...rows].filter((row) => row.textContent?.includes("Repeating")).length).toBe(1)
  })

  it("stops asking for the total once it is typed, while the split is still unfinished", async () => {
    const { sent } = fakes(kept())
    await popup()
    await type("#transaction-amount", "")
    await press("transaction-split")
    await press("transaction-save")
    const total = () => shown("transaction-amount-field")
    expect(total()).toContain("Type an amount.")
    expect(document.activeElement?.id).toBe("transaction-amount")

    await type("#transaction-amount", "10")
    expect(total()).not.toContain("Type an amount.")
    await press("transaction-save")
    expect(total()).not.toContain("Type an amount.")
    expect(document.activeElement?.id).toBe("transaction-part-amount-0")
    expect(added(sent)).toEqual([])
  })

  it("moves to the split it cannot repeat, and to the leap day it cannot start on", async () => {
    fakes(kept(), { draft: { repeat: "year", date: "2028-02-29" } })
    await popup()
    await press("transaction-save")
    expect(find("form").textContent).toContain("can't start on 29 February")
    expect(document.activeElement?.id).toBe("transaction-date")
    await act(() => repeatSwitch().click())
    expect(find("form").textContent).not.toContain("can't start on 29 February")
    await act(() => repeatSwitch().click())

    await press("transaction-split")
    const other = find<HTMLSelectElement>(`#transaction-part-category-1`)
    other.value = "home"
    await act(() =>
      void other.dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event)
    )
    await type(`#transaction-part-amount-0`, "10")
    await type(`#transaction-part-amount-1`, "2.50")
    await press("transaction-save")

    expect(shown("transaction-parts")).toContain("A repeating transaction can't be split")
    expect(document.activeElement?.id).toBe("transaction-parts-error")

    await act(() => repeatSwitch().click())
    expect(shown("transaction-parts")).not.toContain("can't be split")
  })

  it("says a rule kept offline was added as a repeating one once it is sent", async () => {
    const { sent } = fakes(kept(), { draft: { repeat: "week" } })
    await popup()
    network.online = false
    await press("transaction-save")
    expect(shown("clipper-kept")).not.toBeNull()

    network.online = true
    await act(() => void globalThis.dispatchEvent(new Event("online")))
    await settle()

    expect(added(sent).map((call) => call.path)).toEqual(["/recurring-rules"])
    expect(shown("clipper-saved")).toContain("The repeating transaction was added")
  })

  it("reopens a refused rule with its switch, on a page with no repeat", async () => {
    const server: Parameters<typeof fakes>[1] = {
      draft: { repeat: "month" },
      refuseSave: [404, "ACCOUNT_NOT_FOUND"],
    }
    fakes(kept(), server)
    await popup()
    network.online = false
    await press("transaction-save")
    network.online = true
    delete server.draft
    await popup()
    expect(shown("clipper-repeat")).toBeNull()

    await press("clipper-draft-edit")

    expect(repeatSwitch().getAttribute("aria-checked")).toBe("true")
  })

  const TOO_OLD = `Choose a start date no more than 365 days ago.`
  const oldRepeat = { draft: { repeat: `month`, date: `2020-01-15` } } as const
  const form = () => document.querySelector(`form`)?.textContent ?? ``

  it(`explains a too-old start under the date, and adds one entry with the switch off`, async () => {
    const { sent } = fakes(kept(), oldRepeat)
    await popup()
    await press(`transaction-save`)

    expect(form()).toContain(TOO_OLD)
    expect(document.activeElement?.id).toBe(`transaction-date`)
    expect(added(sent)).toEqual([])
    expect(shown(`clipper-kept`)).toBeNull()

    await act(() => repeatSwitch().click())
    expect(form()).not.toContain(TOO_OLD)
    await press(`transaction-save`)

    expect(added(sent)).toMatchObject([{ path: `/entries`, body: { date: `2020-01-15` } }])
  })

  it(`adds the rule once a too-old start date is corrected`, async () => {
    const { sent } = fakes(kept(), oldRepeat)
    await popup()
    await press(`transaction-save`)
    expect(form()).toContain(TOO_OLD)

    const date = find<HTMLInputElement>(`#transaction-date`)
    date.value = `2026-12-01`
    await act(() =>
      void date.dispatchEvent(new window.Event(`change`, { bubbles: true }) as unknown as Event)
    )
    await press(`transaction-save`)

    expect(added(sent)).toMatchObject([
      { path: `/recurring-rules`, body: { startDate: `2026-12-01` } },
    ])
  })

  // At noon UTC it is 20 December in Pago Pago and already 21 December in Kiritimati.
  for (
    const [timeZone, accepted] of [[`Pacific/Pago_Pago`, true], [
      `Pacific/Kiritimati`,
      false,
    ]] as const
  ) {
    it(`counts the 365 days from the household's day in ${timeZone}`, async () => {
      clock.now = Date.parse(`2026-12-20T12:00Z`)
      const draft = { repeat: `month`, date: `2025-12-20` } as const
      const { sent } = fakes(kept(), { timeZone, draft })
      await popup()
      await press(`transaction-save`)

      expect(added(sent).length).toBe(accepted ? 1 : 0)
      if (!accepted) expect(form()).toContain(TOO_OLD)
    })
  }

  it(`counts the 365 days from the day of Save, not the day the popup opened`, async () => {
    const draft = { repeat: `month`, date: `2025-12-20` } as const
    const { sent } = fakes(kept(), { timeZone: `UTC`, draft })
    await popup()
    clock.now = Date.parse(`2026-12-21T10:30Z`)
    await press(`transaction-save`)

    expect(form()).toContain(TOO_OLD)
    expect(added(sent)).toEqual([])
  })

  it(`refuses a too-old repeat in the form offline, and keeps nothing to send`, async () => {
    const { sent } = fakes(kept(), oldRepeat)
    await popup()
    network.online = false
    await press(`transaction-save`)

    expect(form()).toContain(TOO_OLD)
    expect(shown(`clipper-kept`)).toBeNull()

    network.online = true
    await popup()
    expect(added(sent)).toEqual([])
    expect(shown(`clipper-not-added`)).toBeNull()
  })

  it(`explains the start date of a refused rule reopened after it became too old`, async () => {
    const server: Parameters<typeof fakes>[1] = {
      timeZone: `UTC`,
      draft: { repeat: `month`, date: `2025-12-20` },
      refuseSave: [404, `ACCOUNT_NOT_FOUND`],
    }
    const { sent } = fakes(kept(), server)
    await popup()
    network.online = false
    await press(`transaction-save`)
    network.online = true
    delete server.draft
    await popup()
    delete server.refuseSave
    await press(`clipper-draft-edit`)
    clock.now = Date.parse(`2026-12-21T10:30Z`)
    const before = added(sent).length
    await press(`transaction-save`)

    expect(form()).toContain(TOO_OLD)
    expect(added(sent).length).toBe(before)
  })
})
