---
slug: kak-perenesti-dannye-iz-dzen-mani-de
language: de
translationOf: kak-perenesti-dannye-iz-dzen-mani
title: "Zenmoney verlassen, ohne die Historie zu verlieren"
seoTitle: "Zenmoney-Daten exportieren: Umzug in eine Open-Source-App"
description: "Zenmoney-Daten als CSV exportieren und umziehen: erst ein Monat als Probe, dann eine Tabelle, die Umbuchungen findet, die sich als Ausgaben tarnen."
tldr:
  - "Exportiere in der Handy-App von Zenmoney: Mehr, Einstellungen, Buchungen als CSV exportieren."
  - "Zieh zuerst mit einem abgeschlossenen Monat um. Der Rest folgt, wenn dieser Monat stimmt."
  - "Prüfe die Ausgaben getrennt von den Kontoständen. Eine zerlegte Umbuchung verfälscht nur die Ausgaben."
  - "Wenn du den automatischen Bankabruf brauchst, bleib bei Zenmoney."
topic: Fragen
intro: "Um deine Zenmoney-Daten zu exportieren und umzuziehen, speicherst du die Buchungen als CSV, importierst einen einzigen Monat und vergleichst Kontostände, Ausgaben und Umbuchungen. Passt alles, holst du den Rest nach. Richtige Kontostände allein beweisen nämlich wenig."
coverAlt: "Eine rote Katze mit winzigem blauem Koffer betritt als Erste das neue Haus. Kartons und Gummibaum warten vor der Tür auf ihr Urteil."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T05:01:00Z
newsletter: false
devto: false
---

In Russland darf die Katze als Erste in die neue Wohnung, und die Möbel warten, bis sie sich
geäußert hat. Für zehn Jahre Kontobewegungen ist das ein brauchbares Verfahren: Ein Monat geht
voraus, der Rest bleibt vorerst im Treppenhaus.

Pursekin, eine der Apps unten, entwickle ich selbst. Ich pfeife hier also ein Spiel, in dem ich
mitspiele. Deshalb ist jede Angabe zu fremden Apps verlinkt, Stand 28. Dezember 2026. Dateien im
Zenmoney-Format habe ich nur durch den Import von Pursekin geschickt. Actual Budget und Firefly III
beschreibe ich nach ihrer Dokumentation.

## Wann bleibst du besser bei Zenmoney?

Wenn der Einkauf von gestern von allein in der App steht und das bitte so bleiben soll. Zenmoney
[holt die Umsätze aus den verbundenen Banken][zen-ai], und auf der Liste stehen über zweihundert
Banken aus mehreren Ländern.

Pursekin verbindet sich mit keiner einzigen. Du lädst den Kontoauszug herunter und importierst ihn,
und nächsten Monat wieder. Falls dein letztes Haushaltsbuch am dritten Tag endete, rechne das mit
ein.

Ein Wechsel lohnt sich, wenn du offenen Quellcode möchtest, deine Daten auf dem eigenen Server oder
eine gemeinsame Buchführung, bei der jeder seinen eigenen Zugang hat. Alle Funktionen im Einzelnen
stehen hier: [Zenmoney und Pursekin im Vergleich](/de/alternatives/zenmoney-alternative).

## Welche Open-Source-App nimmt die Datei an?

Zwei Dinge entscheiden, wie viel Arbeit der Umzug macht: ob die App Umbuchungen zwischen deinen
eigenen Konten erkennt und was sie mit einer zweiten Währung anstellt.

| App                    | Datei aus Zenmoney                                                                          | Umbuchungen                                                       | Zwei Währungen                                              | Lizenz   |
| ---------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------- | -------- |
| [Actual Budget][act]   | [CSV, immer nur in ein Konto][act-imp], Spalten ordnest du zu                               | [Kann die Gegenbuchung beim Import erkennen][act-tr]              | [Kennt keine Währungen][act-cur]                            | MIT      |
| [Firefly III][ff]      | [CSV über den separaten Data Importer][ff-file], jede Spalte [bekommt eine Rolle][ff-roles] | [Erkannt, wenn beide Konten schon als deine angelegt sind][ff-tr] | [Speichert beide Beträge der Umbuchung][ff-cur]             | AGPL-3.0 |
| [Pursekin][pk] (meine) | [Wird direkt erkannt](/de/features/import)                                                  | Erkannt, wenn in der Zeile beide Konten stehen                    | Speichert beide Beträge, wenn die Konten verschieden heißen | AGPL-3.0 |

**Actual Budget** passt gut, wenn du nur eine Währung hast und die Umschlagmethode magst. Du musst
die Datei nach Konten zerlegen und bei Umbuchungen jeweils nur die Seite des Kontos stehen lassen,
in das du importierst. Importiere das erste Konto und markiere die Buchung als Umbuchung. Importiere
dann das zweite Konto.

**Firefly III** ist etwas für Leute, die gern Regeln schreiben und freiwillig einen Server betreiben.
Leg zuerst deine Konten an. Weiß die App nicht, dass das Sparkonto dir gehört, wird aus jeder
Sparrate eine Ausgabe.

**Pursekin** habe ich für einen Haushalt mit mehreren Währungen gebaut. Das Format von Zenmoney liest
es ohne Einrichtung. Einen Bankabruf, eine App im App Store oder einen KI-Assistenten hat es nicht.

## Wie exportiere ich meine Daten aus Zenmoney?

1. Öffne die App auf dem Handy und warte, bis sie synchronisiert hat.
2. Gib jedem Konto einen eigenen Namen. Aus einer „Karte“ in Rubel und einer „Karte“ in Dollar werden
   „Karte RUB“ und „Karte USD“. Warum das wichtig ist, kommt weiter unten.
3. Geh auf [«Ещё» → «Настройки» → «Экспорт операций в CSV»][zen-export], also Mehr, Einstellungen,
   Buchungen als CSV exportieren. Nimm alle Daten. Je nach Version heißt der Punkt nur «Экспорт».
4. Speichere die Datei, mach eine Kopie und fass das Original nicht mehr an.

Nimm das Handy, denn der Support von Zenmoney [schrieb schon vor fünf Jahren][zen-web], dass der
CSV-Download auf der Website nicht mehr geht. Einen Menüpunkt für den Export zeigt die Webversion
noch, ausprobiert habe ich ihn nicht. Falls du es tust, filtere nicht nach einem Konto: Laut einem
[Nutzerbericht][zen-filter] fehlt den Umbuchungen dann die Gegenseite.

Landet in Excel alles in einer Spalte, hilft [der Import oder „Text in Spalten“][zen-excel]. Das
Trennzeichen ist ein Semikolon.

In dieser Datei stehen übrigens deine Einkäufe aus Jahren, im Klartext. Der Familienchat ist kein
guter Ablageort.

## Probier zuerst die Kopie eines Monats

Such dir einen abgeschlossenen Monat aus, mit mindestens einem Einkauf und einer Umbuchung zwischen
deinen Konten. Ein Währungstausch darin wäre ideal.

1. Behalte in der Kopie die erste Zeile mit den Spaltennamen und die Zeilen dieses Monats. Speichere
   sie als CSV.
2. Notiere aus dem Kontoauszug, was am Monatsanfang und am Monatsende auf jedem Konto lag.
3. Wähle in Pursekin einen leeren Haushalt. Öffne unter „Konten“ das Drei-Punkte-Menü und wähle „Aus
   einer anderen App importieren“. Lade die Kopie hoch. Prüfe vor dem Speichern die Vorschau und die
   Zeilen, die übersprungen werden sollen.
4. Trag bei jedem Konto den Anfangsbestand ein. In den Spalten, die Pursekin liest, steht keiner,
   deshalb beginnen neue Konten bei null.
5. Vergleich den Monat mit der Tabelle unten.

Notiere Abweichungen. „Import rückgängig machen“ entfernt die importierten Buchungen. Manuelle
Buchungen und geänderte Anfangsbestände bestehender Konten bleiben erhalten. Korrigiere Fehler erst
nach dem vollständigen Import.

Mach das heute mit der Kopie, Zenmoney läuft derweil unverändert weiter. Pursekin ist auf dem
[eigenen Server](/de/docs/self-host) kostenlos, für den Import in der Cloud brauchst du einen
[bezahlten Tarif](/de/pricing).

## Warum stimmen die Kontostände, aber die Ausgaben nicht?

Ein erfundener November: Auf der Karte liegen 50.000 Rubel, auf dem Sparkonto 100.000. Es gibt genau
einen Einkauf für 2.400 Rubel und eine Umbuchung von 10.000 Rubel aufs Sparkonto. Wer so lebt,
braucht keine App, aber zum Rechnen ist es praktisch.

Kopier das in Excel oder Google Sheets, in Zelle A1:

```
Konto	Anfang	Einnahmen	Ausgaben	Umbuchung ein	Umbuchung aus	Soll	In der neuen App	Differenz
Karte	50000	0	2400	0	10000	=B2+C2-D2+E2-F2	37600	=H2-G2
Sparkonto	100000	0	0	10000	0	=B3+C3-D3+E3-F3	110000	=H3-G3
Summe	=B2+B3	=C2+C3	=D2+D3	=E2+E3	=F2+F3	=G2+G3	=H2+H3	=H4-G4
```

Auf der Karte müssen 37.600 Rubel übrig sein, auf dem Sparkonto 110.000. Zusammen sind es 2.400
weniger als vorher, also genau der Einkauf. In der Summenzeile sind „Umbuchung ein“ und „Umbuchung
aus“ gleich groß.

Jetzt kommt die Umbuchung in zwei Teilen an: als Ausgabe von der Karte und als Einnahme auf dem
Sparkonto. Laut dem Autor [eines Auswertungsskripts für Zenmoney][zen-an] verknüpft die App
Umbuchungen zwischen eigenen Konten bei verschiedenen Banken oft nicht. So selten ist der Fall also nicht.

| Was du prüfst     | Umbuchung erkannt | Umbuchung zerlegt |
| ----------------- | ----------------: | ----------------: |
| Karte am Ende     |            37.600 |            37.600 |
| Sparkonto am Ende |           110.000 |           110.000 |
| Einnahmen         |                 0 |            10.000 |
| Ausgaben          |             2.400 |            12.400 |

Die Kontostände stimmen auf den Rubel genau. Trotzdem hat jemand, der für 2.400 Rubel eingekauft hat,
laut Auswertung 12.400 ausgegeben und nebenbei 10.000 verdient, was das Finanzamt interessieren
dürfte. Prüf deshalb beides: den Stand jedes Kontos und die Summe der Ausgaben.

![Eine Münze springt von einem Einmachglas ins andere. Die Kasse dazwischen hat dafür schon einen Bon gedruckt, der bis auf den Boden reicht.](/shots/blog-pereezd-chek.svg)

Markiere in Actual unter „All accounts“ die Abbuchung und die gleich hohe Gutschrift und wähle
[Make transfer][act-tr]. In Pursekin ersetzt du beide Buchungen nach dem vollständigen Import durch
eine Umbuchung. Sind es Dutzende Paare, verknüpf sie vor dem Export in Zenmoney.

## Was passiert bei zwei Währungen und Gebühren?

Wer 9.000 Rubel in 100 Dollar tauscht, bucht um. Rubel gehen, Dollar kommen, ausgegeben wurde nichts.
Gib jeder Währung in der Tabelle ihre eigene Summenzeile. Excel addiert Rubel und Dollar sonst
klaglos.

Der Import von Pursekin hat an dieser Stelle einen [bekannten Fehler][bug]. Das kam am 28. Dezember
2026 bei meinen Testdateien heraus:

- **Die Konten heißen verschieden.** 9.000 Rubel raus, 100 Dollar rein, eine Umbuchung. Richtig so.
- **Beide Konten heißen „Karte“.** Keine Umbuchung. Es entsteht eine Ausgabe von 9.000 Rubel, und die
  100 Dollar landen auf demselben Rubelkonto. Weil die Währung nicht passt, überspringt der Import
  diese Zeile. Darum das Umbenennen vor dem Export.
- **Die Bank nimmt eine Gebühr.** Von der Karte gehen 10.100 Rubel ab, 10.000 kommen an. Pursekin
  speichert eine Umbuchung über 10.100, auf dem Sparkonto liegen also 100 zu viel. Ändere nach dem
  vollständigen Import die Umbuchung auf 10.000 und leg eine Ausgabe über 100 an.

![Zwei gleiche blaue Koffer auf dem Gepäckband. Aus dem einen quellen Filzstiefel, aus dem anderen Badelatschen und eine Taucherbrille.](/shots/blog-pereezd-chemodany.svg)

Schau dir auch Schulden einzeln an. Vor neun Jahren [bestätigte der Support][zen-debt], dass Zenmoney
Schulden in fremder Währung in der Hauptwährung deines Zenmoney-Profils exportiert. Ob das noch so ist, weiß ich
nicht.

## Wie viel Historie passt in einen Import?

Pursekin nimmt Dateien bis 5 MB und 20.000 Zeilen. Eine längere Historie teilst du nach Jahren auf,
jeder Teil braucht oben die Zeile mit den Spaltennamen. Pro Haushalt gehen 100 Konten und 100
Kategorien. Wer an die zweite Grenze stößt, hat vermutlich auch die Gewürze nach Anbaugebiet
sortiert.

![Ein Sofa klemmt schräg im Türrahmen. Auf einem Hocker daneben wartet höflich eine Säge.](/shots/blog-pereezd-divan.svg)

Mach den Probeimport rückgängig, bevor du alles lädst. Auch der Anfangsbestand ändert sich: Jetzt
zählt, was vor der allerersten Buchung in der Datei auf dem Konto lag. Mit dem Wert vom November
wären alle Stände falsch.

Prüfe für jede Datei, ob die gespeicherten und die übersprungenen Zeilen zusammen alle Datenzeilen
der CSV ergeben. Kläre jeden ausgelassenen Posten. Buchungen ohne Kategorie landen unter
„Uncategorized“.

## Wann kann ich Zenmoney löschen?

Lass beide Apps einen Monat nebeneinander laufen und füll dann die Tabelle noch einmal aus. Die
Original-CSV behältst du, sie braucht weniger Platz als ein Foto vom Gummibaum.

Öffnest du die neue App nach vier Wochen nur noch, um sie mit der alten zu vergleichen, weißt du auch
Bescheid. Die Katze sitzt dann wieder im Treppenhaus, und Katzen legen keine Begründung vor.

[zen-ai]: https://zenmoney.ru/ai/
[zen-export]: https://support.zenmoney.ru/knowledge-bases/2/articles/51-oshibki-sinhronizatsii-prilozheniya-s-serverom
[zen-web]: https://support.zenmoney.ru/communities/1/topics/2929-eksport-dannyih
[zen-filter]: https://support.zenmoney.ru/communities/1/topics/828-v-eksport-csv-ne-podtyagivayutsya-dannyie
[zen-excel]: https://support.zenmoney.ru/communities/1/topics/698-kak-eksportirovat-v-excel
[zen-debt]: https://support.zenmoney.ru/communities/1/topics/815-eksport-dolgov-csv-v-fajle-nepravilno-ukazana-valyuta-tranzaktsij
[zen-an]: https://github.com/artempas/zenmoney_analytics
[act]: https://actualbudget.org/
[act-imp]: https://actualbudget.org/docs/transactions/importing/
[act-tr]: https://actualbudget.org/docs/transactions/transfers/
[act-cur]: https://actualbudget.org/docs/budgeting/multi-currency/
[ff]: https://www.firefly-iii.org/
[ff-file]: https://docs.firefly-iii.org/how-to/data-importer/import/file/
[ff-roles]: https://docs.firefly-iii.org/references/data-importer/roles/
[ff-tr]: https://docs.firefly-iii.org/how-to/data-importer/import/transfers/
[ff-cur]: https://docs.firefly-iii.org/how-to/firefly-iii/features/currencies/
[pk]: https://github.com/spy4x/pursekin
[bug]: https://github.com/spy4x/pursekin/issues/934
