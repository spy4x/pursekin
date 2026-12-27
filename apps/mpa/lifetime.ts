/**
 * The lifetime plan as the website offers it: Household for one payment, at the price the checkout
 * charges at that moment. One value answers a whole request (`pageMiddleware`), so the card, the
 * questions, the structured data and the page's date never name two different prices.
 *
 * @module
 */
import { PRO_PLAN_ID, type Product, productOffers } from "@domain/billing"

/** The price of the lifetime plan at one moment. Amounts are in the currency's smallest unit. */
export interface LifetimeOffer {
  amount: number
  currency: string
  /** The first moment this price is gone; missing for a price with no end. */
  until?: Date
  /** The price from {@link until} on, when there is one. */
  laterAmount?: number
  /** The day this price began, `YYYY-MM-DD` in UTC; missing for a price with no start. */
  since?: string
}

/** What the lifetime plan costs at `now`, or `undefined` when none of `products` sells it then. */
export function lifetimeOffer(
  products: readonly Product[],
  now: Date,
): LifetimeOffer | undefined {
  const offer = productOffers(products, now, { ownedPlan: null, giftPlan: null })
    .find(({ grantsPlan }) => grantsPlan === PRO_PLAN_ID)
  if (!offer) return undefined
  const { amount, currency, availableUntil, then } = offer
  const from = products.find(({ id }) => id === offer.id)?.availableFrom
  return {
    amount,
    currency,
    ...(availableUntil ? { until: new Date(availableUntil) } : {}),
    ...(then ? { laterAmount: then.amount } : {}),
    ...(from ? { since: from.toISOString().slice(0, 10) } : {}),
  }
}

/**
 * The day a page that names the lifetime price last changed: `written`, the day its words did, or
 * the day today's price began when that is later.
 */
export function priceUpdated(written: string, lifetime: LifetimeOffer | undefined): string {
  return lifetime?.since && lifetime.since > written ? lifetime.since : written
}
