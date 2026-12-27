# Neuigkeiten

Der Text erscheint auf der Update-Seite. Die neueste Version steht oben.

## v1.4.0

- **Mehrere auf einmal bearbeiten:** Unter „Mitglieder“ und „Verträge & Beiträge“ Einträge ankreuzen, auch alle Treffer einer Suche, und gemeinsam ändern.
- **Aufgeräumte Listen:** „Mitglieder“ ohne Beitrag, Beginn und E-Mail. „Verträge & Beiträge“ mit Name, Nummer und E-Mail, dazu ein Filter für den Abrechnungsturnus. Auf kleineren Bildschirmen werden weniger wichtige Spalten ausgeblendet statt abgeschnitten.
- **Mitgliedschaftsarten umsortieren:** Zeile am Griff ziehen. Die Reihenfolge gilt auch im Mitgliedsantrag.
- **Auge bei allen Passwortfeldern:** zeigt, was du gerade eintippst.
- **Import:** Mitgliedschaftsart und Mitgliedschaftsstatus getrennt zuordnen, zum Beispiel „Mitgliedschaft ausgesetzt“ als „Inaktiv“. Die Zuordnung wird gemerkt.
- **MitCOM-Abgleich:** Abweichungen übersichtlich je Person, Ergänzungen getrennt. Ähnliche Namen und abweichende Geburtsdaten werden erkannt, und du kannst Personen von Hand zuordnen.
- **Sicherungen löschen:** einzeln oder mehrere. Die neueste bleibt immer erhalten.
- Behoben: Änderungen an der Mitgliedschaft allein scheiterten beim Import mit „Unerwarteter Fehler beim Speichern“.

## v1.3.0

- **Eine Seite pro Mitglied:** Persönliche Daten, Mitgliedschaft, Beitrag und Bankverbindung ansehen und bearbeiten. Neue Mitglieder legst du in einem Schritt an. „Mitgliedschaften“ heißt jetzt „Verträge & Beiträge“ und steht unter Finanzen.
- **Suchen und Seitengröße:** Suchfeld für Name und Mitgliedsnummer, 10, 25, 50, 100 oder alle Einträge pro Seite.
- **Mitgliedsnummern:** fortlaufend und nur einmal vergeben. Ändern geht nur mit Sicherheitsabfrage. Doppelte Nummern werden beim Update aufgelöst: Das zuerst angelegte Mitglied behält seine Nummer.
- **Mitgliedschaftsstatus:** neu sind „Inaktiv“ (kein Beitrag) und „Verstorben“ (kein Beitrag, keine Post).
- **Neue Anträge in der Lastschrift:** Mit dem ersten Einzug wird aus „Beantragt“ automatisch „Aktiv“. Bei Überweisung oder Barzahlung geschieht das unter „Offene Beiträge“.
- **Aufnahmegebühr:** kommt einmalig zum ersten Beitrag dazu, oder du verzichtest darauf. Vorhandene Mitglieder sind ausgenommen.
- **Dashboard:** Übersicht der Mitglieder mit Männern, Frauen, Junioren und Jagdschein.
- **Import / Export Excel:** auch Buchungen, Kontakte und Umsätze. Dafür entfällt „Tabelle exportieren“ in den Listen.
- Jagdschein als „ja“ oder „nein“. Vorhandene Einträge werden umgewandelt.
- Beschriftungen berichtigt, zum Beispiel „Typ“ bei Buchungen, „Juniorinnen“ und der leere Antragstitel.

## v1.2.1

- **Beitrag pro Monat, Quartal, Halbjahr oder Jahr:** Wähle bei der Mitgliedschaftsart den Zeitraum und trage den glatten Betrag ein, zum Beispiel 100 € pro Jahr. Mitgliedsantrag, E-Mails und Listen zeigen ihn genauso an, und die Lastschrift rechnet ohne Rundungsfehler.
- Im Admin-Panel erscheint nach dem Speichern jetzt überall die Bestätigung.
- Der Mitgliedsantrag zeigt geänderte Beiträge und Vereinsdaten nach wenigen Sekunden statt erst nach Minuten.
- Bisherige Beiträge bleiben unverändert und gelten weiter pro Monat.

## v1.2.0

- **Import aus Excel:** Mitgliederliste als .xlsx oder CSV einlesen, mit Vorschau, eigenen Mitgliedsnummern, abweichendem Kontoinhaber und Mandaten.
- **Abgleich mit MitCOM:** zeigt, wer wo fehlt und was abweicht, und übernimmt Personen auf Wunsch. Beides unter „Import / Export Excel“.
- **Mehr Angaben zum Mitglied:** Mitgliedsnummer, Titel, Mobil, Funktionen, Verbandsnummer und mehr. Alter, Dauer der Mitgliedschaft und Altersklasse (Flinte) werden berechnet.
- **Abrechnungsturnus:** Datum im Kalender und Wiederholung auswählen. Die Lastschrift schlägt den Einzug passend dazu vor.
- **Rollen umbenennen:** auch „Admin“ und „Kassenwart“. Der Kassenwart lässt sich löschen, wenn ihn niemand hat.
- **Nur noch Deutsch:** keine Sprachumschaltung mehr. Texte, die nur auf Englisch eingetragen waren, sind jetzt die deutschen.
- **Neues Menü:** Kommunikation, Finanzen und Werkzeuge sind getrennt.
- Beschreibungen ohne Steuerzeichen, mit Text-Editor zum Bearbeiten. „Personen pro Mitgliedschaft“ ist erklärt.

## v1.1.0

- Eigene Rollen: im Admin-Panel unter „Rollen“ anlegen, ändern und löschen. Pro Bereich legst du fest, was erlaubt ist.
- Nicht nur Admins können sich anmelden, sondern alle mit einer Rolle im Verein, auch der Kassenwart. Menü und Knöpfe richten sich nach den Rechten.
- Logo hochladen: in der Web-Anwendung unter „Verein“ → „Bearbeiten“. Ein Logo ist keine Pflicht mehr.
- Die Bankverbindung wird nur noch an Benutzer übermittelt, die Mitgliedschaften sehen dürfen.

## v1.0.0

- Installation und Updates laden fertige Programme, auf dem Server wird nicht mehr gebaut.
- Der Update-Knopf aktualisiert auch die Werkzeuge, Backup und Bankanbindung.
- Enthält vereinfacht mit Stand vom 08.12.2026.
