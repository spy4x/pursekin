import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { GroupRole } from "@domain/groups"
import {
  assertCanReadPositions,
  assertCanWritePositions,
  assertPositionRoom,
  lastTradingDay,
  normalizeQuantity,
  parsePositionExportEntry,
  parsePositionRequest,
  POSITION_COST_MAX,
  POSITION_MAX_PER_ACCOUNT,
  positionCreatePayloadSchema,
  PositionError,
  positionExportProblems,
  positionReferenceProblems,
  positionUpdatePayloadSchema,
  positionValue,
} from "./+lib.ts"

const groupId = "0193a6a0-0000-7000-8000-000000000001"
const id = "0193a6a0-0000-7000-8000-000000000002"
const accountId = "0193a6a0-0000-7000-8000-000000000003"
const create = { groupId, id, accountId, ticker: "VWRL", quantity: "12.5", currency: "USD" }
const update = {
  groupId,
  id,
  ticker: "VWRL",
  exchange: null,
  quantity: "12.5",
  currency: "USD",
  averageCost: null,
  version: 1,
}

/** The refusal `parsePositionRequest` throws for `payload`, or `null` when it parses. */
function refuseCreate(payload: Record<string, unknown>): PositionError | null {
  try {
    parsePositionRequest(positionCreatePayloadSchema, payload)
    return null
  } catch (error) {
    if (error instanceof PositionError) return error
    throw error
  }
}

describe("a position's quantity", () => {
  it("is refused unless it is a decimal string above zero with 12 integer and 8 fraction digits", () => {
    for (
      const quantity of [
        "0",
        "0.0",
        "0.00000000",
        "-1",
        "+1",
        "1e3",
        "1.123456789",
        "1234567890123",
        "1.",
        ".5",
        "01",
        "1,5",
        " 1",
        "",
        1.5,
        1,
      ]
    ) {
      const refusal = refuseCreate({ ...create, quantity })
      expect(refusal?.code, `quantity ${JSON.stringify(quantity)}`).toBe("INVALID_REQUEST")
      expect(refusal?.fields).toHaveProperty("quantity")
    }
  })

  it("keeps eight fraction digits and twelve integer digits exactly, as text", () => {
    for (const quantity of ["0.00000001", "999999999999.99999999", "123456789012", "0.5"]) {
      expect(parsePositionRequest(positionCreatePayloadSchema, { ...create, quantity }).quantity)
        .toBe(quantity)
    }
  })

  it("is answered without trailing zeros, the way a retried create compares it", () => {
    expect(normalizeQuantity("12.50000000")).toBe("12.5")
    expect(normalizeQuantity("3.00000000")).toBe("3")
    expect(normalizeQuantity("100")).toBe("100")
    expect(normalizeQuantity("100.00")).toBe("100")
    expect(normalizeQuantity("0.10")).toBe("0.1")
    expect(parsePositionRequest(positionCreatePayloadSchema, { ...create, quantity: "2.50" }))
      .toMatchObject({ quantity: "2.5" })
  })
})

describe("parsing a position request", () => {
  it("leaves exchange and average cost out when the create names none", () => {
    expect(parsePositionRequest(positionCreatePayloadSchema, create)).toEqual(create)
    expect(
      parsePositionRequest(positionCreatePayloadSchema, {
        ...create,
        exchange: null,
        averageCost: null,
      }),
    ).toMatchObject({ exchange: null, averageCost: null })
  })

  it("takes an upper-case ticker of 1 to 16 characters and refuses any other", () => {
    for (const ticker of ["V", "BRK.B", "0700.HK", "BTC-USD", "A".repeat(16)]) {
      expect(refuseCreate({ ...create, ticker })).toBeNull()
    }
    for (const ticker of ["", "vwrl", ".A", "-A", "A B", "A".repeat(17), 5]) {
      expect(refuseCreate({ ...create, ticker })?.fields).toHaveProperty("ticker")
    }
  })

  it("takes an upper-case exchange of 1 to 32 characters and refuses any other", () => {
    for (const exchange of ["NASDAQ", "NYSE ARCA", "LSE", "A".repeat(32)]) {
      expect(refuseCreate({ ...create, exchange })).toBeNull()
    }
    for (const exchange of ["", "Nasdaq", " NYSE", "A".repeat(33), 5]) {
      expect(refuseCreate({ ...create, exchange })?.fields).toHaveProperty("exchange")
    }
  })

  it("refuses a currency ISO 4217 does not list, in lower case or a coin", () => {
    for (const currency of ["usd", "XXQ", "US", "BTC", ""]) {
      expect(refuseCreate({ ...create, currency })?.fields).toHaveProperty("currency")
    }
    expect(refuseCreate({ ...create, currency: "JPY" })).toBeNull()
  })

  it("takes an average cost from zero to the exact JSON maximum and refuses the rest", () => {
    for (const averageCost of [0, 9840, POSITION_COST_MAX]) {
      expect(refuseCreate({ ...create, averageCost })).toBeNull()
    }
    for (const averageCost of [-1, 1.5, POSITION_COST_MAX + 1, "98.4"]) {
      expect(refuseCreate({ ...create, averageCost })?.fields).toHaveProperty("averageCost")
    }
  })

  it("makes an update name every field, so a missing one never clears another", () => {
    expect(parsePositionRequest(positionUpdatePayloadSchema, update)).toEqual(update)
    const { exchange: _exchange, ...noExchange } = update
    expect(() => parsePositionRequest(positionUpdatePayloadSchema, noExchange)).toThrow("exchange")
  })

  it("refuses a field the schema does not know and an account id that is no UUID", () => {
    expect(refuseCreate({ ...create, kind: 1 })?.code).toBe("INVALID_REQUEST")
    expect(refuseCreate({ ...create, accountId: "x" })?.fields).toHaveProperty("accountId")
  })
})

describe("who may read and write positions", () => {
  it("lets every member read and tells a stranger the household does not exist", () => {
    for (const role of [GroupRole.VIEWER, GroupRole.EDITOR, GroupRole.OWNER]) {
      expect(() => assertCanReadPositions(role)).not.toThrow()
    }
    expect(() => assertCanReadPositions(null)).toThrow("Group not found")
  })

  it("lets an editor or above write and refuses a viewer", () => {
    for (const role of [GroupRole.EDITOR, GroupRole.OWNER]) {
      expect(() => assertCanWritePositions(role)).not.toThrow()
    }
    expect(() => assertCanWritePositions(GroupRole.VIEWER)).toThrow("Only an editor")
    expect(() => assertCanWritePositions(null)).toThrow("Group not found")
  })

  it("lets an account reach the cap and refuses the position past it", () => {
    expect(() => assertPositionRoom(POSITION_MAX_PER_ACCOUNT)).not.toThrow()
    expect(() => assertPositionRoom(POSITION_MAX_PER_ACCOUNT + 1)).toThrow(PositionError)
  })
})

describe("a position's value from its stored price", () => {
  const price = (price: string, currency = "USD") => ({ price, currency, date: "2026-12-18" })

  it("says there is no price yet instead of a value of 0", () => {
    expect(positionValue("12.5", null)).toEqual({ priced: false, reason: "no-price" })
  })

  it("values whole units in the price currency's smallest unit, with the price's date", () => {
    expect(positionValue("3", price("98.40"))).toEqual({
      priced: true,
      value: 29_520,
      currency: "USD",
      date: "2026-12-18",
    })
  })

  it("rounds a fractional quantity times a fractional price once, a half cent away from zero", () => {
    // 1.5 × 0.03 = 0.045 USD: 4.5 cents, so 5.
    expect(positionValue("1.5", price("0.03"))).toMatchObject({ priced: true, value: 5 })
    // 0.00000001 × 1,234,567.89 = 0.0123456789 USD: 1.23 cents, so 1.
    expect(positionValue("0.00000001", price("1234567.89"))).toMatchObject({ value: 1 })
  })

  it("uses the price currency's own decimals: none for the yen, three for the dinar", () => {
    // 3 × 1,234.5 = 3,703.5 yen, so 3,704.
    expect(positionValue("3", price("1234.5", "JPY"))).toMatchObject({
      value: 3_704,
      currency: "JPY",
    })
    // 2 × 1.2345 = 2.469 dinars: 2,469 fils.
    expect(positionValue("2", price("1.2345", "KWD"))).toMatchObject({
      value: 2_469,
      currency: "KWD",
    })
  })

  it("answers too-large, never a rounded number, for a quantity or a value past the safe range", () => {
    // 90,071,993 units is past Number.MAX_SAFE_INTEGER once scaled to 8 decimals.
    expect(positionValue("90071993", price("1"))).toEqual({ priced: false, reason: "too-large" })
    expect(positionValue("90071992", price("1"))).toMatchObject({
      priced: true,
      value: 9_007_199_200,
    })
    expect(positionValue("1000", price("99999999999999"))).toEqual({
      priced: false,
      reason: "too-large",
    })
  })
})

describe("lastTradingDay", () => {
  const cases: [string, string, string][] = [
    [`Monday`, `2026-12-21`, `2026-12-18`],
    [`Tuesday`, `2026-12-22`, `2026-12-21`],
    [`Wednesday`, `2026-12-23`, `2026-12-22`],
    [`Thursday`, `2026-12-24`, `2026-12-23`],
    [`Friday`, `2026-12-25`, `2026-12-24`],
    [`Saturday`, `2026-12-19`, `2026-12-18`],
    [`Sunday`, `2026-12-20`, `2026-12-18`],
    [`a Friday over a year end`, `2027-01-01`, `2026-12-31`],
    [`a Monday over a year end`, `2027-01-04`, `2027-01-01`],
    [`a Monday over a month end`, `2027-03-01`, `2027-02-26`],
  ]
  for (const [name, today, expected] of cases) {
    it(`is ${expected} on ${name}`, () => {
      expect(lastTradingDay(new Date(`${today}T23:59:59Z`))).toBe(expected)
      expect(lastTradingDay(new Date(`${today}T00:00:00Z`))).toBe(expected)
    })
  }
})

const fileEntry = {
  id,
  accountId,
  ticker: `VWRL`,
  exchange: null,
  quantity: `12.5`,
  currency: `USD`,
  averageCost: null,
  createdAt: `2026-12-01T10:00:00.000Z`,
  updatedAt: `2026-12-02T10:00:00.000Z`,
}

describe("a position in an export file", () => {
  it("parses with no exchange and no average cost, its quantity without trailing zeros", () => {
    const entry = parsePositionExportEntry({ ...fileEntry, quantity: `12.50000000` })
    expect(entry.quantity).toBe(`12.5`)
    expect(entry.exchange).toBe(null)
    expect(entry.createdAt).toEqual(new Date(`2026-12-01T10:00:00.000Z`))
  })

  it("is refused with an unknown field", () => {
    expect(() => parsePositionExportEntry({ ...fileEntry, version: 1 })).toThrow(PositionError)
  })

  it("is refused with a bad ticker, a zero quantity or a quantity that is a number", () => {
    for (
      const bad of [{ ticker: `vwrl!` }, { quantity: `0` }, { quantity: 12.5 }]
    ) {
      expect(() => parsePositionExportEntry({ ...fileEntry, ...bad })).toThrow(PositionError)
    }
  })
})

describe("the positions of an export file", () => {
  const holding = { accountId, ticker: `VWRL`, exchange: null }

  it("refuses a position whose account the file lacks", () => {
    const problems = positionReferenceProblems([holding], { account: () => false })
    expect(problems.map(({ index, issue }) => [index, issue])).toEqual([
      [0, { code: `notFound`, field: `accountId` }],
    ])
    expect(positionReferenceProblems([holding], { account: () => true })).toEqual([])
  })

  it("refuses the second of two positions with one account, ticker and exchange", () => {
    for (const exchange of [null, `LSE`]) {
      const problems = positionExportProblems([{ ...holding, exchange }, { ...holding, exchange }])
      expect(problems.map(({ index, issue }) => [index, issue.code])).toEqual([
        [1, `duplicatePosition`],
      ])
    }
  })

  it("accepts one ticker on another exchange or in another account", () => {
    expect(positionExportProblems([
      holding,
      { ...holding, exchange: `LSE` },
      { ...holding, accountId: id },
    ])).toEqual([])
  })

  it("refuses the position that takes an account past its cap, once", () => {
    const positions = Array.from({ length: POSITION_MAX_PER_ACCOUNT + 2 }, (_, i) => ({
      accountId,
      ticker: `T${i}`,
      exchange: null,
    }))
    expect(positionExportProblems(positions.slice(0, POSITION_MAX_PER_ACCOUNT))).toEqual([])
    const problems = positionExportProblems(positions)
    expect(problems.map(({ index, issue }) => [index, issue.code])).toEqual([
      [POSITION_MAX_PER_ACCOUNT, `tooManyPositions`],
    ])
  })
})
