---
slug: haushaltsbuch-selbst-hosten-ja
language: ja
translationOf: haushaltsbuch-selbst-hosten
title: "家計簿アプリを自宅サーバーで動かすと月いくら？"
description: "手持ちのRaspberry Pi 5なら、ドイツの電気料金の例で待機時の電気代は月約0.98ユーロです。サーバーを借りるとドメイン込みで月9.86ユーロです。"
tldr:
  - "手持ちのRaspberry Pi 5なら、ドイツの電気料金の例で待機時の電気代は月約0.98ユーロです。サーバーを借りるとドメイン込みで月9.86ユーロです。"
  - "まず手元のパソコンでActual Budgetを試しましょう。家計簿を全部移す前に、別の環境でバックアップを復元してみてください。"
topic: "よくある疑問"
intro: "手持ちのRaspberry Pi 5なら、ドイツの電気料金の例で待機時の電気代は月約0.98ユーロです。サーバーを借りるとドメイン込みで月9.86ユーロです。 まず手元のパソコンでActual Budgetを試しましょう。家計簿を全部移す前に、別の環境でバックアップを復元してみてください。"
coverAlt: "植木鉢から小さなサーバーが伸び、上に帳簿が載っている。横にはじょうろがある。"
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:18:56Z
newsletter: false
devto: false
---

通貨が1つならActual、取引をルールで分類するならFirefly IIIから試します。私が開発する[Pursekin](/ja/docs/self-host)は家族別のログインと複数通貨に対応します。Ubuntuサーバー、Docker Compose、ドメイン、ログイン用のメールが必要です。銀行明細はファイルで取り込みます。

## 年間費用はいくらか

| 機器                  | 待機電力 | 月額  | 年額    |
| --------------------- | -------- | ----- | ------- |
| Raspberry Pi 5        | 3.6 W    | €0.98 | €11.76  |
| Intel N100            | 9 W      | €2.45 | €29.40  |
| レンタルVPSとドメイン | —        | €9.86 | €118.32 |

2026年12月28日のドイツの料金例です。消費電力に730時間を掛け、1,000で割り、1kWhあたり0.373ユーロを掛けました。機器の購入費と高負荷時の増加分は含みません。レンタル料は月9.50ユーロ、ドメインは月0.36ユーロです。

## パソコンでActualを試す

Dockerを起動して以下のコマンドを実行します。ホームディレクトリにデータを保存し、このパソコンからだけ接続できる設定です。試用には空のフォルダーを使ってください。

```sh
docker run --pull=always --restart=unless-stopped -d \
  -p 127.0.0.1:5006:5006 \
  -v "$HOME/actual-data:/data" --name my_actual_budget \
  actualbudget/actual-server:latest
```

同じパソコンで http://127.0.0.1:5006 を開き、先にパスワードを設定します。外部から使う場合はHTTPSを設定し、コンテナのポートを直接インターネットに公開しないでください。

## 復元できるかを確認する

暗号化したコピーを別の機器に置き、復元用パスワードとサーバー設定は別に保管します。[Pursekinのバックアップ手順](/ja/docs/backups)に沿ってテスト用データベースに復元し、最新の取引と残高を照合します。

添付ファイルは別に復元し、実際にレシートを1枚開きます。データベースが正常でも、リンク先のファイルが消えていることがあります。更新後にも同じ確認をしてください。

## 出典

[Actual Budget](https://actualbudget.org/docs/install/docker/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md) · [BDEW](https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf) · [Raspberry Pi](https://raspberry.tips/en/raspberrypi-tutorials/raspberry-pi-power-consumption-update-2026-all-models-compared) · [N100](https://raspberry.tips/raspberrypi-tutorials/mini-pc-vergleich-n100-n150-n350) · [netcup](https://www.netcup.com/de/server/vps) · [INWX](https://www.inwx.de/de/domain/pricelist)
