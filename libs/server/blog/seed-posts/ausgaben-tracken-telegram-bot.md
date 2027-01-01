---
slug: ausgaben-tracken-telegram-bot
language: de
translationOf: track-expenses-in-a-telegram-bot
title: "Kann ich meine Ausgaben mit einem Telegram-Bot tracken?"
seoTitle: "Ausgaben tracken per Telegram-Bot: welcher passt zu dir?"
description: "Ja: Ein Bot notiert einen Einkauf in Sekunden, taugt aber wenig zum Auswerten. Drei Arten im Vergleich, was du nie schicken solltest, und ein Weg ohne Bot."
tldr:
  - "Ein Telegram-Bot kann eine Sache gut: einen Einkauf notieren, bevor du ihn vergisst. Zum Auswerten, Korrigieren und Planen brauchst du eine Tabelle oder eine App."
  - "Welcher Bot passt? Für eine einfache Liste reicht ein privater Chat ohne Bot. Zum Basteln: ein eigener Bot mit eigener Tabelle. Für Kontostände und Berichte: der Bot einer Budget-App mit Export."
  - "Wer den Bot betreibt, kann alles lesen, was du ihm schickst. Schick nie Kartennummern, Passwörter oder Codes deiner Bank."
  - "Du kannst heute ohne Bot anfangen: eine Zeile pro Einkauf in einem privaten Chat, dazu zehn Minuten am Sonntag zum Zusammenrechnen."
topic: Fragen
intro: "Ein Bot hat den Kaffee notiert, bevor er kalt wird. Hier stehen die drei Arten, was jede davon mitliest, und eine ganze Woche in einem normalen Chat, ganz ohne Bot."
coverAlt: "Ein kleiner blauer Roboter sitzt auf einem hohen Hocker am Cafétisch und schreibt in einen Notizblock, daneben eine dampfende Tasse Kaffee, drei Münzen und ein Papierflieger."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T12:00:00Z
newsletter: false
devto: false
---

Ja, du kannst deine Ausgaben mit einem Telegram-Bot tracken, und für das schnelle Notieren ist er schwer zu schlagen: Der
Chat ist schon offen, und `2,90 Kaffee` tippst du schneller, als du die Kundenkarte findest. Alles danach kann er
schlecht. Einen Monat durchsehen, den letzten Dienstag berichtigen, den nächsten Monat planen: Dafür ist ein Chat der falsche Ort.

Such dir den Bot also danach aus, was hinter ihm steckt. Dort wohnt nämlich dein Haushaltsbuch. Der Bot selbst ist
nur ein Briefschlitz mit guten Manieren.

Das passt zu dir, wenn Telegram auf deinem Handy ohnehin jeden Tag offen ist. Wenn du es nur dafür installieren würdest, lass es
und nimm [den Weg ohne Bot](#geht-das-auch-ganz-ohne-bot) in dem Messenger, den du wirklich benutzt.

## Welche Art von Bot passt zu mir?

Es gibt drei, und von außen sehen sie gleich aus:

| Bot       | Dein Aufwand       | Daten liegen      | Wie raus?      |
| --------- | ------------------ | ----------------- | -------------- |
| Fertig    | Ein Tipp           | Beim Betreiber    | Falls möglich  |
| Eigener   | Ein Abend + Pflege | In deiner Tabelle | Schon bei dir  |
| Einer App | Anmelden, koppeln  | In der App        | Export der App |

![Eine Wand mit drei gleichen blauen Briefschlitzen. Hinter dem ersten steht ein fremder Schrank mit Vorhängeschloss, hinter dem zweiten ein Tisch mit leerem Kassenbuch und Ölkännchen, hinter dem dritten eine blaue Kommode mit sortierten Münzen.](/shots/blog-telegram-three-slots.svg)

**Ein fertiger, öffentlicher Bot** ist der schnellste Einstieg: suchen, auf Starten tippen, losschreiben. Finde aber vor dem Schreiben
heraus, wer auf der anderen Seite sitzt. [@ExpenseBot](https://t.me/ExpenseBot) etwa macht kein Geheimnis daraus: Seine Seite
verlinkt [den Code](https://github.com/muety/telegram-expense-bot), du kannst also nachsehen, was er speichert. Laut GitHub ist
dieser Code allerdings seit dem 17. Dezember 2024 archiviert und nur noch lesbar. Der Bot antwortet vielleicht noch
jahrelang. Es hat nur niemand versprochen, ans Telefon zu gehen.

**Ein eigener Bot, der in eine Tabelle schreibt,** ist etwas für Bastler, und die Daten gehören dir ab der ersten Zeile. Du
musst nicht bei null anfangen.
[Diese n8n-Vorlage](https://n8n.io/workflows/20277-track-telegram-expenses-with-data-tables-and-monthly-reports/)
schreibt Ausgaben in eine Tabelle in n8n, schickt auf `/report` den Monatsbericht und kennt sogar ein `/undo`.
[Diese hier für Google Sheets](https://github.com/R3D4NG3L/PersonalExpenseReport) läuft mit Apps Script und bittet dich, Blätter und
Spalten nicht umzubenennen. Also genau das, was du im März tun wirst.

Achte auf ein Detail: Manche Vorlagen reichen deine Nachricht an ein KI-Modell weiter, damit du frei schreiben kannst.
[Diese](https://n8n.io/workflows/6970-track-expenses-from-telegram-to-google-sheets-with-gpt-41-mini/) nutzt das von OpenAI.
Das ist bequem, und damit weiß noch eine Firma von deinem Kaffee.

**Der Bot einer Budget-App** ist der Seiteneingang zu etwas, das schon Konten, Kategorien und Diagramme hat. Du meldest dich
einmal an, koppelst den Chat, und die Ausgabe steht neben allen anderen. Das lohnt sich, wenn du die Auswertungen sowieso
willst. Wenn du nur eine Liste brauchst, sind das sehr viele Möbel.

Ich habe alle diese Seiten am 28. Dezember 2026 geöffnet und gelesen. Ausprobiert habe ich die Bots nicht.

## Wer liest mit, wenn ich einem Bot schreibe?

Wer ihn betreibt. Das ist keine Schwäche eines einzelnen Bots, so funktionieren sie alle.
[Telegrams FAQ für Entwickler](https://core.telegram.org/bots/faq) zählt auf, was ein Bot bekommt, und dazu gehören „alle Nachrichten
aus privaten Chats mit Nutzern“. In der [Datenschutzerklärung](https://telegram.org/privacy) steht außerdem, dass
Bots anderer Anbieter von Telegram unabhängig sind.

![Ein großer blauer Papagei mit Lesebrille beugt sich von seiner Stange zu einem Kassenbon auf dem Tisch. Daneben steckt eine Bankkarte, hastig weggeschlossen, in einer kleinen Geldkassette.](/shots/blog-telegram-parrot.svg)

Ende-zu-Ende-verschlüsselt ist der Chat auch nicht. Normale Chats liegen verschlüsselt auf den Servern von Telegram. Nur bei
[geheimen Chats](https://telegram.org/privacy) haben allein die beiden Gesprächspartner den Schlüssel. Ein Chat mit einem Bot ist also ein
Chat mit einem aufmerksamen Papagei: freundlich, schnell, und er merkt sich alles.

[Telegram rät](https://telegram.org/faq), jeden Bot wie einen Fremden zu behandeln. Fürs Haushaltsbuch heißt das für mich:

- **Darf rein:** ein Betrag, ein, zwei Wörter, eine Kategorie. „31,70 Supermarkt“ verrät wenig über dich. Ein ganzes Jahr davon
  verrät schon mehr.
- **Niemals:** Kartennummern oder deine IBAN, Passwörter, Screenshots aus der Banking-App oder weitergeleitete Nachrichten deiner Bank. In
  denen steckt gern mal eine TAN oder dein Kontostand.

Und vor dem ersten Einkauf vier Fragen:

1. **Wer betreibt ihn?** Such nach einem Namen, einer Website, einer Datenschutzerklärung. Keine Antwort ist auch eine Antwort.
2. **Bekomme ich alles wieder heraus?** Such den Export und probiere ihn in der ersten Woche aus. Da hast du erst neun
   Zeilen zu verlieren.
3. **Kann ich alles löschen lassen?** Laut Telegram braucht jeder Bot eine Datenschutzerklärung, und der Entwickler muss deine Daten auf
   Wunsch löschen, außer was er nach dem Gesetz behalten darf, etwa Belege für die Steuer. Hat er keine eigene, gilt [die Standardfassung](https://telegram.org/privacy-tpa), nach der du auch eine Kopie
   verlangen kannst.
4. **Was, wenn er aufhört?** Hobby-Bots leben so lange wie das Hobby. Liegt die einzige Kopie dort, ist dein 2026 mit weg.

## Geht das auch ganz ohne Bot?

Ja, und damit würde ich anfangen. Telegram hat dafür [„Gespeichertes“](https://telegram.org/faq), einen Chat mit dir
selbst. Führt ihr das Haushaltsbuch zu zweit, nehmt euren gemeinsamen Chat. Ein Bot liest dort nicht mit, ein normaler
Chat in der Cloud ist es trotzdem. Die Liste unter „Niemals“ gilt also weiter.

Eine Nachricht pro Einkauf, immer in derselben Reihenfolge:

```
Betrag Was, Kategorie
```

Das Datum setzt Telegram. Eine Rückgabe bekommt ein Minus. Fällt dir der Bus vom Dienstag erst am Mittwoch ein, schreib den Tag
davor: `Di 3,20 Bus, Fahrt`. So sieht eine ganze Woche aus:

| Tag | Nachricht                 |
| --- | ------------------------- |
| Mo  | 31,70 Supermarkt, Essen   |
| Mo  | 2,90 Kaffee, Ausgehen     |
| Di  | 3,20 Bus, Fahrt           |
| Mi  | 11,50 Mittag, Ausgehen    |
| Do  | 8,95 Apotheke, Gesundheit |
| Do  | 19,99 Lampe, Wohnung      |
| Fr  | 44,00 Pizza, Ausgehen     |
| Sa  | 47,35 Supermarkt, Essen   |
| Sa  | -19,99 Lampe, Wohnung     |

Im Laden sah die Lampe besser aus.

Am Sonntag stellst du einen Wecker auf zehn Minuten und überträgst die Zeilen in eine Tabelle mit vier Spalten: Datum, Betrag, Was,
Kategorie. Die Überschriften stehen in Zeile 1. `=SUMMEWENN(D:D;"Essen";B:B)` rechnet dann eine Kategorie zusammen:

| Kategorie  |        Summe |
| ---------- | -----------: |
| Essen      |      79,05 € |
| Ausgehen   |      58,40 € |
| Fahrt      |       3,20 € |
| Gesundheit |       8,95 € |
| Wohnung    |       0,00 € |
| **Woche**  | **149,60 €** |

![Ein Küchentisch am Sonntag: eine große blaue Eieruhr, ein Croissant, eine Tasse und ein offenes Heft. Sieben kleine Papierflieger stehen Schlange, um eingetragen zu werden.](/shots/blog-telegram-sunday-egg-timer.svg)

Diese zehn Minuten sind der nützliche Teil. Beim Tippen von „2,90 Kaffee“ lernt niemand etwas. Das kommt am Sonntag, wenn
Ausgehen 58,40 € ergibt und drei Viertel davon eine einzige Pizzarunde waren.

Dafür taugt jede Tabelle. Zahlst du in mehreren Währungen, stecken in
[dieser Vorlage](/de/blog/haushaltsbuch-excel-vorlage-mehrere-waehrungen) schon die Formeln. Und willst du den Chat selbst auf der
Festplatte haben: [Telegram Desktop kann ihn exportieren](https://telegram.org/blog/export-and-more).

Nach einem Monat weißt du, woran du bist. Der Chat ist voll, die Tabelle leer? Dann ist ein Bot, der die Tabelle füllt, einen
Abend wert. Beide leer? Dann rettet dich kein Bot, und das hast du immerhin gratis erfahren.

## Was macht der Bot einer Budget-App, und was nicht?

Ich baue selbst einen, deshalb kann ich genau sein, auch beim langweiligen Teil. Schick
[dem Bot von Pursekin](/de/features/telegram-bot) `/expense 12.50`, und die Ausgabe ist gespeichert, mit dem Konto und der Kategorie vom letzten
Mal. `/income` macht dasselbe mit Einnahmen, `/transfer` bucht Geld zwischen deinen Konten um. `/balance` zeigt, was du hast,
`/month` den Monat bis heute mit den fünf größten Kategorien. Die Benachrichtigungen der App kommen im selben Chat an.

![Ein kleiner blauer Roboter nimmt am Schalter eine einzelne Münze an. Ein ellenlanger Kassenbon, ein altes Mikrofon und eine Sofortbildkamera warten höflich hinter einer Absperrkordel.](/shots/blog-telegram-robot-coins-only.svg)

Und die andere Hälfte: Freien Text versteht er nicht, mit „Kaffee mit Tom, 2,90“ kommst du also nicht weit. Fotos von Kassenbons und
Sprachnachrichten ignoriert er. Eine Notiz oder ein anderes Datum nimmt er nicht an: Was du schickst, war heute, den Rest änderst du in
der App. In Gruppen spricht er gar nicht über Geld, denn deine Cousins brauchen deinen Kontostand nicht.

Wenn dir jetzt die Fotos fehlen, nimm einen Bot, der sie liest. Schau nur zweimal hin, wo sie landen.

## Wann ist ein Bot das falsche Werkzeug?

Sobald du mehr willst, als eine Zeile aufzuschreiben. Drei Anzeichen:

- **Du zahlst jeden Tag viele Kleinigkeiten.** Läuft das meiste über die Karte, hat deine Bank die Liste längst getippt. Importiere den
  Kontoauszug in eine App oder eine Tabelle und nimm den Chat nur noch für
  [Bargeld](/de/blog/haushaltsbuch-bargeld-abheben). Das schreibt keine Bank für dich auf.
- **Du willst Auswertungen.** Ein Chat zeigt dir die letzten zehn Nachrichten ganz wunderbar. Ob dieser Oktober schlimmer war als
  der letzte, dazu hat er keine Meinung.
- **Ihr korrigiert euch gegenseitig.** In Telegram bearbeitest du deine eigenen Nachrichten. Der Tippfehler des anderen bleibt stehen, bis
  der andere dazu kommt. Dafür braucht ihr eine gemeinsame Tabelle oder App, in der beide jede Zeile ändern können.

![Eine Badewanne, bis zum Rand voll mit Münzen und Kassenbons. Daneben liegt ein Teelöffel mit einer einzigen Münze auf einem winzigen Tässchen, und das große blaue Ablassventil bleibt unbenutzt.](/shots/blog-telegram-teaspoon-bath.svg)

Einen ganzen Kontoauszug Zeile für Zeile in den Chat zu tippen ist, als würdest du die Badewanne mit dem Teelöffel leeren. Es
klappt, und man wird deine Geduld bewundern. Es gibt aber auch einen Stöpsel.
