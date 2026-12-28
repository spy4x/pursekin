---
slug: finanzguru-alternative-open-source-es
language: es
translationOf: finanzguru-alternative-open-source
title: "¿Qué alternativa de código abierto hay a Finanzguru en Alemania?"
description: "Hibiscus descarga movimientos si tu banco admite FinTS. Si quieres llevar el presupuesto en tu ordenador, probaría Actual Budget."
tldr:
  - "Hibiscus descarga movimientos si tu banco admite FinTS. Si quieres llevar el presupuesto en tu ordenador, probaría Actual Budget."
  - "Ninguna de las opciones abiertas de la lista reproduce por completo las conexiones bancarias y la detección de contratos de Finanzguru."
topic: "Preguntas"
intro: "Hibiscus descarga movimientos si tu banco admite FinTS. Si quieres llevar el presupuesto en tu ordenador, probaría Actual Budget. Ninguna de las opciones abiertas de la lista reproduce por completo las conexiones bancarias y la detección de contratos de Finanzguru."
coverAlt: "Bajo una campana de plata hay un sobre con un extracto bancario, tres círculos azules y un monóculo."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:17:23Z
newsletter: false
devto: false
---

¿Qué echarías de menos primero, los movimientos automáticos o el aviso de renovación del contrato de móvil? Vendo el alojamiento de Pursekin. Comparé documentación y precios el 28 de diciembre de 2026, sin probar cada banco.

## ¿Qué incluye el precio?

| Aplicación                                                | Conexión o almacenamiento                               | Precio                                           |
| --------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------ |
| [Finanzguru](https://finanzguru.de/)                      | Sincronización automática, datos en Alemania            | Gratis, Plus 0,99 €/semana                       |
| [Outbank](https://outbankapp.com/)                        | Datos cifrados en tus dispositivos, reconoce contratos  | 39,99 €/año                                      |
| [MoneyMoney](https://moneymoney.app/)                     | Sincronización bancaria en Mac                          | 79,99 €/año                                      |
| [Hibiscus](https://github.com/willuhn/hibiscus)           | FinTS en tu ordenador                                   | Gratis                                           |
| [Actual Budget](https://github.com/actualbudget/actual)   | Conexión opcional con Enable Banking                    | Gratis                                           |
| [Firefly III](https://github.com/firefly-iii/firefly-iii) | Data Importer aparte en tu servidor                     | Gratis más alojamiento                           |
| [Pursekin](https://github.com/spy4x/pursekin)             | Archivos, cuentas de usuario separadas y varias monedas | Servidor propio o nube por 4 USD/mes por familia |

Las tres primeras tienen código cerrado. Para detectar contratos miraría Outbank. Si buscas código abierto, comprueba que Hibiscus admite tu tipo de cuenta, además de tu banco. Pursekin no se conecta al banco.

## ¿Cómo te llevas el historial?

Finanzguru Plus exporta a Excel. Guarda el original y crea una copia en CSV. No he probado una exportación real de Finanzguru en [Pursekin](/es/features/import). Empieza con un mes de una sola cuenta. Compara las fechas, el signo de los reembolsos y el saldo final con el extracto.

Si no cuadra, prueba el archivo del propio banco. Antes de cancelar la suscripción, guarda aparte los contratos y los plazos de preaviso. Un listado de cargos no te dirá cuándo tienes que avisar.

## Fuentes

[Finanzguru Plus](https://hilfe.finanzguru.de/de/articles/1509506) · [Excel](https://hilfe.finanzguru.de/de/articles/1491650) · [Outbank](https://outbankapp.com/preise/) · [MoneyMoney](https://moneymoney.app/preise/) · [Actual Budget](https://actualbudget.org/docs/advanced/bank-sync/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/third-party-providers.md)
