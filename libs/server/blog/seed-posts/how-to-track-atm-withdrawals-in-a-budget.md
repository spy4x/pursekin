---
slug: how-to-track-atm-withdrawals-in-a-budget
language: en
title: "How do I track ATM withdrawals in my budget?"
seoTitle: "How to track ATM withdrawals in your budget: worked example"
description: "Record the withdrawal as a transfer to your wallet and only the shopping as spending. One $100 withdrawal worked through, with a cash count table to copy."
tldr:
  - "A withdrawal is a transfer from your bank to your wallet. The spending starts when you pay for something."
  - "Take out $100 and buy $27 of groceries, and you have spent $27. If your budget says $127, it counted the same cash twice."
  - "Count your cash once a week. Whatever is missing goes in as one expense, even if you have no idea what it was."
  - "Hate receipts? Count the whole withdrawal as spending, and then skip every single thing you buy with that cash."
topic: Questions
intro: "You take out $100, spend $27, and your budget insists on $127. Here is where the extra hundred comes from, two ways to stop it, and a small table that finds the $5 you forgot."
cover: covers/how-to-track-atm-withdrawals-in-a-budget.svg
coverAlt: "On a running track, a cash machine on two legs in sneakers passes a banknote like a relay baton to a blue wallet that is already running."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

Record an ATM withdrawal as a transfer from your bank account to your wallet, and record what you buy
with the cash as spending. The withdrawal itself costs nothing: you had $100 in the bank, and now you
have $100 in your pocket. If the machine charges a fee, the fee is spending too.

If that sounds like too much typing for a sandwich, there is a lazier way that also adds up. It is
[further down](#what-if-you-don-t-want-to-write-down-every-coffee), and I won't tell anyone.

## What does it look like, row by row?

Give your wallet a column of its own, as if it were a tiny bank with terrible opening hours. Say you start
with $500 in the bank and an empty wallet:

| What happened     | Bank | Wallet | Spent |
| ----------------- | ---: | -----: | ----: |
| Start             | $500 |     $0 |    $0 |
| Take out $100     | $400 |   $100 |    $0 |
| Groceries, $27    | $400 |    $73 |   $27 |
| Count: $5 is gone | $400 |    $68 |   $32 |

Now add up any row: bank, wallet and spent always make $500. That is the whole trick. Money can change
columns, but it can't leave the table without telling you.

In a notebook, those are three columns. In a budget app, the wallet is an account of the kind "cash",
and the withdrawal is a transfer. In Pursekin, the app I make, it is
[a transfer from the bank to a Cash account](/docs/transfers#moving-cash).

## Why does my budget say $127?

Because the cash was counted twice: once at the machine and once at the till.

| What happened  | Bank | Spent |
| -------------- | ---: | ----: |
| Start          | $500 |    $0 |
| Take out $100  | $400 |  $100 |
| Groceries, $27 | $400 |  $127 |

![A banknote on two legs walks into a turnstile with a lit blue lamp. A dashed line with arrows leads round the turnstile and back to the entrance.](/shots/blog-cash-turnstile.svg)

The nasty part is that the bank column is right. It says $400, your statement says $400, and you close the
laptop feeling like an accountant. Only the spending is wrong. The check that catches it is the sum of the
row: $400 and $127 make $527, and you only ever had $500.

To fix it, change the withdrawal from an expense to a transfer. Leave the groceries alone, they did
nothing wrong.

## Where did the other $5 go?

The bank keeps a list of everything. Your wallet keeps a list of nothing, plus a loyalty card from a
café that closed. So once a week, take the cash out and count it:

| Cash count                    | Example | Yours |
| ----------------------------- | ------: | ----: |
| In the wallet last time       |      $0 |       |
| Plus taken out                |    $100 |       |
| Minus cash spending you noted |     $27 |       |
| Should be there               |     $73 |       |
| Really there                  |     $68 |       |
| Missing                       |      $5 |       |

Copy it into a spreadsheet with the heading in row 1, and let it do the sums in the last column. "Should
be there" is `=C2+C3-C4`, and "Missing" is `=C5-C6`.

![A trail of coins leads from an open blue wallet across a table to a plate with a croissant that has one big bite missing, next to a cup of coffee.](/shots/blog-cash-crumbs.svg)

You remember a coffee? Add $5 to coffee. You remember nothing? Add $5 to a category called "Cash, no
idea" and move on with your life. Either way it is an expense from the wallet, which brings the wallet to
$68 and spending to $32. The bank stays at $400, since the bank had nothing to do with it.

If you have **more** cash than you should, look for a purchase you typed twice, a withdrawal you forgot,
or money that a friend gave back. Write that entry down first, then count again.

Don't chase every dollar. The count is there to tell you whether "no idea" is $5 a week or $50. At
$50 it has stopped being a rounding error and become a hobby.

## Where does the ATM fee go?

The fee is spending, on the day you pay it. It never reaches your wallet, so keep it out of the
transfer. The same week again, but this time the machine wants $3.50:

| What happened     |    Bank |  Wallet |  Spent |
| ----------------- | ------: | ------: | -----: |
| Start             | $500.00 |   $0.00 |  $0.00 |
| Take out $100     | $400.00 | $100.00 |  $0.00 |
| ATM fee, $3.50    | $396.50 | $100.00 |  $3.50 |
| Groceries, $27    | $396.50 |  $73.00 | $30.50 |
| Count: $5 is gone | $396.50 |  $68.00 | $35.50 |

Every row still makes $500.

![A cash machine with a striped toll barrier lowered in front of its slot. A piggy bank sits in the toll booth, and a banknote waits behind the barrier.](/shots/blog-cash-toll.svg)

Your statement may show one line of $103.50. Split it in two: a transfer of $100 and an expense of $3.50.
Give fees a category of their own, such as "Bank fees". A year of them in one place is a good argument for
walking to the other cash machine.

## What if you don't want to write down every coffee?

Then count the withdrawal once, as one expense, and never look back. In your budget, the $100 is an
allowance: it counts as spent the moment it leaves the machine, and what happens to it afterwards
is between you and the bakery.

| What happened     | Bank | Spent |
| ----------------- | ---: | ----: |
| Start             | $500 |    $0 |
| Take out $100     | $400 |  $100 |
| Groceries, $27    | $400 |  $100 |
| Count: $5 is gone | $400 |  $100 |

Here bank and spent make $500 in every row, and there is no wallet column at all. It works only if you are
strict about what you leave out.

**Skip these:**

- everything you pay for with that cash, the $27 of groceries included;
- the missing $5, because it is already inside the $100;
- the transfer to a wallet, and the wallet account itself;
- the cash left over at the end of the month. It was counted when you took it out.

**Still write these down:**

- the withdrawal, as one expense in a category called "Cash";
- the ATM fee, as a second expense. With the $3.50 from above, the week comes to $103.50;
- everything you pay by card, as usual;
- cash you put back in the bank, as a refund in the "Cash" category. Pay in $40, and the bank goes to
  $440 and spending to $60. It is no income, however nice it feels.

![A blue notebook sleeps in a small bed under a blanket. On the bedside table stands a jar full of banknotes with a ribbon round its neck.](/shots/blog-cash-notebook-asleep.svg)

## Which way should you pick?

The same week looks like this:

| Your budget says | Wallet way | Allowance way |
| ---------------- | ---------: | ------------: |
| Spent            |        $32 |          $100 |
| On groceries     |        $27 |            $0 |
| Cash left        |        $68 |     not shown |

**Track the wallet** if you pay for a good part of your life in cash, or if you want to know what
groceries really cost. It takes one entry per purchase and one count a week.

**Use the allowance** if cash is for small things, or if you have already given up on receipts twice. You pay for
it with detail: the groceries never show up as groceries, and the $68 still in your wallet looks spent.

You would be in good company with either. The
[GnuCash manual](https://lists.gnucash.org/docs/C/gnucash-guide/cbook-withdrawals1.html) says that recording every
cash purchase "takes a lot of work", and suggests noting the ones with receipts and then
adjusting the balance to match the wallet.
[Goodbudget's help](https://goodbudget.com/help/using-accounts/cash-account/) tells people on its free plan with
one account to treat withdrawals as expenses and leave the cash purchases out, and recommends a cash
account to people on its paid plan who want a closer look. I read both on 28 December 2026.

The one thing that never works is a bit of each, because that is how you get $127. If you want to
switch, do it right before a withdrawal, when the wallet is as good as empty.

## What about cash back, and cash you pay in?

They follow the same rule: ask which column the money went to.

- **Cash back at the till.** You pay $47 by card and get $20 in cash. That is $27 of groceries and a
  $20 transfer to the wallet. With the allowance, the $20 is an expense under "Cash".
- **Cash you pay in.** With a wallet, it is a transfer back to the bank. Nothing was spent, nothing was earned.
- **A bank statement you import.** Each withdrawal arrives as one line that looks like any other payment.
  Turn it into a transfer, or put it under "Cash", before you trust the total. In Pursekin, add the transfer
  first ([guide](/docs/transfers#moving-cash)) and the import skips that line when the amount is the same.
  A line with the fee included won't match, so delete that one yourself. If the withdrawal is already there as
  an expense, delete it and add the transfer.

And if the count comes out exactly right the first time, check the coat pockets. Something is up.
