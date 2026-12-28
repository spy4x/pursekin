---
slug: haushaltsbuch-selbst-hosten-es
language: es
translationOf: haushaltsbuch-selbst-hosten
title: "¿Cuánto cuesta alojar una app de presupuesto en casa?"
description: "Si ya tienes una Raspberry Pi 5, en reposo consume unos 0,98 € al mes con la tarifa alemana del ejemplo. Alquilar un servidor con dominio sale por 9,86 €."
tldr:
  - "Si ya tienes una Raspberry Pi 5, en reposo consume unos 0,98 € al mes con la tarifa alemana del ejemplo. Alquilar un servidor con dominio sale por 9,86 €."
  - "Prueba Actual Budget en tu ordenador. Antes de confiarle todos tus datos a un servidor, restaura una copia en otro sitio."
topic: "Preguntas"
intro: "Si ya tienes una Raspberry Pi 5, en reposo consume unos 0,98 € al mes con la tarifa alemana del ejemplo. Alquilar un servidor con dominio sale por 9,86 €. Prueba Actual Budget en tu ordenador. Antes de confiarle todos tus datos a un servidor, restaura una copia en otro sitio."
coverAlt: "De una maceta crece un pequeño servidor con un libro de cuentas encima. Al lado hay una regadera."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:18:56Z
newsletter: false
devto: false
---

Para una sola moneda empezaría con Actual. Para clasificar movimientos con reglas, miraría Firefly III. Desarrollo [Pursekin](/es/docs/self-host) para familias que usan varias monedas y quieren un acceso para cada persona. Requiere Ubuntu, Docker Compose, dominio y correo para iniciar sesión. Los extractos se importan desde archivos.

## ¿Cuánto cuesta un año?

| Equipo                  | En reposo | Al mes | Al año  |
| ----------------------- | --------- | ------ | ------- |
| Raspberry Pi 5          | 3.6 W     | €0.98  | €11.76  |
| Intel N100              | 9 W       | €2.45  | €29.40  |
| VPS alquilado y dominio | —         | €9.86  | €118.32 |

Son precios de Alemania del 28 de diciembre de 2026. Multiplica los vatios por 730 horas, divide entre 1.000 y multiplica por 0,373 €/kWh. Quedan fuera la compra del equipo y el consumo adicional bajo carga. El alquiler cuesta 9,50 € y el dominio 0,36 € al mes.

## Cómo probar Actual en tu ordenador

Con Docker en marcha, este comando guarda los datos en tu carpeta personal y limita el acceso al propio equipo. Usa una carpeta vacía para la prueba.

```sh
docker run --pull=always --restart=unless-stopped -d \
  -p 127.0.0.1:5006:5006 \
  -v "$HOME/actual-data:/data" --name my_actual_budget \
  actualbudget/actual-server:latest
```

Abre http://127.0.0.1:5006 en ese ordenador y configura primero la contraseña. Para acceder desde fuera, prepara HTTPS. Mantén el puerto del contenedor fuera de internet.

## ¿Puedes recuperar los datos?

Guarda una copia cifrada en otro equipo. Conserva por separado la contraseña y la configuración del servidor. Sigue la [guía de copias de Pursekin](/es/docs/backups) y restaura en una base de datos de prueba. Compara los saldos y los últimos movimientos.

Restaura los archivos aparte y abre un recibo. Una base de datos que funciona puede apuntar a un archivo perdido. Repite la prueba después de actualizar.

## Fuentes

[Actual Budget](https://actualbudget.org/docs/install/docker/) · [Firefly III](https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md) · [BDEW](https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf) · [Raspberry Pi](https://raspberry.tips/en/raspberrypi-tutorials/raspberry-pi-power-consumption-update-2026-all-models-compared) · [N100](https://raspberry.tips/raspberrypi-tutorials/mini-pc-vergleich-n100-n150-n350) · [netcup](https://www.netcup.com/de/server/vps) · [INWX](https://www.inwx.de/de/domain/pricelist)
