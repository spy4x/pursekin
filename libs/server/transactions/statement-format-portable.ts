import type postgres from "postgres"
import {
  parseStatementFormatExportEntry,
  type StatementFormatExportEntry,
  statementFormatExportProblems,
} from "@domain/transactions"
import { portable } from "@server/groups/portable.ts"
import { uuidV7 } from "@spy4x/platform/universal/uuid"

/** Rows one statement writes: well under Postgres's 65,535 parameters at nine columns a row. */
const WRITE_BATCH = 1_000

/**
 * Saved bank statement formats in a household's export file: each header key, its column profile,
 * whether the AI read learned it and the masked sample it sent. Never the member who saved it. On
 * import each gets a new id and the importer as author.
 */
export const statementFormatPortable = portable<StatementFormatExportEntry>({
  kind: `statementFormats`,
  one: `saved statement format`,
  other: `saved statement formats`,
  parse: parseStatementFormatExportEntry,
  check: statementFormatExportProblems,
  async *read(sql, groupId) {
    yield await sql<StatementFormatExportEntry[]>`
      SELECT id, header_key, profile, learned_by_ai, masked_sample, created_at, updated_at
      FROM statement_formats WHERE group_id = ${groupId}
      ORDER BY header_key
    `
  },
  async write(sql, entries, context) {
    const ids = new Map<string, string>()
    const rows = entries.map((entry) => {
      const id = uuidV7()
      ids.set(entry.id, id)
      return {
        id,
        group_id: context.groupId,
        header_key: entry.headerKey,
        profile: sql.json(entry.profile as unknown as postgres.JSONValue),
        updated_by_user_id: context.actorId,
        learned_by_ai: entry.learnedByAi ?? false,
        masked_sample: entry.maskedSample ?? null,
        created_at: entry.createdAt,
        updated_at: entry.updatedAt,
      }
    })
    for (let start = 0; start < rows.length; start += WRITE_BATCH) {
      await sql`INSERT INTO statement_formats ${sql(rows.slice(start, start + WRITE_BATCH))}`
    }
    return ids
  },
})
