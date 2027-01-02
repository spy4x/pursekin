import type { CommandHandler, QueryHandler } from "@spy4x/platform/cqrs"
import {
  assertCanChangeHouseholdSettings,
  assertCanReadHouseholdSettings,
  type BillReminderRepository,
  HouseholdBillReminderQuery,
  HouseholdError,
  type HouseholdRateReader,
  HouseholdSetBillReminderCommand,
  HouseholdSettingsQuery,
  type HouseholdSettingsRepository,
  HouseholdUpdateSettingsCommand,
} from "@domain/money"
import {
  type BudgetMessageRepository,
  HouseholdBudgetMessageQuery,
  HouseholdSetBudgetMessageCommand,
} from "@domain/budgets"
import type { GroupRoleLookup } from "@domain/notes"

/**
 * What the household handlers need: the settings, each member's bill reminder and daily budget
 * message choice, the ECB's rates, and the actor's role.
 */
export interface HouseholdHandlerDependencies {
  settings: HouseholdSettingsRepository
  billReminders: BillReminderRepository
  budgetMessages: BudgetMessageRepository
  rates: HouseholdRateReader
  groups: GroupRoleLookup
  /** The server's AI provider (`AI_PROVIDER`), `null` when none is set. */
  ai: { provider: string; displayProvider?: string } | null
}

/**
 * `household.updateSettings`: an admin or the owner changes the main currency. The role is checked
 * here and again in the write's transaction, which also checks the version, writes the audit row
 * and records the change on the group, so a member removed while the write waits is refused.
 */
export function createHouseholdUpdateSettingsHandler(
  { settings, groups }: HouseholdHandlerDependencies,
): CommandHandler<HouseholdUpdateSettingsCommand> {
  return async ({ data }) => {
    assertCanChangeHouseholdSettings(await groups.roleOf(data.groupId, data.actor.userId))
    return {
      settings: await settings.update(
        {
          groupId: data.groupId,
          baseCurrency: data.baseCurrency,
          expectedVersion: data.version,
          aiReview: data.aiReview,
          aiAsk: data.aiAsk,
          requestId: data.requestId,
        },
        data.actor.userId,
      ),
    }
  }
}

/**
 * `household.billReminder`: a member reads their own reminder choice, `daysBefore: null` and
 * `email: false` while it is off. Every
 * role may; the query names no other member.
 */
export function createHouseholdBillReminderHandler(
  { billReminders, groups }: HouseholdHandlerDependencies,
): QueryHandler<HouseholdBillReminderQuery> {
  return async ({ data }) => {
    assertCanReadHouseholdSettings(await groups.roleOf(data.groupId, data.actor.userId))
    return await billReminders.get(data.groupId, data.actor.userId)
  }
}

/**
 * `household.setBillReminder`: a member sets or clears their own reminder choice. Every role may,
 * a viewer too, since reading is their role. A member removed after the check is refused by the
 * write, which saves only for a current member.
 */
export function createHouseholdSetBillReminderHandler(
  { billReminders, groups }: HouseholdHandlerDependencies,
): CommandHandler<HouseholdSetBillReminderCommand> {
  return async ({ data }) => {
    assertCanReadHouseholdSettings(await groups.roleOf(data.groupId, data.actor.userId))
    const saved = await billReminders.set(data.groupId, data.actor.userId, {
      daysBefore: data.daysBefore,
      email: data.email,
    })
    if (!saved) throw new HouseholdError("GROUP_NOT_FOUND", "Group not found")
    return saved
  }
}

/**
 * `household.budgetMessage`: a member reads the hour of their own daily budget message, `null`
 * while it is off. Every role may; the query names no other member.
 */
export function createHouseholdBudgetMessageHandler(
  { budgetMessages, groups }: HouseholdHandlerDependencies,
): QueryHandler<HouseholdBudgetMessageQuery> {
  return async ({ data }) => {
    assertCanReadHouseholdSettings(await groups.roleOf(data.groupId, data.actor.userId))
    return await budgetMessages.get(data.groupId, data.actor.userId)
  }
}

/**
 * `household.setBudgetMessage`: a member sets or clears their own hour. Every role may, a viewer
 * too, since reading is their role. A member removed after the check is refused by the write,
 * which saves only for a current member.
 */
export function createHouseholdSetBudgetMessageHandler(
  { budgetMessages, groups }: HouseholdHandlerDependencies,
): CommandHandler<HouseholdSetBudgetMessageCommand> {
  return async ({ data }) => {
    assertCanReadHouseholdSettings(await groups.roleOf(data.groupId, data.actor.userId))
    const saved = await budgetMessages.set(data.groupId, data.actor.userId, data.hour)
    if (!saved) throw new HouseholdError("GROUP_NOT_FOUND", "Group not found")
    return saved
  }
}

/**
 * `household.settings`: every member reads the main currency, every currency this server has a
 * daily rate for, the latest free rate of each, and today's coin prices. A fallback rate is never
 * sent to a client: its provider's terms forbid it. No API token may send this query
 * (`cqrs/token-scope.ts`), so coin prices never leave through the token API either.
 */
export function createHouseholdSettingsHandler(
  { settings, rates, groups, ai }: HouseholdHandlerDependencies,
): QueryHandler<HouseholdSettingsQuery> {
  return async ({ data }) => {
    assertCanReadHouseholdSettings(await groups.roleOf(data.groupId, data.actor.userId))
    const ratedCurrencies = await rates.ratedCurrencies()
    const current = await settings.get(data.groupId)
    const aiProviderChanged = ai !== null &&
      ((await settings.isAiProviderChanged?.(data.groupId)) ?? false)
    const aiAskProviderChanged = ai !== null &&
      ((await settings.isAiAskProviderChanged?.(data.groupId)) ?? false)
    return {
      settings: current,
      rates: await rates.latestServedRates(ratedCurrencies),
      ratedCurrencies,
      coinPrices: await rates.coinPrices(),
      aiAvailable: ai !== null,
      aiProvider: ai ? (ai.displayProvider ?? ai.provider) : null,
      aiProviderChanged,
      aiAskProviderChanged,
    }
  }
}
