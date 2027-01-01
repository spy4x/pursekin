---
slug: best-self-hosted-budget-apps-es
language: es
translationOf: best-self-hosted-budget-apps
title: "Cinco aplicaciones de presupuesto para tu propio servidor"
description: "Para una persona que usa una sola moneda empezaría con Actual Budget. Funciona sin servidor."
tldr:
  - "Para una persona que usa una sola moneda empezaría con Actual Budget. Funciona sin servidor."
  - "Si dos personas necesitan accesos propios y varias monedas, probaría Sure y Pursekin."
topic: "Preguntas"
intro: "Para una persona que usa una sola moneda empezaría con Actual Budget. Funciona sin servidor. Si dos personas necesitan accesos propios y varias monedas, probaría Sure y Pursekin."
coverAlt: "Un monedero hace de juez en un concurso de huchas y deja libre su propio puesto."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:10:50Z
newsletter: false
devto: false
---

Antes de alquilar un servidor, instala Actual Budget en tu ordenador y apunta los gastos de una semana. Si eso te basta, ya has terminado. Desarrollo Pursekin y cobro por alojarlo. Comparé las otras cuatro aplicaciones leyendo su documentación y su código el 27 de diciembre de 2026, sin instalarlas.

## ¿Qué te haría cambiar de aplicación?

| Aplicación                                                 | Punto fuerte                             | Límite que conviene probar                 |
| ---------------------------------------------------------- | ---------------------------------------- | ------------------------------------------ |
| [Actual Budget](https://github.com/actualbudget/actual)    | Presupuesto por sobres                   | Una moneda y OpenID para accesos separados |
| [Firefly III](https://github.com/firefly-iii/firefly-iii)  | Reglas e historial detallado             | Cada usuario lleva sus propios libros      |
| [Sure](https://github.com/we-promise/sure)                 | Bancos e inversiones                     | Comprueba si admite tu banco               |
| [ezBookkeeping](https://github.com/mayswind/ezbookkeeping) | Registro ligero en una Raspberry Pi      | Sin presupuestos                           |
| [Pursekin](https://github.com/spy4x/pursekin)              | Cuentas compartidas en distintas monedas | Los extractos se importan desde archivos   |

## La prueba de una semana

Elige un extracto con un ingreso, una compra y una transferencia entre cuentas propias. Cuadra los saldos y comprueba que la transferencia no infla el gasto. Pide a tu pareja que registre otra compra desde el móvil con su propia cuenta. Si acabas dictándole tu contraseña, ya sabes dónde falla.

En la fecha de la comparación, PikaPods alojaba Actual desde 2 USD al mes, Firefly III desde 2,65 y Sure desde 2,95. Mi servicio cuesta 4 USD por hogar al mes. En casa pagas la luz y dedicas tiempo a las actualizaciones.

Pursekin necesita Ubuntu, un dominio y correo para los códigos de acceso. Lee la [guía de instalación](/es/docs/self-host) antes de alquilar nada. Prueba a recuperar una copia de seguridad antes de importar todo el año.

## Fuentes

[Actual Budget · OpenID](https://actualbudget.org/docs/config/multi-user/) · [Firefly III · FAQ](https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md) · [Sure](https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md) · [ezBookkeeping](https://ezbookkeeping.mayswind.net/comparison/) · [PikaPods](https://www.pikapods.com/apps)
