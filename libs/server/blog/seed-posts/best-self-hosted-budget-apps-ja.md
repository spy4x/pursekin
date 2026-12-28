---
slug: best-self-hosted-budget-apps-ja
language: ja
translationOf: best-self-hosted-budget-apps
title: "自宅サーバーで使える家計簿アプリ5選"
description: "一人で一つの通貨を使うなら、まずはパソコンだけで動く Actual Budget を試します。 夫婦で別々にログインし、複数通貨の口座を共有するなら、Sure と Pursekin が候補です。"
tldr:
  - "一人で一つの通貨を使うなら、まずはパソコンだけで動く Actual Budget を試します。"
  - "夫婦で別々にログインし、複数通貨の口座を共有するなら、Sure と Pursekin が候補です。"
topic: "よくある疑問"
intro: "一人で一つの通貨を使うなら、まずはパソコンだけで動く Actual Budget を試します。 夫婦で別々にログインし、複数通貨の口座を共有するなら、Sure と Pursekin が候補です。"
coverAlt: "貯金箱の品評会で、がま口財布が木づちを持って審査員席に座り、自分の出品台を空けている。"
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:10:50Z
newsletter: false
devto: false
---

サーバーを借りる前に、手元のパソコンで Actual Budget に1週間分の出費を入力してみてください。それだけで済むかもしれません。私は Pursekin の開発者で、クラウド版を有料で提供しています。他の4製品は実機での比較ではなく、2026年12月27日に資料とソースコードを調べました。

## 毎日使うとどこで差が出るか

| アプリ                                                     | 得意なこと                 | 注意点                                       |
| ---------------------------------------------------------- | -------------------------- | -------------------------------------------- |
| [Actual Budget](https://github.com/actualbudget/actual)    | 袋分け家計簿               | 通貨は一つ。別々のログインには OpenID が必要 |
| [Firefly III](https://github.com/firefly-iii/firefly-iii)  | 仕訳ルールと長期の記録     | ユーザーごとに帳簿が分かれる                 |
| [Sure](https://github.com/we-promise/sure)                 | 銀行連携と投資管理         | 自分の銀行に対応しているか確認が必要         |
| [ezBookkeeping](https://github.com/mayswind/ezbookkeeping) | Raspberry Pi で手軽に記録  | 予算管理はできない                           |
| [Pursekin](https://github.com/spy4x/pursekin)              | 複数通貨の口座を家族で共有 | 明細はファイルで取り込む                     |

## 1週間分の明細で試す

給与の振り込み、買い物、自分の普通預金から貯蓄口座への振替がある週を選びます。両方の残高が合い、振替が支出に混ざっていないか確認します。次に、家族のスマホから本人のアカウントで買い物を1件入力してもらいます。ここでパスワードを教える必要があるなら、共有方法を見直すところです。

調査時点で PikaPods の月額料金は Actual が2米ドルから、Firefly III が2.65米ドルから、Sure が2.95米ドルからでした。私のクラウド版は1世帯月額4米ドルです。自宅で運用すると電気代と保守の時間がかかります。

Pursekin には Ubuntu、独自ドメイン、ログインコードを送るメール環境が必要です。契約前に[導入手順](/ja/docs/self-host)を読み、1年分の記録を移す前にバックアップから復元できるか試してください。

## 出典

[Actual Budget · OpenID](https://actualbudget.org/docs/config/multi-user/) · [Firefly III · FAQ](https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md) · [Sure](https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md) · [ezBookkeeping](https://ezbookkeeping.mayswind.net/comparison/) · [PikaPods](https://www.pikapods.com/apps)
