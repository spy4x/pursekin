# The finance model

This page maps Pursekin's finance aggregates under `libs/domain/`: what each holds, what it points
at, how much of it works offline, and which function enforces each of its rules. The rules
themselves live in code. Each line here states one rule and links to the function or constant that
enforces it, so change the code first and this page after.

Notes, tags, blog, identity, groups, billing and the other folders under `libs/domain/` hold no
finance rules and are left out. Tags matter here only because an entry can carry them.

Every finance aggregate belongs to one household (a group). Every member reads it, and by default
an editor or above writes it, as in
[`assertCanWriteAccounts`](../../libs/domain/accounts/+lib.ts). An id from another household
answers "not found", the same as an id that does not exist.

## How they point at each other

| Aggregate    | Points at                                                | By                            |
| ------------ | -------------------------------------------------------- | ----------------------------- |
| accounts     | its own currency, an ISO 4217 code or a listed coin      | `currency`                    |
| categories   | its parent category                                      | `parentId`                    |
| transactions | one account, one category, parts' categories             | `accountId`, `categoryId`     |
| transfers    | two accounts                                             | `fromAccountId`/`toAccountId` |
| budgets      | one expense category, per month                          | `categoryId`                  |
| goals        | its currency only: its saved amount is typed by hand     | `currency`                    |
| recurring    | one account and one category, as an entry does           | `accountId`, `categoryId`     |
| positions    | one investment account                                   | `accountId`                   |
| imports      | the records a file makes, by the file's kind             | the kind's own ids            |

An amount is always a whole number of the currency's smallest unit, and an archived account or
category stays valid for the entries that already name it.

## Offline levels

The level says what the device keeps ([the three levels](../offline-data.md#the-three-levels)):
online only, offline-readable (the last list the server sent), or offline-writable (the list, and
create, edit and delete, which are queued).

| Level               | Aggregates                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------- |
| 1. Online only      | imports, insights, the Accounts screen's total, the deleted entries and deleted transfers |
| 2. Offline-readable | accounts, categories, budgets, goals, positions, recurring, household settings            |
| 3. Offline-writable | transactions, transfers                                                                   |

The overview's balances card keeps a saved copy of the household total, so that copy is
offline-readable. So is the month of money behind the categories page's preview cards.

Each section below names the file that proves its level.

## Accounts

[`libs/domain/accounts`](../../libs/domain/accounts/+lib.ts) holds a place where money sits: cash,
a bank or card, savings, an asset, a liability, a crypto account or an investment account. It has
one currency and a starting balance. The balance is derived by the server from the starting balance
and the live entries, never stored.

- Points at: the currency, an ISO 4217 code or a listed coin.
- Offline level 2: `accounts` in `READ_KEYS`
  ([`read-keys.ts`](../../apps/spa/src/state/read-keys.ts)), read through the device copy in
  [`accounts.ts`](../../apps/spa/src/state/accounts.ts). Writes need the server.

Rules:

- A crypto account holds a listed coin and every other kind an ISO 4217 currency:
  [`assertKindFitsCurrency`](../../libs/domain/accounts/+lib.ts).
- Only an asset or a liability has a value a person sets by hand, so revaluing a bank balance
  cannot hide missing entries: [`isValuedKind`](../../libs/domain/accounts/+lib.ts).
- Setting a value moves the starting balance by the difference and refuses an archived account:
  [`revaluedStartingBalance`](../../libs/domain/accounts/+lib.ts).
- A household holds at most 100 accounts, archived ones included:
  [`assertAccountRoom`](../../libs/domain/accounts/+lib.ts).
- A deleted account waits 30 days to be restored:
  [`ACCOUNT_RESTORE_DAYS`](../../libs/domain/accounts/+lib.ts).

### The household total

The total is owned by accounts. It converts every live account, archived ones included, to the
household's main currency and adds the integers. A balance with no rate or coin price is left out
and named, never counted as zero or at a rate of one. A sum past the safe integer range shows no
number. Assets and debts are split by the sign of each converted balance, never by account kind.
An investment account counts with its cash and its positions: each live position of a live
account is valued at its holding's latest stored price and converted with the stored rates like a
balance. A position with no price, or priced in a currency with no rate, is left out and counted
(`positionsLeftOut`); the oldest price date used is `priceDate`.

- Rule: [`householdTotal`](../../libs/domain/accounts/+lib.ts).
- Offline level 1 on the Accounts screen: the total is not in `READ_KEYS`, and
  [`household-total.ts`](../../apps/spa/src/state/household-total.ts) keeps it in memory only, so
  the card is left out when the read fails.
- Offline level 2 on the overview: the balances card's answer carries the total and is saved as a
  device copy under `READ_KEYS.overviewWidget` in
  [`overview.ts`](../../apps/spa/src/state/overview.ts).

## Categories

[`libs/domain/categories`](../../libs/domain/categories/+lib.ts) holds why money moved: an expense
or an income category with an icon and a colour. A category sits under at most one parent of the
same kind. It is archived, never deleted, so every past entry keeps it.

- Points at: its parent, by `parentId`.
- Offline level 2: `categories` in
  [`read-keys.ts`](../../apps/spa/src/state/read-keys.ts), read in
  [`categories.ts`](../../apps/spa/src/state/categories.ts).
- A preview card's "This month" comes from the `transaction.ledger` operation, asked for the
  current calendar month in the household's time zone:
  [`category-month.ts`](../../apps/spa/src/state/category-month.ts). A parent's figure holds its
  subcategories', and an expense category's is its spending less refunds. It is offline level 2
  too (`categoryMonth` in `read-keys.ts`); a copy of another month is never shown.

Rules:

- The tree is one level deep, a child has its parent's kind, a parent's kind is locked while it has
  children, and a sibling's name, compared folded, is unique:
  [`categoryProblem`](../../libs/domain/categories/+lib.ts) and
  [`assertNoCategoryProblem`](../../libs/domain/categories/+lib.ts).
- Archiving a parent archives its live children, and a child cannot come back before its parent:
  [`categoryArchivePlan`](../../libs/domain/categories/+lib.ts).
- A household holds at most 100 live and 1,000 stored categories:
  [`assertCategoryRoom`](../../libs/domain/categories/+lib.ts).
- Only an expense category carries a budget limit:
  [`canCarryLimit`](../../libs/domain/categories/+lib.ts).

## Transactions

[`libs/domain/transactions`](../../libs/domain/transactions/+lib.ts) holds the income and expense
entries. An entry keeps what was paid (`amount` in `currency`) next to what moved in the account
(`accountAmount` in the account's currency), so a later rate never rewrites it. It can carry up to
20 tags and be split across 2 to 20 parts, each with its own category.

- Points at: one account (`accountId`), one category (`categoryId`), each part's category, and its
  tags.
- Offline level 3:
  [`transactions-collection.ts`](../../apps/spa/src/offline/transactions-collection.ts) queues
  writes over the shared
  [`aggregate-collection.ts`](../../apps/spa/src/offline/aggregate-collection.ts), and
  [`transactions-cache.ts`](../../apps/spa/src/offline/transactions-cache.ts) keeps the list. The
  deleted list is online only.

Rules:

- The sign follows the kind. A manual account amount is stored as stated. Clearing it (`null` on
  an update) converts again at the rate of the entry's date. Otherwise, omitting it on an edit
  that changes none of amount, account, currency or date keeps the stored account amount:
  [`deriveAmounts`](../../libs/domain/transactions/+lib.ts).
- In the editor of an entry or a repeating entry, a new amount or currency drops the saved manual
  account amount unless the person typed another one:
  [`entryChange`](../../libs/domain/transactions/+lib.ts).
- An expense takes an expense category. An income takes an income category, or an expense one as a
  refund: [`categoryFitsKind`](../../libs/domain/transactions/+lib.ts).
- The account and category must be the household's, archived ones allowed:
  [`assertEntryReferences`](../../libs/domain/transactions/+lib.ts).
- A split has 2 to 20 parts, no category twice, amounts that add up to the entry's amount, and the
  entry's own category first:
  [`transactionPartsProblem`](../../libs/domain/transactions/+lib.ts).
- Each part's category is checked like the entry's, and parts left stale by an edit are refused:
  [`checkEntryParts`](../../libs/domain/transactions/+lib.ts).
- A new entry starts in the person's last account while it is open, else the default account, else
  the first open one: [`entryDefaults`](../../libs/domain/transactions/+lib.ts). It takes the last
  entry's category only while the account is that entry's, and never an archived one:
  [`prefillEntry`](../../apps/spa/src/state/transactions.ts).
- The ledger converts each row at its day's rate, leaves a currency with no rate out and names it,
  and counts an income in an expense category as a refund that lowers spending:
  [`summarizeLedger`](../../libs/domain/transactions/+lib.ts).
- A deleted entry waits 30 days to be restored:
  [`TRANSACTION_RESTORE_DAYS`](../../libs/domain/transactions/+lib.ts).

## Transfers

[`libs/domain/transfers`](../../libs/domain/transfers/+lib.ts) holds money moved between two
accounts of one household, as one record with two sides. It has no category and counts in no income
or spending figure. Across currencies both amounts are kept, so the rate the bank charged stays on
record.

- Points at: the account the money left (`fromAccountId`) and the one it reached (`toAccountId`).
- Offline level 3: [`transfers-collection.ts`](../../apps/spa/src/offline/transfers-collection.ts)
  over the shared
  [`aggregate-collection.ts`](../../apps/spa/src/offline/aggregate-collection.ts), and
  [`transfers-cache.ts`](../../apps/spa/src/offline/transfers-cache.ts). The deleted list is online
  only.

Rules:

- The two accounts differ and are the household's live accounts, archived ones allowed:
  [`assertTransferReferences`](../../libs/domain/transfers/+lib.ts).
- In one currency the received amount is the sent amount, so the total cannot drift:
  [`assertOneCurrencyAmounts`](../../libs/domain/transfers/+lib.ts).
- Across currencies the received amount is as stated, kept when omitted on an edit that changes
  none of accounts, sent amount or date, or converted at the rate of the transfer's date (never
  today's) when cleared (`null` on an update) or when the money or date changes:
  [`deriveTransferAmounts`](../../libs/domain/transfers/+lib.ts).

## Budgets

[`libs/domain/budgets`](../../libs/domain/budgets/+lib.ts) holds a monthly limit on an expense
category. A row holds one category's amount from one month on, so changing November leaves October
as it was. A household budgets either by monthly limits (the default) or by envelopes, and the
method switches from a month on. Balances are computed from the ledger on every read, never stored.

- Points at: one expense category per row, by `categoryId`. A subcategory's limit is bounded by its
  parent's.
- Offline level 2: `budgets` and `budgetMethod` in
  [`read-keys.ts`](../../apps/spa/src/state/read-keys.ts), read in
  [`budgets.ts`](../../apps/spa/src/state/budgets.ts) and
  [`budget-method.ts`](../../apps/spa/src/state/budget-method.ts).

Rules:

- An income category takes no limit, and an archived one takes no new amount but may lose its
  limit: [`assertBudgetCategory`](../../libs/domain/budgets/+lib.ts).
- Under envelopes, money moves out of an archived category's envelope but never into one:
  [`BudgetRepository.move`](../../libs/domain/budgets/+lib.ts).
- A move or an assignment changes only the category's own envelope, so both dialogs show a parent
  without its subcategories, while its row on the page shows them together:
  [`ownFigures`](../../libs/domain/budgets/+lib.ts).
- A subcategory's limit may not pass its parent's less its siblings', and a parent's own limit may
  not fall below its children's sum: [`assertBudgetFits`](../../libs/domain/budgets/+lib.ts) and
  [`budgetAllowance`](../../libs/domain/budgets/+lib.ts).
- A bar is green below 80%, yellow from 80%, orange from 95% up to the limit, and red past it:
  [`budgetBand`](../../libs/domain/budgets/+lib.ts).
- A month's bars take their spending from the ledger, and a limit never carries what an earlier
  month left unspent: [`budgetMonth`](../../libs/domain/budgets/+lib.ts).
- Only an admin or the owner switches the method:
  [`assertCanSetBudgetMethod`](../../libs/domain/budgets/+lib.ts). A month's method is the latest
  switch at or before it: [`budgetMethodAt`](../../libs/domain/budgets/+lib.ts).
- Under envelopes, an envelope's balance rolls over when above zero, and an overspent one starts
  the next month at zero:
  [`envelopeMonth`](../../libs/domain/budgets/+lib.ts). The run reads back at most 60 months:
  [`envelopeRunStart`](../../libs/domain/budgets/+lib.ts).
- What is over or left in a month: [`budgetStanding`](../../libs/domain/budgets/+lib.ts) and
  [`budgetLeft`](../../libs/domain/budgets/+lib.ts).

## Goals

[`libs/domain/goals`](../../libs/domain/goals/+lib.ts) holds what a household saves towards: a
name, a target amount, an optional target date and a saved amount.

- Points at: nothing. No account's balance feeds the saved amount, which a person types and which
  may pass the target ([`Goal`](../../libs/domain/goals/+lib.ts)).
- Offline level 2: `goals` in [`read-keys.ts`](../../apps/spa/src/state/read-keys.ts), read in
  [`goals.ts`](../../apps/spa/src/state/goals.ts).

Rule: a household holds at most 100 goals:
[`assertGoalRoom`](../../libs/domain/goals/+lib.ts).

## Recurring rules

[`libs/domain/recurring`](../../libs/domain/recurring/+lib.ts) holds an entry a household writes
again on a schedule: the entry's fields, a repeat, a start date and an optional end date or count.
An hourly job makes each occurrence's entry once its day has begun in the household's time zone.
Changing a rule changes only entries not made yet, and deleting it keeps the entries it made.

- Points at: one account and one category, as an entry does.
- Offline level 2: [`recurring-rules.ts`](../../apps/spa/src/offline/recurring-rules.ts) keeps the
  rules and writes only online.

Rules:

- The rule's account and category are checked like an entry's:
  [`assertRuleReferences`](../../libs/domain/recurring/+lib.ts).
- The job makes the dates after the last one made, through today, skipped dates left out, at most
  100 per household per run: [`dueOccurrences`](../../libs/domain/recurring/+lib.ts).
- A rule with a count that is used up is never due again:
  [`countUsedUp`](../../libs/domain/recurring/+lib.ts).
- A change of schedule (start, repeat, end date or count) keeps what the old one used of the count,
  skipped dates included: [`progressAfterEdit`](../../libs/domain/recurring/+lib.ts).
- A date can be skipped only if it is an occurrence:
  [`skipDate`](../../libs/domain/recurring/+lib.ts).
- The job pauses a rule when its author cannot write, or its account or category is archived or
  gone: [`pauseReasonOf`](../../libs/domain/recurring/+lib.ts).
  Saving a rule paused for its author's lost access transfers it to the person saving it.
  Reminders resume immediately. The job skips dates through today in the household's time zone.
- The next dates a screen lists are computed on the device:
  [`upcomingDates`](../../libs/domain/recurring/+lib.ts).

## Imports

[`libs/domain/imports`](../../libs/domain/imports/+lib.ts) holds the shared life of a file import:
upload, read, column mapping, check, save as one batch, undo. What a file holds and what a row
becomes belongs to the import kind. The finance kinds are the bank statement, the app history and
the positions kinds ([the imports guide](../imports.md)).

- Points at: the records its kind makes, such as entries or positions.
- Offline level 1: nothing under `apps/spa/src/offline/` or in `READ_KEYS` holds an import.

Rules:

- Only the person who started an import, or an admin or the owner, can see it:
  [`assertCanSeeImport`](../../libs/domain/imports/+lib.ts).
- The bank statement kind takes 5,000 rows, and the app history kind 20,000:
  [`BANK_STATEMENT_IMPORT_KIND`](../../libs/domain/transactions/+lib.ts) and
  [`APP_HISTORY_IMPORT_KIND`](../../libs/domain/transactions/+lib.ts).
- A statement row matches a transfer side within 3 days:
  [`TRANSFER_MATCH_DAYS`](../../libs/domain/transactions/+lib.ts).

## Positions

[`libs/domain/positions`](../../libs/domain/positions/+lib.ts) holds what an investment account
owns: a ticker, an exchange, a quantity and an average cost. A position has no price or value of
its own. The daily job stores prices, and the value is computed from them.

- Points at: one investment account, by `accountId`.
- Offline level 2: `positions` in [`read-keys.ts`](../../apps/spa/src/state/read-keys.ts), read in
  [`positions.ts`](../../apps/spa/src/state/positions.ts).

Rules:

- An account holds at most 500 live positions:
  [`assertPositionRoom`](../../libs/domain/positions/+lib.ts).
- A quantity is stored without trailing zeros:
  [`normalizeQuantity`](../../libs/domain/positions/+lib.ts).
- A value is the quantity times the stored price, rounded once, or a stated reason why there is
  none, never zero in its place: [`positionValue`](../../libs/domain/positions/+lib.ts).
- A price is stale when older than the last weekday before today:
  [`lastTradingDay`](../../libs/domain/positions/+lib.ts).

## Money

[`libs/domain/money`](../../libs/domain/money/+lib.ts) holds the shared value types: the household's
main currency, the listed coins, and how amounts are scaled and converted. Rates and prices are
reference data the daily job fetches, and a household never writes one
([exchange rates](exchange-rates.md)).

- Points at: nothing. Accounts, entries, transfers, budgets and positions all use it.
- Offline level 2: `householdSettings` in
  [`read-keys.ts`](../../apps/spa/src/state/read-keys.ts), read in
  [`household-settings.ts`](../../apps/spa/src/state/household-settings.ts).

Rules:

- An amount is an integer in the smallest unit, scaled by the currency's own decimals, a coin's
  included, never by `Intl`'s guess: [`amountDecimals`](../../libs/domain/money/+lib.ts) and
  [`convertAmount`](../../libs/domain/money/+lib.ts).
- A coin is one of a fixed list, with at most 8 decimals so every amount stays a safe integer:
  [`COINS`](../../libs/domain/money/+lib.ts).
- A household that never chose a main currency uses the euro:
  [`DEFAULT_BASE_CURRENCY`](../../libs/domain/money/+lib.ts).
- A missing rate is a typed answer a screen names, never zero or one:
  [`RateLookup`](../../libs/domain/money/+lib.ts).

## Insights

[`libs/domain/insights`](../../libs/domain/insights/+lib.ts) derives the AI review from the
household's own figures. It stores no review, only a monthly count of reviews per household for
the monthly caps (the `ai_review_counts` table), and holds no rule about an amount.

- Points at: categories, budgets, recurring rules and the ledger, read-only.
- Offline level 1: no SPA store keeps a review.

Rules:

- The server computes every fact, and the model only picks and words them:
  [`buildInsightFacts`](../../libs/domain/insights/+lib.ts).
- A finding about a fact the server did not send is dropped:
  [`pickFindings`](../../libs/domain/insights/+lib.ts).
