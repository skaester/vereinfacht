# vereinfacht für Proxmox

Dieser Zweig (`proxmox`) ist [vereinfacht](https://github.com/vereinfacht/vereinfacht) mit Erweiterungen: Serienbriefe und Serien-E-Mails, SEPA-Lastschrift, offene Beiträge, Geburtstage & Jubiläen, Spendenbestätigungen, Excel-Export, Backup, Update und verschlüsselte IBANs. Kein offizieller Teil von vereinfacht. Der Zweig `main` bleibt auf dem Originalstand.

- `vereinfacht-proxmox.sh`: Installation und Update, auf dem Proxmox-Host ausführen. Siehe [ANLEITUNG.md](ANLEITUNG.md).
- `server/`: das Verwaltungsprogramm im Proxmox-Container (`vereinfacht`) mit Backup und Update.
- `werkzeuge/`: die Seiten der Werkzeuge als einzelne HTML-Dateien. Nach Änderungen `node proxmox/werkzeuge/einbinden.mjs` ausführen. `vereinfacht-werkzeuge.html` läuft auch einzeln im Browser (Lastschrift und Serienbriefe).
- `hibiscus/`: Docker-Image der Bankanbindung, wird auf dem Server gebaut. Hibiscus und Jameica (GPL) werden dabei aus dem offiziellen Quellcode geladen und sind hier nicht enthalten.
- `images-bauen.sh`: baut die Images `ghcr.io/skaester/vereinfacht-api` und `-web`.

## Neue Version veröffentlichen

Einen kommentierten Git-Tag `v1.2.3` auf den Zweig `proxmox` setzen und hochladen. GitHub baut dann die Images. Der Text des Tags erscheint auf der Update-Seite. Installationen bieten die Version an, sobald die Images fertig sind.

```bash
git tag -a v1.2.3 -m "Was ist neu?"
git push origin v1.2.3
```

Neuerungen aus dem offiziellen vereinfacht führt `.github/workflows/upstream.yml` wöchentlich im Zweig `neues-von-vereinfacht` zur Probe zusammen. Übernommen werden sie erst durch einen Merge.

vereinfacht steht unter der MIT-Lizenz, siehe [LICENSE](../LICENSE).
