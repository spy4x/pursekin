---
slug: finanzguru-alternative-open-source-ru
language: ru
translationOf: finanzguru-alternative-open-source
title: "Чем заменить Finanzguru в Германии, если нужен открытый код?"
description: "Если банк поддерживает FinTS, получать операции можно через Hibiscus. Для бюджета на компьютере я бы попробовал Actual Budget."
tldr:
  - "Если банк поддерживает FinTS, получать операции можно через Hibiscus. Для бюджета на компьютере я бы попробовал Actual Budget."
  - "Ни один из открытых вариантов ниже не повторяет полностью и банковские подключения Finanzguru, и распознавание договоров."
topic: "Вопросы"
intro: "Если банк поддерживает FinTS, получать операции можно через Hibiscus. Для бюджета на компьютере я бы попробовал Actual Budget. Ни один из открытых вариантов ниже не повторяет полностью и банковские подключения Finanzguru, и распознавание договоров."
coverAlt: "Под серебряной крышкой лежит конверт с банковской выпиской, тремя синими кружками и моноклем."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:17:23Z
newsletter: false
devto: false
---

Чего вам будет больше не хватать, автоматической загрузки операций или напоминания о продлении договора на связь? Я продаю облачный доступ к Pursekin. Сравнил документацию и цены 28 декабря 2026 года. Подключение к каждому банку не проверял.

## За что придётся платить?

| Приложение                                                | Как получает или хранит данные                  | Цена                                           |
| --------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| [Finanzguru](https://finanzguru.de/)                      | Автозагрузка, дата-центр в Германии             | Бесплатно, Plus 0,99 € в неделю                |
| [Outbank](https://outbankapp.com/)                        | Шифрование на устройствах, распознаёт договоры  | 39,99 € в год                                  |
| [MoneyMoney](https://moneymoney.app/)                     | Загружает операции на Mac                       | 79,99 € в год                                  |
| [Hibiscus](https://github.com/willuhn/hibiscus)           | FinTS на компьютере                             | Бесплатно                                      |
| [Actual Budget](https://github.com/actualbudget/actual)   | Можно подключить Enable Banking                 | Бесплатно                                      |
| [Firefly III](https://github.com/firefly-iii/firefly-iii) | Отдельный Data Importer на сервере              | Бесплатно плюс сервер                          |
| [Pursekin](https://github.com/spy4x/pursekin)             | Импорт файлов, разные валюты и отдельные логины | Свой сервер или облако за 4 $ в месяц на семью |

У первых трёх код закрыт. Если важны договоры, я бы начал с Outbank. Если нужен открытый код, проверьте, видит ли Hibiscus именно ваш тип счёта. Pursekin к банку не подключается.

## Как перенести историю?

Finanzguru Plus выгружает операции в Excel. Оставьте оригинал и сохраните копию в CSV. Я не пробовал загружать настоящую выгрузку Finanzguru в [Pursekin](/ru/features/import). Начните с одного счёта за месяц. Сверьте даты, знаки у возвратов и конечный остаток с выпиской.

Если цифры расходятся, возьмите файл из самого банка. До отмены подписки сохраните отдельно список договоров и сроки расторжения. Из суммы последнего платежа их не узнать.

## Источники

[Finanzguru Plus](https://hilfe.finanzguru.de/de/articles/1509506) · [Excel](https://hilfe.finanzguru.de/de/articles/1491650) · [Outbank](https://outbankapp.com/preise/) · [MoneyMoney](https://moneymoney.app/preise/) · [Actual Budget](https://actualbudget.org/docs/advanced/bank-sync/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/third-party-providers.md)
