---
slug: haushaltsbuch-selbst-hosten-ru
language: ru
translationOf: haushaltsbuch-selbst-hosten
title: "Сколько стоит держать домашнюю бухгалтерию на своём сервере?"
description: "Если Raspberry Pi 5 уже есть, в простое он обойдётся примерно в 0,98 € в месяц по немецкому тарифу из примера. Аренда сервера с доменом стоит 9,86 €."
tldr:
  - "Если Raspberry Pi 5 уже есть, в простое он обойдётся примерно в 0,98 € в месяц по немецкому тарифу из примера. Аренда сервера с доменом стоит 9,86 €."
  - "Сначала попробуйте Actual Budget на своём компьютере. Прежде чем доверить серверу все записи, восстановите копию в другом месте."
topic: "Вопросы"
intro: "Если Raspberry Pi 5 уже есть, в простое он обойдётся примерно в 0,98 € в месяц по немецкому тарифу из примера. Аренда сервера с доменом стоит 9,86 €. Сначала попробуйте Actual Budget на своём компьютере. Прежде чем доверить серверу все записи, восстановите копию в другом месте."
coverAlt: "Из цветочного горшка растёт маленький сервер с бухгалтерской книгой. Рядом стоит лейка."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:18:56Z
newsletter: false
devto: false
---

Для одной валюты я бы начал с Actual, для автоматической сортировки операций по правилам взял бы Firefly III. Я делаю [Pursekin](/ru/docs/self-host) для семей с отдельными логинами и разными валютами. Понадобятся сервер с Ubuntu, Docker Compose, домен и почта для входа. Выписки загружаются файлами.

## Сколько выйдет за год?

| Устройство          | В простое | За месяц | За год  |
| ------------------- | --------- | -------- | ------- |
| Raspberry Pi 5      | 3.6 W     | €0.98    | €11.76  |
| Intel N100          | 9 W       | €2.45    | €29.40  |
| Аренда VPS и домена | —         | €9.86    | €118.32 |

Цены в Германии на 28 декабря 2026 года. Умножьте мощность в ваттах на 730 часов, разделите на 1 000 и умножьте на 0,373 € за кВт⋅ч. Покупку техники и дополнительную нагрузку я не учитывал. Аренда стоит 9,50 €, домен ещё 0,36 € в месяц.

## Как попробовать Actual на компьютере?

Запустите Docker. Команда ниже сохраняет данные в домашнем каталоге и разрешает доступ только с этого компьютера. Для пробы возьмите пустую папку.

```sh
docker run --pull=always --restart=unless-stopped -d \
  -p 127.0.0.1:5006:5006 \
  -v "$HOME/actual-data:/data" --name my_actual_budget \
  actualbudget/actual-server:latest
```

На этом же компьютере откройте http://127.0.0.1:5006 и сразу задайте пароль. Для удалённого доступа сначала настройте HTTPS. Не выставляйте порт контейнера в интернет.

## Удастся ли вернуть данные?

Храните зашифрованную копию на другой машине, а пароль от неё и настройки сервера отдельно. По [инструкции для Pursekin](/ru/docs/backups) восстановите данные в отдельную базу. Сверьте последние операции и остатки.

Отдельно восстановите файлы и откройте один из чеков. Даже в исправной базе может остаться ссылка на пропавший файл. Повторите проверку после обновления.

## Источники

[Actual Budget](https://actualbudget.org/docs/install/docker/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md) · [BDEW](https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf) · [Raspberry Pi](https://raspberry.tips/en/raspberrypi-tutorials/raspberry-pi-power-consumption-update-2026-all-models-compared) · [N100](https://raspberry.tips/raspberrypi-tutorials/mini-pc-vergleich-n100-n150-n350) · [netcup](https://www.netcup.com/de/server/vps) · [INWX](https://www.inwx.de/de/domain/pricelist)
