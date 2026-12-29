# vereinfacht auf Proxmox installieren

Du brauchst nur eine Datei: `vereinfacht-proxmox.sh`. Sie läuft in der Shell des Proxmox-Hosts und erledigt alles: Debian-Container (LXC) anlegen, Docker installieren, [vereinfacht](https://github.com/vereinfacht/vereinfacht) mit unseren Erweiterungen laden und einrichten. Die fertigen Programme kommen aus [diesem Repository](https://github.com/skaester/vereinfacht), auf dem Server muss nichts gebaut werden.

**Voraussetzungen:** aktuelles Proxmox VE (amd64) mit Internet, 3 GB freier RAM, 25 GB freier Speicher.

## Installation

1. Proxmox-Weboberfläche öffnen, links den Node anklicken, dann **Shell**.
2. Skript laden:

   ```bash
   wget -O /root/vereinfacht-proxmox.sh https://raw.githubusercontent.com/skaester/vereinfacht/proxmox/proxmox/vereinfacht-proxmox.sh
   ```

3. Starten:

   ```bash
   bash /root/vereinfacht-proxmox.sh
   ```

4. Fragen beantworten. Enter übernimmt den Vorschlag. Empfehlung: statt `dhcp` eine feste IP angeben, z. B. `192.168.1.50/24`, damit sich die Adresse nicht ändert.

Am Ende stehen Adressen, E-Mail und Passwort auf dem Bildschirm. Danach fragt das Skript, ob du gleich den E-Mail-Versand und die Bankanbindung (Hibiscus) einrichten willst. Mit Enter lässt du beides weg, nachholen geht jederzeit.

## Vorhandene Installation aktualisieren

### Aus der Oberfläche

Unter **Werkzeuge → Update** (nur für den Super-Administrator). Einmal am Tag wird nachgesehen, ob es eine neue Version gibt. Installiert wird erst, wenn du auf **Update jetzt installieren** klickst. Das aktualisiert alles: vereinfacht, die Werkzeuge, Backup und Bankanbindung.

- Vorher werden alle Daten gesichert. Nötig sind 3 GB freier Speicherplatz.
- Scheitert das Update, kommt die bisherige Version automatisch zurück, falls nötig mit den Daten von direkt vor dem Update. Lass währenddessen niemanden in vereinfacht arbeiten.
- Debian, Docker und Proxmox selbst aktualisierst du weiterhin getrennt.
- Protokoll: `/opt/vereinfacht/sicherung.log`

### Mit dem Skript

Nötig, wenn vereinfacht mit einer älteren Fassung des Skripts installiert wurde, die noch auf dem Server gebaut hat, oder wenn die Oberfläche nicht erreichbar ist. Das Skript wie oben neu laden und starten:

```bash
bash /root/vereinfacht-proxmox.sh
```

Es zeigt, in welchem Container vereinfacht schon läuft, und fragt nach der **Container-ID**. Gib diese ID ein (oder drücke Enter) und bestätige. Der Container muss dafür laufen. Auch hier wird vorher gesichert und bei einem Fehler die bisherige Version zurückgeholt.

Eine freie ID eingeben installiert vereinfacht stattdessen neu in einem weiteren Container. Ohne Rückfrage geht es mit `bash /root/vereinfacht-proxmox.sh update 105`.

## Danach

| Was | Adresse |
|---|---|
| Admin-Panel: Vereine und Benutzer anlegen | `http://IP:3001` |
| Web-Anwendung: Arbeit im Verein | `http://IP:3003` |

Für beide gelten dieselben Zugangsdaten. Erledige zuerst:

1. In der Web-Anwendung unter **Verein → Bearbeiten** das Logo hochladen und Anschrift und Links (Datenschutz, Satzung, Beiträge) deines Vereins ergänzen. Das Skript trägt dort nur Platzhalter ein.
2. Passwort ändern.

Die Beispielvereine enthalten Benutzer mit dem bekannten Passwort `password`. Nutze sie nur zum Ausprobieren im eigenen Netz und installiere für den Echtbetrieb neu ohne Beispieldaten.

Im Folgenden `105` durch deine Container-ID ersetzen. Alle Befehle laufen in der Proxmox-Shell.

| Aufgabe | Befehl |
|---|---|
| Zugangsdaten anzeigen | `pct exec 105 -- cat /opt/vereinfacht/zugangsdaten.txt` |
| Update (vorher automatisches Backup) | `pct exec 105 -- /usr/local/bin/vereinfacht update` |
| Backup (die letzten 14 bleiben) | `pct exec 105 -- /usr/local/bin/vereinfacht backup` |
| Sicherung zurückspielen | `pct enter 105`, dann `vereinfacht restore` |
| Status | `pct exec 105 -- /usr/local/bin/vereinfacht status` |
| Protokolle | `pct exec 105 -- /usr/local/bin/vereinfacht logs` |

Die Backups dieser Befehle liegen im Container unter `/opt/vereinfacht/backups`. Regelmäßige, verschlüsselte Sicherungen auf ein Netzlaufwerk richtest du in der Web-Anwendung ein, siehe [Backup & Wiederherstellung](#backup--wiederherstellung). Sichere zusätzlich den ganzen Container über Proxmox (**Rechenzentrum → Backup**), sonst gehen sie mit dem Container verloren.

## Werkzeuge

In der Web-Anwendung stehen links im Menü unter **Kommunikation** die **Serien-E-Mails**, **Serienbriefe** und **Geburtstage & Jubiläen**, unter **Finanzen** **Verträge & Beiträge**, **Sammellastschrift**, **Einzellastschrift**, **Offene Beiträge** und **Spenden** und unter **Werkzeuge** **Import / Export Excel** und **Mitglieder aufräumen**, für Super-Administratoren außerdem **Backup & Wiederherstellung** und **Update**. Mitglieder und Mitgliedschaften werden direkt geladen, ein Export ist nicht nötig. Alle Eingaben werden automatisch auf dem Server gespeichert, getrennt je Verein, und sind im Backup enthalten. Benutzen kann sie, wer in seiner [Rolle](#benutzer-und-rollen) den Bereich **Werkzeuge** hat, also Admins, der Kassenwart und selbst angelegte Rollen mit diesem Recht.

- **Serienbriefe und Serien-E-Mails:** Text, Vorlagen und Empfängerauswahl gelten für beide, du schreibst also nur einmal. Unter **Serien-E-Mails** stehen alle mit E-Mail-Adresse, unter **Serienbriefe** alle übrigen. Einzelne Personen kannst du in der Liste umstellen. Sollen alle einen Brief bekommen, wähle das unter **Serienbriefe → Wer bekommt einen Brief?**
  - Vorher muss der [E-Mail-Versand](#e-mail-versand) eingerichtet sein. Prüfe ihn mit **Test-E-Mail an mich**.
  - Antworten gehen an die E-Mail-Adresse, die in den Vereinseinstellungen steht.
  - Dieselbe E-Mail geht am selben Tag nur einmal an ein Mitglied, auch wenn jemand noch einmal klickt.
  - „Gesendet“ heißt: Der Mailserver hat die E-Mail angenommen. Stimmt eine Adresse nicht, kommt oft erst später eine Fehlermeldung ins Postfach des Absenders.
  - Prüfe bei Einladungen zur Mitgliederversammlung, ob eure Satzung E-Mails erlaubt.
  - **Anhänge und Logo:** Unter **Serien-E-Mails** kannst du bis zu 10 Dateien mit zusammen 8 MB anhängen. Das Logo aus dem Briefkopf setzt du dort mit einem Haken in die E-Mail.
- **Eigene Vorlage für Briefe (freiwillig):** Unter **Serienbriefe → Eigene Vorlage** gibt es zwei Möglichkeiten:
  - **Briefpapier:** Lade ein A4-Blatt als PDF, PNG oder JPG. Es erscheint auf der ersten Seite jedes Briefs hinter dem Text.
  - **Word-Vorlage (.docx):** Schreibe Felder wie `{anschrift}`, `{anrede}` oder `{nachname}` in dein Word-Dokument. Seriendruckfelder wie «Nachname» gehen auch. Du bekommst eine Word-Datei mit allen Briefen. Felder in Kopf- und Fußzeile werden nicht ausgefüllt.
- **Beträge ändern oder abschalten:** Der Stift am Ende jeder Zeile öffnet Mitgliedsbeitrag und Aufnahmegebühr. In der **Sammellastschrift** ist ein abgewählter Mitgliedsbeitrag nur in diesem Kalenderjahr ausgesetzt, du findest alle mit **Anzeigen → Vom Einzug befreit** wieder. Auf eine abgewählte Aufnahmegebühr wird dort dauerhaft verzichtet. In der **Einzellastschrift** bestimmst du nur, was jetzt eingezogen wird: Abgewähltes bleibt offen und wird später wieder vorgeschlagen. Wer nie zahlt, bekommt am besten eine eigene Mitgliedschaftsart mit 0 €. Ist bei einem neuen Antrag beides abgewählt, nimmst du die Person mit **Ohne Einzug aufnehmen** auf.
- **Jemanden erst mal herausnehmen:** Der Papierkorb in der **Sammellastschrift** nimmt ein Mitglied nur für diesen Einzugstermin aus der Liste, der Beitrag bleibt offen. Über der Tabelle holst du es mit **Zurückholen** wieder herein. Bei einem anderen Datum steht es wieder normal da.
- **Geschäftsjahr:** Neben dem Vereinsnamen steht das laufende Geschäftsjahr, das ist immer das Kalenderjahr. Buchungen, Umsätze, Spenden und die Übersicht auf dem Dashboard zeigen nur dieses Jahr und beginnen am 1. Januar von selbst bei null. Es wird nichts gelöscht: Frühere Jahre wählst du an derselben Stelle. Kontostände und offene Beträge laufen über den Jahreswechsel weiter.
- **Individueller Betrag:** In der **Einzellastschrift** mit dem Stift zum Beispiel eine Umlage oder Startgeld eintragen. „Wofür?“ steht auf dem Kontoauszug. Soll nur dieser Betrag eingezogen werden, nimm den Haken beim Mitgliedsbeitrag weg. Er gilt dann weiter als offen.
- **Mehrere SEPA-Dateien:** Trage in der **Sammellastschrift** unter **5. Erstellen** ein, wie viele Lastschriften deine Bank pro Datei erlaubt. Die Mitglieder werden nach Nachnamen aufgeteilt. Lade alle Dateien herunter, bevor du die Seite verlässt, und reiche jede einzeln ein. Lehnt die Bank eine ab, nimmst du nur diese unter **Bisherige Einzüge** zurück. Die Zahl gilt auch für die Einzellastschrift und für **An die Bank senden**: Dort folgt der nächste Auftrag erst, wenn die Bank den vorigen angenommen hat.
- **Neue Mitglieder und Aufnahmegebühr:** Anträge stehen in der **Einzellastschrift** ganz oben unter **Neue Anträge**. Hake an, wer aufgenommen ist. Am Tag des Einzugs wird aus „Beantragt“ automatisch „Aktiv“. Die Aufnahmegebühr kommt einmalig zum ersten Beitrag dazu, außer du verzichtest darauf: dort oder beim Mitglied. Als neu gilt, wer in den letzten 12 Monaten eingetreten ist und bei wem noch nie ein Beitrag eingezogen wurde. Bei importierten Mitgliedern gilt sie zuerst als bezahlt, mit dem Stift schaltest du sie ein. Wer überweist oder bar zahlt, steht unter **Offene Beiträge → Neue Anträge ohne SEPA-Mandat** und wird aktiv, sobald du den Beitrag als bezahlt bestätigst.
- **Mitgliedschaftsstatus:** Bei „Inaktiv“ wird kein Beitrag eingezogen. Bei „Verstorben“ auch nicht, und die Person bekommt keine Briefe, E-Mails und Glückwünsche mehr, außer du wählst sie einzeln aus.
- **Mitgliedsnummern** werden fortlaufend vergeben, auch gelöschte nicht noch einmal. Beim Mitglied kannst du sie mit **Nummer ändern** nach einer Sicherheitsabfrage neu vergeben.
- **Offene Beiträge:** Rücklastschriften und passende Zahlungen werden aus den abgerufenen oder importierten Umsätzen vorgeschlagen, du bestätigst jeden Vorschlag. Beiträge von Mitgliedern ohne SEPA-Mandat trägst du gesammelt ein, alles andere einzeln. Die Zahlungserinnerung geht per E-Mail oder Brief raus, das Datum wird vermerkt. Neue Umsätze erscheinen erst, wenn du den Kontoauszug in vereinfacht importiert hast.
- **Geburtstage & Jubiläen:** Listen für jedes Jahr, mit Glückwunsch per E-Mail oder Brief. Auf Wunsch erinnert der Server den Verein vorher per E-Mail an Geburtstage. Das Dashboard zeigt die Geburtstage des Monats und die Jubiläen des Jahres. Dafür muss der [E-Mail-Versand](#e-mail-versand) eingerichtet sein und der Dienst `vereinfacht-sicherung` laufen. Geprüft wird täglich ab 7 Uhr. War der Server aus, wird es nachgeholt, solange der Tag noch nicht vorbei ist.
- **Spenden:** Bescheinigungen für Geldspenden, einzeln oder als Sammelbestätigung, nach dem [amtlichen Muster](https://www.lfst.bayern.de/formulare/weitere-themen-a-bis-z/spenden). Trage zuerst die Angaben aus dem Bescheid des Finanzamts ein. Eine eigene Word-Vorlage ist möglich, muss aber den amtlichen Wortlaut enthalten. Jede Bescheinigung von Hand unterschreiben und ein Doppel aufheben. Sachspenden und Mitgliedsbeiträge sind nicht vorgesehen.
- **Export nach Excel:** Alle Mitglieder und Mitgliedschaften in einer Excel-Datei, auf Wunsch mit Bankdaten und Mandaten. Eine zweite Datei enthält Buchungen, Geschäftspartner und Umsätze, auf Wunsch für einen Zeitraum. Die Dateien sind nicht verschlüsselt.
- **Import aus Excel** (unter **Import / Export Excel**): Mitgliederliste als .xlsx oder .csv hochladen, die Vorschau prüfen und dann bestätigen. Lege vorher die passenden Mitgliedschaftsarten an, zum Beispiel „Aktiv“ und „Passiv“.
  - Mitgliedsnummern bleiben erhalten, führende Nullen entfallen. Hat schon jemand anderes die Nummer, bekommt diese Person eine neue. Beides siehst du vorher in der Vorschau.
  - **Jagdschein:** „Jagdschein“, „ja“ oder „x“ wird zu ja, ein leeres Feld zu nein. Fehlt die Spalte, bleibt der gespeicherte Wert.
  - **Mitgliedschaftsstatus:** Beantragt, Aktiv, Inaktiv, Gekündigt oder Verstorben. Steht in einer Spalte „Status“ die Mitgliedschaftsart, zum Beispiel „Aktiv“ und „Passiv“, wird sie so erkannt. Bei Verstorbenen gehört das Sterbedatum in die Spalte „Austritt“.
  - **Probleme lösen:** Fehlt Mitgliedschaftsart, Eintritt oder Austritt, trägst du es direkt in der Zeile ein. Für mehrere kreuzt du die Zeilen an und nutzt „Mehrere Probleme auf einmal lösen“.
  - **Was die Angaben bedeuten:** Für jeden Wert wie „Mitgliedschaft ausgesetzt“ oder „Ausgetreten“ wählst du Mitgliedschaftsart und Mitgliedschaftsstatus getrennt. „Nicht ändern“ lässt vorhandene Mitglieder, wie sie sind. „Anschrift unbekannt“ lässt sich als Vermerk in der Mitgliedschaft speichern. Die Auswahl wird für den nächsten Import gemerkt.
  - Ein abweichender Kontoinhaber steht in der Spalte **Kontoinhaber**. Ist sie leer, gilt das Mitglied selbst. **MandatsNr** und **Mandatsdatum** landen bei der Lastschrift.
  - Ungültige IBANs, E-Mail-Adressen und Daten werden gemeldet und weggelassen. Vorhandene Mitglieder ändern sich nur, wenn du sie ankreuzt. Gelöscht wird nie jemand.
- **Abgleich mit MitCOM** (ebenfalls dort): Lade den kompletten Mitglieder-Export aus MitCOM. Du siehst, wer in vereinfacht fehlt, wer in MitCOM fehlt und welche Angaben abweichen, und entscheidest jeweils selbst. In MitCOM ändert sich dadurch nichts. Importiere zuerst deine Excel-Liste. Nimm immer die Originaldatei aus MitCOM: Excel beschädigt beim Speichern Telefonnummern. Ähnliche Namen und abweichende Geburtsdaten werden als „Ist das dieselbe Person?“ vorgeschlagen, alle anderen kannst du unter „Fehlt in MitCOM“ von Hand zuordnen.
- **Hell, Dunkel oder System:** Oben rechts auf deinen Namen klicken. Die Auswahl gilt für diesen Browser. In der Admin-Konsole gibt es dieselbe Auswahl im Benutzermenü. Laufen beide unter derselben Adresse und nur auf verschiedenen Ports, gilt sie für beide, bei zwei eigenen Domains stellst du sie je einmal ein.
- **Listen sortieren:** Klicke auf den Pfeil neben einer Spalte. Der erste Klick sortiert aufsteigend, der zweite absteigend, der dritte stellt die übliche Reihenfolge wieder her. Die Mitgliedschaftsarten lassen sich nur in ihrer eigenen Reihenfolge verschieben.
- **Sammellastschrift oder Einzellastschrift:** Die Sammellastschrift ist für den Jahreseinzug, alle Fälligen sind schon angehakt. In der Einzellastschrift ist niemand vorausgewählt: Suche Mitglieder und klicke auf **Hinzufügen**, auch mehrere. **Neue Mitglieder hinzufügen** nimmt alle auf, die in den letzten 12 Monaten eingetreten sind und bei denen noch nie eingezogen wurde. Wer schon bar oder per Überweisung bezahlt hat, den entfernst du mit dem Papierkorb wieder. Name, IBAN und Gläubiger-ID des Vereins trägst du nur in der Sammellastschrift ein. Beide Seiten nutzen dieselben Mandate und warnen, wenn ein Beitrag schon eingezogen wurde.
- **Listen filtern:** Der Trichter oben rechts öffnet alle Filter einer Liste, die Zahl daran zeigt, wie viele aktiv sind. Unten im Fenster wählst du die Sortierung, das ist vor allem auf dem Handy praktisch.
- **Mehrere auf einmal bearbeiten:** Unter **Mitglieder** und **Verträge & Beiträge** Einträge ankreuzen und auf **Bearbeiten** klicken. Geändert wird nur, was du dort ankreuzt. „Verstorben“ und Angaben wie Name oder IBAN gehen nur einzeln.
- **Mehrere auf einmal löschen:** Unter **Mitglieder** ankreuzen und auf **Löschen** klicken. Die Abfrage zeigt alle Namen und warnt bei aktiven Mitgliedern, offenen Beiträgen, Einzügen der letzten 14 Monate und fehlenden Meldungen an die Waffenbehörde. Du kannst trotzdem löschen, zum Beispiel doppelte Einträge. Zurück bekommst du sie nur über eine Sicherung.
- **Beiträge** trägst du bei der Mitgliedschaftsart ein, wahlweise pro Monat, Quartal, Halbjahr oder Jahr. Der Zeitraum gilt auch für die zusätzlichen Kosten der Sparten und den freiwilligen Beitrag. Stellst du ihn um, passe die Beträge an. Wann eingezogen wird, bestimmt der **Abrechnungsturnus**.
- **Reihenfolge der Mitgliedschaftsarten:** Unter **Einstellungen → Mitgliedschaftsarten** eine Zeile am Griff links an die gewünschte Stelle ziehen. Die Reihenfolge gilt auch im Mitgliedsantrag.
- **Alter, Altersklasse und Dauer der Mitgliedschaft** berechnet vereinfacht selbst. Die Altersklasse (Flinte, laufendes Sportjahr) erscheint bei allen mit Mitgliedschaftsstatus „Aktiv“, auch bei passiven Mitgliedern. Das Dashboard zählt sie nach Aktiv und Passiv getrennt. Als passiv gilt eine Mitgliedschaftsart mit „Passiv“ oder „Förder“ im Namen.
- **Altersklassen abschalten:** Unter **Werkzeuge → Altersklassen** nimmst du den Haken bei Klassen weg, die ihr nicht verwendet. Die Mitglieder starten dann in der nächsten aktiven Klasse Richtung Herren I / Damen I und sind als **Hochstarter** markiert. Beim Bearbeiten eines Mitglieds kannst du auch eine Klasse fest auswählen. Das gilt, bis du es änderst. Beiträge und Junioren-Wechsel richten sich weiter nach dem Alter.
- **SEPA-Mandat im Online-Antrag:** Der Antrag zeigt den Mandatstext mit Vereinsname und Gläubiger-ID aus **Finanzen → Sammellastschrift → 2. Verein**, und das Häkchen ist Pflicht. Die Referenz lautet `ONLINE-` mit der Nummer der Mitgliedschaft. Referenz und Datum stehen beim nächsten Öffnen in der Lastschrift, Text und Zeitpunkt beim Mitglied und in der Bestätigungs-E-Mail. Das Mandat ist nicht unterschrieben: Bestreitet es jemand, kann das Geld bis zu 13 Monate lang zurückgeholt werden. Frag deshalb vorher eure Bank. Ausschalten kannst du es an derselben Stelle.
- **Mandatsreferenz und Unterschriftsdatum:** Neue Mitglieder bekommen die Referenz automatisch, zum Beispiel `MITGLIED-533`. Das Wort davor änderst du unter **Finanzen → Sammellastschrift → 2. Verein**. Für vorhandene Mitglieder: unter **Mitglieder** mehrere ankreuzen, **Bearbeiten** wählen und Referenzen vergeben oder ein gemeinsames Datum eintragen. Ausgetretene und Verstorbene werden dabei übersprungen. Hat jemand ein neues Mandat unterschrieben, hakst du das beim Bearbeiten des Mitglieds an, die neue Referenz endet dann auf `-2`.
- **Mandate gesammelt eintragen:** In der Sammellastschrift unter **Anzeigen** „Mandat unvollständig“ wählen, Mitglieder ankreuzen und Datum oder Referenz eintragen. In der Spalte „Unterschrieben am“ springt Enter zum nächsten fehlenden Datum.
- **Teilnehmerliste für das Turnierprogramm:** unter **Import / Export Excel**. Die Datei enthält Anrede, Name, Jahrgang, Verein und bei Hochstartern die Altersklasse. Das Turnierprogramm braucht dafür die Fassung ab Änderung 46.
- **Aufsichten:** Beim Mitglied auf **Bearbeiten** klicken, unter **Weitere Angaben** die **Sachkunde Standaufsicht** auf „ja“ stellen und die Bescheinigung hochladen (PDF, JPG oder PNG, bis 10 MB). **Allgemein → Aufsichten** zeigt alle als Tabelle. Im Trichter findest du „Bescheinigung fehlt“ und „Abgelaufen“, der Stift öffnet Daten und Dokumente. Die Dokumente sind in der Sicherung enthalten.
- **Dokumente beim Mitglied:** Auf der Seite des Mitglieds unter **Dokumente** Antrag, SEPA-Mandat oder Kündigung hochladen (PDF, JPG oder PNG, bis 10 MB). Sehen darf sie nur, wer Mitglieder und Mitgliedschaften ansehen darf. Sie sind in der Sicherung enthalten und werden mit dem Mitglied gelöscht.
- **Jagdschein gültig bis:** Trägst du beim Mitglied das Datum ein, steht der Jagdschein ab 90 Tagen vorher auf dem Dashboard, bis du das neue Datum einträgst. Das Datum lässt sich auch aus Excel importieren.
- **Gelbe WBK und Jagdschein:** Bei jedem neuen Mitglied müssen beide Fragen mit Ja oder Nein beantwortet werden, im Online-Antrag und wenn du es selbst einträgst. Beim Import aus Excel oder MitCOM wird nicht gefragt. Beides steht danach beim Mitglied unter **Weitere Angaben** und lässt sich dort ändern, für mehrere Mitglieder auch in der Mehrfachbearbeitung. Lehnt ihr einen Antrag ab, lösche das Mitglied, solange der Status „Beantragt“ ist. Dann wird keine Meldung an die Waffenbehörde verlangt.
- **Waffenbehörde:** Tritt jemand mit Waffenbesitzkarte oder Jagdschein aus, steht das Mitglied von selbst unter **Kommunikation → Waffenbehörde** und auf dem Dashboard, bis der Austritt erledigt ist. Ist der Briefumschlag unter **Aktionen** blau, meldest du den Austritt mit einem Klick: Du siehst den fertigen Text, bestätigst, und das Datum der Meldung wird eingetragen. Ist er grau, zeigt die Maus darüber, was fehlt. Willst du den Text ändern oder Dateien anhängen, klapp die Zeile auf und wähle **Per E-Mail melden**. Der Verein bekommt immer eine Kopie. Meldet ihr auf anderem Weg, trägst du das Datum selbst ein. Die E-Mail-Adresse der Behörde schlägt vereinfacht vor, wenn sie von einem Mitglied aus demselben Ort bekannt ist. Die Meldepflicht nach § 15 Absatz 5 Waffengesetz gilt für Sportschützen mit Waffenbesitzkarte. Bei Mitgliedern, die nur einen Jagdschein haben, klärt ihr mit der Behörde, ob sie eine Meldung möchte, sonst wählst du **Keine Meldung nötig**. Das alles gilt auch, wenn das Mitglied gelöscht wurde.
  - **Vorlage:** Oben auf der Seite legst du Betreff und Text für alle Meldungen fest, mit Vorschau. Absenderzeile, Angaben, Schluss und Logo sind dieselben wie bei Serien-E-Mails und Serienbriefen.
  - **E-Mail-Adresse der Behörde:** Der Online-Antrag fragt freiwillig danach. Sie steht beim Mitglied unter **Weitere Angaben**. Prüfe sie vor dem Senden, von selbst wird nichts verschickt.
- **Änderungsprotokoll:** Unter **Werkzeuge → Änderungsprotokoll** steht, wer wann was geändert hat. „Automatisch“ bedeutet, dass vereinfacht selbst etwas geändert hat. Von IBANs steht dort nur das Ende. Nach drei Jahren werden Einträge gelöscht. Löschst du ein Mitglied, verschwinden sein Name und die alten Angaben auch hier. Mit **Protokoll leeren** löscht der Super-Administrator alle Einträge auf einmal. Übrig bleibt nur, wer es wann geleert hat. Rückgängig machen lässt sich das nur über eine Sicherung.
- **Junioren:** Bei der Mitgliedschaftsart stehen Altersgrenze und nächste Mitgliedschaftsart. Zum 1. Januar des Jahres, in dem jemand die Grenze erreicht, wechselt die Mitgliedschaft von selbst. Der Wechsel steht im Vermerk und auf dem Dashboard. Wer beim Eintritt unter der Grenze war (Eintrittsjahr minus Geburtsjahr), zahlt keine Aufnahmegebühr.
- Die Werkzeuge gehören nicht zum offiziellen vereinfacht. Neuerungen von dort werden erst übernommen, wenn sie mit den Werkzeugen zusammen geprüft sind.

## Backup & Wiederherstellung

Unter **Werkzeuge → Backup & Wiederherstellung**. Nur der Super-Administrator darf den Bereich benutzen, denn eine Sicherung enthält die Daten aller Vereine auf dem Server: Datenbank, hochgeladene Dateien, Mandate, Vorlagen, Schlüssel und die Bankanbindung.

### Einrichten

1. **Netzlaufwerk:** Lege auf dem NAS (z. B. Synology, QNAP, Fritz!Box, Windows-Freigabe) einen eigenen Benutzer an, der nur in den Backup-Ordner schreiben darf. Trage Server, Freigabe, Ordner, Benutzer und Passwort ein. Es muss eine Windows-Freigabe (SMB, mindestens Version 2) sein; NFS geht nicht. Kennt der Container den Namen des NAS nicht, nimm die IP-Adresse.
2. **Zeitplan:** täglich, an bestimmten Wochentagen oder einmal im Monat, dazu die Uhrzeit (deutsche Zeit) und wie viele Sicherungen bleiben sollen. War der Server zum Termin aus, wird die Sicherung nach dem Start nachgeholt.
3. **Backup-Passwort:** Damit wird jede Sicherung verschlüsselt (AES-256). **Schreib es auf und bewahre es außerhalb des Servers auf.** Ohne das Passwort sind die Sicherungen nach einem Serverausfall wertlos, niemand kann sie dann noch öffnen.

Beim Speichern wird die Verbindung getestet. Klicke danach einmal auf **Jetzt sichern**. Das Augen-Symbol zeigt ein Passwort nur beim Eintippen; gespeicherte Passwörter zeigt die Seite nie an.

Jede Sicherung wird nach dem Erstellen geprüft. Schlägt eine geplante Sicherung fehl, steht das in der Übersicht. Ist der E-Mail-Versand eingerichtet, bekommt der Admin eine E-Mail.

### Wiederherstellen

Stand auswählen, `WIEDERHERSTELLEN` eintippen und bestätigen. Der jetzige Stand wird vorher gesichert. Klappt etwas nicht, wird er automatisch zurückgeholt. Danach meldest du dich neu an, mit dem Passwort von damals.

**Achtung bei Lastschriften:** Einzüge, die nach der Sicherung gemacht wurden, sind danach nicht mehr vermerkt. Prüfe im Online-Banking, was schon eingezogen ist, sonst wird doppelt abgebucht.

### Sicherungen löschen

**Löschen** steht neben **Wiederherstellen**, mehrere kreuzt du an. Gelöschte Sicherungen lassen sich nicht zurückholen. Die neueste bleibt immer erhalten.

### Server kaputt: auf einem neuen Server wiederherstellen

1. vereinfacht mit `vereinfacht-proxmox.sh` neu installieren.
2. Unter **Backup & Wiederherstellung** dasselbe Netzlaufwerk eintragen und speichern.
3. Den gewünschten Stand auswählen und dabei das **alte** Backup-Passwort eingeben.

Ohne Netzlaufwerk: die Datei `vereinfacht-….tar.gpg` in den Container nach `/opt/vereinfacht/backups` kopieren und im Container `vereinfacht restore` ausführen. Adressen und Datenbank-Passwort des neuen Servers bleiben erhalten; Mailserver-Daten werden übernommen, falls dort noch keine eingetragen sind.

### Gut zu wissen

- Die Passwörter für Netzlaufwerk und Backup liegen verschlüsselt im Container (`sicherung.enc`). Der Schlüssel dazu (`sicherung.key`, nur für root) liegt daneben, sonst könnte nachts niemand automatisch sichern. Wer den ganzen Container in der Hand hat, kommt also daran.
- Auf dem Netzlaufwerk werden automatisch nur alte Sicherungen dieser Installation gelöscht, sonst nichts.
- Protokoll: `/opt/vereinfacht/sicherung.log`

## Benutzer und Rollen

Rollen legst du im Admin-Panel unter **Rollen** an, ändern und löschen kannst du sie dort auch. Für jeden Bereich wählst du **Kein Zugriff**, **Ansehen** oder **Bearbeiten**. Zugewiesen wird eine Rolle im Admin-Panel unter **Benutzer** oder in der Web-Anwendung unter **Benutzer**.

- **Mitgelieferte Rollen:** **Admin** darf alles. Umbenennen geht, löschen nicht, weil vereinfacht die Rolle bei Updates braucht. Den **Kassenwart** kannst du umbenennen, ändern und löschen.
- **Nur Aufsichten:** Gibst du einer Rolle nur den Bereich **Aufsichten**, sieht sie Name, Mitgliedsnummer, Daten der Bescheinigung und das Dokument. Anschriften, Beiträge und Bankdaten bleiben verborgen.
- **Waffenbehörde und Änderungsprotokoll** sind eigene Bereiche. Nach dem Update sieht sie nur die Rolle „Admin“. Gib sie nur Personen, die sie brauchen.
- **Löschen** geht erst, wenn niemand mehr die Rolle hat. Gib den Betroffenen vorher eine andere.
- **Bankdaten** sieht, wer **Mitgliedschaften**, **Finanzen** oder **Werkzeuge** hat. Wer nur **Mitglieder** ansehen darf, sieht keine IBAN.
- **Benutzer verwalten** ist fast so viel wie Admin: Wer das darf, kann jede Rolle vergeben, auch sich selbst.
- Die Rollen gelten für alle Vereine auf dem Server. Ins Admin-Panel kommen nur Super-Administratoren.

## Datenschutz

- **Link eintragen:** Im Mitgliedsantrag bestätigt man, die Datenschutzerklärung des Vereins gelesen zu haben. Trage dafür in den Vereinseinstellungen den **Link zur Datenschutzerklärung** ein, sonst führt der Text nirgendwohin.
- **IBANs sind verschlüsselt gespeichert**, in der Datenbank von vereinfacht (Mitgliedschaften, Umsätze, Finanzkonten) und in den Daten der Werkzeuge. Das schützt, wenn jemand nur an die Datenbank oder deren Backup kommt. Wer Zugriff auf den ganzen Container hat, findet dort auch den Schlüssel.
- **Schlüssel gut aufheben:** Er steht in `/opt/vereinfacht/api.env` (`APP_KEY`) und `web.env` (`TOOLS_DATA_KEY`) und ist im Backup `config-…` enthalten. Ändere ihn nie: Ohne ihn sind alle IBANs verloren. Zum Wiederherstellen gehören deshalb `db-…` und `config-…` zusammen. Willst du Backups weitergeben oder auslagern, bewahre `config-…` getrennt auf.
- **Alte Backups:** Backups von vor dieser Umstellung enthalten die IBANs noch im Klartext. Sie verschwinden nach 14 neuen Backups oder wenn du sie löschst.
- **Weiterhin lesbar** sind IBANs in Export-Dateien, SEPA-Dateien und manchmal im Verwendungszweck von Umsätzen. In E-Mails zu Mitgliedsanträgen stehen nur die letzten vier Stellen.
- **Ausgetretene löschen:** Unter **Werkzeuge → Mitglieder aufräumen** steht, wer vor längerer Zeit ausgetreten oder verstorben ist. Voreingestellt sind drei Jahre nach Ende des Austrittsjahres. Steht in eurer Satzung oder Datenschutzordnung eine andere Frist, trage sie dort ein. Benutzen kann die Seite, wer Mitglieder bearbeiten darf.
  - **Gesperrt** ist das Löschen, solange ein Beitrag offen ist, der letzte Einzug keine 14 Monate her ist oder der Austritt noch an die Waffenbehörde zu melden ist.
  - **Gelöscht** werden Anschrift, Kontakt- und Bankdaten, Vertrag, Mandat, Vermerke, Dokumente und erledigte offene Beiträge. Umsätze, Buchungen und Spendenbescheinigungen bleiben, ebenso die Summen früherer Einzüge. Eine Meldung an die Waffenbehörde bleibt bis drei Jahre nach dem Meldedatum.
  - **Nicht vorschlagen** hält jemanden dauerhaft heraus. Wer kein Austrittsdatum hat, steht getrennt darunter.
- **Alte Mandate löschen:** Unter **Finanzen → Sammellastschrift** ganz unten stehen Mandate, deren Mitgliedschaft beendet oder gelöscht ist. Vorausgewählt sind nur solche, deren letzter Einzug über 14 Monate her ist oder die nie genutzt wurden. Am besten einmal im Jahr durchsehen.
- **Was dabei nicht gelöscht wird:** Backups (die letzten 14 bleiben), das unterschriebene Mandat auf Papier, heruntergeladene Dateien und bei aktiver Bankanbindung die in Hibiscus gespeicherten Einzüge.

## An die Bank senden (Hibiscus)

Freiwillig. Damit schickst du Lastschriften direkt aus der **Sammel-** oder **Einzellastschrift** an die Bank, statt die SEPA-Datei selbst hochzuladen. Hibiscus läuft dafür in einem eigenen Docker-Container neben vereinfacht.

**Du brauchst:** die Bankleitzahl, deinen Anmeldenamen und die PIN fürs Online-Banking, einen Zugang mit FinTS/HBCI (im Zweifel die Bank fragen) und die Freischaltung für Lastschriften. Der Container braucht dafür etwa 1 GB RAM zusätzlich.

**Einrichten:** Am einfachsten mit „ja“ auf die Frage am Ende der Installation, dann wird auch der Arbeitsspeicher erhöht. Zum Nachholen gibst du dem Container zuerst in Proxmox mehr RAM und führst dann auf dem Proxmox-Host aus (hier mit Container-ID 105):

```bash
pct enter 105
```

```bash
vereinfacht bank
```

Beim ersten Mal wird Hibiscus gebaut, das dauert einige Minuten. Danach fragt das Skript nach Bankleitzahl, Anmeldename, PIN und TAN-Verfahren. Die PIN gibst du nur dort ein, nirgends sonst.

**Senden:** Mitglieder auswählen, **An die Bank senden** klicken und den Auftrag wie gewohnt freigeben. Bei einer Banking-App erst dann auf **Ich habe freigegeben** klicken, wenn die App die Freigabe bestätigt hat: Die Bank wird nur einmal gefragt.

- **Fang klein an**, am besten mit ein oder zwei Mitgliedern, und vergleiche Anzahl und Summe im Online-Banking.
- **„Die Bank hat den Einzug nicht bestätigt“:** Erst im Online-Banking nachsehen. Nur wenn der Einzug dort fehlt, auf **Einzug zurücknehmen** klicken und neu senden. Sonst wird doppelt abgebucht.
- **Neue IBAN bei einem Mitglied:** Das kann Hibiscus der Bank nicht melden. Ziehe diese Mitglieder getrennt per SEPA-Datei ein.
- **chipTAN:** Die animierte Grafik wird nicht angezeigt, die Daten müssen von Hand in den TAN-Generator.
- **Wer darf senden?** Jeder Benutzer des Vereins, der die Finanzkonten in vereinfacht sehen darf. Zur Bank kommt trotzdem nichts ohne deine Freigabe.
- **Sicherheit:** Hibiscus speichert die PIN verschlüsselt, der Schlüssel liegt aber auf demselben Server. Dasselbe gilt für die Backups. Halte beides unter Verschluss und nutze HTTPS.
- **Kontoumsätze abrufen:** siehe unten.

**Kontoumsätze abrufen:** Unter **Finanzen → Umsätze** auf **Umsätze von der Bank abrufen** klicken. Von allein meldet sich Hibiscus nie bei der Bank an.

- **Vorher** muss dort ein Bankkonto mit derselben IBAN angelegt sein. Umsätze vor dem Startdatum des Kontos werden nicht übernommen, sie stecken schon im Anfangssaldo.
- **Freigabe:** Beim ersten Abruf und danach etwa alle 90 Tage verlangt die Bank meist eine Freigabe. Sie erscheint auf derselben Seite.
- **Wie weit zurück?** Das bestimmt die Bank, oft sind es 90 Tage bis etwa ein Jahr. Ältere Umsätze liest du vorher aus einer Datei ein. Hole die Umsätze mindestens alle zwei Monate ab, damit keine Lücke entsteht.
- **Doppelte Umsätze** werden erkannt, auch wenn du früher schon Dateien eingelesen hast. Umgekehrt gilt das nicht: Lies für einen abgerufenen Zeitraum keine Datei mehr ein, denn Umsätze lassen sich nicht löschen.
- **Wer darf abrufen?** Wer Werkzeuge und Finanzkonten ansehen und Umsätze anlegen darf.

PIN oder TAN-Verfahren geändert? `vereinfacht bank` noch einmal ausführen. Abschalten:

```bash
vereinfacht bank aus
```

## Eigene Domain mit HTTPS

Bevor echte Mitgliederdaten übers Internet laufen, gehört ein Reverse-Proxy mit HTTPS davor. Du brauchst zwei Namen, zum Beispiel:

- `https://admin.meinverein.de` → `http://IP:3001`
- `https://app.meinverein.de` → `http://IP:3003`

**1. Nginx einrichten.** Für den ersten Namen, `IP` ist die Adresse des vereinfacht-Containers:

```nginx
server {
    listen 443 ssl;
    server_name admin.meinverein.de;
    ssl_certificate     /etc/letsencrypt/live/admin.meinverein.de/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/admin.meinverein.de/privkey.pem;
    client_max_body_size 50m;

    location / {
        proxy_pass http://IP:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Port 443;
        proxy_set_header X-Forwarded-Proto https;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_read_timeout 300s;
    }
}
```

Für den zweiten Namen kopierst du den Block und ersetzt `admin.meinverein.de` durch `app.meinverein.de` und `3001` durch `3003`. Ohne `client_max_body_size` lehnt Nginx größere Dateien ab, zum Beispiel Anhänge und eingescannte Bescheinigungen.

**Nginx Proxy Manager:** Lege zwei „Proxy Hosts“ mit denselben Zielen an, lass das „Scheme“ auf `http` (sonst kommt „Bad Gateway“), wähle unter „SSL“ ein Zertifikat und „Force SSL“ und trage unter „Advanced“ `client_max_body_size 50m;` ein.

**2. Die neuen Adressen eintragen**, in der Proxmox-Shell:

```bash
pct exec 105 -- /usr/local/bin/vereinfacht url https://admin.meinverein.de https://app.meinverein.de
```

Danach meldest du dich nur noch über die neuen Adressen an, auch im eigenen Netz. Zurück zum alten Stand geht es mit demselben Befehl und den Adressen `http://IP:3001` und `http://IP:3003`.

Leite die Ports 3001 und 3003 nicht im Router weiter, von außen sollte nur Port 443 erreichbar sein. Soll nur der Verein selbst zugreifen, gib das Admin-Panel gar nicht ins Internet frei. Schalte vorher für alle Benutzer die Zwei-Faktor-Anmeldung ein.

Trage `APP_ENV` nicht von Hand auf `production` um, solange du kein HTTPS hast: vereinfacht erzeugt dann nur noch HTTPS-Links und das Admin-Panel funktioniert nicht mehr.

## Zwei-Faktor-Anmeldung

Jeder schaltet sie für sich selbst ein: in der Web-Anwendung oben rechts auf den Namen klicken, dann **Anmeldung & Sicherheit**. Du brauchst eine Authenticator-App auf dem Handy. Bewahre die acht Ersatzcodes getrennt vom Handy auf.

Handy verloren und keine Ersatzcodes mehr? Ein Super-Admin öffnet im Admin-Panel unter **Benutzer:innen** die Person und klickt auf **Zwei-Faktor zurücksetzen**. Betrifft es den einzigen Super-Admin, hilft die Proxmox-Shell:

```bash
pct exec 105 -- /usr/local/bin/vereinfacht 2fa-aus name@meinverein.de
```

## E-Mail-Versand

Am einfachsten im **Admin-Panel**: **Vereine → Bearbeiten → E-Mail-Versand → Einrichten oder ändern**. Dort kannst du auch eine Test-E-Mail senden. Das Passwort wird verschlüsselt gespeichert und nie wieder angezeigt. Was dort steht, gilt für alle E-Mails und hat Vorrang vor früheren Angaben.

Stattdessen geht es auch in der Shell. Dabei werden Angaben aus dem Admin-Panel ersetzt:

Anfangs werden keine E-Mails verschickt, auch keine Serien-E-Mails und keine zum Zurücksetzen von Passwörtern. Am einfachsten antwortest du mit „ja“ auf die Frage am Ende der Installation. Zum Nachholen auf dem Proxmox-Host ausführen (hier mit Container-ID 105):

```bash
pct exec 105 -- /usr/local/bin/vereinfacht mail
```

Der Befehl fragt nach E-Mail-Adresse, Mailserver, Benutzername und Passwort und schickt eine Test-E-Mail. Gespeichert wird erst, wenn der Test klappt. Bei bekannten Anbietern ist der Mailserver schon eingetragen.

- **Eigenes Passwort nötig:** Gmail verlangt ein App-Passwort, die Telekom ein eigenes E-Mail-Passwort. GMX und WEB.DE verlangen, dass du den Zugriff über POP3/IMAP erlaubst.
- **Das Passwort** steht lesbar in `/opt/vereinfacht/api.env` und im Backup `config-…`. Nimm am besten ein eigenes Postfach für den Verein.
- **Ändern:** Befehl noch einmal ausführen. **Ausschalten:** `pct exec 105 -- /usr/local/bin/vereinfacht mail aus`

## Wenn etwas schiefgeht

| Problem | Lösung |
|---|---|
| Installation bricht ab | Ursache beheben, dann fortsetzen: `pct exec 105 -- bash /opt/vereinfacht/start.sh install` |
| „permission denied“ beim Docker-Test | Proxmox-Host aktualisieren (`apt update && apt full-upgrade`), Container neu starten, Installation fortsetzen |
| Bau von Hibiscus endet mit `Killed` oder Code 137 | Mehr RAM: `pct set 105 --memory 5120`, dann `vereinfacht bank` wiederholen |
| Alles entfernen (löscht alle Daten!) | `pct stop 105 && pct destroy 105` |

## Herkunft und Rechte

Dies ist ein eigenständig erweiterter Fork von [vereinfacht](https://github.com/vereinfacht/vereinfacht). Das Urheberrecht am Original liegt bei der visuellverstehen GmbH, es steht unter der [MIT-Lizenz](../LICENSE). Diese Fassung wird nicht von ihr betreut. Die Bankanbindung nutzt [Hibiscus](https://www.willuhn.de/products/hibiscus/), das unter eigener Lizenz (GPL) steht und getrennt installiert wird.
