import type { Catalog } from "@spy4x/platform/universal/i18n"

export default {
  "AppShell.attachFiles": "Dateien an diese Notiz anhängen",
  "AppShell.copyNoteLink": "Link zu dieser Notiz kopieren",
  "AppShell.deleteGroup": "Diese Gruppe löschen",
  "AppShell.deleteNote": "Diese Notiz löschen",
  "AppShell.deleteTag": "Diesen Tag löschen",
  "AppShell.duplicateNote": "Diese Notiz duplizieren",
  "AppShell.exportGroup": "Diese Gruppe als JSON exportieren",
  "AppShell.exportGroupSpreadsheets": "Diese Gruppe als Tabellen exportieren",
  "AppShell.leaveGroup": "Diese Gruppe verlassen",
  "AppShell.moveNote": "Diese Notiz in eine andere Gruppe verschieben",
  "AppShell.transferGroup": "Inhaberschaft dieser Gruppe übertragen",
  "AttachmentMessages.load": "Die Dateien konnten nicht geladen werden",
  "AttachmentMessages.type":
    "{name} kann nicht angehängt werden. Erlaubt sind nur Bilder (JPEG, PNG, WebP, GIF) und PDF-Dateien.",
  "AttachmentMessages.size": "{name} ist {size} groß. Eine Datei darf höchstens {max} groß sein.",
  "AttachmentMessages.noteFull": {
    "one": "Eine Notiz kann höchstens {count} Datei haben. {name} wurde nicht angehängt.",
    "other": "Eine Notiz kann höchstens {count} Dateien haben. {name} wurde nicht angehängt.",
  },
  "AttachmentMessages.pending":
    "{name} wurde nicht angehängt: Warte, bis die laufenden Uploads fertig sind, und versuche es dann noch einmal.",
  "AttachmentMessages.budget":
    "{name} wurde nicht angehängt: Du hast dein stündliches Upload-Limit erreicht. Versuche es später noch einmal.",
  "AttachmentMessages.uploadFailed": "Hochladen fehlgeschlagen.",
  "AttachmentMessages.overflow": {
    "one":
      "Eine Notiz kann höchstens {max} Dateien haben. {count} Datei wurde nicht angehängt: {names}.",
    "other":
      "Eine Notiz kann höchstens {max} Dateien haben. {count} Dateien wurden nicht angehängt: {names}.",
  },
  "AttachmentMessages.notReallyPdf":
    "{name} ist in Wahrheit keine PDF-Datei und wurde deshalb nicht angehängt.",
  "AttachmentMessages.notReallyJpeg":
    "{name} ist in Wahrheit kein JPEG-Bild und wurde deshalb nicht angehängt.",
  "AttachmentMessages.notReallyPng":
    "{name} ist in Wahrheit kein PNG-Bild und wurde deshalb nicht angehängt.",
  "AttachmentMessages.notReallyWebp":
    "{name} ist in Wahrheit kein WebP-Bild und wurde deshalb nicht angehängt.",
  "AttachmentMessages.notReallyGif":
    "{name} ist in Wahrheit kein GIF-Bild und wurde deshalb nicht angehängt.",
  "AttachmentMessages.remove":
    "{name} konnte nicht entfernt werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "AttachmentMessages.linkExpired": "Dieser Link ist abgelaufen. Versuche es noch einmal.",
  "BlogComment.title": "Kommentar schreiben",
  "BlogComment.loading": "Beitrag wird geladen …",
  "BlogComment.loadFailed":
    "Der Beitrag konnte nicht geladen werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "BlogComment.retry": "Erneut versuchen",
  "BlogComment.limited": "Zu viele Anfragen. Warte einen Moment und versuche es erneut.",
  "BlogComment.blog": "Zum Blog",
  "BlogComment.copyDraft":
    "Kopiere deinen Kommentar, bevor du die Seite verlässt. Füge dann deinem Konto eine Anmeldemethode hinzu.",
  "BlogComment.gone": "Diesen Beitrag gibt es nicht mehr.",
  "BlogComment.field": "Dein Kommentar",
  "BlogComment.hint": "Ein Mensch liest jeden Kommentar, bevor er erscheint.",
  "BlogComment.send": "Senden",
  "BlogComment.sending": "Wird gesendet …",
  "BlogComment.back": "Zurück zum Beitrag",
  "BlogComment.sentTitle": "Dein Kommentar wartet auf Freigabe",
  "BlogComment.sentText": "Er erscheint unter dem Beitrag, sobald er freigegeben ist.",
  "BlogComment.tooMany": {
    "one":
      "Du hast in kurzer Zeit mehrere Kommentare gesendet. Versuche es in {count} Minute noch einmal.",
    "other":
      "Du hast in kurzer Zeit mehrere Kommentare gesendet. Versuche es in {count} Minuten noch einmal.",
  },
  "BlogComment.offlineTitle": "Du bist offline",
  "BlogComment.offline":
    "Zum Senden eines Kommentars brauchst du eine Verbindung. Dein Text bleibt hier, bis du wieder online bist.",
  "BlogComment.discardTitle": "Kommentar verwerfen?",
  "BlogComment.discardMessage": "Du hast ihn noch nicht gesendet.",
  "BlogComment.discardLeave": "Kommentar verwerfen",
  "BlogComment.discardStay": "Weiterschreiben",
  "Frame.overview": "Übersicht",
  "Frame.notes": "Notizen",
  "Frame.activity": "Aktivität",
  "Frame.groups": "Gruppen",
  "Frame.search": "Suche",
  "Frame.tags": "Tags",
  "Frame.shortcuts": "Tastenkürzel",
  "Frame.signOut": "Abmelden",
  "Frame.user": "Nutzer",
  "GroupActivity.forbidden": "Nur Admins und der Inhaber sehen die Aktivität.",
  "GroupActivity.forbiddenHint": "Frag einen Admin, wenn du wissen musst, was sich geändert hat.",
  "GroupActivity.loading": "Aktivität wird geladen …",
  "GroupActivity.empty": "Hier ist noch nichts passiert.",
  "GroupActivity.emptyHint":
    "Änderungen an der Gruppe, ihren Notizen und ihren Tags erscheinen hier.",
  "GroupActivity.emptyHintGroupOnly": "Änderungen an der Gruppe erscheinen hier.",
  "GroupActivity.loadingMore": "Wird geladen …",
  "GroupActivity.loadMore": "Mehr laden",
  "GroupActivity.openNote": "Notiz öffnen",
  "GroupActivity.openNoteNamed": "Notiz „{title}“ öffnen",
  "GroupActivity.supportTeam": "Support-Team",
  "GroupActivity.deletedUser": "Gelöschter Nutzer",
  "GroupActivity.someone": "Jemand",
  "GroupActivity.roleUnknown": "Mitglied",
  "GroupActivity.created": "<who>{who}</who> hat die Gruppe erstellt",
  "GroupActivity.renamed": "<who>{who}</who> hat die Gruppe umbenannt",
  "GroupActivity.renamedFromTo":
    "<who>{who}</who> hat die Gruppe von „<value>{from}</value>“ in „<value>{to}</value>“ umbenannt",
  "GroupActivity.detailsUpdated":
    "<who>{who}</who> hat Beschreibung, Farbe oder Emoji der Gruppe geändert",
  "GroupActivity.timeZoneChanged":
    "<who>{who}</who> hat die Zeitzone von <value>{from}</value> auf <value>{to}</value> geändert",
  "GroupActivity.timeZoneChangedPlain": "<who>{who}</who> hat die Zeitzone geändert",
  "GroupActivity.deleted": "<who>{who}</who> hat die Gruppe gelöscht",
  "GroupActivity.restored": "<who>{who}</who> hat die Gruppe wiederhergestellt",
  "GroupActivity.roleChanged":
    "<who>{who}</who> hat die Rolle von <target>{target}</target> geändert",
  "GroupActivity.roleChangedSomeone": "<who>{who}</who> hat die Rolle eines Mitglieds geändert",
  "GroupActivity.roleChangedFromTo":
    "<who>{who}</who> hat die Rolle von <target>{target}</target> von {fromRole} auf {toRole} geändert",
  "GroupActivity.roleChangedFromToSomeone":
    "<who>{who}</who> hat die Rolle eines Mitglieds von {fromRole} auf {toRole} geändert",
  "GroupActivity.memberRemoved":
    "<who>{who}</who> hat <target>{target}</target> aus der Gruppe entfernt",
  "GroupActivity.memberRemovedSomeone": "<who>{who}</who> hat ein Mitglied aus der Gruppe entfernt",
  "GroupActivity.memberLeft": "<who>{who}</who> hat die Gruppe verlassen",
  "GroupActivity.ownershipTransferred":
    "<who>{who}</who> hat <target>{target}</target> zum Inhaber der Gruppe gemacht",
  "GroupActivity.ownershipTransferredSomeone":
    "<who>{who}</who> hat ein Mitglied zum Inhaber der Gruppe gemacht",
  "GroupActivity.invited": "<who>{who}</who> hat jemanden eingeladen",
  "GroupActivity.invitedAs": "<who>{who}</who> hat jemanden als {role} eingeladen",
  "GroupActivity.invitationAccepted": "<who>{who}</who> ist der Gruppe beigetreten",
  "GroupActivity.invitationRevoked": "<who>{who}</who> hat eine Einladung zurückgezogen",
  "GroupActivity.invitationDeclined": "<who>{who}</who> hat eine Einladung abgelehnt",
  "GroupActivity.dataMovedOut": {
    "one":
      "<who>{who}</who> hat alle Daten der Gruppe ({count} Eintrag) nach <value>{group}</value> verschoben",
    "other":
      "<who>{who}</who> hat alle Daten der Gruppe ({count} Einträge) nach <value>{group}</value> verschoben",
  },
  "GroupActivity.dataMovedOutElsewhere": {
    "one":
      "<who>{who}</who> hat alle Daten der Gruppe ({count} Eintrag) in eine andere Gruppe verschoben",
    "other":
      "<who>{who}</who> hat alle Daten der Gruppe ({count} Einträge) in eine andere Gruppe verschoben",
  },
  "GroupActivity.dataMovedOutUncounted":
    "<who>{who}</who> hat alle Daten der Gruppe (mehrere Einträge) nach <value>{group}</value> verschoben",
  "GroupActivity.dataMovedOutUncountedElsewhere":
    "<who>{who}</who> hat alle Daten der Gruppe (mehrere Einträge) in eine andere Gruppe verschoben",
  "GroupActivity.dataMovedIn": {
    "one":
      "<who>{who}</who> hat alle Daten einer anderen Gruppe ({count} Eintrag) hierher verschoben",
    "other":
      "<who>{who}</who> hat alle Daten einer anderen Gruppe ({count} Einträge) hierher verschoben",
  },
  "GroupActivity.dataMovedInUncounted":
    "<who>{who}</who> hat alle Daten einer anderen Gruppe (mehrere Einträge) hierher verschoben",
  "GroupActivity.exported": "<who>{who}</who> hat die Gruppe in eine Datei exportiert",
  "GroupActivity.imported": {
    "one": "<who>{who}</who> hat die Gruppe aus einer Exportdatei erstellt ({count} Eintrag)",
    "other": "<who>{who}</who> hat die Gruppe aus einer Exportdatei erstellt ({count} Einträge)",
  },
  "GroupActivity.importedUncounted":
    "<who>{who}</who> hat die Gruppe aus einer Exportdatei erstellt (mehrere Einträge)",
  "GroupActivity.noteCreated":
    "<who>{who}</who> hat die Notiz „<value>{title}</value>“ hinzugefügt",
  "GroupActivity.noteCreatedUntitled": "<who>{who}</who> hat eine Notiz hinzugefügt",
  "GroupActivity.noteDeleted": "<who>{who}</who> hat die Notiz „<value>{title}</value>“ gelöscht",
  "GroupActivity.noteDeletedUntitled": "<who>{who}</who> hat eine Notiz gelöscht",
  "GroupActivity.noteRestored":
    "<who>{who}</who> hat die Notiz „<value>{title}</value>“ wiederhergestellt",
  "GroupActivity.noteRestoredUntitled": "<who>{who}</who> hat eine Notiz wiederhergestellt",
  "GroupActivity.notesMovedOut": {
    "one": "<who>{who}</who> hat {count} Notiz nach <value>{group}</value> verschoben",
    "other": "<who>{who}</who> hat {count} Notizen nach <value>{group}</value> verschoben",
  },
  "GroupActivity.notesMovedOutElsewhere": {
    "one": "<who>{who}</who> hat {count} Notiz in eine andere Gruppe verschoben",
    "other": "<who>{who}</who> hat {count} Notizen in eine andere Gruppe verschoben",
  },
  "GroupActivity.notesMovedOutUncounted":
    "<who>{who}</who> hat einige Notizen nach <value>{group}</value> verschoben",
  "GroupActivity.notesMovedOutUncountedElsewhere":
    "<who>{who}</who> hat einige Notizen in eine andere Gruppe verschoben",
  "GroupActivity.notesMovedIn": {
    "one": "<who>{who}</who> hat {count} Notiz aus einer anderen Gruppe hierher verschoben",
    "other": "<who>{who}</who> hat {count} Notizen aus einer anderen Gruppe hierher verschoben",
  },
  "GroupActivity.notesMovedInUncounted":
    "<who>{who}</who> hat einige Notizen aus einer anderen Gruppe hierher verschoben",
  "GroupActivity.fileAdded":
    "<who>{who}</who> hat die Datei „<value>{name}</value>“ an „<value>{title}</value>“ angehängt",
  "GroupActivity.fileAddedNoNote":
    "<who>{who}</who> hat die Datei „<value>{name}</value>“ angehängt",
  "GroupActivity.fileAddedUnnamed":
    "<who>{who}</who> hat eine Datei an „<value>{title}</value>“ angehängt",
  "GroupActivity.fileAddedUnnamedNoNote": "<who>{who}</who> hat eine Datei angehängt",
  "GroupActivity.fileRemoved":
    "<who>{who}</who> hat die Datei „<value>{name}</value>“ aus „<value>{title}</value>“ entfernt",
  "GroupActivity.fileRemovedNoNote":
    "<who>{who}</who> hat die Datei „<value>{name}</value>“ entfernt",
  "GroupActivity.fileRemovedUnnamed":
    "<who>{who}</who> hat eine Datei aus „<value>{title}</value>“ entfernt",
  "GroupActivity.fileRemovedUnnamedNoNote": "<who>{who}</who> hat eine Datei entfernt",
  "GroupActivity.tagCreated": "<who>{who}</who> hat den Tag „<value>{name}</value>“ hinzugefügt",
  "GroupActivity.tagCreatedUnnamed": "<who>{who}</who> hat einen Tag hinzugefügt",
  "GroupActivity.tagRenamed":
    "<who>{who}</who> hat den Tag „<value>{from}</value>“ in „<value>{name}</value>“ umbenannt",
  "GroupActivity.tagChanged": "<who>{who}</who> hat den Tag „<value>{name}</value>“ geändert",
  "GroupActivity.tagChangedUnnamed": "<who>{who}</who> hat einen Tag geändert",
  "GroupActivity.tagRecoloured":
    "<who>{who}</who> hat die Farbe des Tags „<value>{name}</value>“ geändert",
  "GroupActivity.tagDeleted": "<who>{who}</who> hat den Tag „<value>{name}</value>“ gelöscht",
  "GroupActivity.tagDeletedUnnamed": "<who>{who}</who> hat einen Tag gelöscht",
  "GroupActivity.tagDeletedCarried": {
    "one":
      "<who>{who}</who> hat den Tag „<value>{name}</value>“ gelöscht, der an {count} Notiz hing",
    "other":
      "<who>{who}</who> hat den Tag „<value>{name}</value>“ gelöscht, der an {count} Notizen hing",
  },
  "GroupActivity.tagDeletedUnnamedCarried": {
    "one": "<who>{who}</who> hat einen Tag gelöscht, der an {count} Notiz hing",
    "other": "<who>{who}</who> hat einen Tag gelöscht, der an {count} Notizen hing",
  },
  "GroupActivity.unknown": "<who>{who}</who> hat etwas in der Gruppe geändert",
  "GroupActivity.loadFailed": "Die Aktivität konnte nicht geladen werden",
  "GroupActivity.loadMoreFailed": "Weitere Aktivität konnte nicht geladen werden",
  "GroupEditor.back": "Zurück zu den Gruppen",
  "GroupEditor.newTitle": "Neue Gruppe",
  "GroupEditor.title": "Gruppe",
  "GroupEditor.loading": "Gruppe wird geladen …",
  "GroupEditor.missing": "Diese Gruppe gibt es nicht.",
  "GroupEditor.missingHint": "Vielleicht wurde sie gelöscht, oder du bist kein Mitglied.",
  "GroupEditor.cancelSubscriptionFirst": "Kündige zuerst ihr Abo",
  "GroupEditor.onlyGroup": "Das ist deine einzige Gruppe",
  "GroupEditor.switch": "Zu dieser Gruppe wechseln",
  "GroupEditor.transfer": "Inhaberschaft übertragen",
  "GroupEditor.export": "Als JSON exportieren",
  "GroupEditor.exportHint": "Nur diese Datei kannst du wieder importieren",
  "GroupEditor.exportSpreadsheets": "Als Tabellen exportieren",
  "GroupEditor.exportSpreadsheetsHint":
    "Buchungen, Umbuchungen, Konten, Kategorien und Budgets, je eine CSV-Datei",
  "GroupEditor.exporting": "Wird vorbereitet …",
  "GroupEditor.offline": "Du bist offline",
  "GroupEditor.moveAll": "Alle Daten verschieben …",
  "GroupEditor.leave": "Gruppe verlassen",
  "GroupEditor.delete": "Gruppe löschen",
  "GroupEditor.memberCount": {
    "one": "{count} Mitglied",
    "other": "{count} Mitglieder",
  },
  "GroupEditor.memberCountLink": {
    "one": "{count} Mitglied – Reiter „Abrechnung“ öffnen",
    "other": "{count} Mitglieder – Reiter „Abrechnung“ öffnen",
  },
  "GroupEditor.tabGeneral": "Allgemein",
  "GroupEditor.tabMembers": "Mitglieder",
  "GroupEditor.tabBilling": "Abrechnung",
  "GroupEditor.tabActivity": "Aktivität",
  "GroupEditor.tabsLabel": "Über {name}",
  "GroupEditor.currentGroup": "deine aktuelle Gruppe",
  "GroupEditor.invite": "Einladen",
  "GroupEditor.exportRetry": "Erneut versuchen",
  "GroupEditor.exportFailed":
    "Die Datei konnte nicht erstellt werden. In deiner Gruppe hat sich nichts geändert.",
  "GroupEditor.transferTitle": "„{name}“ übertragen",
  "GroupEditor.moveAllTitle": "Alle Daten aus „{name}“ verschieben",
  "GroupEditor.close": "Schließen",
  "GroupEditor.cancel": "Abbrechen",
  "GroupEditor.leaveTitle": "„{name}“ verlassen?",
  "GroupEditor.leaveConfirmation":
    "Du verlierst sofort den Zugriff, auf allen Geräten. Was du geschrieben hast, bleibt in der Gruppe. Um zurückzukommen, muss dich jemand neu einladen.",
  "GroupEditor.deleteTitle": "„{name}“ löschen?",
  "GroupEditor.deleteConfirmation": {
    "one":
      "Die Gruppe verschwindet sofort für alle Mitglieder, mit allem, was darin ist. Wer sie gerade offen hat, wechselt in eine andere seiner Gruppen, und wer dann keine Gruppe mehr hat, bekommt eine neue, leere Gruppe namens „Personal“. Auf der Seite „Gruppen“ kannst du sie noch {count} Tag lang wiederherstellen. Danach ist sie mit allem Inhalt endgültig gelöscht.",
    "other":
      "Die Gruppe verschwindet sofort für alle Mitglieder, mit allem, was darin ist. Wer sie gerade offen hat, wechselt in eine andere seiner Gruppen, und wer dann keine Gruppe mehr hat, bekommt eine neue, leere Gruppe namens „Personal“. Auf der Seite „Gruppen“ kannst du sie noch {count} Tage lang wiederherstellen. Danach ist sie mit allem Inhalt endgültig gelöscht.",
  },
  "GroupEditor.optional": "Optional",
  "GroupEditor.offlineCreate":
    "Du kannst das schon ausfüllen, aber zum Erstellen der Gruppe brauchst du eine Verbindung.",
  "GroupEditor.offlineSave":
    "Du siehst die auf diesem Gerät gespeicherte Kopie. Zum Speichern von Änderungen brauchst du eine Verbindung.",
  "GroupEditor.name": "Name",
  "GroupEditor.description": "Beschreibung",
  "GroupEditor.descriptionCount": {
    "one": "{used} von {count} Zeichen",
    "other": "{used} von {count} Zeichen",
  },
  "GroupEditor.descriptionPlaceholder": "Wofür ist diese Gruppe da?",
  "GroupEditor.emoji": "Emoji",
  "GroupEditor.emojiHint": "Steht vor dem Namen der Gruppe.",
  "GroupEditor.colour": "Farbe",
  "GroupEditor.colourHint": "Hintergrund des Gruppensymbols.",
  "GroupEditor.discard": "Verwerfen",
  "GroupEditor.creating": "Wird erstellt …",
  "GroupEditor.saving": "Wird gespeichert …",
  "GroupEditor.create": "Gruppe erstellen",
  "GroupEditor.save": "Gruppe speichern",
  "GroupEditor.trialUsed":
    "Neue Gruppen starten im kostenlosen Tarif. Deine kostenlose Testphase hast du schon genutzt, ein bezahlter Tarif kostet hier also ab dem ersten Tag.",
  "GroupEditor.trial": {
    "one":
      "Neue Gruppen starten im kostenlosen Tarif. Deine {count}-tägige kostenlose Testphase gilt für die erste Gruppe, die du auf einen bezahlten Tarif umstellst.",
    "other":
      "Neue Gruppen starten im kostenlosen Tarif. Deine {count}-tägige kostenlose Testphase gilt für die erste Gruppe, die du auf einen bezahlten Tarif umstellst.",
  },
  "GroupEditor.readOnly": "Nur Admins und der Inhaber können die Angaben dieser Gruppe ändern.",
  "GroupEditor.timeZoneHint":
    "Tage und Monate beginnen hier um Mitternacht, für alle in der Gruppe.",
  "GroupEditor.timeZoneInvalid":
    "Diese Zeitzone kennen wir nicht. Wähle eine andere aus der Liste.",
  "GroupEditor.timeZoneChangedElsewhere":
    "Jemand anderes hat das auf {zone} geändert, während du bearbeitet hast. Speichere, um deine zu nehmen, oder verwirf.",
  "GroupCurrency.section": "Geld",
  "GroupCurrency.label": "Hauptwährung",
  "GroupCurrency.hint":
    "Summen erscheinen für alle in der Gruppe in dieser Währung. Jeder Betrag behält seine eigene Währung.",
  "GroupCurrency.change": "Ändern<hidden>: Hauptwährung</hidden>",
  "GroupCurrency.changeNote":
    "Dabei ändert sich kein Betrag. Jeder bleibt in seiner Währung; nur die Summen werden neu umgerechnet.",
  "GroupCurrency.noRate": "Hier kein Tageskurs",
  "GroupCurrency.use": "{name} verwenden",
  "GroupCurrency.saved": "Summen erscheinen jetzt in {name} ({code}).",
  "GroupCurrency.readOnly": "Nur Admins und der Inhaber können die Hauptwährung ändern.",
  "GroupCurrency.offline": "Zum Ändern der Hauptwährung brauchst du eine Verbindung.",
  "GroupCurrency.failed":
    "Die Hauptwährung konnte nicht gespeichert werden. Versuch es noch einmal.",
  "GroupCurrency.changedElsewhere":
    "Jemand anderes hat das auf {code} geändert, während du gewählt hast. Nimm deine Wahl oder wähle Abbrechen.",
  "GroupCurrency.loadFailed":
    "Die Hauptwährung konnte nicht geladen werden. Prüf deine Verbindung und versuch es noch einmal.",
  "GroupAiReview.label": "KI-Auswertung",
  "GroupAiReview.description":
    "Die Auswertungen schreibt {provider}. {providerStart} erhält die Namen deiner Kategorien, die Summen je Kategorie und Monat, überschrittene Budgets, wiederkehrende Ausgaben sowie die Summen deiner Einnahmen und Ausgaben für die letzten 12 Monate und für die 12 Monate davor.",
  "GroupAiReview.never":
    "Eine Auswertung enthält nie Beschreibungen, Vermerke, Empfänger, Kontonamen oder Namen von Mitgliedern. Jede Auswertung zählt zum monatlichen Kontingent der Gruppe.",
  "GroupAiReview.apps":
    "Ist die KI-Auswertung eingeschaltet, kann {provider} außerdem den Text einer Shop-Seite erhalten: Eine App, die mit deinem API-Token verbunden ist, kann ihn senden, um daraus einen Ausgabenentwurf zu erstellen.",
  "GroupAiReview.on": "An",
  "GroupAiReview.off": "Aus",
  "GroupAiReview.readOnly":
    "Nur Admins und der Inhaber können die KI-Auswertung ein- oder ausschalten.",
  "GroupAiReview.offline":
    "Du brauchst eine Verbindung, um die KI-Auswertung ein- oder auszuschalten.",
  "GroupAiReview.failed":
    "Die Einstellung zur KI-Auswertung konnte nicht gespeichert werden. Versuch es noch einmal.",
  "GroupAiReview.changedElsewhereOn":
    "Jemand anderes hat die KI-Auswertung eingeschaltet, während du hier warst. Sie ist jetzt an.",
  "GroupAiReview.changedElsewhereOff":
    "Jemand anderes hat die KI-Auswertung ausgeschaltet, während du hier warst. Sie ist jetzt aus.",
  "GroupAiReview.providerChangedTitle": "Der KI-Dienst hat sich geändert",
  "GroupAiReview.providerChangedAdmin":
    "Die KI-Auswertung ist aus, damit nichts an {provider} gesendet wird. Schalte sie wieder ein, um sie zu nutzen.",
  "GroupAiReview.providerChangedMember":
    "Die KI-Auswertung ist aus, damit nichts an {provider} gesendet wird. Bitte einen Admin oder den Inhaber, sie wieder einzuschalten.",
  "AiReview.providerUnknown": "der KI-Dienst dieses Servers",
  "AiReview.providerUnknownStart": "Der KI-Dienst dieses Servers",
  "AiReview.title": "KI-Auswertung",
  "AiReview.intro": "{providerStart} liest die Summen der Gruppe und zeigt, wo Geld versickert.",
  "AiReview.button": "KI-Auswertung starten",
  "AiReview.note": "Jede Auswertung zählt zum monatlichen Kontingent der Gruppe.",
  "AiReview.loading": "Wird ausgewertet …",
  "AiReview.loadingText":
    "Die Finanzen der Gruppe werden ausgewertet. Das kann ein, zwei Minuten dauern. Du kannst die Seite verlassen; das Ergebnis wartet hier.",
  "AiReview.findingsTitle": "Was die Auswertung gefunden hat",
  "AiReview.findingsNote":
    "Die Texte schreibt {provider}. Die Zahlen unter jedem Punkt stammen aus deinen Buchungen. Prüf sie, bevor du etwas änderst.",
  "AiReview.reviewedAt": "Ausgewertet um {time}",
  "AiReview.again": "Neue Auswertung starten",
  "AiReview.link": "Diese Buchungen ansehen<hidden>: {category}, {from} bis {to}</hidden>",
  "AiReview.linkAll": "Diese Buchungen ansehen<hidden>: {from} bis {to}</hidden>",
  "AiReview.factGrowthAbove":
    "{category}: {spending} im {month}, {percent} über dem Durchschnitt der 3 Monate davor ({average}).",
  "AiReview.factGrowthBelow":
    "{category}: {spending} im {month}, {percent} unter dem Durchschnitt der 3 Monate davor ({average}).",
  "AiReview.factOverrunOne":
    "{category} hat im {month} das Limit überschritten: {spending} von {limit} ausgegeben.",
  "AiReview.factOverrunMany": {
    "one": "{category} hat in {count} Monat das Limit überschritten:",
    "other": "{category} hat in {count} Monaten das Limit überschritten:",
  },
  "AiReview.factOverrunMonth": "{month}: {spending} von {limit} ausgegeben",
  "AiReview.factRecurring":
    "{category}: wiederkehrende Ausgaben von {monthly} im Monat, {yearly} im Jahr.",
  "AiReview.factSavingsKept":
    "Letzte 12 Monate: Du hast {percent} deines Einkommens behalten ({income} rein, {spending} raus).",
  "AiReview.factSavingsOver":
    "Letzte 12 Monate: Du hast {over} mehr ausgegeben als dein Einkommen von {income}.",
  "AiReview.factSavingsPrevious": "Die 12 Monate davor: Du hast {percent} behalten.",
  "AiReview.factSavingsPreviousOver":
    "Die 12 Monate davor: Du hast {over} mehr ausgegeben als dein Einkommen.",
  "AiReview.emptyTitle": "Nichts aufgefallen",
  "AiReview.emptyText":
    "Die Auswertung vergleicht Ausgaben, Budgets und wiederkehrende Ausgaben über volle Monate. Bei Buchungen aus nur wenigen Monaten gibt es noch nicht viel zu vergleichen.",
  "AiReview.readyCount": {
    "one": "Auswertung fertig: {count} Punkt",
    "other": "Auswertung fertig: {count} Punkte",
  },
  "AiReview.readyNone": "Auswertung fertig: nichts aufgefallen",
  "AiReview.offline": "Du brauchst eine Verbindung, um eine Auswertung zu starten.",
  "AiReview.retry": "Erneut versuchen",
  "AiReview.openSettings": "Gruppeneinstellungen öffnen",
  "AiReview.householdLimitTitle":
    "Diese Gruppe hat alle KI-Auswertungen für diesen Monat aufgebraucht",
  "AiReview.householdLimitText": "Nächsten Monat kannst du eine neue Auswertung starten.",
  "AiReview.serverLimitTitle":
    "Dieser Server hat alle KI-Auswertungen für diesen Monat aufgebraucht",
  "AiReview.serverLimitText":
    "Nächsten Monat kannst du eine neue Auswertung starten. Wer diesen Server betreibt, kann das Limit erhöhen.",
  "AiReview.aiOffTitle": "Die KI-Auswertung ist ausgeschaltet",
  "AiReview.aiOffText":
    "Jemand hat sie für diese Gruppe ausgeschaltet, während du gewartet hast. Es wurde nichts gesendet.",
  "AiReview.unavailableTitle": "KI-Auswertungen gibt es auf diesem Server nicht",
  "AiReview.unavailableText":
    "Es wurde nichts gesendet. Wer diesen Server betreibt, hat den KI-Dienst entfernt.",
  "AiReview.providerFailedTitle": "{providerStart} hat keine Auswertung geliefert",
  "AiReview.providerFailedText":
    "Dieser Versuch zählt trotzdem zu den Auswertungen dieses Monats. Versuch es in ein paar Minuten noch einmal.",
  "AiReview.offlineTitle": "Du bist offline",
  "AiReview.failedTitle": "Die Auswertung konnte nicht geladen werden",
  "AiReview.failedText":
    "Prüf deine Verbindung und versuch es noch einmal. Hatte die Auswertung schon begonnen, zählt sie trotzdem zu den Auswertungen dieses Monats.",
  "BillReminder.section": "Zahlungserinnerungen",
  "BillReminder.label": "Erinnere mich",
  "BillReminder.off": "Aus",
  "BillReminder.onTheDay": "Am Tag selbst",
  "BillReminder.daysBefore": { "one": "{count} Tag vorher", "other": "{count} Tage vorher" },
  "BillReminder.help":
    "Erinnerungen an wiederkehrende Ausgaben kommen in dein Postfach und auf dein Handy. Nur du siehst diese Auswahl.",
  "BillReminder.change": "Ändern<hidden>: Zahlungserinnerung</hidden>",
  "BillReminder.offline": "Du brauchst eine Verbindung, um die Zahlungserinnerung zu ändern.",
  "BillReminder.save": "Speichern",
  "BillReminder.saved": "Deine Zahlungserinnerung ist jetzt: {choice}.",
  "BillReminder.failed":
    "Die Zahlungserinnerung konnte nicht gespeichert werden. Versuch es noch einmal.",
  "BillReminder.email": "Auch per E-Mail erinnern",
  "BillReminder.emailHint":
    "Wir senden Erinnerungen an die erste bestätigte E-Mail-Adresse deines Kontos.",
  "BillReminder.emailNeedsReminder": "Schalte zuerst die Erinnerung ein.",
  "BillReminder.emailFailed":
    "Die E-Mail-Einstellung konnte nicht gespeichert werden. Versuch es noch einmal.",
  "BillReminder.loadFailed":
    "Die Zahlungserinnerung konnte nicht geladen werden. Prüfe deine Verbindung und versuch es noch einmal.",
  "BudgetMessage.section": "Tägliche Budgetnachricht",
  "BudgetMessage.label": "Senden um",
  "BudgetMessage.off": "Aus",
  "BudgetMessage.on": "An",
  "BudgetMessage.time": "Uhrzeit",
  "BudgetMessage.help":
    "Einmal am Tag, ab der gewählten Uhrzeit in der Zeitzone deines Haushalts, bekommst du eine Nachricht darüber, wie viel du diesen Monat noch ausgeben kannst. Nur du siehst diese Auswahl.",
  "BudgetMessage.change": "Ändern<hidden>: tägliche Budgetnachricht</hidden>",
  "BudgetMessage.offline":
    "Du brauchst eine Verbindung, um die tägliche Budgetnachricht zu ändern.",
  "BudgetMessage.save": "Speichern",
  "BudgetMessage.saved": "Deine tägliche Budgetnachricht ist jetzt: {choice}.",
  "BudgetMessage.failed":
    "Die tägliche Budgetnachricht konnte nicht gespeichert werden. Versuch es noch einmal.",
  "BudgetMessage.loadFailed":
    "Die tägliche Budgetnachricht konnte nicht geladen werden. Prüfe deine Verbindung und versuch es noch einmal.",
  "GroupEditor.nameRequired": "Gib einen Namen ein.",
  "GroupEditor.nameInvalid": "Höchstens 100 Zeichen, ohne Zeilenumbrüche und unsichtbare Zeichen.",
  "GroupEditor.descriptionTooLong": {
    "one": "Höchstens {count} Zeichen.",
    "other": "Höchstens {count} Zeichen.",
  },
  "GroupEditor.emojiInvalid": "Nimm ein einzelnes Emoji, etwa 🏕️, oder lass das Feld leer.",
  "GroupEditor.createFailed": "Die Gruppe konnte nicht erstellt werden. Versuche es noch einmal.",
  "GroupEditor.createOffline":
    "Zum Erstellen einer Gruppe brauchst du eine Verbindung. Versuche es noch einmal, wenn du wieder online bist.",
  "GroupEditor.saveOffline":
    "Zum Speichern einer Gruppe brauchst du eine Verbindung. Versuche es noch einmal, wenn du wieder online bist.",
  "GroupEditor.created": "Gruppe erstellt",
  "GroupEditor.createdBody": "„{name}“ ist jetzt deine aktuelle Gruppe.",
  "GroupEditor.saved": "Gruppe gespeichert",
  "GroupEditor.savedBody": "„{name}“ gespeichert.",
  "GroupEditor.savedBodyUnnamed": "Die Gruppe ist gespeichert.",
  "GroupEditor.discardTitle": "Änderungen verwerfen?",
  "GroupEditor.discardNew": "Du hast diese Gruppe noch nicht erstellt.",
  "GroupEditor.discardExisting": "Deine Änderungen an „{name}“ sind noch nicht gespeichert.",
  "GroupEditor.discardLeave": "Änderungen verwerfen",
  "GroupEditor.discardStay": "Weiter bearbeiten",
  "GroupEditor.discardExistingUnnamed":
    "Deine Änderungen an dieser Gruppe sind noch nicht gespeichert.",
  "GroupImport.notes": {
    "one": "{count} Notiz",
    "other": "{count} Notizen",
  },
  "GroupImport.tags": {
    "one": "{count} Tag",
    "other": "{count} Tags",
  },
  "GroupImport.settings": "Einstellungen",
  "GroupImport.newerVersion":
    "Diese Datei stammt aus einer neueren Version der App. Aktualisiere die App oder exportiere noch einmal aus einer passenden Version.",
  "GroupImport.notExport": "Das ist keine Exportdatei einer Gruppe.",
  "GroupImport.tooLarge": "Die Datei ist größer als {size} MB.",
  "GroupImport.checking": "Datei wird geprüft …",
  "GroupImport.contains": "Enthält: {contents}.",
  "GroupImport.skipped": "Nicht importiert, weil sie in dieser App ausgeschaltet sind: {contents}.",
  "GroupImport.refused": "Diese Datei lässt sich nicht importieren. Es wurde nichts gespeichert.",
  "GroupImport.unchecked": "Die Datei konnte nicht geprüft werden.",
  "GroupImport.title": "Gruppe importieren",
  "GroupImport.back": "Zurück zu den Gruppen",
  "GroupImport.intro":
    "Erstelle eine neue Gruppe aus einer Exportdatei. Deine bestehenden Gruppen bleiben, wie sie sind.",
  "GroupImport.offlineTitle": "Du bist offline",
  "GroupImport.offline":
    "Zum Prüfen und Importieren einer Datei brauchst du eine Verbindung. Deine Datei bleibt ausgewählt.",
  "GroupImport.file": "Exportdatei",
  "GroupImport.fileHint": "Eine aus einer Gruppe exportierte .json-Datei, bis {size} MB.",
  "GroupImport.browse": "Datei auswählen",
  "GroupImport.chooseAnother": "Andere Datei auswählen",
  "GroupImport.retry": "Erneut versuchen",
  "GroupImport.uncheckedHint":
    "Prüfe deine Verbindung und versuche es noch einmal. Es wurde nichts gespeichert.",
  "GroupImport.more": {
    "one": "und {count} weiteres",
    "other": "und {count} weitere",
  },
  "GroupImport.planTitle": "Diese Datei überschreitet das Limit für neue Gruppen",
  "GroupImport.plan": {
    "one":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Notiz erlaubt. Diese Datei enthält {notes}.",
    "other":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Notizen erlaubt. Diese Datei enthält {notes}.",
  },
  "GroupImport.planMembers": {
    "one":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Mitglied erlaubt. Diese Datei enthält mehr.",
    "other":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Mitglieder erlaubt. Diese Datei enthält mehr.",
  },
  "GroupImport.planFiles": {
    "one":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Datei erlaubt. Diese Datei enthält mehr.",
    "other":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Dateien erlaubt. Diese Datei enthält mehr.",
  },
  "GroupImport.planAccounts": {
    "one":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Konto erlaubt. Diese Datei enthält mehr.",
    "other":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Konten erlaubt. Diese Datei enthält mehr.",
  },
  "GroupImport.planCategories": {
    "one":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Kategorie erlaubt. Diese Datei enthält mehr.",
    "other":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Kategorien erlaubt. Diese Datei enthält mehr.",
  },
  "GroupImport.planTransactions": {
    "one":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Buchung oder Umbuchung erlaubt. Diese Datei enthält mehr.",
    "other":
      "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {count} Buchungen und Umbuchungen erlaubt. Diese Datei enthält mehr.",
  },
  "GroupImport.planRecurringRules": {
    "one":
      "Eine neue Gruppe kann höchstens {count} wiederkehrende Buchung enthalten. Diese Datei enthält mehr.",
    "other":
      "Eine neue Gruppe kann höchstens {count} wiederkehrende Buchungen enthalten. Diese Datei enthält mehr.",
  },
  "GroupImport.planStorage":
    "Eine neue Gruppe startet im kostenlosen Tarif, der höchstens {size} MB an Dateien erlaubt. Diese Datei enthält mehr.",
  "GroupImport.failed":
    "Der Import wurde abgebrochen, es wurde nichts gespeichert. Versuche es noch einmal.",
  "GroupImport.name": "Name",
  "GroupImport.importing": "Wird importiert …",
  "GroupImport.submit": "Gruppe importieren",
  "GroupImport.imported": "Gruppe importiert",
  "GroupImport.importedBody": "{contents} in „{name}“ importiert.",
  "GroupImport.nameInvalid": "Gib der Gruppe einen Namen mit 1 bis 100 Zeichen.",
  "Import.title": "Import",
  "Import.file": "Datei",
  "Import.fileHint":
    "Eine {types}-Datei, bis {size} MB und {rows} Zeilen. Die erste Zeile darf die Spalten benennen.",
  "Import.fileHintNoHeader": "Eine {types}-Datei, bis {size} MB und {rows} Zeilen.",
  "Import.optionsFirst": "Fülle zuerst die Felder oben aus.",
  "Import.browse": "Datei auswählen",
  "Import.tooLarge": "{name} ist größer als {size} MB.",
  "Import.wrongType": "{name} ist keine {types}-Datei.",
  "Import.uploading": "{file} wird hochgeladen…",
  "Import.uploadFailed": "Die Datei konnte nicht hochgeladen werden. Versuche es noch einmal.",
  "Import.recent": "Deine letzten Importe",
  "Import.statusReading": "Wird gelesen",
  "Import.statusReady": "Spalten zuordnen",
  "Import.statusRefused": "Noch nicht importiert",
  "Import.statusFailed": "Fehlgeschlagen",
  "Import.statusNeedsInput": "Wartet auf dich",
  "Import.statusCommitting": "Wird importiert",
  "Import.statusCommitted": "Importiert",
  "Import.statusUndone": "Rückgängig gemacht",
  "Import.reading": "{file} wird gelesen…",
  "Import.readFailed": "Diese Datei konnte nicht gelesen werden",
  "Import.chooseAnother": "Andere Datei auswählen",
  "Import.needsInput": "Diese Datei braucht noch etwas von dir",
  "Import.needsInputNoForm":
    "Diese Datei lässt sich hier nicht lesen. Wähle eine andere Datei aus.",
  "Import.readAgain": "Erneut lesen",
  "Import.readingAgain": "Wird erneut gelesen…",
  "Import.match": "Spalten zuordnen",
  "Import.checked": {
    "one": "{valid} von {count} Zeile kann importiert werden.",
    "other": "{valid} von {count} Zeilen können importiert werden.",
  },
  "Import.further": "Weiter unten in der Datei",
  "Import.line": "Zeile",
  "Import.emptyCell": "Leer",
  "Import.problem": "Problem",
  "Import.more": {
    "one": "und {count} weitere",
    "other": "und {count} weitere",
  },
  "Import.noValid": "Jede Zeile hat ein Problem. Korrigiere die Datei oder ändere die Spalten.",
  "Import.allSkipped": "Jede Zeile wird übersprungen, es würde also nichts importiert.",
  "Import.review": "Zeilen prüfen",
  "Import.reviewTable": "Die Zeilen der Datei",
  "Import.toImport": {
    "one": "{count} zum Importieren",
    "other": "{count} zum Importieren",
  },
  "Import.skipped": {
    "one": "{count} übersprungen",
    "other": "{count} übersprungen",
  },
  "Import.filter": "Welche Zeilen",
  "Import.filterAll": "Alle",
  "Import.filterToImport": "Zum Importieren",
  "Import.filterSkipped": "Übersprungen",
  "Import.reviewNone": "Hier sind keine Zeilen.",
  "Import.status": "Status",
  "Import.willImport": "Wird importiert",
  "Import.keep": "Trotzdem importieren",
  "Import.keepLine": "Trotzdem importieren, Zeile {line}",
  "Import.choiceLine": "{field}, Zeile {line}",
  "Import.showMore": {
    "one": "{count} weitere anzeigen",
    "other": "{count} weitere anzeigen",
  },
  "Import.committing": "Wird importiert…",
  "Import.leave": "Du kannst die Seite verlassen. Der Import läuft weiter.",
  "Import.leftOut": {
    "one": "{count} Zeile wurde wegen eines Problems ausgelassen.",
    "other": "{count} Zeilen wurden wegen Problemen ausgelassen.",
  },
  "Import.saveFailed": "Nichts wurde importiert",
  "Import.importAnother": "Andere Datei importieren",
  "Import.undo": "Import rückgängig machen",
  "Import.undoing": "Wird rückgängig gemacht…",
  "Import.cancel": "Abbrechen",
  "Import.cancelImport": "Import abbrechen",
  "Import.cancelling": "Wird abgebrochen…",
  "Import.cancelTitle": "Diesen Import abbrechen?",
  "Import.cancelText":
    "Die Datei und ihre Vorschau werden gelöscht. Daraus wurde nichts gespeichert.",
  "Import.cancelKeep": "Behalten",
  "Import.undone": "Import rückgängig gemacht",
  "Import.gone": "Diesen Import gibt es nicht mehr",
  "Import.goneText": "Eine Datei, die nie importiert wurde, wird nach einem Tag entfernt.",
  "Import.keptUntil": "Deine Datei und deine Auswahl bleiben bis {time} gespeichert.",
  "WaitingImport.title": "Dein Import wartet",
  "WaitingImport.text": "{file} kann jetzt importiert werden.",
  "WaitingImport.open": "Import fortsetzen",
  "Import.viewer":
    "Du bist Betrachter in {group}. Bitte einen Admin oder den Eigentümer um die Rolle Bearbeiter.",
  "Import.offline": "Du bist offline. Zum Importieren einer Datei brauchst du eine Verbindung.",
  "Import.failed": "Etwas ist schiefgelaufen, nichts wurde geändert. Versuche es noch einmal.",
  "Import.problems": "Zeilen mit einem Problem",
  "Import.seeProblems": {
    "one": "{count} Zeile mit einem Problem ansehen",
    "other": "{count} Zeilen mit einem Problem ansehen",
  },
  "Import.checkingRows": "Zeilen werden geprüft…",
  "Import.outdated": "Diese Vorschau ist veraltet. Lade die Datei noch einmal hoch.",
  "Import.noValidFixed":
    "Jede Zeile hat ein Problem. Korrigiere die Datei und lade sie noch einmal hoch.",
  "ImportReason.savedBefore": "Bereits gespeichert",
  "ImportReason.matchesTransfer": "Passt zu einer Umbuchung",
  "ImportReason.noteTitleTaken": "Es gibt schon eine Notiz mit diesem Titel",
  "ImportReason.positionHeld": "Schon in diesem Konto",
  "ImportReason.listedTwice": "In dieser Datei doppelt",
  "ImportReason.accountCurrency": "Das Konto ist in {held}, die Zeile in {stated}",
  "ImportReason.fromCurrency": "Das Ausgangskonto ist in {held}, die Zeile in {stated}",
  "ImportReason.toCurrency": "Das Zielkonto ist in {held}, die Zeile in {stated}",
  "ImportReason.sameAccount": "Beide Seiten sind dasselbe Konto",
  "ImportReason.lineUnreadable": "Diese Zeile konnte nicht gelesen werden",
  "ImportReason.dateInvalid": "Das Datum ist ungültig",
  "ImportReason.currencyMissing":
    "Keine Währung. Lade die Datei noch einmal hoch und wähle die Währung des Exports.",
  "ImportReason.amountZero": "Der Betrag ist null",
  "ImportReason.transferNegative": "Der Betrag einer Umbuchung ist negativ",
  "ImportReason.foreignSign": "Der Fremdbetrag geht nicht in dieselbe Richtung wie der Betrag",
  "ImportReason.accountIsPayee": "{field}: im Export ein Zahlungsempfänger, kein Konto",
  "ImportReason.amountInvalid": "{field}: kein Betrag in {currency}",
  "ImportReason.amountDecimals": "{field}: mehr Nachkommastellen, als {currency} hat",
  "ImportReason.fieldEmpty": "{field}: leer",
  "ImportReason.fieldTooLong": "{field}: länger als {max} Zeichen",
  "ImportReason.fieldUnsafe": "{field}: enthält Steuer- oder unsichtbare Zeichen",
  "ImportReason.fieldInvalid": "{field}: ungültig",
  "ImportReason.skipped": "Übersprungen",
  "ImportNotes.title": "Notizen importieren",
  "ImportNotes.fieldTitle": "Titel",
  "ImportNotes.fieldBody": "Text",
  "ImportNotes.submit": {
    "one": "{count} Notiz importieren",
    "other": "{count} Notizen importieren",
  },
  "ImportNotes.committing": {
    "one": "{count} Notiz wird importiert…",
    "other": "{count} Notizen werden importiert…",
  },
  "ImportNotes.committingUncounted": "Die Notizen werden importiert…",
  "ImportNotes.committed": {
    "one": "{count} Notiz importiert",
    "other": "{count} Notizen importiert",
  },
  "ImportNotes.undoTitle": {
    "one": "Die Notiz aus diesem Import löschen?",
    "other": "Die {count} Notizen aus diesem Import löschen?",
  },
  "ImportNotes.undoText": {
    "one":
      "Sie kommen zu den gelöschten Notizen, wo jeder in der Gruppe sie {count} Tag lang wiederherstellen kann. Notizen, die du seit dem Import bearbeitet hast, werden auch gelöscht.",
    "other":
      "Sie kommen zu den gelöschten Notizen, wo jeder in der Gruppe sie {count} Tage lang wiederherstellen kann. Notizen, die du seit dem Import bearbeitet hast, werden auch gelöscht.",
  },
  "ImportNotes.undoConfirm": {
    "one": "{count} Notiz löschen",
    "other": "{count} Notizen löschen",
  },
  "ImportNotes.undone": {
    "one": "{count} Notiz ist jetzt bei den gelöschten Notizen.",
    "other": "{count} Notizen sind jetzt bei den gelöschten Notizen.",
  },
  "ImportNotes.showRemoved": "Gelöschte Notizen anzeigen",
  "ImportNotes.goTo": "Zu den Notizen",
  "ImportNotes.viewerTitle": "Du kannst hier keine Notizen importieren",
  "ImportPositions.title": "Positionen importieren",
  "ImportPositions.fieldTicker": "Kürzel",
  "ImportPositions.fieldExchange": "Börse",
  "ImportPositions.fieldQuantity": "Menge",
  "ImportPositions.fieldAverageCost": "Ø Kaufkurs",
  "ImportPositions.submit": {
    "one": "{count} Position importieren",
    "other": "{count} Positionen importieren",
  },
  "ImportPositions.committing": {
    "one": "{count} Position wird importiert…",
    "other": "{count} Positionen werden importiert…",
  },
  "ImportPositions.committingUncounted": "Die Positionen werden importiert…",
  "ImportPositions.committed": {
    "one": "{count} Position importiert",
    "other": "{count} Positionen importiert",
  },
  "ImportPositions.undoTitle": {
    "one": "Die Position aus diesem Import entfernen?",
    "other": "Die {count} Positionen aus diesem Import entfernen?",
  },
  "ImportPositions.undoText":
    "Sie werden endgültig aus dem Konto entfernt. Positionen, die du seit dem Import bearbeitet hast, werden ebenfalls entfernt.",
  "ImportPositions.undoConfirm": {
    "one": "{count} Position entfernen",
    "other": "{count} Positionen entfernen",
  },
  "ImportPositions.undone": {
    "one": "{count} Position entfernt.",
    "other": "{count} Positionen entfernt.",
  },
  "ImportPositions.goTo": "Zum Konto",
  "ImportPositions.viewerTitle": "Du kannst hier keine Positionen importieren",
  "ImportPositions.noAccounts":
    "Lege zuerst ein Anlagekonto an, dann kannst du seine Positionen importieren.",
  "ImportPositions.accountHint": "Das Anlagekonto, das diese Positionen hält.",
  "ImportStatement.title": "Kontoauszug importieren",
  "ImportStatement.fieldDate": "Datum",
  "ImportStatement.fieldAmount": "Betrag",
  "ImportStatement.fieldCurrency": "Währung",
  "ImportStatement.fieldPayee": "Empfänger",
  "ImportStatement.fieldMemo": "Vermerk",
  "ImportStatement.fieldReference": "Referenz",
  "ImportStatement.fieldCategory": "Kategorie",
  "ImportStatement.fieldTransfer": "Umbuchung",
  "ImportStatement.submit": {
    "one": "{count} Buchung importieren",
    "other": "{count} Buchungen importieren",
  },
  "ImportStatement.committing": {
    "one": "{count} Buchung wird importiert…",
    "other": "{count} Buchungen werden importiert…",
  },
  "ImportStatement.committingUncounted": "Die Buchungen werden importiert…",
  "ImportStatement.committed": {
    "one": "{count} Buchung importiert",
    "other": "{count} Buchungen importiert",
  },
  "ImportStatement.undoTitle": {
    "one": "Die Buchung aus diesem Import löschen?",
    "other": "Die {count} Buchungen aus diesem Import löschen?",
  },
  "ImportStatement.undoText": {
    "one":
      "Sie kommen zu den gelöschten Buchungen, wo jeder in der Gruppe sie {count} Tag lang wiederherstellen kann. Buchungen, die du seit dem Import bearbeitet hast, werden auch gelöscht.",
    "other":
      "Sie kommen zu den gelöschten Buchungen, wo jeder in der Gruppe sie {count} Tage lang wiederherstellen kann. Buchungen, die du seit dem Import bearbeitet hast, werden auch gelöscht.",
  },
  "ImportStatement.undoConfirm": {
    "one": "{count} Buchung löschen",
    "other": "{count} Buchungen löschen",
  },
  "ImportStatement.undone": {
    "one": "{count} Buchung zu den gelöschten Buchungen verschoben.",
    "other": "{count} Buchungen zu den gelöschten Buchungen verschoben.",
  },
  "ImportStatement.showRemoved": "Gelöschte Buchungen anzeigen",
  "ImportStatement.goTo": "Zu den Buchungen",
  "ImportStatement.viewerTitle": "Du kannst hier keine Kontoauszüge importieren",
  "ImportStatement.account": "Konto",
  "ImportStatement.accountHint": "Das Konto, zu dem dieser Auszug gehört. Die Währung muss passen.",
  "ImportStatement.chooseAccount": "Konto wählen",
  "ImportStatement.expenseCategory": "Kategorie für Ausgaben",
  "ImportStatement.incomeCategory": "Kategorie für Einnahmen",
  "ImportStatement.categoryHint":
    "Für Zeilen, deren Empfänger noch keine Kategorie hat. Vor dem Import kannst du jede Zeile ändern.",
  "ImportStatement.chooseCategory": "Kategorie wählen",
  "ImportStatement.noAccounts":
    "Lege zuerst ein Bank- oder Kartenkonto an und importiere dann seinen Auszug.",
  "ImportStatement.addAccount": "Konto anlegen",
  "ImportStatement.noCategories":
    "Lege zuerst mindestens eine Ausgaben- und eine Einnahmenkategorie an, damit jede Zeile eine Kategorie hat.",
  "ImportStatement.addCategory": "Kategorie anlegen",
  "ImportStatement.defaultCategory": "{category} (Standard)",
  "ImportStatement.defaultCategoryUnknown": "Standardkategorie",
  "ImportStatement.transferWith": "Umbuchung mit {account}",
  "ImportStatement.transferUnknown": "Als Umbuchung speichern",
  "ImportStatement.describeColumns":
    "Pursekin kennt die Spalten dieser Bank noch nicht. Wähle, welche Spalte was enthält. Deine Gruppe merkt sich die Auswahl, damit die nächste Datei mit diesen Spalten ohne Nachfrage gelesen wird.",
  "ImportStatement.aiOffer":
    "Pursekin kann {provider} fragen, welche Spalte was enthält. Du siehst genau, was gesendet wird, bevor etwas Pursekin verlässt.",
  "ImportStatement.aiOfferButton": "Format von KI lesen lassen",
  "ImportStatement.aiConsentTitle": "Das wird an {provider} gesendet",
  "ImportStatement.aiMasking":
    "Jeder Buchstabe in den Zeilen wird zu x und jede Ziffer zu 9. Nur die Spaltennamen bleiben erhalten.",
  "ImportStatement.aiSampleLabel": "Der Ausschnitt für {provider}",
  "ImportStatement.aiNoCall":
    "Pursekin kann diese Datei selbst lesen, deshalb wird nichts an {provider} gesendet.",
  "ImportStatement.aiSend": "Ausschnitt senden",
  "ImportStatement.aiReadFile": "Datei lesen",
  "ImportStatement.aiSending": "Wird gesendet …",
  "ImportStatement.aiCancel": "Abbrechen",
  "ImportStatement.aiRefused":
    "Mit der Antwort der KI ließen sich nicht alle Zeilen lesen. Prüfe die Spalten unten und wähle dann „Erneut lesen“.",
  "ImportStatement.aiUnusable":
    "Die Antwort der KI war nicht brauchbar. Wähle die Spalten unten selbst.",
  "ImportStatement.aiHouseholdLimit":
    "Dein Haushalt hat die KI-Lesevorgänge für diesen Monat aufgebraucht. Wähle die Spalten unten selbst.",
  "ImportStatement.aiServerLimit":
    "Dieser Server hat die KI-Lesevorgänge für diesen Monat aufgebraucht. Wähle die Spalten unten selbst.",
  "ImportStatement.aiProviderChanged":
    "Der KI-Dienst des Servers hat sich geändert. Prüfe die Stichprobe vor dem Senden erneut.",
  "ImportStatement.aiProviderFailed":
    "{provider} hat nicht geantwortet, und der Versuch zählt trotzdem zu den KI-Lesevorgängen dieses Monats. Wähle die Spalten unten selbst oder versuche es später noch einmal.",
  "ImportStatement.aiUnavailable":
    "Das Lesen per KI ist auf diesem Server ausgeschaltet. Wähle die Spalten unten selbst.",
  "ImportStatement.aiFailed":
    "Das Lesen per KI hat nicht geklappt. Versuche es noch einmal oder wähle die Spalten unten selbst.",
  "ImportStatement.fieldMoneyOut": "Ausgang",
  "ImportStatement.fieldMoneyIn": "Eingang",
  "ImportStatement.fieldBalance": "Kontostand",
  "ImportStatement.amountsIn": "Beträge stehen",
  "ImportStatement.amountsOne": "Eine Spalte",
  "ImportStatement.amountsTwo": "Zwei Spalten",
  "ImportStatement.dateOrder": "Datumsformat",
  "ImportStatement.numberFormat": "Zahlenformat",
  "ImportStatement.rowBadDate": "„{value}“ ist kein Datum im gewählten Datumsformat.",
  "ImportStatement.rowBadAmount": "„{value}“ ist keine Zahl. Prüfe das Zahlenformat.",
  "ImportStatement.rowNoAmount": "Ausgang und Eingang sind beide leer.",
  "ImportStatement.rowBothAmounts":
    "Ausgang und Eingang sind beide ausgefüllt. Eine Zeile kann nur eins davon haben.",
  "ImportStatement.chooseDateOrder": "Datumsreihenfolge wählen",
  "ImportStatement.dateOrderAmbiguous": "Wähle, welche Lesart zu {value} passt.",
  "ImportStatement.rowBadCurrency": "„{value}“ ist kein 3-stelliger Währungscode, wie EUR.",
  "ImportHistory.title": "Aus einer anderen App importieren",
  "ImportHistory.apps": "Lade die Exportdatei einer dieser Apps hoch:",
  "ImportHistory.exportFirefly": "der Export der Buchungen als CSV",
  "ImportHistory.exportYnab": "das Register als CSV oder TSV oder die ZIP-Datei aus „Export Plan“",
  "ImportHistory.exportActual": "die ZIP-Datei aus „Export data“",
  "ImportHistory.exportCsv": "der Export als CSV",
  "ImportHistory.currency": "Währung des Exports",
  "ImportHistory.currencyHint":
    "Nur für einen Export aus YNAB oder Actual Budget, der keine Währung nennt. Bleibt das Feld leer, gilt die Hauptwährung des Haushalts. Firefly III, Wallet by BudgetBakers, Toshl, Spendee, Cashew und Zenmoney nennen die Währung jeder Zeile.",
  "ImportHistory.newRecord": "Neu: {name}",
  "ImportHistory.newUnnamed": "Neu",
  "ImportHistory.fieldKind": "Art",
  "ImportHistory.fieldAccount": "Konto",
  "ImportHistory.fieldAccountIban": "IBAN des Kontos",
  "ImportHistory.fieldAccountType": "Kontoart",
  "ImportHistory.fieldToAccount": "Zielkonto",
  "ImportHistory.fieldToAccountIban": "IBAN des Zielkontos",
  "ImportHistory.fieldToAccountType": "Art des Zielkontos",
  "ImportHistory.fieldForeignAmount": "Betrag in Fremdwährung",
  "ImportHistory.fieldForeignCurrency": "Fremdwährung",
  "ImportHistory.fieldDescription": "Beschreibung",
  "ImportHistory.fieldNotes": "Notizen",
  "ImportHistory.fieldLine": "Zeile im Export",
  "ImportHistory.submit": {
    "one": "{count} Eintrag importieren",
    "other": "{count} Einträge importieren",
  },
  "ImportHistory.committing": {
    "one": "{count} Eintrag wird importiert…",
    "other": "{count} Einträge werden importiert…",
  },
  "ImportHistory.committingUncounted": "Einträge werden importiert…",
  "ImportHistory.committed": {
    "one": "{count} Eintrag importiert",
    "other": "{count} Einträge importiert",
  },
  "ImportHistory.undoTitle": {
    "one": "Den Eintrag aus diesem Import löschen?",
    "other": "Die {count} Einträge aus diesem Import löschen?",
  },
  "ImportHistory.undoText": {
    "one":
      "Sie kommen zu den gelöschten Buchungen, wo jedes Mitglied der Gruppe sie {count} Tag lang wiederherstellen kann. Die Konten und Kategorien, die dieser Import angelegt hat, werden auch gelöscht, außer du hast sie seitdem benutzt.",
    "other":
      "Sie kommen zu den gelöschten Buchungen, wo jedes Mitglied der Gruppe sie {count} Tage lang wiederherstellen kann. Die Konten und Kategorien, die dieser Import angelegt hat, werden auch gelöscht, außer du hast sie seitdem benutzt.",
  },
  "ImportHistory.undoConfirm": {
    "one": "{count} Eintrag löschen",
    "other": "{count} Einträge löschen",
  },
  "ImportHistory.undone":
    "Die Einträge aus diesem Import wurden gelöscht. Konten und Kategorien, die du seitdem benutzt hast, bleiben.",
  "ImportHistory.viewerTitle": "Du kannst hier keinen Verlauf importieren",
  "Accounts.importHistory": "Aus einer anderen App importieren…",
  "Accounts.importHistoryEmpty": "Oder importiere deinen Verlauf aus einer anderen App",
  "Search.importHistory": "Aus einer anderen App importieren",
  "HelpLink.accounts": "So funktionieren Konten",
  "HelpLink.budgets": "So funktionieren Budgets",
  "HelpLink.importStatement": "So importierst du einen Auszug",
  "GroupInvitations.viewersOnly":
    "Im Tarif dieser Gruppe können Einladungen nur Betrachter hinzufügen. Wechsle auf einen bezahlten Tarif, um auch Bearbeiter und Admins einzuladen.",
  "GroupInvitations.copyNow": "Kopiere diesen Link jetzt. Du siehst ihn nicht noch einmal.",
  "GroupInvitations.copyNowMailed":
    "Kopiere diesen Link jetzt. Du siehst ihn nicht noch einmal. Wir haben ihn auch per E-Mail verschickt.",
  "GroupInvitations.copyNowMailFailed":
    "Kopiere diesen Link jetzt. Du siehst ihn nicht noch einmal. Die E-Mail konnten wir nicht senden, teile den Link also selbst.",
  "GroupInvitations.copyLink": "Einladungslink kopieren",
  "GroupInvitations.linkCopied": "Link kopiert",
  "GroupInvitations.done": "Fertig",
  "GroupInvitations.formHint":
    "Wer den Link hat, kann mit dessen Rolle beitreten, bis er abläuft oder aufgebraucht ist. Offene Einladungen zählen nicht zum Mitgliederlimit des Tarifs, angenommene schon.",
  "GroupInvitations.role": "Rolle",
  "GroupInvitations.email": "E-Mail-Adresse (optional)",
  "GroupInvitations.emailHint":
    "Nur das Benutzerkonto, das diese E-Mail-Adresse bestätigt hat, kann die Einladung annehmen, und sie gilt für genau eine Person.",
  "GroupInvitations.sendEmail": "Link an diese E-Mail-Adresse senden",
  "GroupInvitations.days": "Gültig für (Tage)",
  "GroupInvitations.uses": "Wie viele Personen beitreten können",
  "GroupInvitations.cancel": "Abbrechen",
  "GroupInvitations.creating": "Wird erstellt …",
  "GroupInvitations.create": "Einladung erstellen",
  "GroupInvitations.pending": "Offene Einladungen",
  "GroupInvitations.anyone": "Alle mit dem Link",
  "GroupInvitations.usage": {
    "one": "{uses} von {count} genutzt · läuft am <value>{date}</value> ab",
    "other": "{uses} von {count} genutzt · läuft am <value>{date}</value> ab",
  },
  "GroupInvitations.usageBy": {
    "one":
      "{uses} von {count} genutzt · läuft am <value>{date}</value> ab · von <name>{name}</name>",
    "other":
      "{uses} von {count} genutzt · läuft am <value>{date}</value> ab · von <name>{name}</name>",
  },
  "GroupInvitations.actions": "Aktionen für die Einladung: {who}",
  "GroupInvitations.revoke": "Zurückziehen",
  "GroupInvitations.revokeTitle": "Diese Einladung zurückziehen?",
  "GroupInvitations.revokeConfirmation":
    "Der Link für <value>{email}</value> funktioniert ab sofort nicht mehr. Wer damit schon beigetreten ist, bleibt in der Gruppe.",
  "GroupInvitations.revokeConfirmationLink":
    "Dieser Link funktioniert ab sofort nicht mehr. Wer damit schon beigetreten ist, bleibt in der Gruppe.",
  "GroupInvitations.opening": "Einladung wird geöffnet …",
  "GroupInvitations.unusable": "Diese Einladung kann nicht genutzt werden",
  "GroupInvitations.toGroups": "Zu deinen Gruppen",
  "GroupInvitations.invitedYou": "<name>{name}</name> hat dich eingeladen",
  "GroupInvitations.invitedYouSomeone": "<name>Jemand</name> hat dich eingeladen",
  "GroupInvitations.asRole": "als <role>{role}</role> · läuft am <value>{date}</value> ab",
  "GroupInvitations.joining": "Du trittst bei …",
  "GroupInvitations.accept": "Einladung annehmen",
  "GroupInvitations.acceptShort": "Annehmen",
  "GroupInvitations.decline": "Ablehnen",
  "GroupInvitations.forYou": "Einladungen für dich",
  "GroupInvitations.invitedYouAs": "<name>{name}</name> hat dich als {role} eingeladen",
  "GroupInvitations.invitedYouAsSomeone": "<name>Jemand</name> hat dich als {role} eingeladen",
  "GroupInvitations.declineNamed": "Einladung in {name} ablehnen",
  "GroupInvitations.acceptNamed": "Einladung in {name} annehmen",
  "GroupInvitations.verifyEmail": "E-Mail-Adresse bestätigen",
  "GroupInvitations.notForYou":
    "Diese Einladung ging an eine andere E-Mail-Adresse. Wenn es deine ist, bestätige sie zuerst in deinem <link>Profil</link>, oder melde dich mit dem Benutzerkonto an, das sie verwendet.",
  "GroupInvitations.somethingWrong":
    "Die Einladung konnte nicht verarbeitet werden. Versuche es noch einmal.",
  "GroupInvitations.unreachable": "Der Server ist nicht erreichbar. Versuche es noch einmal.",
  "GroupMembers.unnamed": "Mitglied ohne Namen",
  "GroupMembers.title": "Mitglieder",
  "GroupMembers.titleCount": "Mitglieder ({total})",
  "GroupMembers.loading": "Mitglieder werden geladen …",
  "GroupMembers.cutOff": {
    "one": "Du siehst die ersten {shown} von {count} Mitglied.",
    "other": "Du siehst die ersten {shown} von {count} Mitgliedern.",
  },
  "GroupMembers.you": "du",
  "GroupMembers.guest": "Gast",
  "GroupMembers.waitingForDeletion": "Wartet auf Löschung",
  "GroupMembers.lastSeen": "Zuletzt aktiv <value>{when}</value>",
  "GroupMembers.saving": "Wird gespeichert …",
  "GroupMembers.actions": "Aktionen für {name}",
  "GroupMembers.makeViewer": "Zum Betrachter machen",
  "GroupMembers.makeEditor": "Zum Bearbeiter machen",
  "GroupMembers.makeAdmin": "Zum Admin machen",
  "GroupMembers.makeOwner": "Zum Inhaber machen",
  "GroupMembers.remove": "Aus der Gruppe entfernen",
  "GroupMembers.removeTitle": "{name} entfernen?",
  "GroupMembers.removeConfirm": "Mitglied entfernen",
  "GroupMembers.cancel": "Abbrechen",
  "GroupMembers.removeConfirmation":
    "Die Person verliert sofort den Zugriff, auf allen Geräten. Was sie geschrieben hat, bleibt in der Gruppe. Ist das ihre einzige Gruppe, bekommt sie eine neue, leere Gruppe namens „Personal“. Hat sie noch einen Einladungslink, kann sie damit über ein anderes Benutzerkonto wieder beitreten – ziehe also auch diese Links zurück.",
  "GroupMembers.loadFailed": "Die Mitglieder konnten nicht geladen werden",
  "GroupMembers.roleFailed": "Die Rolle konnte nicht geändert werden",
  "GroupMembers.removeFailed": "Das Mitglied konnte nicht entfernt werden",
  "GroupMembers.leaveFailed": "Du konntest die Gruppe nicht verlassen",
  "GroupMoveAll.explanation":
    "Alles aus „<value>{name}</value>“ wandert in die Gruppe, die du auswählst, auch Konten, Buchungen, Umbuchungen, Budgets, Sparziele, wiederkehrende Buchungen, Kategorien und Tags. Die Mitglieder dieser Gruppe sehen es dann nicht mehr, die Mitglieder der anderen Gruppe sehen es sofort. Gelöschte Buchungen und Umbuchungen wandern mit und lassen sich dort weiterhin wiederherstellen. Haben beide Gruppen ein Budget für dieselbe Kategorie und denselben Monat, bleibt nur das der anderen Gruppe. Geht etwas schief, wird nichts verschoben.",
  "GroupMoveAll.to": "Alles verschieben nach",
  "GroupMoveAll.cancel": "Abbrechen",
  "GroupMoveAll.moving": "Wird verschoben …",
  "GroupMoveAll.submit": "Alles verschieben",
  "GroupMoveAll.done":
    "Alles aus „<value>{from}</value>“ wurde nach „<value>{to}</value>“ verschoben.",
  "GroupMoveAll.doneUnnamed":
    "Alles aus „<value>{from}</value>“ wurde in die andere Gruppe verschoben.",
  "GroupMoveAll.includes": "Darunter: {items}.",
  "GroupMoveAll.deletedEntries":
    "Gelöschte Buchungen und Umbuchungen sind mit umgezogen und mitgezählt.",
  "GroupMoveAll.deletedNotes":
    "Gelöschte Notizen bleiben in dieser Gruppe und verschwinden mit ihr, wenn du sie löschst.",
  "GroupMoveAll.categoriesMerged": {
    "one": "{count} Kategorie gab es in beiden Gruppen, es gibt sie jetzt nur noch einmal.",
    "other": "{count} Kategorien gab es in beiden Gruppen, jede gibt es jetzt nur noch einmal.",
  },
  "GroupMoveAll.limitsKept": {
    "one":
      "Bei {count} Kategorie hatten beide Gruppen ein Budget für denselben Monat. In diesen Monaten gilt das Budget der anderen Gruppe.",
    "other":
      "Bei {count} Kategorien hatten beide Gruppen ein Budget für denselben Monat. In diesen Monaten gilt das Budget der anderen Gruppe.",
  },
  "GroupMoveAll.keep": "Gruppe behalten",
  "GroupMoveAll.delete": "„{name}“ löschen …",
  "GroupMoveAll.failed": "Die Daten konnten nicht verschoben werden",
  "GroupPicker.label": "Gruppe: {name}",
  "GroupPicker.choose": "Gruppe auswählen",
  "GroupPicker.tip": "{name} · {role}",
  "GroupPicker.menu": "Gruppe wechseln",
  "GroupPicker.all": "Alle Gruppen",
  "GroupPicker.new": "Neue Gruppe",
  "GroupPicker.sheetHeading": "Gruppe",
  "GroupTransfer.explanation":
    "Die Person wird Inhaber, und du wirst Admin. Nur der Inhaber kann die Gruppe löschen, ihren Tarif verwalten oder sie weiter übertragen. Bevor du dein Benutzerkonto löschen kannst, musst du jede Gruppe übertragen, die du mit anderen teilst.",
  "GroupTransfer.subscription":
    "Dein Abo endet am Ende des aktuellen Abrechnungszeitraums, und der neue Inhaber wählt einen Tarif.",
  "GroupTransfer.newOwner": "Neuer Inhaber",
  "GroupTransfer.typeName": "Gib „{name}“ zur Bestätigung ein",
  "GroupTransfer.password": "Dein Passwort",
  "GroupTransfer.cancel": "Abbrechen",
  "GroupTransfer.transferring": "Wird übertragen …",
  "GroupTransfer.transfer": "Inhaberschaft übertragen",
  "GroupTransfer.failed": "Die Gruppe konnte nicht übertragen werden",
  "GroupTransfer.unreachable": "Der Server ist nicht erreichbar. Versuche es noch einmal.",
  "GroupTransfer.tooManyAttempts":
    "Zu viele Versuche. Warte ein paar Minuten und versuche es dann noch einmal.",
  "GroupTransfer.somethingWrong":
    "Die Inhaberschaft konnte nicht übertragen werden. Versuche es noch einmal.",
  "Groups.title": "Gruppen",
  "Groups.new": "Neue Gruppe",
  "Groups.import": "Gruppe importieren …",
  "Groups.loading": "Gruppen werden geladen …",
  "Groups.retry": "Erneut versuchen",
  "Groups.empty": "Noch keine Gruppen",
  "Groups.emptyHint":
    "Alles, was du in eine Gruppe legst, teilst du mit den Leuten, die du einlädst.",
  "Groups.listLabel": "Deine Gruppen",
  "Groups.deleted": "Gelöschte Gruppen ({count})",
  "Groups.deletedHint": {
    "one":
      "Eine gelöschte Gruppe kannst du samt Inhalt noch {count} Tag lang wiederherstellen. Danach ist sie endgültig gelöscht.",
    "other":
      "Eine gelöschte Gruppe kannst du samt Inhalt noch {count} Tage lang wiederherstellen. Danach ist sie endgültig gelöscht.",
  },
  "Groups.restorableUntil": "Wiederherstellbar bis <value>{date}</value>",
  "Groups.restore": "Wiederherstellen",
  "Groups.restoreNamed": "{name} wiederherstellen",
  "Groups.restoring": "Wird wiederhergestellt …",
  "Groups.onlyYou": "Nur du",
  "Groups.members": {
    "one": "{count} Mitglied",
    "other": "{count} Mitglieder",
  },
  "Groups.current": "Aktuell",
  "Groups.currentNamed": "{name}, aktuelle Gruppe",
  "Groups.roleViewer": "Betrachter",
  "Groups.roleEditor": "Bearbeiter",
  "Groups.roleAdmin": "Admin",
  "Groups.roleOwner": "Inhaber",
  "Groups.loadFailed":
    "Wir konnten deine Gruppen nicht laden. Prüfe deine Verbindung und versuche es noch einmal.",
  "Groups.deleteFailed": "Die Gruppe konnte nicht gelöscht werden",
  "Groups.restoreFailed": "Die Gruppe konnte nicht wiederhergestellt werden",
  "InvitationNew.back": "Zurück zu den Mitgliedern",
  "InvitationNew.offline":
    "Zum Erstellen einer Einladung brauchst du eine Verbindung. Versuche es noch einmal, wenn du wieder online bist.",
  "InvitationNew.offlineTitle": "Du bist offline",
  "InvitationNew.copyTitle": "Kopiere deinen Einladungslink",
  "InvitationNew.title": "Neue Einladung",
  "InvitationNew.notAllowed": "Nur Admins und der Inhaber können Leute einladen.",
  "InvitationNew.backToGroup": "Zurück zur Gruppe",
  "InvitationNew.loading": "Gruppe wird geladen …",
  "InvitationNew.missing": "Diese Gruppe gibt es nicht.",
  "InvitationNew.missingHint": "Vielleicht wurde sie gelöscht, oder du bist kein Mitglied.",
  "InvitationNew.backToGroups": "Zurück zu den Gruppen",
  "InvitationNew.leaveTitle": "Gehen, ohne zu kopieren?",
  "InvitationNew.leaveMessage": "Diesen Link kannst du danach nicht mehr sehen.",
  "InvitationNew.leave": "Gehen",
  "InvitationNew.stay": "Bleiben",
  "InvitationNew.discardTitle": "Änderungen verwerfen?",
  "InvitationNew.discardMessage": "Du hast diese Einladung noch nicht erstellt.",
  "InvitationNew.discardLeave": "Änderungen verwerfen",
  "InvitationNew.discardStay": "Weiter bearbeiten",
  "GroupBillingPanel.planFree": "Free",
  "GroupBillingPanel.noPlan": "<plan>Kein Tarif</plan>",
  "GroupBillingPanel.paymentFailed": {
    "one":
      "Eine Zahlung ist fehlgeschlagen. Damit du {plan} behältst, aktualisiere deine Karte über „Karte ändern“ innerhalb von {count} Tag, bis zum {date}.",
    "other":
      "Eine Zahlung ist fehlgeschlagen. Damit du {plan} behältst, aktualisiere deine Karte über „Karte ändern“ innerhalb von {count} Tagen, bis zum {date}.",
  },
  "GroupBillingPanel.paymentFailedFree":
    "Eine Zahlung ist fehlgeschlagen, deshalb ist die Gruppe jetzt im kostenlosen Tarif. Aktualisiere deine Karte über „Karte ändern“, um {plan} zurückzubekommen.",
  "GroupBillingPanel.paymentFailedNoPlan":
    "Eine Zahlung ist fehlgeschlagen, deshalb hat die Gruppe keinen Tarif mehr. Aktualisiere deine Karte über „Karte ändern“, um {plan} zurückzubekommen.",
  "GroupBillingPanel.offline": "Der Server ist nicht erreichbar. Versuche es noch einmal.",
  "GroupBillingPanel.unreadable": "Der Tarif konnte nicht geladen werden",
  "GroupBillingPanel.unsafePage":
    "Der Zahlungsanbieter hat eine Adresse zurückgeschickt, die diese App nicht öffnet.",
  "GroupBillingPanel.checkoutUnreachable":
    "Die Bezahlseite von Stripe konnte nicht geöffnet werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "GroupBillingPanel.portalUnreachable":
    "Die Abrechnungsseite von Stripe konnte nicht geöffnet werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "GroupBillingPanel.title": "Abrechnung",
  "GroupBillingPanel.description":
    "Was <group>{group}</group> zahlt. Die Abrechnung läuft über Stripe.",
  "GroupBillingPanel.loading": "Tarif wird geladen",
  "GroupBillingPanel.statusTrial": "Testphase",
  "GroupBillingPanel.statusRenews": "Verlängert sich am {date}",
  "GroupBillingPanel.statusEnds": "Endet am {date}",
  "GroupBillingPanel.statusPaymentFailed": "Zahlung fehlgeschlagen",
  "GroupBillingPanel.off": "Alle Gruppen sind im kostenlosen Tarif.",
  "GroupBillingPanel.ownerOnly":
    "Nur <name>{name}</name>, der Inhaber der Gruppe, kann ihren Tarif ändern oder Rechnungen sehen.",
  "GroupBillingPanel.ownerOnlyUnknown":
    "Nur der Inhaber der Gruppe kann ihren Tarif ändern oder Rechnungen sehen.",
  "GroupBillingPanel.price": "{plan} kostet {price} pro Mitglied und Monat.",
  "GroupBillingPanel.priceForGroup": {
    "one": "Mit {count} Mitglied würde <group>{group}</group> {total} im Monat zahlen.",
    "other": "Mit {count} Mitgliedern würde <group>{group}</group> {total} im Monat zahlen.",
  },
  "GroupBillingPanel.opening": "Stripe wird geöffnet …",
  "GroupBillingPanel.opensStripe": "(öffnet Stripe)",
  "GroupBillingPanel.startTrial": {
    "one": "{count} Tag kostenlos testen",
    "other": "{count} Tage kostenlos testen",
  },
  "GroupBillingPanel.upgrade": "Auf {plan} upgraden",
  "GroupBillingPanel.trialUsedOn":
    "Du hast deine kostenlose Testphase schon für die Gruppe <name>{name}</name> genutzt.",
  "GroupBillingPanel.trialUsed":
    "Du hast deine kostenlose Testphase schon für eine andere Gruppe genutzt.",
  "GroupBillingPanel.finePrint":
    "Monatliche Abrechnung pro Mitglied. Jederzeit kündbar, {plan} bleibt bis zum Ende des Zeitraums.",
  "GroupBillingPanel.trialEnds": {
    "one": "Die Testphase endet in {count} Tag, am {date}.",
    "other": "Die Testphase endet in {count} Tagen, am {date}.",
  },
  "GroupBillingPanel.trialThen":
    "Danach zahlt <group>{group}</group> {total} im Monat, wenn du nicht kündigst.",
  "GroupBillingPanel.seats": {
    "one": "{total} im Monat, für {count} Mitglied zu je {price}, den Inhaber eingerechnet.",
    "other": "{total} im Monat, für {count} Mitglieder zu je {price}, den Inhaber eingerechnet.",
  },
  "GroupBillingPanel.ending":
    "{plan} endet am {date}. Danach wechselt die Gruppe in den kostenlosen Tarif.",
  "GroupBillingPanel.endingNoDate":
    "{plan} endet mit diesem Zeitraum. Danach wechselt die Gruppe in den kostenlosen Tarif.",
  "GroupBillingPanel.endingNoPlan":
    "{plan} endet am {date}. Danach hat die Gruppe keinen Tarif mehr.",
  "GroupBillingPanel.endingNoDateNoPlan":
    "{plan} endet mit diesem Zeitraum. Danach hat die Gruppe keinen Tarif mehr.",
  "GroupBillingPanel.renew": "{plan} verlängern",
  "GroupBillingPanel.gift": "Dieser Tarif ist ein Geschenk bis zum {date}.",
  "GroupBillingPanel.giftNoEnd": "Dieser Tarif ist ein Geschenk ohne Enddatum.",
  "GroupBillingPanel.planHeading": "Tarif <plan>{plan}</plan>",
  "GroupBillingPanel.confirming":
    "Stripe bestätigt gerade deinen Tarif. Diese Seite aktualisiert sich von selbst.",
  "GroupBillingPanel.paymentMethod": "Zahlungsmethode",
  "GroupBillingPanel.paymentMethodText": "Die Karte, die Stripe für diesen Tarif belastet.",
  "GroupBillingPanel.changeCard": "Karte ändern",
  "GroupBillingPanel.invoices": "Rechnungen",
  "GroupBillingPanel.invoicesText":
    "Rechnungen und Belege für den Tarif zum Ansehen oder Herunterladen.",
  "GroupBillingPanel.viewInvoices": "Rechnungen ansehen",
  "GroupBillingPanel.cancelTitle": "{plan} kündigen",
  "GroupBillingPanel.cancelFree": "Wenn du vor dem {date} kündigst, zahlst du nichts.",
  "GroupBillingPanel.cancelKeep": "{plan} bleibt dir bis zum Ende des Zeitraums.",
  "GroupBillingPanel.cancelPlan": "Tarif kündigen",
  "GroupBillingPanel.periodTitle": "Abrechnungszeitraum",
  "GroupBillingPanel.monthly": "Monatlich",
  "GroupBillingPanel.yearly": "Jährlich",
  "GroupBillingPanel.priceYear": "{plan} kostet {price} pro Mitglied und Jahr.",
  "GroupBillingPanel.priceForGroupYear": {
    "one": "Mit {count} Mitglied würde <group>{group}</group> {total} im Jahr zahlen.",
    "other": "Mit {count} Mitgliedern würde <group>{group}</group> {total} im Jahr zahlen.",
  },
  "GroupBillingPanel.saving": "{amount} weniger als bei monatlicher Zahlung.",
  "GroupBillingPanel.savingMember": "{amount} weniger pro Mitglied als bei monatlicher Zahlung.",
  "GroupBillingPanel.finePrintYear":
    "Jährliche Abrechnung pro Mitglied. Jederzeit kündbar, {plan} bleibt bis zum Ende des Zeitraums.",
  "GroupBillingPanel.trialThenYear":
    "Danach zahlt <group>{group}</group> {total} im Jahr, wenn du nicht kündigst.",
  "GroupBillingPanel.seatsYear": {
    "one": "{total} im Jahr, für {count} Mitglied zu je {price}, den Inhaber eingerechnet.",
    "other": "{total} im Jahr, für {count} Mitglieder zu je {price}, den Inhaber eingerechnet.",
  },
  "GroupBillingPanel.periodMonthly":
    "Du zahlst monatlich. Jährlich kostet es {price} im Jahr, {saving} weniger.",
  "GroupBillingPanel.periodYearly": "Du zahlst jährlich. Monatlich kostet es {price} im Monat.",
  "GroupBillingPanel.periodHint": "Stripe zeigt dir vor dem Bestätigen, was du heute zahlst.",
  "GroupBillingPanel.switchYearly": "Zu jährlich wechseln",
  "GroupBillingPanel.switchMonthly": "Zu monatlich wechseln",
  "GroupBillingPanel.startHeading": "Starte mit <plan>{plan}</plan>",
  "GroupBillingPanel.unitMonth": "im Monat",
  "GroupBillingPanel.unitYear": "im Jahr",
  "GroupBillingPanel.unitMemberMonth": "pro Mitglied und Monat",
  "GroupBillingPanel.unitMemberYear": "pro Mitglied und Jahr",
  "FoundingPrice.offer": "Gründerpreis: noch {count} von {places} Plätzen frei.",
  "FoundingPrice.offerKept": "Er bleibt, solange du bei diesem Abrechnungszeitraum bleibst.",
  "FoundingPrice.regular": "regulärer Preis",
  "FoundingPrice.month": "{price} im Monat",
  "FoundingPrice.year": "{price} im Jahr",
  "FoundingPrice.memberMonth": "{price} pro Mitglied und Monat",
  "FoundingPrice.memberYear": "{price} pro Mitglied und Jahr",
  "FoundingPrice.keptMonth": "Gründerpreis. Er bleibt, solange du monatlich zahlst.",
  "FoundingPrice.keptYear": "Gründerpreis. Er bleibt, solange du jährlich zahlst.",
  "FoundingPrice.soldOutTitle": "Keine Gründerplätze mehr frei",
  "FoundingPrice.soldOutText":
    "Der letzte Platz wurde vergeben, bevor sich deine Zahlung öffnete. {plan} kostet jetzt {amount}. Dir wurde nichts berechnet.",
  "FoundingPrice.holdFailed": "Wir konnten keinen Platz reservieren. Versuch es noch einmal.",
  "FoundingPrice.continueAt": "Weiter für {amount}",
  "FoundingPrice.periodMonthly": "Du zahlst monatlich. Jährlich kostet es {price} im Jahr.",
  "FoundingPrice.switchWarning": "Mit dem Wechsel verlierst du den Gründerpreis endgültig.",
  "FoundingPrice.cancelWarning": "Wenn du später neu abonnierst, zahlst du den regulären Preis.",
  "FoundingPrice.renew": "Verlängere vor dem {date}, um {amount} zu behalten.",
  "GroupBillingPanel.wholeGroup": {
    "one": "Für die ganze Gruppe, bis zu {count} Mitglied.",
    "other": "Für die ganze Gruppe, bis zu {count} Mitglieder.",
  },
  "GroupBillingPanel.wholeGroupNoCap": "Für die ganze Gruppe.",
  "GroupBillingPanel.continueToPayment": "Weiter zur Zahlung",
  "GroupBillingPanel.priceFlat": "{plan} kostet {price} im Monat für die ganze Gruppe.",
  "GroupBillingPanel.priceFlatYear": "{plan} kostet {price} im Jahr für die ganze Gruppe.",
  "GroupBillingPanel.finePrintFlat":
    "Monatliche Abrechnung. Jederzeit kündbar, {plan} bleibt bis zum Ende des Zeitraums.",
  "GroupBillingPanel.finePrintFlatYear":
    "Jährliche Abrechnung. Jederzeit kündbar, {plan} bleibt bis zum Ende des Zeitraums.",
  "GroupBillingPanel.refund": {
    "one":
      "Anders überlegt? Melde dich innerhalb von {count} Tag und du bekommst den vollen Betrag zurück.",
    "other":
      "Anders überlegt? Melde dich innerhalb von {count} Tagen und du bekommst den vollen Betrag zurück.",
  },
  "GroupBillingPanel.yearlyOffer": "Oder {price} im Jahr, {amount} weniger.",
  "GroupBillingPanel.yearlyOfferMember":
    "Oder {price} pro Mitglied und Jahr, also {amount} weniger pro Mitglied.",
  "GroupBillingPanel.continueToPaymentYear": "Weiter zur jährlichen Zahlung",
  "GroupBillingPanel.upgradeYear": "Jährlich auf {plan} upgraden",
  "GroupBillingPanel.renewsYear": "Heute {amount}, danach {amount} jedes Jahr, bis du kündigst.",
  "GroupBillingPanel.renewsYearTrial": {
    "one": "{count} Tag kostenlos, danach {amount} jedes Jahr, bis du kündigst.",
    "other": "{count} Tage kostenlos, danach {amount} jedes Jahr, bis du kündigst.",
  },
  "GroupBillingPanel.joinInstead":
    "Du möchtest der Gruppe einer anderen Person beitreten? Bitte ihren Inhaber um einen Einladungslink, statt selbst zu bezahlen.",
  "ReferralLink.title": "Freunde einladen",
  "ReferralLink.description":
    "Teile deinen Link. Wenn sich jemand darüber registriert und bezahlt, bekommt ihr beide einen Monat gratis.",
  "ReferralLink.label": "Dein Empfehlungslink",
  "ReferralLink.copy": "Link kopieren",
  "ReferralLink.copied": "Link kopiert",
  "GroupPurchases.title": "Einmalkäufe",
  "GroupPurchases.description": "Du zahlst jeweils nur einmal. Danach wird nichts mehr abgebucht.",
  "GroupPurchases.bought": "Das hat <group>{group}</group> gekauft.",
  "GroupPurchases.boughtMember":
    "Das hat <group>{group}</group> gekauft. Nur der Inhaber der Gruppe kann etwas kaufen.",
  "GroupPurchases.buy": "Kaufen",
  "GroupPurchases.buyLabel": "{product} kaufen (öffnet Stripe)",
  "GroupPurchases.total": "Stripe zeigt dir den Gesamtbetrag, bevor du bezahlst.",
  "GroupPurchases.history": "Bisherige Käufe",
  "GroupPurchases.confirming":
    "Wenn du bezahlt hast, erscheint dein Kauf hier, sobald Stripe die Zahlung bestätigt. Das kann einige Tage dauern. Prüfe vor einer erneuten Zahlung deine Kaufhistorie.",
  "GroupPurchases.checkHistory": "Sieh dir die letzten Käufe von „{group}“ an.",
  "PurchaseList.credits": "Guthabenpaket",
  "PurchaseList.times": "× {count}",
  "PurchaseList.refunded": "Erstattet am {date}",
  "PlanOffer.heading": "{name}, einmal bezahlt",
  "PlanOffer.covers": {
    "one":
      "Alles aus dem Abo, für die ganze Gruppe, bis zu {count} Mitglied. Einmal zahlen, ohne Verlängerung.",
    "other":
      "Alles aus dem Abo, für die ganze Gruppe, bis zu {count} Mitglieder. Einmal zahlen, ohne Verlängerung.",
  },
  "PlanOffer.coversNoCap":
    "Alles aus dem Abo, für die ganze Gruppe. Einmal zahlen, ohne Verlängerung.",
  "PlanOffer.until": "{now} bis {date} (UTC), danach {price}.",
  "PlanOffer.onSaleUntil": "{now} bis {date} (UTC).",
  "PlanOffer.subscribed":
    "Wenn du das kaufst, endet dein Abo zum Ende des laufenden Zeitraums und wird nicht erneut abgebucht.",
  "PlanOffer.subscribedUntil":
    "Wenn du das kaufst, endet dein Abo am {date} und wird nicht erneut abgebucht.",
  "PlanOffer.alreadyCancelled":
    "Dein Abo ist bereits gekündigt und endet am {date}. Es wird nicht erneut abgebucht.",
  "PlanOffer.pastDue":
    "Wenn du das kaufst, endet dein Abo am {date} und verlängert sich nicht. Bis dahin kann Stripe noch versuchen, die fehlgeschlagene Zahlung einzuziehen.",
  "PlanOffer.confirming":
    "Wenn du bezahlt hast, aktualisiert sich diese Seite von selbst, sobald Stripe die Zahlung bestätigt. Das kann einige Tage dauern, also bezahle nicht noch einmal.",
  "PlanOffer.done": "Zahlung bestätigt",
  "PlanOffer.doneText": "„{group}“ hat jetzt den Tarif {plan}.",
  "PlanOffer.buy": "{product} kaufen",
  "OwnedPlan.text": "Einmal bezahlt, ohne Verlängerung.",
  "OwnedPlan.ending": "Dein Abo endet am {date} und wird nicht erneut abgebucht.",
  "OwnedPlan.cancel": "Du hast {plan} bereits gekauft, durch eine Kündigung verlierst du nichts.",
  "PurchaseList.quantity": "Anzahl: {count}",
  "PurchaseList.limit": {
    "one": "Nur der neueste Kauf wird angezeigt.",
    "other": "Nur die neuesten {count} Käufe werden angezeigt.",
  },
  "HomeView.opening": "App wird geöffnet …",
  "GroupBillingView.trialStarted": {
    "one": "Deine {count}-tägige Testphase für {plan} hat begonnen",
    "other": "Deine {count}-tägige Testphase für {plan} hat begonnen",
  },
  "GroupBillingView.trialUntil": "„{group}“ hat {plan} bis zum {date}.",
  "GroupBillingView.paid": "Du hast jetzt {plan}",
  "GroupBillingView.paidText": "Stripe hat die Zahlung für „{group}“ bestätigt.",
  "NotificationsScreen.loadFailed": "Die Benachrichtigungen konnten nicht geladen werden",
  "NotificationsScreen.loadMoreFailed": "Weitere Benachrichtigungen konnten nicht geladen werden",
  "NotificationsScreen.readFailed": "Die Benachrichtigung konnte nicht als gelesen markiert werden",
  "NotificationsScreen.readAllFailed":
    "Die Benachrichtigungen konnten nicht als gelesen markiert werden",
  "NotificationsScreen.invitedViewer":
    "Du wurdest als Betrachter in „<group>{group}</group>“ eingeladen.",
  "NotificationsScreen.invitedEditor":
    "Du wurdest als Bearbeiter in „<group>{group}</group>“ eingeladen.",
  "NotificationsScreen.invitedAdmin":
    "Du wurdest als Admin in „<group>{group}</group>“ eingeladen.",
  "NotificationsScreen.invitedOwner":
    "Du wurdest als Inhaber in „<group>{group}</group>“ eingeladen.",
  "NotificationsScreen.invitedMember":
    "Du wurdest als Mitglied in „<group>{group}</group>“ eingeladen.",
  "NotificationsScreen.roleViewer": "Du bist jetzt Betrachter in „<group>{group}</group>“.",
  "NotificationsScreen.roleEditor": "Du bist jetzt Bearbeiter in „<group>{group}</group>“.",
  "NotificationsScreen.roleAdmin": "Du bist jetzt Admin in „<group>{group}</group>“.",
  "NotificationsScreen.roleOwner": "Du bist jetzt Inhaber von „<group>{group}</group>“.",
  "NotificationsScreen.roleMember": "Du bist jetzt Mitglied in „<group>{group}</group>“.",
  "NotificationsScreen.invited": "Du wurdest in „<group>{group}</group>“ eingeladen.",
  "NotificationsScreen.invitedUnnamed": "Du wurdest in eine Gruppe eingeladen.",
  "NotificationsScreen.roleChanged": "Deine Rolle in „<group>{group}</group>“ hat sich geändert.",
  "NotificationsScreen.roleChangedUnnamed": "Deine Rolle in einer Gruppe hat sich geändert.",
  "NotificationsScreen.removed": "Du wurdest aus „<group>{group}</group>“ entfernt.",
  "NotificationsScreen.removedUnnamed": "Du wurdest aus einer Gruppe entfernt.",
  "NotificationsScreen.owned": "„<group>{group}</group>“ gehört jetzt dir.",
  "NotificationsScreen.ownedUnnamed": "Dir gehört jetzt eine Gruppe.",
  "NotificationsScreen.reminderFirstNote":
    "Behalte die Notiz, die du gerade geschrieben hast. Noch liegt sie nur in diesem Browser. Füge eine Anmeldemethode hinzu, um sie auf jedem Gerät zu öffnen.",
  "NotificationsScreen.reminderThirdVisit":
    "Dieses Benutzerkonto auch auf deinen anderen Geräten nutzen? Gerade kann es nur dieser Browser öffnen. Füge eine Anmeldemethode hinzu, dann geht es überall.",
  "NotificationsScreen.reminderInvite":
    "Füge eine Anmeldemethode hinzu, um Leute einzuladen – sie sehen, wer sie eingeladen hat. Lade sie dann über die Einstellungen der Gruppe ein.",
  "NotificationsScreen.reminderKeep":
    "Füge eine Anmeldemethode hinzu, um dein Benutzerkonto zu behalten.",
  "NotificationsScreen.exportReady": "Deine Daten sind bereit. Lade sie in deinem Profil herunter.",
  "NotificationsScreen.exportReadyUntil":
    "Deine Daten sind bereit. Lade sie bis zum {date} in deinem Profil herunter.",
  "NotificationsScreen.unknown": "Du hast eine neue Benachrichtigung.",
  "NotificationsScreen.billDue": {
    "one":
      "<title>{title}</title>, {amount}, ist in {count} Tag in „<group>{group}</group>“ fällig.",
    "other":
      "<title>{title}</title>, {amount}, ist in {count} Tagen in „<group>{group}</group>“ fällig.",
  },
  "NotificationsScreen.billToday":
    "<title>{title}</title>, {amount}, ist heute in „<group>{group}</group>“ fällig.",
  "NotificationsScreen.budgetLeft":
    "In „<group>{group}</group>“ bleiben diesen Monat noch {amount} zum Ausgeben.",
  "NotificationsScreen.budgetOver":
    "„<group>{group}</group>“ liegt diesen Monat {amount} über dem Budget.",
  "NotificationsScreen.title": "Benachrichtigungen",
  "NotificationsScreen.unread": {
    "one": "{count} ungelesen",
    "other": "{count} ungelesen",
  },
  "NotificationsScreen.readAll": "Alle als gelesen markieren",
  "NotificationsScreen.loading": "Wird geladen …",
  "NotificationsScreen.empty": "Alles erledigt.",
  "NotificationsScreen.emptyText": "Einladungen und Änderungen an deinen Gruppen erscheinen hier.",
  "NotificationsScreen.loadMore": "Mehr laden",
  "NotificationsScreen.unreadMark": "Ungelesen:",
  "OnboardingCard.failed": "Das konnte nicht gespeichert werden. Versuche es noch einmal.",
  "OnboardingCard.emailTitle": "Bestätige deine E-Mail-Adresse",
  "OnboardingCard.emailText":
    "Gib den Code ein, den wir dir geschickt haben – dann kannst du dein Passwort zurücksetzen, falls du es einmal vergisst.",
  "OnboardingCard.emailAction": "E-Mail-Adresse bestätigen",
  "OnboardingCard.noteTitle": "Schreib deine erste Notiz",
  "OnboardingCard.noteText": "Die Willkommensnotiz ist von uns. Schreib jetzt eine eigene.",
  "OnboardingCard.noteAction": "Notiz schreiben",
  "OnboardingCard.inviteTitle": "Lade jemanden in deine Gruppe ein",
  "OnboardingCard.inviteDemoTitle":
    "Lade jemanden in deine Gruppe ein. Deine Beispielgruppe hat schon Mitglieder.",
  "OnboardingCard.inviteText":
    "Die Person sieht dieselben Notizen live, mit der Rolle, die du ihr gibst.",
  "OnboardingCard.inviteTextPlain":
    "Die Person sieht die Änderungen der Gruppe live, mit der Rolle, die du ihr gibst.",
  "OnboardingCard.inviteAction": "Jemanden einladen",
  "OnboardingCard.notificationsTitle": "Benachrichtigungen einschalten",
  "OnboardingCard.notificationsText": "Erfahre von Änderungen, auch wenn die App geschlossen ist.",
  "OnboardingCard.notificationsAction": "Benachrichtigungen einschalten",
  "OnboardingCard.currencyTitle": "Wähle deine Hauptwährung",
  "OnboardingCard.currencyText":
    "Alle Summen erscheinen in dieser einen Währung. Bis du eine wählst, ist es der Euro.",
  "OnboardingCard.currencyAction": "Währung wählen",
  "OnboardingCard.twoFactorTitle": "Zwei-Faktor-Schutz einrichten",
  "OnboardingCard.twoFactorText":
    "Eine Authenticator-App schützt dein Benutzerkonto, selbst wenn dein Passwort in falsche Hände gerät.",
  "OnboardingCard.twoFactorAction": "Zwei-Faktor-Schutz einrichten",
  "OnboardingCard.tourTransactionsTitle": "Buchungen",
  "OnboardingCard.tourTransactionsText":
    "Geld, das hinaus- oder hereinging, Tag für Tag. Drücke auf jeder Seite T, um eine Buchung hinzuzufügen.",
  "OnboardingCard.tourGroupsTitle": "Gruppen",
  "OnboardingCard.tourGroupsText":
    "Notizen gehören zu Gruppen. Hier erstellst du Gruppen, lädst Leute ein und legst ihre Rollen fest.",
  "OnboardingCard.tourGroupsTextPlain":
    "Hier erstellst du Gruppen, lädst Leute ein und legst ihre Rollen fest.",
  "OnboardingCard.tourNotificationsTitle": "Benachrichtigungen",
  "OnboardingCard.tourNotificationsText":
    "Was passiert ist, während du weg warst – zum Beispiel eine Einladung.",
  "OnboardingCard.tourProfileTitle": "Profil",
  "OnboardingCard.tourProfileText":
    "Dein Benutzerkonto: dein Name, Passwort, Zwei-Faktor-Schutz und Geräte, das Design und „Abmelden“.",
  "OnboardingCard.goTo": "{place} öffnen",
  "OnboardingCard.goToHighlighted": "Hervorgehobenes Element öffnen",
  "OnboardingCard.title": "Los geht’s",
  "OnboardingCard.tourOffer": "Neu hier? Mach eine kurze Tour.",
  "OnboardingCard.tourStart": "Tour starten",
  "OnboardingCard.tourSkip": "Tour überspringen",
  "OnboardingCard.keep": "Benutzerkonto behalten",
  "OnboardingCard.keepText":
    "Füge eine Anmeldemethode hinzu, dann kannst du dieses Benutzerkonto auf jedem Gerät öffnen.",
  "OverviewScreen.last7Days": "Letzte 7 Tage",
  "OverviewScreen.last30Days": "Letzte 30 Tage",
  "OverviewScreen.last90Days": "Letzte 90 Tage",
  "OverviewScreen.last12Months": "Letzte 12 Monate",
  "OverviewScreen.thisMonth": "Dieser Monat",
  "OverviewScreen.lastMonth": "Letzter Monat",
  "OverviewScreen.custom": "Eigener Zeitraum …",
  "OverviewScreen.period": {
    "one": "{range}, verglichen mit dem Tag davor",
    "other": "{range}, verglichen mit den {count} Tagen davor",
  },
  "OverviewScreen.title": "Übersicht",
  "OverviewScreen.customise": "Übersicht anpassen",
  "OverviewScreen.reset": "Layout zurücksetzen",
  "OverviewScreen.copyLink": "Link zu dieser Ansicht kopieren",
  "OverviewScreen.loading": "Gruppe wird geladen …",
  "OverviewScreen.missing": "Diese Gruppe gibt es nicht.",
  "OverviewScreen.backToGroups": "Zurück zu den Gruppen",
  "OverviewScreen.emptyGroup": "Noch keine Notizen in {group}",
  "OverviewScreen.emptyGroupText":
    "Die Übersicht füllt sich, sobald Leute in der Gruppe Notizen anlegen.",
  "OverviewScreen.newNote": "Neue Notiz",
  "OverviewScreen.choosePlanText": "Wähle einen Tarif, um Konten und Buchungen hinzuzufügen.",
  "OverviewScreen.choosePlan": "Tarif wählen",
  "OverviewScreen.allHidden": "Alle Widgets sind ausgeblendet",
  "OverviewScreen.allHiddenText": "Wähle aus, welche du sehen willst.",
  "OverviewScreen.noWidgets": "Noch nichts zu sehen",
  "OverviewScreen.noWidgetsText": "Hier erscheinen die Widgets für {group}.",
  "OverviewScreen.gridLabel": "Übersicht von {group}",
  "OverviewScreen.customiseText":
    "Wähle, welche Widgets du siehst und in welcher Reihenfolge. Dein Layout gilt auch auf deinen anderen Geräten.",
  "OverviewScreen.widgets": "Widgets",
  "OverviewScreen.customRange": "Eigener Zeitraum",
  "OverviewScreen.rangeTooLong": "Wähle einen Zeitraum von höchstens einem Jahr.",
  "OverviewScreen.asOf": "Stand: {time}",
  "OverviewScreen.zoneNote": "Ortszeit {city}",
  "OverviewScreen.rates":
    "Andere Währungen zum jeweiligen Tageskurs umgerechnet, zuletzt vom {date}",
  "OverviewScreen.hide": "Widget ausblenden",
  "OverviewView.opening": "Übersicht wird geöffnet …",
  "OverviewView.saveFailed":
    "Dein Layout konnte nicht gespeichert werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "OverviewView.undo": "Rückgängig",
  "OverviewView.widget": "Widget",
  "OverviewView.hidden": "{widget} ausgeblendet.",
  "OverviewView.restored": "Standardlayout wiederhergestellt.",
  "OverviewView.linkCopied": "Link kopiert",
  "PlanRefusalNotice.notesTitle": "{group} hat das Notizlimit erreicht",
  "PlanRefusalNotice.notesTitleUnnamed": "Diese Gruppe hat das Notizlimit erreicht",
  "PlanRefusalNotice.membersTitle": "{group} hat das Mitgliederlimit erreicht",
  "PlanRefusalNotice.membersTitleUnnamed": "Diese Gruppe hat das Mitgliederlimit erreicht",
  "PlanRefusalNotice.filesTitle": "{group} hat das Dateilimit erreicht",
  "PlanRefusalNotice.filesTitleUnnamed": "Diese Gruppe hat das Dateilimit erreicht",
  "PlanRefusalNotice.storageTitle": "Der Speicher von {group} ist voll",
  "PlanRefusalNotice.storageTitleUnnamed": "Der Speicher dieser Gruppe ist voll",
  "PlanRefusalNotice.accountsTitle": "{group} hat das Kontolimit erreicht",
  "PlanRefusalNotice.accountsTitleUnnamed": "Diese Gruppe hat das Kontolimit erreicht",
  "PlanRefusalNotice.notesText": {
    "one":
      "Ihr Tarif erlaubt höchstens {count} Notiz. Bestehende Notizen kannst du weiterhin lesen und bearbeiten.",
    "other":
      "Ihr Tarif erlaubt höchstens {count} Notizen. Bestehende Notizen kannst du weiterhin lesen und bearbeiten.",
  },
  "PlanRefusalNotice.accountsText": {
    "one":
      "Ihr Tarif erlaubt höchstens {count} Konto. Bestehende Konten kannst du weiterhin lesen und bearbeiten.",
    "other":
      "Ihr Tarif erlaubt höchstens {count} Konten. Bestehende Konten kannst du weiterhin lesen und bearbeiten.",
  },
  "PlanRefusalNotice.tooManyNotesTitle":
    "Diese Datei hat mehr Notizen, als in den Tarif von {group} passen",
  "PlanRefusalNotice.tooManyNotesTitleUnnamed":
    "Diese Datei hat mehr Notizen, als in den Tarif dieser Gruppe passen",
  "PlanRefusalNotice.tooManyNotesText": {
    "one": "Der Tarif erlaubt höchstens {count} Notiz. Es wurde nichts importiert.",
    "other": "Der Tarif erlaubt höchstens {count} Notizen. Es wurde nichts importiert.",
  },
  "PlanRefusalNotice.membersText": {
    "one": "Ihr Tarif erlaubt höchstens {count} Mitglied.",
    "other": "Ihr Tarif erlaubt höchstens {count} Mitglieder.",
  },
  "PlanRefusalNotice.filesText": {
    "one":
      "Ihr Tarif erlaubt höchstens {count} Datei in allen Notizen zusammen. Entferne eine Datei aus einer beliebigen Notiz, um Platz zu schaffen.",
    "other":
      "Ihr Tarif erlaubt höchstens {count} Dateien in allen Notizen zusammen. Entferne eine Datei aus einer beliebigen Notiz, um Platz zu schaffen.",
  },
  "PlanRefusalNotice.storageText": "Ihr Tarif hat keinen Platz für weitere Dateien.",
  "PlanRefusalNotice.rolesTitle": "Mitglieder hochstufen geht nur mit einem bezahlten Tarif",
  "PlanRefusalNotice.rolesText":
    "Im Tarif dieser Gruppe kannst du die Rolle eines Mitglieds herabstufen oder es entfernen, aber nicht hochstufen.",
  "PlanRefusalNotice.openBilling": "Reiter „Abrechnung“ öffnen",
  "PlanRefusalNotice.askOwner": "Bitte den Inhaber der Gruppe, den Tarif zu upgraden.",
  "PlanRefusalNotice.noPlanTitle": "{group} hat keinen bezahlten Tarif",
  "PlanRefusalNotice.noPlanTitleUnnamed": "Diese Gruppe hat keinen bezahlten Tarif",
  "PlanRefusalNotice.noPlanText": "Wähle einen Tarif, um etwas hinzuzufügen.",
  "PlanRefusalNotice.noNotesTitle": "Der Tarif von {group} enthält keine Notizen",
  "PlanRefusalNotice.noNotesTitleUnnamed": "Der Tarif dieser Gruppe enthält keine Notizen",
  "PlanRefusalNotice.noNotesText": "Wähle einen Tarif, um Notizen hinzuzufügen.",
  "PlanRefusalNotice.noMembersTitle": "Der Tarif von {group} enthält keine weiteren Mitglieder",
  "PlanRefusalNotice.noMembersTitleUnnamed":
    "Der Tarif dieser Gruppe enthält keine weiteren Mitglieder",
  "PlanRefusalNotice.noMembersText": "Wähle einen Tarif, um Mitglieder hinzuzufügen.",
  "PlanRefusalNotice.noFilesTitle": "Der Tarif von {group} enthält keine Dateien",
  "PlanRefusalNotice.noFilesTitleUnnamed": "Der Tarif dieser Gruppe enthält keine Dateien",
  "PlanRefusalNotice.noFilesText": "Wähle einen Tarif, um Dateien hinzuzufügen.",
  "GuestProfile.accountType": "Art des Benutzerkontos",
  "GuestProfile.guestAccount": "Gastkonto. Nur dieser Browser kann es öffnen.",
  "GuestProfile.methods": "Anmeldemethoden",
  "GuestProfile.noMethods": "Noch keine Anmeldemethoden",
  "GuestProfile.noMethodsText":
    "Füge eine hinzu, damit du dich auf einem anderen Gerät anmelden kannst.",
  "GuestProfile.danger": "Gefahrenbereich",
  "GuestProfile.deleteSummary": "Löscht dieses Gastkonto mit allem, was darin ist – sofort.",
  "GuestProfile.deleteTitle": "Dieses Gastkonto löschen?",
  "GuestProfile.deleteText":
    "Damit werden seine Gruppen mit allen Konten und Buchungen sofort gelöscht, und niemand kann sie zurückholen: Ein Gastkonto hat keine Anmeldemethode, über die es sich wiederherstellen ließe. Exportiere vorher eine Gruppe, wenn du eine Kopie willst.",
  "GuestProfile.typeWord": "Gib „{word}“ zur Bestätigung ein",
  "GuestProfile.deleteForGood": "Endgültig löschen",
  "GuestProfile.inviteTitle": "Zum Einladen brauchst du eine Anmeldemethode",
  "GuestProfile.inviteText":
    "Eingeladene sehen, wer sie eingeladen hat, und ein Gastkonto verschwindet, wenn die Daten dieses Browsers gelöscht werden. Füge zuerst eine Anmeldemethode hinzu.",
  "GuestProfile.pushTitle":
    "Für Benachrichtigungen auf diesem Gerät brauchst du eine Anmeldemethode",
  "GuestProfile.pushText": "Füge eine hinzu und schalte sie dann hier ein.",
  "GuestProfile.apiTokenTitle": "Für API-Tokens brauchst du eine Anmeldemethode",
  "GuestProfile.apiTokenText":
    "Ein Token öffnet dieses Benutzerkonto von außerhalb des Browsers. Füge zuerst eine Anmeldemethode hinzu.",
  "GuestProfile.uploadTitle": "Zum Importieren brauchst du eine Anmeldemethode",
  "GuestProfile.uploadText":
    "Füge deinem Benutzerkonto zuerst eine hinzu und importiere dann die Datei.",
  "GuestProfile.billingTitle": "Zum Bezahlen brauchst du eine Anmeldemethode",
  "GuestProfile.billingText":
    "Zahlungen gehören zu einem Benutzerkonto, bei dem du dich jederzeit wieder anmelden kannst. Füge zuerst eine Anmeldemethode hinzu.",
  "GuestProfile.telegramTitle": "Für Telegram brauchst du eine Anmeldemethode",
  "GuestProfile.telegramText":
    "Ein verknüpfter Chat handelt von außerhalb des Browsers in deinem Namen. Füge zuerst eine Anmeldemethode hinzu.",
  "GuestProfile.commentTitle": "Zum Kommentieren brauchst du eine Anmeldemethode",
  "GuestProfile.commentText":
    "Füge deinem Konto zuerst eine hinzu und schreibe dann deinen Kommentar.",
  "GuestProfile.otherTitle": "Dafür brauchst du eine Anmeldemethode",
  "GuestProfile.otherText":
    "Füge deinem Benutzerkonto zuerst eine hinzu und versuche es dann noch einmal.",
  "GuestProfile.notNow": "Nicht jetzt",
  "GuestScreens.keep": "Benutzerkonto behalten",
  "GuestScreens.createAccount": "Benutzerkonto erstellen",
  "GuestScreens.createInstead": "Lieber ein Benutzerkonto erstellen",
  "GuestScreens.tryTitle": "App ausprobieren",
  "GuestScreens.opening": "App wird geöffnet …",
  "GuestScreens.rateLimited": "Zu viele neue Benutzerkonten aus deinem Netzwerk",
  "GuestScreens.failed": "Die App konnte nicht geöffnet werden",
  "GuestScreens.failedText": "Prüfe deine Verbindung und versuche es noch einmal.",
  "GuestScreens.tryAgain": "Erneut versuchen",
  "GuestScreens.signedIn": "Du bist schon angemeldet",
  "GuestScreens.signedInText":
    "Dein Benutzerkonto ist in diesem Browser geöffnet. Melde dich zuerst ab, um die App als Gast auszuprobieren.",
  "GuestScreens.openApp": "App öffnen",
  "GuestScreens.off": "Erstelle ein Benutzerkonto, um loszulegen",
  "GuestScreens.offText": "Ohne Benutzerkonto ausprobieren geht hier nicht.",
  "GuestScreens.terms":
    "Wenn du fortfährst, stimmst du den <terms>Nutzungsbedingungen</terms> und der <privacy>Datenschutzerklärung</privacy> zu.",
  "GuestScreens.termsForBoth":
    "Wenn du die App ausprobierst oder ein Benutzerkonto erstellst, stimmst du den <terms>Nutzungsbedingungen</terms> und der <privacy>Datenschutzerklärung</privacy> zu.",
  "GuestScreens.privacyOnly":
    "Wie deine Daten verwendet werden, steht in der <privacy>Datenschutzerklärung</privacy>.",
  "GuestScreens.tryNow": "Jetzt ausprobieren",
  "GuestScreens.dailyWipe": "Wir löschen jeden Tag alle Demodaten.",
  "GuestScreens.noTransfer": "Deine Arbeit in der Demo wird nicht in ein echtes Konto übernommen.",
  "GuestScreens.tryLine":
    "Kein Benutzerkonto nötig. Füge später eine Anmeldemethode hinzu, um deine Arbeit zu behalten.",
  "GuestScreens.noAccount": "Noch kein Benutzerkonto?",
  "GuestScreens.tryWithout": "Ohne Benutzerkonto ausprobieren",
  "GuestScreens.tryFromSignIn": "Du bekommst ein neues, leeres Benutzerkonto in diesem Browser.",
  "GuestScreens.tryFromSignInDemo":
    "Du bekommst ein neues Benutzerkonto mit Beispieldaten zum Erkunden.",
  "GuestScreens.demoWipe": "Öffentliche Demo, wird täglich um {time} gelöscht.",
  "GuestScreens.createRealAccount": "Echtes Benutzerkonto erstellen",
  "GuestScreens.demoTask": "Zum Testen: <task>Monatsmiete finden</task>",
  "GuestScreens.banner":
    "Dieses Benutzerkonto gibt es nur in diesem Browser. Werden die Browserdaten gelöscht, ist es weg. Füge eine Anmeldemethode hinzu, um es zu behalten.",
  "GuestScreens.hide": "Diese Meldung ausblenden",
  "GuestScreens.keptPasskey":
    "Du kannst dich jetzt auf jedem Gerät mit einem Passkey anmelden. In deinem Benutzerkonto hat sich nichts geändert.",
  "GuestScreens.keptEmail":
    "Du kannst dich jetzt auf jedem Gerät mit deiner E-Mail-Adresse anmelden. In deinem Benutzerkonto hat sich nichts geändert.",
  "GuestScreens.keptProvider":
    "Du kannst dich jetzt auf jedem Gerät mit {provider} anmelden. In deinem Benutzerkonto hat sich nichts geändert.",
  "GuestScreens.added": "Anmeldemethode hinzugefügt",
  "GuestScreens.done": "Fertig",
  "GuestScreens.isKept": "Dein Benutzerkonto ist gesichert",
  "GuestScreens.isKeptText":
    "Es hat eine Anmeldemethode, du kannst es also auf jedem Gerät öffnen.",
  "GuestScreens.keepText":
    "Füge eine Anmeldemethode hinzu, dann kannst du dieses Benutzerkonto auf jedem Gerät öffnen. Deine Notizen und Gruppen bleiben, wie sie sind.",
  "GuestScreens.ways": "Anmeldemethoden",
  "GuestScreens.openingProvider": "{provider} wird geöffnet …",
  "GuestScreens.addPasskey": "Passkey hinzufügen",
  "GuestScreens.orEmail": "oder mit E-Mail-Adresse und Passwort",
  "GuestScreens.email": "E-Mail-Adresse",
  "GuestScreens.passwordHint": {
    "one": "Mindestens {count} Zeichen.",
    "other": "Mindestens {count} Zeichen.",
  },
  "GuestScreens.saving": "Wird gespeichert …",
  "GuestScreens.takenProvider": "{provider} ist schon mit einem anderen Benutzerkonto verknüpft.",
  "GuestScreens.takenAddress": "Für diese E-Mail-Adresse gibt es schon ein Benutzerkonto.",
  "GuestScreens.takenEmail": "Für <email>{email}</email> gibt es schon ein Benutzerkonto.",
  "GuestScreens.takenRest":
    "Dein Gastkonto bleibt unverändert. Entscheide, was mit dem passiert, was du als Gast angelegt hast.",
  "GuestScreens.moveOne":
    "Melde dich bei diesem Benutzerkonto an und verschiebe <name>{name}</name> dorthin. Danach wird das Gastkonto gelöscht.",
  "GuestScreens.moveMany": {
    "one":
      "Melde dich bei diesem Benutzerkonto an und verschiebe {count} Gruppe aus diesem Gastkonto dorthin. Danach wird das Gastkonto gelöscht.",
    "other":
      "Melde dich bei diesem Benutzerkonto an und verschiebe {count} Gruppen aus diesem Gastkonto dorthin. Danach wird das Gastkonto gelöscht.",
  },
  "GuestScreens.checking": "Wird geprüft …",
  "GuestScreens.loading": "Wird geladen …",
  "GuestScreens.nothing": "Hier gibt es nichts auszuwählen",
  "GuestScreens.nothingText":
    "Diese Auswahl ist abgelaufen oder wurde schon getroffen. Dein Gastkonto bleibt unverändert.",
  "GuestScreens.move": "Wechseln und Gruppen mitnehmen",
  "GuestScreens.delete": "Wechseln und Gastdaten löschen",
  "GuestScreens.deleteHint":
    "Melde dich bei diesem Benutzerkonto an und lösche dieses Gastkonto mit allem, was darin ist.",
  "GuestScreens.keepGuest": "Gastkonto behalten",
  "GuestScreens.keepGuestHint":
    "Es ändert sich nichts. Du kannst eine andere Anmeldemethode hinzufügen.",
  "GuestScreens.linked": "Schon mit einem anderen Benutzerkonto verknüpft",
  "GuestScreens.legend": "Was mit diesem Gastkonto passiert",
  "GuestScreens.choose": "Entscheide, was mit dem passiert, was du als Gast angelegt hast.",
  "GuestScreens.passwordOf": "Das Passwort für {email}.",
  "GuestScreens.passwordOfThat": "Das Passwort für dieses Benutzerkonto.",
  "GuestScreens.otp": "Code aus der Authenticator-App dieses Benutzerkontos",
  "GuestScreens.sixDigits": "Sechs Ziffern.",
  "GuestScreens.deleteAndSwitch": "Löschen und wechseln",
  "GuestScreens.notes": {
    "one": "{count} Notiz",
    "other": "{count} Notizen",
  },
  "GuestScreens.groups": {
    "one": "{count} Gruppe",
    "other": "{count} Gruppen",
  },
  "GuestScreens.confirmEmail":
    "Das löscht {groups} mit allen Konten und Buchungen. Danach wirst du bei <email>{email}</email> angemeldet. Das lässt sich nicht rückgängig machen.",
  "GuestScreens.confirmAccount":
    "Das löscht {groups} mit allen Konten und Buchungen. Danach wirst du bei diesem Benutzerkonto angemeldet. Das lässt sich nicht rückgängig machen.",
  "GuestScreens.sendTitle": "Erst deine letzten Änderungen senden?",
  "GuestScreens.sendText":
    "Einige Änderungen sind nur auf diesem Gerät gespeichert. Wir senden sie an dein Gastkonto, dann wechselst du und nimmst deine Gruppen mit.",
  "GuestScreens.sendAndSwitch": "Senden und wechseln",
  "GuestScreens.moveConflict":
    "Einige deiner Änderungen stehen im Konflikt mit neueren, deshalb wurde nichts verschoben. Wähle in deinen Notizen oder Tags, welche Version bleiben soll, und versuche es dann noch einmal.",
  "GuestScreens.moveBlocked":
    "Wir konnten nicht bestätigen, dass deine letzten Änderungen gesendet wurden, deshalb wurde nichts verschoben. Prüfe deine Verbindung und versuche es noch einmal. Wenn das immer wieder passiert, lade die Seite neu.",
  "GuestScreens.deleteUnsent": "Auch Änderungen, die noch nicht gesendet wurden, gehen verloren.",
  "GuestScreens.deleteUnchecked":
    "Wir konnten nicht prüfen, ob es noch nicht gesendete Änderungen gibt. Falls ja, gehen sie verloren.",
  "GuestScreens.signOutTitle": "Vom Gastkonto abmelden?",
  "GuestScreens.signOutAnyway": "Trotzdem abmelden",
  "GuestScreens.signOutText":
    "Dieses Benutzerkonto hat keine Anmeldemethode, du kannst dich also nicht wieder anmelden. Alles darin geht verloren.",
  "GuestScreens.offline": "Der Server ist nicht erreichbar. Versuche es noch einmal.",
  "GuestScreens.providerFailed":
    "{provider} wurde nicht abgeschlossen. Dein Benutzerkonto bleibt unverändert. Versuche es noch einmal oder wähle eine andere Methode.",
  "GuestScreens.noPasskey":
    "Es wurde kein Passkey hinzugefügt. Dein Benutzerkonto ist weiterhin ein Gastkonto.",
  "GuestScreens.didNotWork": "Das hat nicht geklappt. Versuche es noch einmal.",
  "OAuthNotice.failed": "Diese Anmeldung hat nicht geklappt. Versuche es noch einmal.",
  "OAuthNotice.linked": "Verknüpft. Du kannst dich jetzt damit anmelden.",
  "OAuthNotice.linkExists": "Schon verknüpft. Du kannst dich wie bisher damit anmelden.",
  "OAuthNotice.linkTaken":
    "Nicht verknüpft: Dieses Konto ist hier schon mit einem anderen Benutzerkonto verknüpft.",
  "OAuthNotice.busy": "Zu viele Versuche. Warte eine Minute und versuche es dann noch einmal.",
  "OAuthNotice.kept":
    "Anmeldemethode hinzugefügt. Du kannst dich damit jetzt auf jedem Gerät anmelden.",
  "OAuthNotice.guestTaken": "Diese Anmeldemethode gehört zu einem anderen Benutzerkonto.",
  "PasswordResetScreen.forgotFailed": "Der Code konnte nicht gesendet werden",
  "PasswordResetScreen.resetFailed": "Das Passwort konnte nicht geändert werden",
  "PasswordResetScreen.sentTitle": "Gib den Code zum Zurücksetzen ein",
  "PasswordResetScreen.sent":
    "Falls es ein Benutzerkonto mit <email>{email}</email> gibt, haben wir einen Code dorthin geschickt.",
  "PasswordResetScreen.forgotDescription": {
    "one":
      "Gib die E-Mail-Adresse ein, mit der du dich registriert hast. Wir schicken dir einen Code, mit dem du ein neues Passwort festlegst. Er gilt {count} Minute lang.",
    "other":
      "Gib die E-Mail-Adresse ein, mit der du dich registriert hast. Wir schicken dir einen Code, mit dem du ein neues Passwort festlegst. Er gilt {count} Minuten lang.",
  },
  "PasswordResetScreen.remembered": "Doch wieder eingefallen? <link>Zurück zur Anmeldung</link>",
  "PasswordResetScreen.send": "Code senden",
  "PasswordResetScreen.doneTitle": "Passwort geändert",
  "PasswordResetScreen.done":
    "Du wurdest überall abgemeldet. Melde dich mit deinem neuen Passwort an.",
  "PasswordResetScreen.signIn": "Anmelden",
  "PasswordResetScreen.chooseTitle": "Neues Passwort festlegen",
  "PasswordResetScreen.choose":
    "Für <email>{email}</email>. Beim Speichern wirst du auf allen Geräten abgemeldet.",
  "PasswordResetScreen.expired": "Zu lange gedauert? <link>Neuen Code anfordern</link>",
  "PasswordResetScreen.tookTooLong": "Das hat zu lange gedauert. Fordere einen neuen Code an.",
  "PasswordResetScreen.newPassword": "Neues Passwort",
  "PasswordResetScreen.newPasswordHint": "{min} bis {max} Zeichen.",
  "PasswordResetScreen.saving": "Wird gespeichert …",
  "PasswordResetScreen.save": "Neues Passwort speichern",
  "MoveNote.title": "In Gruppe verschieben",
  "MoveNote.cancel": "Abbrechen",
  "MoveNote.hint": "Alle in der gewählten Gruppe sehen die Notiz dann.",
  "MoveNote.move": "Verschieben",
  "NewNote.title": "Neue Notiz",
  "NewNote.close": "Schließen",
  "Feedback.title": "Feedback senden",
  "Feedback.close": "Schließen",
  "Feedback.message": "Nachricht",
  "Feedback.rating": "Bewertung (optional)",
  "Feedback.noRating": "Keine Bewertung",
  "Feedback.mayQuote": "Du darfst mich auf der Website zitieren",
  "Feedback.quoteName": "Angezeigter Name (optional)",
  "Feedback.quoteNameHint":
    "Wird mit deinem Zitat angezeigt. Leer lassen, um ohne Namen zitiert zu werden.",
  "Feedback.showPicture": "Mein Profilbild anzeigen",
  "Feedback.cancel": "Abbrechen",
  "Feedback.send": "Senden",
  "Feedback.sending": "Wird gesendet …",
  "Feedback.sent": "Danke, dein Feedback wurde gesendet.",
  "Feedback.failed":
    "Dein Feedback wurde nicht gesendet. Prüf deine Verbindung und versuch es noch mal.",
  "NewNote.titleLabel": "Titel",
  "NewNote.groupLabel": "Gruppe",
  "NewNote.chooseGroup": "Gruppe auswählen",
  "NewNote.chooseGroupError": "Wähle eine Gruppe für diese Notiz.",
  "NewNote.inGroup": "In {group}",
  "NewNote.noGroup":
    "Du brauchst eine Gruppe, in die du schreiben darfst. Erstelle eine, um loszulegen.",
  "NewNote.newGroup": "Neue Gruppe",
  "NewNote.add": "Notiz hinzufügen",
  "NewNote.adding": "Wird hinzugefügt …",
  "NewNote.open": "Notiz öffnen",
  "NewNote.keys": "<add>Enter</add> fügt hinzu · <open>Strg Enter</open> fügt hinzu und öffnet",
  "NewNote.added": "„<title>{title}</title>“ zu <group>{group}</group> hinzugefügt.",
  "NewNote.onDevice":
    "Auf diesem Gerät gespeichert. Wird synchronisiert, sobald du wieder online bist.",
  "NoGroup.loading": "Gruppe wird geladen …",
  "NoGroup.title": "Diese Gruppe gibt es nicht.",
  "NoGroup.back": "Zurück zu den Gruppen",
  "NoteAttachments.title": "Dateien",
  "NoteAttachments.retry": "Erneut versuchen",
  "NoteAttachments.loading": "Wird geladen …",
  "NoteAttachments.count": "{count} von {max}",
  "NoteAttachments.attach": "Dateien anhängen",
  "NoteAttachments.empty": "Zieh Bilder oder PDFs hierher oder wähle Dateien aus.",
  "NoteAttachments.types": "JPEG, PNG, WebP, GIF oder PDF, jeweils bis {size}.",
  "NoteAttachments.waitingCreate": "Wird hochgeladen, sobald du die Notiz erstellst",
  "NoteAttachments.almostFull": "Fast voll.",
  "NoteAttachments.quota": {
    "one": "<group>{group}</group> nutzt {files} von {count} Datei und {bytes} von {maxBytes}.",
    "other": "<group>{group}</group> nutzt {files} von {count} Dateien und {bytes} von {maxBytes}.",
  },
  "NoteAttachments.quotaNoByteCap": {
    "one": "<group>{group}</group> nutzt {files} von {count} Datei und {bytes}.",
    "other": "<group>{group}</group> nutzt {files} von {count} Dateien und {bytes}.",
  },
  "NoteAttachments.quotaNoFileCap": {
    "one": "<group>{group}</group> nutzt {count} Datei und {bytes} von {maxBytes}.",
    "other": "<group>{group}</group> nutzt {count} Dateien und {bytes} von {maxBytes}.",
  },
  "NoteAttachments.quotaNoCaps": {
    "one": "<group>{group}</group> nutzt {count} Datei und {bytes}.",
    "other": "<group>{group}</group> nutzt {count} Dateien und {bytes}.",
  },
  "NoteAttachments.removeTitle": "Diese Datei entfernen?",
  "NoteAttachments.removeMessage": "„{name}“ wird für alle in {group} aus dieser Notiz entfernt.",
  "NoteAttachments.removeConfirm": "Datei entfernen",
  "NoteAttachments.cancel": "Abbrechen",
  "NoteEditor.title": "Notiz",
  "NoteEditor.back": "Zurück zu den Notizen",
  "NoteEditor.elsewhereTitle": "Notiz in einer anderen Gruppe",
  "NoteEditor.elsewhere":
    "Diese Notiz liegt in <group>{group}</group>, einer deiner anderen Gruppen. Du bist gerade in <current>{current}</current>.",
  "NoteEditor.switching": "Wird gewechselt …",
  "NoteEditor.switchTo": "Zu <group>{group}</group> wechseln",
  "NoteEditor.notFoundTitle": "Diese Notiz gibt es nicht.",
  "NoteEditor.notFound":
    "Diese Notiz ist nicht in <group>{group}</group>. Vielleicht wurde sie gelöscht, oder sie liegt in einer anderen deiner Gruppen: Wechsle zu dieser Gruppe und öffne sie dort.",
  "NoteEditor.loading": "Notiz wird geladen …",
  "NoteEditor.createdBy": "Erstellt von <name>{name}</name>, <date>{date}</date>",
  "NoteEditor.created": "Erstellt, <date>{date}</date>",
  "NoteEditor.updatedBy": "Geändert von <name>{name}</name>, <date>{date}</date>",
  "NoteEditor.updated": "Geändert, <date>{date}</date>",
  "NoteEditor.new": "Neue Notiz",
  "NoteEditor.readOnly": "Du kannst diese Notiz ansehen, aber nur Bearbeiter können sie ändern.",
  "NoteEditor.readOnlyNew": "Nur Bearbeiter können dieser Gruppe Notizen hinzufügen.",
  "NoteEditor.titleLabel": "Titel",
  "NoteEditor.conflict":
    "<link>Lade die neueste Version</link>, um zu sehen, was sich geändert hat. Dein Text hier bleibt bis dahin erhalten.",
  "NoteEditor.cancel": "Abbrechen",
  "NoteEditor.saving": "Wird gespeichert …",
  "NoteEditor.creating": "Wird erstellt …",
  "NoteEditor.save": "Notiz speichern",
  "NoteEditor.create": "Notiz hinzufügen",
  "NoteEditor.deleteTitle": "Diese Notiz löschen?",
  "NoteEditor.deleteMessage": "„{title}“ wird für alle in {group} gelöscht.",
  "NoteEditor.deleteConfirm": "Notiz löschen",
  "NoteEditor.text": "Text",
  "NoteEditor.tags": "Tags",
  "NoteEditorView.createdTitle": "Notiz hinzugefügt",
  "NoteEditorView.created": "„{title}“ wurde erstellt.",
  "NoteEditorView.copyTitle": "{title} (Kopie)",
  "NoteEditorView.duplicateFailed": "Die Notiz konnte nicht dupliziert werden",
  "NoteEditorView.savedTitle": "Notiz gespeichert",
  "NoteEditorView.saved": "„{title}“ wurde gespeichert.",
  "NoteEditor.lostAccess":
    "Du hast keinen Zugriff mehr auf diese Gruppe. Kopiere deinen Entwurf, bevor du die Seite verlässt.",
  "NoteEditorView.groupChanged":
    "Du hast die Gruppe an anderer Stelle gewechselt. Speichere oder verwirf diesen Entwurf, um auch hier zu wechseln.",
  "NoteEditorView.unsaved": "Du hast ungespeicherte Änderungen. Wenn du jetzt gehst, sind sie weg.",
  "NoteMessages.titleRequired": "Gib einen Titel ein.",
  "NoteMessages.conflict": "Jemand hat diese Notiz geändert, seit du sie geöffnet hast.",
  "NoteMessages.deleteConflict":
    "Jemand hat diese Notiz geändert, deshalb wurde sie nicht gelöscht.",
  "NoteMessages.gone": "Diese Notiz wurde gelöscht.",
  "NoteMessages.load": "Die Notizen konnten nicht geladen werden.",
  "NoteMessages.create": "Die Notiz konnte nicht erstellt werden. Versuche es noch einmal.",
  "NoteMessages.save": "Die Notiz konnte nicht gespeichert werden.",
  "NoteMessages.delete": "Die Notiz konnte nicht gelöscht werden.",
  "NoteMessages.move": "Die Notizen konnten nicht verschoben werden.",
  "NoteMessages.moveOffline":
    "Zum Verschieben von Notizen brauchst du eine Verbindung. Versuche es noch einmal, wenn du wieder online bist.",
  "NoteMessages.moveNone": "Wähle die Notizen aus, die du verschieben willst.",
  "NoteMessages.moveUnsaved":
    "Speichere oder verwirf deine Änderungen, bevor du die Notiz verschiebst.",
  "NoteMessages.restore": "Die Notiz konnte nicht wiederhergestellt werden.",
  "NoteMessages.restoreOffline":
    "Zum Wiederherstellen einer Notiz brauchst du eine Verbindung. Versuche es noch einmal, wenn du wieder online bist.",
  "NoteMessages.restoreGone": "Diese Notiz ist nicht mehr bei den gelöschten Notizen.",
  "NoteMessages.moveGone":
    "Eine ausgewählte Notiz ist nicht mehr da, deshalb wurde nichts verschoben.",
  "NotePeople.you": "Du",
  "NotePeople.former": "Ehemaliges Mitglied",
  "NotePeople.unnamed": "Mitglied ohne Namen",
  "NoteSync.gone":
    "Diese Notiz wurde gelöscht oder in eine andere Gruppe verschoben, während du offline warst.",
  "NoteSync.version": "Jemand hat diese Notiz geändert, während du offline warst.",
  "NotFound.title": "Seite nicht gefunden",
  "NotFound.description":
    "Unter dieser Adresse gibt es keine Seite. Vielleicht ist sie falsch geschrieben, oder die Seite ist umgezogen.",
  "NotFound.signedOut":
    "Unter dieser Adresse gibt es keine Seite. Melde dich an, um zu deinen Notizen zu kommen.",
  "NotFound.toNotes": "Zu deinen Notizen",
  "NotFound.toOverview": "Zur Übersicht",
  "NotFound.signedOutPlain":
    "Unter dieser Adresse gibt es keine Seite. Melde dich an, um fortzufahren.",
  "NotFound.signIn": "Anmelden",
  "Notes.title": "Notizen",
  "Notes.new": "Neue Notiz",
  "Notes.count": {
    "one": "{count} Notiz",
    "other": "{count} Notizen",
  },
  "Notes.deleted": "Gelöscht <date>{date}</date>",
  "Notes.restoreNote": "{title} wiederherstellen",
  "Notes.restoring": "Wird wiederhergestellt …",
  "Notes.restore": "Wiederherstellen",
  "Notes.noMatch": "Keine Notizen zu „{query}“",
  "Notes.noMatchHint": "Prüfe die Schreibweise oder suche nach weniger Wörtern.",
  "Notes.clearSearch": "Suche löschen",
  "Notes.noFilterMatch": "Keine Notizen passen zu diesen Filtern",
  "Notes.noFilterMatchHint": "Versuche es mit weniger Tags oder einer anderen Person.",
  "Notes.clearFilters": "Filter zurücksetzen",
  "Notes.showLive": "Notizen anzeigen",
  "Notes.showDeleted": "Gelöschte Notizen anzeigen",
  "Notes.select": "Notizen auswählen",
  "Notes.import": "Notizen importieren…",
  "Notes.manageTags": "Tags verwalten",
  "Notes.readOnly": "Du kannst diese Notizen ansehen, aber nur Bearbeiter können sie ändern.",
  "Notes.deletedBanner": {
    "one": "Gelöschte Notizen bleiben {count} Tag hier und werden dann endgültig entfernt.",
    "other": "Gelöschte Notizen bleiben {count} Tage hier und werden dann endgültig entfernt.",
  },
  "Notes.backToNotes": "Zurück zu den Notizen",
  "Notes.deletedLoading": "Gelöschte Notizen werden geladen …",
  "Notes.deletedEmpty": "Keine gelöschten Notizen",
  "Notes.loading": "Notizen werden geladen …",
  "Notes.offlineUnavailable": "Notizen sind offline noch nicht verfügbar",
  "Notes.offlineHint": "Geh online, um die Notizen dieser Gruppe auf dieses Gerät zu laden.",
  "Notes.empty": "Noch keine Notizen",
  "Notes.emptyHint": "Notizen, die du hier schreibst, sehen alle in {group}.",
  "Notes.tickToMove": "Wähle die Notizen zum Verschieben aus",
  "Notes.selected": {
    "one": "{count} ausgewählt",
    "other": "{count} ausgewählt",
  },
  "Notes.cancelSelect": "Abbrechen",
  "Notes.moveTo": "In die Gruppe",
  "Notes.moving": "Wird verschoben …",
  "Notes.move": "Verschieben",
  "Notes.updated": "Geändert <date>{date}</date>",
  "Notes.created": "Erstellt <date>{date}</date>",
  "Notes.tick": "{title} auswählen",
  "Notes.actions": "Aktionen für {title}",
  "Notes.open": "Öffnen",
  "Notes.moveToGroup": "In Gruppe verschieben …",
  "Notes.copyLink": "Link kopieren",
  "Notes.delete": "Löschen",
  "NotesFilter.tags": "Tags",
  "NotesFilter.tag": "Tag",
  "NotesFilter.showWith": "Notizen anzeigen mit",
  "NotesFilter.anyTag": "Mindestens einem dieser Tags",
  "NotesFilter.allTags": "Allen diesen Tags",
  "NotesFilter.author": "Autor",
  "NotesFilter.anyone": "Alle",
  "NotesFilter.search": "Notizen durchsuchen",
  "NotesFilter.mine": "Von mir erstellt",
  "NotesFilter.sortUpdated": "Zuletzt geändert",
  "NotesFilter.sortCreated": "Erstellungsdatum",
  "NotesFilter.sortTitle": "Titel",
  "NotesFilter.newestFirst": "Neueste zuerst",
  "NotesFilter.oldestFirst": "Älteste zuerst",
  "NotesFilter.aToZ": "A–Z",
  "NotesFilter.zToA": "Z–A",
  "NotesView.linkCopied": "Link kopiert",
  "NotesView.linkCopiedGroup": "Nur Leute in {group} können ihn öffnen.",
  "NotesView.linkCopiedThisGroup": "Nur Leute in dieser Gruppe können ihn öffnen.",
  "NotesView.copyFailed": "Der Link konnte nicht kopiert werden",
  "NotesView.copyFailedHint":
    "Dein Browser hat es blockiert. Öffne die Notiz und kopiere den Link aus der Adressleiste.",
  "NotesView.restoredTitle": "Notiz wiederhergestellt",
  "NotesView.restored": "„{title}“ ist wieder in der Liste.",
  "NotesView.restoredUntitled": "Die Notiz ist wieder in der Liste.",
  "NoteToasts.movedTitle": {
    "one": "Notiz verschoben",
    "other": "Notizen verschoben",
  },
  "NoteToasts.moved": {
    "one": "Die Notiz wurde nach {group} verschoben.",
    "other": "{count} Notizen wurden nach {group} verschoben.",
  },
  "NoteToasts.movedElsewhere": {
    "one": "Die Notiz wurde in die andere Gruppe verschoben.",
    "other": "{count} Notizen wurden in die andere Gruppe verschoben.",
  },
  "NoteWidgets.previousPeriod": {
    "one": "Vortag",
    "other": "vorherige {count} Tage",
  },
  "NoteWidgets.totalTitle": "Notizen",
  "NoteWidgets.totalLoading": "Anzahl der Notizen wird geladen",
  "NoteWidgets.totalError":
    "Die Anzahl der Notizen konnte nicht geladen werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "NoteWidgets.totalNow": "Jetzt in der Gruppe",
  "NoteWidgets.totalOn": "Am {date}",
  "NoteWidgets.addedTitle": "Neue Notizen",
  "NoteWidgets.addedLoading": "Neue Notizen werden geladen",
  "NoteWidgets.addedError":
    "Die neuen Notizen konnten nicht geladen werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "NoteWidgets.addedNone": "In diesem Zeitraum kam nichts dazu",
  "NoteWidgets.addedSome": "In diesem Zeitraum hinzugekommen",
  "NoteWidgets.seriesTitle": "Notizen im Zeitverlauf",
  "NoteWidgets.seriesLoading": "Diagramm wird geladen",
  "NoteWidgets.seriesError":
    "Das Diagramm konnte nicht geladen werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "NoteWidgets.seriesEmpty": "Keine Notizen in diesem Zeitraum",
  "NoteWidgets.seriesFlat": "{value} im gesamten Zeitraum",
  "NoteWidgets.seriesFrom": "Von {first} auf {last}",
  "NoteWidgets.seriesCurrent": "Dieser Zeitraum",
  "NoteWidgets.seriesPrevious": {
    "one": "Der Tag davor",
    "other": "Die {count} Tage davor",
  },
  "NoteWidgets.seriesLabel": "Notizen im Zeitverlauf. {summary}.",
  "NoteWidgets.seriesDay": "Tag",
  "OfflineStatus.convertedAtRate": "Zum Tageskurs umgerechnet",
  "OfflineStatus.copied": "Kopiert.",
  "OfflineStatus.copy": "Meinen Text kopieren",
  "OfflineStatus.copyFailed":
    "Kopieren hat nicht geklappt. Markiere den Text oben und kopiere ihn selbst.",
  "OfflineStatus.deletedNote": "Gelöschte Notiz",
  "OfflineStatus.deletedTag": "Gelöschter Tag",
  "OfflineStatus.discardCancel": "Behalten",
  "OfflineStatus.discardConfirm": "Änderung verwerfen",
  "OfflineStatus.discardMessage":
    "Diese Änderung existiert nur auf diesem Gerät. Einmal verworfen, lässt sie sich nicht zurückholen.",
  "OfflineStatus.discardTitle": "Diese Änderung verwerfen?",
  "OfflineStatus.dismiss": "Schließen",
  "OfflineStatus.held": {
    "one":
      "Eine Notiz wartet darauf, dass du unten über einen Tag entscheidest. Es geht nichts verloren.",
    "other":
      "{count} Notizen warten darauf, dass du unten über einen Tag entscheidest. Es geht nichts verloren.",
  },
  "OfflineStatus.mine": "Deine Version",
  "OfflineStatus.noTags": "Keine Tags",
  "OfflineStatus.notSplit": "Nicht aufgeteilt",
  "OfflineStatus.noteGone": "Die Notiz ist nicht mehr in dieser Gruppe.",
  "OfflineStatus.otherGroup": {
    "one": "1 Änderung in {group} wartet auf deine Entscheidung.",
    "other": "{count} Änderungen in {group} warten auf deine Entscheidung.",
  },
  "OfflineStatus.review": "Änderungen prüfen",
  "OfflineStatus.reviewIn": "Änderungen in {group} prüfen",
  "OfflineStatus.sync": "Synchronisieren",
  "OfflineStatus.tag": "Tag {name}",
  "OfflineStatus.tagGone": "Der Tag ist nicht mehr in dieser Gruppe.",
  "OfflineStatus.tagNoName": "Tag ohne Namen",
  "OfflineStatus.tagTakenOffEntries": {
    "one":
      "Ein Tag, den du offline erstellt hast, konnte nicht gespeichert werden. Wir haben ihn deshalb von {count} Buchung entfernt. Die Buchung ist ohne ihn gespeichert.",
    "other":
      "Ein Tag, den du offline erstellt hast, konnte nicht gespeichert werden. Wir haben ihn deshalb von {count} Buchungen entfernt. Die Buchungen sind ohne ihn gespeichert.",
  },
  "OfflineStatus.tagTakenOff": {
    "one":
      "Ein Tag, den du offline erstellt hast, konnte nicht gespeichert werden. Wir haben ihn deshalb von {count} Notiz entfernt. Die Notiz ist ohne ihn gespeichert.",
    "other":
      "Ein Tag, den du offline erstellt hast, konnte nicht gespeichert werden. Wir haben ihn deshalb von {count} Notizen entfernt. Die Notizen sind ohne ihn gespeichert.",
  },
  "OfflineStatus.theirs": "Version auf dem Server",
  "OfflineStatus.theirsUnknown": "Gerade nicht verfügbar.",
  "OfflineStatus.unknownAccount": "Unbekanntes Konto",
  "OfflineStatus.unknownCategory": "Unbekannte Kategorie",
  "OfflineStatus.unknownCurrency": "Unbekannte Währung",
  "OfflineStatus.unknownTags": {
    "one": "{count} unbekannter Tag",
    "other": "{count} unbekannte Tags",
  },
  "OfflineStatus.untitledNote": "Notiz ohne Titel",
  "OfflineStatus.useServers": "Server-Version nehmen",
  "OfflineStatus.youDeletedNote": "Du hast diese Notiz gelöscht.",
  "OfflineStatus.youDeletedTag": "Du hast diesen Tag gelöscht.",
  "Preferences.example": "So sehen Datum und Uhrzeit aus: <value>{date}</value>.",
  "Preferences.conflict":
    "Ein anderes Gerät hat das gerade geändert. Du siehst jetzt die Werte, die dort gespeichert wurden.",
  "Preferences.language": "Sprache",
  "Preferences.changeLanguage": "Sprache ändern",
  "Preferences.formats": "Formate",
  "Preferences.formatsHint":
    "Wie Datum, Uhrzeit und Zahlen aussehen. Die Sprache ändert sich dadurch nicht.",
  "Preferences.formatsPlaceholder": "Nach Sprache oder Land suchen",
  "Preferences.formatsEmpty": "Keine Formate zu „{query}“.",
  "Preferences.automatic": "Automatisch: {value}",
  "Preferences.automaticSearch": "automatisch gerät",
  "Preferences.timeZone": "Zeitzone",
  "Preferences.timeZoneHint":
    "Die gewählte Zeitzone gilt auf allen deinen Geräten. „Automatisch“ nimmt die des jeweiligen Geräts.",
  "Preferences.timeZonePlaceholder": "Nach Stadt suchen",
  "Preferences.timeZoneEmpty":
    "Keine Zeitzonen zu „{query}“. Versuche es mit einer Stadt oder einem Versatz wie GMT+2.",
  "Preferences.clock": "Uhrzeit",
  "Preferences.clockFromFormat": "Wie im Format ({clock})",
  "Preferences.clock12": "12 Stunden",
  "Preferences.clock24": "24 Stunden",
  "Preferences.firstDay": "Erster Wochentag",
  "Preferences.firstDayFromFormat": "Wie im Format ({day})",
  "Preferences.deviceZone": "Dieses Gerät nutzt die Zeit von {city} ({offset}).",
  "Preferences.useZone": "Zeit von {city} verwenden",
  "Preferences.keepZone": "Zeit von {city} beibehalten",
  "Preferences.theme": "Design",
  "Preferences.themeSystem": "System",
  "Preferences.themeLight": "Hell",
  "Preferences.themeDark": "Dunkel",
  "Preferences.themeSystemLight": "System (auf diesem Gerät hell)",
  "Preferences.themeSystemDark": "System (auf diesem Gerät dunkel)",
  "Preferences.failedNetwork":
    "Deine Änderung konnte nicht gespeichert werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "Preferences.failedOffline":
    "Du bist offline, deshalb wurde nichts gespeichert. Versuche es noch einmal, wenn du wieder online bist.",
  "Preferences.failedInvalid": "Wähle jeden Wert aus seiner Liste.",
  "Preferences.updatedElsewhere": "Einstellungen wurden auf einem anderen Gerät geändert.",
  "Preferences.saved": "Gespeichert",
  "SeatPriceConfirm.hint":
    "Jedes neue Mitglied kostet {price} mehr im Monat – mit einem weiteren Mitglied steigt der Preis der Gruppe also von {now} auf {next}. Die Differenz für den Rest dieses Zeitraums steht auf der nächsten Rechnung.",
  "SeatPriceConfirm.hintYear":
    "Jedes neue Mitglied kostet {price} mehr im Jahr – mit einem weiteren Mitglied steigt der Preis der Gruppe also von {now} auf {next}. Die Differenz für den Rest dieses Zeitraums steht auf der nächsten Rechnung.",
  "SeatPriceConfirm.accept": "Ich akzeptiere den höheren Preis für jede Person, die beitritt",
  "SeatPriceConfirm.notInApp":
    "Neue Mitglieder erhöhen die Abrechnung dieser Gruppe, deshalb kannst du sie in dieser App nicht einladen.",
  "ProfileAccount.name": "Name",
  "ProfileAccount.notSet": "Nicht festgelegt",
  "ProfileAccount.editName": "Bearbeiten<hidden>: Name</hidden>",
  "ProfileAccount.email": "E-Mail-Adresse",
  "ProfileAccount.addEmail": "Hinzufügen<hidden>: E-Mail-Adresse</hidden>",
  "ProfileAccount.changeEmail": "Ändern<hidden>: E-Mail-Adresse</hidden>",
  "ProfileAccount.editTitle": "Name bearbeiten",
  "ProfileAccount.firstName": "Vorname",
  "ProfileAccount.lastName": "Nachname",
  "ProfileAccount.save": "Speichern",
  "ProfileAccount.noneUsername": "Keine. Du meldest dich mit deinem Benutzernamen an.",
  "ProfileAccount.none": "Keine.",
  "ProfileAccount.noneProvider":
    "Keine. {provider} hat keine bestätigte E-Mail-Adresse übermittelt.",
  "ProfileAccount.loadingEmail": "Deine E-Mail-Adresse wird geladen",
  "ProfileAccount.pendingEmail": "Die neue Adresse <email>{email}</email> wartet auf ihren Code.",
  "ProfileExport.asking": "Wird angefordert …",
  "ProfileExport.never":
    "Eine ZIP-Datei mit deinem Profil, deinen Gruppen und Notizen als JSON- und CSV-Dateien. Das dauert ein paar Minuten, und wir schicken dir eine E-Mail, sobald sie fertig ist.",
  "ProfileExport.neverPlain":
    "Eine ZIP-Datei mit deinem Profil und deinen Gruppen als JSON- und CSV-Dateien. Das dauert ein paar Minuten, und wir schicken dir eine E-Mail, sobald sie fertig ist.",
  "ProfileExport.download": "Meine Daten herunterladen",
  "ProfileExport.preparing":
    "Deine Datei wird vorbereitet. Sobald sie fertig ist, bekommst du eine E-Mail und eine Benachrichtigung.",
  "ProfileExport.ready":
    "<hidden>Deine Datei ist fertig. </hidden>Fertig: {size}, bis <day></day>.",
  "ProfileExport.changed": "Seitdem etwas geändert? <button>Neue Datei vorbereiten.</button>",
  "ProfileExport.downloadZip": "ZIP herunterladen",
  "ProfileExport.expired": "Deine letzte Datei ist am <day></day> abgelaufen.",
  "ProfileExport.prepareNew": "Neue Datei vorbereiten",
  "ProfileExport.failed": "Deine Datei konnte nicht vorbereitet werden. Versuche es noch einmal.",
  "ProfileExport.label": "Deine Daten",
  "ProfileExport.network":
    "Deine Datei konnte nicht angefordert werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfileExport.tooSoonToday":
    "Du kannst eine Datei pro Tag anfordern. Versuche es heute nach {time} noch einmal.",
  "ProfileExport.tooSoonTomorrow":
    "Du kannst eine Datei pro Tag anfordern. Versuche es morgen nach {time} noch einmal.",
  "ReminderUnsubscribe.title": "Erinnerungs-E-Mails beenden",
  "ReminderUnsubscribe.question":
    "Damit enden die E-Mail-Erinnerungen an Rechnungen für alle deine Haushalte.",
  "ReminderUnsubscribe.submit": "Erinnerungen beenden",
  "ReminderUnsubscribe.unsubscribing": "Wird beendet …",
  "ReminderUnsubscribe.unavailable":
    "Die Erinnerungs-E-Mails konnten nicht beendet werden. Prüfe deine Verbindung und versuche es erneut.",
  "ReminderUnsubscribe.doneTitle": "Erinnerungs-E-Mails sind aus",
  "ReminderUnsubscribe.doneText":
    "Du bekommst keine Rechnungserinnerungen mehr per E-Mail. Erinnerungen in der App und Push-Benachrichtigungen bleiben an.",
  "ReminderUnsubscribe.settings": "Deine Haushalte",
  "ReminderUnsubscribe.invalidTitle": "Dieser Link funktioniert nicht",
  "ReminderUnsubscribe.invalidText":
    "Der Link ist unvollständig oder funktioniert nicht mehr. Öffne den Link in der letzten Erinnerungs-E-Mail.",
  "DigestUnsubscribe.title": "Wöchentliche Zusammenfassung beenden",
  "DigestUnsubscribe.question": "Keine wöchentliche Zusammenfassung mehr per E-Mail bekommen?",
  "DigestUnsubscribe.submit": "Zusammenfassung beenden",
  "DigestUnsubscribe.unsubscribing": "Wird beendet …",
  "DigestUnsubscribe.unavailable":
    "Die Zusammenfassung konnte gerade nicht beendet werden. Versuche es später erneut.",
  "DigestUnsubscribe.doneTitle": "Die Zusammenfassung ist aus",
  "DigestUnsubscribe.doneText": "Du bekommst keine wöchentliche Zusammenfassung mehr per E-Mail.",
  "DigestUnsubscribe.settings": "Benachrichtigungseinstellungen",
  "DigestUnsubscribe.invalidTitle": "Dieser Link funktioniert nicht",
  "DigestUnsubscribe.invalidText":
    "Der Link ist unvollständig oder funktioniert nicht mehr. Öffne den Link in der letzten Zusammenfassung per E-Mail.",
  "ProfileNotifications.emptyTitle": "Noch keine Geräte",
  "ProfileNotifications.emptyText":
    "Füge diesen Browser hinzu, um hier Benachrichtigungen zu bekommen.",
  "ProfileNotifications.unknownDevice": "Unbekanntes Gerät",
  "ProfileNotifications.thisDevice": "Dieses Gerät",
  "ProfileNotifications.added": "Hinzugefügt am {date}",
  "ProfileNotifications.remove": "Entfernen<hidden>: {device}, hinzugefügt am {date}</hidden>",
  "ProfileNotifications.working": "Einen Moment …",
  "ProfileNotifications.add": "Dieses Gerät hinzufügen",
  "ProfileWeeklyDigest.title": "Wöchentliche Zusammenfassung",
  "ProfileWeeklyDigest.on": "Wöchentliche Zusammenfassung per E-Mail",
  "ProfileWeeklyDigest.onHint": "Was andere in deinen Gruppen geändert haben, einmal pro Woche.",
  "ProfileWeeklyDigest.weekday": "Tag",
  "ProfileWeeklyDigest.hour": "Uhrzeit",
  "ProfileWeeklyDigest.save": "Speichern",
  "ProfileWeeklyDigest.next": "Nächste Zusammenfassung: {date}",
  "ProfileWeeklyDigest.loadFailed":
    "Deine Einstellung zur Zusammenfassung lässt sich gerade nicht lesen. Versuche es später noch einmal.",
  "ProfileWeeklyDigest.saveFailed":
    "Deine Einstellung zur Zusammenfassung lässt sich gerade nicht speichern. Versuche es später noch einmal.",
  "ProfilePicture.network":
    "Dein Bild konnte nicht hochgeladen werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfilePicture.offline": "Du bist offline. Lade dein Bild hoch, wenn du wieder online bist.",
  "ProfilePicture.removeFailed":
    "Dein Bild konnte nicht entfernt werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfilePicture.type":
    "{name} ist kein JPEG-, PNG-, WebP- oder HEIC-Bild. Wähle ein Bild in einem dieser Formate.",
  "ProfilePicture.size": "{name} ist {size} groß. Wähle ein Bild mit höchstens {max}.",
  "ProfilePicture.content":
    "{name} ist in Wahrheit kein Bild, deshalb haben wir es nicht verwendet. Wähle eine andere Datei.",
  "ProfilePicture.pending":
    "Warte, bis die laufenden Uploads fertig sind, und versuche es dann noch einmal.",
  "ProfilePicture.budget":
    "Du hast dein stündliches Upload-Limit erreicht. Versuche es später noch einmal.",
  "ProfilePicture.saved": "Profilbild gespeichert.",
  "ProfilePicture.removed": "Profilbild entfernt.",
  "ProfilePicture.preparing": "Dein Bild wird vorbereitet …",
  "ProfilePicture.refused": "Dieses Bild können wir nicht verwenden. Wähle ein anderes.",
  "ProfilePicture.label": "Profilbild",
  "ProfilePicture.rule": "JPEG, PNG, WebP oder HEIC, bis {max}.",
  "ProfilePicture.changeHidden": "Ändern<hidden>: Profilbild</hidden>",
  "ProfilePicture.uploadHidden": "Hochladen<hidden>: Profilbild</hidden>",
  "ProfilePicture.uploading": "Wird hochgeladen …",
  "ProfilePicture.removeHidden": "Entfernen<hidden>: Profilbild</hidden>",
  "ProfilePicture.removeTitle": "Profilbild entfernen?",
  "ProfilePicture.removeText": "Stattdessen erscheinen deine Initialen, hier und in jeder Gruppe.",
  "ProfilePicture.removeButton": "Bild entfernen",
  "ProfileScreen.profileFailed":
    "Dein Name konnte nicht gespeichert werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfileScreen.passwordFailed":
    "Dein Passwort konnte nicht geändert werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfileScreen.passwordSetFailed":
    "Dein Passwort konnte nicht festgelegt werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfileScreen.totpFinishFailed":
    "Der Zwei-Faktor-Schutz konnte nicht eingeschaltet werden. Prüfe den Code in deiner App und versuche es noch einmal.",
  "ProfileScreen.totpDisableFailed":
    "Der Zwei-Faktor-Schutz konnte nicht ausgeschaltet werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfileScreen.pushFailed":
    "Dieses Gerät konnte nicht hinzugefügt werden. Erlaube Benachrichtigungen für diese Website in deinem Browser und versuche es dann noch einmal.",
  "ProfileScreen.pushRemoveFailed":
    "Dieses Gerät konnte nicht entfernt werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfileScreen.pushUnavailable":
    "Dieses Gerät kann gerade nicht hinzugefügt werden. Versuche es später noch einmal.",
  "ProfileScreen.account": "Benutzerkonto",
  "ProfileScreen.accountText":
    "Dein Bild, dein Name, deine E-Mail-Adresse und eine Kopie deiner Daten.",
  "ProfileScreen.security": "Anmeldung und Sicherheit",
  "ProfileScreen.securityText": "Wie du dich anmeldest und wo dein Benutzerkonto angemeldet ist.",
  "ProfileScreen.region": "Sprache und Region",
  "ProfileScreen.regionText": "Deine Sprache und wie Datum, Uhrzeit und Zahlen aussehen.",
  "ProfileScreen.appearance": "Darstellung",
  "ProfileScreen.appearanceText": "Wie die App auf diesem Gerät aussieht.",
  "ProfileScreen.notifications": "Benachrichtigungen",
  "ProfileScreen.notificationsText":
    "Wo wir dich benachrichtigen, wenn sich in deinen Gruppen etwas ändert.",
  "ProfileScreen.apiTokens": "API-Tokens und Apps",
  "ProfileScreen.apiTokensText":
    "Lass ein Skript, einen KI-Assistenten oder einen anderen Dienst ohne dein Passwort auf eine deiner Gruppen zugreifen.",
  "ProfileScreen.dangerZone": "Benutzerkonto löschen",
  "ProfileScreen.dangerZoneText": "Lösche dein Benutzerkonto und alles, was nur du sehen kannst.",
  "ProfileScreen.codeTitle": "Gib deinen Einmalcode ein",
  "ProfileScreen.codeText":
    "Gib den Code aus deiner Authenticator-App ein, um dein Profil zu öffnen.",
  "ProfileScreen.signInTitle": "Melde dich an, um dein Profil zu sehen",
  "ProfileScreen.signInText":
    "Melde dich an, um deinen Namen, dein Passwort und deine Geräte zu sehen.",
  "ProfileScreen.createAccount": "Benutzerkonto erstellen",
  "ProfileScreen.twoFactorOn": "Zwei-Faktor an",
  "ProfileScreen.twoFactorOff": "Zwei-Faktor aus",
  "ProfileScreen.title": "Profil",
  "ProfileScreen.noName": "Kein Name",
  "ProfileScreen.push": "Push-Benachrichtigungen",
  "ProfileScreen.pushText":
    "Bekomm Benachrichtigungen in deinen Browsern und auf deinen Handys, auch wenn die App geschlossen ist.",
  "ProfileScreen.passkeys": {
    "one": "einem Passkey",
    "other": "Passkeys",
  },
  "ProfileSecurity.setPasswordHidden": "Festlegen<hidden>: Passwort</hidden>",
  "ProfileSecurity.changePasswordHidden": "Ändern<hidden>: Passwort</hidden>",
  "ProfileSecurity.noPassword": "Keins. Du meldest dich mit {names} an.",
  "ProfileSecurity.passwordAsked": "Wird abgefragt, wenn du dich auf einem neuen Gerät anmeldest.",
  "ProfileSecurity.twoFactor": "Zwei-Faktor-Schutz",
  "ProfileSecurity.saveCodes": "Wiederherstellungscodes speichern",
  "ProfileSecurity.codesHint":
    "Wenn du keinen Zugriff mehr auf deine Authenticator-App hast, kannst du dich mit einem dieser Codes anmelden. Jeder Code gilt nur einmal. Bewahre die Codes sicher auf. Du kannst sie später nicht mehr einsehen.",
  "ProfileSecurity.downloadCodes": "Codes herunterladen",
  "ProfileSecurity.savedCodes": "Ich habe die Codes gespeichert",
  "ProfileSecurity.twoFactorText":
    "Bei der Anmeldung wird zusätzlich ein Code aus einer Authenticator-App abgefragt – ein geleaktes Passwort allein reicht dann nicht.",
  "ProfileSecurity.app": "Authenticator-App",
  "ProfileSecurity.on": "An",
  "ProfileSecurity.onText":
    "Bei der Anmeldung wird ein Code abgefragt, außer du nutzt einen Passkey.",
  "ProfileSecurity.off": "Aus",
  "ProfileSecurity.turnOffHidden": "Ausschalten<hidden>: Zwei-Faktor-Schutz</hidden>",
  "ProfileSecurity.turnOnHidden": "Einschalten<hidden>: Zwei-Faktor-Schutz</hidden>",
  "ProfileSecurity.setTitle": "Passwort festlegen",
  "ProfileSecurity.changeTitle": "Passwort ändern",
  "ProfileSecurity.setText":
    "Lege ein Passwort fest, um dich auch mit deiner E-Mail-Adresse anzumelden.",
  "ProfileSecurity.setNeedsEmail":
    "Zur Anmeldung mit Passwort brauchst du eine E-Mail-Adresse, und dieses Benutzerkonto hat noch keine. Füge zuerst eine hinzu und komm dann hierher zurück, um ein Passwort festzulegen.",
  "ProfileSecurity.setNeedsCode":
    "Zur Anmeldung mit Passwort brauchst du deine E-Mail-Adresse. Bestätige zuerst <email>{email}</email> mit dem Code, den wir dir dorthin geschickt haben, und komm dann hierher zurück, um ein Passwort festzulegen.",
  "ProfileSecurity.addEmail": "E-Mail hinzufügen",
  "ProfileSecurity.codeFromAuthenticator": "Code aus deiner Authenticator-App",
  "ProfileSecurity.updating": "Wird aktualisiert …",
  "ProfileSecurity.setButton": "Passwort festlegen",
  "ProfileSecurity.turnOnTitle": "Zwei-Faktor-Schutz einschalten",
  "ProfileSecurity.turnOnText":
    "Danach fragt die Anmeldung zusätzlich nach einem Code aus deiner Authenticator-App, und deine anderen Geräte werden abgemeldet.",
  "ProfileSecurity.turnOnPassword":
    "Danach fragt die Anmeldung zusätzlich nach einem Code aus deiner Authenticator-App, und deine anderen Geräte werden abgemeldet. Gib dein Passwort ein, um zu bestätigen, dass du es bist.",
  "ProfileSecurity.preparing": "Wird vorbereitet …",
  "ProfileSecurity.scan":
    "Scanne den Code mit deiner Authenticator-App und gib dann die sechs Ziffern ein, die sie anzeigt.",
  "ProfileSecurity.qr": "QR-Code für deine Authenticator-App",
  "ProfileSecurity.key": "Scannen klappt nicht? Gib diesen Schlüssel ein: <key>{key}</key>",
  "ProfileSecurity.codeFromApp": "Code aus deiner App",
  "ProfileSecurity.turningOn": "Wird eingeschaltet …",
  "ProfileSecurity.turnOn": "Einschalten",
  "ProfileSecurity.turnOffTitle": "Zwei-Faktor-Schutz ausschalten?",
  "ProfileSecurity.turnOffCode":
    "Die Anmeldung fragt dann nicht mehr nach einem Code. Gib einen Code aus deiner Authenticator-App ein, um zu bestätigen, dass du es bist. Du kannst den Zwei-Faktor-Schutz jederzeit wieder einschalten.",
  "ProfileSecurity.turnOffPassword":
    "Die Anmeldung fragt dann nur noch nach deinem Passwort. Gib dein Passwort ein, um zu bestätigen, dass du es bist. Du kannst den Zwei-Faktor-Schutz jederzeit wieder einschalten.",
  "ProfileSecurity.turningOff": "Wird ausgeschaltet …",
  "ProfileSecurity.turnOff": "Ausschalten",
  "ProfileTelegram.title": "Telegram",
  "ProfileTelegram.statusFailed":
    "Deine Telegram-Verknüpfung konnte nicht geladen werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfileTelegram.codeFailed":
    "Es konnte kein Verknüpfungscode erstellt werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfileTelegram.unlinkFailed":
    "Telegram konnte nicht getrennt werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "ProfileTelegram.theBot": "dem Bot",
  "ProfileTelegram.description":
    "Bekomm deine Benachrichtigungen in einem Chat mit {bot} und nutze dort seine Befehle.",
  "ProfileTelegram.chat": "Chat",
  "ProfileTelegram.linked": "Verknüpft <day></day>",
  "ProfileTelegram.notLinked": "Nicht verknüpft",
  "ProfileTelegram.unlinkHidden": "Trennen<hidden>: Telegram</hidden>",
  "ProfileTelegram.link": "Telegram verknüpfen",
  "ProfileTelegram.unlinkTitle": "Telegram trennen?",
  "ProfileTelegram.unlinkText":
    "Benachrichtigungen kommen dann nicht mehr bei Telegram an, und Befehle im Chat mit {bot} wirken nicht mehr für dein Benutzerkonto. Um wieder zu verknüpfen, brauchst du einen neuen Code.",
  "ProfileTelegram.open":
    "Öffne den Chat mit <strong>{bot}</strong>, tippe auf „Starten“ und dann auf „{button}“. Dieses Fenster schließt sich, sobald dein Benutzerkonto verknüpft ist.",
  "ProfileTelegram.openButton": "Telegram öffnen",
  "ProfileTelegram.elsewhere": "Telegram auf einem anderen Gerät? Schick {bot} diese Nachricht:",
  "ProfileTelegram.message": "Zu sendende Nachricht",
  "ProfileTelegram.copy": "Nachricht kopieren",
  "ProfileTelegram.copied": "Nachricht kopiert",
  "ProfileTelegram.waiting": {
    "one": "Warte auf Telegram … Der Code funktioniert einmal und {count} Minute lang.",
    "other": "Warte auf Telegram … Der Code funktioniert einmal und {count} Minuten lang.",
  },
  "ProfileView.codeMissing": "Gib den Code aus deiner Authenticator-App ein",
  "ProfileView.nameInvalid": "1 bis {max} Zeichen in einer Zeile, ohne unsichtbare Zeichen.",
  "ProfileView.telegramLinked": "Telegram verknüpft",
  "ProfileView.telegramLinkedBody": "Deine Benachrichtigungen kommen jetzt bei Telegram an.",
  "ProfileView.switched": "Bei deinem Benutzerkonto angemeldet",
  "ProfileView.switchedMoved": {
    "one": "{count} Gruppe aus deinem Gastkonto übernommen.",
    "other": "{count} Gruppen aus deinem Gastkonto übernommen.",
  },
  "ProfileView.switchedDeleted": "Dein Gastkonto wurde gelöscht.",
  "ProfileView.methodLinked": "Anmeldemethode verknüpft",
  "ProfileView.methodAlreadyLinked": "Anmeldemethode schon verknüpft",
  "ProfileView.methodNotLinked": "Anmeldemethode nicht verknüpft",
  "ProfileView.unlinked": "{method} getrennt",
  "ProfileView.methodUnlinked": "Anmeldemethode getrennt",
  "ProfileView.unlinkedBody": "Die Geräte, die sich damit angemeldet hatten, wurden abgemeldet.",
  "ProfileView.signedOut": "Abgemeldet",
  "ProfileView.deviceSignedOut": "Das Gerät wurde abgemeldet.",
  "ProfileView.othersSignedOut": "Alle anderen Geräte wurden abgemeldet.",
  "ProfileView.profileSaved": "Profil gespeichert",
  "ProfileView.profileSavedBody": "Dein Profil wurde aktualisiert.",
  "ProfileView.passwordChanged": "Passwort geändert",
  "ProfileView.tokensRevoked": {
    "one": "Dein API-Token oder deine App wurde widerrufen.",
    "other": "Deine {count} API-Tokens und Apps wurden widerrufen.",
  },
  "ProfileView.usePassword": "Melde dich beim nächsten Mal mit dem neuen Passwort an.",
  "ProfileView.passwordSet": "Passwort festgelegt",
  "ProfileView.passwordSetBody":
    "Du kannst dich jetzt auch mit deiner E-Mail-Adresse und diesem Passwort anmelden.",
  "ProfileView.accountDeleted": "Benutzerkonto gelöscht",
  "ProfileView.accountDeletedBody":
    "Es wird am {day} endgültig gelöscht. Melde dich vorher an, wenn du es behalten willst.",
  "ProfileView.guestDeleted": "Gastkonto gelöscht",
  "ProfileView.guestDeletedBody": "Alles darin ist weg.",
  "ProfileView.emailVerified": "E-Mail-Adresse bestätigt",
  "ProfileView.emailVerifiedBody": "Deine E-Mail-Adresse ist bestätigt.",
  "ProfileView.tokenRevoked": "Token widerrufen",
  "ProfileView.tokenRevokedBody": "„{name}“ funktioniert nicht mehr.",
  "ProfileView.appRevoked": "Zugriff widerrufen",
  "ProfileView.appRevokedBody": "{app} kann deine Gruppe nicht mehr nutzen.",
  "ProfileView.credentialsDeleted": "Zugangsdaten gelöscht",
  "ProfileView.credentialsDeletedBody": "„{name}“ kann sich nicht mehr verbinden.",
  "ProviderProof.passkey": "einem Passkey",
  "ProviderProof.link": "einem Code per E-Mail",
  "ProviderProof.fresh":
    "Du hast dich gerade erst mit {methods} angemeldet, deshalb brauchst du kein Passwort.",
  "ProviderProof.needed": {
    "one":
      "Dieses Benutzerkonto hat kein Passwort, mit dem du das bestätigen könntest. Melde dich noch einmal mit {methods} an und komm innerhalb von {count} Minute hierher zurück.",
    "other":
      "Dieses Benutzerkonto hat kein Passwort, mit dem du das bestätigen könntest. Melde dich noch einmal mit {methods} an und komm innerhalb von {count} Minuten hierher zurück.",
  },
  "ProviderProof.passkeyAgain": "Noch einmal mit Passkey anmelden",
  "ProviderProof.providerAgain": "Noch einmal mit {provider} anmelden",
  "SignInCodeScreen.sendFailed":
    "Der Code konnte nicht gesendet werden. Versuche es gleich noch einmal.",
  "SignInCodeScreen.title": "Mit einem Code per E-Mail anmelden",
  "SignInCodeScreen.description":
    "Wir schicken dir einen Code per E-Mail, den du hier eingibst. Noch kein Benutzerkonto mit dieser E-Mail-Adresse? Dann legt der Code eins an.",
  "SignInCodeScreen.ratherPassword": "Lieber mit Passwort? <link>Zurück zur Anmeldung</link>",
  "SignInCodeScreen.submit": "Code per E-Mail senden",
  "SignInCodeScreen.confirmTitle": "Bestätige, dass du es bist",
  "SignInCodeScreen.confirmDescription":
    "Wir schicken einen Code an <email>{email}</email>. Gib ihn im nächsten Schritt ein, um zu bestätigen, dass du es bist.",
  "CodeStep.sent": "Wir haben einen Code an <email>{email}</email> geschickt.",
  "CodeStep.invalid":
    "Ein Code hat 8 Zeichen: Buchstaben, Ziffern, - oder _. Prüfe ihn und versuche es noch einmal.",
  "SignInCodeScreen.guest":
    "Du nutzt die App als Gast. Wenn du dich anmeldest, speichern wir alles, was du hier erstellt hast, unter dieser E-Mail-Adresse. Gibt es dafür schon ein Benutzerkonto, fragen wir dich vorher.",
  "CodeStep.deadTitle": "Dieser Code funktioniert nicht mehr",
  "CodeStep.dead": {
    "one":
      "Ein Code gilt nur einmal und nur {count} Minute, und du hast nur wenige Versuche. Fordere einen neuen an und nimm den aus der neuesten E-Mail.",
    "other":
      "Ein Code gilt nur einmal und nur {count} Minuten, und du hast nur wenige Versuche. Fordere einen neuen an und nimm den aus der neuesten E-Mail.",
  },
  "CodeStep.differentEmail": "Andere E-Mail-Adresse verwenden",
  "SignInMethods.failed": "Deine Anmeldemethoden konnten nicht geändert werden",
  "SignInMethods.loadFailed":
    "Deine Anmeldemethoden konnten nicht geladen werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "SignInMethods.renameFailed":
    "Der Name konnte nicht gespeichert werden. Versuche es noch einmal.",
  "SignInMethods.password": "Passwort",
  "SignInMethods.passkey": "Passkey",
  "SignInMethods.title": "Anmeldemethoden",
  "SignInMethods.reloading": "Anmeldemethoden werden geladen …",
  "SignInMethods.loading": "Deine Anmeldemethoden werden geladen …",
  "SignInMethods.removeNamed": "Entfernen<name>: {name}</name>",
  "SignInMethods.unlinkNamed": "Trennen<name>: {name}</name>",
  "SignInMethods.addPasskey": "Passkey hinzufügen",
  "SignInMethods.link": "{provider} verknüpfen",
  "SignInMethods.linkTitle": "Verknüpfen",
  "SignInMethods.offline": "Zum Hinzufügen eines Passkeys brauchst du eine Verbindung.",
  "SignInMethods.cancelled": "Es wurde kein Passkey hinzugefügt.",
  "SignInMethods.added":
    "Passkey als „<name>{name}</name>“ hinzugefügt. Du kannst ihn umbenennen, wenn du magst.",
  "SignInMethods.passkeyAsks":
    "Ein Passkey ist ein weiterer Weg, dich anzumelden, deshalb fragen wir zuerst nach deinem Passwort.",
  "SignInMethods.linkAsks":
    "Ein verknüpftes Konto ist ein weiterer Weg, dich anzumelden, deshalb fragen wir zuerst nach deinem Passwort.",
  "SignInMethods.opening": "Wird geöffnet …",
  "SignInMethods.continueTo": "Weiter zu {provider}",
  "SignInMethods.removeTitle": "„{name}“ entfernen?",
  "SignInMethods.unlinkTitle": "{name} trennen?",
  "SignInMethods.remove":
    "Du kannst dich mit diesem Passkey nicht mehr anmelden, und alle Geräte, die sich damit angemeldet haben, werden abgemeldet. Lösche ihn auch aus deinem Passwortmanager.",
  "SignInMethods.removeCurrent":
    "Du kannst dich mit diesem Passkey nicht mehr anmelden, und alle Geräte, die sich damit angemeldet haben, werden abgemeldet – auch dieses. Lösche ihn auch aus deinem Passwortmanager.",
  "SignInMethods.unlinkCurrent":
    "Du hast dich auf diesem Gerät mit {name} angemeldet, deshalb wird auch dieses Gerät abgemeldet, zusammen mit allen anderen Geräten, die es genutzt haben.",
  "SignInMethods.unlink":
    "Alle Geräte, die sich mit {name} angemeldet haben, werden abgemeldet. Dieses Gerät bleibt angemeldet.",
  "SignInMethods.removing": "Wird entfernt …",
  "SignInMethods.unlinking": "Wird getrennt …",
  "SignInMethods.removePasskey": "Passkey entfernen",
  "SignInMethods.unlinkButton": "Trennen",
  "SignInMethods.rename": "{name} umbenennen",
  "SignInMethods.passkeyName": "Name des Passkeys",
  "SignInMethods.addedUsed": "Hinzugefügt <added></added> · Zuletzt genutzt <used></used>",
  "SignInMethods.addedUnused": "Hinzugefügt <added></added> · Noch nicht genutzt",
  "SignInMethods.addedLinked": "Hinzugefügt <added></added>",
  "SignInMethods.usedHere": "Auf diesem Gerät genutzt",
  "SignInMethods.linkedAccount": "Verknüpftes Konto",
  "SignInMethods.onlyPasskey":
    "Das ist deine einzige Anmeldemethode, deshalb kannst du sie nicht entfernen.",
  "SignInMethods.onlyLinked":
    "Das ist deine einzige Anmeldemethode, deshalb kannst du sie nicht trennen.",
  "SignInMethods.passkeyNotSaved":
    "Der Passkey konnte nicht gespeichert werden. Versuche es noch einmal.",
  "SignInMethods.passkeyOnDevice": "Dieses Gerät hat schon einen Passkey für dein Benutzerkonto.",
  "SignInReview.notice":
    "Du hast dein Passwort zurückgesetzt. Andere Anmeldemethoden für dein Benutzerkonto funktionieren weiterhin.",
  "SignInReview.review": "Prüfen",
  "SignInReview.title": "Andere Anmeldemethoden",
  "SignInReview.intro":
    "Du hast dein Passwort am <date></date> zurückgesetzt. Alles, was hier steht, hat weiterhin ohne Passwort Zugriff auf dein Benutzerkonto. Wenn du alles selbst hinzugefügt hast, kannst du es behalten. Wenn nicht, entferne es.",
  "SignInReview.someInSecurity": "Nur einzelne unter „Sicherheit“ entfernen",
  "SignInReview.removing":
    "Beim Entfernen werden alle Geräte abgemeldet, die sich mit etwas aus dieser Liste angemeldet haben. Dein Passwort funktioniert weiterhin. Wenn du einen Passkey oder ein verknüpftes Konto wieder nutzen möchtest, füge es in deinem Profil neu hinzu.",
  "SignInReview.removingCurrent":
    "Beim Entfernen werden alle Geräte abgemeldet, die sich mit etwas aus dieser Liste angemeldet haben – auch dieses. Melde dich danach mit deinem Passwort wieder an. Wenn du einen Passkey oder ein verknüpftes Konto wieder nutzen möchtest, füge es in deinem Profil neu hinzu.",
  "SignInReview.passkeysToo": "Lösche entfernte Passkeys auch aus deinem Passwortmanager.",
  "SignInReview.telegramToo":
    "Beim Entfernen wird auch dein Telegram-Chat getrennt, der deine Benachrichtigungen erhält und in deinem Namen handeln kann. Um nur den Chat zu trennen, öffne „Benachrichtigungen“ in deinem Profil.",
  "SignInReview.passwordHint":
    "Gib dein neues Passwort ein. Beides geht nur damit, damit niemand sonst für dich entscheiden kann.",
  "SignInReview.removeAll": "Alle entfernen",
  "SignInReview.removeBusy": "Wird entfernt …",
  "SignInReview.keepAll": "Alle behalten",
  "SignInReview.keepBusy": "Wird gespeichert …",
  "SignInReview.failed": "Deine Auswahl konnte nicht gespeichert werden. Versuche es noch einmal.",
  "SignInReview.removed": "Aus deinem Benutzerkonto entfernt",
  "SignInReview.removedBody":
    "Die Geräte, die sich damit angemeldet hatten, wurden abgemeldet. Dein Passwort funktioniert weiterhin.",
  "SignInReview.removedHere":
    "Auch dieses Gerät wurde abgemeldet. Melde dich mit deinem Passwort an.",
  "SignInReview.kept": "Nichts wurde entfernt",
  "SignInReview.keptBody": "Du kannst Anmeldemethoden jederzeit in deinem Profil entfernen.",
  "SupportView.viewing": "Geöffnetes Konto: <person>{person}</person>",
  "SupportView.user": "Nutzer Nr. {id}",
  "SupportView.by":
    "Nur-Lese-Ansicht von <operator>{operator}</operator>. Es kann nichts geändert werden.",
  "SupportView.byId": "Nur-Lese-Ansicht von Betreiber Nr. {id}. Es kann nichts geändert werden.",
  "SupportView.leave": "Ansicht verlassen",
  "SupportView.leaving": "Wird verlassen …",
  "SupportView.leaveFailed":
    "Die Ansicht konnte nicht verlassen werden. Prüfe deine Verbindung und versuche es noch einmal.",
  "SignUpCodeScreen.checkFailed": "Der Code konnte nicht geprüft werden",
  "SignUpCodeScreen.offline": "Der Server ist nicht erreichbar. Versuche es noch einmal.",
  "SignUpCodeScreen.title": "Schau in dein Postfach",
  "SignUpCodeScreen.loading": "Wird geladen …",
  "SignUpCodeScreen.code": "Code",
  "SignUpCodeScreen.checking": "Wird geprüft …",
  "SignUpCodeScreen.resend": "Neuen Code senden",
  "SignUpCodeScreen.resendFailed": "Es konnte kein neuer Code gesendet werden",
  "SignUpCodeScreen.existsTitle": "Du hast schon ein Benutzerkonto",
  "SignUpCodeScreen.exists":
    "Für <email>{email}</email> gibt es hier schon ein Benutzerkonto. Es wurde nichts Neues erstellt.",
  "SignUpCodeScreen.existsWith":
    "Für <email>{email}</email> gibt es hier schon ein Benutzerkonto, das sich mit {providers} anmeldet. Es wurde nichts Neues erstellt.",
  "SignUpCodeScreen.signInInstead": "Stattdessen anmelden",
  "SignUpCodeScreen.expiredTitle": "Diese Registrierung ist abgelaufen",
  "SignUpCodeScreen.expired": {
    "one":
      "Es hat länger als {count} Minute gedauert, oder der Code wurde zu oft falsch eingegeben. Es wurde nichts erstellt.",
    "other":
      "Es hat länger als {count} Minuten gedauert, oder der Code wurde zu oft falsch eingegeben. Es wurde nichts erstellt.",
  },
  "SignUpCodeScreen.startAgain": "Neu beginnen",
  "SignUpCodeScreen.label": "Verwende nur die E-Mail mit der Markierung <label>{label}</label>.",
  "SignedInDevices.failed": "Das Gerät konnte nicht abgemeldet werden",
  "SignedInDevices.savedTitle": "Gespeicherte Kopie deiner Geräte",
  "SignedInDevices.savedBody":
    "Der Server ist nicht erreichbar. Du siehst die auf diesem Gerät gespeicherte Liste vom {time}. Geräte, die sich seitdem an- oder abgemeldet haben, fehlen.",
  "SignedInDevices.title": "Angemeldete Geräte",
  "SignedInDevices.description":
    "Wo dein Benutzerkonto angemeldet ist. Melde jedes Gerät ab, das du nicht kennst.",
  "SignedInDevices.loading": "Deine Geräte werden geladen …",
  "SignedInDevices.signOutDevice": "Abmelden<device>: {device}</device>",
  "SignedInDevices.signingOut": "Wird abgemeldet …",
  "SignedInDevices.signOutOthers": "Alle anderen Geräte abmelden",
  "SignedInDevices.othersTitle": "Alle anderen Geräte abmelden?",
  "SignedInDevices.othersMessage": {
    "one":
      "{count} anderes Gerät braucht dann dein Passwort, um sich wieder anzumelden. Dieses Gerät bleibt angemeldet.",
    "other":
      "{count} andere Geräte brauchen dann dein Passwort, um sich wieder anzumelden. Dieses Gerät bleibt angemeldet.",
  },
  "SignedInDevices.signOut": "Abmelden",
  "SignedInDevices.oneTitle": "{device} abmelden?",
  "SignedInDevices.oneMessage": "Das Gerät braucht dann dein Passwort, um sich wieder anzumelden.",
  "SignedInDevices.thisDevice": "Dieses Gerät",
  "SignedInDevices.lastActive": "Zuletzt aktiv <when></when>",
  "SignedInDevices.ip": "<label>IP-Adresse</label> <ip>{ip}</ip>",
  "Search.search": "Suche",
  "Search.placeholder": "Suchen oder Befehl",
  "Search.close": "Suche schließen",
  "Search.loading": "Wird gesucht …",
  "Search.error":
    "Die Suche hat nicht geklappt. Ändere deine Suche, um es noch einmal zu versuchen.",
  "Search.tooShort": {
    "one": "Gib mindestens {count} Zeichen ein, um Notizen zu durchsuchen.",
    "other": "Gib mindestens {count} Zeichen ein, um Notizen zu durchsuchen.",
  },
  "Search.emptyOnDevice":
    "Auf diesem Gerät passt nichts zu „{query}“. Suche noch einmal, wenn du wieder online bist.",
  "Search.notes": "Notizen",
  "Search.notesOnDevice": "Notizen auf diesem Gerät",
  "Search.groups": "Gruppen",
  "Search.create": "Erstellen",
  "Search.settings": "Einstellungen",
  "Search.account": "Konto",
  "Search.switchTo": "Zu {group} wechseln",
  "Search.installApp": "App installieren",
  "Search.needsConnection": "Nur online verfügbar",
  "Search.untitled": "Notiz ohne Titel",
  "Search.current": "Aktuell",
  "Search.inGroup": "In {group}",
  "Search.keep": "Benutzerkonto behalten",
  "Search.keepDetail":
    "Registrieren, anmelden oder dieses Gastkonto mit einer Anmeldemethode sichern",
  "Search.newNote": "Neue Notiz",
  "Search.newTag": "Neuer Tag",
  "Search.importNotes": "Notizen importieren",
  "Search.newGroup": "Neue Gruppe",
  "Search.withText": "{label}: „{text}“",
  "Search.commands": "Befehle",
  "Search.themeRow": "Design → {theme}",
  "Search.openOverview": "Übersicht öffnen",
  "Search.openNotifications": "Benachrichtigungen öffnen",
  "Search.openProfile": "Profil öffnen",
  "Search.downloadData": "Meine Daten herunterladen",
  "Search.downloadDetail": "Eine ZIP-Datei mit deinem Profil, deinen Gruppen und Notizen",
  "Search.downloadDetailPlain": "Eine ZIP-Datei mit deinem Profil und deinen Gruppen",
  "Search.changePicture": "Profilbild ändern",
  "Search.turnOffTwoFactor": "Zwei-Faktor-Schutz ausschalten",
  "Search.feedback": "Feedback senden",
  "Search.newAccount": "Neues Konto",
  "Search.exportGroup": "Gruppe exportieren",
  "Search.switchToAccount": "Zu {account} wechseln",
  "Shortcuts.general": "Allgemein",
  "Shortcuts.goTo": "Gehe zu",
  "Shortcuts.newNote": "Unter „Neue Notiz“",
  "Shortcuts.page": "Diese Seite",
  "Shortcuts.commands": "Befehle der Befehlspalette",
  "Shortcuts.show": "Tastenkürzel anzeigen",
  "Shortcuts.close": "Dialog oder Menü schließen",
  "Shortcuts.switchLabel": "Kürzel mit einer Taste",
  "Shortcuts.inFields": "Kürzel funktionieren nicht, während du in ein Feld tippst.",
  "Shortcuts.off": "Kürzel mit einer Taste sind auf diesem Gerät ausgeschaltet.",
  "Shortcuts.search": "Suchen oder Befehl ausführen",
  "Shortcuts.newNoteRow": "Neue Notiz",
  "Shortcuts.feedbackRow": "Feedback senden",
  "Shortcuts.undo": "Löschen rückgängig machen, solange die Meldung zu sehen ist",
  "Shortcuts.notifications": "Benachrichtigungen",
  "Shortcuts.profile": "Profil",
  "Shortcuts.dateRange": "Zeitraum ändern",
  "Shortcuts.customise": "Übersicht anpassen",
  "Shortcuts.addNote": "Notiz hinzufügen",
  "Shortcuts.addAndOpen": "Hinzufügen und öffnen",
  "TagEditor.title": "Tag",
  "TagEditor.back": "Zurück zu den Tags",
  "TagEditor.notFound": "Diesen Tag gibt es nicht.",
  "TagEditor.notFoundHint": "Vielleicht wurde er gelöscht.",
  "TagEditor.loading": "Tag wird geladen …",
  "TagEditor.new": "Neuer Tag",
  "TagEditor.offlineTitle": "Du bist offline",
  "TagEditor.offline":
    "Deine Änderungen werden auf diesem Gerät gespeichert und synchronisiert, sobald du wieder online bist.",
  "TagEditor.readOnly": "Nur Bearbeiter können Tags in dieser Gruppe ändern.",
  "TagEditor.name": "Name",
  "TagEditor.nameHint": "Alle in <group>{group}</group> sehen diesen Tag.",
  "TagEditor.namePlaceholder": "Name des Tags",
  "TagEditor.saving": "Wird gespeichert …",
  "TagEditor.creating": "Wird erstellt …",
  "TagEditor.save": "Tag speichern",
  "TagEditor.create": "Tag erstellen",
  "TagEditorView.createdTitle": "Tag erstellt",
  "TagEditorView.created": "„{name}“ erstellt.",
  "TagEditorView.savedTitle": "Tag gespeichert",
  "TagEditorView.saved": "„{name}“ gespeichert.",
  "TagEditorView.discardTitle": "Änderungen verwerfen?",
  "TagEditorView.discard": "Deine Änderungen an „{name}“ sind noch nicht gespeichert.",
  "TagEditorView.discardNew": "Du hast diesen Tag noch nicht erstellt.",
  "TagEditorView.discardLeave": "Änderungen verwerfen",
  "TagEditorView.discardStay": "Weiter bearbeiten",
  "TagMessages.nameRequired": "Gib einen Namen ein.",
  "TagMessages.nameTaken": "In dieser Gruppe gibt es schon einen Tag mit diesem Namen.",
  "TagMessages.conflict":
    "Jemand hat diesen Tag geändert, seit du ihn geöffnet hast. Du siehst jetzt die neueste Version.",
  "TagMessages.gone": "Dieser Tag wurde gelöscht.",
  "TagMessages.load": "Die Tags konnten nicht geladen werden",
  "TagMessages.create": "Der Tag konnte nicht erstellt werden. Versuche es noch einmal.",
  "TagMessages.save": "Der Tag konnte nicht gespeichert werden. Versuche es noch einmal.",
  "TagMessages.delete": "Der Tag konnte nicht gelöscht werden",
  "TagParts.list": "Tags",
  "TagParts.more": "und {names}",
  "TagParts.noNotes": "Keine Notizen",
  "TagParts.noteCount": {
    "one": "{count} Notiz",
    "other": "{count} Notizen",
  },
  "TagParts.deleteNone": "Keine Notiz hat diesen Tag.",
  "TagParts.deleteUnknown":
    "Er wird von allen Notizen entfernt, die ihn haben. Die Notizen bleiben.",
  "TagParts.deletePlain": "Er wird überall entfernt, wo er verwendet wird.",
  "TagParts.deleteCount": {
    "one": "Er wird von {count} Notiz entfernt. Die Notiz bleibt.",
    "other": "Er wird von {count} Notizen entfernt. Die Notizen bleiben.",
  },
  "TagSync.gone": "Dieser Tag wurde gelöscht, während du offline warst.",
  "TagSync.rejected": "Der Server hat diesen Tag nicht angenommen.",
  "TagSync.version": "Jemand hat diesen Tag geändert, während du offline warst.",
  "Tags.title": "Tags",
  "Tags.new": "Neuer Tag",
  "Tags.readOnly": "Du kannst diese Tags ansehen, aber nur Bearbeiter können sie ändern.",
  "Tags.loading": "Tags werden geladen …",
  "Tags.empty": "Noch keine Tags",
  "Tags.emptyHint": "Versieh Notizen mit Tags, damit du sie später leicht wiederfindest.",
  "Tags.emptyHintPlain": "Leg Tags an, damit du später alles leicht wiederfindest.",
  "Tags.edit": "{name} bearbeiten",
  "Tags.showNotes": {
    "one": "Die Notiz mit dem Tag {name} anzeigen",
    "other": "Die {count} Notizen mit dem Tag {name} anzeigen",
  },
  "Tags.actions": "Aktionen für {name}",
  "Tags.editTag": "Tag bearbeiten",
  "Tags.deleteTag": "Tag löschen",
  "Tags.deleting": "Wird gelöscht …",
  "Tags.deleteTitle": "Tag „{name}“ löschen?",
  "Tags.cancel": "Abbrechen",
  "TagToasts.deletedTitle": "Tag gelöscht",
  "TagToasts.deleted": "„{name}“ wurde gelöscht.",
  "TagToasts.deletedFromNotes": {
    "one": "„{name}“ wurde gelöscht und von {count} Notiz entfernt.",
    "other": "„{name}“ wurde gelöscht und von {count} Notizen entfernt.",
  },
  "TelegramNotification.open": "Öffnen",
  "TelegramBot.linkButton": "Verknüpfen",
  "TelegramBot.confirmNameAddress":
    "Dieses Telegram mit dem Benutzerkonto von {name} bei {app} ({address}) verknüpfen? Tippe nur auf „{button}“, wenn es dein eigenes Benutzerkonto ist. Wenn du das nicht angefordert hast, ignoriere diese Nachricht.",
  "TelegramBot.confirmName":
    "Dieses Telegram mit dem Benutzerkonto von {name} bei {app} verknüpfen? Tippe nur auf „{button}“, wenn es dein eigenes Benutzerkonto ist. Wenn du das nicht angefordert hast, ignoriere diese Nachricht.",
  "TelegramBot.confirmAddress":
    "Dieses Telegram mit einem Benutzerkonto bei {app} ({address}) verknüpfen? Tippe nur auf „{button}“, wenn es dein eigenes Benutzerkonto ist. Wenn du das nicht angefordert hast, ignoriere diese Nachricht.",
  "TelegramBot.confirmAnonymous":
    "Dieses Telegram mit einem Benutzerkonto bei {app} ohne Namen und E-Mail-Adresse verknüpfen? Tippe nur auf „{button}“, wenn es dein eigenes Benutzerkonto ist. Wenn du das nicht angefordert hast, ignoriere diese Nachricht.",
  "TelegramBot.linked":
    "Fertig: Dieser Chat ist mit deinem Benutzerkonto verknüpft. Deine Benachrichtigungen kommen jetzt hier an. Schick /help, um zu sehen, was ich kann.",
  "TelegramBot.already": "Dieses Telegram-Konto ist schon mit deinem Benutzerkonto verknüpft.",
  "TelegramBot.taken":
    "Dieses Telegram-Konto ist mit einem anderen Benutzerkonto verknüpft. Schick zuerst /unlink und dann noch einmal den Code.",
  "TelegramBot.invalid": {
    "one":
      "Dieser Code funktioniert nicht. Vielleicht ist er vertippt, schon benutzt oder älter als {count} Minute. Erstelle in der App einen neuen.",
    "other":
      "Dieser Code funktioniert nicht. Vielleicht ist er vertippt, schon benutzt oder älter als {count} Minuten. Erstelle in der App einen neuen.",
  },
  "TelegramBot.stale": {
    "one":
      "Dieser Button funktioniert nicht mehr: Er wurde schon benutzt, ein neuerer hat ihn ersetzt, er ist älter als {count} Minute, das Passwort des Kontos wurde zurückgesetzt oder geändert, oder das Konto wurde gelöscht oder gesperrt. Um diesen Chat zu verknüpfen, erstelle in der App einen neuen Code.",
    "other":
      "Dieser Button funktioniert nicht mehr: Er wurde schon benutzt, ein neuerer hat ihn ersetzt, er ist älter als {count} Minuten, das Passwort des Kontos wurde zurückgesetzt oder geändert, oder das Konto wurde gelöscht oder gesperrt. Um diesen Chat zu verknüpfen, erstelle in der App einen neuen Code.",
  },
  "TelegramBot.privateOnly": "Schick mir das in einem privaten Chat.",
  "TelegramBot.codeSpent":
    "Dieser Code wurde dort gesendet, wo andere ihn lesen können, deshalb funktioniert er nicht mehr. Erstelle in der App einen neuen und schick ihn mir in einem privaten Chat.",
  "TelegramBot.unlinked":
    "Getrennt. Dieser Chat bekommt keine Benachrichtigungen mehr von deinem Benutzerkonto.",
  "TelegramBot.notLinked": "Dieses Telegram-Konto ist mit keinem Benutzerkonto verknüpft.",
  "TelegramBot.howToLink":
    "Um dein Benutzerkonto zu verknüpfen, öffne {url}, wähle „{action}“ und schick mir den Code, der dort angezeigt wird.",
  "TelegramBot.hello":
    "Hallo! Dein Benutzerkonto ist verknüpft. Schick /help, um zu sehen, was ich kann.",
  "TelegramBot.helloName":
    "Hallo {name}! Dein Benutzerkonto ist verknüpft. Schick /help, um zu sehen, was ich kann.",
  "TelegramBot.expense": "Ausgabe",
  "TelegramBot.income": "Einnahme",
  "TelegramBot.askAmount": "Wie viel? In {currency}, von {account}.",
  "TelegramBot.askIncomeAmount": "Wie viel? In {currency}, auf {account}.",
  "TelegramBot.summary": "{kind}: {amount} · {account} · {category} · heute",
  "TelegramBot.noCategory": "keine Kategorie",
  "TelegramBot.save": "Speichern",
  "TelegramBot.account": "Konto",
  "TelegramBot.category": "Kategorie",
  "TelegramBot.cancel": "Abbrechen",
  "TelegramBot.back": "Zurück",
  "TelegramBot.pickAccount": "Welches Konto?",
  "TelegramBot.pickCategory": "Welche Kategorie?",
  "TelegramBot.pickHousehold": "Welcher Haushalt?",
  "TelegramBot.needCategory": "Wähl zuerst eine Kategorie.",
  "TelegramBot.noCategories":
    "Dieser Haushalt hat noch keine Kategorie dieser Art. Leg eine in der App an.",
  "TelegramBot.saved": "Gespeichert.",
  "TelegramBot.cancelled": "Abgebrochen. Nichts wurde gespeichert.",
  "TelegramBot.noHousehold": "Du bist noch in keinem Haushalt. Leg zuerst einen in der App an.",
  "TelegramBot.noAccount":
    "Dieser Haushalt hat noch kein offenes Konto. Leg zuerst eines in der App an.",
  "TelegramBot.notAmount": "Das ist kein Betrag.",
  "TelegramBot.tooManyDecimals": "Das hat zu viele Nachkommastellen für {currency}.",
  "TelegramBot.tooLarge": "Dieser Betrag ist zu groß.",
  "TelegramBot.notPositive": "Der Betrag muss größer als null sein.",
  "TelegramBot.viewer":
    "Du kannst diesen Haushalt nur ansehen, darum kannst du keine Buchungen hinzufügen. Bitte den Inhaber, dich zum Bearbeiter zu machen.",
  "TelegramBot.notMember": "Du bist kein Mitglied dieses Haushalts mehr.",
  "TelegramBot.unavailable":
    "Dieses Konto oder diese Kategorie ist in diesem Haushalt nicht verfügbar.",
  "TelegramBot.planFull": "Der Tarif dieses Haushalts hat keinen Platz für weitere Buchungen.",
  "TelegramBot.entryStale":
    "Diese Buchung ist schon abgeschlossen oder abgelaufen. Schick /expense oder /income, um eine neue zu beginnen.",
  "TelegramBot.transferNeedsTwo":
    "Für eine Umbuchung brauchst du zwei offene Konten. Leg zuerst in der App ein weiteres Konto an.",
  "TelegramBot.transferPickFrom": "Von welchem Konto möchtest du Geld umbuchen?",
  "TelegramBot.transferPickTo": "Auf welches Konto soll es gehen?",
  "TelegramBot.transferAskSent": "Wie viel geht von {account} ab? In {currency}.",
  "TelegramBot.transferAskReceived": "Wie viel kommt bei {account} an? In {currency}.",
  "TelegramBot.transferUseRate": "Tageskurs verwenden",
  "TelegramBot.transferSummary": "Umbuchung heute: {sent} von {from}, {received} auf {to}.",
  "TelegramBot.transferSummaryRate":
    "Umbuchung heute: {sent} von {from} auf {to}, umgerechnet zum Tageskurs.",
  "TelegramBot.transferSaved":
    "Gespeichert: {sent} von {from} abgebucht, {received} auf {to} gutgeschrieben.",
  "TelegramBot.transferConverted": "Zum Tageskurs umgerechnet.",
  "TelegramBot.transferNoRate": "Für diese Umbuchung gibt es keinen passenden Wechselkurs.",
  "TelegramBot.transferViewer":
    "Du kannst diesen Haushalt nur ansehen, darum kannst du kein Geld zwischen seinen Konten umbuchen. Bitte den Inhaber, dich zum Bearbeiter zu machen.",
  "TelegramBot.transferUnavailable":
    "Dieses Konto lässt sich für diese Umbuchung nicht verwenden. Schick /transfer, um neu zu beginnen.",
  "TelegramBot.transferStale":
    "Diese Umbuchung ist schon abgeschlossen oder abgelaufen. Schick /transfer, um eine neue zu beginnen.",
  "TelegramBot.figure": "{label}: {value}",
  "TelegramBot.noTotal": "Eine Summe gibt es noch nicht: Keines dieser Konten ließ sich umrechnen.",
  "TelegramBot.moreAccounts": {
    "one": "Und {count} weiteres Konto",
    "other": "Und {count} weitere Konten",
  },
  "TelegramBot.moreCurrencies": {
    "one": "noch {count} Währung",
    "other": "noch {count} Währungen",
  },
  "UndoToast.title": "Notiz gelöscht",
  "UndoToast.deleted": "„{title}“ wurde gelöscht.",
  "UndoToast.deletedUntitled": "Die Notiz wurde gelöscht.",
  "UndoToast.keyHint": "Drück {key}, um es rückgängig zu machen.",
  "UndoToast.undo": "Rückgängig",
  "ApiDocsLink.newTab": ", öffnet in einem neuen Tab",
  "ApiTokenNewScreen.title": "Neues API-Token",
  "ApiTokenNewScreen.copyTitle": "Kopiere dein Token",
  "ApiTokenNewScreen.back": "Zurück zu API-Tokens und Apps",
  "ApiTokenNewScreen.intro":
    "Mit einem Token kann ein Skript über die API auf eine Gruppe zugreifen.",
  "ApiTokenNewScreen.docs": "API-Dokumentation lesen",
  "ApiTokenNewScreen.loadingGroups": "Deine Gruppen werden geladen …",
  "ApiTokenNewScreen.noGroup": "Du bist in keiner Gruppe, für die du ein Token erstellen kannst.",
  "ApiTokenNewScreen.backToProfile": "Zurück zum Profil",
  "ApiTokenNewScreen.offlineTitle": "Du bist offline",
  "ApiTokenNewScreen.offline":
    "Zum Erstellen eines Tokens brauchst du eine Verbindung. Versuche es noch einmal, wenn du wieder online bist.",
  "ApiTokenNewScreen.name": "Name",
  "ApiTokenNewScreen.nameHint": "Damit du deine Tokens auseinanderhältst, etwa „Backup-Skript“.",
  "ApiTokenNewScreen.nameMissing": "Gib einen Namen ein.",
  "ApiTokenNewScreen.group": "Gruppe",
  "ApiTokenNewScreen.access": "Zugriff",
  "ApiTokenNewScreen.expiresAfter": "Gültig für",
  "ApiTokenNewScreen.days": {
    "one": "{count} Tag",
    "other": "{count} Tage",
  },
  "ApiTokenNewScreen.never": "Unbegrenzt",
  "ApiTokenNewScreen.password": "Dein Passwort",
  "ApiTokenNewScreen.passwordHint":
    "Ein Token funktioniert ohne dein Passwort, deshalb fragen wir danach, bevor wir eins erstellen.",
  "ApiTokenNewScreen.passwordMissing": "Gib dein Passwort ein, um ein Token zu erstellen.",
  "ApiTokenNewScreen.createFailed":
    "Das Token konnte nicht erstellt werden. Versuche es noch einmal.",
  "ApiTokenNewScreen.cancel": "Abbrechen",
  "ApiTokenNewScreen.creating": "Wird erstellt …",
  "ApiTokenNewScreen.create": "Token erstellen",
  "ApiTokenNewScreen.copyNow":
    "Kopiere dieses Token jetzt und bewahre es sicher auf. Du kannst es danach nicht mehr sehen.",
  "ApiTokenNewScreen.copy": "Token kopieren",
  "ApiTokenNewScreen.copied": "Token kopiert",
  "ApiTokenNewScreen.sendAs": "Sende es als <code>{header}</code>.",
  "ApiTokenNewScreen.yourToken": "dein-token",
  "ApiTokenNewScreen.quickStart": "Zum Schnellstart",
  "ApiTokenNewScreen.done": "Fertig",
  "ApiTokenNewView.leaveTitle": "Gehen, ohne zu kopieren?",
  "ApiTokenNewView.leaveMessage": "Dieses Token kannst du danach nicht mehr sehen.",
  "ApiTokenNewView.leave": "Gehen",
  "ApiTokenNewView.stay": "Bleiben",
  "ApiTokenNewView.discardTitle": "Änderungen verwerfen?",
  "ApiTokenNewView.discardMessage": "Du hast dieses Token noch nicht erstellt.",
  "ApiTokenNewView.discard": "Änderungen verwerfen",
  "ApiTokenNewView.keepEditing": "Weiter bearbeiten",
  "ApiTokens.failed":
    "Deine Tokens und Apps konnten nicht geladen oder geändert werden. Versuche es noch einmal.",
  "ApiTokens.savedCopyTitle": "Gespeicherte Kopie deiner Tokens und Apps",
  "ApiTokens.savedCopyBody":
    "Der Server ist nicht erreichbar. Du siehst die auf diesem Gerät gespeicherte Liste vom {time}. Was seitdem hinzugefügt oder widerrufen wurde, fehlt.",
  "ApiTokens.connectApp": "App verbinden",
  "ApiTokens.new": "Neues Token",
  "ApiTokens.howToUse": "So nutzt du ein Token",
  "ApiTokens.loading": "Deine Tokens und Apps werden geladen …",
  "ApiTokens.emptyTitle": "Noch hat nichts Zugriff",
  "ApiTokens.emptyText":
    "Erstelle ein Token für ein Skript oder verbinde eine App wie Claude oder Gemini. Jedes davon arbeitet in einer Gruppe.",
  "ApiTokens.revokeFailed": "„{name}“ konnte nicht widerrufen werden. {reason}",
  "ApiTokens.stillApproved":
    "Die App wurde mehrmals freigegeben und hat noch Zugriff. Widerrufe ihn in der Liste.",
  "ApiTokens.alreadyEnded": "„{name}“ hat keinen Zugriff mehr. Es gibt nichts mehr zu widerrufen.",
  "ApiTokens.revokeNamed": "Widerrufen<name>: {name}</name>",
  "ApiTokens.appBadge": "App",
  "ApiTokens.selfNamed": "Nennt sich „<name>{selfName}</name>“",
  "ApiTokens.passwordRevokes":
    "Wenn du dein Passwort änderst oder zurücksetzt, werden alle Tokens und Apps widerrufen.",
  "ApiTokens.revokeTitle": "„<name>{name}</name>“ widerrufen?",
  "ApiTokens.revokeMessage":
    "Alles, was dieses Token nutzt, funktioniert ab sofort nicht mehr. Das lässt sich nicht rückgängig machen.",
  "ApiTokens.revoke": "Widerrufen",
  "ApiTokens.revokeAppTitle": "Zugriff von „<name>{name}</name>“ widerrufen?",
  "ApiTokens.revokeAppMessage":
    "Sie kann deine Gruppe ab sofort nicht mehr nutzen. Was sie schon gelesen hat, bleibt bei der Firma dahinter. Um sie wieder zu nutzen, verbinde sie erneut.",
  "ApiTokens.revokeApp": "Zugriff widerrufen",
  "ApiTokens.cancel": "Abbrechen",
  "ApiTokens.readWrite": "Lesen und schreiben",
  "ApiTokens.readOnly": "Nur lesen",
  "ApiTokens.expires": "Läuft ab <date>{date}</date>",
  "ApiTokens.neverExpires": "Läuft nie ab",
  "ApiTokens.lastUsed": "Zuletzt genutzt <when>{when}</when>",
  "ApiTokens.neverUsed": "Noch nie genutzt",
  "AppCredentials.title": "App-Zugangsdaten",
  "AppCredentials.text":
    "Jede Client ID und jedes Client secret, die du für eine App erstellt hast.",
  "AppCredentials.redirect": "Leitet dich zurück zu <host>{redirectHost}</host>",
  "AppCredentials.created": "Erstellt am <date>{date}</date>",
  "AppCredentials.deleteFailed": "„{name}“ konnte nicht gelöscht werden. {reason}",
  "AppCredentials.alreadyDeleted": "Die Zugangsdaten „{name}“ sind schon gelöscht.",
  "AppCredentials.deleteNamed": "Löschen<name>: {name}</name>",
  "AppCredentials.deleteTitle": "Zugangsdaten „<name>{name}</name>“ löschen?",
  "AppCredentials.deleteMessage":
    "Die App, die sie nutzt, verliert sofort den Zugriff. Das lässt sich nicht rückgängig machen, aber du kannst neue erstellen.",
  "AppCredentials.delete": "Zugangsdaten löschen",
  "AppCredentials.cancel": "Abbrechen",
  "AppCredentials.failed":
    "Deine App-Zugangsdaten konnten nicht geladen oder gelöscht werden. Versuche es noch einmal.",
  "AppNewScreen.title": "App verbinden",
  "AppNewScreen.back": "Zurück zu API-Tokens und Apps",
  "AppNewScreen.intro":
    "Lass einen KI-Assistenten wie Claude oder Gemini auf eine deiner Gruppen zugreifen. Du gibst ihn frei, bevor er etwas lesen kann.",
  "AppNewScreen.docs": "So verbindest du eine App",
  "AppNewScreen.noGroupText": "Eine App arbeitet in einer Gruppe, und du bist in keiner.",
  "AppNewScreen.addressTitle": "1. Serveradresse kopieren",
  "AppNewScreen.addressText":
    "Füge sie in der App dort ein, wo sie nach einer Serveradresse oder URL fragt.",
  "AppNewScreen.address": "Serveradresse",
  "AppNewScreen.copyAddress": "Adresse kopieren",
  "AppNewScreen.addressEnough":
    "Wenn die App sonst nichts verlangt, bist du hier fertig. Sie leitet dich zu einer Seite weiter, auf der du sie freigibst.",
  "AppNewScreen.credentialsTitle": "2. Zugangsdaten erstellen, falls die App sie verlangt",
  "AppNewScreen.credentialsText":
    "Manche Apps, zum Beispiel Gemini, verlangen auch eine Client ID und ein Client secret.",
  "AppNewScreen.name": "Name",
  "AppNewScreen.nameHint": "Die App, die du verbindest, zum Beispiel „Gemini“.",
  "AppNewScreen.nameMissing": "Gib einen Namen ein.",
  "AppNewScreen.redirect": "Weiterleitungsadresse",
  "AppNewScreen.redirectHint":
    "Die App zeigt sie an, oft als „Redirect URI“. Kopiere sie genau so.",
  "AppNewScreen.redirectMissing": "Gib die Weiterleitungsadresse ein, die die App anzeigt.",
  "AppNewScreen.redirectInvalid": "Gib die vollständige Adresse ein, beginnend mit https://.",
  "AppNewScreen.password": "Dein Passwort",
  "AppNewScreen.passwordHint":
    "Bestätigt, dass du es bist, bevor die Zugangsdaten erstellt werden.",
  "AppNewScreen.passwordMissing": "Gib dein Passwort ein, um Zugangsdaten zu erstellen.",
  "AppNewScreen.noPassword":
    "Dieses Konto hat kein Passwort. Lege zuerst eines in deinem Profil fest.",
  "AppNewScreen.cancel": "Abbrechen",
  "AppNewScreen.create": "Zugangsdaten erstellen",
  "AppNewScreen.creating": "Wird erstellt …",
  "AppNewScreen.limit":
    "Du kannst höchstens {max} Paare von Zugangsdaten gleichzeitig haben. Lösche eines, das du nicht mehr brauchst, und versuche es noch einmal.",
  "AppNewScreen.createFailed":
    "Die Zugangsdaten konnten nicht erstellt werden. Versuche es noch einmal.",
  "AppNewScreen.answerLost":
    "Keine Antwort vom Server. Die Zugangsdaten wurden möglicherweise erstellt. Sieh in deinem Profil nach, bevor du es noch einmal versuchst.",
  "AppNewScreen.offline":
    "Du brauchst eine Verbindung, um Zugangsdaten zu erstellen. Versuche es noch einmal, wenn du wieder online bist.",
  "AppNewScreen.copyTitle": "Kopiere deine Zugangsdaten",
  "AppNewScreen.copyNow":
    "Kopiere das Client secret jetzt. Du kannst es später nicht mehr ansehen.",
  "AppNewScreen.clientId": "Client ID",
  "AppNewScreen.copyId": "Client ID kopieren",
  "AppNewScreen.clientSecret": "Client secret",
  "AppNewScreen.copySecret": "Client secret kopieren",
  "AppNewScreen.copied": "Kopiert",
  "AppNewScreen.copyFailed": "Kopieren fehlgeschlagen. Markiere den Text und kopiere ihn selbst.",
  "AppNewScreen.next":
    "Füge alle drei Werte in der App ein und verbinde sie. Sie leitet dich zu einer Seite weiter, auf der du sie freigibst.",
  "AppNewScreen.lostSecret":
    "Das Secret später verloren? Lösche diese Zugangsdaten und erstelle neue.",
  "AppNewScreen.done": "Fertig",
  "AppNewView.leaveMessage":
    "Du kannst das Client secret nicht noch einmal ansehen. Ohne das Secret musst du diese Zugangsdaten löschen und neue erstellen.",
  "AppNewView.discardMessage": "Du hast diese Zugangsdaten noch nicht erstellt.",
  "AccountDelete.members":
    "Andere nutzen sie noch. Übertrage sie oder entferne die anderen Mitglieder.",
  "AccountDelete.subscription": "Sie hat noch einen bezahlten Tarif. Kündige zuerst den Tarif.",
  "AccountDelete.planEnding":
    "Ihr Tarif ist gekündigt, läuft aber noch bis zum {day}. Warte, bis er endet.",
  "AccountDelete.planEndingPeriod":
    "Ihr Tarif ist gekündigt, läuft aber noch bis zum Ende des Zeitraums. Warte, bis er endet.",
  "AccountDelete.title": "Mein Benutzerkonto löschen",
  "AccountDelete.summary": {
    "one":
      "Dein Benutzerkonto und die Gruppen, die nur du nutzt, werden {count} Tag nach deiner Anfrage endgültig gelöscht. Melde dich vorher an, wenn du sie behalten willst.",
    "other":
      "Dein Benutzerkonto und die Gruppen, die nur du nutzt, werden {count} Tage nach deiner Anfrage endgültig gelöscht. Melde dich vorher an, wenn du sie behalten willst.",
  },
  "AccountDelete.copyFirst": "Willst du vorher eine Kopie? <link>Lade deine Daten herunter</link>.",
  "AccountDelete.deleteHidden": "Löschen<hidden>: mein Benutzerkonto</hidden>",
  "AccountDelete.checking": "Dein Benutzerkonto wird geprüft …",
  "AccountDelete.explain": {
    "one":
      "Du wirst sofort auf allen Geräten abgemeldet. Dein Benutzerkonto und die Gruppen, die nur du nutzt, werden in {count} Tag endgültig gelöscht. Melde dich vorher an, um dein Benutzerkonto wiederherzustellen. Was du in Gruppen anderer hinzugefügt hast, bleibt dort, auch Buchungen, Umbuchungen, Budgets und Notizen, und wird „Gelöschter Nutzer“ zugeordnet.",
    "other":
      "Du wirst sofort auf allen Geräten abgemeldet. Dein Benutzerkonto und die Gruppen, die nur du nutzt, werden in {count} Tagen endgültig gelöscht. Melde dich vorher an, um dein Benutzerkonto wiederherzustellen. Was du in Gruppen anderer hinzugefügt hast, bleibt dort, auch Buchungen, Umbuchungen, Budgets und Notizen, und wird „Gelöschter Nutzer“ zugeordnet.",
  },
  "AccountDelete.deleting": "Wird gelöscht …",
  "AccountDelete.blocked": "Kläre die folgenden Punkte, bevor du dein Benutzerkonto löschst.",
  "AccountDelete.personalPlan": "Dein persönlicher Tarif",
  "AccountDelete.personalSubscription": "Kündige zuerst deinen persönlichen Tarif.",
  "AccountDelete.personalEnding":
    "Dein Tarif ist gekündigt, läuft aber noch bis {day}. Warte, bis er endet.",
  "AccountDelete.personalEndingPeriod":
    "Dein Tarif ist gekündigt. Warte, bis der bezahlte Zeitraum endet.",
  "ApprovalPage.pageTitle": "{app} verbinden · {product}",
  "ApprovalPage.title": "{app} mit {product} verbinden?",
  "ApprovalPage.selfNamed":
    "Die App nennt sich „<name>{selfName}</name>“. Diesen Namen haben wir nicht geprüft.",
  "ApprovalPage.ownCredentials": "Du hast diese Zugangsdaten am {date} erstellt.",
  "ApprovalPage.signedInAs": "Angemeldet als",
  "ApprovalPage.sendsBackTo": "Ziel der Weiterleitung",
  "ApprovalPage.thisComputer": "Dieser Computer ({redirectHost})",
  "ApprovalPage.accessEnds": "Zugriff endet",
  "ApprovalPage.accessEndsValue": "{date} oder wenn du ihn widerrufst",
  "ApprovalPage.replaces":
    "Du hast {app} am {date} freigegeben. Sobald sich die App wieder verbindet, ersetzt diese Freigabe die alte.",
  "ApprovalPage.oneAccount":
    "Eine Gruppe arbeitet mit nur einem {app}-Konto. Verbindest du ein zweites Konto mit derselben Gruppe, funktioniert das erste nicht mehr.",
  "ApprovalPage.oneGroup": "Die App arbeitet nur in deiner Gruppe „<name>{group}</name>“.",
  "ApprovalPage.group": "Gruppe",
  "ApprovalPage.groupHint": "Die App arbeitet nur in dieser Gruppe.",
  "ApprovalPage.access": "Zugriff",
  "ApprovalPage.accessHint": "<label>{label}.</label> {text}",
  "ApprovalPage.readOnlyHint": "Die App kann die Notizen der Gruppe lesen, aber nichts ändern.",
  "ApprovalPage.readWriteHint":
    "Sie kann außerdem Notizen hinzufügen und bearbeiten, aber nicht löschen.",
  "ApprovalPage.readOnlyDataHint": "Die App kann die Daten der Gruppe lesen, aber nichts ändern.",
  "ApprovalPage.readWriteDataHint": "Sie kann außerdem Daten der Gruppe hinzufügen und bearbeiten.",
  "ApprovalPage.cannot": "Dein Passwort, dein Profil und deine anderen Gruppen bekommt sie nie.",
  "ApprovalPage.data":
    "Was {app} liest, wird an das Unternehmen gesendet, das hinter der App steht, und nach dessen Bedingungen verarbeitet. Widerrufst du den Zugriff, liest die App nichts Neues mehr. Bereits Gesendetes wird dadurch nicht gelöscht.",
  "ApprovalPage.loopbackTitle": "Hier verbindet sich ein Programm auf deinem Computer",
  "ApprovalPage.loopback":
    "Gib den Zugriff nur frei, wenn {app} gerade auf diesem Computer läuft. Ein anderes Programm könnte denselben Namen verwenden.",
  "ApprovalPage.startedByYou":
    "Gib den Zugriff nur frei, wenn du das gerade selbst in {app} gestartet hast. Hat dir jemand diesen Link geschickt, brich ab.",
  "ApprovalPage.password": "Dein Passwort",
  "ApprovalPage.passwordHint":
    "Die App sieht es nie. Wir fragen danach, damit niemand anderes eine App für dich freigeben kann.",
  "ApprovalPage.code": "Code aus deiner Authenticator-App",
  "ApprovalPage.approve": "Zugriff freigeben",
  "ApprovalPage.cancel": "Abbrechen",
  "ApprovalPage.groupMissing": "Wähle die Gruppe, in der die App arbeiten soll.",
  "ApprovalPage.passwordMissing": "Gib dein Passwort ein, um den Zugriff freizugeben.",
  "ApprovalPage.codeMissing":
    "Gib dein Passwort noch einmal ein und dazu den Code aus deiner Authenticator-App.",
  "ApprovalPage.codeInvalid":
    "Der Code hat nicht funktioniert. Gib dein Passwort noch einmal ein und dazu einen neuen Code.",
  "ApprovalPage.lockedMinutes": {
    "one": "Zu viele falsche Eingaben. Versuche es in {count} Minute noch einmal.",
    "other": "Zu viele falsche Eingaben. Versuche es in {count} Minuten noch einmal.",
  },
  "ApprovalPage.lockedHours": {
    "one": "Zu viele falsche Eingaben. Versuche es in {count} Stunde noch einmal.",
    "other": "Zu viele falsche Eingaben. Versuche es in {count} Stunden noch einmal.",
  },
  "ApprovalPage.failed":
    "Bei uns ist etwas schiefgegangen. Es wurde nichts freigegeben. Versuche es noch einmal.",
  "ApprovalPage.expiredTitle": "Diese Anfrage ist abgelaufen",
  "ApprovalPage.expiredText":
    "Hier wurde nichts freigegeben. Geh zurück zur App und verbinde sie noch einmal.",
  "ApprovalPage.unknownTitle": "Wir kennen diese App nicht",
  "ApprovalPage.unknownText":
    "Prüfe die Client ID, die du in der App eingegeben hast. Hast du ihre Zugangsdaten gelöscht, erstelle neue.",
  "ApprovalPage.unreachableTitle": "Wir konnten diese App nicht prüfen",
  "ApprovalPage.unreachableText":
    "{app} hat die nötigen Angaben nicht gesendet. Warte ein paar Minuten und verbinde dich dann in der App noch einmal.",
  "ApprovalPage.untrustedTitle": "Diese App lässt sich so nicht verbinden",
  "ApprovalPage.untrustedText":
    "{app} steht nicht auf der Liste vertrauenswürdiger Apps dieses Servers. Wenn du in der App eine Client ID und ein Client secret eingeben kannst, erstelle in deinem Profil Zugangsdaten für sie.",
  "ApprovalPage.redirectTitle": "Die Weiterleitungsadresse stimmt nicht überein",
  "ApprovalPage.redirectText":
    "Wir haben hier angehalten, um deine Daten zu schützen. Verbinde dich in der App noch einmal. Passiert das öfter, sag den Entwicklern der App Bescheid.",
  "ApprovalPage.redirectOwnText":
    "Wir haben hier angehalten, um deine Daten zu schützen. Lösche diese Zugangsdaten und erstelle neue mit genau der Adresse, die die App anzeigt.",
  "ApprovalPage.notYoursTitle": "Diese Zugangsdaten gehören zu einem anderen Konto",
  "ApprovalPage.notYoursText":
    "Nur das Konto, das sie erstellt hat, kann sie freigeben. Ist es deins, melde dich damit an und verbinde dich noch einmal. Wenn nicht, erstelle eigene Zugangsdaten.",
  "ApprovalPage.noGroupTitle": "Du brauchst zuerst eine Gruppe",
  "ApprovalPage.noGroupText":
    "Eine App arbeitet in einer Gruppe, und du bist noch in keiner. Erstelle eine Gruppe und verbinde dich dann in der App noch einmal.",
  "ApprovalPage.noPasswordTitle": "Lege zuerst ein Passwort fest",
  "ApprovalPage.noPasswordText":
    "Um eine App freizugeben, brauchst du dein Passwort, und dieses Konto hat keins. Lege eins in deinem Profil fest und verbinde dich dann in der App noch einmal.",
  "ApprovalPage.limitTitle": "Du hast das Limit für Tokens und Apps erreicht",
  "ApprovalPage.limitText":
    "Du kannst {max} gleichzeitig haben. Widerrufe etwas, das du nicht mehr nutzt, und verbinde dich dann in der App noch einmal.",
  "ApprovalPage.brokenTitle": "Dieser Link ist unvollständig",
  "ApprovalPage.brokenText":
    "Geh zurück zur App und verbinde sie noch einmal. Verwende keinen kopierten Link.",
  "ApprovalPage.createGroup": "Gruppe erstellen",
  "ApprovalPage.openTokens": "API-Tokens und Apps öffnen",
  "ApprovalPage.openCredentials": "App-Zugangsdaten öffnen",
  "ApprovalPage.openProduct": "{product} öffnen",
  "AuthScreen.demoNote":
    "Diese öffentliche Demo wird täglich gelöscht, gib also nichts Echtes ein.",
  "AuthScreen.demoMore": "Mehr über die Demo",
  "AuthScreen.demoDetails":
    "Neue Benutzerkonten starten mit Beispielhaushalten zum Ausprobieren. Bei der täglichen Löschung verschwinden dein Benutzerkonto und alles darin.",
  "AuthScreen.demoGuestDetails":
    "Jedes neue Benutzerkonto, ob Gast oder nicht, startet mit Beispielhaushalten zum Ausprobieren. Bei der täglichen Löschung verschwinden dein Benutzerkonto und alles darin.",
  "AuthScreen.tryFirst":
    "Probier die App erst aus oder registriere dich mit deiner E-Mail-Adresse.",
  "AuthScreen.invitedTitle": "Du bist in eine Gruppe eingeladen",
  "AuthScreen.invitedSignIn": "Melde dich an, um die Einladung zu sehen und beizutreten.",
  "AuthScreen.invitedSignUp":
    "Erstelle ein Benutzerkonto, um die Einladung zu sehen und beizutreten. Du hast schon eins? Dann melde dich an.",
  "AuthScreen.inviteOnlyTitle": "Du brauchst eine Einladung",
  "AuthScreen.inviteOnly":
    "Auf diesem Server kannst du dich nur mit einer Einladung registrieren. Bitte ein Mitglied, dir einen Einladungslink zu schicken.",
  "AuthScreen.signIn": "Anmelden",
  "AuthScreen.loginOrUsername": "E-Mail-Adresse oder Benutzername",
  "AuthScreen.email": "E-Mail-Adresse",
  "AuthScreen.signInTitle": "Willkommen zurück",
  "AuthScreen.signInDescription":
    "Melde dich mit deiner E-Mail-Adresse oder deinem Benutzernamen an.",
  "AuthScreen.signInFailed": "Die Anmeldung hat nicht geklappt. Versuche es noch einmal.",
  "AuthScreen.signUpTitle": "Erstelle dein Benutzerkonto",
  "AuthScreen.signUpDescription":
    "Nur E-Mail-Adresse und Passwort. Wir schicken dir einen Code, um deine E-Mail-Adresse zu bestätigen.",
  "AuthScreen.signUpFailed":
    "Dein Benutzerkonto konnte nicht erstellt werden. Versuche es noch einmal.",
  "AuthScreen.codeTitle": "Gib deinen Code ein",
  "AuthScreen.codeDescription":
    "Öffne deine Authenticator-App und gib den sechsstelligen Code ein, den sie anzeigt.",
  "AuthScreen.codeFailed": "Dieser Code hat nicht funktioniert. Versuche es noch einmal.",
  "AuthScreen.forgotten":
    "Erledigt. Dieser Browser merkt sich nicht mehr, wie du dich angemeldet hast.",
  "AuthScreen.lastPassword":
    "Letztes Mal hast du dich mit deinem Passwort angemeldet<email> ({email})</email>.",
  "AuthScreen.lastPasskey":
    "Letztes Mal hast du dich mit einem Passkey angemeldet<email> ({email})</email>.",
  "AuthScreen.lastLink":
    "Letztes Mal hast du dich mit einem Code per E-Mail angemeldet<email> ({email})</email>.",
  "AuthScreen.emailSignInCode": "Anmeldecode per E-Mail senden",
  "AuthScreen.emailSignUpCode": "Registrierungscode per E-Mail senden",
  "AuthScreen.lastProvider":
    "Letztes Mal hast du dich mit {provider} angemeldet<email> ({email})</email>.",
  "AuthScreen.forget": "Nicht du? Anderes Benutzerkonto verwenden",
  "AuthScreen.openProfile": "Dein Profil öffnen",
  "AuthScreen.noCodeTitle": "Kein Code nötig",
  "AuthScreen.noCodeText": "Für diese Anmeldung brauchst du keinen Code.",
  "AuthScreen.signedInTitle": "Du bist angemeldet",
  "AuthScreen.signedInText": "Hier gibt es nichts zu tun.",
  "AuthScreen.newHere": "Neu hier? <link>Benutzerkonto erstellen</link>",
  "AuthScreen.haveAccount": "Du hast schon ein Benutzerkonto? <link>Anmelden</link>",
  "AuthScreen.lostDevice": "Gerät verloren? Wiederherstellungscode verwenden",
  "AuthScreen.recoveryTitle": "Wiederherstellungscode verwenden",
  "AuthScreen.recoveryHint":
    "Gib einen der Codes ein, die du beim Einrichten des Zwei-Faktor-Schutzes gespeichert hast. Jeder Code gilt nur einmal.",
  "AuthScreen.recoveryCode": "Wiederherstellungscode",
  "AuthScreen.recoveryMissing": "Gib einen Wiederherstellungscode ein.",
  "AuthScreen.recoveryRejected":
    "Dieser Code ist falsch oder wurde schon verwendet. Prüfe ihn oder versuche es mit einem anderen Wiederherstellungscode.",
  "AuthScreen.useAuthenticator": "Stattdessen Code aus der Authenticator-App verwenden",
  "AuthScreen.sending": "Wird gesendet …",
  "AuthScreen.orCreate": "oder ein Benutzerkonto erstellen",
  "AuthScreen.price":
    "Um in einem neuen Haushalt Buchungen zu erfassen, brauchst du einen bezahlten Tarif.",
  "AuthScreen.seePricing": "Preise ansehen",
  "AuthScreen.dataProtection": "So werden deine Daten geschützt",
  "AuthScreen.createAccount": "Benutzerkonto erstellen",
  "AuthScreen.connectSignIn": "Melde dich an, um die App weiter zu verbinden.",
  "AuthScreen.connectSignUp": "Erstelle ein Konto, um die App weiter zu verbinden.",
  "AuthScreen.connectAgain": "Melde dich noch einmal an, um die App weiter zu verbinden.",
  "AuthScreen.continue": "Weiter",
  "AuthScreen.codeHint": "Sechs Ziffern aus deiner Authenticator-App.",
  "AuthScreen.forgotPassword": "Passwort vergessen?",
  "AuthScreen.otherWays": "Andere Anmeldemethoden",
  "AuthScreen.waitingDevice": "Warte auf dein Gerät …",
  "AuthScreen.passkey": "Mit Passkey anmelden",
  "AuthScreen.continueWith": "Weiter mit {provider}",
  "Honeypot.label": "Lass dieses Feld leer",
  "ConfirmSignUpScreen.failed": "Dein Benutzerkonto konnte nicht erstellt werden",
  "AppSignInScreen.title": "In der App abschließen",
  "AppSignInScreen.openApp":
    "Du hast diese Anmeldung in der App begonnen. Kehre zur App zurück, um sie abzuschließen.",
  "AppSignInScreen.signInHere": "Stattdessen hier anmelden",
  "AppSignInScreen.pending": "Du wirst angemeldet …",
  "ConfirmSignUpScreen.title": "Ein neues Benutzerkonto erstellen?",
  "ConfirmSignUpScreen.goneTitle": "Nichts zu bestätigen",
  "ConfirmSignUpScreen.gone":
    "Diese Anfrage ist nach zehn Minuten abgelaufen, oder du hast sie schon beantwortet. Es wurde kein Benutzerkonto erstellt.",
  "ConfirmSignUpScreen.backToSignIn": "Zurück zur Anmeldung",
  "ConfirmSignUpScreen.unknown":
    "Dieses {provider}-Konto ist hier mit keinem Benutzerkonto verknüpft.",
  "ConfirmSignUpScreen.unknownColon":
    "Dieses {provider}-Konto ist hier mit keinem Benutzerkonto verknüpft:",
  "ConfirmSignUpScreen.goBack":
    "Du hast schon ein Benutzerkonto? Geh zurück, melde dich wie gewohnt an und verknüpfe dann {provider} in deinem Profil. Es wurde noch nichts erstellt.",
  "ConfirmSignUpScreen.unconfirmed":
    "<strong>Ein Benutzerkonto hier nutzt diese E-Mail-Adresse bereits, hat sie aber nie bestätigt.</strong> Wenn du ein neues Benutzerkonto erstellst, wird das alte gesperrt: Sein Passwort funktioniert nicht mehr, und seine Geräte werden abgemeldet. Um es zu behalten, geh zurück, melde dich mit seinem Passwort an und bestätige die E-Mail-Adresse mit dem Code, den wir dir schicken.",
  "ConfirmSignUpScreen.back": "Ich habe schon ein Benutzerkonto. Zurück zur Anmeldung",
  "ConfirmSignUpScreen.creating": "Dein Benutzerkonto wird erstellt …",
  "ConfirmSignUpScreen.create": "Neues Benutzerkonto erstellen",
  "EmailScreen.verifyFailed": "Der Code konnte nicht geprüft werden",
  "EmailScreen.sendFailed": "Es konnte kein neuer Code gesendet werden",
  "EmailScreen.changeFailed": "Deine E-Mail-Adresse konnte nicht geändert werden",
  "EmailScreen.loadFailed": "Deine E-Mail-Adresse konnte nicht geladen werden",
  "EmailScreen.enterCode": "Code eingeben",
  "EmailScreen.banner": "Bestätige <email>{email}</email> mit dem Code, den wir dorthin schicken.",
  "EmailScreen.tryAgain": "Erneut versuchen",
  "EmailScreen.changeTitle": "E-Mail-Adresse ändern",
  "EmailScreen.addTitle": "E-Mail-Adresse hinzufügen",
  "EmailScreen.close": "Schließen",
  "EmailScreen.cancel": "Abbrechen",
  "EmailScreen.codeSent": {
    "one":
      "Gib den Code aus der E-Mail an <email>{email}</email> ein. Er funktioniert einmal und {count} Minute lang.",
    "other":
      "Gib den Code aus der E-Mail an <email>{email}</email> ein. Er funktioniert einmal und {count} Minuten lang.",
  },
  "EmailScreen.codeResent": "Ein neuer Code ist an <email>{email}</email> unterwegs.",
  "EmailScreen.codeSentKeep": {
    "one":
      "Gib den Code aus der E-Mail an <email>{email}</email> ein. Er funktioniert einmal und {count} Minute lang. Bis dahin meldest du dich weiter mit <current>{current}</current> an.",
    "other":
      "Gib den Code aus der E-Mail an <email>{email}</email> ein. Er funktioniert einmal und {count} Minuten lang. Bis dahin meldest du dich weiter mit <current>{current}</current> an.",
  },
  "EmailScreen.verify": "E-Mail-Adresse bestätigen",
  "EmailScreen.noMail": "Nichts angekommen? <button>Neuen Code senden</button>",
  "EmailScreen.changeProvider":
    "Wir schicken einen Code an deine neue E-Mail-Adresse. Sobald du ihn eingibst, wird die Adresse geändert. Du meldest dich weiter mit {providers} an.",
  "EmailScreen.changeKeep":
    "Wir schicken einen Code an deine neue E-Mail-Adresse. Bis du ihn eingibst, meldest du dich weiter mit <current>{current}</current> an.",
  "EmailScreen.changeNew":
    "Wir schicken einen Code an deine neue E-Mail-Adresse. Sobald du ihn eingibst, meldest du dich mit dieser Adresse an.",
  "EmailScreen.newAddress": "Neue E-Mail-Adresse",
  "EmailScreen.currentPassword": "Aktuelles Passwort",
  "EmailScreen.sendCode": "Code senden",
  "EmailScreen.verified": "Bestätigt",
  "EmailScreen.notVerified": "Nicht bestätigt",
  "Benchmark.title": "Benchmark",
  "Benchmark.subtitle": "Wie sich eine große Gruppe auf diesem Gerät verhält.",
  "Benchmark.opening": "Benchmark wird geöffnet…",
  "Benchmark.loadFailed":
    "Der Benchmark konnte nicht geöffnet werden. Lade die Seite neu, um es noch einmal zu versuchen.",
  "Benchmark.groupLabel": "Zu messende Gruppe",
  "Benchmark.groupPlaceholder": "Gruppe auswählen",
  "Benchmark.groupHint": "Der Lauf lädt jede Notiz der Gruppe auf dieses Gerät.",
  "Benchmark.run": "Benchmark starten",
  "Benchmark.runAgain": "Erneut starten",
  "Benchmark.stop": "Stoppen",
  "Benchmark.copy": "Ergebnisse kopieren",
  "Benchmark.share": "Teilen",
  "Benchmark.jsonLabel": "Ergebnisse in einer Zeile",
  "Benchmark.keepInFront": "Lass diesen Tab geöffnet und im Vordergrund, bis der Lauf endet.",
  "Benchmark.measurements": "Messungen",
  "Benchmark.stepDownload": "Gruppe herunterladen",
  "Benchmark.stepSave": "Auf diesem Gerät speichern",
  "Benchmark.stepStartOffline": "Offline aus der gespeicherten Kopie starten",
  "Benchmark.stepFirstNotes": "Erste Notizen anzeigen",
  "Benchmark.stepSteadyScroll": "Mit 3.000 px/s scrollen",
  "Benchmark.stepScroll": "In 2 s durch die gesamte Liste scrollen",
  "Benchmark.stepSearch": "Auf diesem Gerät suchen",
  "Benchmark.stepFilter": "Liste filtern",
  "Benchmark.stepMemory": "Speicher der Seite",
  "Benchmark.stepStorage": "Belegter Speicherplatz auf diesem Gerät",
  "Benchmark.stepClear": "Kopie auf diesem Gerät löschen",
  "Benchmark.budgetDownload": "Budget: unter 10 s über 4G",
  "Benchmark.budgetSecond": "Budget: unter 1 s",
  "Benchmark.budgetScroll": "Budget: unter 5 % verlorene Frames",
  "Benchmark.stressTest": "Stresstest · Kein Budget",
  "Benchmark.budgetFast": "Budget: unter 100 ms",
  "Benchmark.noBudget": "Kein Budget",
  "Benchmark.within": "Im Budget",
  "Benchmark.over": "Über Budget",
  "Benchmark.notMeasured": "Nicht gemessen",
  "Benchmark.unavailableDetail": "Dieser Browser gibt das nicht an.",
  "Benchmark.seconds": "{value} s",
  "Benchmark.milliseconds": "{value} ms",
  "Benchmark.framesDropped": "{percent} % der Frames verloren",
  "Benchmark.storageOf": "{size} von {quota}",
  "Benchmark.cleared": "Gelöscht",
  "Benchmark.kept": "Für die geöffnete Gruppe behalten",
  "Benchmark.deviceHeading": "Dieses Gerät",
  "Benchmark.browser": "Browser",
  "Benchmark.cores": "Prozessorkerne",
  "Benchmark.memory": "Arbeitsspeicher",
  "Benchmark.connection": "Verbindung",
  "Benchmark.notReported": "Nicht angegeben",
  "Benchmark.stepOf": "Schritt {n} von {total}: {measure}",
  "Benchmark.notesProgress": "{done} von {total} Notizen",
  "Benchmark.stoppedAt": "Bei „{measure}“ gestoppt. Die bisherigen Ergebnisse stehen unten.",
  "Benchmark.chooseGroup": "Wähle eine Gruppe zum Messen.",
  "Benchmark.offline":
    "Für den Benchmark brauchst du eine Verbindung. Der erste Schritt lädt die Gruppe herunter.",
  "Benchmark.failed": "„{measure}“ fehlgeschlagen",
  "Benchmark.failOffline": "Das Gerät ist offline gegangen. Verbinde dich neu und starte erneut.",
  "Benchmark.failStorage":
    "Auf diesem Gerät ist kein Speicherplatz mehr frei. Die Gruppe ist vielleicht zu groß dafür.",
  "Benchmark.failServer": "Der Server ist nicht erreichbar. Versuch es noch einmal.",
  "Benchmark.failBrowser":
    "Der Browser hat diesen Schritt gestoppt. Die Details stehen in der Ergebniszeile.",
  "Benchmark.failHidden":
    "Dieser Tab war nicht im Vordergrund, daher wurden die Frames nicht gezählt. Starte erneut mit dem Tab im Vordergrund.",
  "Benchmark.othersKept": "Die anderen Ergebnisse bleiben erhalten.",
  "Benchmark.noLargeTitle": "Noch keine große Gruppe",
  "Benchmark.noLargeBody": "Erstelle eine mit dem Generator und lade diese Seite neu:",
  "Benchmark.copyCommand": "Befehl kopieren",
  "Benchmark.noLargeFoot":
    "Die Größen und wie du die Gruppe wieder entfernst, stehen in docs/large-group.md.",
  "Benchmark.lastStoppedTitle": "Der letzte Lauf stoppte bei „{measure}“",
  "Benchmark.lastStoppedBody":
    "Der Tab wurde geschlossen, bevor der Lauf endete. Meist war der Speicher oder Speicherplatz voll. Gruppe: {group}, gestartet {time}.",
  "Benchmark.copyThatRun": "Ergebnisse dieses Laufs kopieren",
  "Benchmark.dismiss": "Ausblenden",
  "Benchmark.doneSummary": "Fertig in {duration}. {count} von {total} Messungen im Budget.",
  "Benchmark.partialSummary": "{count} von {total} Messungen erledigt.",
  "Benchmark.resultsCopied": "Ergebnisse kopiert",
  "Benchmark.commandCopied": "Befehl kopiert",
  "Benchmark.copyFailed": "Kopieren nicht möglich. Markiere die Zeile unten und kopiere sie.",
  "Search.openBenchmark": "Benchmark öffnen",
  "Search.benchmarkDetail": "Messen, wie sich eine große Gruppe auf diesem Gerät verhält",
  "Shortcuts.runBenchmark": "Benchmark starten",
  "Shortcuts.copyResults": "Ergebnisse kopieren",
  "Shortcuts.previousMonth": "Vorheriger Monat",
  "Shortcuts.nextMonth": "Nächster Monat",
  "Shortcuts.thisMonth": "Dieser Monat",
  "AccountEditor.amountDecimals": {
    "one": "{currency} hat höchstens {count} Nachkommastelle.",
    "other": "{currency} hat höchstens {count} Nachkommastellen.",
  },
  "AccountEditor.amountInvalid": "Gib einen Betrag ein, etwa 12,34.",
  "AccountEditor.amountNoDecimals": "{currency} hat keine Cents: Gib einen ganzen Betrag ein.",
  "AccountEditor.amountTooLarge": "Der Betrag ist zu groß.",
  "AccountEditor.amountCleared":
    "{amount} passt nicht in {currency}, deshalb wurde der Anfangsbestand geleert. Gib ihn neu ein.",
  "MoneyField.amountCleared":
    "{amount} passt nicht in {currency}, deshalb wurde das Feld geleert. Gib den Betrag neu ein.",
  "AccountEditor.back": "Zurück zu den Konten",
  "AccountEditor.balance": "Kontostand",
  "AccountEditor.cancel": "Abbrechen",
  "AccountEditor.chooseCurrencyFirst": "Wähle zuerst eine Währung.",
  "AccountEditor.create": "Konto anlegen",
  "AccountEditor.creating": "Wird angelegt…",
  "AccountEditor.currency": "Währung",
  "AccountEditor.discard": "Verwerfen",
  "AccountEditor.kind": "Art",
  "AccountEditor.kindClearedAmount":
    "Die Art „{kind}“ passt nicht zu {currency}, deshalb wurden die Währung und der Anfangsbestand {amount} geleert. Wähle beides neu.",
  "AccountEditor.kindClearedCurrency":
    "Die Art „{kind}“ passt nicht zu {currency}, deshalb wurde die Währung geleert. Wähle eine neue.",
  "AccountEditor.liabilityHint": "Gib Schulden negativ ein, etwa −1200.",
  "AccountEditor.loading": "Konto wird geladen…",
  "AccountEditor.name": "Name",
  "AccountEditor.namePlaceholder": "Girokonto",
  "AccountEditor.new": "Neues Konto",
  "AccountEditor.notFound": "Konto nicht gefunden",
  "AccountEditor.notFoundHint":
    "Es wurde vielleicht gelöscht oder gehört zu einem anderen Haushalt.",
  "AccountEditor.offline":
    "Du kannst die Konten ansehen, Änderungen warten aber, bis du wieder online bist.",
  "AccountEditor.offlineTitle": "Du bist offline",
  "AccountEditor.save": "Konto speichern",
  "AccountEditor.saving": "Wird gespeichert…",
  "AccountEditor.startingBalance": "Anfangsbestand",
  "AccountEditor.startingBalanceHint":
    "Was auf dem Konto war, als du angefangen hast, es zu führen. Wenn du einen Kontoauszug importierst, nimm den Kontostand vor der ersten Buchung darin.",
  "AccountEditor.title": "Konto",
  "AccountKinds.asset": "Vermögenswert",
  "AccountKinds.bank": "Bank",
  "AccountKinds.card": "Karte",
  "AccountKinds.cash": "Bargeld",
  "AccountKinds.crypto": "Krypto",
  "AccountKinds.investment": "Geldanlage",
  "AccountKinds.liability": "Schulden",
  "AccountKinds.savings": "Ersparnisse",
  "AccountMessages.change": "Das Konto konnte nicht geändert werden.",
  "AccountMessages.conflict":
    "Jemand anderes hat dieses Konto geändert. Du siehst jetzt diese Änderungen.",
  "AccountMessages.create": "Das Konto konnte nicht angelegt werden.",
  "AccountMessages.currencyRequired": "Wähle die Währung des Kontos.",
  "AccountMessages.gone": "Dieses Konto gibt es nicht mehr.",
  "AccountMessages.limit":
    "Ein Haushalt kann höchstens {max} Konten haben. Archiviere oder lösche zuerst eins.",
  "AccountMessages.load": "Die Konten konnten nicht geladen werden.",
  "AccountMessages.nameRequired": "Gib dem Konto einen Namen.",
  "AccountMessages.save": "Das Konto konnte nicht gespeichert werden.",
  "Accounts.actions": "Aktionen für {name}",
  "Accounts.add": "Konto hinzufügen",
  "Accounts.allArchived":
    "Alle Konten sind archiviert. Blende die archivierten ein, um sie zu sehen.",
  "Accounts.archive": "Archivieren",
  "Accounts.archivedBadge": "Archiviert",
  "AccountsTotal.title": "Nettovermögen",
  "AccountsTotal.assets": "Vermögen",
  "AccountsTotal.debts": "Schulden",
  "AccountsTotal.split": "Vermögen {assets} · Schulden {debts}",
  "Accounts.valueAsOf": "Wert vom {date}",
  "Accounts.balanceAsOf": "Saldo vom {date}",
  "Accounts.balanceTooLarge": "Zu groß zum Anzeigen",
  "Accounts.savedCopyTitle": "Gespeicherte Kopie deiner Konten",
  "Accounts.savedCopyBody":
    "Der Server ist nicht erreichbar. Angezeigt werden die auf diesem Gerät gespeicherten Kontostände und das Nettovermögen: {time}. Seitdem vorgenommene Änderungen fehlen.",
  "Accounts.waiting": {
    "one":
      "{count} Änderung an deinen Buchungen wartet auf den Versand und fehlt deshalb noch in diesen Kontoständen.",
    "other":
      "{count} Änderungen an deinen Buchungen warten auf den Versand und fehlen deshalb noch in diesen Kontoständen.",
  },
  "Accounts.updateValue": "Wert aktualisieren…",
  "Accounts.updateBalance": "Saldo aktualisieren…",
  "AccountEditor.valueSummary": "Wert {amount} · Stand {date}",
  "AccountEditor.balanceSummary": "Saldo {amount} · Stand {date}",
  "AccountEditor.valueNow": "Aktueller Wert",
  "AccountEditor.balanceNow": "Aktueller Saldo",
  "AccountEditor.assetHint": "Was es heute wert ist. Du kannst den Wert jederzeit aktualisieren.",
  "AccountValue.titleAsset": "Wert aktualisieren",
  "AccountValue.titleLiability": "Saldo aktualisieren",
  "AccountValue.close": "Schließen",
  "AccountValue.assetHint":
    "Was es heute wert ist. Nur der Saldo ändert sich: Es wird keine Einnahme und keine Ausgabe erfasst.",
  "AccountValue.liabilityHint":
    "Gib Schulden negativ ein, etwa −1200. Nur der Saldo ändert sich: Es wird keine Einnahme und keine Ausgabe erfasst.",
  "AccountValue.change": "Änderung: {change} gegenüber {from}",
  "AccountValue.saving": "Wird aktualisiert…",
  "AccountValue.doneTitle": "Wert aktualisiert",
  "AccountValue.doneTitleLiability": "Saldo aktualisiert",
  "AccountValue.done": "Wert von {name} aktualisiert.",
  "AccountValue.doneLiability": "Saldo von {name} aktualisiert.",
  "AccountValue.conflict":
    "Jemand hat dieses Konto inzwischen geändert. Prüfe den Wert und versuche es erneut.",
  "AccountValue.archived":
    "Dieses Konto wurde inzwischen archiviert, daher kann sich sein Wert nicht ändern.",
  "AccountValue.failed": "Der Wert konnte nicht gespeichert werden. Versuche es erneut.",
  "AccountValue.notValued":
    "Nur Vermögenswerte und Verbindlichkeiten haben einen Wert zum Aktualisieren.",
  "AccountValue.tooLarge": "Dieser Wert ist für dieses Konto zu groß.",
  "Search.updateValue": "Wert von {name} aktualisieren",
  "Search.updateBalance": "Saldo von {name} aktualisieren",
  "Shortcuts.updateValue": "Wert oder Saldo aktualisieren",
  "AccountsTotal.about": "rund {amount}",
  "AccountsTotal.rates": "Zu den Wechselkursen vom {date}",
  "AccountsTotal.coins":
    "Kryptopreise vom {date}. Daten bereitgestellt von <link>CoinGecko</link>.",
  "AccountsTotal.leftOut": {
    "one": "{count} Konto fehlt in der Summe: noch kein Wechselkurs für {currencies}.",
    "other": "{count} Konten fehlen in der Summe: noch kein Wechselkurs für {currencies}.",
  },
  "AccountsTotal.prices": "Zu den Kursen der Positionen vom {date}",
  "AccountsTotal.positionsLeftOut": {
    "one": "{count} Position fehlt in der Summe: noch kein Kurs oder Wechselkurs.",
    "other": "{count} Positionen fehlen in der Summe: noch kein Kurs oder Wechselkurs.",
  },
  "AccountsTotal.tooLarge": "Die Summe ist zu groß, um sie anzuzeigen.",
  "MoneyWidgets.netTitle": "Saldo",
  "MoneyWidgets.incomeTitle": "Einnahmen",
  "MoneyWidgets.spendingTitle": "Ausgaben",
  "MoneyWidgets.netLoading": "Saldo wird geladen…",
  "MoneyWidgets.incomeLoading": "Einnahmen werden geladen…",
  "MoneyWidgets.spendingLoading": "Ausgaben werden geladen…",
  "MoneyWidgets.netError": "Der Saldo konnte nicht geladen werden.",
  "MoneyWidgets.incomeError": "Die Einnahmen konnten nicht geladen werden.",
  "MoneyWidgets.spendingError": "Die Ausgaben konnten nicht geladen werden.",
  "MoneyWidgets.about": "rund {amount}",
  "MoneyWidgets.rates": "Neuester hier verwendeter Wechselkurs: {date}",
  "MoneyWidgets.netLeftOut": {
    "one": "Ohne Einnahmen und Ausgaben in {currencies}: noch kein Wechselkurs dafür.",
    "other": "Ohne Einnahmen und Ausgaben in {currencies}: noch keine Wechselkurse dafür.",
  },
  "MoneyWidgets.incomeLeftOut": {
    "one": "Ohne Einnahmen in {currencies}: noch kein Wechselkurs dafür.",
    "other": "Ohne Einnahmen in {currencies}: noch keine Wechselkurse dafür.",
  },
  "MoneyWidgets.spendingLeftOut": {
    "one": "Ohne Ausgaben in {currencies}: noch kein Wechselkurs dafür.",
    "other": "Ohne Ausgaben in {currencies}: noch keine Wechselkurse dafür.",
  },
  "MoneyWidgets.netTooLarge": "Der Saldo ist zu groß, um ihn anzuzeigen.",
  "MoneyWidgets.incomeTooLarge": "Die Einnahmen sind zu groß, um sie anzuzeigen.",
  "MoneyWidgets.spendingTooLarge": "Die Ausgaben sind zu groß, um sie anzuzeigen.",
  "MoneyWidgets.change": "{change} gegenüber {period}",
  "MoneyWidgets.noChange": "Unverändert gegenüber {period}",
  "MoneyWidgets.noChangeAbout": "In etwa unverändert gegenüber {period}",
  "MoneyWidgets.netNone": "Weder Einnahmen noch Ausgaben in diesem Zeitraum",
  "MoneyWidgets.incomeNone": "Keine Einnahmen in diesem Zeitraum",
  "MoneyWidgets.spendingNone": "Keine Ausgaben in diesem Zeitraum",
  "MoneyWidgets.netKept": "Du hast {kept} von {income} behalten ({percent}).",
  "MoneyWidgets.netKeptAbout": "Du hast rund {kept} von {income} behalten ({percent}).",
  "MoneyWidgets.netKeptBothAbout": "Du hast rund {kept} von etwa {income} behalten ({percent}).",
  "MoneyWidgets.netKeptTiny": "Du hast {kept} von {income} behalten (weniger als 1 %).",
  "MoneyWidgets.netKeptTinyAbout": "Du hast rund {kept} von {income} behalten (weniger als 1 %).",
  "MoneyWidgets.netKeptTinyBothAbout":
    "Du hast rund {kept} von etwa {income} behalten (weniger als 1 %).",
  "MoneyWidgets.netOver": "Du hast {over} mehr ausgegeben, als du eingenommen hast.",
  "MoneyWidgets.netOverAbout": "Du hast rund {over} mehr ausgegeben, als du eingenommen hast.",
  "MoneyWidgets.netNoIncome":
    "Du hast {spent} ausgegeben und in diesem Zeitraum nichts eingenommen.",
  "MoneyWidgets.netNoIncomeAbout":
    "Du hast rund {spent} ausgegeben und in diesem Zeitraum nichts eingenommen.",
  "MoneyWidgets.netEven": "Du hast genau deine Einnahmen von {income} ausgegeben.",
  "MoneyWidgets.netEvenAbout": "Du hast etwa deine gesamten Einnahmen von {income} ausgegeben.",
  "MoneyWidgets.netEvenBothAbout":
    "Du hast etwa deine gesamten Einnahmen von rund {income} ausgegeben.",
  "MoneyWidgets.netLink": "Alle Buchungen in diesem Zeitraum ansehen",
  "MoneyWidgets.incomeLink": "Buchungen der Einnahmen ansehen",
  "MoneyWidgets.spendingLink": "Buchungen der Ausgaben ansehen",
  "MoneyWidgets.categoriesTitle": "Wohin ist das Geld gegangen?",
  "MoneyWidgets.categoriesLoading": "Wird geladen, wohin das Geld ging…",
  "MoneyWidgets.categoriesError": "Konnte nicht geladen werden, wohin das Geld ging.",
  "MoneyWidgets.categoriesTop":
    "Am meisten ging an {category}: {share} der Ausgaben in deinen Kategorien.",
  "MoneyWidgets.categoriesTopAbout":
    "Am meisten ging an {category}: rund {share} der Ausgaben in deinen Kategorien.",
  "MoneyWidgets.categoriesTopCounted":
    "Von den Ausgaben, die wir erfassen konnten, ging das meiste an {category}.",
  "MoneyWidgets.categoriesShareTiny": "weniger als 1 %",
  "MoneyWidgets.categoriesColumnCategory": "Kategorie",
  "MoneyWidgets.categoriesColumnSpent": "Ausgegeben",
  "MoneyWidgets.categoriesColumnShare": "Anteil an allen Kategorien",
  "MoneyWidgets.categoriesMore": {
    "one": "Und {count} weitere Kategorie",
    "other": "Und {count} weitere Kategorien",
  },
  "MoneyWidgets.monthTitle": "Ausgaben in diesem Monat",
  "MoneyWidgets.monthLoading": "Ausgaben dieses Monats werden geladen…",
  "MoneyWidgets.monthError": "Die Ausgaben dieses Monats konnten nicht geladen werden.",
  "MoneyWidgets.monthEmpty": "Noch keine Ausgaben in diesem Monat",
  "MoneyWidgets.monthSoFar": "Bis zum {date} hast du {amount} ausgegeben.",
  "MoneyWidgets.monthLess":
    "Bis zum {date} hast du {amount} ausgegeben, {difference} weniger als bis zum {previous}.",
  "MoneyWidgets.monthMore":
    "Bis zum {date} hast du {amount} ausgegeben, {difference} mehr als bis zum {previous}.",
  "MoneyWidgets.monthSame":
    "Bis zum {date} hast du {amount} ausgegeben, genauso viel wie bis zum {previous}.",
  "MoneyWidgets.monthLessWhole":
    "Bis zum {date} hast du {amount} ausgegeben, {difference} weniger als im ganzen {month}.",
  "MoneyWidgets.monthMoreWhole":
    "Bis zum {date} hast du {amount} ausgegeben, {difference} mehr als im ganzen {month}.",
  "MoneyWidgets.monthSameWhole":
    "Bis zum {date} hast du {amount} ausgegeben, genauso viel wie im ganzen {month}.",
  "MoneyWidgets.monthDay": "Tag des Monats",
  "BudgetWidgets.title": "Budgets",
  "BudgetWidgets.loading": "Budgets werden geladen…",
  "BudgetWidgets.error": "Die Budgets konnten nicht geladen werden.",
  "BudgetWidgets.allOnTrack": {
    "one": "{count} Budget, im Rahmen.",
    "other": "Alle {count} Budgets im Rahmen.",
  },
  "BudgetWidgets.oneOver": {
    "one": "{onTrack} von {count} Budget im Rahmen; {category} liegt {amount} darüber.",
    "other": "{onTrack} von {count} Budgets im Rahmen; {category} liegt {amount} darüber.",
  },
  "BudgetWidgets.moreOver": {
    "one":
      "{onTrack} von {count} Budget im Rahmen; {category} liegt {amount} darüber, dazu {more} weitere.",
    "other":
      "{onTrack} von {count} Budgets im Rahmen; {category} liegt {amount} darüber, dazu {more} weitere.",
  },
  "BudgetWidgets.oneOverAbout": {
    "one": "{onTrack} von {count} Budget im Rahmen; {category} liegt rund {amount} darüber.",
    "other": "{onTrack} von {count} Budgets im Rahmen; {category} liegt rund {amount} darüber.",
  },
  "BudgetWidgets.moreOverAbout": {
    "one":
      "{onTrack} von {count} Budget im Rahmen; {category} liegt rund {amount} darüber, dazu {more} weitere.",
    "other":
      "{onTrack} von {count} Budgets im Rahmen; {category} liegt rund {amount} darüber, dazu {more} weitere.",
  },
  "BudgetWidgets.none": "Keine Budgets für {month}.",
  "BudgetWidgets.setLink": "Budget festlegen",
  "BudgetWidgets.link": "Limits ändern oder andere Monate ansehen",
  "BudgetWidgets.envelopeLink": "Geld zuweisen oder andere Monate ansehen",
  "AccountWidgets.title": "Wie viel haben wir?",
  "AccountWidgets.loading": "Kontostände werden geladen…",
  "AccountWidgets.error": "Die Kontostände konnten nicht geladen werden.",
  "AccountWidgets.none": "Noch keine Konten.",
  "AccountWidgets.archived": {
    "one": "Die Summe enthält {count} archiviertes Konto.",
    "other": "Die Summe enthält {count} archivierte Konten.",
  },
  "AccountWidgets.link": "Alle Konten ansehen",
  "Accounts.back": "Zurück zu den Konten",
  "Accounts.clearDefault": "Nicht mehr Standard",
  "Accounts.defaultBadge": "Standard",
  "Accounts.delete": "Löschen",
  "Accounts.importStatement": "Kontoauszug importieren…",
  "Accounts.edit": "Konto bearbeiten",
  "Accounts.empty": "Füge dein erstes Konto hinzu",
  "Accounts.emptyHint":
    "Ein Konto ist der Ort, an dem Geld liegt, oder etwas, das du besitzt oder schuldest: ein Portemonnaie, ein Bankkonto, ein Auto, ein Kredit. Jedes hat seine eigene Währung.",
  "Accounts.emptyViewer": "Noch keine Konten",
  "Accounts.hideArchived": "Archivierte Konten ausblenden",
  "Accounts.loading": "Konten werden geladen…",
  "Accounts.makeDefault": "Als Standard festlegen",
  "Accounts.readOnly": "Du kannst die Konten ansehen, aber nur Bearbeiter können sie ändern.",
  "Accounts.restore": "Wiederherstellen",
  "Accounts.restoreNamed": "{name} wiederherstellen",
  "Accounts.showArchived": "Archivierte Konten einblenden",
  "Accounts.showDeleted": "Gelöschte Konten anzeigen",
  "Accounts.title": "Konten",
  "Accounts.trashEmpty": "Keine gelöschten Konten",
  "Accounts.trashHint": "Gelöschte Konten werden nach {days} Tagen endgültig entfernt.",
  "Accounts.trashTitle": "Gelöschte Konten",
  "Accounts.unarchive": "Aus dem Archiv holen",
  "AccountsView.archived":
    "{name} ist archiviert. Blende archivierte Konten ein, um es wieder zu sehen.",
  "AccountsView.archivedTitle": "Konto archiviert",
  "AccountsView.deleted": "{name} wurde gelöscht.",
  "AccountsView.deletedTitle": "Konto gelöscht",
  "AccountsView.discard": "Die Änderungen an {name} sind nicht gespeichert.",
  "AccountsView.discardLeave": "Verwerfen",
  "AccountsView.discardNew": "Dieses Konto ist noch nicht angelegt.",
  "AccountsView.discardStay": "Weiter bearbeiten",
  "AccountsView.discardTitle": "Änderungen verwerfen?",
  "AccountsView.saved": "{name} wurde gespeichert.",
  "AccountsView.savedTitle": "Konto gespeichert",
  "AccountsView.unarchived": "{name} ist wieder aktiv.",
  "AccountsView.undo": "Rückgängig",
  "Frame.accounts": "Konten",
  "GroupActivity.accountArchived":
    "<who>{who}</who> hat das Konto „<value>{name}</value>“ archiviert",
  "GroupActivity.accountChanged": "<who>{who}</who> hat das Konto „<value>{name}</value>“ geändert",
  "GroupActivity.accountChangedUnnamed": "<who>{who}</who> hat ein Konto geändert",
  "GroupActivity.mainCurrencyChangedFromTo":
    "<who>{who}</who> hat die Hauptwährung von <value>{from}</value> auf <value>{to}</value> geändert",
  "GroupActivity.mainCurrencyChanged": "<who>{who}</who> hat die Hauptwährung geändert",
  "GroupActivity.aiReviewOn": "<who>{who}</who> hat die KI-Auswertung eingeschaltet",
  "GroupActivity.aiReviewOff": "<who>{who}</who> hat die KI-Auswertung ausgeschaltet",
  "GroupActivity.accountCreated":
    "<who>{who}</who> hat das Konto „<value>{name}</value>“ hinzugefügt",
  "GroupActivity.accountDefaultCleared":
    "<who>{who}</who> hat „<value>{name}</value>“ als Standardkonto entfernt",
  "GroupActivity.accountValueSet":
    "<who>{who}</who> hat den Wert von „<value>{name}</value>“ aktualisiert",
  "GroupActivity.accountValueSetFromTo":
    "<who>{who}</who> hat den Wert von „<value>{name}</value>“ von <value>{from}</value> auf <value>{to}</value> aktualisiert",
  "GroupActivity.accountDefaultSet":
    "<who>{who}</who> hat „<value>{name}</value>“ zum Standardkonto gemacht",
  "GroupActivity.accountDeleted": "<who>{who}</who> hat das Konto „<value>{name}</value>“ gelöscht",
  "GroupActivity.accountRenamed":
    "<who>{who}</who> hat das Konto „<value>{from}</value>“ in „<value>{name}</value>“ umbenannt",
  "GroupActivity.accountRestored":
    "<who>{who}</who> hat das Konto „<value>{name}</value>“ wiederhergestellt",
  "GroupActivity.accountUnarchived":
    "<who>{who}</who> hat das Konto „<value>{name}</value>“ aus dem Archiv geholt",
  "GroupImport.accounts": { "one": "{count} Konto", "other": "{count} Konten" },
  "OnboardingCard.accountAction": "Konto hinzufügen",
  "OnboardingCard.accountText":
    "Ein Portemonnaie, ein Bankkonto oder eine Karte, jedes in seiner eigenen Währung.",
  "OnboardingCard.accountTitle": "Füge dein erstes Konto hinzu",
  "AccountSpreadsheet.name": "Name",
  "AccountSpreadsheet.type": "Art",
  "AccountSpreadsheet.currency": "Währung",
  "AccountSpreadsheet.startingBalance": "Anfangsbestand",
  "AccountSpreadsheet.balanceToday": "Kontostand heute",
  "AccountSpreadsheet.archived": "Archiviert",
  "CategorySpreadsheet.name": "Name",
  "CategorySpreadsheet.kind": "Art",
  "CategorySpreadsheet.parent": "Oberkategorie",
  "CategorySpreadsheet.archived": "Archiviert",
  "BudgetSpreadsheet.month": "Monat",
  "BudgetSpreadsheet.category": "Kategorie",
  "BudgetSpreadsheet.limit": "Limit",
  "BudgetSpreadsheet.currency": "Währung des Limits",
  "BudgetSpreadsheet.spent": "Ausgegeben",
  "BudgetSpreadsheet.leftOut": "Nicht berücksichtigte Währungen (kein Wechselkurs)",
  "TransactionSpreadsheet.date": "Datum",
  "TransactionSpreadsheet.type": "Art",
  "TransactionSpreadsheet.account": "Konto",
  "TransactionSpreadsheet.category": "Kategorie",
  "TransactionSpreadsheet.parentCategory": "Oberkategorie",
  "TransactionSpreadsheet.note": "Vermerk",
  "TransactionSpreadsheet.tags": "Tags",
  "TransactionSpreadsheet.amount": "Betrag",
  "TransactionSpreadsheet.currency": "Währung",
  "TransactionSpreadsheet.baseAmount": "Betrag in Hauptwährung",
  "TransactionSpreadsheet.baseCurrency": "Hauptwährung",
  "TransactionSpreadsheet.rate": "Wechselkurs (1 Einheit der Kontowährung in Hauptwährung)",
  "TransactionSpreadsheet.rateDate": "Kursdatum",
  "TransactionSpreadsheet.rateSource": "Kursquelle",
  "TransactionSpreadsheet.accountAmount": "Betrag in Kontowährung",
  "TransactionSpreadsheet.accountCurrency": "Kontowährung",
  "TransactionSpreadsheet.addedBy": "Hinzugefügt von",
  "TransactionSpreadsheet.entry": "Buchungs-ID",
  "TransferSpreadsheet.date": "Datum",
  "TransferSpreadsheet.fromAccount": "Von Konto",
  "TransferSpreadsheet.sentAmount": "Gesendeter Betrag",
  "TransferSpreadsheet.sentCurrency": "Währung des gesendeten Betrags",
  "TransferSpreadsheet.toAccount": "Auf Konto",
  "TransferSpreadsheet.receivedAmount": "Erhaltener Betrag",
  "TransferSpreadsheet.receivedCurrency": "Währung des erhaltenen Betrags",
  "TransferSpreadsheet.impliedRate": "Effektiver Kurs (erhalten für 1 gesendete Einheit)",
  "TransferSpreadsheet.note": "Vermerk",
  "GoalSpreadsheet.name": "Name",
  "GoalSpreadsheet.target": "Zielbetrag",
  "GoalSpreadsheet.saved": "Gespart",
  "GoalSpreadsheet.currency": "Währung",
  "GoalSpreadsheet.targetDate": "Zieldatum",
  "GoalSpreadsheet.reached": "Erreicht",
  "PositionSpreadsheet.account": "Konto",
  "PositionSpreadsheet.ticker": "Ticker",
  "PositionSpreadsheet.exchange": "Börse",
  "PositionSpreadsheet.quantity": "Menge",
  "PositionSpreadsheet.currency": "Währung",
  "PositionSpreadsheet.averageCost": "Durchschnittskosten",
  "GroupSpreadsheets.yes": "Ja",
  "GroupSpreadsheets.no": "Nein",
  "NoteSpreadsheet.id": "ID",
  "NoteSpreadsheet.title": "Titel",
  "NoteSpreadsheet.text": "Text",
  "NoteSpreadsheet.tagIds": "Tag-IDs",
  "NoteSpreadsheet.created": "Erstellt",
  "NoteSpreadsheet.updated": "Zuletzt geändert",
  "GroupSpreadsheets.readme":
    "Die Daten der Gruppe als Tabellen: eine CSV-Datei pro Art von Einträgen, in UTF-8 mit einer Kopfzeile. Datum und Uhrzeit stehen im Format ISO 8601, in UTC. Um die Gruppe in eine andere App mitzunehmen, lade stattdessen die JSON-Datei herunter: Nur sie lässt sich importieren.",
  "GroupSpreadsheets.notSpreadsheets": "Nicht als Tabelle verfügbar (in der JSON-Datei enthalten):",
  "FirstGroup.name": "Persönlich",
  "Frame.categories": "Kategorien",
  "Search.newCategory": "Neue Kategorie",
  "Search.openCategories": "Zu den Kategorien",
  "Frame.budgets": "Budgets",
  "Search.openBudgets": "Zu den Budgets",
  "Budgets.title": "Budgets",
  "Budgets.loading": "Budgets werden geladen…",
  "Budgets.loadError": "Die Budgets konnten nicht geladen werden.",
  "Budgets.retry": "Erneut versuchen",
  "Budgets.leftOut":
    "In diesem Monat fehlen Ausgaben in {currencies}: Dafür gibt es noch keinen Wechselkurs.",
  "Budgets.leftOutMonth":
    "Im {month} fehlen Ausgaben in {currencies}: Dafür gibt es noch keinen Wechselkurs.",
  "Budgets.past": "{month} ist vorbei. Limits und Ausgaben stehen so da, wie sie waren.",
  "Budgets.future": "{month} hat noch nicht begonnen.",
  "Budgets.planTitle": "Limits setzen braucht den Household-Tarif",
  "Budgets.planText": "Du siehst weiter alle Ausgaben und kannst Limits entfernen.",
  "Budgets.planAskOwner": "Bitte die Person, der der Haushalt gehört, den Tarif zu wechseln.",
  "Budgets.readOnly": "Du kannst Budgets ansehen, aber nur Bearbeitende können sie ändern.",
  "Budgets.savedTitle": "Gespeicherte Kopie: {month}",
  "Budgets.savedBody":
    "Der Server ist nicht erreichbar. Angezeigt werden die auf diesem Gerät gespeicherten Budgets: {time}. Seitdem geänderte Ausgaben und Limits fehlen.",
  "Budgets.emptyTitle": "Leg zuerst eine Ausgabenkategorie an",
  "Budgets.emptyText":
    "Jede Ausgabenkategorie wird zu einem Umschlag, etwa Lebensmittel oder Miete.",
  "Budgets.emptyAction": "Kategorie anlegen",
  "Budgets.emptyViewer": "Noch keine Ausgabenkategorien",
  "Budgets.noLimits": "Setz ein Monatslimit für eine Kategorie, um zu sehen, wie viel übrig ist.",
  "Budgets.noLimitsViewer": "Noch keine Monatslimits. Bearbeitende können sie setzen.",
  "Budgets.spent": "{amount} ausgegeben",
  "Budgets.tooLarge": "Die Ausgaben sind zu groß, um sie anzuzeigen.",
  "Budgets.childrenSum": "Summe der Limits ihrer Unterkategorien",
  "Budgets.setLimit": "Limit setzen",
  "Budgets.setLimitOn": "Limit für {name} setzen",
  "Budgets.changeLimitOn": "Limit für {name} ändern",
  "Budgets.removeLimitOn": "Limit für {name} entfernen",
  "Budgets.meterOver": "{over} über dem Limit",
  "Budgets.meterValueTextOver": "{used} von {limit}, {over} über dem Limit",
  "Budgets.spentAbout": "Rund {amount} ausgegeben",
  "Budgets.meterLeftAbout": "Rund {left} übrig",
  "Budgets.meterNearAbout": "Fast am Limit, rund {left} übrig",
  "Budgets.meterOverAbout": "Rund {over} über dem Limit",
  "Budgets.meterValueTextAbout": "Rund {used} von {limit}, {percent}, rund {left} übrig",
  "Budgets.meterValueTextNearAbout":
    "Rund {used} von {limit}, {percent}, fast am Limit, rund {left} übrig",
  "Budgets.meterValueTextReachedAbout": "Rund {used} von {limit}, Limit erreicht",
  "Budgets.meterValueTextOverAbout": "Rund {used} von {limit}, rund {over} über dem Limit",
  "BudgetDialog.title": "Limit für {name}",
  "BudgetDialog.amount": "Monatslimit",
  "BudgetDialog.hint":
    "Gilt ab {month}, bis ein späterer Monat ein eigenes Limit hat. Frühere Monate bleiben, wie sie waren.",
  "BudgetDialog.save": "Limit speichern",
  "BudgetDialog.saving": "Wird gespeichert…",
  "BudgetDialog.cancel": "Abbrechen",
  "BudgetDialog.close": "Schließen",
  "BudgetDialog.remove": "Limit entfernen",
  "BudgetDialog.conflict":
    "Jemand anderes hat dieses Limit geändert. Du siehst jetzt diese Änderung.",
  "BudgetDialog.amountRequired": "Gib ein Limit ein.",
  "BudgetDialog.amountRange": "Gib ein Limit über null ein.",
  "BudgetDialog.gone":
    "Diese Kategorie wurde archiviert oder gelöscht und kann daher kein Limit haben.",
  "BudgetDialog.saveFailed": "Das Limit konnte nicht gespeichert werden. Versuch es noch einmal.",
  "BudgetDialog.removeFailed": "Das Limit konnte nicht entfernt werden. Versuch es noch einmal.",
  "BudgetDialog.allowance": "Bis zu {amount} in {parent} übrig.",
  "BudgetDialog.allowanceLeftOut":
    "Bis zu {amount} in {parent} übrig. Limits in {currencies} zählen nicht mit: Dafür gibt es noch keinen Wechselkurs.",
  "BudgetDialog.overParent": "Das ist mehr, als in {parent} übrig ist. Gib höchstens {amount} ein.",
  "BudgetDialog.underChildren":
    "Die Limits der Unterkategorien ergeben zusammen {amount}. Gib mindestens so viel ein oder senke zuerst ihre Limits.",
  "BudgetRemove.title": "Limit für {name} entfernen?",
  "BudgetRemove.message":
    "Ab {month} hat {name} kein Limit. Frühere Monate behalten ihres. Du kannst es jederzeit wieder setzen.",
  "BudgetRemove.confirm": "Limit entfernen",
  "BudgetsView.savedTitle": "Limit gespeichert",
  "BudgetsView.saved": "{name}: {amount} im Monat ab {month}.",
  "BudgetsView.removedTitle": "Limit entfernt",
  "BudgetsView.removed": "{name} hat ab {month} kein Limit.",
  "BudgetsView.assignedTitle": "Zugewiesen an {name}",
  "BudgetsView.assigned": "{available} verfügbar, {ready} noch zuzuweisen.",
  "BudgetsView.assignedSame": {
    "one": "{count} Umschlag hat denselben Betrag wie im {month} bekommen.",
    "other": "{count} Umschläge haben denselben Betrag wie im {month} bekommen.",
  },
  "BudgetsView.assignedSameNone": "Jeder Umschlag hatte schon einen Betrag. Nichts geändert.",
  "BudgetMethod.section": "Budgets",
  "BudgetMethod.label": "Budgetmethode",
  "BudgetMethod.limits": "Monatslimits",
  "BudgetMethod.envelopes": "Umschläge",
  "BudgetMethod.limitsHint":
    "Setze für jede Kategorie ein Limit. Es gilt jeden Monat, bis du es änderst.",
  "BudgetMethod.envelopesHint":
    "Weise dein Einkommen jeden Monat den Kategorien zu. Was übrig bleibt, wird übertragen.",
  "BudgetMethod.hint": "Gilt ab dem aktuellen Monat. Vergangene Monate behalten ihre Methode.",
  "BudgetMethod.change": "Ändern<hidden>: Budgetmethode</hidden>",
  "BudgetMethod.changeCommand": "Budgetmethode ändern",
  "BudgetMethod.readOnly": "Nur Admins und der Inhaber können die Budgetmethode ändern.",
  "BudgetMethod.offline": "Du brauchst eine Verbindung, um die Budgetmethode zu ändern.",
  "BudgetMethod.from": "Ab {month}:",
  "BudgetMethod.effectPast": "Monate vor {month} bleiben, wie sie waren.",
  "BudgetMethod.effectStart":
    "Umschläge starten leer, und was im {month} schon ausgegeben wurde, wird von ihnen abgezogen. Ältere Limits werden nicht verwendet; ein Limit für {month} wird zum zugewiesenen Betrag seiner Kategorie.",
  "BudgetMethod.effectIncome":
    "Bereit zum Zuweisen startet mit den Einnahmen von {month}. Geld, das schon auf Konten liegt, zählt nicht.",
  "BudgetMethod.effectContinue":
    "Umschläge knüpfen an {previous} an: Was jeder enthielt, wird übertragen, ebenso der Betrag „Bereit zum Zuweisen“.",
  "BudgetMethod.effectLimits":
    "Der letzte Betrag jeder Kategorie, zugewiesen oder Limit, wird ihr Limit und gilt jeden Monat, bis du ihn änderst. Eine Kategorie, deren letzter Betrag gelöscht wurde, hat keins.",
  "BudgetMethod.effectCarry": "Umschlagsalden werden nicht mehr übertragen.",
  "BudgetMethod.effectEveryone": "Alle in der Gruppe sehen die Änderung sofort.",
  "BudgetMethod.useEnvelopes": "Umschläge ab {month} nutzen",
  "BudgetMethod.useLimits": "Monatslimits ab {month} nutzen",
  "BudgetMethod.inUse": "Aktiv",
  "BudgetMethod.changedElsewhere":
    "Jemand anderes hat die Budgetmethode geändert. Du siehst jetzt diese Wahl.",
  "BudgetMethod.savedEnvelopes": "Budgets nutzen ab {month} Umschläge.",
  "BudgetMethod.savedLimits": "Budgets nutzen ab {month} Monatslimits.",
  "BudgetMethod.failed": "Die Budgetmethode konnte nicht geändert werden. Versuch es noch einmal.",
  "BudgetMethod.loadFailed":
    "Die Budgetmethode konnte nicht geladen werden. Prüfe deine Verbindung und versuch es noch einmal.",
  "Envelopes.methodLine": "Budgetmethode: {method}",
  "Envelopes.ready": "Bereit zum Zuweisen",
  "Envelopes.readyHelp": "So funktioniert „Bereit zum Zuweisen“",
  "Envelopes.readyHelpBody":
    "Bereit zum Zuweisen sind die bisherigen Einnahmen jedes Umschlagsmonats, abzüglich des Zugewiesenen. Endet ein Umschlag den Monat überzogen, wird dieser Betrag vom Bereit-zum-Zuweisen des nächsten Monats abgezogen.",
  "Envelopes.readyHint":
    "Einnahmen, die noch in keinem Umschlag sind. Weise sie den Umschlägen unten zu.",
  "Envelopes.readyZero": "Das ganze Geld von {month} ist zugewiesen.",
  "Envelopes.readyOver":
    "Du hast {amount} mehr zugewiesen, als du hast. Senke einen Umschlag oder warte auf Einnahmen.",
  "Envelopes.tooLarge": "Zu groß zum Anzeigen.",
  "Envelopes.assignMoney": "Geld zuweisen",
  "Envelopes.assignOn": "Zuweisen<hidden>: {name}</hidden>",
  "Envelopes.rowName": "{name}: {available} verfügbar, {assigned} zugewiesen, {spent} ausgegeben.",
  "Envelopes.includesChildren": "Mit Unterkategorien.",
  "Envelopes.assignedSpent": "Zugewiesen {assigned} · Ausgegeben {spent}",
  "Envelopes.movedIn": "{amount} hineinverschoben",
  "Envelopes.movedOut": "{amount} herausverschoben",
  "Envelopes.nothing": "Nichts zugewiesen",
  "Envelopes.overspent":
    "{amount} überzogen. Das geht vom Bereit-zum-Zuweisen des nächsten Monats ab.",
  "Envelopes.start":
    "Umschläge starten im {month}. Bereit zum Zuweisen sind die bisherigen Einnahmen von {month}. Mit „Zuweisen“ gibst du jeder Kategorie ihren Anteil.",
  "Envelopes.startViewer":
    "Für {month} ist noch nichts zugewiesen. Bearbeitende können Geld zuweisen.",
  "Envelopes.past": "{month} ist vorbei. Die Umschläge stehen so da, wie sie waren.",
  "Envelopes.usedLimits": "{month} nutzte Monatslimits.",
  "Envelopes.usedEnvelopes": "{month} nutzte Umschläge.",
  "Envelopes.leftOut": "Beträge in {currencies} fehlen: Noch kein Wechselkurs.",
  "Envelopes.archived": "Archivierte Kategorien mit Restgeld ({count})",
  "Envelopes.interruptedEnvelopes":
    "Budgets nutzen jetzt Umschläge. Deine Änderung wurde nicht gespeichert.",
  "Envelopes.interruptedLimits":
    "Budgets nutzen jetzt Monatslimits. Deine Änderung wurde nicht gespeichert.",
  "AssignDialog.title": "{name} Geld zuweisen",
  "AssignDialog.category": "Kategorie",
  "AssignDialog.chooseCategory": "Kategorie wählen",
  "AssignDialog.categoryRequired": "Wähle eine Kategorie.",
  "AssignDialog.amount": "Zugewiesen im {month}",
  "AssignDialog.hint": "Nur für {month}. Was übrig bleibt, wird in den nächsten Monat übertragen.",
  "AssignDialog.amountRange": "Gib einen Betrag von null oder mehr ein.",
  "AssignDialog.availableNow": "Jetzt verfügbar {amount}",
  "AssignDialog.ready": "Bereit zum Zuweisen {amount}",
  "AssignDialog.after": "Danach: {name} {available} verfügbar, {ready} noch zuzuweisen.",
  "AssignDialog.over": "Das sind {amount} mehr, als bereit zum Zuweisen ist.",
  "AssignDialog.conflict":
    "Jemand anderes hat diesen Betrag geändert. Du siehst jetzt diese Änderung.",
  "AssignDialog.gone":
    "Diese Kategorie wurde archiviert oder gelöscht, daher kannst du ihr nichts zuweisen.",
  "AssignDialog.failed": "Das Geld konnte nicht zugewiesen werden. Versuch es noch einmal.",
  "AssignDialog.assign": "Zuweisen",
  "AssignDialog.sameAs": "Wie im {month} ({amount})",
  "Envelopes.assignSame": "Wie im {month} zuweisen",
  "Envelopes.assignSameCommand": "Wie im Vormonat zuweisen",
  "Envelopes.assignSameFailed":
    "Die Beträge vom Vormonat konnten nicht zugewiesen werden. Versuch es noch einmal.",
  "Envelopes.moveMoney": "Geld verschieben",
  "Envelopes.moveOn": "Verschieben<hidden>: Geld nach {name}</hidden>",
  "MoveDialog.from": "Von",
  "MoveDialog.to": "Nach",
  "MoveDialog.ownHint":
    "Diese Beträge zählen Unterkategorien nicht mit. Sie haben eigene Umschläge.",
  "MoveDialog.choose": "Umschlag wählen",
  "MoveDialog.amount": "Betrag",
  "MoveDialog.fromRequired": "Wähl aus, woher das Geld kommt.",
  "MoveDialog.toRequired": "Wähl aus, wohin das Geld geht.",
  "MoveDialog.amountAboveZero": "Gib einen Betrag über null ein.",
  "MoveDialog.after": "Danach: {from} {fromAfter} · {to} {toAfter}",
  "MoveDialog.below": "Damit fällt {name} unter null.",
  "MoveDialog.note":
    "Eine Verschiebung lässt sich nicht bearbeiten oder löschen. Um sie rückgängig zu machen, verschieb das Geld zurück.",
  "MoveDialog.noteArchived":
    "Eine Verschiebung lässt sich nicht bearbeiten oder löschen. {name} ist archiviert, deshalb lässt sich das Geld nicht dorthin zurückverschieben.",
  "MoveDialog.gone": "Eine dieser Kategorien wurde archiviert oder gelöscht. Wähl eine andere.",
  "MoveDialog.failed": "Das Geld konnte nicht verschoben werden. Versuch es noch einmal.",
  "MoveDialog.backFailed": "Das Geld konnte nicht zurückverschoben werden. Versuch es noch einmal.",
  "MoveDialog.move": "Verschieben",
  "MoveDialog.moving": "Wird verschoben…",
  "BudgetsView.moved": "{amount} von {from} nach {to} verschoben.",
  "BudgetsView.moveBack": "Zurückverschieben",
  "Categories.title": "Kategorien",
  "Categories.add": "Neue Kategorie",
  "Categories.addFirst": "Kategorie hinzufügen",
  "Categories.addOne": "Eine hinzufügen",
  "Categories.addChild": "Unterkategorie hinzufügen",
  "Categories.edit": "Kategorie bearbeiten",
  "Categories.actions": "Aktionen für {name}",
  "Categories.archive": "Archivieren",
  "Categories.unarchive": "Aus dem Archiv holen",
  "Categories.unarchiveParentFirst": "Hol {parent} aus dem Archiv, um diese zurückzuholen",
  "Categories.archivedBadge": "Archiviert",
  "Categories.showArchived": "Archivierte Kategorien zeigen",
  "Categories.hideArchived": "Archivierte Kategorien ausblenden",
  "Categories.expenses": "Ausgaben",
  "Categories.income": "Einnahmen",
  "Categories.inParent": ", in {parent}",
  "Categories.noExpenses": "Noch keine Ausgabenkategorien.",
  "Categories.noIncome": "Noch keine Einnahmekategorien.",
  "Categories.readOnly": "Du kannst die Kategorien ansehen, aber nur Bearbeiter können sie ändern.",
  "Categories.loading": "Kategorien werden geladen",
  "Categories.empty": "Füge deine erste Kategorie hinzu",
  "Categories.emptyHint":
    "Eine Kategorie sagt, wofür Geld floss: Lebensmittel, Miete, Gehalt. Gib jeder ein Symbol und eine Farbe.",
  "Categories.emptyViewer": "Noch keine Kategorien",
  "Categories.allArchived":
    "Alle Kategorien sind archiviert. Zeig die archivierten Kategorien, um sie zu sehen.",
  "Categories.archiveTitle": {
    "one": "{name} und {count} Unterkategorie archivieren?",
    "other": "{name} und {count} Unterkategorien archivieren?",
  },
  "Categories.archiveMessage": {
    "one":
      "{names} wird mit archiviert. Sie verschwindet aus den Auswahllisten, frühere Buchungen behalten sie, und jede Summe zählt sie weiter. Du kannst sie später zurückholen.",
    "other":
      "{names} werden mit archiviert. Sie verschwinden aus den Auswahllisten, frühere Buchungen behalten sie, und jede Summe zählt sie weiter. Du kannst sie später zurückholen.",
  },
  "Categories.archiveConfirm": {
    "one": "{count} Kategorie archivieren",
    "other": "{count} Kategorien archivieren",
  },
  "Categories.cancel": "Abbrechen",
  "CategoryParts.expense": "Ausgabe",
  "CategoryParts.income": "Einnahme",
  "CategoryEditor.title": "Kategorie",
  "CategoryEditor.new": "Neue Kategorie",
  "CategoryEditor.back": "Kategorien",
  "CategoryEditor.loading": "Kategorie wird geladen",
  "CategoryEditor.notFound": "Kategorie nicht gefunden",
  "CategoryEditor.notFoundHint": "Sie gehört vielleicht zu einem anderen Haushalt.",
  "CategoryEditor.name": "Name",
  "CategoryEditor.namePlaceholder": "Lebensmittel",
  "CategoryEditor.aliases": "Auch bekannt als",
  "CategoryEditor.aliasesHint":
    "Wie du sie sonst noch nennst, etwa der Name eines Ladens. Die Suche findet die Kategorie auch über diese Wörter.",
  "CategoryEditor.aliasesPlaceholder": "Wort eingeben und Enter drücken",
  "CategoryEditor.aliasRemove": "{alias} entfernen",
  "CategoryEditor.aliasAdded": "{alias} hinzugefügt",
  "CategoryEditor.aliasRemoved": "{alias} entfernt",
  "CategoryEditor.aliasDuplicate": "{alias} steht schon in der Liste",
  "CategoryEditor.kind": "Art",
  "CategoryEditor.parent": "Oberkategorie",
  "CategoryEditor.noParent": "Keine Oberkategorie: eine Kategorie der obersten Ebene",
  "CategoryEditor.noParentMatch": "Keine Kategorie passt.",
  "CategoryEditor.clearParent": "Oberkategorie entfernen",
  "CategoryEditor.topLevel": "Keine: eine Kategorie der obersten Ebene",
  "CategoryEditor.icon": "Symbol",
  "CategoryEditor.iconSearch": "Symbole suchen",
  "CategoryEditor.iconEmpty": "Kein Symbol passt zu „{query}“.",
  "CategoryEditor.iconClear": "Suche leeren",
  "CategoryEditor.iconCount": { "one": "{count} Symbol", "other": "{count} Symbole" },
  "CategoryEditor.color": "Farbe",
  "CategoryEditor.summaryTop": "{kind} · oberste Ebene",
  "CategoryEditor.summaryChild": "{kind} · in {parent}",
  "CategoryEditor.kindLockedChild":
    "Eine Unterkategorie hat die Art ihrer Oberkategorie. Wähl keine Oberkategorie, um sie zu ändern.",
  "CategoryEditor.kindLockedParent":
    "{name} hat Unterkategorien, darum lässt sich die Art nicht ändern. Verschieb sie zuerst.",
  "CategoryEditor.parentLockedParent":
    "{name} hat Unterkategorien, darum kann sie unter keiner anderen Kategorie stehen.",
  "CategoryEditor.noParentExpense":
    "Es gibt noch keine andere Ausgabenkategorie, unter die sie passt.",
  "CategoryEditor.noParentIncome":
    "Es gibt noch keine andere Einnahmekategorie, unter die sie passt.",
  "CategoryEditor.offlineTitle": "Du bist offline",
  "CategoryEditor.offline":
    "Du kannst deine Kategorien ansehen, aber Änderungen warten, bis du wieder online bist.",
  "CategoryEditor.create": "Kategorie anlegen",
  "CategoryEditor.creating": "Kategorie wird angelegt",
  "CategoryEditor.save": "Speichern",
  "CategoryEditor.saving": "Wird gespeichert",
  "CategoryEditor.discard": "Verwerfen",
  "CategoryEditor.cancel": "Abbrechen",
  "CategoriesView.savedTitle": "Kategorie gespeichert",
  "CategoriesView.saved": "{name} ist gespeichert.",
  "CategoriesView.archivedTitle": "Kategorie archiviert",
  "CategoriesView.archived": "{name} ist archiviert. Frühere Buchungen behalten sie.",
  "CategoriesView.archivedWithChildren": {
    "one": "{name} und {count} Unterkategorie sind archiviert. Frühere Buchungen behalten sie.",
    "other": "{name} und {count} Unterkategorien sind archiviert. Frühere Buchungen behalten sie.",
  },
  "CategoriesView.unarchivedTitle": "Kategorie wieder in Gebrauch",
  "CategoriesView.unarchived": "{name} ist wieder in Gebrauch.",
  "CategoriesView.unarchivedWithChildren": {
    "one": "{name} und {count} Unterkategorie sind wieder in Gebrauch.",
    "other": "{name} und {count} Unterkategorien sind wieder in Gebrauch.",
  },
  "CategoriesView.undo": "Rückgängig",
  "CategoriesView.discardTitle": "Änderungen verwerfen?",
  "CategoriesView.discard": "Deine Änderungen an {name} sind nicht gespeichert.",
  "CategoriesView.discardNew": "Die neue Kategorie ist nicht gespeichert.",
  "CategoriesView.discardLeave": "Verwerfen",
  "CategoriesView.discardStay": "Weiter bearbeiten",
  "CategoryMessages.nameRequired": "Gib der Kategorie einen Namen.",
  "CategoryMessages.nameTakenChild": "{parent} hat schon eine Unterkategorie namens {name}.",
  "CategoryMessages.nameTakenExpense": "Es gibt schon eine Ausgabenkategorie namens {name}.",
  "CategoryMessages.nameTakenIncome": "Es gibt schon eine Einnahmekategorie namens {name}.",
  "CategoryMessages.conflict":
    "Jemand anderes hat diese Kategorie geändert. Du siehst jetzt diese Änderung.",
  "CategoryMessages.gone": "Diese Kategorie ist nicht mehr in diesem Haushalt.",
  "CategoryMessages.parentGone":
    "Diese Oberkategorie wurde archiviert oder geändert. Wähl eine andere.",
  "CategoryMessages.treeChanged":
    "Die Kategorien haben sich inzwischen geändert. Prüf Oberkategorie und Art und speichere erneut.",
  "CategoryMessages.parentArchived":
    "Ihre Oberkategorie ist archiviert. Hol die Oberkategorie aus dem Archiv, um diese zurückzuholen.",
  "CategoryMessages.limit":
    "Ein Haushalt kann höchstens {max} Kategorien haben. Archiviere zuerst eine.",
  "CategoryMessages.load": "Die Kategorien konnten nicht geladen werden.",
  "CategoryMessages.create": "Die Kategorie konnte nicht angelegt werden. Versuch es noch einmal.",
  "CategoryMessages.save": "Die Kategorie konnte nicht gespeichert werden. Versuch es noch einmal.",
  "CategoryMessages.change": "Die Kategorie konnte nicht geändert werden. Versuch es noch einmal.",
  "GroupActivity.categoryCreated":
    "<who>{who}</who> hat die Kategorie „<value>{name}</value>“ hinzugefügt",
  "GroupActivity.categoryRenamed":
    "<who>{who}</who> hat die Kategorie „<value>{from}</value>“ in „<value>{name}</value>“ umbenannt",
  "GroupActivity.categoryChanged":
    "<who>{who}</who> hat die Kategorie „<value>{name}</value>“ geändert",
  "GroupActivity.categoryChangedUnnamed": "<who>{who}</who> hat eine Kategorie geändert",
  "GroupActivity.categoryArchived":
    "<who>{who}</who> hat die Kategorie „<value>{name}</value>“ archiviert",
  "GroupActivity.categoryArchivedWithChildren": {
    "one":
      "<who>{who}</who> hat die Kategorie „<value>{name}</value>“ mit {count} Unterkategorie archiviert",
    "other":
      "<who>{who}</who> hat die Kategorie „<value>{name}</value>“ mit {count} Unterkategorien archiviert",
  },
  "GroupActivity.categoryUnarchived":
    "<who>{who}</who> hat die Kategorie „<value>{name}</value>“ aus dem Archiv geholt",
  "GroupActivity.categoryUnarchivedWithChildren": {
    "one":
      "<who>{who}</who> hat die Kategorie „<value>{name}</value>“ mit {count} Unterkategorie aus dem Archiv geholt",
    "other":
      "<who>{who}</who> hat die Kategorie „<value>{name}</value>“ mit {count} Unterkategorien aus dem Archiv geholt",
  },
  "GroupImport.categories": { "one": "{count} Kategorie", "other": "{count} Kategorien" },
  "GroupImport.transactions": { "one": "{count} Buchung", "other": "{count} Buchungen" },
  "GroupImport.transfers": { "one": "{count} Umbuchung", "other": "{count} Umbuchungen" },
  "PlanRefusalNotice.categoriesTitle": "{group} hat sein Kategorienlimit erreicht",
  "PlanRefusalNotice.categoriesTitleUnnamed": "Diese Gruppe hat ihr Kategorienlimit erreicht",
  "PlanRefusalNotice.categoriesText": {
    "one":
      "Ihr Tarif erlaubt bis zu {count} Kategorie in Gebrauch. Bestehende Kategorien lassen sich weiter lesen, bearbeiten und archivieren.",
    "other":
      "Ihr Tarif erlaubt bis zu {count} Kategorien in Gebrauch. Bestehende Kategorien lassen sich weiter lesen, bearbeiten und archivieren.",
  },
  "PlanRefusalNotice.transactionsTitle": "{group} hat sein Buchungslimit erreicht",
  "PlanRefusalNotice.transactionsTitleUnnamed": "Diese Gruppe hat ihr Buchungslimit erreicht",
  "PlanRefusalNotice.transactionsText": {
    "one":
      "Ihr Tarif erlaubt bis zu {count} Buchung. Bestehende Buchungen lassen sich weiter lesen, bearbeiten und löschen.",
    "other":
      "Ihr Tarif erlaubt bis zu {count} Buchungen. Bestehende Buchungen lassen sich weiter lesen, bearbeiten und löschen.",
  },
  "PlanRefusalNotice.tooManyTransactionsTitle":
    "Diese Datei hat mehr Buchungen, als in den Tarif von {group} passen",
  "PlanRefusalNotice.tooManyTransactionsTitleUnnamed":
    "Diese Datei hat mehr Buchungen, als in den Tarif dieser Gruppe passen",
  "PlanRefusalNotice.tooManyTransactionsText": {
    "one": "Der Tarif erlaubt höchstens {count} Buchung. Es wurde nichts importiert.",
    "other": "Der Tarif erlaubt höchstens {count} Buchungen. Es wurde nichts importiert.",
  },
  "PlanRefusalNotice.tooManyAccountsTitle":
    "Diese Datei hat mehr Konten, als in den Tarif von {group} passen",
  "PlanRefusalNotice.tooManyAccountsTitleUnnamed":
    "Diese Datei hat mehr Konten, als in den Tarif dieser Gruppe passen",
  "PlanRefusalNotice.tooManyAccountsText": {
    "one": "Der Tarif erlaubt höchstens {count} Konto. Es wurde nichts importiert.",
    "other": "Der Tarif erlaubt höchstens {count} Konten. Es wurde nichts importiert.",
  },
  "PlanRefusalNotice.tooManyCategoriesTitle":
    "Diese Datei hat mehr Kategorien, als in den Tarif von {group} passen",
  "PlanRefusalNotice.tooManyCategoriesTitleUnnamed":
    "Diese Datei hat mehr Kategorien, als in den Tarif dieser Gruppe passen",
  "PlanRefusalNotice.tooManyCategoriesText": {
    "one": "Der Tarif erlaubt höchstens {count} Kategorie. Es wurde nichts importiert.",
    "other": "Der Tarif erlaubt höchstens {count} Kategorien. Es wurde nichts importiert.",
  },
  "PlanRefusalNotice.recurringTitle": "{group} hat das Limit für wiederkehrende Buchungen erreicht",
  "PlanRefusalNotice.recurringTitleUnnamed": "Limit für wiederkehrende Buchungen erreicht",
  "PlanRefusalNotice.recurringText": {
    "one": "Dieser Haushalt kann bis zu {count} wiederkehrende Buchung haben.",
    "other": "Dieser Haushalt kann bis zu {count} wiederkehrende Buchungen haben.",
  },
  "Frame.transactions": "Buchungen",
  "Search.newTransaction": "Neue Buchung",
  "Search.openTransactions": "Zu den Buchungen",
  "Shortcuts.newTransaction": "Neue Buchung",
  "OfflineStatus.deletedTransaction": "Gelöschte Buchung",
  "OfflineStatus.transaction": "Buchung {line}",
  "OfflineStatus.transactionGone": "Die Buchung ist nicht mehr in diesem Haushalt.",
  "OfflineStatus.youDeletedTransaction": "Du hast diese Buchung gelöscht.",
  "TransactionSync.accountGone":
    "Das Konto dieser Buchung wurde gelöscht, während du offline warst. Wähle ein anderes Konto oder verwirf die Buchung.",
  "TransactionSync.categoryGone":
    "Die Kategorie dieser Buchung wurde gelöscht, während du offline warst. Wähle eine andere Kategorie oder verwirf die Buchung.",
  "TransactionSync.gone": "Diese Buchung wurde gelöscht, während du offline warst.",
  "TransactionSync.rejected": "Der Server hat diese Buchung nicht angenommen.",
  "TransactionSync.version": "Jemand hat diese Buchung geändert, während du offline warst.",
  "OfflineStatus.deletedTransfer": "Gelöschte Umbuchung",
  "OfflineStatus.transfer": "Umbuchung {line}",
  "OfflineStatus.transferGone": "Die Umbuchung ist nicht mehr in diesem Haushalt.",
  "OfflineStatus.youDeletedTransfer": "Du hast diese Umbuchung gelöscht.",
  "TransferSync.accountGone":
    "Eines der Konten dieser Umbuchung wurde gelöscht, während du offline warst. Wähle ein anderes Konto oder verwirf die Umbuchung.",
  "TransferSync.gone": "Diese Umbuchung wurde gelöscht, während du offline warst.",
  "TransferSync.rejected": "Der Server hat diese Umbuchung nicht angenommen.",
  "TransferSync.version": "Jemand hat diese Umbuchung geändert, während du offline warst.",
  "Transactions.title": "Buchungen",
  "Transactions.add": "Buchung hinzufügen",
  "Transactions.readOnly":
    "Du kannst die Buchungen ansehen, aber nur Bearbeiter können sie ändern.",
  "Transactions.loading": "Buchungen werden geladen…",
  "Transactions.rowName": "{kind} über {amount} in {category}, {date}",
  "Transactions.amountInCategory": "{amount} in {category}",
  "Transactions.splitCategory": {
    "one": "{category} + {count} weitere",
    "other": "{category} + {count} weitere",
  },
  "Transactions.convertedIn": "{amount} auf {account} · umgerechnet",
  "Transactions.amountIn": "{amount} auf {account}",
  "Transactions.convertLater": "Wird umgerechnet, sobald du wieder online bist",
  "Transactions.unknown": "Unbekannt",
  "Transactions.discard": "Verwerfen",
  "Transactions.pickAccount": "Anderes Konto wählen",
  "Transactions.pickCategory": "Andere Kategorie wählen",
  "Transactions.discardTitle": "Diese Buchung verwerfen?",
  "Transactions.discardMessage":
    "Sie hat den Server nie erreicht und existiert nur auf diesem Gerät. Einmal verworfen, lässt sie sich nicht zurückholen.",
  "Transactions.discardConfirm": "Buchung verwerfen",
  "Transactions.discardCancel": "Behalten",
  "Transactions.discardFailed":
    "Die Buchung konnte nicht verworfen werden. Versuch es noch einmal.",
  "Transactions.count": {
    "one": "{count} Buchung",
    "other": "{count} Buchungen",
  },
  "Transactions.account": "Konto",
  "Transactions.allAccounts": "Alle Konten",
  "Transactions.category": "Kategorie",
  "Transactions.allCategories": "Alle Kategorien",
  "Transactions.tag": "Tag",
  "Transactions.allTags": "Alle Tags",
  "Transactions.kind": "Art",
  "Transactions.anyKind": "Alle Arten",
  "Transactions.countedAs": "Gezählt als",
  "Transactions.expenses": "Ausgaben",
  "Transactions.income": "Einnahmen",
  "Transactions.from": "Ab Datum",
  "Transactions.to": "Bis Datum",
  "Transactions.search": "Vermerke durchsuchen",
  "Transactions.clearFilters": "Filter zurücksetzen",
  "Transactions.clearSearch": "Suche leeren",
  "Transactions.empty": "Füge deine erste Buchung hinzu",
  "Transactions.emptyHint":
    "Eine Buchung ist Geld, das hinaus- oder hereingeht: ein Kaffee, die Miete, ein Gehalt. Drücke auf jeder Seite {key}, um eine hinzuzufügen.",
  "Transactions.emptyHintNoKey":
    "Eine Buchung ist Geld, das hinaus- oder hereingeht: ein Kaffee, die Miete, ein Gehalt.",
  "Transactions.emptyViewer": "Noch keine Buchungen",
  "Transactions.noAccount": "Füge zuerst ein Konto hinzu",
  "Transactions.noAccountHint":
    "Jede Buchung gehört zu einem Konto: einer Geldbörse, einem Bankkonto, einer Karte.",
  "Transactions.addAccount": "Konto hinzufügen",
  "Transactions.filteredEmpty": "Keine Buchungen passen zu diesen Filtern",
  "Transactions.filteredEmptyHint": "Wähle einen längeren Zeitraum oder weniger Filter.",
  "Transactions.searchEmpty": "Keine Buchungen zu „{query}“",
  "Transactions.searchEmptyHint":
    "Die Suche durchsucht die Vermerke. Prüfe die Schreibweise oder suche nach weniger Wörtern.",
  "Transactions.noCopy": "Dieses Gerät hat noch keine Kopie der Buchungen",
  "Transactions.noCopyHint":
    "Geh einmal online. Danach öffnet sich die Liste hier auch ohne Verbindung.",
  "Transactions.showDeleted": "Gelöschte Buchungen anzeigen",
  "Transactions.deletedTitle": "Gelöschte Buchungen",
  "Transactions.deletedHint": "Gelöschte Buchungen werden nach {days} Tagen endgültig entfernt.",
  "Transactions.deletedFull":
    "Diese Liste zeigt nur die letzten {transactions} Buchungen und {transfers} Umbuchungen. Um einen größeren Import zurückzuholen, importiere seine Datei erneut.",
  "Transactions.deletedEmpty": "Keine gelöschten Buchungen",
  "Transactions.back": "Zurück zu den Buchungen",
  "Transactions.deletedOn": "Gelöscht <date>{date}</date>",
  "Transactions.restore": "Wiederherstellen",
  "Transactions.restoreNamed": "{name} wiederherstellen",
  "Transactions.restoring": "Wird wiederhergestellt …",
  "TransactionEditor.new": "Neue Buchung",
  "TransactionEditor.title": "Buchung",
  "TransactionEditor.loading": "Buchung wird geladen…",
  "TransactionEditor.notFound": "Buchung nicht gefunden",
  "TransactionEditor.notFoundHint":
    "Sie wurde vielleicht gelöscht, oder sie gehört zu einem anderen Haushalt.",
  "TransactionEditor.addedBy": "Hinzugefügt von {name}, <date>{date}</date>",
  "TransactionEditor.changedBy": "Geändert von {name}, <date>{date}</date>",
  "TransactionEditor.readOnly":
    "Du kannst diese Buchung ansehen, aber nur Bearbeiter können sie ändern.",
  "TransactionEditor.readOnlyNew": "Nur Bearbeiter können Buchungen in {household} hinzufügen.",
  "TransactionEditor.offlineTitle": "Du bist offline",
  "TransactionEditor.offline":
    "Du kannst weiter Buchungen hinzufügen und ändern. Sie werden gespeichert, sobald du wieder online bist.",
  "TransactionEditor.kind": "Art",
  "TransactionEditor.expense": "Ausgabe",
  "TransactionEditor.income": "Einnahme",
  "TransactionEditor.amount": "Betrag",
  "TransactionEditor.amountHint": "Gib einen Betrag ein, etwa 12,34.",
  "TransactionEditor.currency": "Währung",
  "TransactionEditor.currencyHint": "Die Währung, in der du bezahlt hast.",
  "TransactionEditor.accountAmount": "Betrag in {currency}",
  "TransactionEditor.accountAmountHint":
    "Leer lassen, um zum Wechselkurs vom {date} umzurechnen. Gib ein, was dem Konto belastet wurde, um deinen eigenen Kurs zu nutzen.",
  "TransactionEditor.accountAmountRequiredHint":
    "Gib ein, was dem Konto in seiner Währung belastet wurde.",
  "TransactionEditor.convertedAt":
    "Umgerechnet zum Wechselkurs vom {date}: 1 {currency} = {rate} {accountCurrency}.",
  "TransactionEditor.ownRate": "Dein eigener Kurs: 1 {currency} = {rate} {accountCurrency}.",
  "TransactionEditor.account": "Konto",
  "TransactionEditor.category": "Kategorie",
  "TransactionEditor.chooseAccount": "Konto wählen",
  "TransactionEditor.chooseCategory": "Kategorie wählen",
  "TransactionEditor.refundGroup": "Erstattung in eine Ausgabenkategorie",
  "TransactionEditor.refundHint":
    "Eine Einnahme in einer Ausgabenkategorie ist eine Erstattung. Sie senkt die Ausgaben dieser Kategorie.",
  "TransactionEditor.date": "Datum",
  "TransactionEditor.memo": "Vermerk (optional)",
  "TransactionEditor.memoLabel": "Vermerk",
  "TransactionEditor.tags": "Tags",
  "TransactionEditor.memoCount": "{count} von {max} Zeichen",
  "TransactionEditor.split": "Aufteilen",
  "TransactionEditor.splitTitle": "Auf Kategorien aufteilen",
  "TransactionEditor.partCategory": "Kategorie von Teil {number}",
  "TransactionEditor.partAmount": "Betrag von Teil {number}",
  "TransactionEditor.partRemove": "Teil {number} entfernen",
  "TransactionEditor.partAdd": "Teil hinzufügen",
  "TransactionEditor.unsplit": "Nicht aufteilen",
  "TransactionEditor.partsLeft": "Noch zu verteilen: {amount}",
  "TransactionEditor.partsOver": "{amount} zu viel",
  "TransactionEditor.partDuplicate": "Diese Kategorie ist schon in einem anderen Teil.",
  "TransactionEditor.enterHint": "<key>{key}</key> fügt die Buchung hinzu",
  "TransactionEditor.cancel": "Abbrechen",
  "TransactionEditor.save": "Buchung speichern",
  "TransactionEditor.saving": "Wird gespeichert…",
  "TransactionEditor.adding": "Wird hinzugefügt…",
  "TransactionEditor.delete": "Buchung löschen",
  "TransactionEditor.discard": "Deine Änderungen an dieser Buchung sind nicht gespeichert.",
  "TransactionEditor.discardNew": "Diese Buchung ist noch nicht hinzugefügt.",
  "TransactionMessages.amountRequired": "Gib einen Betrag ein.",
  "TransactionMessages.currencyRequired": "Wähle eine Währung.",
  "TransactionMessages.accountRequired": "Wähle ein Konto.",
  "TransactionMessages.categoryRequired": "Wähle eine Kategorie.",
  "TransactionMessages.memoTooLong": "Ein Vermerk hat höchstens {max} Zeichen. Dieser hat {count}.",
  "TransactionMessages.memoUnsafe":
    "Der Vermerk enthält ein verstecktes Zeichen, das sich nicht speichern lässt. Tippe ihn neu, ohne einzufügen.",
  "TransactionMessages.noRate":
    "Für {currency} gibt es am {date} noch keinen Wechselkurs. Gib ein, was {account} in {accountCurrency} belastet wurde.",
  "TransactionMessages.accountGone": "Dieses Konto gibt es nicht mehr. Wähle ein anderes.",
  "TransactionMessages.categoryGone": "Diese Kategorie gibt es nicht mehr. Wähle eine andere.",
  "TransactionMessages.categoryKind":
    "Eine Ausgabe braucht eine Ausgabenkategorie. Wähle eine andere.",
  "TransactionMessages.role":
    "Nur Bearbeiter können in diesem Haushalt Buchungen hinzufügen oder ändern. Bitte den Inhaber, dich zum Bearbeiter zu machen.",
  "TransactionMessages.conflict":
    "Jemand anderes hat diese Buchung geändert. Du siehst jetzt diese Änderungen.",
  "TransactionMessages.gone": "Diese Buchung gibt es nicht mehr.",
  "TransactionMessages.load": "Die Buchungen konnten nicht geladen werden.",
  "TransactionMessages.create": "Die Buchung konnte nicht hinzugefügt werden.",
  "TransactionMessages.save": "Die Buchung konnte nicht gespeichert werden.",
  "TransactionMessages.delete": "Die Buchung konnte nicht gelöscht werden.",
  "TransactionMessages.restore": "Die Buchung konnte nicht wiederhergestellt werden.",
  "TransactionMessages.restoreOffline": "Buchungen lassen sich nur online wiederherstellen.",
  "TransactionMessages.restoreGone": "Diese Buchung ist nicht mehr unter den gelöschten Buchungen.",
  "TransactionToasts.addedTitle": "Buchung hinzugefügt",
  "TransactionToasts.added": "{what}.",
  "TransactionToasts.savedTitle": "Buchung gespeichert",
  "TransactionToasts.saved": "{what} ist gespeichert.",
  "TransactionToasts.deletedTitle": "Buchung gelöscht",
  "TransactionToasts.deleted": "{what} ist gelöscht.",
  "TransactionToasts.restoredTitle": "Buchung wiederhergestellt",
  "TransactionToasts.restored": "{what} ist wieder in der Liste.",
  "TransactionEditor.transfer": "Umbuchung",
  "Transactions.transfers": "Umbuchungen",
  "Search.newTransfer": "Neue Umbuchung",
  "Search.importStatement": "Kontoauszug importieren",
  "Transfers.count": {
    "one": "{count} Umbuchung",
    "other": "{count} Umbuchungen",
  },
  "Transfers.new": "Neue Umbuchung",
  "Transfers.empty": "Keine Umbuchungen in diesem Zeitraum",
  "Transfers.emptyHint":
    "Eine Umbuchung verschiebt Geld zwischen zwei deiner Konten, etwa wenn du Bargeld mit der Karte abhebst.",
  "TransferRow.name": "Umbuchung von {sent} von {from} auf {to}, {date}",
  "TransferRow.nameAcross": "Umbuchung von {sent} von {from} auf {to}, {received} erhalten, {date}",
  "TransferRow.received": "{amount} erhalten",
  "TransferRow.to": "nach",
  "TransferRow.sent": "{amount} gesendet",
  "TransferRow.what": "{amount} von {from} auf {to}",
  "TransferEditor.title": "Umbuchung",
  "TransferEditor.new": "Neue Umbuchung",
  "TransferEditor.loading": "Umbuchung wird geladen…",
  "TransferEditor.notFound": "Umbuchung nicht gefunden",
  "TransferEditor.notFoundHint":
    "Sie wurde vielleicht gelöscht oder gehört zu einem anderen Haushalt.",
  "TransferEditor.readOnly":
    "Du kannst diese Umbuchung ansehen, aber nur Bearbeiter können sie ändern.",
  "TransferEditor.readOnlyNew": "Nur Bearbeiter können Umbuchungen zu {household} hinzufügen.",
  "TransferEditor.offline":
    "Du kannst weiter Umbuchungen hinzufügen und ändern. Sie bleiben auf diesem Gerät und werden gesendet, sobald du wieder online bist.",
  "TransferEditor.needAccounts": "Eine Umbuchung braucht zwei Konten",
  "TransferEditor.needAccountsHint":
    "Füge ein zweites Konto hinzu, etwa Bargeld oder Ersparnisse, um Geld zwischen ihnen zu verschieben.",
  "TransferEditor.from": "Von Konto",
  "TransferEditor.to": "Auf Konto",
  "TransferEditor.chooseAccount": "Konto wählen",
  "TransferEditor.sent": "Gesendeter Betrag, in {currency}",
  "TransferEditor.sentPlain": "Gesendeter Betrag",
  "TransferEditor.received": "Erhaltener Betrag, in {currency}",
  "TransferEditor.receivedHint":
    "Leer lassen, um zum Wechselkurs vom {date} umzurechnen. Gib ein, was {account} erhalten hat, um deinen eigenen Kurs zu nutzen.",
  "TransferEditor.ownRate": "Dein eigener Kurs: 1 {from} = {rate} {to}.",
  "TransferEditor.convertLater": "Wird beim Speichern zum Wechselkurs vom {date} umgerechnet.",
  "TransferEditor.convertedAt": "≈ Umgerechnet zum Wechselkurs vom {date}: 1 {from} = {rate} {to}.",
  "TransferEditor.add": "Umbuchung hinzufügen",
  "TransferEditor.save": "Umbuchung speichern",
  "TransferEditor.delete": "Umbuchung löschen",
  "TransferEditor.discard": "Deine Änderungen an dieser Umbuchung sind nicht gespeichert.",
  "TransferEditor.discardNew": "Diese Umbuchung ist noch nicht hinzugefügt.",
  "TransferMessages.fromRequired": "Wähle das Konto, von dem das Geld abgeht.",
  "TransferMessages.toRequired": "Wähle das Konto, auf das das Geld geht.",
  "TransferMessages.sameAccount": "Wähle zwei verschiedene Konten.",
  "TransferMessages.role":
    "Nur Bearbeiter können in diesem Haushalt Umbuchungen hinzufügen oder ändern. Bitte den Eigentümer, dich zum Bearbeiter zu machen.",
  "TransferMessages.conflict":
    "Jemand anderes hat diese Umbuchung geändert. Du siehst jetzt die Änderung.",
  "TransferMessages.gone": "Diese Umbuchung gibt es nicht mehr.",
  "TransferMessages.load": "Die Umbuchungen konnten nicht geladen werden.",
  "TransferMessages.create": "Die Umbuchung konnte nicht hinzugefügt werden.",
  "TransferMessages.save": "Die Umbuchung konnte nicht gespeichert werden.",
  "TransferMessages.delete": "Die Umbuchung konnte nicht gelöscht werden.",
  "TransferMessages.restore": "Die Umbuchung konnte nicht wiederhergestellt werden.",
  "TransferMessages.restoreOffline": "Du kannst Umbuchungen nur online wiederherstellen.",
  "TransferMessages.noRate":
    "Für {currency} gibt es am {date} noch keinen Wechselkurs. Gib ein, was {account} in {toCurrency} erhalten hat.",
  "TransferToasts.addedTitle": "Umbuchung hinzugefügt",
  "TransferToasts.added": "{what}.",
  "TransferToasts.savedTitle": "Umbuchung gespeichert",
  "TransferToasts.saved": "{what} ist gespeichert.",
  "TransferToasts.deletedTitle": "Umbuchung gelöscht",
  "TransferToasts.deleted": "{what} ist gelöscht.",
  "TransferToasts.restoredTitle": "Umbuchung wiederhergestellt",
  "TransferToasts.restored": "{what} ist wieder in der Liste.",
  "AccountEditor.aliases": "Auch bekannt als",
  "AccountEditor.aliasesHint":
    "Wie du es sonst noch nennst, etwa der Name einer Bank. Die Suche findet das Konto auch über diese Wörter.",
  "AccountEditor.aliasesPlaceholder": "Wort eingeben und Enter drücken",
  "AccountEditor.aliasRemove": "{alias} entfernen",
  "AccountEditor.aliasAdded": "{alias} hinzugefügt",
  "AccountEditor.aliasRemoved": "{alias} entfernt",
  "AccountEditor.aliasDuplicate": "{alias} steht schon in der Liste",
  "Frame.recurring": "Wiederkehrende Buchungen",
  "Search.openRecurring": "Zu wiederkehrenden Buchungen",
  "TransactionEditor.repeat": "Wiederholen",
  "Recurring.title": "Wiederkehrende Buchungen",
  "Recurring.new": "Neue wiederkehrende Buchung",
  "Recurring.loading": "Wiederkehrende Buchungen werden geladen …",
  "Recurring.empty": "Noch keine wiederkehrenden Buchungen",
  "Recurring.emptyHint":
    "Miete, Gehalt, Abos: einmal anlegen, und Pursekin bucht an jedem Termin automatisch.",
  "Recurring.readOnly":
    "Du kannst wiederkehrende Buchungen ansehen. Nur Bearbeiter können sie ändern.",
  "Recurring.upcoming": "Nächste 30 Tage",
  "Recurring.upcomingEmpty": "In den nächsten 30 Tagen steht nichts an.",
  "Recurring.rules": "Alle wiederkehrenden Buchungen",
  "Recurring.next": "Nächste: {date}",
  "Recurring.ended": "Beendet",
  "Recurring.skip": "Auslassen",
  "Recurring.skipNamed": "{name} am {date} auslassen",
  "Recurring.skipTitle": "{name} am {date} auslassen?",
  "Recurring.skipMessage":
    "An diesem Tag wird nichts gebucht. Die anderen Termine bleiben. Das lässt sich nicht rückgängig machen.",
  "Recurring.skipConfirm": "Termin auslassen",
  "Recurring.cancel": "Abbrechen",
  "RecurringParts.pausedAuthor":
    "Pausiert: die Person, die sie angelegt hat, darf nicht mehr buchen",
  "RecurringParts.pausedAccount": "Pausiert: das Konto ist archiviert",
  "RecurringParts.pausedCategory": "Pausiert: die Kategorie ist archiviert",
  "RecurringEditor.title": "Wiederkehrende Buchung",
  "RecurringEditor.new": "Neue wiederkehrende Buchung",
  "RecurringEditor.back": "Wiederkehrende Buchungen",
  "RecurringEditor.loading": "Wiederkehrende Buchung wird geladen …",
  "RecurringEditor.notFound": "Wiederkehrende Buchung nicht gefunden",
  "RecurringEditor.notFoundHint":
    "Vielleicht wurde sie gelöscht, oder sie gehört zu einem anderen Haushalt.",
  "RecurringEditor.splitDropped":
    "Die Aufteilung wurde nicht übernommen, weil eine wiederkehrende Buchung nicht aufgeteilt werden kann. Der ganze Betrag geht in die Kategorie unten.",
  "RecurringEditor.accountAmountHint":
    "Leer lassen, damit jede Buchung zum Kurs ihres Tages umgerechnet wird.",
  "RecurringEditor.repeat": "Wiederholung",
  "RecurringEditor.every": "Alle",
  "RecurringEditor.unit": "Einheit",
  "RecurringEditor.days": { "one": "Tag", "other": "Tage" },
  "RecurringEditor.weeks": { "one": "Woche", "other": "Wochen" },
  "RecurringEditor.months": { "one": "Monat", "other": "Monate" },
  "RecurringEditor.years": { "one": "Jahr", "other": "Jahre" },
  "RecurringEditor.onDays": "An",
  "RecurringEditor.onDay": "Am Tag",
  "RecurringEditor.lastDay": "Letzter Tag des Monats",
  "RecurringEditor.start": "Beginnt am",
  "RecurringEditor.startHint": "Das Datum der ersten Buchung.",
  "RecurringEditor.ends": "Endet",
  "RecurringEditor.endNever": "Nie",
  "RecurringEditor.endOnDate": "Am Datum",
  "RecurringEditor.endAfter": "Nach",
  "RecurringEditor.endDate": "Letztes Datum",
  "RecurringEditor.count": "Anzahl",
  "RecurringEditor.countHint": "Ab dem Startdatum gezählt.",
  "RecurringEditor.chooseDays": "Wähle mindestens einen Tag.",
  "RecurringEditor.nextDates": "Nächste: {dates}",
  "RecurringEditor.create": "Anlegen",
  "RecurringEditor.save": "Speichern",
  "RecurringEditor.takeOver": "Übernehmen",
  "RecurringEditor.saveAndTakeOver": "Speichern und übernehmen",
  "RecurringEditor.takeOverHint":
    "Übernimm diese Buchung, damit sie wiederholt wird. Künftige Buchungen laufen auf deinen Namen. Verpasste Termine werden übersprungen.",
  "RecurringEditor.saving": "Wird gespeichert …",
  "RecurringEditor.delete": "Wiederkehrende Buchung löschen",
  "RecurringEditor.discard": "Deine Änderungen an dieser wiederkehrenden Buchung gehen verloren.",
  "RecurringMessages.amount": "Gib einen Betrag über null ein.",
  "RecurringMessages.interval": "Gib eine ganze Zahl von 1 bis {max} ein.",
  "RecurringMessages.weekdays": "Wähle mindestens einen Tag.",
  "RecurringMessages.startDate": "Wähle ein Startdatum.",
  "RecurringMessages.startTooOld": "Wähle ein Startdatum, das höchstens 365 Tage zurückliegt.",
  "RecurringMessages.leapDay":
    "Eine jährliche Buchung kann nicht am 29. Februar beginnen. Wähle den 28. Februar oder den 1. März.",
  "RecurringMessages.endDate": "Wähle das letzte Datum.",
  "RecurringMessages.endBeforeStart": "Das letzte Datum darf nicht vor dem Startdatum liegen.",
  "RecurringMessages.count": "Gib eine ganze Zahl von 1 bis {max} ein.",
  "RecurringMessages.conflict":
    "Jemand anderes hat diese wiederkehrende Buchung geändert. Du siehst jetzt deren Version.",
  "RecurringMessages.gone": "Diese wiederkehrende Buchung wurde gelöscht.",
  "RecurringMessages.offline":
    "Du bist offline. Verbinde dich mit dem Internet und versuche es noch einmal.",
  "RecurringMessages.load": "Die wiederkehrenden Buchungen konnten nicht geladen werden.",
  "RecurringMessages.save":
    "Die wiederkehrende Buchung konnte nicht gespeichert werden. Versuche es noch einmal.",
  "RecurringMessages.delete":
    "Die wiederkehrende Buchung konnte nicht gelöscht werden. Versuche es noch einmal.",
  "RecurringMessages.skip": "Der Termin konnte nicht ausgelassen werden. Versuche es noch einmal.",
  "RecurringMessages.restore":
    "Die wiederkehrende Buchung konnte nicht wiederhergestellt werden. Versuche es noch einmal.",
  "RecurringToasts.createdTitle": "Wiederkehrende Buchung angelegt",
  "RecurringToasts.savedTitle": "Wiederkehrende Buchung gespeichert",
  "RecurringToasts.deletedTitle": "Wiederkehrende Buchung gelöscht",
  "RecurringToasts.deleted": "{title} wird nicht mehr gebucht.",
  "RecurringToasts.skippedTitle": "Termin ausgelassen",
  "RecurringToasts.skipped": "An diesem Tag wird nichts gebucht.",
  "Frame.goals": "Sparziele",
  "Search.openGoals": "Zu den Sparzielen",
  "Goals.title": "Sparziele",
  "Goals.new": "Neues Sparziel",
  "Goals.loading": "Sparziele werden geladen…",
  "Goals.empty": "Noch keine Sparziele",
  "Goals.emptyHint":
    "Eine Reise, ein neuer Laptop, ein Notgroschen: Lege einen Betrag fest und sieh, wie viel du schon gespart hast.",
  "Goals.readOnly": "Du kannst die Sparziele ansehen. Nur Bearbeiter können sie ändern.",
  "Goals.savedLeft": "{saved} gespart · {left} fehlen",
  "Goals.savedOnly": "{saved} gespart",
  "Goals.by": "Bis {date}",
  "Goals.reached": "Erreicht",
  "Goals.progressLabel": "{name}: {percent} gespart",
  "GoalEditor.title": "Sparziel",
  "GoalEditor.new": "Neues Sparziel",
  "GoalEditor.back": "Sparziele",
  "GoalEditor.loading": "Sparziel wird geladen…",
  "GoalEditor.notFound": "Sparziel nicht gefunden",
  "GoalEditor.notFoundHint": "Es wurde vielleicht gelöscht oder gehört zu einem anderen Haushalt.",
  "GoalEditor.name": "Name",
  "GoalEditor.target": "Zielbetrag",
  "GoalEditor.saved": "Bisher gespart",
  "GoalEditor.date": "Erreichen bis",
  "GoalEditor.dateHint": "Optional. Das Datum, bis zu dem du den Betrag erreichen willst.",
  "GoalEditor.create": "Erstellen",
  "GoalEditor.save": "Speichern",
  "GoalEditor.saving": "Wird gespeichert…",
  "GoalEditor.delete": "Sparziel löschen",
  "GoalEditor.deleteTitle": "{name} löschen?",
  "GoalEditor.deleteMessage":
    "Das Sparziel und der darin gesparte Betrag werden entfernt. Das lässt sich nicht rückgängig machen.",
  "GoalEditor.discard": "Deine Änderungen an diesem Sparziel gehen verloren.",
  "GoalMessages.name": "Gib einen Namen ein.",
  "GoalMessages.target": "Gib einen Zielbetrag über null ein.",
  "GoalMessages.conflict":
    "Jemand anderes hat dieses Sparziel geändert. Du siehst jetzt dessen Fassung.",
  "GoalMessages.gone": "Dieses Sparziel wurde gelöscht.",
  "GoalMessages.offline": "Du bist offline. Verbinde dich mit dem Internet und versuche es erneut.",
  "GoalMessages.limit": {
    "one": "Ein Haushalt kann höchstens {count} Sparziel haben. Lösche zuerst eines.",
    "other": "Ein Haushalt kann höchstens {count} Sparziele haben. Lösche zuerst eines.",
  },
  "GoalMessages.load": "Die Sparziele konnten nicht geladen werden.",
  "GoalMessages.save": "Das Sparziel konnte nicht gespeichert werden. Versuche es erneut.",
  "GoalMessages.delete": "Das Sparziel konnte nicht gelöscht werden. Versuche es erneut.",
  "GoalToasts.createdTitle": "Sparziel erstellt",
  "GoalToasts.savedTitle": "Sparziel gespeichert",
  "GoalToasts.deletedTitle": "Sparziel gelöscht",
  "GoalToasts.deleted": "{name} wurde gelöscht.",
  "Positions.title": "Positionen",
  "Positions.add": "Position hinzufügen",
  "Positions.loading": "Positionen werden geladen …",
  "Positions.empty": "Noch keine Positionen",
  "Positions.emptyHint":
    "Trage ein, was dieses Konto enthält: ein Kürzel, die Stückzahl und den Kaufpreis.",
  "Positions.readOnly": "Du kannst Positionen ansehen. Nur Bearbeiter können sie ändern.",
  "Positions.averageCost": "Ø Kaufkurs {price}",
  "Positions.importCsv": "Aus CSV importieren",
  "Positions.priceOf": "Kurs vom {date}",
  "Positions.priceOld": "Älterer Kurs",
  "Positions.noPrice": "Noch kein Kurs",
  "Positions.tooLarge": "Zu groß für die Anzeige",
  "PositionEditor.title": "Position",
  "PositionEditor.new": "Neue Position",
  "PositionEditor.loading": "Position wird geladen …",
  "PositionEditor.notFound": "Position nicht gefunden",
  "PositionEditor.notFoundHint":
    "Sie wurde vielleicht gelöscht oder gehört zu einem anderen Konto.",
  "PositionEditor.ticker": "Kürzel",
  "PositionEditor.exchange": "Börse (optional)",
  "PositionEditor.quantity": "Stückzahl",
  "PositionEditor.averageCost": "Durchschnittlicher Kaufkurs pro Stück (optional)",
  "PositionEditor.save": "Speichern",
  "PositionEditor.saving": "Wird gespeichert …",
  "PositionEditor.delete": "Position löschen",
  "PositionEditor.deleteTitle": "{name} löschen?",
  "PositionEditor.deleteMessage":
    "Die Position wird aus diesem Konto entfernt. Das lässt sich nicht rückgängig machen.",
  "PositionEditor.discard": "Deine Änderungen an dieser Position gehen verloren.",
  "PositionMessages.conflict":
    "Jemand anderes hat diese Position geändert. Du siehst jetzt deren Version.",
  "PositionMessages.offline":
    "Du bist offline. Verbinde dich mit dem Internet und versuche es erneut.",
  "PositionMessages.load": "Die Positionen konnten nicht geladen werden.",
  "PositionMessages.save": "Die Position konnte nicht gespeichert werden. Versuche es erneut.",
  "PositionMessages.delete": "Die Position konnte nicht gelöscht werden. Versuche es erneut.",
  "PositionToasts.createdTitle": "Position hinzugefügt",
  "PositionToasts.savedTitle": "Position gespeichert",
  "PositionToasts.deletedTitle": "Position gelöscht",
  "PositionToasts.deleted": "{name} wurde gelöscht.",
  "Clipper.connectTitle": "Mit Pursekin verbinden",
  "Clipper.connectIntro":
    "Speichere einen Kauf mit einem Klick von der Seite eines Shops. Der Clipper liest nur den sichtbaren Text der Seite, und nur, wenn du ihn anklickst.",
  "Clipper.server": "Server",
  "Clipper.serverHint": "Ändere ihn nur, wenn du Pursekin selbst betreibst.",
  "Clipper.token": "API-Token",
  "Clipper.tokenHint":
    "Erstelle eines in Pursekin unter Profil, API-Tokens, mit dem Zugriff Lesen und schreiben.",
  "Clipper.group": "Haushalt",
  "Clipper.groupHint":
    "Öffne deinen Haushalt in Pursekin und füge hier seine Adresse oder seine ID ein.",
  "Clipper.connecting": "Wird verbunden…",
  "Clipper.connect": "Verbinden",
  "Clipper.serverInvalid": "Gib die https-Adresse des Servers ein, etwa https://app.pursekin.com.",
  "Clipper.tokenRequired": "Füge dein API-Token ein.",
  "Clipper.groupInvalid": "Füge die Adresse deines Haushalts aus Pursekin oder seine ID ein.",
  "Clipper.unreachable":
    "Der Server ist nicht erreichbar. Prüfe seine Adresse und deine Verbindung und versuche es erneut.",
  "Clipper.permissionDenied": "Der Clipper braucht deine Erlaubnis, um diesen Server zu erreichen.",
  "Clipper.readOnly":
    "Dieses Token darf nur lesen. Erstelle eines mit dem Zugriff Lesen und schreiben.",
  "Clipper.wrongGroup": "Dieses Token wurde für einen anderen Haushalt erstellt.",
  "Clipper.problemTitle": "Dein Haushalt lässt sich nicht öffnen",
  "Clipper.retry": "Erneut versuchen",
  "Clipper.readNotice": "Aus dieser Seite ausgefüllt. Prüfe es, dann speichere.",
  "Clipper.nothingNotice": "Auf dieser Seite wurde kein Kauf gefunden. Gib ihn selbst ein.",
  "Clipper.readFailed": "Diese Seite ließ sich nicht lesen. Gib den Kauf selbst ein.",
  "Clipper.pageBlocked": "Diese Seite kann nicht gelesen werden. Gib den Kauf selbst ein.",
  "Clipper.repeatWeek": "Wöchentlich wiederholen",
  "Clipper.repeatMonth": "Monatlich wiederholen",
  "Clipper.repeatYear": "Jährlich wiederholen",
  "Clipper.repeatHint": "{repeat}, ab dem {date}.",
  "Clipper.repeatPast": "{hint} Buchungen seit diesem Datum werden ebenfalls hinzugefügt.",
  "Clipper.repeatPlanLimit":
    "Die Gruppe hat das Limit ihres Tarifs erreicht. Schalte die Wiederholung aus, um sie einmalig hinzuzufügen.",
  "Clipper.repeatingBadge": "Wiederkehrend",
  "Clipper.repeatSplit":
    "Eine wiederkehrende Buchung kann nicht aufgeteilt werden. Entferne die Aufteilung oder schalte die Wiederholung aus.",
  "Clipper.savedTitle": "Gespeichert",
  "Clipper.saved": "Die Buchung wurde deinem Haushalt hinzugefügt.",
  "Clipper.savedRepeat":
    "Die wiederkehrende Buchung wurde deinem Haushalt hinzugefügt. Ihre Buchungen erscheinen an ihren Terminen.",
  "Clipper.open": "In Pursekin öffnen",
  "Clipper.connectedTo": "Verbunden mit",
  "Clipper.disconnect": "Trennen",
  "Clipper.disconnectTitle": "Verbindung zu {host} trennen?",
  "Clipper.disconnectBody":
    "Damit werden dein API-Token und die gespeicherten Standardwerte von diesem Gerät entfernt. Die Buchungen in deinem Haushalt bleiben unverändert. Pursekin zeigt jedes Token nur einmal an; zum erneuten Verbinden brauchst du eventuell ein neues unter Profil, API-Tokens.",
  "Clipper.problemNext":
    "Trenne die Verbindung und verbinde dich dann mit einem neuen API-Token unter Profil, API-Tokens erneut.",
  "Clipper.problemNextRole":
    "Bitte einen Admin oder den Inhaber um die Rolle Bearbeiter und öffne dann den Clipper erneut.",
  "Clipper.groupNotFound": "Diesen Haushalt gibt es nicht, oder du bist nicht mehr darin.",
  "Clipper.planLimit": "Dieser Haushalt hat das Limit seines Tarifs erreicht.",
  "Clipper.offline":
    "Keine Verbindung, deshalb ist das Formular leer. Was du speicherst, bleibt auf diesem Gerät und wird später gesendet.",
  "Clipper.keptTitle": "Auf diesem Gerät gespeichert",
  "Clipper.kept": "Wird gesendet, wenn du den Clipper das nächste Mal mit Verbindung öffnest.",
  "Clipper.notSaved":
    "Die Buchung konnte auf diesem Gerät nicht gespeichert werden. Versuch es noch einmal.",
  "Clipper.waiting": {
    "one": "{count} Buchung wartet auf den Versand",
    "other": "{count} Buchungen warten auf den Versand",
  },
  "Clipper.waitingRepeat": {
    "one": "{count} wiederkehrende Buchung wartet auf den Versand",
    "other": "{count} wiederkehrende Buchungen warten auf den Versand",
  },
  "Clipper.refusedTitle": "Nicht hinzugefügt",
  "Clipper.noMemo": "Buchung ohne Notiz",
  "Clipper.edit": "Bearbeiten",
  "Clipper.delete": "Löschen",
  "Clipper.leaveTitle": "Auf diesem Gerät liegen noch Buchungen",
  "Clipper.leaveBody":
    "Sie sind noch nicht in deinem Haushalt. Wenn du sie behältst, verbinde denselben Haushalt erneut, um sie zu senden.",
  "Clipper.leaveClose": "Verbunden bleiben",
  "Clipper.keepDrafts": "Behalten",
  "Clipper.deleteDrafts": "Löschen",
  "Clipper.deleteFailed": "Löschen fehlgeschlagen. Versuch es noch einmal.",
  "Clipper.deleteTitle": "Diese Buchung löschen?",
  "Clipper.deleteRepeatTitle": "Diese wiederkehrende Buchung löschen?",
  "Clipper.deleteBody":
    "{memo}, {amount}. Damit wird die Buchung von diesem Gerät gelöscht. Sie wurde nie zu deinem Haushalt hinzugefügt.",
  "Clipper.deleteEntry": "Buchung löschen",
  "Clipper.deleteRepeat": "Wiederkehrende Buchung löschen",
  "Clipper.deleteCancel": "Abbrechen",
  "Clipper.deleteEntryFailed": "Löschen fehlgeschlagen. Versuch es noch einmal.",
  "Clipper.notAdded": {
    "one": "{count} Buchung wurde nicht hinzugefügt",
    "other": "{count} Buchungen wurden nicht hinzugefügt",
  },
  "Clipper.notAddedRepeat": {
    "one": "{count} wiederkehrende Buchung wurde nicht hinzugefügt",
    "other": "{count} wiederkehrende Buchungen wurden nicht hinzugefügt",
  },
  "Clipper.seeWhy": "Warum?",
  "Clipper.unreadTitle": "Auf diesem Gerät liegen vielleicht noch Buchungen",
  "Clipper.unreadBody":
    "Sie konnten nicht gelesen werden. Behalte sie auf diesem Gerät oder lösche sie.",
  "Clipper.replaceTitle": "Deine Eingaben ersetzen?",
  "Clipper.replaceBody":
    "{memo}, {amount}. Wenn du diese Buchung öffnest, werden deine Eingaben im Formular ersetzt.",
  "Clipper.replaceConfirm": "Formular ersetzen",
  "Clipper.replaceCancel": "Abbrechen",
  "Clipper.keptServer":
    "Der Server konnte sie gerade nicht hinzufügen. Sie wird beim nächsten Öffnen des Clippers erneut versucht.",
  "Clipper.storageTitle": "Gespeicherte Einstellungen nicht lesbar",
  "Clipper.storageFailed":
    "Der Clipper konnte seine gespeicherten Einstellungen auf diesem Gerät nicht lesen. Versuch es noch einmal. Wenn das Problem bleibt, starte deinen Browser neu.",
} satisfies Catalog
