---
slug: kak-perenesti-dannye-iz-dzen-mani-es
language: es
translationOf: kak-perenesti-dannye-iz-dzen-mani
title: "Cómo dejar Zenmoney sin perder tu historial"
seoTitle: "Cómo exportar datos de Zenmoney a una app de código abierto"
description: "Cómo exportar datos de Zenmoney en CSV, probar un solo mes en una app de código abierto y descubrir las transferencias que se hacen pasar por gastos."
tldr:
  - "Exporta desde la app móvil de Zenmoney: Más, Ajustes, Exportar operaciones a CSV."
  - "Pasa primero un mes cerrado y compruébalo. Los demás años pueden esperar."
  - "Revisa los gastos aparte de los saldos: una transferencia partida en dos solo se nota en los gastos."
  - "Si lo que más usas es la sincronización automática con el banco, quédate en Zenmoney."
topic: Preguntas
intro: "Para exportar tus datos de Zenmoney a una app de código abierto, guarda las operaciones en CSV, importa un solo mes y compara saldos, gastos y transferencias. Si el mes cuadra, trae el resto. Que los saldos coincidan no basta: también coinciden con los gastos mal."
coverAlt: "Un gato naranja con una maletita azul entra el primero en la casa nueva. Las cajas y la planta esperan su veredicto en el porche."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T05:01:00Z
newsletter: false
devto: false
---

En Rusia, el primero en entrar en una casa nueva es el gato. Los muebles esperan a ver qué opina. Con
las cuentas funciona igual de bien: un mes cruza la puerta y los otros diez años aguardan en el
porche.

Una de las apps de abajo, Pursekin, la hago yo, así que arbitro un partido en el que también juego.
Por eso cada dato sobre las demás lleva su enlace, comprobado el 28 de diciembre de 2026. Los archivos
con formato de Zenmoney solo los he probado en Pursekin. De Actual Budget y Firefly III cuento lo que
dice su documentación.

## ¿Cuándo te conviene quedarte en Zenmoney?

Cuando la compra de ayer aparece sola en la app y te parece estupendo. Zenmoney
[carga las operaciones de los bancos que conectas][zen-ai], y en su lista hay más de doscientos de
varios países.

Pursekin no se conecta a ningún banco. Descargas el extracto, lo importas y el mes que viene, otra
vez. Si tu último intento de apuntar gastos a mano duró hasta el jueves, tenlo en cuenta antes de
hacer cajas.

Irse tiene sentido si quieres código abierto, tus datos en tu propio servidor o unas cuentas
compartidas en las que cada uno entra con su usuario. La comparación función por función está en
[Zenmoney y Pursekin, frente a frente](/es/alternatives/zenmoney-alternative).

## ¿Qué app de código abierto acepta el archivo?

La mudanza será fácil o pesada según dos cosas: si la app reconoce las transferencias entre tus
cuentas y qué hace con una segunda moneda.

| App                     | Archivo de Zenmoney                                                                       | Transferencias                                               | Dos monedas                                               | Licencia |
| ----------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------- | -------- |
| [Actual Budget][act]    | [CSV, una cuenta cada vez][act-imp]; tú asignas las columnas                              | [Puede reconocer el otro movimiento al importar][act-tr]     | [No distingue monedas][act-cur]                           | MIT      |
| [Firefly III][ff]       | [CSV con el Data Importer, que va aparte][ff-file], y [una función por columna][ff-roles] | [Las reconoce si ambas cuentas ya constan como tuyas][ff-tr] | [Guarda los dos importes][ff-cur]                         | AGPL-3.0 |
| [Pursekin][pk] (la mía) | [Lo reconoce tal cual](/es/features/import)                                               | Las reconoce si la fila trae las dos cuentas                 | Guarda los dos importes si las cuentas se llaman distinto | AGPL-3.0 |

**Actual Budget** es muy buena opción si vives en una sola moneda y te gusta el método de los
sobres. Tendrás que partir el archivo por cuentas y dejar, en cada transferencia, solo el lado de la
cuenta en la que importas. Importa la primera cuenta, marca el movimiento como transferencia y luego
importa la segunda cuenta.

**Firefly III** es para quien disfruta escribiendo reglas y tiene un servidor por gusto. Crea antes
tus cuentas. Si no sabe que los ahorros son tuyos, cada vez que ahorres lo contará como un gasto.

**Pursekin** lo escribí para un hogar con dinero en varias monedas. Lee el formato de Zenmoney sin
configurar nada. No tiene conexión con bancos, ni app en el App Store, ni asistente de IA.

## ¿Cómo se exportan los datos de Zenmoney?

1. Abre la app del móvil y deja que termine de sincronizar.
2. Ponle a cada cuenta un nombre distinto. Si tienes una «Tarjeta» en rublos y otra «Tarjeta» en
   dólares, llámalas «Tarjeta RUB» y «Tarjeta USD». Más abajo verás por qué.
3. Entra en [«Ещё» → «Настройки» → «Экспорт операций в CSV»][zen-export], o sea, Más, Ajustes,
   Exportar operaciones a CSV. Elige todos los datos. En algunas versiones la opción se llama solo
   «Экспорт».
4. Guarda el archivo, haz una copia y no vuelvas a tocar el original.

Hazlo desde el móvil: el soporte de Zenmoney [ya decía hace cinco años][zen-web] que la descarga en
CSV había dejado de funcionar en la web. La versión web todavía muestra la opción de exportar, pero no
la he probado. Si te animas, no filtres por una cuenta, porque según [un usuario][zen-filter] las
transferencias pierden entonces la otra mitad.

Si Excel lo mete todo en una columna, usa [la importación o «Texto en columnas»][zen-excel]. El
separador es el punto y coma.

Y cuidado con ese archivo: son años de compras en texto claro, incluida aquella freidora. No lo mandes
al grupo de la familia.

## Prueba antes con la copia de un mes

Elige un mes cerrado que tenga al menos una compra y una transferencia entre tus cuentas. Si además
hubo un cambio de moneda, perfecto.

1. En la copia, deja la primera fila, la de los nombres de columna, y las filas de ese mes. Guárdala
   como CSV.
2. Mira en el extracto del banco cuánto había en cada cuenta al empezar y al acabar el mes, y
   apúntalo.
3. En Pursekin, elige un hogar vacío. Abre «Cuentas», pulsa el menú de tres puntos y elige «Importar
   desde otra app». Selecciona la copia. Antes de guardar, revisa la vista previa y las filas que se
   van a omitir.
4. Pon el saldo inicial de cada cuenta. Las columnas que lee Pursekin no lo traen, así que las cuentas
   nuevas empiezan en cero.
5. Comprueba el mes con la tabla de más abajo.

Apunta las diferencias. «Deshacer la importación» quita las operaciones importadas. Se conservan las
que hayas añadido a mano y los cambios en los saldos iniciales de las cuentas que ya existían. Haz
las correcciones solo después de importar todo el historial.

Pruébalo hoy con esa copia; Zenmoney se queda donde está. Pursekin es gratis en
[tu propio servidor](/es/docs/self-host), y en la nube necesitas un [plan de pago](/es/pricing) para
importar.

## ¿Por qué cuadran los saldos si los gastos están mal?

Un noviembre inventado: la tarjeta empieza con 50.000 rublos y los ahorros con 100.000. En todo el mes
hay una compra de 2.400 y una transferencia de 10.000 de la tarjeta a los ahorros. Ni un café. Ya te
he dicho que es inventado.

Pega esto en la celda A1 de Excel o Google Sheets:

```
Cuenta	Inicio	Ingresos	Gastos	Transferencias recibidas	Transferencias enviadas	Debería haber	En la app nueva	Diferencia
Tarjeta	50000	0	2400	0	10000	=B2+C2-D2+E2-F2	37600	=H2-G2
Ahorros	100000	0	0	10000	0	=B3+C3-D3+E3-F3	110000	=H3-G3
Total	=B2+B3	=C2+C3	=D2+D3	=E2+E3	=F2+F3	=G2+G3	=H2+H3	=H4-G4
```

En la tarjeta deben quedar 37.600 y en los ahorros 110.000. Entre las dos hay 2.400 menos, justo lo
que costó la compra. En la fila Total, lo recibido y lo enviado por transferencia es lo mismo.

Ahora imagina que la transferencia llega partida: un gasto en la tarjeta y un ingreso en los ahorros.
El autor de [un script que analiza las exportaciones de Zenmoney][zen-an] avisa de que la app a menudo
no enlaza las transferencias entre cuentas tuyas de bancos distintos. Así que no es ninguna rareza.

| Qué compruebas   | Transferencia reconocida | Transferencia partida |
| ---------------- | -----------------------: | --------------------: |
| Tarjeta al final |                   37.600 |                37.600 |
| Ahorros al final |                  110.000 |               110.000 |
| Ingresos         |                        0 |                10.000 |
| Gastos           |                    2.400 |                12.400 |

Los saldos cuadran al rublo. Pero, según el informe, quien hizo una compra de 2.400 gastó 12.400 y
tiene un segundo trabajo del que no ha contado nada en casa. Comprueba las dos cosas: el saldo de cada
cuenta y el total de gastos.

![Una moneda salta de un tarro de cristal a otro. En medio, la caja registradora ya le ha sacado un tique que llega al suelo.](/shots/blog-pereezd-chek.svg)

En Actual, selecciona en «All accounts» el cargo y el abono del mismo importe y pulsa
[Make transfer][act-tr]. En Pursekin, sustituye las dos operaciones por una transferencia después de
importar todo el historial. Si son decenas, enlázalas en Zenmoney antes de exportar.

## ¿Qué falla con dos monedas o con comisiones?

Cambiar 9.000 rublos por 100 dólares es una transferencia. Salen rublos, entran dólares y no has
gastado nada. En la tabla, pon una fila Total para cada moneda. Excel suma rublos con dólares sin
pestañear.

La importación de Pursekin tiene aquí un [fallo conocido][bug]. Esto hicieron mis archivos de prueba el
28 de diciembre de 2026:

- **Las cuentas se llaman distinto.** Salen 9.000 rublos, entran 100 dólares, una transferencia. Bien.
- **Las dos cuentas se llaman «Tarjeta».** No hay transferencia. Aparece un gasto de 9.000 rublos, y
  los 100 dólares van a la misma cuenta en rublos, donde la importación se salta la fila porque la
  moneda no coincide. De ahí lo de cambiar los nombres.
- **El banco cobra comisión.** De la tarjeta salen 10.100 rublos y llegan 10.000. Pursekin guarda
  una transferencia de 10.100, y en los ahorros sobran 100. Una vez importado todo el historial,
  cambia la transferencia a 10.000 y añade un gasto de 100.

![Dos maletas azules idénticas en la cinta de equipajes. Una se ha abierto y lleva botas de fieltro; la otra, chanclas y unas gafas de buceo.](/shots/blog-pereezd-chemodany.svg)

Repasa también las deudas. Hace nueve años el soporte de Zenmoney [confirmó][zen-debt] que una deuda en
otra moneda se exporta en la moneda principal de tu perfil de Zenmoney. No sé si lo han cambiado.

## ¿Cuánto historial cabe en una importación?

Pursekin admite archivos de hasta 5 MB y 20.000 filas. Si tienes más, divídelo por años y deja en cada
parte la fila con los nombres de columna. En un hogar caben 100 cuentas y 100 categorías. Si te acercas
a las 100 categorías, quizá la mudanza que necesitas sea otra.

![Un sofá se ha quedado atascado en diagonal en una puerta. En un taburete, al lado, una sierra espera con educación.](/shots/blog-pereezd-divan.svg)

Deshaz la prueba antes de cargarlo todo. El saldo inicial también cambia: ahora es lo que había en la
cuenta antes de la primera operación del archivo. Si dejas el de noviembre, no cuadrará ningún saldo.

En cada archivo, comprueba que las filas guardadas y las omitidas sumen tantas como filas de datos
tenga el CSV. Averigua por qué se omitió cada una. Las operaciones sin categoría van a
«Uncategorized».

## ¿Cuándo puedes borrar Zenmoney?

Usa las dos apps durante un mes y vuelve a rellenar la tabla. El CSV original guárdalo siempre: ocupa
menos que una foto de la planta.

Si al cabo del mes solo abres la app nueva para compararla con la vieja, ya tienes la respuesta. El
gato ha vuelto al porche, y a ver quién le discute.

[zen-ai]: https://zenmoney.ru/ai/
[zen-export]: https://support.zenmoney.ru/knowledge-bases/2/articles/51-oshibki-sinhronizatsii-prilozheniya-s-serverom
[zen-web]: https://support.zenmoney.ru/communities/1/topics/2929-eksport-dannyih
[zen-filter]: https://support.zenmoney.ru/communities/1/topics/828-v-eksport-csv-ne-podtyagivayutsya-dannyie
[zen-excel]: https://support.zenmoney.ru/communities/1/topics/698-kak-eksportirovat-v-excel
[zen-debt]: https://support.zenmoney.ru/communities/1/topics/815-eksport-dolgov-csv-v-fajle-nepravilno-ukazana-valyuta-tranzaktsij
[zen-an]: https://github.com/artempas/zenmoney_analytics
[act]: https://actualbudget.org/
[act-imp]: https://actualbudget.org/docs/transactions/importing/
[act-tr]: https://actualbudget.org/docs/transactions/transfers/
[act-cur]: https://actualbudget.org/docs/budgeting/multi-currency/
[ff]: https://www.firefly-iii.org/
[ff-file]: https://docs.firefly-iii.org/how-to/data-importer/import/file/
[ff-roles]: https://docs.firefly-iii.org/references/data-importer/roles/
[ff-tr]: https://docs.firefly-iii.org/how-to/data-importer/import/transfers/
[ff-cur]: https://docs.firefly-iii.org/how-to/firefly-iii/features/currencies/
[pk]: https://github.com/spy4x/pursekin
[bug]: https://github.com/spy4x/pursekin/issues/934
