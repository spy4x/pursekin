/**
 * The popup's flow without a connection: kept lists, offline drafts, retry on reconnect, and
 * storage failures.
 */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { FakeTime } from "@std/testing/time"
import { deviceFormat } from "@spy4x/time/format"
import { todayInTz } from "@spy4x/time/tz"
import { CategoryKind } from "@domain/categories"
import { render } from "preact"
import { act } from "preact/test-utils"
import { fakes, network, type Sent } from "./clipper-view.fakes.ts"
import {
  type Area,
  CONNECTION,
  find,
  openOffline,
  popup,
  press,
  root,
  saveOffline,
  settle,
  shown,
  store,
} from "./clipper-view.harness.tsx"
import type { Kept } from "../browser.ts"

const saves = (sent: Sent[]) => sent.filter((call) => call.path === `/entries`)

describe(`ClipperView without a connection`, () => {
  it(`refreshes a legacy connection's household day and keeps it offline`, async () => {
    using _clock = new FakeTime(Date.parse(`2026-12-20T10:30Z`), { advanceRate: 1 })
    const { server, groupId } = CONNECTION
    const kept: Kept = {
      connection: CONNECTION,
      lists: { server, groupId, accounts: [], categories: [] },
    }
    const date = () => find<HTMLInputElement>(`#transaction-date`).value
    fakes(kept)
    network.online = false
    await popup()
    expect(date()).toBe(todayInTz(deviceFormat().timeZone))

    for (
      const [timeZone, day] of [
        [`Pacific/Pago_Pago`, `2026-12-19`],
        [`Pacific/Kiritimati`, `2026-12-21`],
      ]
    ) {
      network.online = true
      fakes(kept, { timeZone, draft: { date: null } })
      await popup()
      expect(date()).toBe(day)
      network.online = false
      await popup()
      expect(date()).toBe(day)
    }
  })

  it(`offers a blank entry from the kept lists without reading the page`, async () => {
    const { pageReads } = fakes({ connection: CONNECTION })
    await popup()
    network.online = false

    await popup()

    expect(pageReads).toEqual([7])
    expect(find(`[data-e2e="clipper-notice"]`).textContent).toContain(`No connection`)
    expect(find<HTMLInputElement>(`#transaction-amount`).value).toBe(``)
  })

  it(`blocks a reopened expense whose category now belongs to income before queueing`, async () => {
    await openOffline()
    await saveOffline(`5`)
    network.online = true
    const { sent } = fakes({ connection: CONNECTION }, {
      foodKind: CategoryKind.INCOME,
      refuseSave: [404, `CATEGORY_NOT_FOUND`],
    })
    await popup()
    await press(`clipper-draft-edit`)
    expect(find<HTMLInputElement>(`#transaction-amount`).value).toContain(`5`)
    network.online = false
    await press(`transaction-save`)
    expect(document.activeElement?.id).toBe(`transaction-category`)
    expect((await store.readOutbox()).map((draft) => draft.status)).toEqual([`conflict`])
    expect(saves(sent).length).toBe(1)
  })

  it(`opens the live form when the lists cannot be stored`, async () => {
    fakes({ connection: CONNECTION })
    const { storage } = (globalThis as unknown as { chrome: { storage: { local: Area } } }).chrome
    storage.local.set = () => Promise.reject(new Error(`quota`))

    await popup()

    expect(shown(`clipper-notice`)).toContain(`Filled in from this page`)
  })

  it(`says it cannot reach the server when no lists were kept`, async () => {
    fakes({ connection: CONNECTION })
    network.online = false

    await popup()

    expect(shown(`clipper-problem`)).not.toBeNull()
  })

  it(`shows a connection refusal, not the kept lists' form`, async () => {
    const kept: Kept = { connection: CONNECTION }
    fakes(kept, { ai: `AI_OFF` })
    await popup()
    fakes(kept, { refuse: `TOKEN_INVALID` })

    await popup()

    expect(shown(`clipper-problem`)).not.toBeNull()
    expect(shown(`transaction-save`)).toBeNull()
  })

  it(`sends what waits on Retry`, async () => {
    const kept: Kept = { connection: CONNECTION, categoryId: `food` }
    await openOffline(kept)
    await saveOffline(`5`)
    const server: Parameters<typeof fakes>[1] = {
      refuse: `RATE_LIMITED`,
      refuseSave: [429, `RATE_LIMITED`],
    }
    const { sent } = fakes(kept, server)
    network.online = true
    await popup()
    expect(shown(`clipper-waiting`)).toBe(`1 entry waiting to be sent`)
    delete server.refuse
    delete server.refuseSave

    await press(`clipper-retry`)

    expect(saves(sent).length).toBe(2)
    expect(shown(`clipper-waiting`)).toBeNull()
  })

  it(`keeps a saved draft, counts it, and says saved once the connection is back`, async () => {
    const { sent } = await openOffline()

    await saveOffline(`5`)

    expect(shown(`clipper-kept`)).not.toBeNull()
    expect(shown(`clipper-waiting`)).toBe(`1 entry waiting to be sent`)
    network.online = true
    await act(() => void globalThis.dispatchEvent(new Event(`online`)))
    await settle()

    expect(shown(`clipper-saved`)).not.toBeNull()
    expect(shown(`clipper-waiting`)).toBeNull()
    expect(saves(sent).length).toBe(1)
  })

  it(`sends a waiting draft when the popup is opened again`, async () => {
    const { sent } = await openOffline()
    await saveOffline(`5`)
    await popup()
    await saveOffline(`6`)
    expect(shown(`clipper-waiting`)).toBe(`2 entries waiting to be sent`)
    network.online = true

    await popup()

    expect(saves(sent).map((call) => call.body?.amount)).toEqual([500, 600])
    expect(shown(`clipper-waiting`)).toBeNull()
  })

  it(`stops listening for the connection once closed`, async () => {
    const { sent } = await openOffline()
    await saveOffline(`5`)
    await act(() => render(null, root!))
    network.online = true

    globalThis.dispatchEvent(new Event(`online`))
    await settle()

    expect(saves(sent)).toEqual([])
  })

  it(`says the entry is not saved, never kept, when the device's storage fails`, async () => {
    store.putEntry = () => Promise.reject(new Error(`full`))
    await openOffline()

    await saveOffline(`5`)

    expect(shown(`clipper-kept`)).toBeNull()
    expect(document.body.textContent).toContain(`couldn't be saved on this device`)
  })
})
