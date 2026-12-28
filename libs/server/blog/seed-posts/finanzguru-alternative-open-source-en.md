---
slug: finanzguru-alternative-open-source-en
language: en
translationOf: finanzguru-alternative-open-source
title: "Which open source app can replace Finanzguru in Germany?"
description: "Hibiscus can fetch transactions if your bank supports FinTS. For a budget you can keep on your computer, try Actual Budget."
tldr:
  - "Hibiscus can fetch transactions if your bank supports FinTS. For a budget you can keep on your computer, try Actual Budget."
  - "None of the open source options below fully replaces both Finanzguru’s bank connections and its automatic contract detection."
topic: "Questions"
intro: "Hibiscus can fetch transactions if your bank supports FinTS. For a budget you can keep on your computer, try Actual Budget. None of the open source options below fully replaces both Finanzguru’s bank connections and its automatic contract detection."
coverAlt: "Under a silver serving dome, an envelope holds a bank statement with three blue circles and a monocle."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:17:23Z
newsletter: false
devto: false
---

Which would you miss first, the transactions arriving on their own or the reminder that your phone contract is about to renew? I sell Pursekin hosting. I compared the published documentation and prices on 28 December 2026. I haven’t tested each bank.

## What do you get for the money?

| App                                                       | How it gets or stores your data                 | Price                                       |
| --------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------- |
| [Finanzguru](https://finanzguru.de/)                      | Automatic sync, German data centre              | Free, Plus €0.99/week                       |
| [Outbank](https://outbankapp.com/)                        | Encrypted on your devices, recognises contracts | €39.99/year                                 |
| [MoneyMoney](https://moneymoney.app/)                     | Bank sync on your Mac                           | €79.99/year                                 |
| [Hibiscus](https://github.com/willuhn/hibiscus)           | FinTS on your computer                          | Free                                        |
| [Actual Budget](https://github.com/actualbudget/actual)   | Optional Enable Banking connection              | Free                                        |
| [Firefly III](https://github.com/firefly-iii/firefly-iii) | Separate Data Importer on your server           | Free plus hosting                           |
| [Pursekin](https://github.com/spy4x/pursekin)             | File imports, separate logins and currencies    | Free plus hosting or $4/month per household |

The first three are proprietary. If contract detection matters, I’d check Outbank first. If you want open source, check whether your particular account works with Hibiscus before you move. A bank can support one type of account and leave another out. Pursekin never logs in to your bank.

## How do you take your history with you?

Finanzguru Plus can export to Excel. Keep that original and save a copy as CSV. I haven’t tried a real Finanzguru export in [Pursekin](/features/import), so start with one month from one account. Compare dates, the signs on refunds and the closing balance against your statement.

If those don’t match, try the bank’s own export. Save your contracts and renewal dates separately before you cancel anything. A list of debits won’t tell you when to give notice.

## Sources

[Finanzguru Plus](https://hilfe.finanzguru.de/de/articles/1509506) · [Excel](https://hilfe.finanzguru.de/de/articles/1491650) · [Outbank](https://outbankapp.com/preise/) · [MoneyMoney](https://moneymoney.app/preise/) · [Actual Budget](https://actualbudget.org/docs/advanced/bank-sync/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/third-party-providers.md)
