---
slug: control-de-gastos-en-efectivo-retiros-cajero
language: es
translationOf: how-to-track-atm-withdrawals-in-a-budget
title: "Control de gastos en efectivo: ¿cómo apunto el cajero?"
seoTitle: "Control de gastos en efectivo: cómo apuntar el cajero"
description: "Apunta la retirada como transferencia a tu cartera y solo las compras como gasto. Un ejemplo con 100 € y una tabla para copiar que encuentra lo que falta."
tldr:
  - "Sacar dinero del cajero es pasarlo del banco a la cartera. El gasto empieza cuando pagas algo."
  - "Si sacas 100 € y compras comida por 27 €, has gastado 27 €. Si tu presupuesto dice 127 €, ha contado los mismos billetes dos veces."
  - "Cuenta el efectivo una vez por semana. Lo que falte es un solo gasto, aunque no tengas ni idea de en qué se fue."
  - "¿No quieres guardar tiques? Cuenta toda la retirada como gasto y no apuntes nada de lo que pagues con ella."
topic: Preguntas
intro: "Sacas 100 €, gastas 27 y tu presupuesto jura que son 127. Aquí verás de dónde salen esos cien de más, dos formas de evitarlo y una tabla pequeña que encuentra los 5 € que se te olvidaron."
coverAlt: "En una pista de atletismo, un cajero automático con zapatillas pasa un billete, como si fuera un testigo, a una cartera azul que ya ha echado a correr."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

Para llevar el control de los gastos en efectivo, apunta lo que sacas del cajero como una transferencia
del banco a tu cartera, y como gasto solo lo que compras con ese dinero. Sacarlo no cuesta nada: tenías
100 € en el banco y ahora los tienes en el bolsillo. Si te cobran comisión, la comisión sí es un gasto.

¿Demasiado apuntar para un bocadillo? Hay un método más vago que también cuadra. Está
[más abajo](#y-si-no-quiero-apuntar-cada-cafe), y no se lo contaré a nadie.

## ¿Cómo queda, línea a línea?

Dale a la cartera su propia columna, como si fuera un banco diminuto con un horario pésimo. Empiezas con
500 € en el banco y la cartera vacía:

| Qué ha pasado        | Banco | Cartera | Gasto |
| -------------------- | ----: | ------: | ----: |
| Inicio               | 500 € |     0 € |   0 € |
| Sacas 100 €          | 400 € |   100 € |   0 € |
| Compra, 27 €         | 400 € |    73 € |  27 € |
| Recuento: faltan 5 € | 400 € |    68 € |  32 € |

Suma cualquier línea: banco, cartera y gasto dan siempre 500 €. No hay más misterio. El dinero puede
cambiar de columna, pero no puede irse de la tabla sin avisar.

En una libreta son tres columnas. En una aplicación, la cartera es una cuenta de tipo «efectivo» y la
retirada es una transferencia. Yo hago una, Pursekin, y ahí
[las transferencias entre tus cuentas](/es/features/transfers) no cuentan como gasto.

## ¿Por qué mi presupuesto dice 127 €?

Porque ha contado los mismos billetes dos veces: en el cajero y en la caja del súper.

| Qué ha pasado | Banco | Gasto |
| ------------- | ----: | ----: |
| Inicio        | 500 € |   0 € |
| Sacas 100 €   | 400 € | 100 € |
| Compra, 27 €  | 400 € | 127 € |

![Un billete con piernas entra en un torniquete con una luz azul encendida. Una línea discontinua con flechas rodea el torniquete y vuelve a la entrada.](/shots/blog-cash-turnstile.svg)

Lo peor es que la columna del banco está bien. Dice 400 €, tu extracto dice 400 €, y cierras el portátil
con la satisfacción de quien ha hecho los deberes. Solo el gasto está mal. Lo delata la suma de la línea: 400 €
más 127 € son 527 €, y tú nunca tuviste más de 500 €.

Se arregla cambiando la retirada de gasto a transferencia. La compra déjala como está, que no ha hecho nada.

## ¿Dónde están los otros 5 €?

El banco guarda una lista de todo. Tu cartera no guarda ninguna, como mucho la tarjeta de puntos de un bar que ya
cerró. Así que, una vez por semana, saca los billetes y cuéntalos:

| Recuento                      | Ejemplo | Tú |
| ----------------------------- | ------: | -: |
| Había la última vez           |     0 € |    |
| Más lo que sacaste            |   100 € |    |
| Menos lo apuntado en efectivo |    27 € |    |
| Debería haber                 |    73 € |    |
| Hay de verdad                 |    68 € |    |
| Falta                         |     5 € |    |

Cópiala en una hoja de cálculo, con los títulos en la fila 1, y que la última columna haga las cuentas. «Debería
haber» es `=C2+C3-C4` y «Falta» es `=C5-C6`.

![Un rastro de monedas va de una cartera azul abierta hasta un plato con un cruasán al que le falta un buen bocado, junto a una taza de café.](/shots/blog-cash-crumbs.svg)

¿Recuerdas un café? Suma 5 € a cafés. ¿No recuerdas nada? Suma 5 € a una categoría llamada «Efectivo, ni idea» y
sigue con tu vida. En los dos casos es un gasto que sale de la cartera: quedan 68 € y el gasto sube a 32 €. El banco
sigue en 400 €, porque no tuvo nada que ver.

Si tienes **más** efectivo del que deberías, busca una compra apuntada dos veces, una retirada olvidada o el dinero
que te devolvió alguien. Apúntalo y vuelve a contar.

No persigas cada euro. El recuento sirve para saber si «ni idea» son 5 € a la semana o 50 €. Con 50 € ya no es un
despiste, es una afición.

## ¿Dónde va la comisión del cajero?

La comisión es un gasto del día en que la pagas. Nunca llega a la cartera, así que no la metas en la transferencia.
La misma semana, pero con un cajero de otro banco que te cuesta 2,50 €:

| Qué ha pasado        |    Banco | Cartera |   Gasto |
| -------------------- | -------: | ------: | ------: |
| Inicio               | 500,00 € |     0 € |  0,00 € |
| Sacas 100 €          | 400,00 € |   100 € |  0,00 € |
| Comisión, 2,50 €     | 397,50 € |   100 € |  2,50 € |
| Compra, 27 €         | 397,50 € |    73 € | 29,50 € |
| Recuento: faltan 5 € | 397,50 € |    68 € | 34,50 € |

Cada línea sigue sumando 500 €.

![Un cajero automático con una barrera de peaje a rayas bajada delante de la ranura. En la cabina hay una hucha con forma de cerdito, y un billete espera detrás de la barrera.](/shots/blog-cash-toll.svg)

Si en el extracto aparece una sola línea de 102,50 €, pártela en dos: una transferencia de 100 € y un gasto de 2,50 €.
Pon las comisiones en una categoría propia. Verlas todas juntas a final de año anima mucho a caminar hasta el cajero de
tu banco.

## ¿Y si no quiero apuntar cada café?

Entonces cuenta la retirada una sola vez, como un único gasto, y no mires atrás. Esos 100 € son una paga: para tu
presupuesto están gastados en cuanto salen del cajero, y lo que pase después queda entre tú y la panadería.

| Qué ha pasado        | Banco | Gasto |
| -------------------- | ----: | ----: |
| Inicio               | 500 € |   0 € |
| Sacas 100 €          | 400 € | 100 € |
| Compra, 27 €         | 400 € | 100 € |
| Recuento: faltan 5 € | 400 € | 100 € |

Aquí banco y gasto suman 500 € en cada línea, y la columna de la cartera desaparece. Funciona si eres estricto con
lo que dejas fuera.

**No apuntes:**

- nada de lo que pagues con ese efectivo, incluidos los 27 € de la compra;
- los 5 € que faltan, porque ya están dentro de los 100 €;
- la transferencia a la cartera, ni la cartera como cuenta;
- el efectivo que sobre a fin de mes. Ya lo contaste al sacarlo.

**Sigue apuntando:**

- la retirada, como un solo gasto en una categoría «Efectivo»;
- la comisión del cajero, como otro gasto. Con los 2,50 € de antes, la semana queda en 102,50 €;
- todo lo que pagues con tarjeta o Bizum, como siempre;
- el efectivo que vuelvas a ingresar, como reembolso en la categoría «Efectivo». Si ingresas 40 €, el banco sube a
  440 € y el gasto baja a 60 €. No es un ingreso extra, aunque dé gusto verlo.

![Una libreta azul duerme en una camita, tapada con una manta. En la mesilla hay un tarro lleno de billetes con un lazo en el cuello.](/shots/blog-cash-notebook-asleep.svg)

## ¿Qué método elijo?

Así se ve la misma semana:

| Tu presupuesto dice | Con cartera | Como paga |
| ------------------- | ----------: | --------: |
| Gasto               |        32 € |     100 € |
| En comida           |        27 € |       0 € |
| Queda en efectivo   |        68 € |   no sale |

**Lleva la cuenta de la cartera** si pagas en efectivo buena parte de tu vida o quieres saber cuánto te cuesta de verdad
la comida. Es una anotación por compra y un recuento por semana.

**Usa la paga** si el efectivo es para cosas pequeñas o si ya has abandonado los tiques dos veces. Lo pagas con
detalle: la comida nunca aparece como comida, y los 68 € que aún llevas encima parecen gastados.

Con cualquiera de los dos vas bien acompañado. El
[manual de GnuCash](https://lists.gnucash.org/docs/C/gnucash-guide/cbook-withdrawals1.html), en inglés, dice que anotar
cada compra en efectivo da mucho trabajo, y propone apuntar las que tengan tique y ajustar el saldo a lo que hay en la
cartera. La [ayuda de Goodbudget](https://goodbudget.com/help/using-accounts/cash-account/), también en inglés, aconseja a quien
usa su plan gratuito con una sola cuenta que trate la retirada como gasto y no anote las compras. A quien tenga el
plan de pago y quiera más detalle le recomienda una cuenta de efectivo. Leí las dos páginas el 28 de diciembre de 2026.

Lo único que no funciona nunca es un poco de cada, porque de ahí salen los 127 €. Si quieres cambiar de método, hazlo justo
antes de sacar dinero, con la cartera casi vacía.

## ¿Y si saco dinero en el súper, o ingreso efectivo?

La regla es la misma: pregúntate a qué columna fue el dinero.

- **Efectivo en la caja del súper.** Pagas 47 € con tarjeta y te dan 20 € en billetes. Son 27 € de comida y una
  transferencia de 20 € a la cartera. Con el método de la paga, esos 20 € son un gasto en «Efectivo».
- **Un ingreso en el banco.** Si llevas la cartera, es una transferencia de vuelta. Ni has gastado ni has ganado nada.
- **Un extracto importado.** Cada retirada llega como una línea que parece un pago cualquiera. Conviértela en
  transferencia, o ponla en «Efectivo», antes de fiarte del total. En Pursekin, crea antes la transferencia
  ([guía](/es/docs/transfers#moving-cash), en inglés) y la importación se saltará esa línea si el importe es
  el mismo. Una línea con la comisión incluida no coincidirá: bórrala tú después. Si ya importaste la retirada como
  gasto, bórrala y añade la transferencia.

Y si el primer recuento te cuadra al céntimo, mira en los bolsillos del abrigo. Ahí hay algo raro.
