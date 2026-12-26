#!/usr/bin/env bash
# =============================================================================
#  vereinfacht auf Proxmox VE installieren - alles in einer Datei
#
#  In der Shell des PROXMOX-HOSTS als root ausführen:
#      bash vereinfacht-proxmox.sh
#
#  Es fragt nach der Container-ID: eine freie ID installiert neu, die ID einer
#  vorhandenen Installation aktualisiert sie.
#
#  Das Skript legt einen Debian-LXC-Container an, installiert darin Docker und
#  richtet vereinfacht mit Erweiterungen fertig ein. Geladen wird die neueste Version
#  von https://github.com/skaester/vereinfacht
#
#  Ohne Rückfragen (alle Werte sind optional):
#      AUTO=1 IP=192.168.1.50/24 GATEWAY=192.168.1.1 \
#      ADMIN_EMAIL=ich@verein.de bash vereinfacht-proxmox.sh
#
#  Vorhandene Installation aktualisieren
#  (105 = Container-ID):
#      bash vereinfacht-proxmox.sh update 105
#
#  Bank anbinden (Hibiscus), damit Lastschriften direkt gesendet werden können:
#      pct enter 105
#      vereinfacht bank
# =============================================================================
set -euo pipefail

info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m OK\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31mFEHLER:\033[0m %s\n' "$*" >&2; exit 1; }

ask() { # ask VARIABLE "Frage" "Vorgabe"
  local var="$1" prompt="$2" def="${3:-}" val=""
  [[ -n "${!var:-}" ]] && return 0
  if [[ "${AUTO:-0}" != 1 ]]; then read -r -p "$prompt [$def]: " val || true; fi
  printf -v "$var" '%s' "${val:-$def}"
}

# Lädt im Container die neueste Version und startet das Programm darin
write_bootstrap() {
cat > "$1" <<'START'
#!/usr/bin/env bash
# Aufruf im Container: bash /opt/vereinfacht/start.sh install|update
set -euo pipefail
export LC_ALL=C.UTF-8 DEBIAN_FRONTEND=noninteractive
DIR=/opt/vereinfacht; SRC="$DIR/src"; PROG=/usr/local/bin/vereinfacht
REPO_URL=""; [[ ! -f "$DIR/install.conf" ]] || . "$DIR/install.conf"
REPO_URL="${REPO_URL:-https://github.com/skaester/vereinfacht.git}"
# Neuere Installationen aktualisieren sich selbst
if [[ "$1" == update && -L "$PROG" ]] && grep -q "vereinfacht-api:v" "$DIR/docker-compose.yml"; then exec "$PROG" update; fi

if ! command -v git >/dev/null; then
  apt-get update -qq; apt-get install -y -qq --no-install-recommends ca-certificates git >/dev/null
fi
version=$(git ls-remote --tags --refs "$REPO_URL" 'v*' | sed -n 's#.*refs/tags/\(v[0-9]\+\.[0-9]\+\.[0-9]\+\)$#\1#p' | sort -V | tail -n 1) || true
[[ -n "$version" ]] || { echo "FEHLER: Keine Version gefunden. Ist GitHub erreichbar?" >&2; exit 1; }
echo "==> Lade vereinfacht $version von GitHub ..."
[[ -d "$SRC/.git" ]] || git init -q "$SRC"
git -C "$SRC" fetch -q --depth 300 "$REPO_URL" "+refs/tags/$version:refs/tags/$version"
git -C "$SRC" remote get-url origin >/dev/null 2>&1 || git -C "$SRC" remote add origin "$REPO_URL"
git -C "$SRC" remote set-url origin "$REPO_URL"
git -C "$SRC" reset -q --hard "$version"; git -C "$SRC" clean -fdxq
ln -sfn "$SRC/proxmox/server/vereinfacht" "$PROG"
exec "$PROG" "$1"
START
}
run_bootstrap() { # run_bootstrap CTID install|update
  local tmp; tmp=$(mktemp); write_bootstrap "$tmp"
  pct push "$1" "$tmp" /opt/vereinfacht/start.sh; rm -f "$tmp"
  pct exec "$1" -- bash /opt/vereinfacht/start.sh "$2"
}

has_vereinfacht() { pct exec "$1" -- test -f /opt/vereinfacht/.eingerichtet </dev/null >/dev/null 2>&1; }

find_existing() { # IDs aller laufenden Container mit fertig installiertem vereinfacht
  local id
  for id in $(pct list 2>/dev/null | awk '$2=="running" {print $1}'); do
    if has_vereinfacht "$id"; then echo "$id"; fi
  done
}

id_error() { # gibt aus, warum die ID nicht für einen neuen Container taugt; sonst nichts
  if ! [[ "$1" =~ ^[1-9][0-9]{2,8}$ ]]; then
    echo "Die Container-ID muss eine Zahl ab 100 sein."
  elif pct status "$1" >/dev/null 2>&1; then
    echo "Die ID $1 gehört schon zu einem anderen Container."
  elif command -v qm >/dev/null && qm status "$1" >/dev/null 2>&1; then
    echo "Die ID $1 gehört schon zu einer virtuellen Maschine."
  elif ! pvesh get /cluster/nextid --vmid "$1" >/dev/null 2>&1; then
    echo "Die ID $1 ist im Proxmox-Cluster schon vergeben."
  fi
}

# Fragt nach der ID, bis sie passt. Setzt CTID und MODE (neu oder update)
choose_container() { # choose_container [update]
  local found default msg answer
  MODE=neu
  if [[ -n "${CTID:-}" || "${AUTO:-0}" == 1 ]]; then # ohne Rückfragen
    CTID="${CTID:-$(pvesh get /cluster/nextid | tr -d '"')}"
    msg=$(id_error "$CTID"); [[ -z "$msg" ]] || die "$msg"
    return
  fi
  found=$(find_existing)
  if [[ -n "$found" ]]; then
    echo "  vereinfacht läuft schon in Container: $(echo $found)"
    echo "  Diese ID eingeben = aktualisieren. Eine freie ID eingeben = neu installieren."
    echo
  elif [[ "${1:-}" == update ]]; then
    die "Kein laufender Container mit vereinfacht gefunden. Ist er gestartet?"
  fi
  default=$(head -n 1 <<<"$found")
  [[ -n "$default" ]] || default=$(pvesh get /cluster/nextid | tr -d '"')
  while true; do
    read -rp "Container-ID [$default]: " CTID || die "Keine Eingabe."
    CTID="${CTID:-$default}"
    if [[ "$CTID" =~ ^[0-9]+$ ]] && has_vereinfacht "$CTID"; then
      read -rp "vereinfacht in Container $CTID aktualisieren? Vorher wird ein Backup erstellt. (ja/nein) [ja]: " answer || die "Keine Eingabe."
      if [[ "${answer:-ja}" =~ ^[JjYy] ]]; then MODE=update; return; fi
      continue
    fi
    if [[ "${1:-}" == update ]]; then echo "In Container $CTID läuft kein vereinfacht. Bitte eine andere ID eingeben."; continue; fi
    msg=$(id_error "$CTID")
    if [[ -z "$msg" ]]; then return; fi
    echo "$msg Bitte eine andere eingeben."
  done
}

update_existing() {
  local id="$1"
  [[ "$id" =~ ^[0-9]+$ ]] || die "Ungültige Container-ID: $id"
  has_vereinfacht "$id" || die "In Container $id ist kein fertig installiertes vereinfacht (oder er läuft nicht)."
  run_bootstrap "$id" update
}

# Am Ende der Installation: auf Wunsch gleich den E-Mail-Versand einrichten.
offer_mail() { # offer_mail CTID
  local answer=""
  [[ "${AUTO:-0}" != 1 && -t 0 ]] || return 0
  echo
  echo "  E-Mail-Versand: Nötig für Serien-E-Mails, Bestätigungen zu Mitgliedsanträgen und"
  echo "  zum Zurücksetzen von Passwörtern. Du brauchst E-Mail-Adresse, Benutzername und"
  echo "  Passwort des Vereinspostfachs. Du kannst das auch jederzeit nachholen."
  echo
  read -r -p "E-Mail-Versand jetzt einrichten? (ja/nein) [nein]: " answer || true
  if [[ "$answer" =~ ^[JjYy] ]]; then
    if pct exec "$1" -- /usr/local/bin/vereinfacht mail; then return 0; fi
    echo
    echo "  Der E-Mail-Versand ist noch nicht eingerichtet. vereinfacht selbst läuft."
  fi
  echo
  echo "  E-Mail-Versand später einrichten:  pct exec $1 -- /usr/local/bin/vereinfacht mail"
}

# Am Ende der Installation: auf Wunsch gleich Hibiscus einrichten.
# Scheitert das, ist vereinfacht trotzdem fertig installiert.
offer_bank() { # offer_bank CTID
  local answer="" ram
  [[ "${AUTO:-0}" != 1 && -t 0 ]] || return 0
  echo
  echo "  Bankanbindung (Hibiscus): Damit sendest du Lastschriften direkt an die Bank."
  echo "  Du brauchst Bankleitzahl, Anmeldename und PIN fürs Online-Banking. Der Container"
  echo "  bekommt dafür 1 GB Arbeitsspeicher mehr. Du kannst das auch jederzeit nachholen."
  echo
  read -r -p "Bankanbindung jetzt einrichten? (ja/nein) [nein]: " answer || true
  if [[ "$answer" =~ ^[JjYy] ]]; then
    ram=$((RAM_MB + 1024))
    pct set "$1" --memory "$ram" || echo "Der Arbeitsspeicher konnte nicht erhöht werden. Bitte in Proxmox auf $ram MB stellen."
    if pct exec "$1" -- /usr/local/bin/vereinfacht bank; then
      ok "Bankanbindung ist eingerichtet."
      return 0
    fi
    echo
    echo "  Die Bankanbindung ist noch nicht fertig (Meldung siehe oben). vereinfacht selbst läuft."
  fi
  echo
  echo "  Bankanbindung später einrichten:  pct enter $1   und dann:  vereinfacht bank"
}

# Fragt, auf welchem Proxmox-Speicher der Container liegen soll. Setzt STORAGE
choose_storage() {
  local list names default
  list=$(pvesm status --content rootdir | awk 'NR>1 && $3=="active" {printf "%s %d\n", $1, $6/1048576}')
  [[ -n "$list" ]] || die "Kein Speicher für Container gefunden (Inhaltstyp 'Container')."
  names=$(awk '{print $1}' <<<"$list")
  if [[ -n "${STORAGE:-}" ]]; then
    grep -qxF -- "$STORAGE" <<<"$names" || die "Den Speicher '$STORAGE' gibt es nicht. Möglich: $(echo $names)"
    return
  fi
  default=$(head -n 1 <<<"$names"); if grep -qx local-lvm <<<"$names"; then default=local-lvm; fi
  if [[ "${AUTO:-0}" == 1 || $(wc -l <<<"$names") == 1 ]]; then STORAGE="$default"; echo "Speicherort: $STORAGE"; return; fi
  echo "Auf welchem Proxmox-Speicher soll der Container liegen?"
  awk '{printf "  %-20s %d GB frei\n", $1, $2}' <<<"$list"
  while true; do
    read -rp "Name des Speichers [$default]: " STORAGE || die "Keine Eingabe."
    STORAGE="${STORAGE:-$default}"
    if grep -qxF -- "$STORAGE" <<<"$names"; then return; fi
    echo "Diesen Speicher gibt es nicht. Bitte einen Namen aus der Liste eingeben. Die Größe kommt in der nächsten Frage."
  done
}

main() {
  command -v pct >/dev/null || die "Bitte in der Shell des Proxmox-Hosts ausführen (Befehl 'pct' fehlt)."
  [[ $EUID -eq 0 ]] || die "Bitte als root ausführen."

  echo
  echo "  vereinfacht auf Proxmox installieren"
  echo "  Mit Enter übernimmst du jeweils den Wert in Klammern."
  echo

  if [[ "${1:-}" == update && -n "${2:-}" ]]; then update_existing "$2"; return; fi
  choose_container "${1:-}"
  if [[ "$MODE" == update ]]; then update_existing "$CTID"; return; fi

  choose_storage
  TPL_STORE="${TPL_STORE:-$(pvesm status --content vztmpl | awk 'NR>1 && $3=="active" && !f {print $1; f=1}')}"
  [[ -n "$TPL_STORE" ]] || die "Kein Speicher für Container-Templates gefunden (Inhaltstyp 'Container-Template')."
  ask DISK_GB     "Größe der Festplatte in GB (nur die Zahl)"      "25"
  ask RAM_MB      "Arbeitsspeicher in MB (mindestens 2048)"       "3072"
  ask CORES       "CPU-Kerne"                                     "2"
  ask BRIDGE      "Netzwerk-Bridge"                               "vmbr0"
  ask IP          "IP-Adresse ('dhcp' oder z. B. 192.168.1.50/24)" "dhcp"
  if [[ "$IP" != dhcp ]]; then
    [[ "$IP" == */* ]] || die "Bitte die IP mit Netzmaske angeben, z. B. $IP/24."
    ask GATEWAY   "Gateway (meist die Router-IP)"                 ""
    [[ -n "$GATEWAY" ]] || die "Für eine feste IP wird das Gateway benötigt."
  fi
  ask ADMIN_EMAIL "Deine E-Mail für den Admin-Zugang"             "admin@example.org"
  [[ "$ADMIN_EMAIL" =~ ^[^[:space:]@]+@[^[:space:]@]+$ ]] || die "Ungültige E-Mail-Adresse: $ADMIN_EMAIL"
  ask CLUB_NAME   "Name deines Vereins"                           "Mein Verein"
  ask DEMO_DATA   "Beispielvereine zum Testen anlegen? (ja/nein)" "nein"

  info "Suche Debian-Template ..."
  pveam update >/dev/null || true
  local tpl net ip="" i tmp
  tpl=$(pveam available --section system | awk '{print $2}' | grep -E '^debian-1[23]-standard.*amd64' | sort -V | tail -1 || true)
  [[ -n "$tpl" ]] || die "Kein Debian-Template gefunden. Hat der Proxmox-Host Internet?"
  if ! pveam list "$TPL_STORE" | grep -F "$tpl" >/dev/null; then pveam download "$TPL_STORE" "$tpl"; fi

  info "Lege Container $CTID an ..."
  net="name=eth0,bridge=$BRIDGE,ip=$IP"
  if [[ "$IP" != dhcp ]]; then net+=",gw=$GATEWAY"; fi
  pct create "$CTID" "$TPL_STORE:vztmpl/$tpl" --hostname "${CT_NAME:-vereinfacht}" \
    --cores "$CORES" --memory "$RAM_MB" --swap 2048 --rootfs "$STORAGE:$DISK_GB" \
    --net0 "$net" --features nesting=1,keyctl=1 --unprivileged 1 --onboot 1
  pct start "$CTID"

  info "Warte auf Netzwerk im Container ..."
  for i in $(seq 1 45); do
    if pct exec "$CTID" -- getent hosts github.com >/dev/null 2>&1; then
      ip=$(pct exec "$CTID" -- hostname -I | awk '{print $1}')
      break
    fi
    sleep 2
  done
  [[ -n "$ip" ]] || die "Container $CTID hat kein Internet. IP/Gateway/Bridge prüfen, dann 'pct stop $CTID && pct destroy $CTID' und neu starten."
  ok "Container läuft unter $ip"

  tmp=$(mktemp -d)
  # shellcheck disable=SC2064
  trap "rm -rf '$tmp'" EXIT
  local v
  SERVER_ADDR="$ip"
  for v in SERVER_ADDR CLUB_NAME ADMIN_EMAIL DEMO_DATA API_PORT WEB_PORT API_URL WEB_URL REPO_URL IMAGE; do
    if [[ -n "${!v:-}" ]]; then printf '%s=%q\n' "$v" "${!v}"; fi
  done > "$tmp/install.conf"
  pct exec "$CTID" -- mkdir -p /opt/vereinfacht
  pct push "$CTID" "$tmp/install.conf" /opt/vereinfacht/install.conf

  info "Installiere vereinfacht im Container. Das kann eine Weile dauern ..."
  if ! run_bootstrap "$CTID" install; then
    echo
    die "Installation abgebrochen (Meldung siehe oben). Der Container bleibt bestehen. Fortsetzen mit: pct exec $CTID -- bash /opt/vereinfacht/start.sh install"
  fi

  offer_mail "$CTID"
  offer_bank "$CTID"

  echo
  echo "  Zugangsdaten erneut anzeigen:  pct exec $CTID -- cat /opt/vereinfacht/zugangsdaten.txt"
  echo "  Update:                        pct exec $CTID -- /usr/local/bin/vereinfacht update"
  echo "  Backup:                        pct exec $CTID -- /usr/local/bin/vereinfacht backup"
  echo "  E-Mail-Versand einrichten:     pct exec $CTID -- /usr/local/bin/vereinfacht mail"
  echo "  In den Container wechseln:     pct enter $CTID"
  echo
}

main "$@"
