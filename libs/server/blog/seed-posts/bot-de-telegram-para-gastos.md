---
slug: bot-de-telegram-para-gastos
language: es
translationOf: track-expenses-in-a-telegram-bot
title: "¿Puedo llevar mis gastos con un bot de Telegram?"
seoTitle: "Bot de gastos en Telegram: cuál elegir y qué no enviarle"
description: "Sí: un bot apunta una compra en segundos, pero revisa mal el mes. Comparo tres tipos, digo qué no enviar nunca y cómo hacerlo sin ningún bot."
tldr:
  - "Un bot de Telegram sirve para una cosa: apuntar la compra antes de que se te olvide. Para repasar, corregir y planificar hace falta una tabla o una aplicación."
  - "¿Cuál elegir? Para una simple lista basta un chat privado, sin bot. Si te gusta trastear, monta tu bot con tu hoja de cálculo. Para saldos e informes, usa el bot de una app que permita exportar."
  - "Quien lleva el bot puede leer todo lo que le escribes. Nunca envíes números de tarjeta, contraseñas ni códigos del banco."
  - "Puedes empezar hoy sin bot: una línea por compra en un chat privado y diez minutos el domingo para sumar."
topic: Preguntas
intro: "Un bot apunta el café antes de que se enfríe. Aquí tienes los tres tipos que hay, lo que puede leer cada uno y una semana entera en un chat normal, sin bot de por medio."
coverAlt: "Un pequeño robot azul, sentado en un taburete junto a una mesa de cafetería, escribe en una libreta al lado de un café humeante, tres monedas y un avión de papel."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T12:00:00Z
newsletter: false
devto: false
---

Sí, puedes llevar tus gastos con un bot de Telegram, y para apuntar una compra al momento es difícil de
superar: el chat ya está abierto y escribir `1,60 café` cuesta menos que encontrar la tarjeta de puntos. Lo que viene
después se le da mal. No es sitio para repasar el mes, corregir lo del martes ni planificar el siguiente.

Por eso, elige el bot por lo que tiene detrás, que es donde va a vivir tu diario de gastos. El bot en sí es
solo un buzón con buenos modales.

## ¿Qué tipo de bot de gastos me conviene?

Hay tres, y por fuera son iguales:

| Bot        | Tu trabajo               | Los datos    | Cómo salen         |
| ---------- | ------------------------ | ------------ | ------------------ |
| Ya hecho   | Un toque                 | Con su autor | Si deja exportar   |
| Tuyo       | Una tarde y reparaciones | En tu hoja   | Ya es tu hoja      |
| De una app | Alta y vincular          | En la app    | Los exporta la app |

![Una pared con tres buzones azules idénticos. Detrás del primero hay un armario ajeno con candado; detrás del segundo, una mesa con un libro de cuentas vacío y una aceitera; detrás del tercero, una cómoda azul con monedas ordenadas.](/shots/blog-telegram-three-slots.svg)

**Un bot público ya hecho** es lo más rápido: lo buscas, pulsas Iniciar y escribes. Antes de escribir, averigua
quién está al otro lado. [@ExpenseBot](https://t.me/ExpenseBot), por ejemplo, va de cara: su página
enlaza [el código](https://github.com/muety/telegram-expense-bot) y puedes ver qué guarda. Eso sí, GitHub marca
ese código como archivado, solo de lectura, desde el 17 de diciembre de 2024. Puede que el bot siga contestando muchos años.
Simplemente, nadie ha prometido coger el teléfono.

**Tu propio bot, conectado a una hoja de cálculo**, es la opción de los manitas, y los datos son tuyos desde la primera
línea. No hay que partir de cero.
[Esta plantilla de n8n](https://n8n.io/workflows/20277-track-telegram-expenses-with-data-tables-and-monthly-reports/)
guarda los gastos en una tabla del propio n8n, manda el informe del mes cuando escribes `/report` y hasta tiene un `/undo` para deshacer.
[Esta otra, para Google Sheets](https://github.com/R3D4NG3L/PersonalExpenseReport), funciona con Apps Script y te pide que no
cambies el nombre de las hojas ni de las columnas, que es justo lo que harás en marzo.

Un detalle que conviene mirar: algunas plantillas pasan tu mensaje a un modelo de IA para que escribas como
quieras. [Esta](https://n8n.io/workflows/6970-track-expenses-from-telegram-to-google-sheets-with-gpt-41-mini/) usa
el de OpenAI. Es cómodo, y también significa que otra empresa más se entera de tu café.

**El bot de una aplicación de presupuesto** es la puerta lateral de algo que ya tiene cuentas, categorías y
gráficos. Te registras una vez, vinculas el chat y el gasto aparece junto a todo lo demás. Te conviene si de todas
formas quieres los informes. Si solo quieres una lista, es mucho mueble.

Abrí todas estas páginas el 28 de diciembre de 2026. Las leí; los bots no los probé.

## ¿Quién puede leer lo que le escribo a un bot?

Quien lo lleva. No es un fallo de un bot concreto: funcionan así todos.
[La guía de Telegram para desarrolladores](https://core.telegram.org/bots/faq) enumera lo que recibe un bot, y ahí
están «todos los mensajes de los chats privados con usuarios».
[Su política de privacidad](https://telegram.org/privacy) añade que los bots de terceros son independientes de Telegram.

![Un gran loro azul con gafas de leer se inclina desde su percha hacia un tique de papel. Al lado, alguien ha guardado a toda prisa una tarjeta bancaria en una pequeña caja fuerte.](/shots/blog-telegram-parrot.svg)

Además, el chat no va cifrado de extremo a extremo. Los chats normales se guardan cifrados en los servidores de
Telegram. Solo en los [chats secretos](https://telegram.org/privacy) la clave la tienen únicamente las dos personas que hablan.
Así que hablar con un bot es hablar con un loro muy atento: simpático, rápido y con buena memoria.

[El consejo de Telegram](https://telegram.org/faq) es tratar a cualquier bot como a un desconocido. Para un diario
de gastos, yo lo traduzco así:

- **Puedes enviar:** un importe, una o dos palabras, una categoría. «36,40 súper» dice poco de ti, aunque un año entero
  dice bastante más.
- **Nunca envíes:** números de tarjeta o de cuenta, contraseñas, una captura de la app del banco ni un mensaje
  reenviado del banco. A esos les encanta llevar dentro un código o tu saldo.

Y antes de la primera compra, cuatro preguntas:

1. **¿Quién lo lleva?** Busca un nombre, una web o una política de privacidad. Que no haya respuesta también es una
   respuesta.
2. **¿Puedo sacarlo todo?** Busca la exportación y pruébala la primera semana, cuando te juegas nueve líneas.
3. **¿Puedo borrarlo?** Según Telegram, todo bot debe tener una política de privacidad y su desarrollador debe borrar
   tus datos si se lo pides, salvo los que la ley le permite conservar, como los registros fiscales. Si no tiene una propia, se aplica [la estándar](https://telegram.org/privacy-tpa), que también
   te deja pedir una copia.
4. **¿Y si cierra?** Los bots hechos por afición duran lo que dura la afición. Si la única copia está ahí, tu 2026
   se va con ella.

## ¿Y si lo que uso es WhatsApp?

Las mismas cuatro preguntas. Cambia el buzón, no el que lee detrás.
[WhatsApp lo explica](https://faq.whatsapp.com/1148840052398648/) así: cuando una empresa recibe tu mensaje,
queda sujeto a las prácticas de privacidad de esa empresa. El método sin bot que viene ahora funciona igual en
cualquier mensajería.

## ¿Se puede hacer sin ningún bot?

Sí, y yo empezaría por aquí. Telegram tiene [Mensajes guardados](https://telegram.org/faq), un chat
contigo. Si compartes gastos, usa el chat con tu pareja. No hay ningún bot leyendo, aunque
sigue siendo un chat normal en la nube, así que la lista de «nunca envíes» no cambia.

Un mensaje por compra, siempre en el mismo orden:

```
importe qué, categoría
```

La fecha la pone Telegram. Una devolución lleva un menos delante. Si el miércoles te acuerdas del autobús del martes, pon el
día primero: `mar 1,50 bus, transporte`. Una semana completa:

| Día | Mensaje              |
| --- | -------------------- |
| Lun | 36,40 súper, comida  |
| Lun | 1,60 café, bares     |
| Mar | 1,50 bus, transporte |
| Mié | 13,00 menú, bares    |
| Jue | 8,70 farmacia, salud |
| Vie | 42,00 cena, bares    |
| Sáb | 48,30 súper, comida  |
| Sáb | 19,90 lámpara, casa  |
| Dom | -19,90 lámpara, casa |

La lámpara quedaba mejor en la tienda.

(Si la tienda no abre en domingo, devuélvela el lunes. La lámpara no va a mejorar.)

El domingo, pon un temporizador de diez minutos y pasa las líneas a una tabla con cuatro columnas: fecha, importe,
qué y categoría. Los títulos van en la fila 1. Con `=SUMAR.SI(D:D;"comida";B:B)` sumas una categoría:

| Categoría  |         Suma |
| ---------- | -----------: |
| Comida     |      84,70 € |
| Bares      |      56,60 € |
| Transporte |       1,50 € |
| Salud      |       8,70 € |
| Casa       |       0,00 € |
| **Semana** | **151,50 €** |

![Una mesa de cocina un domingo: un gran temporizador azul con forma de huevo, un cruasán, una taza y una libreta abierta. Siete avioncitos de papel hacen cola para que los apunten.](/shots/blog-telegram-sunday-egg-timer.svg)

Lo útil son esos diez minutos. Nadie aprende nada escribiendo «1,60 café». Se aprende el domingo, cuando los bares
suman 56,60 € y resulta que tres cuartas partes son una sola cena.

Vale cualquier tabla. Si pagas en más de una moneda, [esta plantilla](/es/blog/plantilla-presupuesto-familiar-varias-monedas) ya
trae las fórmulas. Y si quieres guardar el chat tal cual en tu disco,
[Telegram Desktop lo exporta](https://telegram.org/blog/export-and-more).

Al cabo de un mes sabrás de qué clase eres. Con el chat lleno y la tabla vacía, un bot que rellene la tabla se merece
una tarde. Con los dos vacíos no hay bot que te salve, y enterarte te ha salido gratis.

## ¿Qué hace el bot de una aplicación y qué no?

Hago uno, así que puedo ser exacto, también con la parte aburrida. Le escribes `/expense 12.50` al
[bot de Pursekin](/es/features/telegram-bot) y guarda el gasto al momento, con la cuenta y la categoría de la última vez.
`/income` hace lo mismo con un ingreso y `/transfer` mueve dinero entre tus cuentas. `/balance` enseña lo que tienes;
`/month`, cómo va el mes y sus cinco categorías más grandes. Los avisos de la aplicación llegan al mismo chat.

![Un pequeño robot azul acepta una sola moneda en un mostrador. Un tique larguísimo, un micrófono antiguo y una cámara instantánea esperan educadamente detrás de un cordón.](/shots/blog-telegram-robot-coins-only.svg)

La otra mitad: no entiende texto libre, así que «café con Tomás, 1,60» no lleva a ninguna parte. No hace caso de
las fotos de tiques ni de las notas de voz. Tampoco acepta una nota ni otra fecha: lo que envías ha pasado hoy, y el resto se
cambia en la aplicación. Y en un grupo se niega a hablar de dinero, porque a tus primos no les hace falta tu saldo.

Si al leer la lista has echado de menos las fotos, elige un bot que las lea. Pero mira dos veces adónde van.

## ¿Cuándo es mala idea usar un bot?

Cuando quieres algo más que apuntar una línea. Tres señales:

- **Haces muchos pagos pequeños al día.** Si casi todos van con tarjeta, el banco ya te ha escrito la lista. Importa el
  extracto en una aplicación o en una hoja de cálculo y deja el chat para
  [el efectivo](/es/blog/control-de-gastos-en-efectivo-retiros-cajero), que ningún banco apunta por ti.
- **Quieres informes.** Un chat te enseña de maravilla los últimos diez mensajes. Sobre si este octubre fue peor que
  el anterior, no opina.
- **Sois dos y os corregís.** En Telegram editas tus propios mensajes. La errata de tu pareja se queda ahí hasta que tu
  pareja se ponga. Para eso, una tabla o una aplicación compartida, donde cualquiera de los dos corrige una línea.

![Una bañera llena hasta el borde de monedas y tiques. Al lado, una cucharilla con una sola moneda descansa sobre una tacita, y la gran válvula azul del desagüe sigue sin usar.](/shots/blog-telegram-teaspoon-bath.svg)

Copiar un extracto entero en un chat, línea a línea, es vaciar la bañera con una cucharilla. Funciona, y la gente
admirará tu paciencia. También hay un tapón.
