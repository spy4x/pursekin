import type postgres from "postgres"
import {
  type AiConsentTarget,
  assertCanChangeHouseholdSettings,
  defaultHouseholdSettings,
  HOUSEHOLD_EVENTS,
  HouseholdError,
  type HouseholdSettings,
  type HouseholdSettingsRepository,
  type HouseholdSettingsUpdateInput,
  HouseholdVersionConflictError,
} from "@domain/money"
import {
  GroupNotActiveError,
  lockActorRole,
  recordGroupChange,
} from "@server/groups/group-change-log.ts"
import { writeAuditEvent } from "@server/groups/audit.ts"
import { asPool } from "../db/as-pool.ts"
import { tryRequestBackfillBefore } from "./rate-backfill.ts"

interface SettingsRow {
  groupId: string
  baseCurrency: string
  version: number
  chosen: boolean
  aiReview: boolean
  aiReviewProvider: string | null
  aiReviewHost: string | null
  aiAsk: boolean
  aiAskProvider: string | null
  aiAskHost: string | null
  updatedAt: Date
}

function consentMatches(
  enabled: boolean,
  provider: string | null,
  host: string | null,
  aiTarget: AiConsentTarget | null,
): boolean {
  if (!enabled) return false
  if (aiTarget === null) return true
  return provider === aiTarget.provider && host === aiTarget.host
}

function nextConsent(
  next: boolean | undefined,
  enabled: boolean,
  provider: string | null,
  host: string | null,
  aiTarget: AiConsentTarget | null,
): { enabled: boolean; provider: string | null; host: string | null } {
  if (next === true) {
    return {
      enabled: true,
      provider: aiTarget?.provider ?? null,
      host: aiTarget?.host ?? null,
    }
  }
  if (next === false) return { enabled: false, provider: null, host: null }
  return { enabled, provider, host }
}

function toSettings(row: SettingsRow, aiTarget: AiConsentTarget | null): HouseholdSettings {
  return {
    groupId: row.groupId,
    baseCurrency: row.baseCurrency,
    version: row.version,
    chosen: row.chosen,
    aiReview: consentMatches(row.aiReview, row.aiReviewProvider, row.aiReviewHost, aiTarget),
    aiAsk: consentMatches(row.aiAsk, row.aiAskProvider, row.aiAskHost, aiTarget),
    updatedAt: row.updatedAt,
  }
}

/**
 * A group's household settings in Postgres. A group without a row has the default, the euro, at
 * version 0; the first save inserts the row. Every save runs in one transaction that locks the
 * group and the actor's membership row (`lockActorRole`), checks the role there, writes with a
 * version check, and writes the audit row and the group's change record.
 */
export class PostgresHouseholdSettingsRepository implements HouseholdSettingsRepository {
  private readonly sql: postgres.Sql
  private readonly aiTarget: AiConsentTarget | null

  /** Takes the pool or a transaction handle; see {@link asPool}. */
  constructor(
    sql: postgres.Sql | postgres.TransactionSql,
    aiTarget: AiConsentTarget | null = null,
  ) {
    this.sql = asPool(sql)
    this.aiTarget = aiTarget
  }

  private async readRaw(groupId: string): Promise<SettingsRow | null> {
    const [row] = await this.sql<SettingsRow[]>`
      SELECT group_id, base_currency, version, chosen_at IS NOT NULL AS chosen,
        ai_review, ai_review_provider, ai_review_host,
        ai_ask, ai_ask_provider, ai_ask_host, updated_at
      FROM household_settings WHERE group_id = ${groupId}
    `
    if (!row) return null
    if (row.aiReview && row.aiReviewProvider === null && this.aiTarget !== null) {
      await this.sql`
        UPDATE household_settings
        SET ai_review_provider = ${this.aiTarget.provider}, ai_review_host = ${this.aiTarget.host}
        WHERE group_id = ${groupId} AND ai_review = true AND ai_review_provider IS NULL
      `
      return {
        ...row,
        aiReviewProvider: this.aiTarget.provider,
        aiReviewHost: this.aiTarget.host,
      }
    }
    return row
  }

  async get(groupId: string): Promise<HouseholdSettings> {
    const row = await this.readRaw(groupId)
    return row ? toSettings(row, this.aiTarget) : defaultHouseholdSettings(groupId)
  }

  async isAiProviderChanged(groupId: string): Promise<boolean> {
    if (this.aiTarget === null) return false
    const row = await this.readRaw(groupId)
    return row !== null && row.aiReview && row.aiReviewProvider !== null &&
      !consentMatches(row.aiReview, row.aiReviewProvider, row.aiReviewHost, this.aiTarget)
  }

  async isAiAskProviderChanged(groupId: string): Promise<boolean> {
    if (this.aiTarget === null) return false
    const row = await this.readRaw(groupId)
    return row !== null && row.aiAsk && row.aiAskProvider !== null &&
      !consentMatches(row.aiAsk, row.aiAskProvider, row.aiAskHost, this.aiTarget)
  }

  async update(input: HouseholdSettingsUpdateInput, actorId: number): Promise<HouseholdSettings> {
    return await this.sql.begin(async (transaction: postgres.TransactionSql) => {
      try {
        assertCanChangeHouseholdSettings(await lockActorRole(transaction, input.groupId, actorId))
      } catch (error) {
        if (error instanceof GroupNotActiveError) {
          throw new HouseholdError("GROUP_NOT_FOUND", "Group not found")
        }
        throw error
      }
      const scoped = new PostgresHouseholdSettingsRepository(transaction, this.aiTarget)
      const beforeRaw = await scoped.readRaw(input.groupId)
      const before = beforeRaw
        ? toSettings(beforeRaw, this.aiTarget)
        : defaultHouseholdSettings(input.groupId)
      if (before.version !== input.expectedVersion) {
        throw new HouseholdVersionConflictError(before)
      }
      // The group row is locked above, so no other save of this group runs between the read and
      // this write: version 0 inserts the first row, any other version moves the existing one.
      // Leaving a switch out preserves its raw value and stored provider/host so changing only the
      // currency while the provider changed does not accidentally re-consent.
      const review = nextConsent(
        input.aiReview,
        beforeRaw?.aiReview ?? false,
        beforeRaw?.aiReviewProvider ?? null,
        beforeRaw?.aiReviewHost ?? null,
        this.aiTarget,
      )
      const ask = nextConsent(
        input.aiAsk,
        beforeRaw?.aiAsk ?? false,
        beforeRaw?.aiAskProvider ?? null,
        beforeRaw?.aiAskHost ?? null,
        this.aiTarget,
      )
      const [row] = await transaction<SettingsRow[]>`
        INSERT INTO household_settings (
          group_id, base_currency, version, updated_by_user_id, chosen_at,
          ai_review, ai_review_provider, ai_review_host,
          ai_ask, ai_ask_provider, ai_ask_host
        )
        VALUES (
          ${input.groupId}, ${input.baseCurrency}, 1, ${actorId}, CURRENT_TIMESTAMP,
          ${review.enabled}, ${review.provider}, ${review.host},
          ${ask.enabled}, ${ask.provider}, ${ask.host}
        )
        ON CONFLICT (group_id) DO UPDATE SET
          base_currency = EXCLUDED.base_currency,
          version = household_settings.version + 1,
          updated_by_user_id = EXCLUDED.updated_by_user_id,
          chosen_at = COALESCE(household_settings.chosen_at, CURRENT_TIMESTAMP),
          ai_review = EXCLUDED.ai_review,
          ai_review_provider = EXCLUDED.ai_review_provider,
          ai_review_host = EXCLUDED.ai_review_host,
          ai_ask = EXCLUDED.ai_ask,
          ai_ask_provider = EXCLUDED.ai_ask_provider,
          ai_ask_host = EXCLUDED.ai_ask_host,
          updated_at = CURRENT_TIMESTAMP
        RETURNING group_id, base_currency, version, chosen_at IS NOT NULL AS chosen,
          ai_review, ai_review_provider, ai_review_host,
          ai_ask, ai_ask_provider, ai_ask_host, updated_at
      `
      const after = toSettings(row, this.aiTarget)
      // A save that only flips a switch writes no currency row: the activity would read
      // "EUR to EUR". An older client's save, which names neither switch, writes it as before.
      if (
        (input.aiReview === undefined && input.aiAsk === undefined) ||
        before.baseCurrency !== input.baseCurrency
      ) {
        await writeAuditEvent(transaction, {
          eventKind: HOUSEHOLD_EVENTS.mainCurrencyChanged,
          actorId,
          groupId: input.groupId,
          requestId: input.requestId,
          details: { from: before.baseCurrency, to: input.baseCurrency },
        })
      }
      if (before.aiReview !== after.aiReview) {
        await writeAuditEvent(transaction, {
          eventKind: HOUSEHOLD_EVENTS.aiReviewChanged,
          actorId,
          groupId: input.groupId,
          requestId: input.requestId,
          details: { from: before.aiReview ? `on` : `off`, to: after.aiReview ? `on` : `off` },
        })
      }
      if (before.aiAsk !== after.aiAsk) {
        await writeAuditEvent(transaction, {
          eventKind: HOUSEHOLD_EVENTS.aiAskChanged,
          actorId,
          groupId: input.groupId,
          requestId: input.requestId,
          details: { from: before.aiAsk ? `on` : `off`, to: after.aiAsk ? `on` : `off` },
        })
      }
      await recordGroupChange(transaction, input.groupId, actorId, HOUSEHOLD_EVENTS.settingsUpdated)
      if (before.baseCurrency !== input.baseCurrency) {
        const [{ oldest }] = await transaction<{ oldest: string | null }[]>`
          SELECT to_char(min(date), 'YYYY-MM-DD') AS oldest FROM transactions
          WHERE group_id = ${input.groupId} AND deleted_at IS NULL
        `
        if (oldest !== null) await tryRequestBackfillBefore(transaction, oldest)
      }
      return after
    })
  }
}
