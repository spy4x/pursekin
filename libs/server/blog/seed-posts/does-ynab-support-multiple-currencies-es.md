---
slug: does-ynab-support-multiple-currencies-es
language: es
translationOf: does-ynab-support-multiple-currencies
title: "¿Puedo usar varias monedas en YNAB?"
description: "YNAB admite una moneda por plan. Si cobras en dólares y pagas el alquiler en euros, su guía recomienda dos planes."
tldr:
  - "YNAB admite una moneda por plan. Si cobras en dólares y pagas el alquiler en euros, su guía recomienda dos planes."
  - "Para un viaje suele bastar una categoría. Apunta el cargo definitivo de la tarjeta en la moneda de tu cuenta."
topic: "Monedas"
intro: "YNAB admite una moneda por plan. Si cobras en dólares y pagas el alquiler en euros, su guía recomienda dos planes. Para un viaje suele bastar una categoría. Apunta el cargo definitivo de la tarjeta en la moneda de tu cuenta."
coverAlt: "Dos huchas en forma de cerdito se dan la espalda en el sofá. Entre ellas hay billetes."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:13:43Z
newsletter: false
devto: false
---

Después de pasar dinero a mi cuenta en euros para pagar el alquiler, quiero saber cuánto me queda entre las dos cuentas. Con dos planes tengo que hacer esa suma a mano.

## ¿Cómo registro el cambio?

Reserva una categoría para la transferencia en el plan en dólares y registra ahí la salida. En el de euros, reparte el importe que llegó después de las comisiones. Al juntar los informes, excluye ambos movimientos para no inflar los ingresos y los gastos.

Actual Budget ofrece una regla experimental con un tipo de cambio manual. A 1,10, los 2.400 euros figuran como 2.640 dólares. Si el cambio sube a 1,15, el informe se queda corto en 120 dólares.

## ¿De dónde salen esos 100 dólares?

Prueba con 4.000 dólares y 2.000 euros. Sube el cambio de 1,10 a 1,15. El saldo conjunto pasa de 6.200 a 6.300 dólares sin que hayas cobrado nada.

<CurrencySwing />

## ¿Cómo cuadra el mes?

| Movimiento         | USD     | EUR     | USD/EUR | Valor en USD |
| ------------------ | ------- | ------- | ------- | ------------ |
| Saldo inicial      | $4,000  | €2,000  | 1.10    | $6,200       |
| Sueldo             | +$5,000 |         |         | +$5,000      |
| Seguro             | −$300   |         |         | −$300        |
| Transferencia      | −$2,240 | +€2,000 | 1.11    | −$20         |
| Alquiler           |         | −€1,200 | 1.11    | −$1,332      |
| Compra             |         | −€400   | 1.14    | −$456        |
| Ganancia cambiaria |         |         |         | +$128        |
| Saldo final        | $6,460  | €2,400  | 1.15    | $9,220       |

El banco cobró 2.240 dólares y abonó 2.000 euros que valían 2.220 dólares ese día. El cambio costó 20 dólares. De los 128 de ganancia cambiaria quedan 108. La cuenta da 6.200 + 5.000 − 2.088 + 108 = 9.220.

Desarrollo [Pursekin](/es/features/multi-currency). Guarda ambos importes de la transferencia y no se conecta al banco. Antes de mirar el total, coteja cada saldo con su extracto en la moneda original.

## Fuentes

[YNAB](https://support.ynab.com/en_us/using-multiple-currencies-in-ynab-a-guide-SyBF6PHno) · [Actual Budget](https://actualbudget.org/docs/budgeting/multi-currency/)
