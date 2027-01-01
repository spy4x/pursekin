import { IMPORT_FILE_MAX_BYTES, type ImportKindLimits } from "@domain/imports"

/** The longest memo, in characters, after trimming. */
export const TRANSACTION_MEMO_MAX_LENGTH = 500

/**
 * The most tags one entry carries, as many as a note's (`NOTE_TAG_MAX`): a request for more is
 * refused, not cut short.
 */
export const TRANSACTION_TAG_MAX = 20

/** The most parts one split entry has; a split has 2 to this many. */
export const TRANSACTION_PARTS_MAX = 20

/** How long a deleted entry waits to be restored before the worker removes it for good. */
export const TRANSACTION_RESTORE_DAYS = 30

/**
 * The largest amount of one entry, in the currency's smallest unit. The columns are `BIGINT` with
 * a `CHECK` on the same bound, so an amount always crosses JSON as an exact number (R1, R3).
 */
export const TRANSACTION_AMOUNT_MAX = Number.MAX_SAFE_INTEGER

/** How many deleted entries the deleted list shows at most, the latest deleted first. */
export const TRANSACTION_DELETED_LIST_MAX = 200

/** The longest bank reference an entry keeps, in characters (`transactions.bank_reference`). */
export const TRANSACTION_BANK_REFERENCE_MAX_LENGTH = 255

/**
 * The bank statement import kind's limits: OFX and QFX, QIF, CAMT.053, MT940 and a CSV a built-in
 * profile reads, and a PDF with a text layer, at most 5 MiB and 5,000 rows, the most a check
 * reviews. The server's kind (`libs/server/transactions/statement-import.ts`) and the import page
 * both read them.
 */
export const BANK_STATEMENT_IMPORT_KIND: ImportKindLimits = {
  id: `bank-statement`,
  accept: [`.csv`, `.ofx`, `.qfx`, `.qif`, `.xml`, `.sta`, `.mt940`, `.txt`, `.pdf`],
  maxBytes: 5 * 1024 * 1024,
  maxRows: 5_000,
  planLimits: { maxTransactions: `upload` },
}

/**
 * The app history import kind's limits: Firefly III's transactions CSV, YNAB's export (the zip or
 * its register, CSV or TSV), Actual Budget's export zip and the CSV exports of Wallet by
 * BudgetBakers, Toshl, Spendee, Cashew and Zenmoney, at most the generic 5 MiB and 20,000 rows. A
 * check reviews only the first 5,000 (`IMPORT_REVIEW_ROWS_MAX`); a save reviews every row. The
 * server's kind is `libs/server/transactions/history-import.ts`.
 */
export const APP_HISTORY_IMPORT_KIND: ImportKindLimits = {
  id: `app-history`,
  accept: [`.csv`, `.tsv`, `.zip`],
  maxBytes: IMPORT_FILE_MAX_BYTES,
  maxRows: 20_000,
  // Which accounts and categories a file needs is known only once its rows are matched.
  planLimits: { maxTransactions: `upload`, maxAccounts: `save`, maxCategories: `save` },
}

/**
 * How far apart, in days, a statement row and a transfer side may be to match. The site says this
 * number in every language (`apps/mpa/transfer-days.test.ts`).
 */
export const TRANSFER_MATCH_DAYS = 3

/** The longest period the ledger reads at once, in days: a year, a leap year included. */
export const LEDGER_MAX_DAYS = 366
