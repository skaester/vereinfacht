# Werkzeuge für vereinfacht: SEPA-Lastschrift und Serienbriefe

`vereinfacht-werkzeuge.html` per Doppelklick im Browser öffnen und oben im Menü das Werkzeug wählen. Keine Installation nötig. Das Programm läuft nur auf deinem Rechner und überträgt keine Daten.

Verein, Briefkopf, Vorlagen und Mandate stehen gemeinsam in `sepa-daten.json`. Lade sie am Anfang und klicke am Ende auf **Datendatei speichern**. Bisherige Dateien funktionieren weiter.

# Serienbriefe

1. In vereinfacht **Mitglieder** exportieren und unter **Serienbriefe** laden.
2. Empfänger nach Status oder Mitgliedschaftsart filtern, einzelne abhaken.
3. Briefkopf ausfüllen (nur beim ersten Mal).
4. Vorlage wählen oder eigenen Text schreiben. Felder wie `{vorname}` werden für jeden Brief ersetzt. Eigene Texte lassen sich als Vorlage speichern.
5. Vorschau durchblättern, dann **Briefe drucken**. Für eine PDF im Druckfenster „Als PDF speichern“ wählen.

Im Druckfenster: A4, Skalierung 100 %, Kopf- und Fußzeilen aus, **einseitig**. Die Anschrift passt dann ins Sichtfenster eines DIN-lang-Umschlags. Drucke zuerst einen Probebrief.

**E-Mail statt Brief** gibt es nur in der Fassung, die in vereinfacht eingebaut ist. Diese Einzeldatei kann keine E-Mails verschicken und druckt für alle einen Brief.

**Lastschrift ankündigen:** Unter Lastschrift alles auswählen und **Ankündigungsbriefe schreiben** anklicken. Betrag, Datum und Mandat kommen automatisch in den Brief. Das geht nur, bevor du die SEPA-Datei erstellst. Der Brief geht an das Mitglied, dem die Mitgliedschaft gehört. Weicht der Kontoinhaber ab, muss auch er informiert werden.

# Lastschrift

## Vorbereitung (einmalig)

- Gläubiger-ID bei der Deutschen Bundesbank beantragen (kostenlos).
- Lastschrifteinzug mit der Bank des Vereins vereinbaren.
- Von jedem Zahler ein unterschriebenes SEPA-Mandat mit eindeutiger Mandatsreferenz einholen.

## Ablauf bei jedem Einzug

1. In vereinfacht **Mitgliedschaften** exportieren (nicht „Mitglieder“) und die CSV laden. Ab dem zweiten Mal zusätzlich `sepa-daten.json` laden.
2. Name, IBAN und Gläubiger-ID des Vereins eintragen (nur beim ersten Mal).
3. Einzugsdatum wählen und prüfen, welche Zahler dran sind.
4. Mandatsreferenz und Unterschriftsdatum ergänzen. Bei vielen Mitgliedern: Mandatsliste speichern, in Excel ausfüllen, als CSV speichern und wieder einlesen.
5. **Ankündigungsliste** speichern und die Mitglieder informieren, normalerweise mindestens 14 Tage vorher. Oder direkt **Ankündigungsbriefe schreiben**. Zum Schluss **Datendatei speichern**.
6. Kurz vor dem Einzug noch einmal laden, dasselbe Einzugsdatum wählen, **SEPA-Datei erstellen** und die XML im Online-Banking hochladen. Anzahl und Summe vergleichen, dann freigeben.

Beim Erstellen werden zwei Dateien gespeichert: die XML für die Bank und eine neue `sepa-daten.json`. Fragt der Browser nach mehreren Downloads, bitte erlauben. Verwende immer die neueste `sepa-daten.json`: Nur damit erkennt das Programm doppelte Einzüge und geänderte IBANs. Von Hand geänderte Beträge und Häkchen werden nicht gespeichert, die Ankündigungsliste dient dafür als Vorlage.

## Was das Programm nicht macht

- Es reicht nichts bei der Bank ein.
- Aufnahmegebühren stehen nicht im Export. Bei Bedarf den Betrag von Hand erhöhen.
- Beiträge bei Ein- oder Austritt werden nicht anteilig berechnet. Den Betrag kannst du von Hand ändern.
- Rücklastschriften werden nicht verarbeitet.
- Konten außerhalb des EWR, z. B. Schweiz, und Firmenlastschriften (B2B) werden nicht unterstützt.

Alle Dateien enthalten persönliche Daten, teils Bankdaten. Bewahre sie geschützt auf und lösche alte Exporte.
