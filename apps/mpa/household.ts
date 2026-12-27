import { findPlan, type Plan, PRO_PLAN_ID, yearlySavingOf } from "@domain/billing"
import { formatMoney } from "@spy4x/platform/universal/money"
import { textDirection } from "@spy4x/platform/universal/i18n"
import { CONTACT_EMAIL } from "./brand.ts"

/** The plan the site sells, from the catalog, so a page and the checkout never disagree. */
export const HOUSEHOLD: Plan = findPlan(PRO_PLAN_ID)!

/**
 * A price of the catalog in `language`, with no `.00` on a whole amount: `400` is `$4` in English
 * and `4 US$` in Spanish.
 */
export function planPrice(amount: number, currency: string, language: string): string {
  return formatMoney(amount, currency, language, { trailingZeroDisplay: `stripIfInteger` })
}

/** The numbers the site's words name, all from the Household plan, written for `language`. */
export function householdValues(language: string) {
  // Right-to-left text would move the `$` of `4 US$` to the wrong side of `US`: U+2066 and U+2069
  // keep the price left to right inside the sentence.
  const isolated = textDirection(language) === `rtl`
  const money = (amount: number) => {
    const price = planPrice(amount, HOUSEHOLD.currency, language)
    return isolated ? `\u2066${price}\u2069` : price
  }
  return {
    monthly: money(HOUSEHOLD.amount),
    yearly: money(HOUSEHOLD.yearlyAmount!),
    members: HOUSEHOLD.entitlements.limits.maxMembers!,
    days: HOUSEHOLD.refundDays!,
    // How many monthly payments the yearly price saves: `count`, so the words can be plural.
    count: Math.round(yearlySavingOf(HOUSEHOLD) / HOUSEHOLD.amount),
    email: CONTACT_EMAIL,
  }
}
