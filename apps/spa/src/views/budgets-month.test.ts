/**
 * Opened cold, the Budgets screen reads a month before the household's time zone is known; once it
 * is, the screen moves to the household's current month unless the person already chose another.
 */
import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { offersMove, zonedMonth } from "./budgets-month.ts"

describe(`offersMove`, () => {
  const editable = {
    canWrite: true,
    envelopes: true,
    month: `2026-12`,
    thisMonth: `2026-12`,
    saved: false,
    online: true,
  }

  it(`offers Move money to an editor online in the current envelopes month`, () => {
    expect(offersMove(editable)).toBe(true)
  })

  it(`offers no Move money in a past or a future month`, () => {
    expect(offersMove({ ...editable, month: `2026-11` })).toBe(false)
    expect(offersMove({ ...editable, month: `2027-01` })).toBe(false)
  })

  it(`offers no Move money to a viewer, offline, in a limits month or on the saved copy`, () => {
    expect(offersMove({ ...editable, canWrite: false })).toBe(false)
    expect(offersMove({ ...editable, online: false })).toBe(false)
    expect(offersMove({ ...editable, envelopes: false })).toBe(false)
    expect(offersMove({ ...editable, saved: true })).toBe(false)
  })
})

describe(`zonedMonth`, () => {
  it(`moves to the household's month when the screen still shows the month read before it (#619)`, () => {
    expect(zonedMonth(`2026-12`, `2026-12`, `2027-01`)).toBe(`2027-01`)
  })

  it(`stays when the person stepped to another month meanwhile`, () => {
    expect(zonedMonth(`2026-12`, `2026-11`, `2027-01`)).toBeNull()
  })

  it(`stays when the household's month is the month already read`, () => {
    expect(zonedMonth(`2026-12`, `2026-12`, `2026-12`)).toBeNull()
  })

  it(`stays when the first read did not guess the month: a link named it or the zone was known`, () => {
    expect(zonedMonth(null, `2026-12`, `2027-01`)).toBeNull()
  })
})
