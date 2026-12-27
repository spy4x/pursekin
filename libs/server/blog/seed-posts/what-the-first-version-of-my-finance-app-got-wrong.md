---
slug: what-the-first-version-of-my-finance-app-got-wrong
language: en
title: "What the first version of my finance app got wrong"
seoTitle: "What the first version of my finance app got wrong"
description: "It turned ¥100,000 into ¥10,000,000 and showed one expense as three numbers. Five bugs from my first finance app, with the old code and what replaced it."
tldr:
  - "A default of two decimals turned a ¥100,000 account into ¥10,000,000, and a unit test agreed with it."
  - "Each dashboard widget did its own sum, so one expense showed up as three different numbers."
  - "None of the five bugs showed an error. Each put a wrong number on the screen with full confidence."
  - "The rebuild kept the money rules and none of the code, and it still managed a decimals bug of its own."
topic: Scars
intro: "The first version of my finance app counted a ¥100,000 account as ten million yen. I threw the code away, kept the rules it taught me, and built the app again."
relatedFeature: multi-currency
cover: covers/what-the-first-version-of-my-finance-app-got-wrong.svg
coverAlt: "A shop till with one apple on the counter and three displays, each showing a different pile of coins."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T06:00:00Z
newsletter: false
devto: false
---

The first version of my finance app had one habit behind its worst bugs: when it didn't know
something, it guessed, and it showed the guess as a fact. It guessed how many decimals a currency
has. It guessed that a missing exchange rate was nothing to worry about. Then it drew a nice chart.

I make Pursekin, a finance tracker for households that use more than one currency. The first one was
called Financy, and I worked on it, on and off, from April 2025 to October 2026. Its code is still
public on [a frozen branch](https://github.com/spy4x/pursekin/tree/legacy), so you can check everything below.
The second commit is called "WIP" and the third starts with "WIP2", which tells you what kind of
story this is.

## What did the first version do?

On paper, plenty. It had accounts in several currencies, transfers, monthly limits per category, a
dashboard, live updates between devices and a Telegram bot.

Its README promised "Every currency, one total." A few paragraphs away, the same README said it
wasn't ready for everyday use and sent you to Actual Budget or Firefly III. The second part was
accurate.

## Why did ¥100,000 become ¥10,000,000?

You create a yen account and type a starting balance of ¥100,000. The app shows ¥10,000,000. In
[the bug report](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/DASHBOARD_ISSUES.md#L26),
a household worth about $2,510 sees a total of $92,359.10. It was the most successful investment
the app ever made.

The amount is stored as a whole number of the currency's smallest unit, which is right. A dollar has
100 cents. A yen has no smaller coin, so ¥100,000 should be stored as 100000. This is
[the function that did the storing](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/libs/shared/helpers/format.ts#L159):

```ts
export function parseCurrencyInput(value: string, decimals = 2): number | null {
  // …
  const multiplier = Math.pow(10, decimals)
  return Math.round(parsed * multiplier)
}
```

`decimals = 2` is the bug. The account form forgot to pass the second argument, TypeScript saw
nothing wrong, and every yen was multiplied by 100.

There was a unit test, too. It said that "12" becomes 1200, which is true for dollars, and it never
mentioned yen. The bug report proudly noted that the unit tests were passing.

[The fix](https://github.com/spy4x/pursekin/commit/fd34b2db1e7b78a85b4089c4c50d231934fc0383) passed
the currency's decimals from the forms, as `decimalPlaces ?? 2`. So the guess survived its own bug
fix. It just moved a few characters to the right.

In the rebuild, the number of decimals comes from
[the currency code](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/money/+lib.ts#L64),
and there is no default to forget. A
[browser test](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/e2e/accounts.e2e.ts#L297)
types yen, dollars and Bahraini dinars (three decimals, a lovely currency for finding bugs) into the
real form and reads them back.

If you take one thing from this: a default argument is fine for a page size. For anything that
changes what a number means, make the caller say it.

## Why did one expense have three different totals?

Someone buys groceries for ¥10,000. One screen then
[shows that expense](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/DASHBOARD_ISSUES.md#L203)
as $9,049.77 in the overview, $10,000.00 in the trends chart, and ¥1,000,000 in the table. The right
answer was about $65.

![One bag of groceries on a round table, surrounded by three crystal balls. Each foretells a different price for it: one coin, a few stacks, a small fortune.](/shots/blog-three-crystal-balls.svg)

Part of that is the yen bug again. The rest is that each widget did its own arithmetic. This is
[the trends chart](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/apps/web/src/routes/dashboard/components/monthly-spending-trends.tsx#L37):

```ts
.reduce((sum, txn) => sum + Math.abs(txn.amount), 0)
```

It adds yen to dollars and calls the result dollars. The categories and the budget bars had their
own copies of the same line. The overview did convert, which made it the odd one out.

The report couldn't explain the $9,049.77. I can: it's what you get at 110.5 yen to the dollar, while
the real rate was about 154. That 110.5 came from
[a database migration](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/libs/server/db/migrations/2025_07_04_1710_populate_initial_exchange_rates.sql#L3)
with this comment on top: "These are sample rates and should be updated with real data from APIs".
Should, yes.

Today [one function](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/transactions/ledger.ts#L76)
adds up income and spending. It converts each entry at the rate of its own day, rounds once, and
adds whole numbers. The budgets read their spending from the same ledger. If it's wrong, it's wrong
everywhere at once. That's no easier to notice, but there is one place to test and one place to fix.

## Why was every budget overspent in "This year"?

Set a grocery limit of $500 a month, then switch the dashboard to the current year. By summer your
budget bar would be deep in the red, even if you had never missed a month.

In July 2025
[one commit](https://github.com/spy4x/pursekin/commit/30b21ef63ec56763e6dbe734cfe4df70fae7f86b) added
a date range to the whole dashboard. The budget bars got it as well:

```ts
const range = dashboard.current
// …
txnDate >= range.startDate &&
txnDate <= range.endDate &&
```

The spending now followed the range. The limit next to it was still `cat.monthlyLimit`. Twelve
months of groceries against one month of money.

Nobody wrote a wrong line here. Each half made sense, and the change that broke them apart was a
good feature. The name even had "monthly" in it, waving.

The new budgets widget
[always picks one calendar month](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/budgets/+lib.ts#L1165),
whatever range you choose. On 16 November, "This year" shows November. The tests spell that out,
because the next good feature is always on its way. You can see how
[budgets](/features/budgets) work today.

## Where did the account without an exchange rate go?

Say you keep some money in a currency the app has no rate for. Your total goes down by that whole
account, and nothing on the card tells you.

Here is
[the total](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/apps/web/src/routes/dashboard/components/financial-overview-cards.tsx#L43):

```ts
const converted = exchangeRate.convertAmount(balance, acc.currencyId, baseCurrencyId)
return converted === null ? sum : sum + converted
```

The converter did its job and returned `null`, which means "I don't know". The next line turned "I
don't know" into "zero". Those are very different answers when somebody asks how much money you
have.

The new total names what it skipped: "Leaves out 1 account: no exchange rate for … yet." The
[exchange rate docs](/docs/exchange-rates) say where the rates come from. An
incomplete total with a label is useful. An incomplete total without one is a small lie with good
typography.

## What happened when you edited a transfer?

You sent $100 from a dollar account to a yen account, then remembered it was $200 and fixed it. The
dollar side becomes $200. The yen side would become ¥20,000, when at 154 yen to the dollar it should
be about ¥30,800.

This one comes from reading the old code; the bug report never got that far. The old app stored a
transfer as two linked transactions, and
[editing one copied its number to the other](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/apps/api/cqrs/command-handlers/transaction-update.ts#L119):

```ts
const absoluteNewAmount = Math.abs(newAmount)
const linkedAmount = linkedDirection === TransactionDirection.MONEY_OUT
  ? -absoluteNewAmount
  : absoluteNewAmount
```

$200 is stored as 20000 cents, and 20000 is then written down as yen. The
currency never comes up.

It's the nastiest of the five because the result looks so reasonable. You would catch ten million
yen in a second. ¥20,000 could sit in your history for years.

In the new version a [transfer](/features/transfers) is
[one record with two sides](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/transfers/+lib.ts#L313).
Change what you sent, and what arrived is worked out again at the rate of the transfer's date. If
you typed what your bank really paid out, it's kept as you typed it. If there's no rate, the form
asks.

## Why start over when you can fix five bugs?

Because the bugs were the part I could see. When I began the rebuild,
[I wrote](https://seedsaas.com/blog/rebuilding-financy-on-seed-part-1) that the old app had "code I
no longer trust": a lot of it was written quickly with the AI models of the day, and the structure,
the state handling and the sync would all have had to change. That's most of an app.

AI agents write most of the new code too, so "better models" would be a weak answer. What changed is
the order of work: a money rule becomes a test before the code exists, and every change gets its own
review before it merges, usually by another agent.

The rest was unfinished: password reset, member invitations, roles. I had already built those parts
in [Seed](https://seedsaas.com), my open-source starter for web apps.

![A checklist rides a hand truck from a ruin, propped up with a plank, to a new house next door. Nothing else is being moved.](/shots/blog-rules-from-the-ruin.svg)

So on 3 November
[the new version began as a copy of Seed](https://github.com/spy4x/pursekin/pull/83). Not quite
eight weeks later, on 27 December,
[its cloud opened to everyone](https://github.com/spy4x/pursekin/pull/1033).
The old one had eighteen months, on and off, and got as far as "not ready for everyday use".

Eight weeks is short for an app that counts people's money. It was possible because sign-in,
households, roles and data export were already in Seed.

## What survived the rewrite?

The rules did, and none of the code. The project's
[own instructions](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/AGENTS.md)
say the old app is a reference for what the product does and never for how.

Some of what came across:

- Money is a whole number of the currency's smallest unit.
- A transaction keeps the original amount next to the converted one.
- A balance is the starting balance plus the transactions.
- A transfer is neither income nor spending.

Each rule was treated as a suspicion first: write it as a test, then write new code that passes it.
The old app had many of these ideas right. It just didn't check that it followed them.

## Was the new one free of these bugs?

It wasn't. If a YNAB export in Indonesian rupiah said `Rp150,000`, the import would have saved
150.00, a thousand times too small. The importer saw a comma with three digits after it and guessed
it was a decimal mark.

It guessed. After all that.

[The fix and its test](https://github.com/spy4x/pursekin/pull/1045) are public. I don't believe it was the last one. If you want to
find the next before I do, [the source code is on GitHub](https://github.com/spy4x/pursekin). Bring
dinars.
