---
slug: best-self-hosted-budget-apps-de
language: de
translationOf: best-self-hosted-budget-apps
title: "Fünf Haushaltsbücher für den eigenen Server im Vergleich"
description: "Für eine Person und eine Währung würde ich Actual Budget nehmen. Das läuft auch ohne Server."
tldr:
  - "Für eine Person und eine Währung würde ich Actual Budget nehmen. Das läuft auch ohne Server."
  - "Für zwei eigene Zugänge zu denselben Konten in mehreren Währungen würde ich Sure und Pursekin vergleichen."
topic: "Fragen"
intro: "Für eine Person und eine Währung würde ich Actual Budget nehmen. Das läuft auch ohne Server. Für zwei eigene Zugänge zu denselben Konten in mehreren Währungen würde ich Sure und Pursekin vergleichen."
coverAlt: "Eine Geldbörse sitzt mit einem Hammer in der Jury eines Spardosenwettbewerbs. Ihr eigener Platz ist leer."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:10:50Z
newsletter: false
devto: false
---

Einen Server würde ich erst mieten, wenn mir Actual Budget auf dem eigenen Rechner zu wenig kann. Ich entwickle Pursekin und verdiene am Hosting. Für die vier anderen habe ich am 27. Dezember 2026 die Dokumentation und den Quellcode gelesen, ohne sie selbst zu installieren.

## Woran scheitert die Wahl im Alltag?

| App                                                        | Stärke                                  | Haken                                       |
| ---------------------------------------------------------- | --------------------------------------- | ------------------------------------------- |
| [Actual Budget](https://github.com/actualbudget/actual)    | Umschlagbudget                          | Eine Währung, getrennte Zugänge über OpenID |
| [Firefly III](https://github.com/firefly-iii/firefly-iii)  | Regeln und lange Buchungshistorien      | Jeder führt eigene Bücher                   |
| [Sure](https://github.com/we-promise/sure)                 | Bankabruf und Anlagen                   | Vorher die eigene Bank prüfen               |
| [ezBookkeeping](https://github.com/mayswind/ezbookkeeping) | Schnelle Eingabe auf dem Raspberry Pi   | Keine Budgets                               |
| [Pursekin](https://github.com/spy4x/pursekin)              | Gemeinsame Konten in mehreren Währungen | Kontoauszüge nur als Datei                  |

## Ein Kontoauszug reicht zum Testen

Nimm eine Woche mit Gehalt, einem Einkauf und einer Umbuchung aufs Tagesgeldkonto. Stimmen die Salden? Taucht die Umbuchung als Ausgabe auf? Lass deinen Partner auf dem Handy mit eigener Anmeldung noch einen Einkauf eintragen. Wenn du jetzt dein Passwort diktierst, hast du die Grenze gefunden.

Bei PikaPods kostete Actual ab 2 US-Dollar im Monat, Firefly III ab 2,65 und Sure ab 2,95. Meine Cloud kostet 4 US-Dollar pro Haushalt. Zu Hause zahlst du für Strom und kümmerst dich um Updates.

Für Pursekin brauchst du Ubuntu, eine Domain und einen Mailversand für Anmeldecodes. Lies vor der Bestellung [die Anleitung](/de/docs/self-host) und spiel eine Sicherung zur Probe zurück, bevor du ein ganzes Jahr importierst.

## Quellen

[Actual Budget · OpenID](https://actualbudget.org/docs/config/multi-user/) · [Firefly III · FAQ](https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md) · [Sure](https://github.com/we-promise/sure/blob/main/docs/onboarding/guide.md) · [ezBookkeeping](https://ezbookkeeping.mayswind.net/comparison/) · [PikaPods](https://www.pikapods.com/apps)
