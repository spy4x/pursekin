import type { BudgetMessage, BudgetMessageRepository } from "@domain/budgets"
import {
  assertCanChangeHouseholdSettings,
  type BillReminder,
  type BillReminderDays,
  type BillReminderRepository,
  type CoinPrice,
  defaultHouseholdSettings,
  type HouseholdRateReader,
  type HouseholdSettings,
  type HouseholdSettingsRepository,
  type HouseholdSettingsUpdateInput,
  HouseholdVersionConflictError,
} from "@domain/money"
import type { GroupRoleLookup } from "@domain/notes"
import type { ExchangeRate } from "@spy4x/platform/universal/money"

/**
 * Household settings in memory, for the transport tests. Like the Postgres one, a save checks the
 * actor's role again, as the write's transaction does, then the version.
 */
export class MemoryHouseholdSettings implements HouseholdSettingsRepository {
  readonly saved = new Map<string, HouseholdSettings>()
  readonly providerChanged = new Set<string>()
  readonly askProviderChanged = new Set<string>()
  writes = 0

  constructor(private readonly groups: GroupRoleLookup) {}

  get(groupId: string): Promise<HouseholdSettings> {
    return Promise.resolve(this.saved.get(groupId) ?? defaultHouseholdSettings(groupId))
  }

  isAiProviderChanged(groupId: string): Promise<boolean> {
    return Promise.resolve(this.providerChanged.has(groupId))
  }

  isAiAskProviderChanged(groupId: string): Promise<boolean> {
    return Promise.resolve(this.askProviderChanged.has(groupId))
  }

  async update(input: HouseholdSettingsUpdateInput, actorId: number): Promise<HouseholdSettings> {
    assertCanChangeHouseholdSettings(await this.groups.roleOf(input.groupId, actorId))
    const before = await this.get(input.groupId)
    if (before.version !== input.expectedVersion) throw new HouseholdVersionConflictError(before)
    const after = {
      groupId: input.groupId,
      baseCurrency: input.baseCurrency,
      version: before.version + 1,
      chosen: true,
      aiReview: input.aiReview ?? before.aiReview,
      aiAsk: input.aiAsk ?? before.aiAsk,
      updatedAt: new Date(0),
    }
    this.saved.set(input.groupId, after)
    this.writes++
    return after
  }
}

/**
 * Bill reminder choices in memory. Like the Postgres one, a save for a user who is no member writes
 * nothing and answers `null`.
 */
export class MemoryBillReminders implements BillReminderRepository {
  readonly saved = new Map<string, BillReminder>()

  constructor(private readonly groups: GroupRoleLookup) {}

  get(groupId: string, userId: number): Promise<BillReminder> {
    return Promise.resolve(
      this.saved.get(`${groupId}:${userId}`) ?? { daysBefore: null, email: false },
    )
  }

  async set(
    groupId: string,
    userId: number,
    { daysBefore, email }: { daysBefore: BillReminderDays | null; email?: boolean },
  ) {
    const key = `${groupId}:${userId}`
    if (daysBefore === null) {
      this.saved.delete(key)
      return { daysBefore: null, email: false }
    }
    if ((await this.groups.roleOf(groupId, userId)) === null) return null
    const saved = { daysBefore, email: email ?? this.saved.get(key)?.email ?? false }
    this.saved.set(key, saved)
    return saved
  }
}

/**
 * Daily budget message hours in memory. Like the Postgres one, a save for a user who is no member
 * writes nothing and answers `null`.
 */
export class MemoryBudgetMessages implements BudgetMessageRepository {
  readonly saved = new Map<string, number>()

  constructor(private readonly groups: GroupRoleLookup) {}

  get(groupId: string, userId: number): Promise<BudgetMessage> {
    return Promise.resolve({ hour: this.saved.get(`${groupId}:${userId}`) ?? null })
  }

  async set(groupId: string, userId: number, hour: number | null) {
    const key = `${groupId}:${userId}`
    if (hour === null) {
      this.saved.delete(key)
      return { hour }
    }
    if ((await this.groups.roleOf(groupId, userId)) === null) return null
    this.saved.set(key, hour)
    return { hour }
  }
}

/**
 * Rates in memory: `served` is what a client may see, `rated` every code with a rate, `coins` the
 * stored coin prices.
 */
export function memoryRates(
  served: ExchangeRate[],
  rated: string[],
  coins: CoinPrice[] = [],
): HouseholdRateReader {
  return {
    latestServedRates: (codes) =>
      Promise.resolve(served.filter((rate) => codes.includes(rate.quote))),
    ratedCurrencies: () => Promise.resolve(rated),
    coinPrices: () => Promise.resolve(coins),
  }
}
