import { expect } from "@std/expect"
import { describe, it } from "@std/testing/bdd"
import { PRO_PLAN_ID } from "./plans.ts"
import { isOnSale, productOffers } from "./plan-purchases.ts"
import { PRODUCTS } from "./products.ts"

/** The first moment of 11 January 2027 (UTC), when the launch price is gone. */
const SWITCH = new Date("2027-01-11T00:00:00Z")
const justBefore = new Date(SWITCH.getTime() - 1)
/** What a household with no plan is offered at `now`. */
const offers = (now: Date) => productOffers(PRODUCTS, now, { ownedPlan: null, giftPlan: null })

describe("the lifetime plan", () => {
  it("costs $99 until the last moment of 10 January 2027 (UTC), and names the price that follows", () => {
    expect(offers(justBefore)).toEqual([{
      id: "pro-lifetime-launch",
      amount: 9900,
      currency: "USD",
      grantsPlan: PRO_PLAN_ID,
      availableUntil: "2027-01-11T00:00:00.000Z",
      then: { amount: 14900, currency: "USD" },
    }])
  })

  it("costs $149 from the first moment of 11 January 2027 (UTC), with no end", () => {
    expect(offers(SWITCH)).toEqual([
      { id: "pro-lifetime", amount: 14900, currency: "USD", grantsPlan: PRO_PLAN_ID },
    ])
  })

  it("has one price at every moment, never none and never two", () => {
    // What is on sale changes only where a product starts or ends, so the moments on both sides of
    // each such edge, and the two ends of time, stand for all of them.
    const edges = PRODUCTS.flatMap(({ availableFrom, availableUntil }) =>
      [availableFrom, availableUntil].flatMap((date) => date ? [date.getTime()] : [])
    )
    const moments = [
      -8.64e15,
      ...edges.flatMap((edge) => [edge - 1, edge, edge + 1]),
      8.64e15,
    ]

    expect(edges).toHaveLength(2)
    for (const moment of moments) {
      const now = new Date(moment)
      const onSale = PRODUCTS.filter((product) => isOnSale(product, now))
      expect(onSale, now.toISOString()).toHaveLength(1)
    }
  })
})
