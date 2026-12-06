/**
 * The Telegram bot's count of the entries it saved, in `bot_entries` (spy4x/pursekin#489): the
 * entry's id, its kind and when. Reads no environment and imports no singleton.
 *
 * @module
 */

import type postgres from "postgres"
import type { BotEntryLog } from "@domain/transactions"

/**
 * A {@link BotEntryLog} over Postgres. The entry's id is the key, so a second Save of the same
 * talk inserts nothing and fails nothing.
 */
export function createBotEntryLog(sql: postgres.Sql): BotEntryLog {
  return {
    async record(id, kind) {
      await sql`INSERT INTO bot_entries (id, kind) VALUES (${id}, ${kind}) ON CONFLICT (id) DO NOTHING`
    },
  }
}
