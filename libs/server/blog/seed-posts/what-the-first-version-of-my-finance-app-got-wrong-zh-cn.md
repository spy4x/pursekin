---
slug: what-the-first-version-of-my-finance-app-got-wrong-zh-cn
language: zh-CN
translationOf: what-the-first-version-of-my-finance-app-got-wrong
title: "我做的第一版记账应用算错了哪五笔账？"
description: "输入 10 万日元，我的应用显示 1,000 万日元。测试全程通过。 我重写了应用。初版最值得保留的东西，是那些能让错误重现的具体例子。"
tldr:
  - "输入 10 万日元，我的应用显示 1,000 万日元。测试全程通过。"
  - "我重写了应用。初版最值得保留的东西，是那些能让错误重现的具体例子。"
topic: "踩过的坑"
intro: "输入 10 万日元，我的应用显示 1,000 万日元。测试全程通过。 我重写了应用。初版最值得保留的东西，是那些能让错误重现的具体例子。"
relatedFeature: multi-currency
coverAlt: "收银台上只有一个苹果，三块屏幕却显示着不同数量的硬币。"
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:22:13Z
newsletter: false
devto: false
---

这些错误都没让应用崩溃。屏幕上照常出现一个看起来可信的数字。现在我会检查下面这些情况。

## 10 万日元怎么变成了 1,000 万？

表单默认所有货币都有两位小数。测试确认输入 12 后得到 1,200。把美元换成美分，这个结果没错。日元却没有小数位。现在测试会在真实表单里输入日元、美元和有三位小数的巴林第纳尔。

## 同一袋食品到底花了多少钱？

三个统计模块给出了三个答案。一个直接把日元和美元相加，另一个在实际汇率约为 154 时用了示例里的 110.5。现在所有报表共用一套计算，每笔交易按当天汇率换算，只舍入一次。

## 为什么年度视图里每项都超支？

我拿一整年的食品支出和一个月的限额比较。现在会检查两边覆盖的时间是否一致。

## 有个账户去哪了？

缺少汇率时，那个账户的余额会悄悄从合计中消失。只要有账户没算进去，就应该在总额旁边标明。

## 修改转账金额会发生什么？

读代码时我发现，把 100 美元改成 200 美元，另一端就会变成 20,000 日元。程序直接把美分数复制到了日元栏。按 154 的汇率，应该是 30,800 日元。现在我保留银行账单上实际扣款和到账的两个金额。

## 重写以后就没问题了吗？

新版导入程序差点把 YNAB 导出的 Rp150,000 读成 150 印尼盾。它把逗号当成小数点，金额就缩小到千分之一。现在测试里也有了这个写法。

## 资料来源

[parseCurrencyInput](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/libs/shared/helpers/format.ts#L159) · [ledger.ts](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/transactions/ledger.ts#L76) · [JPY · USD · BHD](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/e2e/accounts.e2e.ts#L297) · [YNAB · IDR](https://github.com/spy4x/pursekin/pull/1045)
