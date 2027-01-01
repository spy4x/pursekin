import type postgres from "postgres"
import { TransactionKind } from "@domain/transactions"
import type {
  AiReviewCounter,
  InsightCategory,
  InsightRecurringRule,
  InsightsSource,
} from "@domain/insights"

/**
 * Where an AI feature's monthly counts live: the table, its count column, and the key of the
 * transaction-scoped advisory lock every count of it takes, so the server's monthly total is read
 * and raised by one call at a time. Any fixed lock number works; the review's is its issue's.
 */
export interface AiCountTable {
  table: string
  column: string
  lock: number
}

/** The household review's counts. */
export const AI_REVIEW_COUNTS: AiCountTable = {
  table: `ai_review_counts`,
  column: `reviews`,
  lock: 111_0001,
}

/** The AI statement read's counts. */
export const AI_IMPORT_COUNTS: AiCountTable = {
  table: `ai_import_counts`,
  column: `reads`,
  lock: 101_0001,
}

/** The counts of the clip read of page text and the entry read of a typed line. */
export const AI_CLIP_COUNTS: AiCountTable = {
  table: `ai_clip_counts`,
  column: `reads`,
  lock: 293_0001,
}

/**
 * An AI feature's monthly counts, the review's by default. A reservation locks the counts, reads
 * the household's and the server's count for the month, and adds one only when both are under
 * their caps, all in one transaction: two calls at once cannot both take the last slot. A count is
 * never given back.
 */
export class PostgresAiReviewCounter implements AiReviewCounter {
  constructor(
    private readonly sql: postgres.Sql,
    private readonly counts: AiCountTable = AI_REVIEW_COUNTS,
  ) {}

  async reserve(
    groupId: string,
    month: string,
    caps: { perHousehold: number; server: number },
  ): Promise<`ok` | `household` | `server`> {
    return await this.sql.begin(async (transaction: postgres.TransactionSql) => {
      const table = transaction(this.counts.table)
      const column = transaction(this.counts.column)
      await transaction`SELECT pg_advisory_xact_lock(${this.counts.lock})`
      const [row] = await transaction<{ household: number; server: number }[]>`
        SELECT
          COALESCE(sum(${column}) FILTER (WHERE group_id = ${groupId}), 0)::int AS household,
          COALESCE(sum(${column}), 0)::int AS server
        FROM ${table} WHERE month = ${month}::date
      `
      if (row.household >= caps.perHousehold) return `household`
      if (row.server >= caps.server) return `server`
      await transaction`
        INSERT INTO ${table} (group_id, month, ${column})
        VALUES (${groupId}, ${month}::date, 1)
        ON CONFLICT (group_id, month) DO UPDATE SET ${column} = ${table}.${column} + 1
      `
      return `ok`
    })
  }
}

/**
 * The review's reads of names and repeating expenses. Each one selects only the columns a fact
 * needs: never a memo, an account or a person.
 */
export class PostgresInsightsSource implements InsightsSource {
  constructor(private readonly sql: postgres.Sql) {}

  async categories(groupId: string): Promise<InsightCategory[]> {
    return await this.sql<InsightCategory[]>`
      SELECT id, name, parent_id FROM categories WHERE group_id = ${groupId}
    `
  }

  async recurringExpenses(groupId: string): Promise<InsightRecurringRule[]> {
    const rows = await this.sql<(Omit<InsightRecurringRule, `amount`> & { amount: string })[]>`
      SELECT
        category_id, amount::text AS amount, currency, rrule,
        to_char(start_date, 'YYYY-MM-DD') AS start_date,
        to_char(end_date, 'YYYY-MM-DD') AS end_date,
        count,
        progress,
        ARRAY(SELECT to_char(day, 'YYYY-MM-DD') FROM unnest(skipped_dates) AS day ORDER BY day)
          AS skipped_dates,
        to_char(made_through, 'YYYY-MM-DD') AS made_through
      FROM recurring_rules
      WHERE group_id = ${groupId} AND deleted_at IS NULL AND paused_reason IS NULL
        AND kind = ${TransactionKind.EXPENSE}
    `
    return rows.map((row) => ({ ...row, amount: Number(row.amount) }))
  }
}
