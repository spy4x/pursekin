---
slug: kak-perenesti-dannye-iz-dzen-mani-zh-cn
language: zh-CN
translationOf: kak-perenesti-dannye-iz-dzen-mani
title: "离开 Zenmoney，怎样不丢历史记录"
seoTitle: "Zenmoney 数据导出：怎样迁移到开源记账软件"
description: "Zenmoney 数据导出成 CSV 后，先迁移一个月试试，再用一张可以复制的表格，把伪装成支出的转账找出来。"
tldr:
  - "用 Zenmoney 手机应用导出：更多、设置、导出交易到 CSV。"
  - "先搬一个已经结束的月份并核对，数字对上了，再搬其余年份。"
  - "支出要单独核对：一笔转账被拆成两笔时，余额照样正确，支出却变多了。"
  - "如果你离不开银行自动同步，就留在 Zenmoney。"
topic: 常见问题
intro: "Zenmoney 数据导出并不难：把交易存成 CSV，在新软件里先导入一个月，再核对余额、支出和转账。这个月对得上，就搬其余的。只看余额不够，因为支出算错时，余额也可能完全正确。"
coverAlt: "一只橘猫提着蓝色小行李箱，第一个迈进新家。纸箱和盆栽在门口等它发话。"
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T05:01:00Z
newsletter: false
devto: false
---

俄罗斯人搬家，第一个进门的是猫，家具在外面等它表态。搬账本也可以照办：先放一个月进门，剩下的十年在门口排队。

下面几款软件里，Pursekin 是我做的，等于裁判自己也下场踢球。所以凡是说到别人的软件，我都附了来源，全部在 2026 年 12 月 28 日核对过。Zenmoney 格式的文件，我只在 Pursekin 里实际导入过；Actual Budget 和 Firefly III 的部分，依据的是它们的官方文档。

## 什么情况下应该留在 Zenmoney？

昨天买的菜今天自己出现在账本里，而你很满意，那就别搬。Zenmoney 会[自动载入已连接银行的交易][zen-ai]，支持的银行有两百多家，分布在好几个国家。

Pursekin 不连接任何银行。你得自己下载账单再导入，下个月再来一遍。如果上次手工记账只坚持了三天，打包之前请先想想这件事。

想用开源软件，想把数据放在自己的服务器上，或者想和家人共用一本账、各用各的账号登录，这时候搬家才划算。逐项功能对比在这一页：[Zenmoney 和 Pursekin 对比](/zh-CN/alternatives/zenmoney-alternative)。

## 哪款开源记账软件能读这个文件？

搬家累不累，取决于两件事：软件认不认得你自己账户之间的转账，以及它怎么处理第二种货币。

| 软件                     | Zenmoney 文件                                                          | 转账                                      | 两种货币                     | 许可证   |
| ------------------------ | ---------------------------------------------------------------------- | ----------------------------------------- | ---------------------------- | -------- |
| [Actual Budget][act]     | [CSV，每次导入一个账户][act-imp]，列要自己对应                         | [导入时可自动匹配另一笔记录][act-tr]      | [不区分货币][act-cur]        | MIT      |
| [Firefly III][ff]        | [通过单独的 Data Importer 导入 CSV][ff-file]，[每列指定用途][ff-roles] | [两个账户都已登记为你的，才能识别][ff-tr] | [保留两个金额][ff-cur]       | AGPL-3.0 |
| [Pursekin][pk]（我做的） | [直接识别](/zh-CN/features/import)                                     | 同一行写明两个账户就能识别                | 账户名称不同时，保留两个金额 | AGPL-3.0 |

**Actual Budget** 适合只用一种货币、喜欢信封预算法的人。你要按账户把文件拆开，遇到转账那一行，只留下当前导入账户的那一侧。先导入第一个账户，把对应的交易标为转账，再导入第二个账户。

**Firefly III** 适合爱写规则、养服务器当爱好的人。先把账户建好。它要是不知道储蓄账户是你的，你每存一次钱，它就记一笔支出。

**Pursekin** 是我为同时持有几种货币的家庭写的，不用设置就能读 Zenmoney 的格式。它没有银行同步，没有上架 App Store，也没有 AI 助手。

## 怎样从 Zenmoney 导出数据？

1. 打开手机应用，等它同步完。
2. 给每个账户起不同的名字。如果卢布账户和美元账户都叫“银行卡”，就改成“银行卡 RUB”和“银行卡 USD”。原因后面会讲。
3. 依次进入[「Ещё」→「Настройки」→「Экспорт операций в CSV」][zen-export]，意思是“更多”“设置”“导出交易到 CSV”。选择全部数据。有的版本里，这一项只叫「Экспорт」。
4. 保存文件，复制一份，原件从此不要再动。

为什么用手机？Zenmoney 客服[五年前就说过][zen-web]，网站上已经不能下载 CSV。网页版现在仍显示导出选项，我没有试过。如果你要试，不要只选一个账户：有用户[反映][zen-filter]，这样导出的转账会丢掉另一侧。

如果 Excel 把内容全塞进一列，就用[导入功能或“分列”][zen-excel]，分隔符是分号。

这个文件里是你好几年的消费明细，全是明文。千万别顺手发进家庭群。

## 先拿一个月的副本试试

选一个已经结束的月份，里面至少有一笔消费和一笔自己账户之间的转账。要是还有一次换汇，就更好了。

1. 在副本里保留第一行列名和这个月的各行，存成 CSV。
2. 对照银行账单，记下每个账户月初和月末的余额。
3. 在 Pursekin 里选一个空的家庭账本，打开“账户”，点三点菜单，选“从其他应用导入”。选中副本，保存前检查预览内容和标为跳过的行。
4. 填写每个账户的初始余额。Pursekin 读取的列里没有这个数字，所以新账户都从零开始。
5. 用下面的表格核对这个月。

把差额记下来。“撤销导入”会移除导入的交易，手动添加的交易和对原有账户初始余额的修改都会保留。等全部记录导入后再纠错。

今天就可以拿这份副本试一试，Zenmoney 原样不动。Pursekin 装在[自己的服务器](/zh-CN/docs/self-host)上免费，在云端导入需要[付费方案](/zh-CN/pricing)。

## 为什么余额对得上，支出却不对？

假设有这样一个十一月：银行卡里有 50,000 卢布，储蓄有 100,000 卢布。整个月只发生两件事，买东西花了 2,400，从银行卡转了 10,000 到储蓄。连杯奶茶都没买，一看就是我编的。

把下面的内容粘贴到 Excel 或 Google 表格的 A1 单元格：

```
账户	月初	收入	支出	转入	转出	应有余额	新软件里的余额	差额
银行卡	50000	0	2400	0	10000	=B2+C2-D2+E2-F2	37600	=H2-G2
储蓄	100000	0	0	10000	0	=B3+C3-D3+E3-F3	110000	=H3-G3
合计	=B2+B3	=C2+C3	=D2+D3	=E2+E3	=F2+F3	=G2+G3	=H2+H3	=H4-G4
```

月末银行卡应有 37,600，储蓄应有 110,000。两个账户加起来少了 2,400，正好是买东西的钱。合计那一行，转入等于转出。

再看另一种情况：同一笔转账被拆成了两笔，银行卡上记一笔支出，储蓄里记一笔收入。有人写过[分析 Zenmoney 导出文件的脚本][zen-an]，作者说，自己名下不同银行之间的转账，Zenmoney 经常没有关联起来，所以这并不是什么稀奇事。

| 核对项目       | 识别为转账 | 被拆成两笔 |
| -------------- | ---------: | ---------: |
| 银行卡月末余额 |     37,600 |     37,600 |
| 储蓄月末余额   |    110,000 |    110,000 |
| 收入           |          0 |     10,000 |
| 支出           |      2,400 |     12,400 |

余额一卢布都不差。可是按报表的说法，这位只买了 2,400 卢布东西的人花掉了 12,400，还瞒着全家打了份工。所以两样都要核对：每个账户的余额，以及支出总额。

![一枚硬币从一个玻璃罐跳进另一个。中间的收银机已经为它打出一张拖到地上的小票。](/shots/blog-pereezd-chek.svg)

在 Actual 的“All accounts”里勾选金额相同的那笔转出和那笔转入，点击 [Make transfer][act-tr]。在 Pursekin 里，等全部记录导入后，再把这两笔换成一笔转账。如果有几十对，最好导出之前先在 Zenmoney 里关联好。

## 两种货币和手续费会出什么问题？

用 9,000 卢布换 100 美元，是一笔转账。卢布出去，美元进来，你一分钱也没花。表格里要给每种货币单独设一行合计。把卢布和美元加在一起，Excel 是不会拦你的。

Pursekin 的导入在这里有一个[已知问题][bug]。2026 年 12 月 28 日，我用测试文件得到的结果是：

- **两个账户名称不同。** 出去 9,000 卢布，进来 100 美元，记成一笔转账。正确。
- **两个账户都叫“银行卡”。** 没有转账，只有一笔 9,000 卢布的支出。100 美元被归到同一个卢布账户，因为货币不符，导入时会跳过这一行。所以我才让你先改名。
- **银行收了手续费。** 银行卡转出 10,100 卢布，到账 10,000。Pursekin 会记成 10,100 的转账，储蓄里就多出 100。等全部记录导入后，再把转账改成 10,000，再补一笔 100 的支出。

![行李转盘上有两只一模一样的蓝色箱子。一只敞开着，里面是冬天的毡靴，另一只里是拖鞋和潜水镜。](/shots/blog-pereezd-chemodany.svg)

借款也要逐笔看一遍。九年前 Zenmoney 客服[确认过][zen-debt]，外币借款会按账号的主要货币导出。后来有没有改，我不清楚。

## 一次能导入多少历史记录？

Pursekin 接受最大 5 MB、最多 20,000 行的文件。历史更长就按年份拆开，每一份开头都要留着列名那一行。一个家庭最多有 100 个账户和 100 个分类。分类快到一百个的人，多半连葱和姜都是分开记的。

![一张沙发斜着卡在门框里。旁边的小凳上，一把锯子正礼貌地等着。](/shots/blog-pereezd-divan.svg)

正式导入全部数据之前，先撤销试导入的那一批。初始余额也要换：现在应该填文件里第一笔交易之前账户里的钱。如果还留着十一月的数字，所有余额都会错。

每导入一个文件，把已保存和已跳过的行数相加，核对总数是否等于 CSV 去掉表头后的行数。查清每一行被跳过的原因。没有分类的交易会归到一个叫 Uncategorized 的分类里。

## 什么时候可以删掉 Zenmoney？

两个软件一起用一个月，然后再填一次表格。原始 CSV 要一直留着，它比一张盆栽照片还小。

如果一个月后，你打开新软件只是为了拿它和旧的比，那也算有了答案。猫已经走回门口了，跟猫讲道理是没有用的。

[zen-ai]: https://zenmoney.ru/ai/
[zen-export]: https://support.zenmoney.ru/knowledge-bases/2/articles/51-oshibki-sinhronizatsii-prilozheniya-s-serverom
[zen-web]: https://support.zenmoney.ru/communities/1/topics/2929-eksport-dannyih
[zen-filter]: https://support.zenmoney.ru/communities/1/topics/828-v-eksport-csv-ne-podtyagivayutsya-dannyie
[zen-excel]: https://support.zenmoney.ru/communities/1/topics/698-kak-eksportirovat-v-excel
[zen-debt]: https://support.zenmoney.ru/communities/1/topics/815-eksport-dolgov-csv-v-fajle-nepravilno-ukazana-valyuta-tranzaktsij
[zen-an]: https://github.com/artempas/zenmoney_analytics
[act]: https://actualbudget.org/
[act-imp]: https://actualbudget.org/docs/transactions/importing/
[act-tr]: https://actualbudget.org/docs/transactions/transfers/
[act-cur]: https://actualbudget.org/docs/budgeting/multi-currency/
[ff]: https://www.firefly-iii.org/
[ff-file]: https://docs.firefly-iii.org/how-to/data-importer/import/file/
[ff-roles]: https://docs.firefly-iii.org/references/data-importer/roles/
[ff-tr]: https://docs.firefly-iii.org/how-to/data-importer/import/transfers/
[ff-cur]: https://docs.firefly-iii.org/how-to/firefly-iii/features/currencies/
[pk]: https://github.com/spy4x/pursekin
[bug]: https://github.com/spy4x/pursekin/issues/934
