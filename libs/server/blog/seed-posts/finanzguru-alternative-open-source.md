---
slug: finanzguru-alternative-open-source
language: de
title: "Finanzguru-Alternative: Open Source, auch selbst gehostet"
seoTitle: "Finanzguru-Alternative: Open Source und selbst gehostet"
description: "Finanzguru-Alternativen im Vergleich: Pursekin, Actual Budget, Firefly III, Hibiscus, Outbank und MoneyMoney. Mit Preisen, geprüft am 28.12.2026."
tldr:
  - "Bleib bei Finanzguru, wenn deine Konten sich selbst abrufen und deine Verträge sich selbst finden sollen. Keine der freien Apps hier ersetzt beides zusammen."
  - "Open Source mit Bankabruf auf dem eigenen Rechner: Hibiscus. Allein budgetieren, ohne Server: Actual Budget. Regeln auf eigenem Server: Firefly III."
  - "Pursekin, das ich entwickle, hat keinen Bankzugang. Du importierst Kontoauszüge als Datei, und ihr nutzt dasselbe Haushaltsbuch, jeder mit eigenem Login."
  - "Muss es gar nicht Open Source sein, ist Outbank am nächsten dran: Vertragserkennung und lokale Daten, 39,99 € im Jahr."
topic: Questions
intro: "Sieben Wege, deine Finanzen im Blick zu behalten, vom Bankabruf bis zur selbst gehosteten App. Einer davon ist von mir, und wer Komfort sucht, ist woanders besser aufgehoben."
cover: covers/finanzguru-alternative-open-source.svg
coverAlt: "Ein Silbertablett mit angehobener Servierglocke. Darauf liegt ein aufgeschlitzter Umschlag mit einem Kontoauszug, drei Zeilen sind blau eingekreist. Der Butler hat sein Monokel darauf liegen lassen."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-30T06:00:00Z
newsletter: false
devto: false
---

Finanzguru-Alternativen mit offenem Quellcode gibt es, aber keine nimmt dir so viel ab.
Finanzguru liest deine Bankkonten von selbst. Pursekin, die Open-Source-App, die ich entwickle, tut
das nicht: Du lädst den Kontoauszug bei deiner Bank als Datei herunter und importierst ihn. Dafür
bekommt keine App deinen Bankzugang, du kannst alles selbst hosten, und ihr führt das
Haushaltsbuch zu zweit. Willst du den automatischen Abruf behalten, nimm Hibiscus oder bleib bei
Finanzguru.

Ich verkaufe auch eine gehostete Version von Pursekin, bin also so neutral wie ein Bäcker beim
Brötchentest. Die anderen Apps habe ich für diesen Vergleich nicht installiert. Alle Angaben
stammen vom 28. Dezember 2026 aus Hilfeseiten, Preislisten und Quellcode, jeweils verlinkt. Stimmt
etwas nicht, [öffne ein Issue](https://github.com/spy4x/pursekin/issues), und ich korrigiere es.

## Welche Alternativen zu Finanzguru gibt es?

| App                     | Holt Umsätze selbst ab?                              | Wo liegen deine Daten?                                                                  | Open Source?          | Preis                                                                   |
| ----------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------- |
| [Finanzguru][fg]        | Ja, bei [über 4.000 Banken und Anbietern][fg]        | [Rechenzentrum in Deutschland][fg-sec]                                                  | Nein                  | Kostenlos, [Plus regulär 0,99 € pro Woche][fg-plus]                     |
| [Outbank][ob]           | Ja, bei über 4.500 Banken                            | Verschlüsselt auf deinen Geräten, [Abgleich über Server in Deutschland möglich][ob-sec] | Nein                  | [3,99 € im Monat oder 39,99 € im Jahr][ob-preis]                        |
| [MoneyMoney][mm]        | Ja, bei über 6.500 Banken                            | Auf deinem Mac                                                                          | Nein                  | [79,99 € im Jahr, Pro 99,99 €][mm-preis]                                |
| [Hibiscus][hib]         | Ja, über FinTS                                       | Auf deinem Rechner: Linux, Windows oder macOS                                           | [Ja, GPL][hib-lizenz] | Kostenlos                                                               |
| [Actual Budget][actual] | [Optional, über Enable Banking][a-bank]              | Auf deinem Rechner, auf Wunsch auf deinem Server                                        | Ja, MIT               | Kostenlos                                                               |
| [Firefly III][ff]       | [Optional, mit dem separaten Data Importer][ff-prov] | Auf deinem Server                                                                       | Ja, AGPL-3.0          | Kostenlos, plus Server                                                  |
| [Pursekin][pk] (meine)  | Nein, [nur Dateien](/de/features/import)             | Auf deinem Server oder in meiner Cloud                                                  | Ja, AGPL-3.0          | Selbst gehostet kostenlos, plus Server; Cloud 4 $ im Monat pro Haushalt |

Outbank und MoneyMoney stehen hier, weil [Vergleichsseiten wie diese][nb] sie neben Finanzguru
stellen. Achte bei älteren Listen auf den Preis: MoneyMoney war lange ein Einmalkauf und wird
[inzwischen als Abo verkauft][ifun]. Es läuft nur auf dem Mac, die
[iPhone-App ist noch in Arbeit][mm-lab].

## Was kann Finanzguru, was die anderen nicht können?

Verträge. Finanzguru [erkennt sie aus deinen Buchungen][fg-plus], vom Streaming-Abo bis zur
Versicherung, erinnert an Kündigungsfristen und kündigt auf Wunsch für dich. Das alles steckt schon
in der kostenlosen Version, ebenso der Versicherungsservice. Geld kosten Budgets, Prognosen, der
Excel-Export und jeder Blick weiter zurück als drei Monate.

![Eine verstaubte Hantel voller Spinnweben auf einem Regalbrett. An ihr hängt ein Schild, das von einer Lupe vergrößert wird: Vertrag läuft noch.](/shots/blog-vergessener-vertrag.svg)

Pursekin erkennt keine Verträge und keine Versicherungen. Du kannst die Miete oder das
Fitnessstudio als wiederkehrende Buchung anlegen, aber du musst selbst wissen, dass es sie gibt.
Bei Fitnessstudios ist genau das bekanntlich der schwierige Teil.

Outbank kommt hier am nächsten heran: Es [erkennt Verträge, Versicherungen und Fixkosten][ob-funk]
und erinnert dich an die Kündigung. Den Quellcode kannst du allerdings auch dort nicht lesen.

## Ist Finanzguru sicher, und was passiert mit meinen Daten?

Ich habe nichts gefunden, was gegen Finanzguru als seriöse App spricht. Der Anbieter steht unter
Aufsicht der BaFin, speichert die Daten [verschlüsselt in Deutschland][fg-sec] und schreibt, dass er
[sie nicht verkauft][fg-geld]. Geld verdient er mit dem Plus-Abo und mit Provisionen, wenn er dir
einen Vertrag vermittelt.

Es bleibt eine Geschmacksfrage. Damit eine App deine Versicherung findet, muss sie deine Buchungen
lesen, auch die vom Therapeuten und die vom Spätkauf um halb drei. Manche finden das praktisch.
Andere hätten gern einen Butler, der die Post ungeöffnet hinlegt.

Für die zweite Gruppe gibt es zwei Wege. Entweder ruft ein Programm auf deinem eigenen Rechner die
Bank ab, oder du holst die Umsätze selbst als Datei. Der offene Quellcode hilft in beiden Fällen,
weil jeder nachsehen kann, was die App mit den Daten macht.

## Welche Open-Source-App ruft mein Bankkonto ab?

**Hibiscus** ist die naheliegende Antwort für den Schreibtisch. Es spricht über FinTS direkt mit
deiner Bank, ganz ohne Cloud dazwischen, und [wird weiter gepflegt][hib-commits]: Die letzte
Änderung am Code stammt vom 21. Dezember 2026. Rechne mit einem Homebanking-Programm für Leute, die Menüs
mögen. [Kategorien und Regeln legst du selbst an][konto].

**Firefly III** holt Umsätze über den Data Importer, eine zweite App neben der ersten. Der nutzt
unter anderem [Enable Banking][ff-prov]; dort brauchst du einen eigenen Zugang. FinTS beherrscht er
noch nicht, dafür gibt es einen [Importer aus der Community][ff-fints]. Die Stärke von Firefly III
sind Regeln, die Buchungen automatisch einsortieren.

**Actual Budget** kann ebenfalls [Enable Banking][a-bank] nutzen. Dafür brauchst du den zugehörigen
Server, und automatisch läuft der Abruf nur, solange die App offen ist. Ohne Bankabruf startet
Actual einfach als Programm auf deinem Rechner. Für ein Budget nach der Umschlagmethode ist es die
beste Wahl in dieser Liste.

Wie sich die beiden sonst unterscheiden, steht im Vergleich
[Firefly III vs. Actual Budget vs. Sure](/de/alternatives/firefly-iii-vs-actual-budget-vs-sure).

## Geht es ohne Bankzugang, nur mit Kontoauszügen?

Ja, mit etwas Handarbeit. Du meldest dich bei deiner Bank an, exportierst
die Umsätze und wählst die Datei in der App aus. Pursekin liest CSV, CAMT.053, MT940, OFX, QFX und
QIF. Es überspringt Zeilen, die du schon hast, schlägt die Kategorie vor, die du beim letzten Mal
für den Empfänger gewählt hast, und nimmt einen missglückten Import in einem Schritt zurück.

Was du bei deutschen Banken bekommst, heißt meist so:

- **CSV** ist der kleinste gemeinsame Nenner. [N26][n26] und die [Commerzbank][coba] bieten für
  Privatkunden CSV und PDF an. Jede Bank baut ihre Spalten anders. Kennt Pursekin den Aufbau nicht,
  fragt es dich, welche Spalte was ist, und merkt sich die Antwort.
- **CAMT.053** ist der Kontoauszug als XML und die beste Wahl, wenn deine Bank ihn anbietet: Datum,
  Betrag und Empfänger haben feste Plätze. Verwechsle ihn nicht mit CAMT.052, der Umsatzliste im
  Lauf des Tages. Die liest Pursekin nicht.
- **MT940** ist der Vorgänger. Die Deutsche Kreditwirtschaft hat ihn
  [im November 2025 aus ihrem Regelwerk gestrichen][datev]. Findest du ihn noch im Menü, funktioniert
  die Datei weiterhin.

Actual Budget liest [CSV, OFX, QFX, QIF und CAMT][a-imp], Firefly III über den Importer
[CSV und CAMT.053][ff-file]. Mit PDF kommt keine der drei Apps weit.

![Ein Steckspiel aus Holz mit Öffnungen für CSV, CAMT.053 und MT940. Daneben steht ein zerkratzter Stern mit der Aufschrift PDF, der in keine Öffnung passt.](/shots/blog-formen-steckkasten.svg)

Der Haken: Die App ist nur so aktuell wie dein letzter Export. Wer abends sehen will, was
mittags abgebucht wurde, wird damit unglücklich.

## Was passt, wenn wir unser Geld zu zweit verwalten?

Bei Finanzguru könnt ihr [dasselbe Konto in zwei Benutzerkonten einbinden][fg-paar], jeder mit
seinen eigenen Zugangsdaten zur Bank. Oder ihr meldet euch
[auf mehreren Geräten im selben Benutzerkonto an][fg-geraete]. Für ein Gemeinschaftskonto kann das
schon reichen.

Firefly III trennt nach Personen: [Jede Buchhaltung gehört zu einem Login][ff-faq]. Actual Budget
kennt mehrere Benutzer, braucht dafür aber einen Server und einen
[OpenID-Anbieter][a-multi], also noch eine Software, die du am Sonntagabend reparieren darfst.

Für diesen Fall habe ich Pursekin gebaut. Ihr meldet euch beide mit eigenem Login an und arbeitet
in denselben Konten und Budgets, auch in mehreren Währungen. Alle in einem Haushalt sehen alles
darin. Getrenntes Geld kommt in einen zweiten Haushalt. Wie das geht, steht unter
[Haushaltsbuch für Paare](/de/for/couples). Ausrechnen, wer wem noch 14 Euro für die Pizza schuldet,
kann Pursekin nicht.

## Wie aufwendig ist es, Pursekin selbst zu hosten?

Von allen Apps hier macht meine wahrscheinlich die meiste Arbeit. Du brauchst einen Ubuntu-Server,
eine Domain und ein Mailkonto für den Versand, dazu Lust auf die Kommandozeile. Die
[Anleitung zum Selbsthosten][pk-host] ist auf Englisch. Um Updates und Backups kümmerst du dich
danach selbst.

Pursekin ist außerdem jung: neu geschrieben seit November 2026, und gepflegt wird es von genau einer
Person. Es ist eine Web-App, die du auf dem Handy zum Startbildschirm hinzufügst; in den App-Stores
findest du sie nicht. Wem das zu wackelig klingt, der fährt mit Actual Budget oder Firefly III
ruhiger. Beide gibt es seit Jahren.

Wer nur den Server scheut, kann [die Cloud](/de/pricing) nehmen, die ich betreibe. Dann liegen die
Daten allerdings bei mir. Deinen Bankzugang bekomme ich auch dort nicht.

## Wie komme ich mit meinen Daten von Finanzguru weg?

Finanzguru exportiert deine Buchungen [als Excel-Datei, aber nur mit Plus][fg-export]. Ein Monat Plus
kann sich dafür lohnen. Speichere die Tabelle danach in Excel oder LibreOffice als CSV, dann können
Actual Budget, Firefly III und Pursekin damit etwas anfangen. Mit einer echten Datei aus Finanzguru
habe ich das nicht getestet, also probier es zuerst mit einem Monat.

Oft geht es einfacher ohne diesen Umweg: Hol dir die alten Umsätze direkt bei deiner Bank. Und
schau dir vor dem Löschen einmal in Ruhe den Vertragsordner in Finanzguru an. Die Liste ist Gold
wert, und vielleicht findest du darin sogar das Fitnessstudio.

[fg]: https://finanzguru.de/
[fg-sec]: https://finanzguru.de/sicherheit
[fg-plus]: https://hilfe.finanzguru.de/de/articles/1509506
[fg-geld]: https://hilfe.finanzguru.de/de/articles/1324802
[fg-paar]: https://hilfe.finanzguru.de/de/articles/1406850
[fg-export]: https://hilfe.finanzguru.de/de/articles/1491650
[ob]: https://outbankapp.com/
[ob-preis]: https://outbankapp.com/preise/
[ob-funk]: https://outbankapp.com/features/
[mm]: https://moneymoney.app/
[mm-preis]: https://moneymoney.app/preise/
[mm-lab]: https://moneymoney.app/lab/
[ifun]: https://www.ifun.de/moneymoney-entwickler-bessern-beim-neuen-abo-modell-nach-295002/
[nb]: https://neuebanken.de/finanzguru-alternativen
[hib]: https://github.com/willuhn/hibiscus
[hib-lizenz]: https://github.com/willuhn/hibiscus/blob/master/COPYING
[hib-commits]: https://github.com/willuhn/hibiscus/commits/master
[konto]: https://www.konto.org/software/hibiscus/
[actual]: https://github.com/actualbudget/actual
[a-bank]: https://actualbudget.org/docs/advanced/bank-sync/
[a-imp]: https://actualbudget.org/docs/transactions/importing/
[a-multi]: https://actualbudget.org/docs/config/multi-user/
[ff]: https://github.com/firefly-iii/firefly-iii
[ff-prov]: https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/third-party-providers.md
[ff-file]: https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/data-importer/import/file.md
[ff-faq]: https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md
[ff-fints]: https://github.com/bnw/firefly-iii-fints-importer
[n26]: https://support.n26.com/de-de/konto-und-personliche-informationen/kontoauszuege-und-kontobestatigungen/kontoauszug-herunterladen
[coba]: https://www.commerzbank.de/hilfe/kontoverwaltung/umsaetze-einsehen-verwalten/
[datev]: https://www.datev.de/web/de/berufsgruppenuebergreifend/gesetzliche-themen/payment/kontoumsaetze-bereitstellen-neues-format
[ob-sec]: https://outbankapp.com/wp-content/uploads/outbank-security-whitepaper.pdf
[fg-geraete]: https://hilfe.finanzguru.de/de/articles/1516738
[pk]: https://github.com/spy4x/pursekin
[pk-host]: https://pursekin.com/de/docs/self-host
