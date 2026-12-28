---
slug: haushaltsbuch-selbst-hosten-zh-cn
language: zh-CN
translationOf: haushaltsbuch-selbst-hosten
title: "在家自建记账服务器，每月花多少钱？"
description: "如果手头已有树莓派 5，按示例中的德国电价，空闲时每月电费约 0.98 欧元。租服务器加域名每月要 9.86 欧元。 先在自己电脑上试试 Actual Budget。把所有账本搬上服务器前，先在另一处恢复一次备份。"
tldr:
  - "如果手头已有树莓派 5，按示例中的德国电价，空闲时每月电费约 0.98 欧元。租服务器加域名每月要 9.86 欧元。"
  - "先在自己电脑上试试 Actual Budget。把所有账本搬上服务器前，先在另一处恢复一次备份。"
topic: "常见问题"
intro: "如果手头已有树莓派 5，按示例中的德国电价，空闲时每月电费约 0.98 欧元。租服务器加域名每月要 9.86 欧元。 先在自己电脑上试试 Actual Budget。把所有账本搬上服务器前，先在另一处恢复一次备份。"
coverAlt: "一个小服务器从花盆里长出来，顶着一本账簿，旁边放着浇水壶。"
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:18:56Z
newsletter: false
devto: false
---

只用一种货币，我会先试 Actual。要按规则给流水分类，可以看看 Firefly III。我开发的 [Pursekin](/zh-CN/docs/self-host) 适合需要独立登录和多币种的家庭。部署需要 Ubuntu 服务器、Docker Compose、域名和登录用的邮件服务。银行流水靠文件导入。

## 一年要花多少钱？

| 设备            | 空闲功耗 | 每月  | 每年    |
| --------------- | -------- | ----- | ------- |
| Raspberry Pi 5  | 3.6 W    | €0.98 | €11.76  |
| Intel N100      | 9 W      | €2.45 | €29.40  |
| 租用 VPS 和域名 | —        | €9.86 | €118.32 |

按 2026 年 12 月 28 日德国的价格计算。用瓦数乘以 730 小时，除以 1,000，再乘以每度电 0.373 欧元。这里没算购买设备的钱和高负载时增加的电费。租金每月 9.50 欧元，域名每月 0.36 欧元。

## 在本机试用 Actual

启动 Docker 后运行下面的命令。数据保存在用户主目录下，只有这台电脑可以访问。试用时请用空目录。

```sh
docker run --pull=always --restart=unless-stopped -d \
  -p 127.0.0.1:5006:5006 \
  -v "$HOME/actual-data:/data" --name my_actual_budget \
  actualbudget/actual-server:latest
```

在同一台电脑打开 http://127.0.0.1:5006 并先设好密码。如果需要远程访问，先配置 HTTPS，别把容器端口直接暴露到公网。

## 备份能恢复吗？

在另一台设备保存加密副本，恢复密码和服务器配置另存。按照 [Pursekin 备份指南](/zh-CN/docs/backups) 恢复到测试数据库，再核对最近的交易和余额。

上传的文件要单独恢复，试着打开一张收据。即使数据库正常，记录指向的文件也可能已经丢失。升级后再做一次同样的检查。

## 资料来源

[Actual Budget](https://actualbudget.org/docs/install/docker/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md) · [BDEW](https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf) · [Raspberry Pi](https://raspberry.tips/en/raspberrypi-tutorials/raspberry-pi-power-consumption-update-2026-all-models-compared) · [N100](https://raspberry.tips/raspberrypi-tutorials/mini-pc-vergleich-n100-n150-n350) · [netcup](https://www.netcup.com/de/server/vps) · [INWX](https://www.inwx.de/de/domain/pricelist)
