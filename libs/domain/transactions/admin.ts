/** How many calendar months the operator's entries page counts, the current one last. */
export const ADMIN_ENTRIES_MONTHS = 6

/** How many households the operator's entries page lists, the busiest in those months. */
export const ADMIN_ENTRIES_HOUSEHOLD_LIMIT = 20

/** How many UTC days the operator's chart of bot entries covers, today included. */
export const ADMIN_BOT_DAYS = 30

/** What an entry the Telegram bot saved was, the one thing kept about it besides its time. */
export enum BotEntryKind {
  EXPENSE = 1,
  INCOME = 2,
  TRANSFER = 3,
}

/**
 * Where the Telegram bot counts each entry it saves, so operators see how much the bot is used
 * (spy4x/pursekin#489). Keeps the entry's id, kind and time: no amount, account, category,
 * household or person.
 */
export interface BotEntryLog {
  /** Counts entry `id` once, however often a repeated Save records it again. */
  record(id: string, kind: BotEntryKind): Promise<void>
}

/** One UTC day of {@link AdminEntriesOverview.botDays}: how many entries the bot saved. */
export interface AdminBotDay {
  /** `YYYY-MM-DD`. */
  day: string
  entries: number
}

/** One calendar month of {@link AdminEntriesOverview}, by the entries' own date. */
export interface AdminEntriesMonth {
  /** `YYYY-MM`. */
  month: string
  entries: number
  /** Households with at least one entry in the month. */
  households: number
  /** Split entries dated in the month. */
  splitEntries: number
}

/** One household of {@link AdminEntriesOverview}: its counts and its last entry's day. */
export interface AdminEntriesHousehold {
  groupId: string
  groupName: string
  /** Every live entry the household has, whatever its date. */
  entries: number
  /** The household's live entries with at least one tag, whatever their date. */
  taggedEntries: number
  /** The household's live split entries, whatever their date. */
  splitEntries: number
  /** Entries per month, aligned to {@link AdminEntriesOverview.months}. */
  months: number[]
  /** `YYYY-MM-DD`, the latest date among its live entries. */
  lastEntryDate: string
}

/**
 * What the operator's entries page shows: counts and dates only. Never an amount, a currency, a
 * memo, an account, a category, a tag's name or a person: they say what a household spends and on
 * what. Deleted entries count nowhere.
 */
export interface AdminEntriesOverview {
  /** Live entries across every household. */
  entries: number
  /** Households with at least one live entry. */
  households: number
  /** Live entries with at least one tag, each counted once however many tags it has. */
  taggedEntries: number
  /** Live split entries, each counted once however many parts it has. */
  splitEntries: number
  /** `YYYY-MM-DD`, the latest date among live entries, or `null` when there are none. */
  lastEntryDate: string | null
  /** The last {@link ADMIN_ENTRIES_MONTHS} calendar months in UTC, oldest first, each present. */
  months: AdminEntriesMonth[]
  /**
   * At most {@link ADMIN_ENTRIES_HOUSEHOLD_LIMIT} households: the most entries in those months
   * first, then the most entries overall, then by id.
   */
  topHouseholds: AdminEntriesHousehold[]
  /**
   * Entries saved through the Telegram bot per UTC day of saving, oldest first, the last
   * {@link ADMIN_BOT_DAYS} days ending today, each present. An entry deleted later still counts:
   * this measures use of the bot, not the ledger.
   */
  botDays: AdminBotDay[]
}
