---
slug: haushaltsbuch-excel-vorlage-mehrere-waehrungen
language: de
translationOf: multi-currency-budget-spreadsheet
title: "Haushaltsbuch-Vorlage für Excel mit mehreren Währungen, kostenlos"
seoTitle: "Haushaltsbuch: Excel-Vorlage für mehrere Währungen"
description: "Kostenlose Haushaltsbuch-Vorlage für Excel, Google Sheets und LibreOffice. Sie merkt sich den Kurs jedes Tages, und alte Monate bleiben, wie sie waren."
tldr:
  - "Eine kostenlose .xlsx-Datei für Excel, Google Sheets und LibreOffice, ohne Anmeldung und ohne Makros. Die Texte darin sind englisch."
  - "Zu jeder Zahlung gehören drei Dinge: Betrag, Währung und der Wechselkurs dieses Tages."
  - "Eine einzige Zelle mit dem Kurs von heute schreibt die Vergangenheit um. Im Beispiel wächst der Dezember von 1.818,72 $ auf 1.891,44 $, ganz ohne Einkauf."
  - "Alte Kurse holt Google Sheets mit GOOGLEFINANCE. Excel nimmt BÖRSENHISTORIE, wenn du Microsoft 365 hast."
topic: Währungen
intro: "Eine kostenlose Vorlage, die einen Monat in mehreren Währungen zusammenrechnet und den letzten Monat in Ruhe lässt, wenn der Kurs mal wieder Auslauf braucht."
coverAlt: "Ein Eierkarton mit einer anderen Münze in jeder Mulde: rund, gewellt, siebeneckig, mit Loch. In einer liegt ein zusammengerollter Igel und hofft, als Währung durchzugehen."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T08:00:00Z
newsletter: false
devto: false
---

Du willst nur die Datei? [Hier ist die Vorlage (.xlsx, kostenlos)](/files/multi-currency-budget-spreadsheet.xlsx). Wie sie funktioniert, steht weiter unten.

![Das Blatt Month für Dezember 2026, auf Englisch: 4.500,00 eingenommen, 1.818,72 ausgegeben, 2.681,28 Dollar übrig. Darunter Budget und tatsächliche Ausgaben je Kategorie. Essen gehen liegt 6,84 drüber, in Rot. Die Ramen waren es wert.](/shots/blog-sheet-month.webp)

Diese Haushaltsbuch-Vorlage für Excel rechnet einen Monat aus Dollar, Euro und Yen zusammen und kommt
auch nächstes Jahr noch auf dasselbe Ergebnis. Der Trick: Jede Zahlung behält den Wechselkurs ihres eigenen
Tages.

**[Vorlage herunterladen (.xlsx, 100 KB)](/files/multi-currency-budget-spreadsheet.xlsx)**

Die Datei gibt es bisher nur auf Englisch. Sie hat sechs Blätter, und bei jedem steht hier beim ersten
Mal die Übersetzung dabei.

Es ist eine gewöhnliche .xlsx, die Excel und LibreOffice direkt öffnen. In Google Sheets legst du eine
leere Tabelle an und gehst auf [Datei > Importieren](https://support.google.com/docs/answer/40608?hl=de).
Makros und Verknüpfungen zu anderen Dateien gibt es nicht, und nach deiner E-Mail-Adresse fragt auch niemand.

Ich baue Pursekin, eine Finanz-App für Leute mit mehreren Währungen. Hier verteilt also ein Schirmverkäufer
kostenlose Zeitungen, die du dir über den Kopf halten kannst. Es ist eine gute Zeitung.

## Wie fülle ich die erste Zeile aus?

In der Datei steht schon ein Beispiel: Jemand bekommt sein Gehalt in Dollar, zahlt die Miete in Euro und
fliegt nach Japan. Beträge und Kurse sind erfunden. Die gelben Zellen gehören dir, die weißen rechnen.

Sieh dich um, leere die gelben Zellen auf drei Blättern und trag deine eigenen Zahlen ein:

1. **Accounts (Konten):** ein Name, die Währung und was heute drauf ist.
2. **Rates (Kurse):** ein Datum und was 1 Euro oder 1 Yen an diesem Tag in deiner Hauptwährung wert ist.
3. **Transactions (Buchungen):** Datum, Konto, Kategorie, Betrag. Ausgaben bekommen ein Minus.

Währung, Kurs und umgerechneter Betrag füllen sich von selbst. Das Blatt Month (Monat) zeigt dann, was
hereinkam, was hinausging und was von jedem Budget übrig ist.

Deine Hauptwährung steht in einer einzigen Zelle auf dem ersten Blatt, Start here (hier anfangen). Nimmst du den
Yen, verlieren die Summen ihre Nachkommastellen, denn mit einem halben Yen hat noch niemand bezahlt. Die
Kurse im Beispiel sind in Dollar. Wenn du auf Euro umstellst, trag neue ein.

## Welche drei Spalten braucht ein Haushaltsbuch mit mehreren Währungen?

Den Betrag, die Währung und den Kurs dieses Tages. Alles andere lässt sich daraus ausrechnen. Vier
Zahlungen aus dem Dezember:

![Ein dreibeiniger Hocker, dem ein Bein fehlt, trägt einen hohen Münzstapel. An der Stelle des Beins steht eine Schildkröte, dem Blick nach schon länger.](/shots/blog-sheet-two-legged-stool.svg)

| Am  |        Betrag | Whg. |   Kurs |           In USD |
| --- | ------------: | ---- | -----: | ---------------: |
| 1.  | −&#8288;1.100 | EUR  |   1,10 | −&#8288;1.210,00 |
| 5.  | −&#8288;86,40 | EUR  |   1,11 |    −&#8288;95,90 |
| 14. | −&#8288;4.800 | JPY  | 0,0064 |    −&#8288;30,72 |
| 26. | −&#8288;58,00 | EUR  |   1,14 |    −&#8288;66,12 |

Die Kursspalte sucht den letzten Kurs, der am Tag der Zahlung schon da war. Der 5. war ein Samstag, also bekam
er den vom Freitag. Ohne die Prüfungen auf leere Zellen sieht die Formel in Zeile 9 von Transactions so aus:

```
=INDEX(Rates!$B$6:$I$505; VERGLEICH(A9; Rates!$A$6:$A$505; 1); VERGLEICH(E9; Rates!$B$5:$I$5; 0))
```

Die letzte Spalte ist Betrag mal Kurs, auf den Cent gerundet: `=RUNDEN(D9*F9; 2)`.

In der Datei musst du nichts übersetzen: Das Programm zeigt jede Formel in seiner Sprache an. Hier stehen die
deutschen Namen aus Excel und Google Sheets, mit Semikolon zwischen den Argumenten. Rechnet deine Tabelle mit
Dezimalpunkt und lehnt das Semikolon ab, nimm Kommas.

Deine Bank hat ihren eigenen Kurs genommen? Schreib ihn über die Formel, nur in dieser Zeile. Die anderen
bekommen davon nichts mit.

## Warum ändert eine Zelle mit dem „Kurs von heute“ den letzten Monat?

Weil alle alten Zahlungen auf diese Zelle schauen. Du aktualisierst sie im Januar, und der Dezember wird mit einem Kurs
neu berechnet, den es im Dezember gar nicht gab.

![Ein Waschbär auf einer Trittleiter streicht das Familienporträt dreier Katzen blau, damit es zum neuen Sofa passt. Zwei Katzen sind fertig. Die dritte ahnt es schon.](/shots/blog-sheet-repainted-portrait.svg)

Viele selbst gebaute Tabellen arbeiten so, und sie sehen herrlich aufgeräumt aus: eine gelbe Zelle für den Euro,
eine für den Yen, und jede Zeile wird damit malgenommen. Hier ist derselbe Dezember, auf beide Arten gerechnet:

| Wann du hinsiehst             | Ein Kurs für alles | Der Kurs jedes Tages |
| ----------------------------- | -----------------: | -------------------: |
| 8. Januar, der Euro bei 1,16  |         1.891,44 $ |           1.818,72 $ |
| Irgendwann, der Euro bei 1,25 |         2.019,01 $ |           1.818,72 $ |

Das sind 200 $ mehr Ausgaben in einem Monat, der längst vorbei ist. Du hast nichts gekauft. Der Euro ist gestiegen, und
deine Miete vom 1. Dezember gleich mit, allerdings nur auf dem Papier.

Du kannst es selbst ausprobieren. Auf dem letzten Blatt, The trap (die Falle), stehen beide Varianten. Setz dort den
Euro auf 1,25 und schau, welche Spalte sich bewegt. Danach ergänzt du in Rates eine Zeile mit dem 15. Januar 2027, 1,25
für den Euro und 0,0062 für den Yen: Der Dezember bleibt bei 1.818,72 $, nur Accounts ändert sich.

Accounts soll sich auch ändern. „Was habe ich heute?“ beantwortet der Kurs von heute. „Was habe ich im Dezember
ausgegeben?“ beantworten die Kurse vom Dezember.

## Wie finde ich den Wechselkurs für ein bestimmtes Datum?

In Google Sheets mit `GOOGLEFINANCE`, in Excel mit `BÖRSENHISTORIE` und überall sonst durch Eintippen.

![Ein Dachs in Sommelierschürze hält eine Flasche ins Kerzenlicht und kneift die Augen zusammen, um den Jahrgang der Münze darin zu bestimmen.](/shots/blog-sheet-coin-cellar.svg)

Ich habe alle Formeln der Datei am 28. Dezember 2026 in zwei Programmen durchgerechnet, LibreOffice 26.8 und Gnumeric 1.12,
und die Summen stimmten überein. Es sind alte, verbreitete Funktionen wie `SUMMEWENNS` und `VERGLEICH`, die auch
Excel und Google Sheets kennen, nur habe ich die Datei dort noch nicht geöffnet. Die beiden Formeln unten gibt es nur in
Google Sheets und in Excel. Ich habe sie nach den Seiten von Google und Microsoft zusammengesetzt, gelesen am selben
Tag, und nicht ausgeführt.

### Google Sheets: Kurs an einem Datum mit GOOGLEFINANCE

Mit deiner Hauptwährung auf dem ersten Blatt und dem Datum in A6 kommt das hier in die Zelle B6 von Rates:

```
=INDEX(GOOGLEFINANCE("CURRENCY:"&B$5&'Start here'!$B$3; "price"; $A6); 2; 2)
```

Gibst du `GOOGLEFINANCE` ein Datum, kommt eine kleine Tabelle mit Überschriften zurück, sogar für einen einzigen
Tag. `INDEX` holt die Zahl heraus. So steht es auf
[der Seite von Google](https://support.google.com/docs/answer/3093281?hl=de), zusammen mit dem Hinweis, dass alle Angaben
„ohne Gewähr“ sind und nicht für den Handel gedacht.

Sind die Zahlen da, kopier sie und füg sie als Werte wieder ein. Ein Kurs, der nur noch eine Zahl ist, überlegt
es sich nicht mehr anders.

### Excel: BÖRSENHISTORIE, mit Microsoft 365

```
=BÖRSENHISTORIE("EUR/USD"; A6; A6; 0; 0; 1)
```

Das fragt den Schlusskurs eines einzigen Tages ab, ohne Überschriftenzeile. Laut
[Microsofts Seite zur Funktion](https://support.microsoft.com/de-de/excel/functions/stockhistory-function) brauchst du
Microsoft 365 Single, Family, Business Standard oder Business Premium. Von Währungspaaren steht dort nichts. Die kommen in der
[Ankündigung des Excel-Teams](https://techcommunity.microsoft.com/blog/excelblog/announcing-stockhistory/1404338)
(auf Englisch) vor, ebenso der Hinweis, dass Wochenenden übersprungen werden. Falls es als Text nicht klappt, rät die
Ankündigung, das Paar vorher in den Datentyp „Aktien“ umzuwandeln.

Auch der [Datentyp „Währungen“](https://support.microsoft.com/de-de/excel/get-a-currency-exchange-rate) in Excel verlangt
Microsoft 365 und liefert den aktuellen Kurs. Für den letzten Monat ist das eine sehr schöne Antwort auf eine
andere Frage.

### In jedem Programm: eintippen

Die Europäische Zentralbank veröffentlicht an Arbeitstagen gegen 16 Uhr
[Referenzkurse](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)
(Seite auf Englisch). Sie sagen, was 1 Euro wert ist. Ist der Euro deine Hauptwährung, dreh sie um: Steht der Euro bei 1,16
Dollar, tippst du für den Dollar `=1/1,16`. Franken, Zloty und Kronen gehen genauso.

Eine Zeile pro Woche reicht einem Haushalt völlig. Häng die neue immer unten an und lass die alten stehen. Der
Dezember braucht sie noch.

## Wie buche ich Geld zwischen meinen eigenen Konten um?

Mit zwei Zeilen, beide in der Kategorie Transfer (Umbuchung): ein Minus, wo das Geld wegging, ein Plus, wo es ankam. Keine von
beiden ist eine Ausgabe oder eine Einnahme.

![Ein Goldfisch springt von einem Glas ins andere. An jedem Glas sitzt eine Katze mit umgebundener Serviette und hält ihn für ihr Abendessen.](/shots/blog-sheet-leaping-goldfish.svg)

Im Beispiel gehen 1.680 $ vom Dollarkonto ab, und 1.500 € kommen auf dem Eurokonto an. Mit diesen 1.500 € werden später
Einkäufe und die nächste Miete bezahlt.

Zählst du die Umbuchung als Ausgabe, bezahlst du dieselben Einkäufe zweimal: einmal, wenn die Dollar gehen, und
einmal, wenn die Euro gehen. Mit beiden Umbuchungen aus dem Beispiel käme der Dezember auf 3.698,72 $ statt auf 1.818,72 $.

Das Blatt Month zählt die Umbuchungen trotzdem zusammen: −&#8288;23,00 $. So viel hat es gekostet, dein eigenes Geld zu
tauschen. 1.500 € waren an dem Tag 1.665 $ wert, bezahlt hast du 1.680 $, also blieben 15 $ beim Wechseln hängen. Die Yen
kosteten die anderen 8 $.

## Wann ist eine Tabelle besser als eine App?

Wenn sich eine Person ums Geld kümmert, höchstens ein paar Zahlungen am Tag hat und gern sieht, wie die Summen
aufgehen. Eine Tabelle gehört dir so, wie es keine App je wird. Du willst eine Spalte „bereut“? Dann leg sie an.

![Eine kleine Hundehütte hat einen Turm, einen Balkon, eine Wendeltreppe und eine Satellitenschüssel bekommen. Der Hund sitzt draußen, denn drinnen ist kein Platz mehr für einen Hund.](/shots/blog-sheet-dog-house.svg)

Weh tut es, sobald:

- ihr zu zweit hineinschreibt, einer nur eine Spalte sortiert und die Miete jetzt am Tag der Ramen fällig war;
- du an der Kasse denkst „trag ich heute Abend ein“ und am Sonntagabend vor einem Berg Kassenzettel sitzt;
- die Bank dir einen Auszug mit 200 Zeilen gibt und du die Importfunktion bist;
- eine dritte und eine vierte Währung jede Woche ihren Kurs wollen und du nebenbei auch noch Zentralbank bist.

Auch die Datei hat Wände: 15 Konten, 8 Währungen neben der Hauptwährung, 20 Kategorien und 1.000 Buchungen. Bei drei
Zahlungen am Tag reicht das etwa elf Monate.

Erkennst du dich in der Liste wieder: Pursekin merkt sich zu jeder Zahlung dieselben drei Dinge und
[findet den Kurs des Tages selbst](/de/features/multi-currency). Eine Umbuchung trägst du dort einmal ein, mit beiden
Beträgen.

Und wenn der Hund noch in die Hütte passt, behalt die Hütte.
