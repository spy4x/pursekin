---
slug: what-the-first-version-of-my-finance-app-got-wrong-es
language: es
translationOf: what-the-first-version-of-my-finance-app-got-wrong
title: "Cinco errores de cálculo en la primera versión de mi app de finanzas"
description: "Al escribir 100.000 yenes, mi aplicación mostraba diez millones. La prueba pasaba."
tldr:
  - "Al escribir 100.000 yenes, mi aplicación mostraba diez millones. La prueba pasaba."
  - "Reescribí la aplicación. De la primera versión conservé los ejemplos que permitían reproducir los errores."
topic: "Mis errores"
intro: "Al escribir 100.000 yenes, mi aplicación mostraba diez millones. La prueba pasaba. Reescribí la aplicación. De la primera versión conservé los ejemplos que permitían reproducir los errores."
relatedFeature: multi-currency
coverAlt: "Hay una manzana junto a la caja. Tres pantallas muestran montones de monedas distintos."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:22:13Z
newsletter: false
devto: false
---

Ninguno de estos fallos hacía que la aplicación se cerrara. Te daba una cifra que podías creer. Estos son los casos que ahora compruebo.

## ¿Cómo aparecieron diez millones de yenes?

El formulario daba por hecho que todas las monedas tenían dos decimales. La prueba confirmaba que 12 se convertía en 1.200. Funciona en dólares. El yen no tiene decimales. Ahora una prueba introduce yenes, dólares y dinares de Baréin, con tres decimales, en el formulario real.

## ¿Cuánto costó una sola compra?

Tres paneles daban tres cifras. Uno sumaba yenes y dólares directamente. Otro usaba un cambio de ejemplo de 110,5 yenes por dólar cuando rondaba los 154. Hoy todos usan el mismo cálculo. Cada operación se convierte al cambio de su fecha y se redondea una sola vez.

## ¿Por qué se pasaban todos los presupuestos del año?

Comparaba la compra de todo el año con el límite de un mes. Ahora compruebo que ambos importes cubran el mismo periodo.

## ¿Dónde se metió la cuenta?

Cuando faltaba un tipo de cambio, la cuenta desaparecía del total sin aviso. Si falta una parte, hay que indicarlo junto al total.

## ¿Qué pasaba al editar una transferencia?

Leyendo el código vi que al cambiar 100 dólares por 200, el otro lado habría mostrado 20.000 yenes. Había copiado los centavos. A 154 yenes por dólar serían 30.800. Ahora guardo los dos importes que figuran en el banco.

## ¿Bastó con empezar de nuevo?

El nuevo importador habría leído Rp150,000 de YNAB como 150 rupias indonesias. Interpretó la coma como separador decimal y dividió el importe por mil. Ese ejemplo también tiene ahora su propia prueba.

## Fuentes

[parseCurrencyInput](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/libs/shared/helpers/format.ts#L159) · [ledger.ts](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/transactions/ledger.ts#L76) · [JPY · USD · BHD](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/e2e/accounts.e2e.ts#L297) · [YNAB · IDR](https://github.com/spy4x/pursekin/pull/1045)
