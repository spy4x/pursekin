---
slug: does-ynab-support-multiple-currencies
language: en
title: "Does YNAB support multiple currencies?"
seoTitle: "Does YNAB support multiple currencies? Workarounds"
description: "No, YNAB keeps one currency per plan. How the YNAB and Actual Budget workarounds work, where they break, and a month in dollars and euros worked through."
tldr:
  - "YNAB does not support multiple currencies in one plan. Its own guide recommends a separate plan for each currency."
  - "Actual Budget does not support them either. Its docs describe an experimental rule that multiplies each amount by a rate you type in."
  - "Both workarounds keep a budget going. Neither gives you one total that follows the exchange rate."
  - "A workaround is enough for a trip, or when you only budget in the currency you spend."
topic: Currencies
intro: "YNAB keeps one currency per plan, and Actual Budget has no multi-currency support yet. Both have a workaround, and one month in dollars and euros shows where each one stops working."
cover: covers/does-ynab-support-multiple-currencies.svg
coverAlt: "Two piggy banks sit at opposite ends of a sofa, turned away from each other like a couple after an argument, with a pile of folded notes between them."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T06:00:00Z
newsletter: false
devto: false
---

No, YNAB does not support multiple currencies in one plan. Each plan has a single currency, and
YNAB's advice for a second currency is a second plan. You then record every conversion by hand,
once in each plan.

YNAB's [pricing page](https://www.ynab.com/pricing) says it in one line: "you can't use multiple
currencies together in a single spending plan."

I make Pursekin, a finance tracker for households with several currencies, so I have a horse in
this race. That is why every statement about another app here links to that app's own pages,
checked on 27 December 2026.

## How do you use two currencies in YNAB?

[YNAB's guide](https://support.ynab.com/en_us/using-multiple-currencies-in-ynab-a-guide-SyBF6PHno)
uses US and Canadian dollars. Here are its steps for dollars and euros:

1. Create a dollar plan and a euro plan. Every account goes into the plan of its own currency.
2. Add a category called "Currency Transfer" to the dollar plan.
3. When you convert money, assign the dollars to that category and record them as an outflow.
4. Open the euro plan and record the euros that arrived, after the rate and the fees, as an inflow
   that is ready to assign.

For a trip, the guide has a lighter method: stay in one plan, put the spending in one category, and
correct each estimate to what your bank charged.

It is a decent method. You only write down what you sent and what you received, so each balance
matches its bank.

It breaks when you ask a question about all your money. How much do you have? How much did you spend
this month? Each plan answers for its own half, and the guide has no step that adds the halves up.
The two plans are like a couple after an argument: they only talk through you.

Adding them up yourself has a trap too. The converted money counts as an outflow in the dollar plan,
and then the groceries it paid for count as an outflow in the euro plan.

## Can Actual Budget do it instead?

Not yet. Actual Budget does not support multiple currencies:
[its documentation](https://actualbudget.org/docs/budgeting/multi-currency/) says so plainly, says
people are working on it, and offers a stopgap for the meantime.

The stopgap keeps everything in one budget. You switch on an experimental feature called rule action
templating, then write two rules for each foreign account. You enter the amount in euros, open the
rule, select the transaction and apply it. The rule replaces the amount with its value in dollars
and saves the original amount and the rate in the notes.

This gets you further than two plans do, because all the numbers end up in one place. The weak spot
is the rate: it is a number you typed into the rule. It stays the same until you edit both rules.

So the balance stops matching your bank: the account shows converted dollars and the bank shows
euros. While the rate never changes you can divide one by the other. Once you edit it, older
transactions keep the old rate and the division stops working.

The balance also ignores the market. Euros that arrived in January stay at January's rate for as
long as you hold them. And the page does not mention moving money between two currencies, so
transfers are yours to work out.

The rest of the differences are in
[Pursekin and Actual Budget, side by side](/alternatives/actual-budget).

If your second currency is only for trips, or a small account you rarely touch, you can stop here:
[a workaround is enough](#when-is-a-workaround-enough).

## Why does my total change when I spent nothing?

Because part of your money is priced in something that moves. Take $4,000.00 in a dollar account and
€2,000.00 in a euro account. At $1.10 for a euro, you have $6,200.00. If the euro climbs to $1.15,
you have $6,300.00.

You earned nothing and bought nothing, and there is $100.00 more. If the euro falls to $1.05 instead,
$100.00 is gone, and no amount of staring at your coffee spending will find it.

Try it with your own balances. The sum runs in your browser, and nothing you type is sent or saved:

<CurrencySwing />

![A magnifying glass inspects an empty coffee cup, marked off like a crime scene, while a euro coin quietly floats away on a balloon.](/shots/blog-currency-swing-coffee.svg)

This is the number both workarounds hide. Two plans never show a total, so there is nothing to move.
A fixed rate holds the total still while the real one walks away.

## What does a month in two currencies look like?

This month is an example, with made-up amounts and rates. I worked it out on paper from each app's
own instructions and did not run it through the apps. You are paid in dollars, you pay rent in
euros, and you think in dollars. It starts with the same two accounts: $4,000.00 and €2,000.00.

| What happened                         |           Dollars |             Euros | Dollars per euro that day |        In dollars |
| ------------------------------------- | ----------------: | ----------------: | ------------------------: | ----------------: |
| Balance at the start                  |         $4,000.00 |         €2,000.00 |                      1.10 |         $6,200.00 |
| Salary                                | +&#8288;$5,000.00 |                   |                           | +&#8288;$5,000.00 |
| Insurance                             |   −&#8288;$300.00 |                   |                           |   −&#8288;$300.00 |
| Moved to the euro account             | −&#8288;$2,240.00 | +&#8288;€2,000.00 |                      1.11 |    −&#8288;$20.00 |
| Rent                                  |                   | −&#8288;€1,200.00 |                      1.11 | −&#8288;$1,332.00 |
| Groceries                             |                   |   −&#8288;€400.00 |                      1.14 |   −&#8288;$456.00 |
| The euro's rise on the euros you held |                   |                   |                           |   +&#8288;$128.00 |
| **Balance at the end**                |         $6,460.00 |         €2,400.00 |                      1.15 |         $9,220.00 |

The bank charged $2,240.00 for euros worth $2,220.00 that day. The missing $20.00 is what the
conversion cost you.

You earned $5,000.00 and spent $2,088.00, so $2,912.00 should be left over. Your total went from
$6,200.00 to $9,220.00, which is $3,020.00 more. The two numbers are $108.00 apart, and nothing is
wrong: the euros you held gained $128.00 as the rate rose, and the conversion took $20.00.

### The same month in two YNAB plans

The dollar plan ends at $6,460.00 and the euro plan at €2,400.00. Both are right.

The dollar plan shows $2,540.00 going out, because the conversion is an outflow. The euro plan shows
€1,600.00 going out. Add them at the closing rate and you "spent" $4,380.00.

You would probably spot the conversion and take it out. That leaves $2,140.00, still $52.00 off,
because the rent and the groceries were paid at other rates. To get the real $2,088.00, you look up
the rate for each day you paid something.

### The same month in Actual Budget

Say you set the rule to 1.10 on the first and left it alone. Rent and groceries come to $1,760.00
instead of $1,788.00. Being $28.00 off is fine for a budget.

The euro account is further out. It shows $2,640.00, and the euros in it are worth $2,760.00. That
is $120.00 after one month with one account, and the gap follows the rate from there.

![A wall clock that stopped long enough ago for a spider to move in. It is winter in the window on its left and summer in the one on its right.](/shots/blog-stopped-clock.svg)

## What does an app need to handle two currencies properly?

Five things, and a trial with two accounts and one transfer shows you all of them:

1. Each account keeps its own currency, so its balance matches the bank to the cent.
2. A payment in another currency keeps both amounts, converted at the rate of its own day. A new rate
   never rewrites last month.
3. Moving money between currencies is one transfer with two amounts. It is neither income nor
   spending.
4. One total uses a recent rate. If a currency has no rate, the app says so.
5. You can type the rate your bank really charged.

I wrote that list and I make Pursekin, so it is no surprise that it does all five. Run the same trial
on any app, mine included. [Its page on several currencies](/features/multi-currency) shows how it
handles each one. With the example month's rates that makes $2,088.00 spent and $9,220.00 in total.

It has gaps. It does not name the $108.00 for you, so you would still work out that difference
yourself. It has no automatic bank sync. Its [free daily rates](/docs/exchange-rates) come from the
European Central Bank, and from a blend of other sources for the currencies the bank leaves out.
Together they cover more than 150 currencies. A currency without a rate stays out of the total, and
the app says so.

## Which other budget apps support multiple currencies?

At least four, by their own documentation:

| App                                                                                                              | How it handles a second currency                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Lunch Money](https://support.lunchmoney.app/settings/multicurrency)                                             | Converts balances and transactions into one primary currency, using the rate of each transaction's day. Covers more than 160 currencies.                                                                                            |
| [PocketSmith](https://learn.pocketsmith.com/article/122-multi-currency-beta-features-in-pocketsmith)             | Keeps each account in its own currency and converts net worth, budgets and reports into a base currency.                                                                                                                            |
| [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/features/currencies.md) | Keeps each account in its own currency and asks for both amounts of a transfer. [Conversion](https://github.com/firefly-iii/docs/blob/main/docs/docs/explanation/financial-concepts/exchange-rates.md) is off until you turn it on. |
| [Sure](https://github.com/we-promise/sure/blob/main/docs/llm-guides/architecture.md)                             | Keeps each account in its own currency and converts reports into the family's preferred currency.                                                                                                                                   |

Firefly III and Sure are also in my comparison of
[the best self-hosted budget apps](/blog/best-self-hosted-budget-apps).

One detail if you host Firefly III: its docs say a currency with no rate converts at 1. It ships with
rates for its built-in currencies, so this only matters if you add your own. Set a rate first.

## When is a workaround enough?

Often. Moving years of history to a new app is real work, so stay where you are if one of these is
you:

- You are on a trip. YNAB's guide suggests one category for the whole holiday, corrected to the
  amounts your bank finally charges.
- You spend in one currency only. You are paid in dollars, convert once a month and live entirely in
  euros. The euro plan is your real budget, and the dollar plan has a handful of lines.
- Your two currencies are pegged to each other. A fixed rate in Actual Budget is then close to the
  truth.
- The second currency is a small account you rarely touch, and you rely on YNAB's
  [bank import](https://support.ynab.com/en_us/linked-accounts-B1991f2Cc). The import saves you more
  work than a perfect total would.

It stops being enough when both currencies carry your life: savings in one, rent in the other, and
a partner who asks how much you have. My test is simple. If you opened a currency converter twice
this month just to find out how much money you own, you already have a multi-currency app. It is you.
