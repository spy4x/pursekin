---
slug: kak-vesti-semeynyy-byudzhet-en
language: en
translationOf: kak-vesti-semeynyy-byudzhet
title: "A family budget spreadsheet for two different incomes"
description: "Anna and Pavel bring home 120,000 and 80,000 rubles. Splitting their shared budget in half leaves Pavel 10,000 short."
tldr:
  - "Anna and Pavel bring home 120,000 and 80,000 rubles. Splitting their shared budget in half leaves Pavel 10,000 short."
  - "Copy the table into Excel or Google Sheets. The formulas compare the plan with what actually happened and show how much money still needs a job."
topic: "Questions"
intro: "Anna and Pavel bring home 120,000 and 80,000 rubles. Splitting their shared budget in half leaves Pavel 10,000 short. Copy the table into Excel or Google Sheets. The formulas compare the plan with what actually happened and show how much money still needs a job."
coverAlt: "Receipts cover the kitchen table. A kettle occupies one chair and a toy rabbit sits in a high chair."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:20:43Z
newsletter: false
devto: false
---

Who pays how much into the joint account? I’d start with how much each of you gets to keep. In this fictional family, the answer changes the transfer by 20,000 rubles.

## Set up the first month

The couple plan to save 14,000. Housing, groceries and evenings out run over budget. Cheaper transport and clothes cover some of it. They end up saving 11,600.

Paste the whole block into A1. If it lands in one column, split it on tabs. Check that B15 is 200000 and B16 is zero.

```
Category	Plan	Actual	Left
Anna’s income	120000	120000	=C2-B2
Pavel’s income	80000	80000	=C3-B3
Total income	=B2+B3	=C2+C3	=C4-B4
Housing and utilities	58000	59400	=B5-C5
Phone and subscriptions	3000	3000	=B6-C6
School and activities	12000	12000	=B7-C7
Groceries and household	45000	48700	=B8-C8
Transport	10000	8600	=B9-C9
Dining and entertainment	12000	14200	=B10-C10
Clothes and health	10000	6500	=B11-C11
Personal money	20000	20000	=B12-C12
Irregular expenses	16000	16000	=B13-C13
Savings	14000	11600	=B14-C14
Total allocated	=B5+B6+B7+B8+B9+B10+B11+B12+B13+B14	=C5+C6+C7+C8+C9+C10+C11+C12+C13+C14	=B15-C15
Unassigned	=B4-B15	=C4-C15
```

For a new month, duplicate the sheet and clear only C2:C3 and C5:C14. Leave C4, C15 and C16 alone. They hold formulas. Replace the planned amounts in column B with yours.

The 16,000 for irregular expenses comes from a year’s worth of bills. A holiday at 120,000, gifts at 30,000, school at 24,000 and insurance at 18,000 add up to 192,000. Divide by twelve and set that much aside each month.

## How much does each person transfer?

Shared commitments take 180,000. At 90,000 each, Pavel has to borrow 10,000. Splitting in proportion to income gives 108,000 and 72,000, leaving them 12,000 and 8,000. Contributions of 110,000 and 70,000 leave both with 10,000.

If €500 lands in the account as 46,500 rubles, record both amounts. The rate for that transfer was 93 rubles per euro. Keep it even when tomorrow’s quote changes.

At month end, match the balances to your statements. Pick one line that surprised you and agree what to change next month.
