---
slug: finanzguru-alternative-open-source-ja
language: ja
translationOf: finanzguru-alternative-open-source
title: "ドイツでFinanzguruの代わりに使えるオープンソースの家計簿は？"
description: "銀行がFinTSに対応していれば、Hibiscusで明細を取得できます。パソコンで予算を管理するなら、まずActual Budgetを試します。"
tldr:
  - "銀行がFinTSに対応していれば、Hibiscusで明細を取得できます。パソコンで予算を管理するなら、まずActual Budgetを試します。"
  - "以下のオープンソース製品で、Finanzguruの銀行連携と契約の自動検出を両方とも完全に置き換えられるものはありません。"
topic: "よくある疑問"
intro: "銀行がFinTSに対応していれば、Hibiscusで明細を取得できます。パソコンで予算を管理するなら、まずActual Budgetを試します。 以下のオープンソース製品で、Finanzguruの銀行連携と契約の自動検出を両方とも完全に置き換えられるものはありません。"
coverAlt: "銀の料理カバーの下に封筒があり、口座明細と青い丸3つ、片眼鏡が見える。"
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:17:23Z
newsletter: false
devto: false
---

明細が自動で届く機能と、携帯電話の契約更新を知らせる機能。先になくなって困るのはどちらでしょう。私はPursekinのホスティングを販売しています。2026年12月28日に各社の資料と料金を比較しました。銀行ごとの接続試験はしていません。

## 料金に含まれる機能

| アプリ                                                    | 接続方法・保存先                        | 料金                                       |
| --------------------------------------------------------- | --------------------------------------- | ------------------------------------------ |
| [Finanzguru](https://finanzguru.de/)                      | 自動同期、ドイツのデータセンター        | 無料、Plusは週0.99ユーロ                   |
| [Outbank](https://outbankapp.com/)                        | 端末内で暗号化、契約を検出              | 年39.99ユーロ                              |
| [MoneyMoney](https://moneymoney.app/)                     | Macで銀行と同期                         | 年79.99ユーロ                              |
| [Hibiscus](https://github.com/willuhn/hibiscus)           | パソコンからFinTSで接続                 | 無料                                       |
| [Actual Budget](https://github.com/actualbudget/actual)   | Enable Bankingで任意に接続              | 無料                                       |
| [Firefly III](https://github.com/firefly-iii/firefly-iii) | 自分のサーバーにData Importerを別途導入 | 無料、サーバー代別                         |
| [Pursekin](https://github.com/spy4x/pursekin)             | ファイル取込、個別ログイン、複数通貨    | 自前のサーバーまたはクラウドで1世帯月4ドル |

上の3つはソース非公開です。契約の検出が大事ならOutbankから調べます。オープンソースを選ぶなら、Hibiscusが銀行名だけでなく口座の種類にも対応しているか確認してください。Pursekinには銀行連携がありません。

## 過去の明細を移す手順

Finanzguru PlusではExcel形式で書き出せます。原本を残し、コピーをCSVで保存します。私は実際のFinanzguruのファイルを[Pursekin](/ja/features/import)で試していません。まず1口座の1か月分だけ取り込み、日付、返金の符号、月末残高を銀行明細と照合してください。

合わないときは銀行が出力したファイルで試します。解約する前に、契約一覧と解約の通知期限を別に保存しましょう。引き落としの履歴だけでは通知期限は分かりません。

## 出典

[Finanzguru Plus](https://hilfe.finanzguru.de/de/articles/1509506) · [Excel](https://hilfe.finanzguru.de/de/articles/1491650) · [Outbank](https://outbankapp.com/preise/) · [MoneyMoney](https://moneymoney.app/preise/) · [Actual Budget](https://actualbudget.org/docs/advanced/bank-sync/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/third-party-providers.md)
