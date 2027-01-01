import {
  BillingPeriod,
  findPlan,
  type Plan,
  priceOf,
  PRO_PLAN_ID,
  yearlySavingOf,
} from "@domain/billing"
import { CONTACT_EMAIL } from "./brand.ts"
import type { LifetimeOffer } from "./lifetime.ts"
import { siteFormat } from "./site-format.ts"
import { sitePrice } from "@ui/blog/site-price.ts"

/** The plan the site sells, from the catalog, so a page and the checkout never disagree. */
export const HOUSEHOLD: Plan = findPlan(PRO_PLAN_ID)!

/** How many days before the cloud closes its customers get an email: the terms' promise. */
export const CLOSING_NOTICE_DAYS = 90

/**
 * A price of the catalog in `language`, with no `.00` on a whole amount: `400` is `$4` in English
 * and `4 US$` in Spanish.
 */
export function planPrice(amount: number, currency: string, language: string): string {
  return sitePrice(amount, currency, language, { trailingZeroDisplay: `stripIfInteger` })
}

/**
 * The numbers the site's words name, all from the Household plan, written for `language`: with
 * `founding`, for a page that shows the offer (`State.founding`), its founding prices.
 */
export function householdValues(language: string, founding = false) {
  const monthly = priceOf(HOUSEHOLD, BillingPeriod.Monthly, founding)!
  const money = (amount: number) => planPrice(amount, HOUSEHOLD.currency, language)
  return {
    monthly: money(monthly),
    yearly: money(priceOf(HOUSEHOLD, BillingPeriod.Yearly, founding)!),
    members: HOUSEHOLD.entitlements.limits.maxMembers!,
    days: HOUSEHOLD.refundDays!,
    // How many monthly payments the yearly price saves: `count`, so the words can be plural.
    count: Math.round(yearlySavingOf(HOUSEHOLD, founding) / monthly),
    email: CONTACT_EMAIL,
  }
}

/** What a message about the lifetime plan names on top of {@link householdValues}. */
export function lifetimeValues(lifetime: LifetimeOffer, language: string, founding = false) {
  const yearly = priceOf(HOUSEHOLD, BillingPeriod.Yearly, founding)!
  return {
    ...householdValues(language, founding),
    once: planPrice(lifetime.amount, lifetime.currency, language),
    // How many years of the yearly plan cost more than paying once: `count`, so the words can be
    // plural.
    count: Math.floor(lifetime.amount / yearly) + 1,
  }
}

/**
 * What the line about a price that ends names: the price, the last day it can be bought, in UTC,
 * and the price after it. `undefined` when the price has no end or nothing follows it.
 */
export function lifetimeEnds(lifetime: LifetimeOffer, language: string) {
  if (!lifetime.until || lifetime.laterAmount === undefined) return undefined
  return {
    once: planPrice(lifetime.amount, lifetime.currency, language),
    date: siteFormat(language).date(lastMoment(lifetime.until), `long`),
    later: planPrice(lifetime.laterAmount, lifetime.currency, language),
  }
}

/** The last whole second before `until`, the first moment something is gone. */
export function lastMoment(until: Date): Date {
  return new Date(until.getTime() - 1000)
}
