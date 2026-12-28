---
slug: kak-vesti-semeynyy-byudzhet-es
language: es
translationOf: kak-vesti-semeynyy-byudzhet
title: "Plantilla de presupuesto familiar para dos sueldos distintos"
description: "Ana y Pável cobran 120.000 y 80.000 rublos netos. Si pagan los gastos comunes a medias, a Pável le faltan 10.000."
tldr:
  - "Ana y Pável cobran 120.000 y 80.000 rublos netos. Si pagan los gastos comunes a medias, a Pável le faltan 10.000."
  - "Copia la tabla en Excel o Google Sheets para comparar lo previsto con lo real. La última fila muestra cuánto queda por repartir."
topic: "Preguntas"
intro: "Ana y Pável cobran 120.000 y 80.000 rublos netos. Si pagan los gastos comunes a medias, a Pável le faltan 10.000. Copia la tabla en Excel o Google Sheets para comparar lo previsto con lo real. La última fila muestra cuánto queda por repartir."
coverAlt: "Hay recibos sobre la mesa de la cocina. Una tetera ocupa una silla y un conejo de peluche está en la trona."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:20:43Z
newsletter: false
devto: false
---

¿Cuánto aporta cada uno a la cuenta común? Yo empezaría por cuánto quiere conservar cada uno para sus gastos. En esta familia ficticia, la respuesta cambia la aportación en 20.000 rublos.

## Prepara el primer mes

Quieren ahorrar 14.000. La vivienda, la compra y las salidas cuestan más de lo previsto. Ahorran algo en transporte y ropa. Al final consiguen guardar 11.600.

Pega el bloque completo en A1. Si cae en una sola columna, separa el texto por tabulaciones. Comprueba que B15 muestre 200000 y B16 marque cero.

```
Categoría	Plan	Real	Resto
Ingresos de Ana	120000	120000	=C2-B2
Ingresos de Pável	80000	80000	=C3-B3
Ingresos totales	=B2+B3	=C2+C3	=C4-B4
Vivienda y suministros	58000	59400	=B5-C5
Teléfono y suscripciones	3000	3000	=B6-C6
Colegio y actividades	12000	12000	=B7-C7
Compra y hogar	45000	48700	=B8-C8
Transporte	10000	8600	=B9-C9
Restaurantes y ocio	12000	14200	=B10-C10
Ropa y salud	10000	6500	=B11-C11
Dinero personal	20000	20000	=B12-C12
Gastos irregulares	16000	16000	=B13-C13
Ahorro	14000	11600	=B14-C14
Total repartido	=B5+B6+B7+B8+B9+B10+B11+B12+B13+B14	=C5+C6+C7+C8+C9+C10+C11+C12+C13+C14	=B15-C15
Sin asignar	=B4-B15	=C4-C15
```

Para el mes siguiente duplica la hoja y borra solo C2:C3 y C5:C14. Conserva las fórmulas de C4, C15 y C16. Sustituye los importes previstos de la columna B.

Los 16.000 de gastos irregulares salen de sumar un año entero. Vacaciones por 120.000, regalos por 30.000, colegio por 24.000 y seguros por 18.000 suman 192.000. Divide entre doce y aparta esa cantidad cada mes.

## ¿Cuánto ingresa cada uno?

Necesitan 180.000 en común. Con 90.000 por cabeza, a Pável le faltan 10.000. Si aportan según sus ingresos, pagan 108.000 y 72.000 y conservan 12.000 y 8.000. Si ponen 110.000 y 70.000, cada uno se queda con 10.000.

Si por 500 euros llegan 46.500 rublos, anota ambos importes. El cambio de esa operación fue de 93 rublos por euro y se mantiene aunque mañana cambie la cotización.

Al cerrar el mes, compara los saldos con los extractos. Elegid una partida que os haya sorprendido y acordad qué cambiar el mes siguiente.
