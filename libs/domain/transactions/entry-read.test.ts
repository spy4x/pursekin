import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { uuidV7 } from "@spy4x/platform/universal/uuid"
import { ClipError } from "./clip.ts"
import { parseEntryReadRequest } from "./entry-read.ts"

const valid = { groupId: uuidV7(), text: `coffee 4.50`, today: `2026-03-01`, currency: `USD` }

/** The field names a refused payload is told about. */
function refusedFields(payload: unknown): string[] {
  try {
    parseEntryReadRequest(payload)
  } catch (error) {
    if (error instanceof ClipError && error.code === `INVALID_REQUEST`) {
      return Object.keys(error.fields ?? {})
    }
    throw error
  }
  throw new Error(`the payload was accepted`)
}

describe(`parseEntryReadRequest`, () => {
  it(`takes a payload with or without a currency`, () => {
    expect(parseEntryReadRequest(valid)).toEqual(valid)
    const { currency: _, ...bare } = valid
    expect(parseEntryReadRequest(bare)).toEqual(bare)
  })

  it(`takes a text of 2 000 characters and refuses one of 2 001`, () => {
    const text = `a`.repeat(2_000)
    expect(parseEntryReadRequest({ ...valid, text }).text).toBe(text)
    expect(refusedFields({ ...valid, text: `${text}a` })).toEqual([`text`])
  })

  it(`refuses a day the calendar lacks, a bad or coin currency and a bad group id`, () => {
    expect(refusedFields({ ...valid, today: `2026-02-30` })).toEqual([`today`])
    expect(refusedFields({ ...valid, currency: `ZZZ` })).toEqual([`currency`])
    expect(refusedFields({ ...valid, currency: `BTC` })).toEqual([`currency`])
    expect(refusedFields({ ...valid, groupId: `nope` })).toEqual([`groupId`])
  })

  it(`refuses an extra key and a missing one`, () => {
    expect(refusedFields({ ...valid, accountId: uuidV7() })).toEqual([`accountId`])
    for (const key of [`groupId`, `text`, `today`] as const) {
      const { [key]: _, ...rest } = valid
      expect(refusedFields(rest)).toEqual([key])
    }
  })
})
