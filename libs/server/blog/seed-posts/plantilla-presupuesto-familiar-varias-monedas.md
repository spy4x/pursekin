---
slug: plantilla-presupuesto-familiar-varias-monedas
language: es
translationOf: multi-currency-budget-spreadsheet
title: "Plantilla de presupuesto familiar en varias monedas, gratis"
seoTitle: "Plantilla de presupuesto familiar en varias monedas"
description: "Plantilla de presupuesto familiar gratis para Excel, Google Sheets y LibreOffice. Guarda el tipo de cambio de cada día y no reescribe los meses pasados."
tldr:
  - "Es un .xlsx gratuito para Excel, Google Sheets y LibreOffice, sin registro ni macros. El texto del archivo está en inglés."
  - "De cada pago guarda tres cosas: el importe, la moneda y el tipo de cambio de ese día."
  - "Una sola celda con el cambio de hoy reescribe el pasado. En el ejemplo, diciembre sube de 1.818,72 $ a 1.891,44 $ sin comprar nada."
  - "Google Sheets busca cambios antiguos con GOOGLEFINANCE. Excel, con HISTORIALCOTIZACIONES, si tienes Microsoft 365."
topic: Monedas
intro: "Una plantilla gratuita que suma un mes en varias monedas y deja el total del mes pasado donde estaba, aunque el tipo de cambio se mueva."
coverAlt: "Una huevera con una moneda distinta en cada hueco: redonda, ondulada, de siete lados, con agujero. En uno hay un erizo hecho una bola, con la esperanza de pasar por divisa."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

¿Solo vienes por el archivo? [Aquí tienes la plantilla (.xlsx, gratis)](/files/multi-currency-budget-spreadsheet.xlsx). Más abajo te cuento cómo funciona.

![La hoja Month de diciembre de 2026, en inglés: ingresos, 4.500,00; gastado, 1.818,72; sobran 2.681,28 dólares. Debajo, presupuesto y gasto real por categoría. Comer fuera se pasa en 6,84, en rojo. El ramen lo valía.](/shots/blog-sheet-month.webp)

Esta plantilla de presupuesto familiar suma un mes de dólares, euros y yenes, y dentro de un año
seguirá dando el mismo resultado. El truco es que cada pago guarda el tipo de cambio de su propio día.

**[Descargar la plantilla (.xlsx, 200 KB)](/files/multi-currency-budget-spreadsheet.xlsx)**

De momento el archivo solo existe en inglés. Tiene seis hojas, y aquí las llamo por su nombre con la
traducción al lado: así las encuentras sin diccionario.

Es un .xlsx corriente: Excel y LibreOffice lo abren tal cual. En Google Sheets, crea una hoja de cálculo
vacía y ve a [Archivo > Importar](https://support.google.com/docs/answer/40608?hl=es). No lleva macros ni
enlaces a otros archivos, y tampoco te pide el correo.

Yo hago Pursekin, una aplicación de finanzas para quien vive con varias monedas. O sea, que un vendedor de
paraguas te está regalando un periódico para que te tapes la cabeza. Es un buen periódico.

## ¿Cómo relleno la primera fila?

El archivo trae un ejemplo: alguien cobra en dólares, paga el alquiler en euros y se va de viaje a Japón.
Los importes y los tipos de cambio son inventados. Las celdas amarillas son tuyas; las blancas hacen
las cuentas.

Date una vuelta, vacía las celdas amarillas de tres hojas y pon lo tuyo:

1. **Accounts (cuentas):** un nombre, su moneda y lo que hay dentro hoy.
2. **Rates (tipos de cambio):** una fecha y cuánto vale ese día 1 euro o 1 yen en tu moneda principal.
3. **Transactions (movimientos):** fecha, cuenta, categoría e importe. Lo que sale lleva un menos delante.

La moneda, el tipo de cambio y el importe convertido aparecen solos. La hoja Month (mes) te enseña después
los ingresos, los gastos y lo que queda de cada presupuesto.

Tu moneda principal es una única celda de la primera hoja, Start here (empieza aquí). Si eliges el yen, los
totales pierden los decimales, porque nadie paga con medio yen. Los cambios del ejemplo están en dólares:
si pones otra moneda, por ejemplo el euro, escribe cambios nuevos.

## ¿Qué tres columnas necesita un presupuesto en varias monedas?

El importe, su moneda y el tipo de cambio de ese día. Todo lo demás sale de ahí.

![Un taburete de tres patas al que le falta una sostiene una pila de monedas. En el lugar de la pata hay una tortuga que, por la cara, lleva ahí un buen rato.](/shots/blog-sheet-two-legged-stool.svg)

| Dic. |          Pago | Mon. |   Tipo |           En USD |
| ---- | ------------: | ---- | -----: | ---------------: |
| 1    | −&#8288;1.100 | EUR  |   1,10 | −&#8288;1.210,00 |
| 5    | −&#8288;86,40 | EUR  |   1,11 |    −&#8288;95,90 |
| 14   | −&#8288;4.800 | JPY  | 0,0064 |    −&#8288;30,72 |
| 26   | −&#8288;58,00 | EUR  |   1,14 |    −&#8288;66,12 |

La columna del cambio busca el último que haya en la fecha del pago o antes. El día 5 era sábado, así que le tocó
el del viernes. Sin las comprobaciones de celdas vacías, la fórmula de la fila 9 de Transactions queda así:

```
=INDICE(Rates!$B$6:$I$505; COINCIDIR(A9; Rates!$A$6:$A$505; 1); COINCIDIR(E9; Rates!$B$5:$I$5; 0))
```

La última columna es el importe por el cambio, redondeado al céntimo: `=REDONDEAR(D9*F9; 2)`.

En el archivo no hay que traducir nada: el programa muestra cada fórmula en su idioma. Los nombres de
arriba son los de Excel y Google Sheets en español. Si tu hoja de cálculo usa punto decimal, como es
habitual en México, separa los argumentos con comas en vez de punto y coma.

¿Tu banco aplicó su propio cambio? Escríbelo encima de la fórmula, solo en esa fila. Las demás ni se
enteran.

## ¿Por qué una celda con «el cambio de hoy» reescribe el mes pasado?

Porque todos los pagos antiguos miran esa celda. La actualizas en enero y diciembre se recalcula con
un cambio que en diciembre no existía.

![Un mapache subido a una escalera pinta de azul un retrato de familia de tres gatos para que haga juego con el sofá nuevo. Lleva dos gatos. El tercero ya se lo ve venir.](/shots/blog-sheet-repainted-portrait.svg)

Muchas hojas caseras funcionan así, y da gusto verlas: una celda amarilla para el euro, otra para el yen y
todas las filas multiplicadas por ellas. Este es el mismo diciembre, contado de las dos maneras:

| Cuándo miras                     | Un solo cambio | El cambio de cada día |
| -------------------------------- | -------------: | --------------------: |
| 8 de enero, con el euro a 1,16   |     1.891,44 $ |            1.818,72 $ |
| Más adelante, con el euro a 1,25 |     2.019,01 $ |            1.818,72 $ |

Son 200 $ más de gasto en un mes que ya se acabó. No has comprado nada. Ha subido el euro, y el
alquiler del 1 de diciembre ha subido con él, solo sobre el papel.

Compruébalo tú. La última hoja, The trap (la trampa), tiene las dos versiones. Cambia allí el euro a 1,25 y
mira qué columna se mueve. Después añade en Rates una fila con fecha 15 de enero de 2027, 1,25 para el euro
y 0,0062 para el yen: diciembre sigue en 1.818,72 $ y solo cambia Accounts.

Accounts sí tiene que cambiar. «¿Cuánto tengo hoy?» se responde con el cambio de hoy. «¿Cuánto gasté en
diciembre?», con los de diciembre.

## ¿Cómo encuentro el tipo de cambio de una fecha pasada?

En Google Sheets, con `GOOGLEFINANCE`. En Excel, con `HISTORIALCOTIZACIONES`. Y en cualquier sitio,
escribiéndolo a mano.

![Un tejón con delantal de sumiller levanta una botella a la luz de una vela y entorna los ojos para adivinar la añada de la moneda que hay dentro.](/shots/blog-sheet-coin-cellar.svg)

Ejecuté todas las fórmulas del archivo en dos programas, LibreOffice 26.8 y Gnumeric 1.12, el 28 de diciembre de
2026, y los totales coincidieron. Son funciones comunes y con muchos años, como `SUMAR.SI.CONJUNTO` o `COINCIDIR`,
que Excel y Google Sheets también tienen, pero todavía no he abierto el archivo en ninguno de los dos.
Las dos fórmulas que siguen solo existen en Google Sheets y en Excel. Las monté con las páginas de Google y
de Microsoft, leídas ese mismo día, y no las he ejecutado.

### Google Sheets: el cambio de una fecha con GOOGLEFINANCE

Con tu moneda principal en la primera hoja y la fecha en A6, esto va en la celda B6 de Rates:

```
=INDICE(GOOGLEFINANCE("CURRENCY:"&B$5&'Start here'!$B$3; "price"; $A6); 2; 2)
```

Si le das una fecha, `GOOGLEFINANCE` devuelve una tablita con encabezados, aunque sea un solo día.
`INDICE` saca el número de ahí. Lo cuenta
[la página de Google](https://support.google.com/docs/answer/3093281?hl=es), que también avisa de que los
datos se dan «tal cual» y no están pensados para operar en bolsa. Si tus funciones salen en inglés,
escribe `INDEX`, o [cambia el idioma de las funciones](https://support.google.com/docs/answer/58515?hl=es).

Cuando aparezcan los números, cópialos y pégalos como valores. Un cambio que ya es solo un número no
puede cambiar de opinión.

### Excel: HISTORIALCOTIZACIONES, con Microsoft 365

```
=HISTORIALCOTIZACIONES("EUR/USD"; A6; A6; 0; 0; 1)
```

Pide el cierre de un solo día, sin la fila de encabezados. Según
[la página de Microsoft](https://support.microsoft.com/es-es/excel/functions/stockhistory-function), hace
falta Microsoft 365 Personal, Familia, Empresa Estándar o Empresa Premium. De pares de divisas no dice
nada. Aparecen en
[el anuncio del equipo de Excel](https://techcommunity.microsoft.com/blog/excelblog/announcing-stockhistory/1404338)
(en inglés), que también explica que los fines de semana se saltan. Si el texto no funciona, el anuncio
propone convertir antes el par al tipo de datos Cotizaciones.

El [tipo de datos Divisas](https://support.microsoft.com/es-es/excel/get-a-currency-exchange-rate) de Excel
también requiere Microsoft 365 y da el cambio actual. Para el mes pasado es la respuesta perfecta a otra
pregunta.

### En cualquier programa: a mano

El Banco Central Europeo publica
[tipos de referencia](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)
(página en inglés) los días laborables, hacia las 16:00, hora central europea. Dicen cuánto vale 1 euro. Si tu
moneda principal es el euro, dales la vuelta: con el euro a 1,16 dólares, escribe `=1/1,16` para el dólar.
El peso mexicano está en la lista. Otras monedas latinoamericanas, como el peso argentino o el
colombiano, no; para esas, usa los datos del banco central de tu país.

Con una fila por semana, una casa va sobrada. Añade siempre la nueva al final y no toques las
viejas. Diciembre aún las necesita.

## ¿Cómo apunto un traspaso entre mis propias cuentas?

Con dos filas, las dos con la categoría Transfer (traspaso): un menos donde salió el dinero y un más donde
llegó. Ninguna es un gasto ni un ingreso.

![Un pez dorado salta de una pecera a otra. Junto a cada pecera hay un gato con la servilleta puesta, convencido de que el pez es su cena.](/shots/blog-sheet-leaping-goldfish.svg)

En el ejemplo, salen 1.680 $ de la cuenta en dólares y llegan 1.500 € a la cuenta en euros. Con esos 1.500 € se
pagan después la compra y el siguiente alquiler.

Si cuentas el traspaso como gasto, pagas la misma compra dos veces: una cuando salen los dólares y otra
cuando salen los euros. Con los dos traspasos del ejemplo, diciembre presumiría de 3.698,72 $ en vez de 1.818,72 $.

La hoja Month también suma los traspasos: −&#8288;23,00 $. Eso te costó cambiar tu propio dinero. Aquel día
1.500 € valían 1.665 $ y pagaste 1.680 $, así que 15 $ se quedaron en la casa de cambio. Los otros 8 $ se fueron
con los yenes.

## ¿Cuándo es mejor una hoja de cálculo que una aplicación?

Cuando una sola persona lleva las cuentas, hace pocos pagos al día y disfruta viendo cómo salen los números. La
hoja es tuya como no lo es ninguna aplicación. ¿Quieres una columna «me arrepiento»? Pues la pones.

![A una caseta de perro le han salido una torre, un balcón, una escalera de caracol y una antena parabólica. El perro está sentado fuera, porque dentro ya no cabe un perro.](/shots/blog-sheet-dog-house.svg)

Empieza a doler cuando:

- escriben dos personas, una ordena una sola columna y el alquiler acaba con la fecha del ramen;
- pagas en la caja, piensas «luego lo apunto» y el domingo por la noche te espera una montaña de tiques;
- el banco te da un extracto de 200 líneas y la función de importar eres tú;
- una tercera y una cuarta moneda piden su cambio cada semana, y encima te toca hacer de banco central.

El archivo también tiene paredes: 15 cuentas, 8 monedas además de la principal, 20 categorías y 1.000 movimientos.
Con tres pagos al día, dan para unos once meses.

Si te has visto en esa lista, Pursekin guarda las mismas tres cosas de cada pago y
[busca solo el tipo de cambio del día](/es/features/multi-currency). Un traspaso se apunta una vez, con los
dos importes.

Y si el perro todavía cabe en la caseta, quédate con la caseta.
