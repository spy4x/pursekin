/**
 * The products a group buys once, with no subscription. A product built on Seed edits
 * {@link PRODUCTS}. Seed records each paid purchase for the group that bought it
 * (`billing_purchases`), and that record is the grant (`docs/billing.md`, "One-time purchases"). A
 * product with {@link Product.grantsPlan} sells a plan for one payment (`plan-purchases.ts`); what
 * any other purchase grants is the product's own business.
 *
 * @module
 */

import { PRO_PLAN_ID } from "./plans.ts"

/** Seed's sample product, which Pursekin does not sell. Its provider price comes from `STRIPE_PRICE_CREDITS`. */
export const CREDITS_PRODUCT_ID = "credits"

/** One product of the catalog. */
export interface Product {
  id: string
  /** The price of one unit, in the currency's smallest unit: `500` is €5.00. */
  amount: number
  currency: string
  /**
   * The group plan one purchase gives the group for good, or left out. Such a product is bought
   * once, one unit, and stays in the catalog for as long as anyone who bought it keeps the plan.
   */
  grantsPlan?: string
  /** The first moment it can be bought (UTC); left out, it has no start. */
  availableFrom?: Date
  /** The first moment it can no longer be bought (UTC); left out, it has no end. */
  availableUntil?: Date
}

/** A product as a billing manager is offered it now (`productOffers`). */
export interface ProductOffer {
  id: string
  amount: number
  currency: string
  grantsPlan?: string
  /** ISO date and time: the price is gone from this moment. */
  availableUntil?: string
  /** The price of the plan from {@link availableUntil} on, when the catalog names one. */
  then?: { amount: number; currency: string }
}

/** The lifetime plan at its launch price. A purchase keeps the id for good, so never rename it. */
export const LIFETIME_LAUNCH_PRODUCT_ID = "pro-lifetime-launch"

/** The lifetime plan at its regular price. A purchase keeps the id for good, so never rename it. */
export const LIFETIME_PRODUCT_ID = "pro-lifetime"

/** The first moment of the lifetime plan's regular price: 11 January 2027 (UTC). */
const LAUNCH_ENDS = new Date("2027-01-11T00:00:00Z")

/**
 * Every product a purchase may name: the Household plan for one payment, at its launch price until
 * {@link LAUNCH_ENDS} and at its regular price from then on. Both stay here for as long as anyone
 * who bought one keeps the plan.
 */
export const PRODUCTS: readonly Product[] = [
  {
    id: LIFETIME_LAUNCH_PRODUCT_ID,
    amount: 9900,
    currency: "USD",
    grantsPlan: PRO_PLAN_ID,
    availableUntil: LAUNCH_ENDS,
  },
  {
    id: LIFETIME_PRODUCT_ID,
    amount: 14900,
    currency: "USD",
    grantsPlan: PRO_PLAN_ID,
    availableFrom: LAUNCH_ENDS,
  },
]
