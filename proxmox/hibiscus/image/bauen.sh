#!/usr/bin/env bash
# Baut Jameica und die Plugins und legt alles nach fertig/.
set -euo pipefail
export ANT_OPTS="-Dfile.encoding=ISO-8859-1"
mkdir -p fertig/plugins
bau() { # bau REPO
  echo "== $1"
  ant -q -f "$1/build/build.xml" zip
  local jar; jar=$(find "$1/releases" -name "$1.jar" | head -1)
  mkdir -p "$1/releases"; cp "$jar" "$1/releases/$1-lib.jar"
}
bau jameica
for p in jameica.webadmin jameica.xmlrpc jameica.soap jameica.sensors hibiscus hibiscus.xmlrpc hibiscus.soap hibiscus.server; do
  bau "$p"
  cp -r "$(dirname "$(find "$p/releases" -mindepth 2 -name plugin.xml -not -path '*/tmp/*' | head -1)")" "fertig/plugins/$p"
done

# Nur was der Server-Betrieb braucht: Programm, Bibliotheken, Lizenzen
(cd jameica/releases/*/jameica && cp -r jameica*.jar plugin.xml lib LICENSE COPYING /bau/fertig/ 2>/dev/null || true)
ls fertig/jameica-linux*.jar >/dev/null
rm -rf fertig/lib/swt/macos* fertig/lib/swt/win* fertig/lib/mckoi
