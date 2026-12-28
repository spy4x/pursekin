---
slug: what-the-first-version-of-my-finance-app-got-wrong-ja
language: ja
translationOf: what-the-first-version-of-my-finance-app-got-wrong
title: "自作の家計簿アプリ初版で間違えた5つの計算"
description: "10万円と入力すると、私のアプリは1,000万円と表示しました。それでもテストは通っていました。 アプリを書き直すとき、初版から引き継いだのは間違いを再現できる具体例でした。"
tldr:
  - "10万円と入力すると、私のアプリは1,000万円と表示しました。それでもテストは通っていました。"
  - "アプリを書き直すとき、初版から引き継いだのは間違いを再現できる具体例でした。"
topic: "失敗談"
intro: "10万円と入力すると、私のアプリは1,000万円と表示しました。それでもテストは通っていました。 アプリを書き直すとき、初版から引き継いだのは間違いを再現できる具体例でした。"
relatedFeature: multi-currency
coverAlt: "レジの横にリンゴが1個。3つの表示器にはそれぞれ違う量の硬貨が映っている。"
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:22:13Z
newsletter: false
devto: false
---

どのケースでもアプリは落ちません。もっともらしい数字が画面に出てきます。今は次のケースを確認しています。

## 10万円がなぜ1,000万円に？

入力フォームはどの通貨も小数点以下2桁として処理していました。テストでは12が1,200になることを確認していました。ドルをセントにするなら正解ですが、円に小数部はありません。今は実際のフォームに円、ドル、小数点以下3桁のバーレーン・ディナールを入力してテストします。

## 1回の買い物はいくらだったのか

3つの集計欄に別々の金額が出ました。円とドルをそのまま足す欄もあれば、相場が1ドル約154円のときにサンプルの110.5円を使う欄もありました。現在は計算を共通化し、取引日のレートで換算して丸めを1回にしています。

## 年間表示で全項目が予算を超えた理由

1年分の食費を1か月の上限と比べていました。今は比較する両方の期間が一致するか確認します。

## 口座はどこへ消えた？

為替レートがないと、その口座が黙って合計から外れました。一部しか計算できなかった場合は、合計の隣にそう表示する必要があります。

## 送金額を編集したらどうなる？

コードを読んで、100ドルを200ドルに変更すると相手側が2万円になることに気づきました。セントの数値がそのまま円に入ります。1ドル154円なら3万800円です。今は銀行明細にある両方の金額を記録します。

## 書き直せば解決したか

新しい取込機能でも、YNABの出力にあるRp150,000を150インドネシアルピアと読んでしまうところでした。カンマを小数点と判断したため、金額は千分の一です。この表記もテストに加えました。

## 出典

[parseCurrencyInput](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/libs/shared/helpers/format.ts#L159) · [ledger.ts](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/transactions/ledger.ts#L76) · [JPY · USD · BHD](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/e2e/accounts.e2e.ts#L297) · [YNAB · IDR](https://github.com/spy4x/pursekin/pull/1045)
