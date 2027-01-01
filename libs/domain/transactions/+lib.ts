/**
 * Transactions: a household's income and expense entries, copied from the accounts aggregate. An
 * entry belongs to one household (a group), moves money in one of its accounts and is sorted by one
 * of its categories. It keeps what was paid (`amount` in `currency`) next to what moved in the
 * account (`accountAmount` in the account's currency), so a later rate never rewrites it (R4).
 * Every member reads a household's entries and an editor or above writes them.
 * `docs/aggregates.md` walks through the files.
 */

export * from "./limits.ts"
export * from "./statement-ai.ts"
export * from "./clip.ts"
export * from "./entry-read.ts"
export * from "./transaction.ts"
export * from "./errors.ts"
export * from "./schemas.ts"
export * from "./fields.ts"
export * from "./commands.ts"
export * from "./ledger.ts"
export * from "./widgets.ts"
export * from "./ports.ts"
export * from "./export-file.ts"
export * from "./admin.ts"
