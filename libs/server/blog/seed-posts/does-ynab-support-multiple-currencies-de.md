---
slug: does-ynab-support-multiple-currencies-de
language: de
translationOf: does-ynab-support-multiple-currencies
title: "Kann ich in YNAB mehrere Währungen nutzen?"
description: "YNAB führt jeden Plan in einer Währung. Für ein Eurokonto neben dem Dollarkonto empfiehlt YNAB einen zweiten Plan."
tldr:
  - "YNAB führt jeden Plan in einer Währung. Für ein Eurokonto neben dem Dollarkonto empfiehlt YNAB einen zweiten Plan."
  - "Für eine Reise reicht oft eine Kategorie. Trag den Betrag ein, den die Bank am Ende tatsächlich abbucht."
topic: "Währungen"
intro: "YNAB führt jeden Plan in einer Währung. Für ein Eurokonto neben dem Dollarkonto empfiehlt YNAB einen zweiten Plan. Für eine Reise reicht oft eine Kategorie. Trag den Betrag ein, den die Bank am Ende tatsächlich abbucht."
coverAlt: "Zwei Sparschweine sitzen Rücken an Rücken auf dem Sofa. Dazwischen liegen Geldscheine."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:13:43Z
newsletter: false
devto: false
---

Wenn mein Gehalt in Dollar kommt und ich die Miete in Euro zahle, will ich nach der Überweisung wissen, wie viel Geld mir insgesamt bleibt. Dafür muss ich die beiden Pläne selbst zusammenrechnen.

## Wie verbuche ich den Wechsel?

Reserviere im Dollarplan Geld für die Überweisung und buche den Abgang in dieser Kategorie. Im Europlan verteilst du den gutgeschriebenen Betrag nach Abzug der Gebühren. Lass bei der Haushaltsrechnung beide Buchungen außen vor, sonst blähst du Einnahmen und Ausgaben auf.

Actual Budget bietet eine experimentelle Regel mit manuell eingetragenem Kurs. Bei 1,10 sind 2.400 Euro im Bericht 2.640 Dollar wert. Steigt der Kurs auf 1,15, fehlen dort 120 Dollar.

## Woher kommen die 100 Dollar?

Du hast 4.000 Dollar und 2.000 Euro. Ändere unten den Kurs von 1,10 auf 1,15. Dein Gesamtvermögen steigt von 6.200 auf 6.300 Dollar, ohne dass Geld eingegangen ist.

<CurrencySwing />

## Wie sieht der ganze Monat aus?

| Buchung      | USD     | EUR     | USD/EUR | Wert in USD |
| ------------ | ------- | ------- | ------- | ----------- |
| Anfang       | $4,000  | €2,000  | 1.10    | $6,200      |
| Gehalt       | +$5,000 |         |         | +$5,000     |
| Versicherung | −$300   |         |         | −$300       |
| Überweisung  | −$2,240 | +€2,000 | 1.11    | −$20        |
| Miete        |         | −€1,200 | 1.11    | −$1,332     |
| Lebensmittel |         | −€400   | 1.14    | −$456       |
| Kursgewinn   |         |         |         | +$128       |
| Ende         | $6,460  | €2,400  | 1.15    | $9,220      |

Vom Konto gehen 2.240 Dollar ab. Die 2.000 Euro sind zum Tageskurs 2.220 Dollar wert. Der Wechsel kostet also 20 Dollar. Vom Kursgewinn von 128 Dollar bleiben 108. Die Rechnung geht auf. 6.200 + 5.000 − 2.088 + 108 = 9.220.

Ich entwickle [Pursekin](/de/features/multi-currency). Es speichert beide Beträge einer Überweisung, hat aber keinen Bankabgleich. Prüfe zuerst jeden Saldo in der Kontowährung.

## Quellen

[YNAB](https://support.ynab.com/en_us/using-multiple-currencies-in-ynab-a-guide-SyBF6PHno) · [Actual Budget](https://actualbudget.org/docs/budgeting/multi-currency/)
