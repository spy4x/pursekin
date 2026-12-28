---
slug: multi-currency-budget-spreadsheet
language: en
title: "Multi-Currency Budget Spreadsheet: Free Template"
seoTitle: "Multi-Currency Budget Spreadsheet: Free Template"
description: "A free multi-currency budget template for Excel, Google Sheets and LibreOffice. It keeps the exchange rate of each day, so old months stay put."
tldr:
  - "The template is a free .xlsx for Excel, Google Sheets and LibreOffice. No sign-up, no macros."
  - "Keep three things for every payment: the amount, its currency and the exchange rate on that day."
  - "One shared rate cell rewrites the past. In the example, December goes from $1,818.72 to $1,891.44 with nothing new bought."
  - "Google Sheets can look up a past rate with GOOGLEFINANCE. Excel can with STOCKHISTORY, if you have Microsoft 365."
topic: Currencies
intro: "A free template that adds up a month in several currencies, and keeps last month's total where you left it when the exchange rate moves."
cover: covers/multi-currency-budget-spreadsheet.svg
coverAlt: "An egg carton with a different coin in every cup: round, scalloped, seven-sided, one with a hole. In one cup a hedgehog is curled up, hoping to pass for a currency."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:00:00Z
newsletter: false
devto: false
---

Only here for the file? [Get the spreadsheet (.xlsx, free)](/files/multi-currency-budget-spreadsheet.xlsx). How it works is right below.

![The Month sheet for December 2026: income 4,500.00, spent 1,818.72, left over 2,681.28 dollars. Below, budget against actual for each category, with eating out 6.84 over, in red. The ramen was worth it.](/shots/blog-sheet-month.webp)

This multi-currency budget spreadsheet adds up a month of dollars, euros and yen, and gives the same
answer next year. It can, because every payment keeps the exchange rate of its own day.

**[Download the spreadsheet (.xlsx, 190 KB)](/files/multi-currency-budget-spreadsheet.xlsx)**

It is a plain .xlsx, so Excel and LibreOffice open it as it is. In Google Sheets, start an empty spreadsheet and use
[File, then Import](https://support.google.com/docs/answer/40608). It has no macros and no links to
other files, and it never asks for your email.

I make Pursekin, a finance app for people with several currencies. So yes, an umbrella seller is
handing you a free newspaper to hold over your head. It is a good newspaper.

## How do you fill in the first row?

The file opens with an example already in it: someone paid in dollars, with rent in euros and a
trip to Japan. The amounts and the rates are made up. Yellow cells are yours, white cells do the
sums.

Look around, then empty the yellow cells on three sheets and put in your own:

1. **Accounts:** a name, its currency, and what is in it today.
2. **Rates:** one date, and what 1 euro or 1 yen is worth in your main currency that day.
3. **Transactions:** a date, an account, a category and an amount. Money out gets a minus.

The currency, the rate and the converted amount fill themselves in. The Month sheet then shows
income, spending and what is left of each budget.

Your main currency is one cell on the first sheet. Pick yen and the totals lose their decimals,
because you can't pay with half a yen. The example's rates are in dollars, so type new ones when you
change it.

## Which three columns does a multi-currency budget need?

The amount, its currency, and the rate on the day. Everything else can be worked out from those.

![A three-legged stool with only two legs holds up a tall stack of coins. A tortoise stands in for the third leg and has clearly been there a while.](/shots/blog-sheet-two-legged-stool.svg)

| Dec | Paid   | Code | Rate   | In USD    |
| --- | ------ | ---- | ------ | --------- |
| 1   | -1,100 | EUR  | 1.10   | -1,210.00 |
| 5   | -86.40 | EUR  | 1.11   | -95.90    |
| 14  | -4,800 | JPY  | 0.0064 | -30.72    |
| 26  | -58.00 | EUR  | 1.14   | -66.12    |

The rate column looks for the last rate on or before the payment's date. The 5th was a Saturday, so
it got Friday's rate. Take away the checks for empty cells and the formula in row 9 of Transactions
is this:

```
=INDEX(Rates!$B$6:$I$505, MATCH(A9, Rates!$A$6:$A$505, 1), MATCH(E9, Rates!$B$5:$I$5, 0))
```

The last column is the amount times the rate, rounded to cents: `=ROUND(D9*F9, 2)`.

If your bank used its own rate, type that over the formula in that one row. The other rows won't
notice.

## Why does one "today's rate" cell rewrite last month?

Because every old payment points at that cell. Update it in January, and December is worked out
again at a rate that didn't exist in December.

![A raccoon on a stepladder rolls blue paint over a family portrait of three cats so that it matches the new blue sofa. Two cats are done. The third has seen it coming.](/shots/blog-sheet-repainted-portrait.svg)

Many homemade sheets work like this, and it feels tidy: one yellow cell for the euro, one for the
yen, every row multiplied by them. Here is the same December, counted both ways:

| When you look                       | One shared rate | The rate of each day |
| ----------------------------------- | --------------- | -------------------- |
| 8 January, the euro is at 1.16      | $1,891.44       | $1,818.72            |
| Some later day, the euro is at 1.25 | $2,019.01       | $1,818.72            |

That is $200 of extra spending in a month that is already over. You didn't buy anything. The euro
went up, and your rent from 1 December went up with it, on paper only.

You can do this yourself. The last sheet, The trap, holds both versions. Change its euro rate to
1.25 and watch which column moves. Then add a row to Rates dated 15 January 2027, with 1.25 for the
euro and 0.0062 for the yen: December stays at $1,818.72, and only Accounts moves.

Accounts is supposed to move. "What do I have today?" is a question for today's rate. "What did I
spend in December?" is a question for December's.

## How do you get the rate for a past date?

In Google Sheets with `GOOGLEFINANCE`, in Excel with `STOCKHISTORY`, and anywhere by typing it in.

![A badger in a sommelier's apron holds a bottle up to the candlelight and squints at the coin inside, trying to tell the year.](/shots/blog-sheet-coin-cellar.svg)

Every formula inside the file was run in two programs, LibreOffice 26.8 and Gnumeric 1.12, on 28
December 2026, and the totals matched. They are old, common functions such as `SUMIFS` and `MATCH`,
which Excel and Google Sheets have too, but the file has not been opened in either of them yet. The
two formulas below exist only in Google Sheets and Excel. They are put together from Google's and
Microsoft's pages, read the same day, and have not been run.

### Google Sheets: currency conversion on a date

With your main currency on the first sheet and the date in A6, this goes in B6 of Rates:

```
=INDEX(GOOGLEFINANCE("CURRENCY:"&B$5&'Start here'!$B$3, "price", $A6), 2, 2)
```

Give `GOOGLEFINANCE` a date and it returns a small table with headers, even for a single day. The
`INDEX` picks the number out of it. [Google's page](https://support.google.com/docs/answer/3093281)
says so, and also that the data comes "as is" and isn't meant for trading.

Once the numbers are there, copy them and paste them back as values. A rate that is just a number
can't change its mind.

### Excel: STOCKHISTORY, with Microsoft 365

```
=STOCKHISTORY("EUR/USD", A6, A6, 0, 0, 1)
```

This asks for one day's closing rate without the header row. Microsoft's
[page for the function](https://support.microsoft.com/en-us/excel/functions/stockhistory-function)
says it needs Microsoft 365 Personal, Family, Business Standard or Business Premium. Currency pairs
aren't on that page. They are in
[the Excel team's announcement](https://techcommunity.microsoft.com/blog/excelblog/announcing-stockhistory/1404338),
which also says weekends are skipped. If the text form fails, the announcement suggests turning the
pair into the Stocks data type first.

Excel's [Currencies data type](https://support.microsoft.com/en-us/excel/get-a-currency-exchange-rate)
needs Microsoft 365 as well, and gives you the current rate. For last month that is the wrong
question, answered beautifully.

### Any program: type it in

The European Central Bank publishes
[reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)
on working days, around 16:00 Central European Time. They say what 1 euro is worth. If euro is your
main currency, turn them around: for a dollar at 1.16 per euro, type `=1/1.16`.

One row a week is plenty for a household. Always add the new row at the bottom, and leave the old
ones alone. December still needs them.

## How do you move money between your own accounts?

Write two rows, both with the category Transfer: a minus where the money left, a plus where it
arrived. Neither one is spending or income.

![A goldfish leaps from one bowl to another. At each bowl sits a cat with a napkin on, already sure that the fish is its dinner.](/shots/blog-sheet-leaping-goldfish.svg)

In the example, $1,680 leaves the dollar account and €1,500 arrives in the euro account. Later that
€1,500 pays for groceries and the next rent.

Count the transfer as spending, and you have paid for the same groceries twice: once when the
dollars left, once when the euros did. With the two transfers in the example, December would claim
$3,698.72 instead of $1,818.72.

The Month sheet still shows what the transfers add up to: -$23.00. That is what changing your own
money cost you. €1,500 was worth $1,665 that day and you paid $1,680, so $15 went to whoever did the
exchange. The yen cost the other $8.

## When is a spreadsheet better than an app?

When one person looks after the money, makes a few payments a day at most, and likes to see how the
sums are done. A spreadsheet is yours in a way an app isn't. Want a column for "regretted it"? Add
one.

![A small doghouse has grown a tower, a balcony, a spiral staircase and a satellite dish. The dog sits outside, because there is no room left for a dog.](/shots/blog-sheet-dog-house.svg)

It starts to hurt when:

- two of you type into it, one sorts a single column, and now the rent is on the date of the
  ramen;
- you pay at the till, and "I'll add it tonight" turns into Sunday evening with a pile of receipts;
- your bank gives you a statement with 200 rows, and you are the import feature;
- a third and a fourth currency need a rate every week, and you are the central bank too.

This file has edges of its own: 15 accounts, 8 currencies besides the main one, 20 categories and
1,000 transactions. At three payments a day, that is about eleven months.

If you recognise yourself in that list, Pursekin keeps the same three things for every payment and
[finds the rate of the day itself](/features/multi-currency). It writes
a transfer once, with both amounts. If you budget in YNAB, there is
[a workaround for two currencies](/blog/does-ynab-support-multiple-currencies) there too.

And if the doghouse still fits the dog, keep the doghouse.
