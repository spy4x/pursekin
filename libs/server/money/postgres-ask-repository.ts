import type postgres from "postgres"
import type {
  AskCategory,
  AskCounter,
  AskCurrencyTotal,
  AskEntry,
  AskEntryPart,
  AskSearchResult,
  AskSearchSource,
  ResolvedAskPlan,
} from "@domain/ask"
import { TransactionKind } from "@domain/transactions"

/** Advisory lock key serializing Ask Pursekin reservations so caps cannot race. */
const AI_ASK_LOCK = 294_0001

/** Escapes LIKE metacharacters (`\`, `%`, `_`) and wraps `term` for substring `ILIKE` matching. */
export function escapeLikePattern(term: string): string {
  return `%${term.replaceAll(`\\`, `\\\\`).replaceAll(`%`, `\\%`).replaceAll(`_`, `\\_`)}%`
}

/**
 * Ask Pursekin's monthly per-household counter (`ai_ask_counts`) and daily household-free total
 * (`ai_ask_daily`). Both tables are incremented in one transaction after checking both caps under
 * an advisory lock; refusals touch neither table and counts are never refunded.
 */
export class PostgresAskCounter implements AskCounter {
  constructor(private readonly sql: postgres.Sql) {}

  async reserve(
    groupId: string,
    month: string,
    day: string,
    caps: { perHousehold: number; server: number },
  ): Promise<`ok` | `household` | `server`> {
    return await this.sql.begin(async (transaction: postgres.TransactionSql) => {
      await transaction`SELECT pg_advisory_xact_lock(${AI_ASK_LOCK})`
      const [row] = await transaction<{ household: number; server: number }[]>`
        SELECT
          COALESCE(sum(questions) FILTER (WHERE group_id = ${groupId}), 0)::int AS household,
          COALESCE(sum(questions), 0)::int AS server
        FROM ai_ask_counts WHERE month = ${month}::date
      `
      if (row.household >= caps.perHousehold) return `household`
      if (row.server >= caps.server) return `server`
      await transaction`
        INSERT INTO ai_ask_counts (group_id, month, questions)
        VALUES (${groupId}, ${month}::date, 1)
        ON CONFLICT (group_id, month) DO UPDATE SET questions = ai_ask_counts.questions + 1
      `
      await transaction`
        INSERT INTO ai_ask_daily (day, questions)
        VALUES (${day}::date, 1)
        ON CONFLICT (day) DO UPDATE SET questions = ai_ask_daily.questions + 1
      `
      return `ok`
    })
  }
}

interface TotalRow {
  currency: string
  count: number
  income: string
  expense: string
}

interface EntryRow {
  id: string
  date: string
  kind: TransactionKind
  amount: string
  currency: string
  categoryName: string
  accountName: string
  memo: string
}

interface PartRow {
  transactionId: string
  categoryName: string
  amount: string
}

interface TagRow {
  transactionId: string
  name: string
}

/**
 * Household-scoped live transaction search for Ask Pursekin. Every query, join and subquery
 * constrains `group_id = $groupId` and `t.deleted_at IS NULL`, and totals and entries are read
 * from one repeatable-read snapshot so counts and rows stay consistent.
 */
export class PostgresAskSearchSource implements AskSearchSource {
  constructor(private readonly sql: postgres.Sql) {}

  async categories(groupId: string): Promise<AskCategory[]> {
    return await this.sql<AskCategory[]>`
      SELECT id, name, parent_id, kind FROM categories
      WHERE group_id = ${groupId}
      ORDER BY name
    `
  }

  async search(groupId: string, plan: ResolvedAskPlan, limit: number): Promise<AskSearchResult> {
    const patterns = plan.terms.map(escapeLikePattern)
    return await this.sql.begin(
      `isolation level repeatable read read only`,
      async (transaction: postgres.TransactionSql) => {
        const termsClause = patterns.length > 0
          ? transaction`AND EXISTS (
            SELECT 1 FROM unnest(${patterns}::text[]) AS p(pat)
            WHERE t.memo ILIKE p.pat ESCAPE '\\'
              OR c.name ILIKE p.pat ESCAPE '\\'
              OR EXISTS (
                SELECT 1 FROM transaction_parts tp
                JOIN categories pc ON pc.group_id = ${groupId} AND pc.id = tp.category_id
                WHERE tp.transaction_id = t.id AND tp.group_id = ${groupId}
                  AND pc.name ILIKE p.pat ESCAPE '\\'
              )
              OR EXISTS (
                SELECT 1 FROM transaction_tags tt
                JOIN tags tg ON tg.group_id = ${groupId} AND tg.id = tt.tag_id
                WHERE tt.transaction_id = t.id AND tg.group_id = ${groupId}
                  AND tg.name ILIKE p.pat ESCAPE '\\'
              )
          )`
          : transaction``
        const categoryClause = plan.categoryIds.length > 0
          ? transaction`AND (
            t.category_id = ANY(${plan.categoryIds}::uuid[])
            OR EXISTS (
              SELECT 1 FROM transaction_parts tp
              WHERE tp.transaction_id = t.id AND tp.group_id = ${groupId}
                AND tp.category_id = ANY(${plan.categoryIds}::uuid[])
            )
          )`
          : transaction``
        const kindClause = plan.kind !== null
          ? transaction`AND t.kind = ${plan.kind}`
          : transaction``
        const fromClause = plan.from !== null
          ? transaction`AND t.date >= ${plan.from}::date`
          : transaction``
        const toClause = plan.to !== null
          ? transaction`AND t.date <= ${plan.to}::date`
          : transaction``
        const whereClause = transaction`
          WHERE t.group_id = ${groupId} AND t.deleted_at IS NULL
          ${termsClause}
          ${categoryClause}
          ${kindClause}
          ${fromClause}
          ${toClause}
        `

        const totalRows = await transaction<TotalRow[]>`
          SELECT
            t.currency,
            count(*)::int AS count,
            COALESCE(sum(t.amount) FILTER (WHERE t.kind = ${TransactionKind.INCOME}), 0)::text
              AS income,
            COALESCE(-sum(t.amount) FILTER (WHERE t.kind = ${TransactionKind.EXPENSE}), 0)::text
              AS expense
          FROM transactions t
          JOIN accounts a ON a.group_id = ${groupId} AND a.id = t.account_id
          JOIN categories c ON c.group_id = ${groupId} AND c.id = t.category_id
          ${whereClause}
          GROUP BY t.currency
          ORDER BY t.currency
        `
        const totals: AskCurrencyTotal[] = totalRows.map((row) => {
          const income = Number(row.income)
          const expense = Number(row.expense)
          return {
            currency: row.currency,
            count: row.count,
            income,
            expense,
            net: income - expense,
          }
        })
        const matchedCount = totals.reduce((sum, item) => sum + item.count, 0)
        if (matchedCount === 0 || limit <= 0) {
          return { entries: [], matchedCount, totals }
        }

        const entryRows = await transaction<EntryRow[]>`
          SELECT
            t.id,
            to_char(t.date, 'YYYY-MM-DD') AS date,
            t.kind,
            t.amount::text AS amount,
            t.currency,
            c.name AS category_name,
            a.name AS account_name,
            t.memo
          FROM transactions t
          JOIN accounts a ON a.group_id = ${groupId} AND a.id = t.account_id
          JOIN categories c ON c.group_id = ${groupId} AND c.id = t.category_id
          ${whereClause}
          ORDER BY t.date DESC, t.id DESC
          LIMIT ${limit}
        `
        const ids = entryRows.map((row) => row.id)
        const partRows = await transaction<PartRow[]>`
          SELECT tp.transaction_id, pc.name AS category_name, tp.amount::text AS amount
          FROM transaction_parts tp
          JOIN categories pc ON pc.group_id = ${groupId} AND pc.id = tp.category_id
          WHERE tp.group_id = ${groupId} AND tp.transaction_id = ANY(${ids}::uuid[])
          ORDER BY tp.transaction_id, tp.position
        `
        const tagRows = await transaction<TagRow[]>`
          SELECT tt.transaction_id, tg.name
          FROM transaction_tags tt
          JOIN tags tg ON tg.group_id = ${groupId} AND tg.id = tt.tag_id
          WHERE tg.group_id = ${groupId} AND tt.transaction_id = ANY(${ids}::uuid[])
          ORDER BY tt.transaction_id, tg.name
        `
        const partsById = new Map<string, AskEntryPart[]>()
        for (const row of partRows) {
          const list = partsById.get(row.transactionId)
          const part = { categoryName: row.categoryName, amount: Number(row.amount) }
          if (list) list.push(part)
          else partsById.set(row.transactionId, [part])
        }
        const tagsById = new Map<string, string[]>()
        for (const row of tagRows) {
          const list = tagsById.get(row.transactionId)
          if (list) list.push(row.name)
          else tagsById.set(row.transactionId, [row.name])
        }
        const entries: AskEntry[] = entryRows.map((row) => ({
          id: row.id,
          date: row.date,
          kind: row.kind,
          amount: Number(row.amount),
          currency: row.currency,
          categoryName: row.categoryName,
          accountName: row.accountName,
          memo: row.memo,
          parts: partsById.get(row.id) ?? [],
          tags: tagsById.get(row.id) ?? [],
        }))
        return { entries, matchedCount, totals }
      },
    )
  }
}
