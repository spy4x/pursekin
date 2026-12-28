---
slug: best-self-hosted-budget-apps-zh-cn
language: zh-CN
translationOf: best-self-hosted-budget-apps
title: "五款可以自己部署的家庭记账软件怎么选？"
description: "一个人用一种货币记账，可以先试 Actual Budget。直接装在电脑上就能用。 如果两人需要分别登录，共用多个币种的账户，可以比较 Sure 和 Pursekin。"
tldr:
  - "一个人用一种货币记账，可以先试 Actual Budget。直接装在电脑上就能用。"
  - "如果两人需要分别登录，共用多个币种的账户，可以比较 Sure 和 Pursekin。"
topic: "常见问题"
intro: "一个人用一种货币记账，可以先试 Actual Budget。直接装在电脑上就能用。 如果两人需要分别登录，共用多个币种的账户，可以比较 Sure 和 Pursekin。"
coverAlt: "一只钱包拿着木槌坐上储蓄罐比赛的评委席，自己的展台却空着。"
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:10:50Z
newsletter: false
devto: false
---

租服务器之前，先在电脑上用 Actual Budget 记一周的账。也许这就够了。我开发 Pursekin，靠提供云托管收费。其余四款的资料来自我在 2026 年 12 月 27 日读过的官方文档和源码，没有逐一安装实测。

## 每天用起来有什么区别？

| 应用                                                       | 擅长的事           | 要注意的限制                              |
| ---------------------------------------------------------- | ------------------ | ----------------------------------------- |
| [Actual Budget](https://github.com/actualbudget/actual)    | 信封预算法         | 一个预算只用一种货币，分开登录需要 OpenID |
| [Firefly III](https://github.com/firefly-iii/firefly-iii)  | 自动规则和长期流水 | 不同用户各有自己的账本                    |
| [Sure](https://github.com/we-promise/sure)                 | 银行同步和投资跟踪 | 先查自己的银行是否支持                    |
| [ezBookkeeping](https://github.com/mayswind/ezbookkeeping) | 在树莓派上快速记账 | 没有预算功能                              |
| [Pursekin](https://github.com/spy4x/pursekin)              | 家人共用多币种账户 | 银行流水要用文件导入                      |

## 用一周的流水做个测试

找一周里有工资到账、购物、自己两张银行卡之间转账的记录。对照两边的余额，确认转账没有算成消费。再让家人用自己的账号在手机上记一笔。如果这一步需要你报出密码，就知道哪里不合适了。

当时 PikaPods 托管 Actual 的月费从 2 美元起，Firefly III 从 2.65 美元起，Sure 从 2.95 美元起。我提供的云服务每户每月 4 美元。在家运行还要算电费和维护时间。

部署 Pursekin 需要 Ubuntu、域名和能发登录验证码的邮件服务。租服务器之前先读[安装指南](/zh-CN/docs/self-host)，迁移一整年的数据之前先做一次备份恢复测试。

## 资料来源

[Actual Budget · OpenID](https://actualbudget.org/docs/config/multi-user/) · [Firefly III · FAQ](https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md) · [Sure](https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md) · [ezBookkeeping](https://ezbookkeeping.mayswind.net/comparison/) · [PikaPods](https://www.pikapods.com/apps)
