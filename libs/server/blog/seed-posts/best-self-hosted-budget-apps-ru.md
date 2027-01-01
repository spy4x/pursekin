---
slug: best-self-hosted-budget-apps-ru
language: ru
translationOf: best-self-hosted-budget-apps
title: "Какое приложение для бюджета поставить на свой сервер?"
description: "Для одного человека и одной валюты я бы начал с Actual Budget. Сервер на старте не нужен."
tldr:
  - "Для одного человека и одной валюты я бы начал с Actual Budget. Сервер на старте не нужен."
  - "Для общего бюджета в разных валютах я бы сравнил Sure и Pursekin. У каждого члена семьи будет свой вход."
topic: "Вопросы"
intro: "Для одного человека и одной валюты я бы начал с Actual Budget. Сервер на старте не нужен. Для общего бюджета в разных валютах я бы сравнил Sure и Pursekin. У каждого члена семьи будет свой вход."
coverAlt: "За судейским столом сидит кошелёк с молотком. Его место среди копилок пустует."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:10:50Z
newsletter: false
devto: false
---

Если вам просто нужно понять, куда уходят деньги, сначала установите Actual Budget на компьютер. Домен и сервер можно выбрать потом. Я сам делаю Pursekin и продаю доступ к облаку. Остальные четыре приложения сравнил по документации и коду 27 декабря 2026 года, без пробной установки.

## Что окажется решающим через месяц?

| Приложение                                                 | Что умеет лучше всего               | Где подвох                                      |
| ---------------------------------------------------------- | ----------------------------------- | ----------------------------------------------- |
| [Actual Budget](https://github.com/actualbudget/actual)    | Бюджет по конвертам                 | Одна валюта, для отдельных логинов нужен OpenID |
| [Firefly III](https://github.com/firefly-iii/firefly-iii)  | Правила и подробная история         | Разные пользователи ведут разные книги          |
| [Sure](https://github.com/we-promise/sure)                 | Банковские подключения и инвестиции | Проверьте поддержку вашего банка                |
| [ezBookkeeping](https://github.com/mayswind/ezbookkeeping) | Быстрая запись на Raspberry Pi      | Нет лимитов бюджета                             |
| [Pursekin](https://github.com/spy4x/pursekin)              | Общие счета в разных валютах        | Выписку нужно загружать файлом                  |

## Проверьте одну обычную неделю

Возьмите выписку с зарплатой, покупкой и переводом между своими счетами. Сверьте остатки. Перевод не должен попасть в расходы. Пусть второй человек со своего телефона внесёт покупку под своим именем. Если для этого пришлось передать пароль, вы уже нашли ограничение.

На PikaPods размещение стоило от $2 в месяц для Actual, $2,65 для Firefly III и $2,95 для Sure. Мой облачный тариф стоит $4 за семью. На своём сервере остаются расходы на электричество и ваше время.

Для Pursekin нужны Ubuntu, домен и отправка писем с кодами входа. Прежде чем переносить год операций, [проверьте установку](/ru/docs/self-host), сделайте резервную копию и откройте её на тестовой машине.

## Источники

[Actual Budget · OpenID](https://actualbudget.org/docs/config/multi-user/) · [Firefly III · FAQ](https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md) · [Sure](https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md) · [ezBookkeeping](https://ezbookkeeping.mayswind.net/comparison/) · [PikaPods](https://www.pikapods.com/apps)
