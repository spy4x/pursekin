---
slug: finanzguru-alternative-open-source-zh-cn
language: zh-CN
translationOf: finanzguru-alternative-open-source
title: "在德国，有哪些开源软件能替代 Finanzguru？"
description: "如果银行支持 FinTS，Hibiscus 可以拉取交易记录。想在电脑上做预算，我会先试 Actual Budget。 下面的开源软件都无法同时完整替代 Finanzguru 的银行连接和自动识别合同这两项功能。"
tldr:
  - "如果银行支持 FinTS，Hibiscus 可以拉取交易记录。想在电脑上做预算，我会先试 Actual Budget。"
  - "下面的开源软件都无法同时完整替代 Finanzguru 的银行连接和自动识别合同这两项功能。"
topic: "常见问题"
intro: "如果银行支持 FinTS，Hibiscus 可以拉取交易记录。想在电脑上做预算，我会先试 Actual Budget。 下面的开源软件都无法同时完整替代 Finanzguru 的银行连接和自动识别合同这两项功能。"
coverAlt: "银色餐盖下有一个信封，里面是银行对账单、三个蓝圈和一枚单片眼镜。"
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:17:23Z
newsletter: false
devto: false
---

如果明天停用，你先想念的是自动到账的流水，还是手机套餐续约提醒？我提供收费的 Pursekin 托管服务。以下比较依据 2026 年 12 月 28 日的文档和价格，我没有逐家银行实测。

## 这些费用包含什么？

| 应用                                                      | 连接方式或存储位置               | 价格                            |
| --------------------------------------------------------- | -------------------------------- | ------------------------------- |
| [Finanzguru](https://finanzguru.de/)                      | 自动同步，数据存放在德国         | 免费，Plus 每周 0.99 欧元       |
| [Outbank](https://outbankapp.com/)                        | 设备端加密，识别合同             | 每年 39.99 欧元                 |
| [MoneyMoney](https://moneymoney.app/)                     | 在 Mac 上同步银行流水            | 每年 79.99 欧元                 |
| [Hibiscus](https://github.com/willuhn/hibiscus)           | 在电脑上通过 FinTS 连接          | 免费                            |
| [Actual Budget](https://github.com/actualbudget/actual)   | 可选 Enable Banking 连接         | 免费                            |
| [Firefly III](https://github.com/firefly-iii/firefly-iii) | 在服务器上单独部署 Data Importer | 免费，另付服务器费用            |
| [Pursekin](https://github.com/spy4x/pursekin)             | 文件导入、独立登录、多币种       | 自建或每户每月 4 美元使用云服务 |

前三款是闭源软件。要识别合同，我会先看 Outbank。如果只考虑开源软件，先确认 Hibiscus 能连接你在这家银行的具体账户类型。Pursekin 不会登录银行。

## 历史记录怎么搬？

Finanzguru Plus 可以导出 Excel。保留原件，把副本另存为 CSV。我没用真实的 Finanzguru 文件在 [Pursekin](/zh-CN/features/import) 里试过。先导入一个账户一个月的流水，对照银行账单核对日期、退款的正负号和月末余额。

如果对不上，试试银行直接导出的文件。取消订阅前，单独保存合同清单和提前通知的截止日。单看扣款记录，很难知道最迟哪天要提出解约。

## 资料来源

[Finanzguru Plus](https://hilfe.finanzguru.de/de/articles/1509506) · [Excel](https://hilfe.finanzguru.de/de/articles/1491650) · [Outbank](https://outbankapp.com/preise/) · [MoneyMoney](https://moneymoney.app/preise/) · [Actual Budget](https://actualbudget.org/docs/advanced/bank-sync/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/third-party-providers.md)
