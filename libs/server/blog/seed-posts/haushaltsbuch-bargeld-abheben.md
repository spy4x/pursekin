---
slug: haushaltsbuch-bargeld-abheben
language: de
translationOf: how-to-track-atm-withdrawals-in-a-budget
title: "Bargeld im Haushaltsbuch: Wie trage ich eine Abhebung ein?"
seoTitle: "Bargeld im Haushaltsbuch: Abhebungen richtig eintragen"
description: "Die Abhebung ist eine Umbuchung ins Portemonnaie, erst der Einkauf eine Ausgabe. Mit 100 € durchgerechnet, samt Kassensturz-Tabelle zum Kopieren."
tldr:
  - "Geld abheben heißt umbuchen, vom Konto ins Portemonnaie. Die Ausgabe beginnt erst, wenn du etwas bezahlst."
  - "100 € abgehoben, 27 € für Lebensmittel: Ausgegeben hast du 27 €. Stehen im Haushaltsbuch 127 €, zählt es dieselben Scheine doppelt."
  - "Mach einmal pro Woche Kassensturz. Was fehlt, wird eine einzige Ausgabe, auch wenn du keine Ahnung hast, wofür."
  - "Keine Lust auf Kassenbons? Trag die ganze Abhebung als Ausgabe ein und danach nichts mehr, was du mit dem Geld bezahlst."
topic: Fragen
intro: "Du hebst 100 € ab, gibst 27 € aus, und dein Haushaltsbuch besteht auf 127 €. Hier steht, woher der Hunderter zu viel kommt, wie du ihn auf zwei Arten loswirst und welche kleine Tabelle die vergessenen 5 € findet."
coverAlt: "Auf einer Laufbahn reicht ein Geldautomat in Turnschuhen einen Geldschein wie einen Staffelstab an ein blaues Portemonnaie weiter, das schon losgerannt ist."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

Bargeld trägst du im Haushaltsbuch so ein: Die Abhebung ist eine Umbuchung vom Konto ins Portemonnaie, und
erst das, was du damit bezahlst, ist eine Ausgabe. Das Abheben selbst kostet nichts. Vorher lagen die 100 € auf der Bank,
jetzt stecken sie in deiner Tasche. Verlangt der Automat eine Gebühr, ist die Gebühr eine Ausgabe.

Zu viel Schreibarbeit für ein belegtes Brötchen? Es gibt einen fauleren Weg, der genauso aufgeht. Er steht
[weiter unten](#und-wenn-ich-nicht-jeden-kaffee-aufschreiben-will), und ich verrate dich nicht.

## Wie sieht das Zeile für Zeile aus?

Gib dem Portemonnaie eine eigene Spalte, als wäre es eine winzige Bank mit miserablen Öffnungszeiten. Du startest mit 500 €
auf dem Konto und einem leeren Portemonnaie:

| Was passiert    | Konto |   Bar | Ausgabe |
| --------------- | ----: | ----: | ------: |
| Start           | 500 € |   0 € |     0 € |
| 100 € abgehoben | 400 € | 100 € |     0 € |
| Einkauf, 27 €   | 400 € |  73 € |    27 € |
| 5 € fehlen      | 400 € |  68 € |    32 € |

Zähl eine beliebige Zeile zusammen: Konto, Bargeld und Ausgaben ergeben immer 500 €. Mehr steckt nicht dahinter. Geld darf die Spalte
wechseln, aber es darf sich nicht heimlich aus der Tabelle schleichen.

Auf Papier sind das drei Spalten. In einer App ist das Portemonnaie ein Konto der Art „Bargeld“ und die Abhebung eine Umbuchung. Ich
entwickle selbst eine, Pursekin, und dort zählen
[Umbuchungen zwischen deinen Konten](/de/features/transfers) nicht als Ausgabe.

## Warum stehen da 127 €?

Weil dieselben Scheine zweimal gezählt wurden: einmal am Automaten und einmal an der Kasse.

| Was passiert    | Konto | Ausgaben |
| --------------- | ----: | -------: |
| Start           | 500 € |      0 € |
| 100 € abgehoben | 400 € |    100 € |
| Einkauf, 27 €   | 400 € |    127 € |

![Ein Geldschein auf zwei Beinen läuft in ein Drehkreuz, dessen blaue Lampe leuchtet. Eine gestrichelte Linie mit Pfeilen führt um das Drehkreuz herum und zurück zum Eingang.](/shots/blog-cash-turnstile.svg)

Gemein daran ist, dass die Kontospalte stimmt. Da stehen 400 €, auf dem Kontoauszug stehen 400 €, und du klappst den Laptop mit dem Gefühl
zu, heimlich Buchhalter zu sein. Falsch sind nur die Ausgaben. Verraten wird es von der Zeilensumme: 400 € und 127 € sind 527 €, und du
hattest nie mehr als 500 €.

Die Reparatur: Mach aus der Ausgabe am Automaten eine Umbuchung. Den Einkauf lässt du in Ruhe, der hat nichts verbrochen.

## Wo sind die anderen 5 € geblieben?

Die Bank führt über alles eine Liste. Dein Portemonnaie führt gar keine, es hat höchstens die Stempelkarte von einem Café, das längst zu hat. Mach
deshalb einmal pro Woche Kassensturz:

| Kassensturz                | Beispiel | Du |
| -------------------------- | -------: | -: |
| Beim letzten Mal da        |      0 € |    |
| Plus abgehoben             |    100 € |    |
| Minus notierte Barausgaben |     27 € |    |
| Müsste da sein             |     73 € |    |
| Ist wirklich da            |     68 € |    |
| Fehlt                      |      5 € |    |

Kopier sie in eine Tabellenkalkulation, die Überschriften in Zeile 1, und lass die letzte Spalte rechnen. „Müsste da sein“ ist
`=C2+C3-C4`, „Fehlt“ ist `=C5-C6`.

![Eine Spur aus Münzen führt von einem offenen blauen Portemonnaie zu einem Teller mit einem Croissant, dem ein großer Bissen fehlt. Daneben steht eine Tasse Kaffee.](/shots/blog-cash-crumbs.svg)

Dir fällt ein Kaffee ein? 5 € zu Kaffee. Dir fällt nichts ein? 5 € in eine Kategorie namens „Bar, keine Ahnung“, und weiter im Leben. Beides ist
eine Ausgabe aus dem Portemonnaie: Dort bleiben 68 €, und die Ausgaben steigen auf 32 €. Das Konto bleibt bei 400 €, die Bank hat damit nichts zu
tun.

Ist **mehr** da als erwartet, such nach einem doppelt notierten Einkauf, einer vergessenen Abhebung oder Geld, das dir jemand zurückgegeben hat. Trag
das nach und zähl noch einmal.

Jag nicht jedem Euro hinterher. Der Kassensturz soll dir sagen, ob „keine Ahnung“ 5 € pro Woche kostet oder 50 €. Bei 50 € ist es keine Vergesslichkeit
mehr, sondern ein Hobby.

## Wohin mit der Automatengebühr?

Die Gebühr ist eine Ausgabe an dem Tag, an dem du sie zahlst. In deinem Portemonnaie kommt sie nie an, also gehört sie nicht in die Umbuchung. Dieselbe Woche,
diesmal an einem fremden Automaten, der im Beispiel 4,50 € will:

| Was passiert    |    Konto |   Bar | Ausgabe |
| --------------- | -------: | ----: | ------: |
| Start           | 500,00 € |   0 € |  0,00 € |
| 100 € abgehoben | 400,00 € | 100 € |  0,00 € |
| Gebühr, 4,50 €  | 395,50 € | 100 € |  4,50 € |
| Einkauf, 27 €   | 395,50 € |  73 € | 31,50 € |
| 5 € fehlen      | 395,50 € |  68 € | 36,50 € |

Jede Zeile ergibt weiterhin 500 €.

![Ein Geldautomat, vor dessen Geldschlitz eine gestreifte Mautschranke heruntergelassen ist. Im Kassenhäuschen sitzt ein Sparschwein, ein Geldschein wartet hinter der Schranke.](/shots/blog-cash-toll.svg)

Steht auf dem Kontoauszug nur eine Zeile mit 104,50 €, teil sie auf: 100 € Umbuchung und 4,50 € Ausgabe. Gönn den Gebühren eine eigene Kategorie. Die
Jahressumme ist ein gutes Argument für den Spaziergang zum Automaten deiner eigenen Bank.

## Und wenn ich nicht jeden Kaffee aufschreiben will?

Dann zähl die Abhebung einmal, als eine einzige Ausgabe, und schau nicht zurück. Die 100 € sind dein Taschengeld: Für das Haushaltsbuch sind sie
ausgegeben, sobald sie aus dem Automaten kommen. Was danach passiert, bleibt zwischen dir und dem Bäcker.

| Was passiert    | Konto | Ausgaben |
| --------------- | ----: | -------: |
| Start           | 500 € |      0 € |
| 100 € abgehoben | 400 € |    100 € |
| Einkauf, 27 €   | 400 € |    100 € |
| 5 € fehlen      | 400 € |    100 € |

Hier ergeben Konto und Ausgaben in jeder Zeile 500 €, und eine Spalte für Bargeld gibt es nicht mehr. Das klappt nur, wenn du beim Weglassen streng bist.

**Das lässt du weg:**

- alles, was du mit diesem Bargeld bezahlst, auch die 27 € für den Einkauf;
- die fehlenden 5 €, denn sie stecken schon in den 100 €;
- die Umbuchung ins Portemonnaie und das Portemonnaie als Konto;
- das Bargeld, das am Monatsende übrig ist. Es wurde beim Abheben gezählt.

**Das trägst du weiter ein:**

- die Abhebung, als eine Ausgabe in der Kategorie „Bargeld“;
- die Automatengebühr, als zweite Ausgabe. Mit den 4,50 € von oben kostet die Woche 104,50 €;
- alles, was du mit Karte bezahlst, wie immer;
- Bargeld, das du wieder einzahlst, als Erstattung in der Kategorie „Bargeld“. Zahlst du 40 € ein, steigt das Konto auf 440 €, und die Ausgaben sinken auf
  60 €. Eine Einnahme ist das nicht, auch wenn es sich so anfühlt.

![Ein blaues Notizbuch schläft zugedeckt in einem kleinen Bett. Auf dem Nachttisch steht ein Glas voller Geldscheine mit einer Schleife um den Hals.](/shots/blog-cash-notebook-asleep.svg)

## Welcher Weg passt zu mir?

So sieht dieselbe Woche aus:

| Ergebnis      | Portemonnaie | Taschengeld |
| ------------- | -----------: | ----------: |
| Ausgaben      |         32 € |       100 € |
| Einkauf       |         27 € |         0 € |
| Bargeld übrig |         68 € |   unbekannt |

**Führ das Portemonnaie mit**, wenn du oft bar zahlst oder wissen willst, was Lebensmittel wirklich kosten. Das macht einen Eintrag pro Einkauf und
einen Kassensturz pro Woche.

**Nimm das Taschengeld**, wenn Bargeld nur für Kleinkram da ist oder du das Zettelsammeln schon zweimal aufgegeben hast. Du bezahlst mit Genauigkeit:
Der Einkauf taucht nie als Einkauf auf, und die 68 € in deiner Tasche sehen ausgegeben aus.

In guter Gesellschaft bist du mit beidem. Das
[GnuCash-Handbuch](https://lists.gnucash.org/docs/C/gnucash-guide/cbook-withdrawals1.html) (englisch) warnt, dass es viel Arbeit macht, jeden Bareinkauf einzutragen. Es
schlägt vor, die Einkäufe mit Kassenbon zu notieren und den Kontostand dann an das Portemonnaie anzupassen. Die
[Hilfe von Goodbudget](https://goodbudget.com/help/using-accounts/cash-account/) (englisch) rät im kostenlosen Tarif mit nur einem Konto, Abhebungen als Ausgabe zu behandeln und
Bareinkäufe wegzulassen. Wer den Bezahltarif hat und es genauer wissen will, dem empfiehlt sie ein Bargeldkonto. Beides habe ich am 28. Dezember 2026 gelesen.

Das Einzige, was nie funktioniert, ist ein bisschen von beidem, denn so entstehen die 127 €. Wechsle den Weg am besten kurz vor dem nächsten Abheben, wenn das Portemonnaie fast leer
ist.

## Was ist mit Abheben an der Supermarktkasse und mit Einzahlungen?

Es gilt dieselbe Frage: In welche Spalte ist das Geld gewandert?

- **Abheben an der Kasse.** Du zahlst 47 € mit Karte und bekommst 20 € in bar. Das sind 27 € für Lebensmittel und 20 € Umbuchung ins Portemonnaie. Beim
  Taschengeld sind die 20 € eine Ausgabe unter „Bargeld“.
- **Bargeld einzahlen.** Führst du das Portemonnaie mit, ist das eine Umbuchung zurück aufs Konto. Nichts ausgegeben, nichts verdient.
- **Importierter Kontoauszug.** Jede Abhebung kommt als Zeile an, die wie jede andere Zahlung aussieht. Mach daraus eine Umbuchung oder leg sie unter „Bargeld“ ab,
  bevor du der Summe glaubst. In Pursekin legst du zuerst die Umbuchung an ([Anleitung](/de/docs/transfers#moving-cash), englisch), dann überspringt
  der Import die Zeile, wenn der Betrag gleich ist. Eine Zeile mit eingerechneter Gebühr passt nicht dazu, die löschst du selbst. Ist die Abhebung schon als
  Ausgabe importiert, lösch sie und trag die Umbuchung ein.

Und falls der erste Kassensturz auf den Cent genau stimmt: Schau in die Manteltaschen. Da ist was faul.
