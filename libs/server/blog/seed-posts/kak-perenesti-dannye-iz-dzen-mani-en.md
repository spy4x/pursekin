---
slug: kak-perenesti-dannye-iz-dzen-mani-en
language: en
translationOf: kak-perenesti-dannye-iz-dzen-mani
title: "How to leave Zenmoney without losing your history"
seoTitle: "Export Zenmoney to an open-source budget app"
description: "Export Zenmoney to an open-source budget app: get the CSV, move one month first, and run the check that catches transfers disguised as spending."
tldr:
  - "Export from Zenmoney's phone app: More, Settings, Export transactions to CSV."
  - "Move one finished month and check it. Load the rest of the years once that month adds up."
  - "Check spending separately from balances. A transfer split in two leaves every balance right and the spending wrong."
  - "If automatic bank sync is why you open the app, stay on Zenmoney."
topic: Questions
intro: "To export Zenmoney to an open-source budget app, save your transactions as a CSV file, import a single month, and compare balances, spending and transfers. If the month adds up, bring the rest. Matching balances alone prove less than you'd think."
coverAlt: "A ginger cat with a tiny blue suitcase is the first to step into a new house. The boxes and the potted plant wait on the porch for the verdict."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T05:01:00Z
newsletter: false
devto: false
---

In Russia, the cat enters a new home first and the furniture waits for its opinion. It's a good way
to move your money records too. Send one month over the threshold and keep the other ten years on the
porch.

I make Pursekin, one of the apps below, so I'm refereeing a match I'm also playing in. That's why
every claim about someone else's app has a link, all checked on 28 December 2026. I ran files in
Zenmoney's format through Pursekin's importer only. What I say about Actual Budget and Firefly III
comes from their documentation.

## When should you stay on Zenmoney?

When yesterday's groceries appear in the app by themselves and you'd like that to continue.
Zenmoney [loads transactions from the banks you connect][zen-ai], and its list has over two hundred
banks in several countries.

Pursekin connects to no bank at all. You download a statement and import it, every time, forever. If
your last attempt at manual tracking lasted until Thursday, count that before you move.

Leaving makes sense if you want open source code, your data on your own server, or shared books where
each person has their own login. The feature-by-feature version is on a separate page:
[Zenmoney and Pursekin side by side](/alternatives/zenmoney-alternative).

## Which open-source budget app can take the file?

Two questions decide how the move goes. Does the app recognise a transfer between your own accounts?
And what does it do with a second currency?

| App                   | Zenmoney's file                                                                            | Transfers                                                   | Two currencies                                  | Licence  |
| --------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------- | -------- |
| [Actual Budget][act]  | [CSV into one account at a time][act-imp], you map the columns                             | [Can match the second entry on import][act-tr]              | [Has no notion of currency][act-cur]            | MIT      |
| [Firefly III][ff]     | [CSV through the separate Data Importer][ff-file], you [give each column a role][ff-roles] | [Recognised if both accounts already exist as yours][ff-tr] | [Keeps both amounts of a transfer][ff-cur]      | AGPL-3.0 |
| [Pursekin][pk] (mine) | [Recognised as it is](/features/import)                                                    | Recognised when the row names both accounts                 | Keeps both amounts, if the account names differ | AGPL-3.0 |

**Actual Budget** is a lovely choice if you live in one currency and like envelope budgeting. You'll
have to cut the file up by account and, in each transfer row, keep only the side that belongs to the
account you're importing into. Import the first account and mark the transaction as a transfer
before you import the second account.

**Firefly III** suits people who enjoy writing rules and own a server on purpose. Create your
accounts first. If it doesn't know that Savings is yours, moving money there becomes an expense.

**Pursekin** I wrote for a household whose money sits in several currencies. It reads Zenmoney's
columns with no setup. It has no bank sync, no App Store app and no AI assistant.

## How do you export your data from Zenmoney?

1. Open the phone app and let it finish syncing.
2. Give every account its own name. If you have a ruble "Card" and a dollar "Card", make them
   "Card RUB" and "Card USD". The reason comes below, and it's a nasty one.
3. Go to [«Ещё» → «Настройки» → «Экспорт операций в CSV»][zen-export], which is More, Settings,
   Export transactions to CSV. Choose all the data. Some versions call the item just «Экспорт».
4. Save the file, make a copy, and leave the original alone from now on.

Use the phone, because Zenmoney's support [said five years ago][zen-web] that CSV download from the
website had stopped working. The web version still shows an Export item today; I haven't tried it. If
you do, don't filter by one account: a user [reported][zen-filter] that transfers then lose their
other side.

If Excel pours everything into one column, [import the file or use Text to Columns][zen-excel]. The
separator is a semicolon.

This file is years of your purchases in plain text. Be careful which chat you drop it into.

## Test a copy of one month first

Choose a finished month with at least one purchase and one transfer between your own accounts. A
currency exchange in it is a bonus.

1. In the copy, keep the first row with the column names and that month's rows. Save it as CSV.
2. From your bank statements, write down what each account held at the start and the end of the month.
3. In an empty Pursekin household, open Accounts, then the three-dot menu, then
   ["Import from another app"](/docs/import-from-another-app). Choose the copy. Check the preview and
   the rows marked for skipping before you save.
4. Set each account's starting balance. The columns Pursekin reads don't hold one, so new accounts
   begin at zero.
5. Compare the month using the worksheet below.

Note any discrepancies. "Undo import" removes the imported entries but leaves manual entries and any
changes to opening balances on existing accounts. Make corrections only after the full import.

Try it with that copy today; Zenmoney stays exactly where it is. Pursekin is free on
[your own server](/docs/self-host), and importing in the cloud needs a [paid plan](/pricing).

## Why do the balances match when the spending is wrong?

Take an invented November. The card starts with 50,000 rubles and savings with 100,000. The month has
one purchase, 2,400, and one transfer of 10,000 from the card to savings. Nobody lives like this,
which is how you can tell I made it up.

Paste this into cell A1 in Excel or Google Sheets:

```
Account	Start	Income	Spending	Transfers in	Transfers out	Should be	In the new app	Difference
Card	50000	0	2400	0	10000	=B2+C2-D2+E2-F2	37600	=H2-G2
Savings	100000	0	0	10000	0	=B3+C3-D3+E3-F3	110000	=H3-G3
Total	=B2+B3	=C2+C3	=D2+D3	=E2+E3	=F2+F3	=G2+G3	=H2+H3	=H4-G4
```

The card should end at 37,600 and savings at 110,000. Together they're down by 2,400, the price of
the groceries. In the Total row, transfers in and transfers out are equal.

Now suppose the transfer arrives as two unrelated entries, an expense on the card and an income in
savings. The author of [a script that analyses Zenmoney exports][zen-an] says Zenmoney often leaves
transfers between your accounts at different banks unlinked, so this is no exotic accident.

| What you check     | Transfer recognised | Transfer split in two |
| ------------------ | ------------------: | --------------------: |
| Card at the end    |              37,600 |                37,600 |
| Savings at the end |             110,000 |               110,000 |
| Income             |                   0 |                10,000 |
| Spending           |               2,400 |                12,400 |

The balances agree to the ruble. Meanwhile the report says that someone who bought 2,400 rubles of
groceries spent 12,400 and has a mysterious side job. So check two things: each account's balance and
the month's spending.

![A coin hops from one glass jar to another. Between them, a cash register has already printed a receipt that reaches the floor.](/shots/blog-pereezd-chek.svg)

In Actual, select the matching debit and credit in All accounts and choose [Make transfer][act-tr].
In Pursekin, replace the two entries with a single transfer after the full import. For dozens of
pairs, link them in Zenmoney before exporting.

## What goes wrong with two currencies and fees?

Changing 9,000 rubles into 100 dollars is a transfer. Rubles left, dollars arrived, and you spent
nothing. Give each currency its own Total row in the worksheet. A spreadsheet will happily add rubles
to dollars and never mention it.

Pursekin's importer has a [known bug][bug] in this area. This is what my test files did on
28 December 2026:

- **The accounts have different names.** 9,000 rubles out, 100 dollars in, one transfer. Correct.
- **Both accounts are called "Card".** No transfer. You get 9,000 rubles of spending, and the 100
  dollars land on the same ruble account, where the import skips them for being in the wrong currency.
  Hence the renaming.
- **The bank took a fee.** 10,100 rubles left the card and 10,000 arrived. That day Pursekin put 100
  too many into savings. This one is fixed: it now records a transfer of 10,000 and a 100 ruble
  expense, and both balances are right.

![Two identical blue suitcases on an airport carousel. One has burst open to show felt winter boots, the other flip-flops and a diving mask.](/shots/blog-pereezd-chemodany.svg)

Check debts by eye as well. Nine years ago Zenmoney's support [confirmed][zen-debt] that a debt in
another currency is exported in the main currency of your Zenmoney profile. I don't know whether that has changed.

## How much history fits in one import?

Pursekin takes a file of up to 5 MB and 20,000 rows. For a longer history, split it by year and keep
the row of column names at the top of each part. One household holds 100 accounts and 100 categories.
If you're near the second limit, the software isn't your main problem.

![A sofa is jammed diagonally in a doorway. On a stool beside it, a saw waits politely.](/shots/blog-pereezd-divan.svg)

Undo the test before you load everything. The starting balance changes too: it's now what the account
held before the very first transaction in the file. Leave November's number there and every balance
will be off.

For each file, compare the number saved with the number of data rows in the CSV. Investigate any
difference. Entries without a category go to Uncategorized.

## When can you delete Zenmoney?

Give it a month with both apps running, then fill in the worksheet again. Keep the original CSV for
good. It takes less room than one photo of the cat.

And if you notice you only open the new app to compare it with the old one, that's an answer too. The
cat has walked back out to the porch, and you know how arguing with a cat goes.

[zen-ai]: https://zenmoney.ru/ai/
[zen-export]: https://support.zenmoney.ru/knowledge-bases/2/articles/51-oshibki-sinhronizatsii-prilozheniya-s-serverom
[zen-web]: https://support.zenmoney.ru/communities/1/topics/2929-eksport-dannyih
[zen-filter]: https://support.zenmoney.ru/communities/1/topics/828-v-eksport-csv-ne-podtyagivayutsya-dannyie
[zen-excel]: https://support.zenmoney.ru/communities/1/topics/698-kak-eksportirovat-v-excel
[zen-debt]: https://support.zenmoney.ru/communities/1/topics/815-eksport-dolgov-csv-v-fajle-nepravilno-ukazana-valyuta-tranzaktsij
[zen-an]: https://github.com/artempas/zenmoney_analytics
[act]: https://actualbudget.org/
[act-imp]: https://actualbudget.org/docs/transactions/importing/
[act-tr]: https://actualbudget.org/docs/transactions/transfers/
[act-cur]: https://actualbudget.org/docs/budgeting/multi-currency/
[ff]: https://www.firefly-iii.org/
[ff-file]: https://docs.firefly-iii.org/how-to/data-importer/import/file/
[ff-roles]: https://docs.firefly-iii.org/references/data-importer/roles/
[ff-tr]: https://docs.firefly-iii.org/how-to/data-importer/import/transfers/
[ff-cur]: https://docs.firefly-iii.org/how-to/firefly-iii/features/currencies/
[pk]: https://github.com/spy4x/pursekin
[bug]: https://github.com/spy4x/pursekin/issues/934
