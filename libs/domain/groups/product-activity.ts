/**
 * Pursekin's own kinds of group activity: the household's main currency, its finance accounts and
 * its categories. Pursekin replaced Seed's empty slot and lists this file in `.seed/skip`, so taking
 * Seed's later changes never conflicts here
 * ([Connect a feature to the app](../../../docs/aggregate-extras.md)).
 *
 * @module
 */

import type { AuditDetails, ProductActivityKind, ProductActivityMessage } from "./activity.ts"

/** The finance things an audit event can point at besides Seed's. */
export type ProductEntityType = "account" | "category" | "transaction"

/**
 * The kind `HOUSEHOLD_EVENTS.mainCurrencyChanged` (`@domain/money`) writes. Written out, because
 * `@domain/money` imports `@domain/groups`, and importing it back would read the constant before
 * it exists.
 */
const MAIN_CURRENCY_CHANGED = `household.main_currency_changed`

/** The kind `HOUSEHOLD_EVENTS.aiReviewChanged` writes, written out for the same reason. */
const AI_REVIEW_CHANGED = `household.ai_review_changed`

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null
}

/** The panel's sentence of an account or category event that names it, or `unnamed` without one. */
function named(key: string, unnamed: string, details: AuditDetails): ProductActivityMessage {
  const name = text(details.name)
  return name ? { key, values: { name } } : { key: unnamed, values: {} }
}

/** An account event that only names the account: its kind, admin label and sentence. */
function accountKind(
  kind: string,
  label: string,
  key: string,
): ProductActivityKind {
  return {
    kind,
    label,
    message: (details) => named(key, `GroupActivity.accountChangedUnnamed`, details),
  }
}

/** An amount an event keeps as text, in its currency's smallest unit. */
function smallestUnits(value: unknown): number | undefined {
  const digits = text(value)
  return digits && /^-?\d+$/.test(digits) ? Number(digits) : undefined
}

/**
 * A new value of an account: its sentence shows the old and the new amount when the event kept
 * both with their currency and decimals.
 */
function valueSetKind(): ProductActivityKind {
  const named = accountKind(
    `account.value_set`,
    `AdminAuditEvent.financeAccountValueSet`,
    `GroupActivity.accountValueSet`,
  )
  return {
    ...named,
    message: (details) => {
      const { decimals } = details
      const from = smallestUnits(details.from)
      const to = smallestUnits(details.to)
      const name = text(details.name)
      const currency = text(details.currency)
      if (
        !name || !currency || from === undefined || to === undefined ||
        typeof decimals !== "number"
      ) return named.message(details)
      const money = (amount: number) => ({ money: { amount, currency, decimals } })
      return {
        key: `GroupActivity.accountValueSetFromTo`,
        values: { name, from: money(from), to: money(to) },
      }
    },
  }
}

/**
 * A category event that may carry the subcategories it took along: its kind, admin label, and the
 * sentences alone and with `{count}` subcategories.
 */
function categoryKind(
  kind: string,
  label: string,
  alone: string,
  withChildren: string,
): ProductActivityKind {
  const children = (details: AuditDetails) =>
    typeof details.children === "number" && details.children > 0 ? details.children : null
  return {
    kind,
    label,
    adminNumbers: [`children`],
    message: (details) => {
      const said = named(alone, `GroupActivity.categoryChangedUnnamed`, details)
      const count = children(details)
      return count && said.key === alone
        ? { key: withChildren, values: { ...said.values, count } }
        : said
    },
  }
}

/** An `.updated` event: a rename when it kept the old name, else a change of the named thing. */
function updatedKind(thing: `account` | `category`, label: string): ProductActivityKind {
  const keys = thing === `account`
    ? {
      renamed: `GroupActivity.accountRenamed`,
      changed: `GroupActivity.accountChanged`,
      unnamed: `GroupActivity.accountChangedUnnamed`,
    }
    : {
      renamed: `GroupActivity.categoryRenamed`,
      changed: `GroupActivity.categoryChanged`,
      unnamed: `GroupActivity.categoryChangedUnnamed`,
    }
  return {
    kind: `${thing}.updated`,
    label,
    message: (details) => {
      const from = text(details.from)
      const name = text(details.name)
      if (from && name) return { key: keys.renamed, values: { from, name } }
      return named(keys.changed, keys.unnamed, details)
    },
  }
}

/**
 * A receipt added to or removed from an entry: the sentences a note's file has, which name the
 * entry's memo where they name the note's title.
 */
function receiptKind(verb: `added` | `removed`, label: string): ProductActivityKind {
  const key = verb === `added` ? `GroupActivity.fileAdded` : `GroupActivity.fileRemoved`
  return {
    kind: `transaction.attachment.${verb}`,
    label,
    message: (details): ProductActivityMessage => {
      const name = text(details.name)
      const title = text(details.title)
      if (name && title) return { key, values: { name, title } }
      if (name) return { key: `${key}NoNote`, values: { name } }
      if (title) return { key: `${key}Unnamed`, values: { title } }
      return { key: `${key}UnnamedNoNote`, values: {} }
    },
  }
}

/** The kinds the group activity panel and the admin audit log know besides Seed's. */
export const PRODUCT_ACTIVITY_KINDS: readonly ProductActivityKind[] = [
  {
    kind: MAIN_CURRENCY_CHANGED,
    label: `AdminAuditEvent.mainCurrencyChanged`,
    message: (details): ProductActivityMessage => {
      const from = text(details.from)
      const to = text(details.to)
      return from && to
        ? { key: `GroupActivity.mainCurrencyChangedFromTo`, values: { from, to } }
        : { key: `GroupActivity.mainCurrencyChanged`, values: {} }
    },
  },
  {
    kind: AI_REVIEW_CHANGED,
    label: `AdminAuditEvent.aiReviewChanged`,
    // The server writes `on` or `off`.
    message: (details): ProductActivityMessage => ({
      key: details.to === `on` ? `GroupActivity.aiReviewOn` : `GroupActivity.aiReviewOff`,
      values: {},
    }),
  },
  accountKind(
    `account.created`,
    `AdminAuditEvent.financeAccountCreated`,
    `GroupActivity.accountCreated`,
  ),
  updatedKind(`account`, `AdminAuditEvent.financeAccountUpdated`),
  accountKind(
    `account.archived`,
    `AdminAuditEvent.financeAccountArchived`,
    `GroupActivity.accountArchived`,
  ),
  accountKind(
    `account.unarchived`,
    `AdminAuditEvent.financeAccountUnarchived`,
    `GroupActivity.accountUnarchived`,
  ),
  accountKind(
    `account.default_set`,
    `AdminAuditEvent.financeAccountDefaultSet`,
    `GroupActivity.accountDefaultSet`,
  ),
  accountKind(
    `account.default_cleared`,
    `AdminAuditEvent.financeAccountDefaultCleared`,
    `GroupActivity.accountDefaultCleared`,
  ),
  valueSetKind(),
  accountKind(
    `account.deleted`,
    `AdminAuditEvent.financeAccountDeleted`,
    `GroupActivity.accountDeleted`,
  ),
  accountKind(
    `account.restored`,
    `AdminAuditEvent.financeAccountRestored`,
    `GroupActivity.accountRestored`,
  ),
  categoryKind(
    `category.created`,
    `AdminAuditEvent.categoryCreated`,
    `GroupActivity.categoryCreated`,
    `GroupActivity.categoryCreated`,
  ),
  updatedKind(`category`, `AdminAuditEvent.categoryUpdated`),
  categoryKind(
    `category.archived`,
    `AdminAuditEvent.categoryArchived`,
    `GroupActivity.categoryArchived`,
    `GroupActivity.categoryArchivedWithChildren`,
  ),
  categoryKind(
    `category.unarchived`,
    `AdminAuditEvent.categoryUnarchived`,
    `GroupActivity.categoryUnarchived`,
    `GroupActivity.categoryUnarchivedWithChildren`,
  ),
  receiptKind(`added`, `AdminAuditEvent.fileAttached`),
  receiptKind(`removed`, `AdminAuditEvent.fileRemoved`),
]
