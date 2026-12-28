---
slug: what-the-first-version-of-my-finance-app-got-wrong-de
language: de
translationOf: what-the-first-version-of-my-finance-app-got-wrong
title: "Fünf Rechenfehler in der ersten Version meiner Finanzapp"
description: "Man gab 100.000 Yen ein und meine App zeigte zehn Millionen an. Der zugehörige Test war grün."
tldr:
  - "Man gab 100.000 Yen ein und meine App zeigte zehn Millionen an. Der zugehörige Test war grün."
  - "Ich habe die App neu geschrieben. Aus der ersten Version habe ich vor allem die Beispiele übernommen, an denen sie scheiterte."
topic: "Meine Fehler"
intro: "Man gab 100.000 Yen ein und meine App zeigte zehn Millionen an. Der zugehörige Test war grün. Ich habe die App neu geschrieben. Aus der ersten Version habe ich vor allem die Beispiele übernommen, an denen sie scheiterte."
relatedFeature: multi-currency
coverAlt: "Ein Apfel liegt neben einer Kasse. Drei Anzeigen zeigen jeweils andere Münzstapel."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:22:13Z
newsletter: false
devto: false
---

Bei keinem dieser Fehler stürzte die App ab. Sie zeigte einfach eine Zahl an, die man für richtig halten konnte. Diese Fälle prüfe ich heute.

## Wie wurden aus 100.000 Yen zehn Millionen?

Das Formular rechnete standardmäßig mit zwei Nachkommastellen. Der Test bestätigte, dass aus 12 genau 1.200 wurden. Für Dollar stimmt das. Yen haben keine Nachkommastellen. Heute gibt ein Test Yen, Dollar und Bahrain-Dinar mit drei Nachkommastellen ins echte Formular ein.

## Was kostete ein Einkauf?

Drei Anzeigen kamen auf drei Ergebnisse. Eine addierte Yen und Dollar direkt. Eine andere nutzte einen Beispielkurs von 110,5 statt ungefähr 154 Yen pro Dollar. Heute verwenden alle dieselbe Rechnung. Jeder Umsatz wird zum Tageskurs umgerechnet und einmal gerundet.

## Warum war jedes Jahresbudget überzogen?

Ich verglich die Lebensmittelkosten eines ganzen Jahres mit dem Limit für einen Monat. Jetzt prüfe ich bei beiden Werten den Zeitraum.

## Wo blieb das Konto?

Fehlte ein Wechselkurs, verschwand das Konto still aus der Summe. Wenn ein Teil fehlt, muss das direkt neben der Summe stehen.

## Was passierte beim Ändern einer Überweisung?

Beim Lesen des Codes fiel mir auf, dass aus einer Änderung von 100 auf 200 Dollar auf der Gegenseite 20.000 Yen geworden wären. Das war der Centbetrag. Bei einem Kurs von 154 wären es 30.800 Yen. Heute übernehme ich beide Beträge vom Kontoauszug.

## War der Fehler nach dem Neubau weg?

Der neue Import hätte Rp150,000 aus einem YNAB-Export als 150 Rupien gelesen. Er hielt das Komma für ein Dezimalzeichen. Damit fehlte ein Faktor tausend. Auch diese Schreibweise steht jetzt in einem Test.

## Quellen

[parseCurrencyInput](https://github.com/spy4x/pursekin/blob/bd3b956e92cc03da84e7a227a7ed8a850b93619f/libs/shared/helpers/format.ts#L159) · [ledger.ts](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/libs/domain/transactions/ledger.ts#L76) · [JPY · USD · BHD](https://github.com/spy4x/pursekin/blob/3cb8cfd00360be4ed8ea6d5c38e2bcf5acf9e2a4/e2e/accounts.e2e.ts#L297) · [YNAB · IDR](https://github.com/spy4x/pursekin/pull/1045)
