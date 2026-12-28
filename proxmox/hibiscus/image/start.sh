#!/usr/bin/env bash
# Startet Hibiscus ohne Bildschirm. Alle Daten liegen in /daten.
set -euo pipefail
umask 077
cd /opt/hibiscus
mkdir -p /daten/cfg

[[ -s "${HIBISCUS_PASSWORT_DATEI:-}" ]] || { echo "Kein Master-Passwort vorhanden" >&2; exit 1; }

setze() { # setze DATEI SCHLUESSEL WERT  (nur, wenn noch nicht vorhanden)
  local f="/daten/cfg/$1.properties"
  touch "$f"
  grep -qF "$2=" "$f" || printf '%s=%s\n' "$2" "$3" >> "$f"
}
P=de.willuhn.jameica
setze $P.webadmin.Plugin         listener.http.auth            true
# Kein Port nach außen, nur das interne Docker-Netz: dort ohne TLS
setze $P.webadmin.Plugin         listener.http.ssl             false
setze $P.webadmin.Plugin         listener.http.port            8080
setze $P.system.Config           jameica.system.rmi.shareservices false
setze $P.services.UpdateService  update.check                  false
setze $P.hbci.HBCI               umsatz.fetchnotbooked         false
# Bei jedem Abruf auch die letzten 80 Tage prüfen, falls ein früherer Abruf scheiterte.
# Ab 90 Tagen verlangt die Bank immer eine Freigabe
setze $P.hbci.HBCI               umsatz.startdate.offset       -80
setze $P.hbci.xmlrpc.Plugin      quoting.char                  ""
setze $P.hbci.xmlrpc.Plugin      xmlrpc.supports.null          false
# Von sich aus nur Lastschriften. Umsätze holt vereinfacht auf Knopfdruck ab
setze $P.hbci.HBCI               sync.konto.default.sepalast    true
setze $P.hbci.HBCI               sync.konto.default.saldo       false
setze $P.hbci.HBCI               sync.konto.default.kontoauszug false
# Gesendet wird nur auf Knopfdruck, nie unbeaufsichtigt nach Zeitplan (1 Jahr)
setze $P.hbci.payment.Plugin     scheduler.interval.minutes    525600
setze $P.hbci.payment.Plugin     scheduler.stoponerror         false
setze $P.hbci.payment.Plugin     scheduler.exclude.from        0
setze $P.hbci.payment.Plugin     scheduler.exclude.to          0
for s in konto umsatz sepasammellastschrift; do
  setze $P.xmlrpc.Plugin "hibiscus.xmlrpc.$s.shared" true
done
# Freigaben (App-Bestätigung, TAN, TAN-Bild) an vereinfacht weiterreichen
setze $P.hbci.payment.Plugin     tan.decoupled.tanhandler      true

# Ein nach einem Absturz übrig gebliebener Sperrvermerk ist im Container ungültig
rm -f /daten/jameica.lock

case "$(uname -m)" in aarch64) jar=jameica-linuxarm64.jar;; *) jar=jameica-linux64.jar;; esac
exec java -Xmx512m -Djava.net.preferIPv4Stack=true -Djava.awt.headless=true -Dfile.encoding=UTF-8 \
  -jar "$jar" -d -n -f /daten -w "$HIBISCUS_PASSWORT_DATEI"
