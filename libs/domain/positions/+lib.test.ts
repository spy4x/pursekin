import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { GroupRole } from "@domain/groups"
import {
  assertCanReadPositions,
  assertCanWritePositions,
  assertPositionRoom,
  normalizeQuantity,
  parsePositionRequest,
  POSITION_COST_MAX,
  POSITION_MAX_PER_ACCOUNT,
  positionCreatePayloadSchema,
  PositionError,
  positionUpdatePayloadSchema,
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
