import { BillingPeriod } from "@spy4x/billing"

/**
 * The plans and what each one entitles a group to. The package's other modules import these from
 * here, never from `+lib.ts`, so the Vite dev server loads each one once
 * (`tests/no-lib-back-imports.test.ts`).
 *
 * @module
 */

/** The plan every group is on until a paid subscription says otherwise. */
export const FREE_PLAN_ID = "free"

/**
 * The paid plan, Pursekin's Household plan. Its provider prices come from the environment:
 * `STRIPE_PRICE_PRO` bills it monthly, and `STRIPE_PRICE_PRO_YEARLY` yearly when the plan has a
 * {@link Plan.yearlyAmount}. The id stays `pro`, as Seed's code and its development provider name
 * it (`docs/billing-plans.md`, "Replace the catalog in a product"); only the name changes.
 */
export const PRO_PLAN_ID = "pro"

/**
 * How many live groups on the {@link FREE_PLAN_ID free plan} one person may own while billing is
 * on. The free caps count per group, so without this one person could make free room without end
 * by making more groups. Creating, importing and restoring a group check it; a person's first
 * group, a transfer and an accepted invitation do not. Paid and gifted groups do not count.
 */
export const FREE_GROUPS_PER_OWNER = 3

// #region Entitlements
/**
 * A feature a plan may include. A product adds its own keys here, and TypeScript then asks for the
 * key in every plan's `entitlements.features` and in {@link UNLIMITED}.
 */
export type FeatureKey =
  /** Give a member another role after they joined. */
  | "memberRoles"
  /**
   * Pursekin's monthly category limits: setting an amount needs it; removing a limit and reading
   * budgets never do, so a household that stopped paying keeps its books in order.
   */
  | "budgets"
  /**
   * Pursekin's AI reads: purchase clips, typed entry drafts, bank statement column inference and
   * AI reviews. Self-hosted servers with billing off keep them.
   */
  | "aiReads"

/**
 * A count a plan caps. A product adds its own keys the same way as {@link FeatureKey}.
 *
 * - `maxMembers`: members of the group, the owner included. Creating an invitation and accepting
 *   one count against it; a pending invitation takes no seat.
 * - `maxNotes`: notes in the group that are not deleted.
 * - `maxAttachments`: files attached to the group's records of every attachment kind (its notes
 *   and any kind a product adds), deleted records' files included until the records are purged.
 * - `storageBytes`: bytes of those files.
 * - `maxAccounts`: Pursekin's money accounts in the household that are not deleted, archived ones
 *   included. Pursekin sells it at 0 or with no cap: a household without a paid plan adds no
 *   account, and keeps reading, editing and exporting the ones it has.
 * - `maxCategories`: Pursekin's categories in the household that are in use; archived ones are not
 *   counted, so archiving one frees its slot. Sold at 0 or with no cap, like `maxAccounts`.
 * - `maxTransactions`: Pursekin's income and expense entries and its transfers in the household
 *   that are not deleted, counted together. Sold at 0 or with no cap, like `maxAccounts`: without
 *   a paid plan a household adds no entry or transfer, and keeps reading, editing, deleting and
 *   exporting the ones it has.
 * - `maxRecurringRules`: Pursekin's repeating entries (their rules) in the household that are not
 *   deleted. Sold at 0 or with no cap, like `maxAccounts`.
 */
export type LimitKey =
  | "maxMembers"
  | "maxNotes"
  | "maxAttachments"
  | "storageBytes"
  | "maxAccounts"
  | "maxCategories"
  | "maxTransactions"
  | "maxRecurringRules"

/** What a plan allows: which features it includes, and how much of each count, `null` for no cap. */
export interface Entitlements {
  features: Readonly<Record<FeatureKey, boolean>>
  limits: Readonly<Record<LimitKey, number | null>>
}

/**
 * What a deployment that takes no payments allows every group: everything, with no plan cap.
 * `assertRoomFor` (`errors.ts`) still holds the household ceiling on repeating entries.
 */
export const UNLIMITED: Entitlements = {
  features: { memberRoles: true, budgets: true, aiReads: true },
  limits: {
    maxMembers: null,
    maxNotes: null,
    maxAttachments: null,
    storageBytes: null,
    maxAccounts: null,
    maxCategories: null,
    maxTransactions: null,
    maxRecurringRules: null,
  },
}

/**
 * The rules for one file and one record of any attachment kind: the largest file, and how many
 * files one record (a note) holds. They hold with billing off too: they protect the store and the
 * record's page, they are not what a plan sells. A plan may raise them.
 */
export interface AttachmentRules {
  maxFileBytes: number
  maxPerRecord: number
}

/** What a command needs from the group's plan: a feature it includes, or room under a cap. */
export type EntitlementNeed = { feature: FeatureKey } | { limit: LimitKey }
// #endregion Entitlements

/**
 * How often a paid plan bills: `@spy4x/billing`'s own enum, so a period read from the provider's
 * price needs no mapping. Its numbers match preact-components' `BillingInterval`, so a screen passes
 * it to `PricingTable` as it is.
 */
export { BillingPeriod }

/** Who pays for a plan, and so whom it lifts. */
export enum PlanSubject {
  /** A group pays, through its owner, and the plan lifts that group. */
  Group = 1,
  /**
   * A person pays, and the plan is theirs, not a group's: only the personal checkout sells it
   * (`personal.ts`). It can raise allowances for groups they own.
   */
  User = 2,
}

/** One plan of the catalog, as the pricing page shows it. */
export interface Plan {
  id: string
  name: string
  /**
   * Who pays for the plan; left out, a group ({@link PlanSubject.Group}). A user plan is never per
   * member, and the free plan is a group plan.
   */
  subject?: PlanSubject
  /** The monthly price, in the currency's smallest unit: `900` is €9.00. */
  amount: number
  /**
   * The yearly price, in the same unit and per member too for a {@link perSeat} plan, or `null` when
   * the plan is sold monthly only. Set, checkout offers both periods and the provider needs a
   * second price (`docs/billing.md`).
   */
  yearlyAmount: number | null
  currency: string
  description: string
  features: string[]
  /** What the plan allows. The server checks these; `features` above is only the pricing text. */
  entitlements: Entitlements
  /** The plan's {@link AttachmentRules}. */
  attachments: AttachmentRules
  /**
   * Days of free trial this plan offers; `0` for none. Each person gets one trial, for whichever
   * group, or plan of their own, they first open a checkout for (docs/billing-lifecycle.md, "Trials").
   */
  trialDays: number
  /**
   * The plan bills its price per member, the owner included, so the subscription's quantity
   * follows the group's member count. A pending invitation takes no seat, the same count
   * `maxMembers` caps.
   */
  perSeat: boolean
  /**
   * Days after the first payment within which the product refunds it in full, shown next to the
   * checkout button. Leave it out unless the product honours it: the page then promises nothing.
   */
  refundDays?: number
  /**
   * A cheaper rate for the first {@link FoundingRate.places} paying groups. Only Pro, a plan a
   * group pays for, can have one. To stop selling it, lower `places` to the number
   * taken plus the number held by open checkouts, never below it. Keep the object for as long as
   * anyone pays the rate: without it their price maps to no plan.
   */
  founding?: FoundingRate
}

/** A limited founding rate: see {@link Plan.founding}. */
export interface FoundingRate {
  /** How many groups may have the rate. A group that left does not give its place back. */
  places: number
  /** The monthly price, below the plan's own and per member when the plan is. */
  amount: number
  /** The yearly price; `null` exactly when the plan has no yearly price. */
  yearlyAmount: number | null
}

/** The provider offer under which a founding price is listed, sold and reported. */
export const FOUNDING_OFFER = "founding"

/**
 * Every plan, free first. The paid ones are the ones a checkout may name.
 *
 * Pursekin sells one plan, Household, and is paid from sign-up (`docs/pursekin/product.md`, "Price"):
 * the free plan allows nothing, so a new owner is sent to checkout and a household whose
 * subscription ended can read, edit and export what it has but add nothing.
 */
export const PLANS: readonly Plan[] = [
  {
    id: FREE_PLAN_ID,
    name: "Free",
    amount: 0,
    yearlyAmount: null,
    currency: "USD",
    description: "A household without a paid plan: read, edit and export, add nothing.",
    features: ["Read, edit and export what the household has", "No new entries"],
    entitlements: {
      features: { memberRoles: false, budgets: false, aiReads: false },
      limits: {
        maxMembers: 1,
        maxNotes: 0,
        maxAttachments: 0,
        storageBytes: 0,
        maxAccounts: 0,
        maxCategories: 0,
        maxTransactions: 0,
        maxRecurringRules: 0,
      },
    },
    attachments: { maxFileBytes: 2 * 1024 * 1024, maxPerRecord: 10 },
    trialDays: 0,
    perSeat: false,
  },
  {
    id: PRO_PLAN_ID,
    name: "Household",
    amount: 400,
    yearlyAmount: 4000,
    currency: "USD",
    description: "The cloud, run for you.",
    features: [
      "Up to 6 people, each with their own login",
      "Inviting your partner never costs more",
      "Live on every device, and readable offline",
      "Export your household to a file at any time",
      "No server to look after",
    ],
    entitlements: {
      features: { memberRoles: true, budgets: true, aiReads: true },
      limits: {
        maxMembers: 6,
        maxNotes: null,
        maxAttachments: null,
        // Not a cap the plan sells: it keeps one household's files from filling the server.
        storageBytes: 10 * 1024 * 1024 * 1024,
        maxAccounts: null,
        maxCategories: null,
        maxTransactions: null,
        maxRecurringRules: null,
      },
    },
    attachments: { maxFileBytes: 2 * 1024 * 1024, maxPerRecord: 10 },
    trialDays: 0,
    perSeat: false,
    refundDays: 30,
  },
]

/** The plans a checkout may name: every plan but the free one. */
export const PAID_PLANS: readonly Plan[] = PLANS.filter((plan) => plan.id !== FREE_PLAN_ID)

/** The plan with this id in `plans` ({@link PLANS} unless a test passes its own), or `null`. */
export function findPlan(id: string, plans: readonly Plan[] = PLANS): Plan | null {
  return plans.find((plan) => plan.id === id) ?? null
}

/**
 * Whether a group can be on `plan`: it is in the catalog (not `null`, as {@link findPlan} gives
 * for an id the catalog lacks) and a group pays for it ({@link PlanSubject.Group}).
 */
export function isGroupPlan(plan: Plan | null): plan is Plan {
  return plan !== null && (plan.subject ?? PlanSubject.Group) === PlanSubject.Group
}

/** Whether a person can buy `plan` for their own account ({@link PlanSubject.User}). */
export function isUserPlan(plan: Plan | null): plan is Plan {
  return plan !== null && plan.subject === PlanSubject.User
}

/** The periods a plan is sold for: monthly always, yearly too when it has a yearly price. */
export function periodsOf(plan: Plan): BillingPeriod[] {
  return plan.yearlyAmount === null
    ? [BillingPeriod.Monthly]
    : [BillingPeriod.Monthly, BillingPeriod.Yearly]
}

/** What the plan costs for one period (per member for a per-member plan), or `null` when not sold. */
export function priceOf(plan: Plan, period: BillingPeriod, founding = false): number | null {
  const rate = (founding ? plan.founding : undefined) ?? plan
  return period === BillingPeriod.Monthly ? rate.amount : rate.yearlyAmount
}

/**
 * What paying yearly saves over twelve monthly payments, in the currency's smallest unit; `0` when
 * the plan has no yearly price or the yearly price saves nothing.
 */
export function yearlySavingOf(plan: Plan, founding = false): number {
  const rate = (founding ? plan.founding : undefined) ?? plan
  return rate.yearlyAmount === null ? 0 : Math.max(0, rate.amount * 12 - rate.yearlyAmount)
}

/** A missing or personal group plan falls back to Free. Only a personal plan can add to it. */
function allowancePlans(planId: string, plans: readonly Plan[], ownerPlanId?: string | null) {
  const group = findPlan(planId, plans)
  const owner = ownerPlanId == null ? null : findPlan(ownerPlanId, plans)
  return {
    group: isGroupPlan(group) ? group : plans[0],
    owner: isUserPlan(owner) ? owner : null,
  }
}

/**
 * Pass the owner's live personal plan to include features from either plan and the higher
 * cap for each count. With billing off nobody could pay to lift a cap, so all are lifted.
 */
export function entitlementsOf(
  planId: string,
  billingEnabled: boolean,
  plans: readonly Plan[] = PLANS,
  ownerPlanId?: string | null,
): Entitlements {
  if (!billingEnabled) return UNLIMITED
  const { group, owner } = allowancePlans(planId, plans, ownerPlanId)
  if (!owner) return group.entitlements

  const features = { ...group.entitlements.features }
  const limits = { ...group.entitlements.limits }
  for (const key of Object.keys(features) as FeatureKey[]) {
    features[key] ||= owner.entitlements.features[key]
  }
  for (const key of Object.keys(limits) as LimitKey[]) {
    const a = limits[key]
    const b = owner.entitlements.limits[key]
    limits[key] = a === null || b === null ? null : Math.max(a, b)
  }
  return { features, limits }
}

/**
 * Whether the free plan allows nothing: every cap is 0, except `maxMembers`, which lets the owner
 * alone in. Every limit key counts, a product's own ones (such as accounts) too. A product that is
 * paid from sign-up sets its free caps so, and its new owners are then sent to checkout (see
 * {@link needsFirstPlan}). `plans` is the catalog, {@link PLANS} unless a test passes its own.
 */
export function freePlanAllowsNothing(plans: readonly Plan[] = PLANS): boolean {
  const free = plans.find((plan) => plan.id === FREE_PLAN_ID)
  if (!free) return false
  return Object.entries(free.entitlements.limits).every(([key, cap]) =>
    key === "maxMembers" ? cap !== null && cap <= 1 : cap === 0
  )
}

/**
 * The caps an imported group's file must fit: the free plan's, which the new group starts on. When
 * that plan {@link freePlanAllowsNothing allows nothing}, no export could ever be imported, so the
 * rows are not capped: the group arrives as one that stopped paying, which keeps what it holds and
 * adds nothing. Uploaded files stay capped, as they cost storage. `plans` is the catalog,
 * {@link PLANS} unless a test passes its own.
 */
export function importLimitsOf(
  billingEnabled: boolean,
  plans: readonly Plan[] = PLANS,
): Entitlements["limits"] {
  const { limits } = entitlementsOf(FREE_PLAN_ID, billingEnabled, plans)
  if (!freePlanAllowsNothing(plans)) return limits
  const { maxAttachments, storageBytes } = limits
  return { ...UNLIMITED.limits, maxAttachments, storageBytes }
}

/** Take the higher of each file rule across both plans. With billing off Free's rules still hold. */
export function attachmentRulesOf(
  planId: string,
  billingEnabled: boolean,
  plans: readonly Plan[] = PLANS,
  ownerPlanId?: string | null,
): AttachmentRules {
  if (!billingEnabled) return plans[0].attachments
  const { group, owner } = allowancePlans(planId, plans, ownerPlanId)
  if (!owner) return group.attachments
  return {
    maxFileBytes: Math.max(group.attachments.maxFileBytes, owner.attachments.maxFileBytes),
    maxPerRecord: Math.max(group.attachments.maxPerRecord, owner.attachments.maxPerRecord),
  }
}

/**
 * The longest trial any plan in the catalog starts with, in days. `plans` is the catalog, {@link PLANS}
 * unless a test passes its own.
 */
export function longestTrialDays(plans: readonly Plan[] = PLANS): number {
  return Math.max(0, ...plans.map((plan) => plan.trialDays))
}
