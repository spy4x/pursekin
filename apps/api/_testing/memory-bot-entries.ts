import type { BotEntryKind, BotEntryLog } from "@domain/transactions"

/**
 * The bot's entry count in memory: every call in order, so a test sees what the bot recorded and
 * when it recorded nothing. Keeping each id once is the table's job, tested against Postgres.
 */
export function memoryBotEntries(): BotEntryLog & { calls: { id: string; kind: BotEntryKind }[] } {
  const calls: { id: string; kind: BotEntryKind }[] = []
  return {
    calls,
    record: (id, kind) => (calls.push({ id, kind }), Promise.resolve()),
  }
}
