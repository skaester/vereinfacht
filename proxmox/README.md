# vereinfacht für Proxmox

Dieser Zweig (`proxmox`) ist [vereinfacht](https://github.com/vereinfacht/vereinfacht) mit Erweiterungen: Serienbriefe und Serien-E-Mails, SEPA-Lastschrift, offene Beiträge, Geburtstage & Jubiläen, Spendenbestätigungen, Excel-Export, Backup, Update und verschlüsselte IBANs. Kein offizieller Teil von vereinfacht. Der Zweig `main` bleibt auf dem Originalstand.

- `vereinfacht-proxmox.sh`: Installation und Update, auf dem Proxmox-Host ausführen. Siehe [ANLEITUNG.md](ANLEITUNG.md).
- `integration/`: Quellcode der Erweiterungen. `paket-bauen.sh` packt ihn in das Skript, siehe [LIESMICH.md](integration/LIESMICH.md).
- `hibiscus/`: Docker-Image der Bankanbindung. Hibiscus und Jameica (GPL) werden beim Bauen aus dem offiziellen Quellcode geladen und sind hier nicht enthalten.
- `sepa/`: Lastschrift und Serienbriefe als einzelne Datei für den Browser.

Das Skript lädt zurzeit den Originalstand von vereinfacht und baut die Erweiterungen auf dem Server ein. Die Änderungen im übrigen Quellcode dieses Zweigs entsprechen genau diesem Ergebnis.

vereinfacht steht unter der MIT-Lizenz, siehe [LICENSE](../LICENSE).
