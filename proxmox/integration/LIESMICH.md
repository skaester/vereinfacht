# Werkzeuge für vereinfacht: Serienbriefe, Serien-E-Mails, Lastschrift, Backup (Quellcode des Zusatzes)

Steckt bereits fertig verpackt in `vereinfacht-proxmox.sh`. Dieser Ordner wird nur für Änderungen gebraucht.

- `files/einbinden.mjs` hängt alles in den vereinfacht-Quellcode ein (Menüpunkt, Seite, Routen unter `/api/tools`, Datenordner im Docker-Image).
- `files/server.ts` prüft Anmeldung und Rechte über die vereinfacht-API und speichert je Verein eine Datei in `/data`.
- `files/bank.ts` übergibt Einzüge an Hibiscus, führt darüber Protokoll und reicht TAN-Anfragen weiter (`route-bank.ts`, `route-tan.ts`).
- `files/iban-verschluesseln.mjs` baut die IBAN-Verschlüsselung in die API ein (`EncryptedIban.php`, `iban-migration.php`). Passt sie nicht mehr, stoppt das Update.
- `files/ToolsMailController.php` und `files/route-mail.ts` verschicken Serienbriefe per E-Mail. Empfänger werden nur als Mitgliedsnummer übergeben.
- `files/ToolsController.php` liefert Umsätze und Sparten, wandelt Briefpapier von PDF in ein Bild um und speichert die Einstellungen der Erinnerung. `files/ToolsRemind.php` (`php artisan tools:remind`) verschickt sie; der Dienst in `sicherung.sh` ruft das einmal täglich auf.
- `files/route-templates.ts` speichert Briefpapier und Word-Vorlagen verschlüsselt in `/data`.
- `files/aktualisierung.sh` (eingebunden von `sicherung.sh`) sucht nach neuen vereinfacht-Versionen und installiert sie auf Auftrag der Seite `aktualisierung.html`. Scheitert das, werden Images, Quellcode und notfalls die Daten zurückgeholt.
- `files/sicherung.sh` sichert und stellt wieder her. Es läuft als Dienst `vereinfacht-sicherung` im Proxmox-Container, nicht in Docker. Die Web-Anwendung (`backup.ts`, `route-backup.ts`, `sicherung.html`) legt nur Aufträge in `steuerung/auftrag` ab und liest `steuerung/status`; der Dienst prüft jeden Auftrag selbst. Nur Super-Admins (`ToolsBackupController.php`).
- `../hibiscus` enthält das Docker-Image für Hibiscus (aus dem Quellcode gebaut, GPL) und die Einrichtung `bank-einrichten.mjs`.
- `paket-bauen.sh` übernimmt die aktuelle `vereinfacht-werkzeuge.html` und packt alles neu in das Proxmox-Skript.
