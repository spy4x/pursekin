---
slug: haushaltsbuch-selbst-hosten
language: de
title: "Haushaltsbuch selbst hosten: Apps, Kosten, Anleitung"
seoTitle: "Haushaltsbuch selbst hosten: Apps, Kosten, Anleitung"
description: "Haushaltsbuch selbst hosten, ohne Abo: welche App zu wem passt, was Strom oder Server im Monat kosten und wie du sie mit Docker einrichtest."
tldr:
  - "Zu Hause kostet ein kleiner Rechner 1 bis 2,50 € Strom im Monat. Ein gemieteter Server mit 4 GB liegt samt Domain bei knapp 10 €."
  - "Allein: Actual Budget. Regeln und lange Archive: Firefly III. Ein Haushalt mit mehreren Logins: Pursekin, das ich entwickle."
  - "Pursekin ruft keine Bank ab. Du importierst Kontoauszüge als Datei, und es will einen Ubuntu-Server mit eigener Domain."
  - "Ohne Abo geht es auch ohne Server: finanzblick ist kostenlos, und Actual Budget läuft als Programm auf deinem Rechner."
topic: Fragen
intro: "Welche App du nimmst, was der Betrieb im Monat kostet und wie du ein Haushaltsbuch auf deinen eigenen Server bringst. Samt der Stellen, an denen es klemmt, auch bei meiner App."
cover: covers/haushaltsbuch-selbst-hosten.svg
coverAlt: "Ein kleiner Server wächst wie eine Zimmerpflanze aus einem Blumentopf. Statt einer Blüte trägt er ein aufgeschlagenes Haushaltsbuch, daneben steht eine Gießkanne."
author: Anton Shubin
authorUrl: https://antonshubin.com/about
publishAt: 2026-12-28T04:07:11Z
newsletter: false
devto: false
---

Um dein Haushaltsbuch selbst zu hosten, brauchst du einen kleinen Rechner, der immer läuft, oder
einen gemieteten Server, dazu Docker und beim ersten Mal einen Abend Zeit. Zu Hause zahlst du 1 bis
2,50 € Strom im Monat, gemietet knapp 10 €. Führst du es allein, nimm Actual Budget. Willst du
Buchungen nach Regeln sortieren und jahrelang archivieren, nimm Firefly III. Sollen mehrere Leute
mit eigenem Login ins selbe Haushaltsbuch, nimm Pursekin.

Pursekin ist von mir, also lies den letzten Satz mit einer hochgezogenen Augenbraue. Zwei Dinge
vorweg: Es ruft deine Bank nicht ab, und es ist von den dreien am meisten Arbeit. Preise und
Angaben sind vom 28. Dezember 2026 und verlinkt. Stimmt etwas nicht,
[öffne ein Issue](https://github.com/spy4x/pursekin/issues), und ich korrigiere es.

## Lohnt es sich, ein Haushaltsbuch selbst zu hosten?

Wenn du dabei vor allem Geld sparen willst: selten. Du kündigst ein Abo und stellst dich selbst als
Hausmeister ein, unbezahlt und mit Rufbereitschaft.

Es lohnt sich, wenn deine Buchungen niemanden etwas angehen sollen, wenn du nicht umziehen willst,
sobald ein Anbieter die Preise dreht, oder wenn dir so etwas Spaß macht. Ein Server ist wie eine
Zimmerpflanze. Er will nicht viel, aber regelmäßig, und wenn du ihn vergisst, merkst du es erst, wenn
er braun wird.

## Was brauche ich dafür?

Für **Actual Budget** und **Firefly III** reicht ein kleiner Rechner mit Docker. Beide
veröffentlichen ihre Docker-Images für normale PCs (amd64) und für ARM
([Actual][a-hub], [Firefly III][ff-hub]), also auch für den Raspberry Pi mit 64-Bit-System, der bei
dir in der Schublade liegt. Neben den Batterien, die vielleicht noch gehen.

![Eine offene Küchenschublade. Zwischen Batterien, Schlüsseln und einem Kabel schläft eine kleine Computerplatine unter einer blauen Decke.](/shots/blog-schublade-platine.svg)

**Pursekin** will mehr:

- Einen Ubuntu-Server mit SSH-Zugang als root. Getestet ist die Anleitung mit
  [2 CPU-Kernen und 4 GB Arbeitsspeicher](/de/docs/self-host). Ob weniger reicht, weiß ich nicht.
- Einen x86-Prozessor. Die [fertigen Images][pk-hub] gibt es nur für amd64. Auf ARM habe ich die
  Installation nicht getestet, lass den Pi also weiterschlafen.
- Eine Domain, deren DNS-Einträge du ändern kannst.
- Ein SMTP-Konto bei einem Mailanbieter. Neue Nutzer bekommen einen Code per E-Mail, ohne Mail
  kommt niemand hinein, du auch nicht.
- Auf deinem eigenen Computer git, rsync und [Deno](https://deno.com). Von dort aus wird
  installiert.

## Welche Haushaltsbuch-Apps kann ich selbst hosten?

**Actual Budget** arbeitet nach der Umschlagmethode: Jeder Euro bekommt eine Aufgabe, bevor du ihn
ausgibst. Es läuft genügsam vor sich hin, rechnet aber nur in einer Währung, und für einen zweiten
Login brauchst du einen [OpenID-Dienst][a-multi] dazu.

**Firefly III** ist ein Kassenbuch für Leute, die Regeln mögen: Buchung kommt an, Regel greift,
Kategorie sitzt. [Jeder Login führt eigene Bücher][ff-faq], ein gemeinsames Haushaltsbuch ist also
umständlich.

**Pursekin** ist für den ganzen Haushalt gedacht. Jeder hat einen eigenen Login, alle sehen dieselben
Konten und Budgets, auch in mehreren Währungen. Dafür ist es das jüngste der drei, und dahinter
steht ein einziger Entwickler, der gerade diesen Artikel schreibt, statt Fehler zu beheben.

Als Haustiere: Actual ist die Katze und kommt allein zurecht. Firefly III ist der Papagei, der jede
Regel auswendig kann. Pursekin ist der Hund. Er freut sich über die ganze Familie, und jemand muss
mit ihm raus.

![Eine Katze sitzt neben sauber aufgereihten Umschlägen. Ein blauer Papagei hält eine lange Papierrolle im Schnabel. Ein großer Hund wartet mit der Leine im Maul hinter vier Näpfen.](/shots/blog-drei-haustiere.svg)

Mehr Details stehen im Vergleich
[Firefly III vs. Actual Budget vs. Sure](/de/alternatives/firefly-iii-vs-actual-budget-vs-sure).

### Und wie kommen die Umsätze hinein?

Pursekin liest [Kontoauszüge als Datei](/de/features/import): CSV, CAMT.053, MT940, OFX, QFX und QIF.
Es überspringt Buchungen, die es schon kennt. Mit PDF und mit CAMT.052, der Umsatzliste im Lauf des
Tages, kann es nichts anfangen.

Willst du, dass eine App dein Konto selbst abruft, ist Pursekin die falsche. Was Hibiscus, Actual
und Firefly III da können, steht unter
[Finanzguru-Alternativen mit Open Source](/de/blog/finanzguru-alternative-open-source).

## Was kostet das im Monat?

Haushalte zahlen 2026 im Schnitt [37,3 Cent pro Kilowattstunde][bdew], Grundpreis eingerechnet. Ein
Gerät mit 1 Watt Dauerverbrauch kostet damit rund 27 Cent im Monat.

| Posten                 | Raspberry Pi 5             | Mini-PC mit Intel N100     | Gemieteter Server                  |
| ---------------------- | -------------------------- | -------------------------- | ---------------------------------- |
| Passt für              | Actual Budget, Firefly III | Actual Budget, Firefly III | alle drei                          |
| Verbrauch im Leerlauf  | [etwa 3,6 W][pi-watt]      | [etwa 9 W][mini-watt]      | entfällt                           |
| Strom oder Miete       | 0,98 €                     | 2,45 €                     | [9,50 €][netcup] für 2 Kerne, 4 GB |
| Domain                 | 0,00 € mit VPN             | 0,00 € mit VPN             | 0,36 € für [eine .de-Domain][inwx] |
| Speicher für Backups   | 0,00 € [bis 10 GB][b2]     | 0,00 € [bis 10 GB][b2]     | 0,00 € [bis 10 GB][b2]             |
| **Zusammen pro Monat** | **0,98 €**                 | **2,45 €**                 | **9,86 €**                         |
| **Zusammen pro Jahr**  | **11,76 €**                | **29,40 €**                | **118,32 €**                       |

Der Kauf des Geräts kommt dazu, falls deine Schublade leer ist. Der Mini-PC ist vorsichtig
gerechnet, einzelne Geräte brauchen 6 Watt oder über 12. Beim Server habe ich den Preis ohne
Mindestlaufzeit genommen, mit zwölf Monaten Vertrag sind es 8,26 €. Bei der Domain zählt die
Verlängerung, 3,60 € im Jahr plus Mehrwertsteuer. Das kleinere Modell bei Hetzner, auf dem
unsere Anleitung getestet ist, kostet [7,13 €][hetzner], stand am 28. Dezember aber auf „nicht
verfügbar“.

Der Strom ist also fast egal. Teuer bist du.

![Eine Balkenwaage. Links schwebt ein kleiner Stromstecker, rechts drückt ein dicker Wecker die Schale auf den Tisch.](/shots/blog-waage-stecker.svg)

Die Installation von Pursekin dauerte gemessen [15 Minuten](/de/docs/self-host), von der Bestellung
des Servers bis zum angemeldeten Haushalt. Das schafft man, wenn man die Schritte kennt. Für das erste
Mal rechne ich eher mit einem Abend, danach mit einem Update im Monat. Die Version, die ich für
dich betreibe, kostet [40 $ im Jahr pro Haushalt](/de/pricing) und damit weniger als der gemietete
Server. Lohnen tut sich der eigene Server, wenn du ihn willst oder ohnehin schon einen hast.

## Welche Haushaltsbuch-Apps gibt es ohne Abo?

Für ein Haushaltsbuch ohne Abo brauchst du nicht zwingend einen Server:

- **finanzblick** von Buhl ist [kostenlos, ohne Abo und ohne In-App-Käufe][fb], und es verbindet
  sich mit deinen Bankkonten. Die Daten liegen dafür auf den Servern von Buhl.
- **WISO Haushaltsbuch** kostet [19,99 €][wiso] und ist [ein Einmalkauf][heise] für Windows. Die Daten
  bleiben verschlüsselt auf deinem Rechner, die Lizenz gilt für einen Arbeitsplatz.
- **Actual Budget** gibt es kostenlos als [Programm für Windows, Mac und Linux][a-inst]. Einen Server
  brauchst du erst, wenn du auf mehreren Geräten arbeiten willst.
- **Selbst gehostet** sind Actual, Firefly III und Pursekin kostenlos und Open Source. In Pursekin
  fehlt dann keine Funktion, und es gibt keine Obergrenzen.

## Wie installiere ich Actual Budget mit Docker?

Mit einem Befehl. Er stammt aus [der Anleitung von Actual][a-docker], du ersetzt nur den Pfad. Ich
habe `127.0.0.1:` vor den Port gesetzt, damit zuerst nur der Server selbst Actual erreicht: Docker
öffnet Ports an der Firewall `ufw` vorbei, und bei einem frischen Actual legt der erste Besucher das
Passwort fest.

```sh
docker run --pull=always --restart=unless-stopped -d \
  -p 127.0.0.1:5006:5006 \
  -v YOUR/PATH/TO/DATA:/data --name my_actual_budget \
  actualbudget/actual-server:latest
```

Danach läuft Actual auf Port 5006 dieses Geräts. Für alle anderen will es [HTTPS][a-https], das
bekommst du weiter unten zusammen mit dem Zugriff von unterwegs. Firefly III braucht zwei Konfigurationsdateien
und eine Datenbank dazu, das zeigt [die Anleitung für Docker Compose][ff-docker].

## Wie installiere ich Pursekin?

Das ist der kurze Weg mit den echten Befehlen. Jede Einstellung erklärt die
[Installationsanleitung](/de/docs/self-host), auf Englisch. Ersetze überall `money.example.com` und
`192.0.2.10` durch deine Domain und die Adresse deines Servers.

**1. Server vorbereiten.** Du brauchst einen Nutzer `deploy`, Docker mit Compose, rsync, unzip und
Deno. Offen sind nur die Ports 22, 80 und 443. Die Befehle dafür stehen unter
[Deploy to a server][pk-deploy]. Lass deine root-Sitzung offen, bis die Firewall läuft, denn
`deploy` hat kein `sudo`.

**2. Domain eintragen.** Lege einen `A`-Eintrag auf die Adresse des Servers an und prüfe ihn:

```sh
dig +short money.example.com
```

**3. Pursekin holen.** Ab hier arbeitest du auf deinem eigenen Computer. Nimm statt `v0.3.1` die
Version, die der zweite Befehl ganz oben zeigt:

```sh
git clone https://github.com/spy4x/pursekin.git && cd pursekin
git tag --sort=-v:refname
git switch --detach v0.3.1
```

**4. Einstellungen schreiben.** Kopiere die Vorlage, setze `ENV=prod`, `PROXY_HTTPS_HOST_PORT=443` und
`PROXY_HTTP_HOST_PORT=80` und trage Domain, Server, Zielordner (`PATH_ON_SERVER=pursekin`),
Mailzugang und eigene Geheimnisse ein. Die übrigen Werte stehen in der Installationsanleitung:

```sh
cp infra/envs/.env.example infra/envs/.env.prod
```

Hat dein Server nur zwei Kerne, setze dort auch `SPA_CPU_LIMIT=1`. Vergisst du ein Geheimnis,
bricht die Installation ab und nennt dir den Namen. Lege eine Kopie der Datei in deinen
Passwortmanager.

**5. Installieren.** Der erste Lauf baut die Images auf dem Server und dauert etwa 3 Minuten:

```sh
ssh deploy@192.0.2.10 mkdir -p pursekin
deno task deploy
```

![Ein kleiner Server mit Bauhelm steht auf einer winzigen Baustelle samt Kran. Davor dampft eine Kaffeetasse, die größer ist als die ganze Baustelle.](/shots/blog-kaffee-baustelle.svg)

**6. HTTPS starten.** Das machst du einmal pro Server:

```sh
ssh deploy@192.0.2.10
cd pursekin && deno task proxy:start
```

**7. Prüfen.** Die Antwort muss `"status":"ok"` und `200` enthalten:

```sh
curl -sS -w '\n%{http_code}\n' https://money.example.com/api/health
```

**8. Konten anlegen und die Tür schließen.** Bis dahin kann sich jeder registrieren, der die
Adresse kennt. Lege also gleich dein Konto und eure Gruppe an und lade die anderen ein. Sind alle
drin, setze `SIGN_UP=invite` in `infra/envs/.env.prod` und starte noch einmal `deno task deploy`.

Eine App aus dem Store gibt es nicht. Du öffnest die Seite auf dem Handy und
legst sie auf den Startbildschirm.

## Wie komme ich von unterwegs an mein Haushaltsbuch?

Bei Actual oder Firefly III zu Hause: über ein VPN. Der Router bleibt zu, und nur deine eigenen
Geräte kommen ins Heimnetz. [Tailscale][ts] ist dafür kostenlos bis sechs Nutzer. Läuft es auf dem
Rechner und auf deinem Handy, gibt ein Befehl Actual für deine Geräte frei,
[samt HTTPS][ts-serve]:

```sh
tailscale serve 5006
```

Er läuft im Vordergrund und zeigt dir die Adresse. Ein VPN ist die Katzenklappe in einer
verriegelten Haustür: Hinein kommt nur die eigene Katze.

![Eine schwere blaue Haustür mit drei Riegeln, Kette und Vorhängeschloss. Unten spaziert eine Katze mit Schlüsselanhänger durch die Katzenklappe.](/shots/blog-katzenklappe.svg)

Pursekin ist anders gebaut: Der Server steht offen im Internet, und du meldest dich an. Er holt sein
Zertifikat bei Let's Encrypt, und diese Prüfung läuft [nur über Port 80][le]. Deshalb rate ich zum
gemieteten Server. Der hat eine öffentliche Adresse, und an deinem Router änderst du nichts.

Pursekin hinter einem Tunnel oder nur im VPN beschreibt unsere Anleitung nicht. Du müsstest dich
selbst um das Zertifikat kümmern. Gibt der Tunnel die Adressen der Besucher nicht weiter, zählt Pursekin
außerdem [alle Besucher als einen][pk-tunnel]. Vertippt sich ein Fremder oft genug, wartest du auf
einem neuen Gerät mit.

## Wie sichere ich mein Haushaltsbuch?

Bei Pursekin landet alle 24 Stunden eine verschlüsselte Sicherung in einem S3-Speicher deiner
Wahl. Nimm dafür einen anderen Anbieter als für den Server. Dann trägst du `backup` bei
`COMPOSE_PROFILES` und vier Werte ein, wie es
[die Anleitung für Backups](/de/docs/backups) zeigt, ebenfalls auf Englisch.
Nach dem nächsten `deno task deploy` siehst du auf dem Server, was angekommen ist:

```sh
deno task compose run --rm backup restic snapshots
```

Zwei Dinge fehlen in jeder Sicherung: das Passwort der Sicherung und die Datei `.env.prod`. Beide
gehören in deinen Passwortmanager. Sonst liegt der Schlüssel zum Tresor sehr sicher, nämlich im
Tresor.

![Ein verschlossener Tresor mit Sichtfenster. Drinnen hängt der einzige Schlüssel am Haken, davor steht ein leeres Schlüsselbrett.](/shots/blog-tresor-schluessel.svg)

Übe das Zurückspielen einmal, solange nichts brennt. Der Test läuft in einer zweiten Datenbank,
deine echten Buchungen bleiben unberührt. Für `<db>` setzt du den Wert von `DB_NAME` ein:

```sh
deno task compose exec db psql -d postgres -c 'CREATE DATABASE "<db>_restore_test"'
deno task compose run --rm backup restore
deno task compose run --rm -e PGDATABASE=<db>_restore_test backup restore <snapshot id>
deno task compose exec db psql -d <db>_restore_test -c '\dt'
```

Der zweite Befehl listet die Sicherungen auf, aus der Liste nimmst du die `<snapshot id>`. Der letzte
Befehl zeigt, welche Tabellen in der Testdatenbank angekommen sind. Vergleiche auch ein paar
Buchungen und Summen mit dem Original. Hochgeladene Dateien liegen getrennt. Prüfe sie in einer
Testumgebung mit der [Anleitung zum Dateispeicher](https://github.com/spy4x/pursekin/blob/main/docs/restore.md#the-file-store).
Öffne dort eine wiederhergestellte Datei. Zum Schluss löschst du die Testdatenbank:

```sh
deno task compose exec db psql -d postgres -c 'DROP DATABASE "<db>_restore_test"'
```

Bei Actual liegt alles in dem Ordner, den du oben als Pfad eingetragen hast. Sichere ihn an einen Ort
außerhalb des Hauses.

## Wie oft muss ich updaten?

Bei Pursekin etwa einmal im Monat, bei einer Sicherheitslücke sofort. Lies zuerst
[die Änderungen](/de/changelog) und mach auf dem Server eine frische Sicherung:

```sh
deno task compose run --rm backup once
```

Danach holst du auf deinem Computer die neue Version. Hier steht `v0.2.0` für die neue und `v0.1.0`
für deine alte:

```sh
git fetch --tags
git switch --detach v0.2.0
git diff v0.1.0 v0.2.0 -- infra/envs/.env.example
deno task deploy
```

Der dritte Befehl zeigt dir neue Einstellungen, die in deine Datei gehören. Die Sicherung ist
Pflicht, denn ein Update ändert auch die Datenbank. Die alte Version allein macht das nicht
rückgängig.

## Was geht dabei schief?

Diese Stellen sind dokumentiert, du bist also in guter Gesellschaft:

- **`404 page not found` nach der Installation.** Bis zu einer Minute lang ist das normal. Atme durch
  und frag noch einmal.
- **Der Browser warnt vor dem Zertifikat.** Meist zeigt die Domain noch woandershin. Verbessere erst
  den Eintrag, dann starte neu: Let's Encrypt erlaubt
  [fünf Fehlversuche pro Stunde][pk-cert], danach heißt es warten.
- **Die Vorlage verlangt zu viele CPU-Kerne.** `SPA_CPU_LIMIT` steht auf `4` und scheitert auf einem
  Server mit zwei. Setze `1`.
- **Niemand kann sich registrieren.** Dann fehlen meist die Werte für den Mailversand.
- **Eingeladene bleiben draußen.** In Versionen vor v0.3.0 vom 20. Dezember 2026 wies
  `SIGN_UP=invite` [auch Leute mit Einladung ab][invite]. Das war mein Fehler. Hast du noch so eine
  Version, mach das Update.

![Der Eingang eines Clubs mit Absperrseil. Davor wartet ein Umschlag mit Fliege, aus dem eine Einladung ragt. Die Bulldogge an der Tür bleibt sitzen.](/shots/blog-tuersteher-einladung.svg)

Ich hatte also einen Club gebaut, in den man mit Einladung nicht hineinkam. Exklusiver ging es
kaum.

## Wer sollte es lieber lassen?

- **Wenn du noch nie eine Kommandozeile offen hattest**, fang mit einem Projekt an, an dem kein Geld
  hängt. Actual Budget als Programm auf dem Rechner ist bis dahin ein gutes Haushaltsbuch.
- **Wenn deine Konten sich selbst abrufen sollen**, nimm finanzblick oder eine der Apps aus dem
  [Vergleich mit Finanzguru](/de/blog/finanzguru-alternative-open-source).
- **Wenn nur du weißt, wie der Server läuft**, aber alle davon abhängen, schreib die Zugänge auf und
  erklär sie jemandem. Vor dem Urlaub, nicht am Telefon vom Strand aus.
- **Wenn du Updates monatelang aufschiebst**, lass den Server weg. Ein vergessener Server im
  Internet ist schlimmer als gar keiner.

Und dann gibt es noch das Haushaltsbuch aus Papier. Es braucht keinen Strom, kein Docker und genau
ein Update im Jahr, am 1. Januar. Nur die Datensicherung per Kopierer ist mühsam.

![Ein altes Haushaltsbuch mit Stoffeinband. Aus dem Rücken führt ein Kabel zu einem Stecker, der neben der Steckdose liegt. Das Lämpchen auf dem Einband leuchtet trotzdem.](/shots/blog-papierbuch-steckdose.svg)

[a-hub]: https://hub.docker.com/r/actualbudget/actual-server/tags
[a-docker]: https://actualbudget.org/docs/install/docker/
[a-https]: https://actualbudget.org/docs/config/https
[a-inst]: https://actualbudget.org/docs/install/
[a-multi]: https://actualbudget.org/docs/config/multi-user/
[ff-hub]: https://hub.docker.com/r/fireflyiii/core/tags
[ff-docker]: https://github.com/firefly-iii/docs/blob/main/docs/docs/how-to/firefly-iii/installation/docker.md
[ff-faq]: https://github.com/firefly-iii/docs/blob/main/docs/docs/references/faq/firefly-iii/general.md
[pk-hub]: https://hub.docker.com/r/antonshubin/pursekin-api/tags
[pk-deploy]: https://github.com/spy4x/pursekin/blob/main/docs/deploy.md#the-server
[pk-cert]: https://github.com/spy4x/pursekin/blob/main/docs/certificates.md
[pk-tunnel]: https://github.com/spy4x/pursekin/blob/main/docs/several-projects.md
[invite]: https://github.com/spy4x/seed/issues/913
[bdew]: https://www.bdew.de/media/documents/BDEW_Strompreisanalyse_102026_1.pdf
[pi-watt]: https://raspberry.tips/en/raspberrypi-tutorials/raspberry-pi-power-consumption-update-2026-all-models-compared
[mini-watt]: https://raspberry.tips/raspberrypi-tutorials/mini-pc-vergleich-n100-n150-n350
[netcup]: https://www.netcup.com/de/server/vps
[hetzner]: https://www.hetzner.com/de/cloud/cost-optimized/
[inwx]: https://www.inwx.de/de/domain/pricelist
[b2]: https://www.backblaze.com/cloud-storage/pricing
[fb]: https://www.buhl.de/finanzblick/haushaltsbuch/
[wiso]: https://www.buhl.de/software/wiso-haushaltsbuch/
[heise]: https://www.heise.de/download/specials/Kostenlos-kostenpflichtig-Haushaltsbuch-Apps-im-Vergleich-6212910
[ts]: https://tailscale.com/pricing
[ts-serve]: https://tailscale.com/docs/features/tailscale-serve
[le]: https://letsencrypt.org/docs/challenge-types/
