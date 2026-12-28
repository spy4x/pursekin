---
slug: kak-vesti-semeynyy-byudzhet-de
language: de
translationOf: kak-vesti-semeynyy-byudzhet
title: "Haushaltsbuch für Paare mit zwei Einkommen als Tabellenvorlage"
description: "Anna und Pawel verdienen netto 120.000 und 80.000 Rubel. Teilen sie alle gemeinsamen Kosten zur Hälfte, fehlen Pawel 10.000."
tldr:
  - "Anna und Pawel verdienen netto 120.000 und 80.000 Rubel. Teilen sie alle gemeinsamen Kosten zur Hälfte, fehlen Pawel 10.000."
  - "Die Vorlage für Excel und Google Sheets vergleicht geplante und tatsächliche Ausgaben. Die letzte Zeile zeigt den noch nicht verteilten Betrag."
topic: "Fragen"
intro: "Anna und Pawel verdienen netto 120.000 und 80.000 Rubel. Teilen sie alle gemeinsamen Kosten zur Hälfte, fehlen Pawel 10.000. Die Vorlage für Excel und Google Sheets vergleicht geplante und tatsächliche Ausgaben. Die letzte Zeile zeigt den noch nicht verteilten Betrag."
coverAlt: "Auf dem Küchentisch liegen Belege. Auf einem Stuhl sitzt ein Wasserkessel und im Kinderstuhl ein Stoffhase."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:20:43Z
newsletter: false
devto: false
---

Wie viel überweist jeder aufs Gemeinschaftskonto? Ich würde zuerst fragen, wie viel jeder für sich behalten soll. Bei diesem erfundenen Paar ändert die Antwort den Beitrag um 20.000 Rubel.

## Den ersten Monat einrichten

Die beiden wollen 14.000 sparen. Wohnen, Lebensmittel und Restaurantbesuche werden teurer als geplant. Bei Kleidung und Fahrten bleibt etwas übrig. Am Ende sparen sie 11.600.

Kopiere den ganzen Block in A1. Landet alles in einer Spalte, trenne den Text an den Tabulatoren. In B15 sollte 200000 stehen und in B16 eine Null.

```
Kategorie	Plan	Ist	Rest
Annas Einkommen	120000	120000	=C2-B2
Pawels Einkommen	80000	80000	=C3-B3
Einkommen gesamt	=B2+B3	=C2+C3	=C4-B4
Wohnen und Nebenkosten	58000	59400	=B5-C5
Telefon und Abos	3000	3000	=B6-C6
Schule und Kurse	12000	12000	=B7-C7
Lebensmittel und Haushalt	45000	48700	=B8-C8
Mobilität	10000	8600	=B9-C9
Ausgehen und Unterhaltung	12000	14200	=B10-C10
Kleidung und Gesundheit	10000	6500	=B11-C11
Geld für sich	20000	20000	=B12-C12
Unregelmäßige Kosten	16000	16000	=B13-C13
Sparen	14000	11600	=B14-C14
Verteilt	=B5+B6+B7+B8+B9+B10+B11+B12+B13+B14	=C5+C6+C7+C8+C9+C10+C11+C12+C13+C14	=B15-C15
Nicht verteilt	=B4-B15	=C4-C15
```

Kopiere für den nächsten Monat das Tabellenblatt und leere nur C2:C3 und C5:C14. In C4, C15 und C16 stehen Formeln. Trage deine Planwerte in die entsprechenden Zeilen der Spalte B ein.

Die 16.000 für unregelmäßige Kosten stammen aus der Jahresrechnung. Urlaub 120.000, Geschenke 30.000, Schule 24.000 und Versicherung 18.000 ergeben 192.000. Teile durch zwölf und leg jeden Monat diesen Betrag zurück.

## Wie viel überweist jeder?

Gemeinsam brauchen sie 180.000. Bei 90.000 pro Person fehlen Pawel 10.000. Anteilig nach Einkommen zahlen sie 108.000 und 72.000. Dann bleiben 12.000 und 8.000 übrig. Zahlen sie 110.000 und 70.000, behalten beide je 10.000.

Kommen für 500 Euro 46.500 Rubel an, notiere beide Beträge. Der Kurs dieser Überweisung bleibt bei 93 Rubel pro Euro, auch wenn der Kurs morgen steigt.

Gleicht am Monatsende die Salden mit den Kontoauszügen ab. Sucht einen überraschenden Posten aus und besprecht, was ihr im nächsten Monat ändert.
