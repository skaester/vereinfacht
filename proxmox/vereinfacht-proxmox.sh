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
#  richtet vereinfacht (https://github.com/vereinfacht/vereinfacht) fertig ein.
#
#  Ohne Rückfragen (alle Werte sind optional):
#      AUTO=1 IP=192.168.1.50/24 GATEWAY=192.168.1.1 \
#      ADMIN_EMAIL=ich@verein.de bash vereinfacht-proxmox.sh
#
#  Vorhandene Installation aktualisieren und "Werkzeuge" einbauen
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

# Dieser Teil läuft später IM Container (dort: /usr/local/bin/vereinfacht)
write_inner_script() {
cat > "$1" <<'INNER'
#!/usr/bin/env bash
# Verwaltung von vereinfacht im Container:
#   vereinfacht install | update | backup | restore | bank | mail | status | logs | url ADMIN_URL WEB_URL
set -euo pipefail
export LC_ALL=C.UTF-8 DEBIAN_FRONTEND=noninteractive HOME="${HOME:-/root}"

DIR=/opt/vereinfacht
SRC="$DIR/src"
REPO_URL="https://github.com/vereinfacht/vereinfacht.git"
CONF="$DIR/install.conf"
CRED="$DIR/zugangsdaten.txt"
TOOLING=vereinfacht-tooling:local

info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m OK\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31mFEHLER:\033[0m %s\n' "$*" >&2; exit 1; }
warn() { printf '\033[1;33mHINWEIS:\033[0m %s\n' "$*"; }

[[ $EUID -eq 0 ]] || die "Bitte als root ausführen."
# shellcheck disable=SC1090
[[ -f "$CONF" ]] && . "$CONF"
BRANCH="${BRANCH:-main}"; API_PORT="${API_PORT:-3001}"; WEB_PORT="${WEB_PORT:-3003}"
ADMIN_EMAIL="${ADMIN_EMAIL:-admin@example.org}"; DEMO_DATA="${DEMO_DATA:-no}"
CLUB_NAME="${CLUB_NAME:-Mein Verein}"

BANK_YML=docker-compose.bank.yml
PROG=/usr/local/bin/vereinfacht
dc() {
  local files=(-f "$DIR/docker-compose.yml")
  [[ -f "$DIR/$BANK_YML" ]] && files+=(-f "$DIR/$BANK_YML")
  docker compose --project-directory "$DIR" "${files[@]}" "$@"
}
artisan() { dc exec -T -u verein api php artisan "$@"; }
secret() { openssl rand -hex "$1"; }

# APP_ENV=production erzwingt in vereinfacht HTTPS-Links. Ohne HTTPS wäre das
# Admin-Panel damit unbenutzbar, deshalb hängt der Wert von der URL ab.
app_env_for() { case "$1" in https://*) echo production ;; *) echo selfhosted ;; esac; }

set_env() { # set_env DATEI NAME WERT
  local tmp; tmp=$(mktemp)
  K="$2" V="$3" awk 'index($0, ENVIRON["K"] "=") == 1 { print ENVIRON["K"] "=" ENVIRON["V"]; d=1; next }
    { print } END { if (!d) print ENVIRON["K"] "=" ENVIRON["V"] }' "$1" > "$tmp"
  cat "$tmp" > "$1"; rm -f "$tmp"
}

install_docker() {
  info "Installiere Basispakete und Docker ..."
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl git openssl >/dev/null
  if ! docker compose version >/dev/null 2>&1; then
    curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
    sh /tmp/get-docker.sh >/dev/null
    rm -f /tmp/get-docker.sh
  fi
  systemctl enable --now docker >/dev/null 2>&1 || true
  docker info >/dev/null 2>&1 || die "Docker startet nicht. Details: journalctl -u docker"
  local out
  if ! out=$(docker run --rm hello-world 2>&1); then
    echo "$out" >&2
    if [[ "$out" == *"permission denied"* ]]; then
      die "Docker darf in diesem LXC keine Container starten. Meist ist lxc-pve auf dem Proxmox-Host veraltet: Host aktualisieren (apt update && apt full-upgrade), Container neu starten, Installation wiederholen."
    fi
    die "Docker kann keinen Test-Container starten (siehe Meldung oben)."
  fi
  ok "Docker läuft."
}

fetch_source() {
  info "Lade vereinfacht von GitHub ($BRANCH) ..."
  if [[ -d "$SRC/.git" ]]; then
    git -C "$SRC" fetch -q --depth 1 origin "${TARGET:-$BRANCH}" || die "vereinfacht konnte nicht von GitHub geladen werden."
    git -C "$SRC" reset -q --hard FETCH_HEAD
    git -C "$SRC" clean -fdxq
  else
    rm -rf "$SRC"
    git clone -q --depth 1 --branch "$BRANCH" "$REPO_URL" "$SRC"
  fi
  ok "Stand: $(git -C "$SRC" log -1 --format='%h vom %cd' --date=short)"
}

# Zusatz "Werkzeuge" in den frisch geladenen Quellcode einhängen.
# Passt er nicht mehr zu einer neuen Version, läuft vereinfacht ohne ihn weiter.
STRICT=0 # 1 = Update aus der Oberfläche: lieber abbrechen als etwas weglassen
ADDON_ACTIVE=0
apply_addon() {
  [[ -f "$DIR/addon/einbinden.mjs" ]] || return 0
  if docker run --rm -v "$SRC:/src" -v "$DIR/addon:/addon:ro" "$TOOLING" node /addon/einbinden.mjs /src; then
    ADDON_ACTIVE=1
  elif [[ "$STRICT" == 1 ]]; then
    die "Die Werkzeuge passen nicht zur neuen Version."
  else
    warn "Der Bereich 'Werkzeuge' passt nicht zu dieser vereinfacht-Version und fehlt vorerst im Menü. Gespeicherte Daten bleiben erhalten."
  fi
}
# IBANs verschlüsselt speichern. Sind sie es schon, darf keine Version starten,
# die sie nicht lesen kann: Dann stoppt das Update und die bisherige läuft weiter.
IBAN_ACTIVE=0
apply_iban() {
  [[ -f "$DIR/addon/iban-verschluesseln.mjs" ]] || return 0
  if docker run --rm -v "$SRC:/src" -v "$DIR/addon:/addon:ro" "$TOOLING" node /addon/iban-verschluesseln.mjs /src; then
    IBAN_ACTIVE=1
  elif [[ "$STRICT" == 1 || -f "$DIR/.iban-verschluesselt" ]]; then
    die "Update gestoppt, damit eure IBANs lesbar bleiben: Die Verschlüsselung passt nicht zur neuen vereinfacht-Version. Die bisherige Version läuft unverändert weiter."
  else
    warn "Die IBAN-Verschlüsselung passt nicht zu dieser vereinfacht-Version. IBANs werden unverschlüsselt gespeichert."
  fi
}

# Nach dem Start: Ist wirklich jede IBAN verschlüsselt?
check_iban() {
  local left
  curl -s -m 20 -o /dev/null "http://127.0.0.1:$WEB_PORT/api/tools/data" || true # verschlüsselt ältere Daten von "Werkzeuge"
  [[ "$IBAN_ACTIVE" == 1 ]] || return 0
  left=$(dc exec -T database sh -c 'exec mariadb -N -B -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" "$MARIADB_DATABASE" -e "
    SELECT (SELECT COUNT(*) FROM memberships WHERE bank_iban <> \"\" AND bank_iban NOT LIKE \"enc:%\")
         + (SELECT COUNT(*) FROM transactions WHERE bank_iban <> \"\" AND bank_iban NOT LIKE \"enc:%\")
         + (SELECT COUNT(*) FROM finance_accounts WHERE iban <> \"\" AND iban NOT LIKE \"enc:%\")"' </dev/null) || left="?"
  if [[ "$left" == 0 ]]; then ok "Alle IBANs sind verschlüsselt gespeichert."
  else warn "IBANs noch unverschlüsselt: $left. Protokoll ansehen mit: vereinfacht logs"; fi
}

# vereinfacht startet auch dann, wenn ein Umbau der Datenbank mittendrin abbricht
check_database() {
  local open
  open=$(artisan migrate:status --pending --no-ansi </dev/null) || die "Der Zustand der Datenbank ist nicht lesbar."
  ! grep -q 'Pending' <<<"$open" || die "Der Umbau der Datenbank für die neue Version ist gescheitert."
}
remove_addon() {
  ADDON_ACTIVE=0
  git -C "$SRC" checkout -q -- web_application docker api/routes/api.php
  rm -f "$SRC"/api/app/Http/Controllers/Tools{,Mail,Backup}Controller.php "$SRC/api/app/Console/Commands/ToolsRemind.php"
  git -C "$SRC" clean -fdxq web_application docker
}

build() {
  info "Baue Werkzeug-Image ..."
  docker build -q -t "$TOOLING" -f "$SRC/docker/tooling/tooling.Dockerfile" "$SRC" >/dev/null
  apply_iban
  apply_addon
  info "Installiere PHP-Pakete und baue das Admin-Panel ..."
  docker run --rm -e COMPOSER_ALLOW_SUPERUSER=1 \
    -v "$SRC/api:/var/www/html" -w /var/www/html "$TOOLING" bash -ec '
      composer install --no-dev --optimize-autoloader --no-interaction --no-progress
      php artisan filament:assets
      npm ci --no-audit --no-fund
      npm run build
      rm -rf node_modules'
  info "Baue API und Web-Anwendung (dauert am längsten) ..."
  if ! dc build api web_application; then
    [[ "$STRICT" != 1 ]] || die "Die neue Version ließ sich nicht bauen."
    [[ "$ADDON_ACTIVE" == 1 ]] || die "Der Bau ist fehlgeschlagen (Meldung siehe oben)."
    warn "Der Bau ist fehlgeschlagen. Neuer Versuch ohne den Bereich 'Werkzeuge' ..."
    remove_addon
    dc build api web_application
  fi
  if [[ -f "$DIR/$BANK_YML" ]] && ! dc build hibiscus; then
    warn "Hibiscus konnte nicht neu gebaut werden, die bisherige Fassung läuft weiter."
  fi
  ok "Images fertig."
}

write_config() {
  [[ -n "${SERVER_ADDR:-}" ]] || SERVER_ADDR=$(hostname -I | awk '{print $1}')
  API_URL="${API_URL:-http://$SERVER_ADDR:$API_PORT}"
  WEB_URL="${WEB_URL:-http://$SERVER_ADDR:$WEB_PORT}"
  umask 077

  # Vorhandene Dateien bleiben unangetastet (Passwörter, Schlüssel, Mailserver)
  if [[ ! -f "$DIR/db.env" ]]; then
    cat > "$DIR/db.env" <<EOF
MARIADB_RANDOM_ROOT_PASSWORD=true
MARIADB_DATABASE=verein
MARIADB_USER=verein
MARIADB_PASSWORD=$(secret 24)
EOF
  fi
  [[ -f "$DIR/public-api.key" ]] || secret 32 > "$DIR/public-api.key"

  if [[ ! -f "$DIR/api.env" ]]; then
    cat > "$DIR/api.env" <<EOF
APP_NAME=vereinfacht
APP_ENV=$(app_env_for "$API_URL")
APP_KEY=base64:$(openssl rand -base64 32)
APP_DEBUG=false
APP_URL=$API_URL
WEB_APPLICATION_URL=$WEB_URL
CLUB_ADMIN_LOGIN_PATH=/admin/login
PUBLIC_API_KEY=$(cat "$DIR/public-api.key")
LOG_CHANNEL=stack
LOG_LEVEL=warning
DB_CONNECTION=mysql
DB_HOST=database
DB_PORT=3306
DB_DATABASE=verein
DB_USERNAME=verein
DB_PASSWORD=$(sed -n 's/^MARIADB_PASSWORD=//p' "$DIR/db.env")
BROADCAST_DRIVER=log
CACHE_DRIVER=file
FILESYSTEM_DISK=local
FILAMENT_FILESYSTEM_DISK=local
QUEUE_CONNECTION=sync
SESSION_DRIVER=file
SESSION_LIFETIME=120
# E-Mail: "log" verschickt nichts. Einrichten mit: vereinfacht mail
MAIL_MAILER=log
MAIL_HOST=smtp.example.org
MAIL_PORT=587
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS=noreply@example.org
MAIL_FROM_NAME=vereinfacht
EOF
  fi

  if [[ ! -f "$DIR/web.env" ]]; then
    cat > "$DIR/web.env" <<EOF
WEB_APPLICATION_URL=$WEB_URL
WEBSITE_URL=https://vereinfacht.digital
API_DOMAIN=http://api
API_PATH=/api/v1
PUBLIC_API_KEY=$(cat "$DIR/public-api.key")
NEXTAUTH_SECRET=$(secret 32)
NEXTAUTH_URL=$WEB_URL
ADMIN_LOGIN_PATHNAME=/admin/auth/login
SUPPORT_EMAIL_ADDRESS=$ADMIN_EMAIL
EOF
  fi

  grep -q '^TOOLS_DATA_KEY=' "$DIR/web.env" || set_env "$DIR/web.env" TOOLS_DATA_KEY "$(secret 32)"

  # Austausch mit dem Sicherungsdienst: Aufträge schreibt nur die Web-Anwendung (Benutzer 1001)
  mkdir -p "$DIR/steuerung/auftrag" "$DIR/steuerung/status"
  chown 1001 "$DIR/steuerung/auftrag"; chmod 700 "$DIR/steuerung/auftrag"
  chmod 755 "$DIR/steuerung" "$DIR/steuerung/status"

  cat > "$DIR/docker-compose.yml" <<EOF
name: vereinfacht
services:
  database:
    image: mariadb:11.8
    restart: unless-stopped
    env_file: ./db.env
    volumes:
      - mariadb:/var/lib/mysql
    healthcheck:
      test: ["CMD", "healthcheck.sh", "--connect", "--innodb_initialized"]
      interval: 5s
      timeout: 5s
      retries: 60

  api:
    image: vereinfacht-api:local
    build:
      context: ./src
      dockerfile: ./docker/api/api.Dockerfile
    restart: unless-stopped
    env_file: ./api.env
    depends_on:
      database:
        condition: service_healthy
    # Original-Start (Caches, Migrationen), danach Dateirechte korrigieren
    entrypoint:
      - bash
      - -c
      - >-
        bash /var/www/docker/entrypoint.sh true &&
        chown -R verein:verein /var/www/html/storage /var/www/html/bootstrap/cache &&
        exec bash /var/www/docker/startup.sh
    volumes:
      - api_storage:/var/www/html/storage
    ports:
      - "$API_PORT:80"

  web_application:
    image: vereinfacht-web:local
    build:
      context: ./src
      dockerfile: ./docker/web_application/web_application.Dockerfile
    restart: unless-stopped
    env_file: ./web.env
    environment:
      TOOLS_DATA_DIR: /data
    volumes:
      - tools_data:/data
      - ./steuerung/auftrag:/steuerung/auftrag
      - ./steuerung/status:/steuerung/status:ro
    depends_on:
      - api
    ports:
      - "$WEB_PORT:3000"

volumes:
  mariadb:
  api_storage:
  tools_data:
EOF
  umask 022
}

wait_http() { # wait_http NAME DIENST URL
  info "Warte auf $1 ..."
  local i
  for i in $(seq 1 100); do
    if curl -fsS -m 10 -o /dev/null "$3" 2>/dev/null; then ok "$1 antwortet."; return 0; fi
    sleep 3
  done
  dc logs --tail 60 "$2" >&2
  die "$1 antwortet nicht (Protokoll siehe oben)."
}

start() {
  if [[ "$IBAN_ACTIVE" == 1 ]]; then touch "$DIR/.iban-verschluesselt"; fi # vor dem Umstellen der Datenbank
  dc up -d
  wait_http "Admin-Panel" api "http://127.0.0.1:$API_PORT/admin/login"
  wait_http "Web-Anwendung" web_application "http://127.0.0.1:$WEB_PORT/admin/auth/login"
}

first_setup() {
  [[ -f "$DIR/.eingerichtet" ]] && return 0
  local users pw
  users=$(artisan tinker --execute='echo "ANZAHL=".App\Models\User::withoutGlobalScopes()->count();' | sed -n 's/.*ANZAHL=\([0-9]*\).*/\1/p')
  [[ -n "$users" ]] || die "Die Datenbank ist nicht lesbar."
  if [[ "$users" == 0 ]]; then
    info "Richte die Datenbank ein ..."
    if [[ "${DEMO_DATA,,}" == y* || "${DEMO_DATA,,}" == j* ]]; then
      artisan db:seed --class=FakeDatabaseSeeder --force
    else
      artisan db:seed --force
    fi
  fi

  # Das Projekt legt den Super-Admin mit dem Passwort "password" an: ersetzen.
  # Ohne Verein zeigt das Admin-Panel nur eine 404-Seite und die Web-Anwendung
  # lehnt den Login ab. Deshalb gleich den ersten Verein anlegen und zuordnen.
  info "Richte Admin-Zugang und ersten Verein ein ..."
  pw=$(secret 8)
  dc exec -T -u verein -e A_MAIL="$ADMIN_EMAIL" -e A_PW="$pw" -e A_CLUB="$CLUB_NAME" api php artisan tinker --execute='
    $u = App\Models\User::withoutGlobalScopes()->where("is_super_admin", true)->orderBy("id")->firstOrFail();
    $u->forceFill(["name" => "Administrator", "preferred_locale" => "de", "email" => getenv("A_MAIL"),
      "password" => Illuminate\Support\Facades\Hash::make(getenv("A_PW"))])->save();
    $c = App\Models\Club::orderBy("id")->first();
    if (!$c) {
      $c = App\Models\Club::create(["title" => getenv("A_CLUB"), "extended_title" => getenv("A_CLUB"),
        "email" => getenv("A_MAIL"), "address" => "Bitte ergänzen", "zip_code" => "00000", "city" => "Bitte ergänzen",
        "country" => "Deutschland", "preferred_locale" => "de", "primary_color" => "#2563eb",
        "membership_start_cycle_type" => "monthly", "allow_voluntary_contribution" => false]);
      $c->paymentPeriods()->sync(App\Models\PaymentPeriod::pluck("id"));
    }
    setPermissionsTeamId($c);
    $u->assignRole("club admin");
    echo "ADMIN_GESETZT";' | grep -q ADMIN_GESETZT || die "Der Super-Admin konnte nicht angelegt werden."

  ( umask 077
    { echo "Admin-Panel:    $API_URL"
      echo "  E-Mail:       $ADMIN_EMAIL"
      echo "  Passwort:     $pw"
      echo "Web-Anwendung:  $WEB_URL"
      if [[ "${DEMO_DATA,,}" == y* || "${DEMO_DATA,,}" == j* ]]; then
        echo "  Demo-Login:   club-admin-1@example.org / password"
      fi
    } > "$CRED" )
  touch "$DIR/.eingerichtet"
}

make_pieces() { # make_pieces ORDNER ZUSATZ: alle Daten in einzelne Dateien sichern
  local out="$1" x="$2"
  # shellcheck disable=SC2016
  dc exec -T database sh -c 'exec mariadb-dump -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" --single-transaction "$MARIADB_DATABASE"' </dev/null | gzip > "$out/db$x.sql.gz"
  dc exec -T api tar -C /var/www/html -czf - storage/app </dev/null > "$out/dateien$x.tar.gz"
  tar -C "$DIR" -czf "$out/config$x.tar.gz" db.env api.env web.env public-api.key docker-compose.yml
  if dc exec -T web_application test -d /data </dev/null 2>/dev/null; then
    dc exec -T web_application tar -C /data -czf - . </dev/null > "$out/werkzeuge$x.tar.gz"
  fi
  if [[ -f "$DIR/$BANK_YML" ]]; then
    # Hibiscus kurz anhalten, damit seine Datenbank vollständig gesichert wird
    tar -C "$DIR" -czf "$out/bankconfig$x.tar.gz" hibiscus.env hibiscus.pw "$BANK_YML"
    dc stop hibiscus >/dev/null 2>&1
    dc run --rm --no-deps -T --entrypoint tar hibiscus -C /daten -czf - . </dev/null > "$out/bankdaten$x.tar.gz" || { warn "Hibiscus konnte nicht gesichert werden."; rm -f "$out/bankdaten$x.tar.gz"; }
    dc start hibiscus >/dev/null 2>&1
  fi
}

backup() {
  local out="$DIR/backups" p
  mkdir -p "$out"; chmod 700 "$out"
  info "Sichere Datenbank, Dateien und Konfiguration ..."
  make_pieces "$out" "-$(TZ=Europe/Berlin date +%Y%m%d-%H%M%S)"
  for p in db dateien config werkzeuge bankconfig bankdaten; do
    find "$out" -maxdepth 1 -name "$p-*" | sort -r | tail -n +15 | xargs -r rm -f
  done
  # Liste in der Web-Anwendung auffrischen
  if declare -F status_set >/dev/null && command -v jq >/dev/null; then status_set '.' || true; fi
  ok "Backup liegt in $out"
}

# Bankanbindung: Hibiscus läuft in einem eigenen Netz ohne offenen Port.
# Nur die Web-Anwendung erreicht ihn, Datenbank und Admin-Panel nicht.
write_bank_config() {
  local club clubs
  umask 077
  if [[ ! -f "$DIR/hibiscus.env" ]]; then
    clubs=$(dc exec -T database sh -c 'exec mariadb -N -B -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" "$MARIADB_DATABASE" -e "SELECT id, title FROM clubs ORDER BY id"' </dev/null)
    club=$(awk 'NR==1 {print $1}' <<<"$clubs")
    if [[ $(wc -l <<<"$clubs") -gt 1 ]]; then
      echo "Zu welchem Verein gehört das Bankkonto?"; echo "$clubs" | sed 's/^/  /'
      read -rp "Nummer [$club]: " REPLY; club=${REPLY:-$club}
      grep -qE "^$club[[:space:]]" <<<"$clubs" || die "Diesen Verein gibt es nicht."
    fi
    [[ "$club" =~ ^[0-9]+$ ]] || die "Kein Verein gefunden."
    [[ -s "$DIR/hibiscus.pw" ]] || secret 24 | tr -d '\n' > "$DIR/hibiscus.pw"
    cat > "$DIR/hibiscus.env" <<EOF
HIBISCUS_URL=http://hibiscus:8080
HIBISCUS_PASSWORD=$(cat "$DIR/hibiscus.pw")
HIBISCUS_TAN_SECRET=$(secret 24)
HIBISCUS_CLUB_ID=$club
EOF
  fi
  chown 1500 "$DIR/hibiscus.pw"; chmod 400 "$DIR/hibiscus.pw"
  cat > "$DIR/$BANK_YML" <<EOF
services:
  hibiscus:
    image: vereinfacht-hibiscus:local
    build:
      context: ./addon/hibiscus/image
    restart: unless-stopped
    environment:
      TZ: Europe/Berlin
      HIBISCUS_PASSWORT_DATEI: /run/hibiscus.pw
    volumes:
      - hibiscus:/daten
      - ./hibiscus.pw:/run/hibiscus.pw:ro
    networks: [bank]
    security_opt: ["no-new-privileges:true"]
    cap_drop: [ALL]
    mem_limit: 1g

  web_application:
    env_file: [./web.env, ./hibiscus.env]
    volumes:
      - ./addon/hibiscus/bank-einrichten.mjs:/bank-einrichten.mjs:ro
    networks: [default, bank]

networks:
  bank:

volumes:
  hibiscus:
EOF
  umask 022
}

wait_bank() {
  local i
  info "Warte auf Hibiscus ..."
  for i in $(seq 1 60); do
    if dc exec -T web_application node -e "fetch(process.env.HIBISCUS_URL+'/webadmin/rest/hibiscus/konto/list',{headers:{Authorization:'Basic '+Buffer.from('admin:'+process.env.HIBISCUS_PASSWORD).toString('base64')}}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" </dev/null; then
      ok "Hibiscus läuft."; return
    fi
    sleep 2
  done
  dc logs --tail 20 hibiscus
  die "Hibiscus ist nicht gestartet."
}

bank() {
  [[ -f "$DIR/.eingerichtet" ]] || die "vereinfacht ist noch nicht fertig installiert."
  [[ -f "$DIR/addon/hibiscus/image/Dockerfile" ]] || die "Bitte zuerst das aktuelle vereinfacht-proxmox.sh mit 'update' ausführen."
  if [[ "${1:-}" == aus ]]; then
    [[ -f "$DIR/$BANK_YML" ]] || die "Die Bankanbindung ist nicht aktiv."
    dc rm -sf hibiscus; rm -f "$DIR/$BANK_YML"; dc up -d
    ok "Bankanbindung ausgeschaltet. Der gespeicherte Zugang bleibt verschlüsselt erhalten; 'vereinfacht bank' schaltet sie wieder ein."
    return
  fi
  if [[ ! -f "$DIR/$BANK_YML" ]]; then
    write_bank_config
    info "Baue Hibiscus aus dem Quellcode (einige Minuten) ..."
    dc build hibiscus || { rm -f "$DIR/$BANK_YML"; die "Hibiscus konnte nicht gebaut werden (Meldung siehe oben)."; }
  fi
  dc up -d
  wait_http "Web-Anwendung" web_application "http://127.0.0.1:$WEB_PORT/admin/auth/login"
  wait_bank
  if [[ -t 0 ]]; then dc exec web_application node /bank-einrichten.mjs; else dc exec -T web_application node /bank-einrichten.mjs; fi
}

# Werte mit Sonderzeichen ($, #, Leerzeichen ...) unverändert in eine env-Datei schreiben
env_quote() { local v="${1//\\/\\\\}"; v="${v//\"/\\\"}"; printf '"%s"' "${v//\$/\\\$}"; }

# E-Mail-Versand: erst testen, dann speichern. Angaben kommen über die
# Standardeingabe, damit das Passwort nicht in der Prozessliste steht.
send_test_mail() { # HOST PORT NUTZER PASSWORT ABSENDER NAME EMPFÄNGER
  # shellcheck disable=SC2016
  printf '%s\n' "$@" | dc exec -T -u verein api php -r '
    require "/var/www/html/vendor/autoload.php";
    [$host, $port, $user, $pass, $from, $name, $to] = array_map(fn ($l) => rtrim($l, "\n"), file("php://stdin"));
    try {
        $t = new Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport($host, (int) $port, $port == 465 ? true : null);
        $t->getStream()->setTimeout(15);
        if ($user !== "") { $t->setUsername($user)->setPassword($pass)->setRequireTls(true); }
        $t->send((new Symfony\Component\Mime\Email())->from(new Symfony\Component\Mime\Address($from, $name))->to($to)
            ->subject("Test von vereinfacht")->text("Der E-Mail-Versand von vereinfacht funktioniert.\n"));
        echo "GESENDET\n";
    } catch (Throwable $e) {
        $m = $e->getMessage();
        if (preg_match_all("/with message \"([^\"]+)\"/", $m, $x)) { $m = end($x[1]); }
        echo mb_substr(trim(preg_replace("/\s+/", " ", $m)), 0, 300), "\n";
    }' || echo "Der API-Container antwortet nicht. Läuft vereinfacht? (vereinfacht status)"
}

setup_mail() {
  local from="" host="" port="" user="" pass="" name="$CLUB_NAME" to="$ADMIN_EMAIL" hint="" result v dhost dport
  [[ -f "$DIR/.eingerichtet" ]] || die "vereinfacht ist noch nicht fertig installiert."
  if [[ "${1:-}" == aus ]]; then
    set_env "$DIR/api.env" MAIL_MAILER log
    start; ok "E-Mail-Versand ist ausgeschaltet. 'vereinfacht mail' richtet ihn wieder ein."
    return
  fi
  [[ -z "${1:-}" ]] || die "Aufruf: vereinfacht mail   oder: vereinfacht mail aus"

  echo; echo "E-Mail-Versand einrichten. Du brauchst die Zugangsdaten des Postfachs, über das"
  echo "der Verein E-Mails verschickt. Gespeichert wird erst, wenn der Test klappt."; echo
  while true; do
    while true; do
      read -rp "E-Mail-Adresse des Vereins (Absender)${from:+ [$from]}: " v || die "Abgebrochen, nichts geändert."
      v="${v:-$from}"
      if [[ "$v" =~ ^[^[:space:]@\<\>\",]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]]; then
        [[ "$v" == "$from" ]] || { host=""; port=""; user=""; }
        from="$v"; break
      fi
      echo "  Das ist keine gültige E-Mail-Adresse."
    done
    hint=""; dport=587
    case "${from##*@}" in
      gmx.*)                      dhost=mail.gmx.net;           hint="Bei GMX muss in den Einstellungen des Postfachs der Zugriff über POP3/IMAP erlaubt sein. Mit Zwei-Faktor-Anmeldung brauchst du ein anwendungsspezifisches Passwort." ;;
      web.de)                     dhost=smtp.web.de;            hint="Bei WEB.DE muss in den Einstellungen des Postfachs der Zugriff über POP3/IMAP erlaubt sein. Mit Zwei-Faktor-Anmeldung brauchst du ein anwendungsspezifisches Passwort." ;;
      gmail.com|googlemail.com)   dhost=smtp.gmail.com;         hint="Bei Gmail brauchst du ein App-Passwort (Google-Konto, Sicherheit). Das normale Passwort geht nicht." ;;
      t-online.de|magenta.de)     dhost=securesmtp.t-online.de; hint="Bei der Telekom brauchst du das eigene Passwort für E-Mail-Programme, nicht das Login-Passwort." ;;
      posteo.*)                   dhost=posteo.de ;;
      mailbox.org)                dhost=smtp.mailbox.org ;;
      freenet.de)                 dhost=mx.freenet.de ;;
      outlook.*|hotmail.*|live.*) dhost=smtp-mail.outlook.com;  hint="Microsoft lässt bei Outlook.com und Hotmail keine Anmeldung nur mit Passwort mehr zu. Das wird voraussichtlich nicht klappen, nimm besser ein anderes Postfach." ;;
      *)                          dhost="smtp.${from##*@}"
                                  echo "  Den Servernamen (Postausgang/SMTP) nennt dir dein Anbieter, z. B. smtp.ionos.de oder smtp.strato.de." ;;
    esac
    [[ -z "$hint" ]] || echo "  $hint"
    dhost="${host:-$dhost}"; dport="${port:-$dport}"
    while true; do
      read -rp "Mailserver (SMTP) [$dhost]: " v || die "Abgebrochen, nichts geändert."
      host="${v:-$dhost}"; [[ "$host" =~ ^[A-Za-z0-9.-]+$ ]] && break
      echo "  Bitte nur den Servernamen eingeben, ohne https:// und ohne Port."
    done
    while true; do
      read -rp "Port (587 oder 465) [$dport]: " v || die "Abgebrochen, nichts geändert."
      port="${v:-$dport}"; [[ "$port" =~ ^[0-9]{1,5}$ ]] && break
      echo "  Bitte eine Zahl eingeben."
    done
    read -rp "Benutzername [${user:-$from}]: " v || die "Abgebrochen, nichts geändert."
    user="${v:-${user:-$from}}"
    pass=""
    while [[ -z "$pass" ]]; do
      IFS= read -rsp "Passwort (wird nicht angezeigt): " pass || die "Abgebrochen, nichts geändert."
      echo
    done
    [[ "$host" != smtp.gmail.com ]] || pass="${pass// /}" # Google zeigt App-Passwörter mit Leerzeichen an
    read -rp "Name des Absenders [$name]: " v || die "Abgebrochen, nichts geändert."
    name="${v:-$name}"
    read -rp "Test-E-Mail senden an [$to]: " v || die "Abgebrochen, nichts geändert."
    to="${v:-$to}"

    echo; info "Sende Test-E-Mail ..."
    result=$(send_test_mail "$host" "$port" "$user" "$pass" "$from" "$name" "$to")
    [[ "$result" == GESENDET ]] && break

    echo; printf '\033[1;31mDas hat nicht geklappt:\033[0m %s\n' "$result"
    case "$result" in
      *authenticat*|*535*|*534*) echo "  Benutzername oder Passwort stimmt nicht.${hint:+ $hint}" ;;
      *TLS*|*tls*|*SSL*|*certificate*) echo "  Es kam keine sichere Verbindung zustande. Prüfe Servername und Port; es wurde kein Passwort unverschlüsselt gesendet." ;;
      *"could not be established"*|*"imed out"*) echo "  Der Server ist nicht erreichbar. Prüfe Servername und Port (587 oder 465)." ;;
      *550*|*553*|*554*) echo "  Der Mailserver hat Absender oder Empfänger abgelehnt. Die Absenderadresse muss zum Postfach gehören." ;;
    esac
    read -rp "Noch einmal versuchen? (ja/nein) [ja]: " v || v=nein
    [[ ! "$v" =~ ^[Nn] ]] || die "Abgebrochen, nichts geändert."
    echo
  done

  ok "Der Mailserver hat die Test-E-Mail angenommen."
  set_env "$DIR/api.env" MAIL_MAILER smtp
  set_env "$DIR/api.env" MAIL_HOST "$host"
  set_env "$DIR/api.env" MAIL_PORT "$port"
  set_env "$DIR/api.env" MAIL_USERNAME "$(env_quote "$user")"
  set_env "$DIR/api.env" MAIL_PASSWORD "$(env_quote "$pass")"
  set_env "$DIR/api.env" MAIL_FROM_ADDRESS "$(env_quote "$from")"
  set_env "$DIR/api.env" MAIL_FROM_NAME "$(env_quote "$name")"
  chmod 600 "$DIR/api.env"
  start
  echo; ok "E-Mail-Versand ist eingerichtet."
  echo "  Sieh im Postfach von $to nach, ob die Test-E-Mail angekommen ist (auch im Spam-Ordner)."
}

# Backup & Wiederherstellung (gehört zu den Werkzeugen)
# shellcheck disable=SC1091
[[ -f "$DIR/addon/sicherung.sh" ]] && . "$DIR/addon/sicherung.sh"
need_backup() { declare -F job_backup >/dev/null || die "Bitte zuerst das aktuelle vereinfacht-proxmox.sh mit 'update' ausführen."; }

# Nie zwei Vorgänge gleichzeitig, z. B. geplante Sicherung während eines Updates
lock() {
  mkdir -p "$DIR"; exec 9>"$DIR/.sperre"
  flock -n 9 && return 0
  [[ "${1:-}" != sofort ]] || exit "${2:-0}"
  info "Es läuft gerade ein anderer Vorgang (z. B. eine Sicherung). Bitte warten ..."; flock 9
}

case "${1:-}" in
  agent)      need_backup; agent; exit ;;
  agent-tick) need_backup; lock sofort; agent_tick; exit ;;
  _save)      save_config; exit ;;
  _backup)    job_backup; exit ;;
  _remind)    lock sofort 75; artisan tools:remind; exit ;;
  _list)      net_refresh || die "$(smb_reason)"; ok "Netzlaufwerk eingelesen."; exit ;;
  _restore)   job_restore "$2" "$3"; exit ;;
  _check)     job_check; exit ;;
  _check-daily) lock sofort 75; job_check; exit ;;
  _update)    job_update "$2"; exit ;;
  _update-run) update_run "$2"; exit ;;
  _apply)     job_apply "$2"; exit ;;
  install|update|backup|restore|bank|mail|url) lock ;;
esac

case "${1:-}" in
  restore) need_backup; restore_dialog ;;
  bank) bank "${2:-}" ;;
  mail) setup_mail "${2:-}" ;;
  install)
    mkdir -p "$DIR"
    install_docker; fetch_source; write_config; build; start; first_setup; check_iban
    if declare -F mark_version >/dev/null; then mark_version; fi
    if declare -F setup_agent >/dev/null; then setup_agent; fi
    docker image prune -f >/dev/null; docker builder prune -f --filter until=168h >/dev/null
    echo; ok "vereinfacht ist installiert."; echo; cat "$CRED" ;;
  update)
    [[ -f "$DIR/.eingerichtet" ]] || die "vereinfacht ist noch nicht fertig installiert."
    backup; fetch_source; write_config
    [[ -f "$DIR/$BANK_YML" ]] && write_bank_config
    build; start; check_iban
    if ! (check_database); then
      die "vereinfacht läuft jetzt mit unvollständiger Datenbank. Bitte nicht weiterarbeiten. Das Backup von vor dem Update liegt in $DIR/backups."
    fi
    if declare -F mark_version >/dev/null; then mark_version; status_set '.update = null' || true; fi
    if declare -F setup_agent >/dev/null; then setup_agent; fi
    docker image prune -f >/dev/null; docker builder prune -f --filter until=168h >/dev/null
    ok "Update abgeschlossen." ;;
  backup) backup ;;
  status) dc ps ;;
  logs)   dc logs --tail 200 -f ;;
  url)
    [[ "${2:-}" =~ ^https?:// && "${3:-}" =~ ^https?:// ]] || die "Aufruf: vereinfacht url https://admin.verein.de https://app.verein.de"
    set_env "$DIR/api.env" APP_URL "${2%/}"
    set_env "$DIR/api.env" APP_ENV "$(app_env_for "$2")"
    set_env "$DIR/api.env" WEB_APPLICATION_URL "${3%/}"
    set_env "$DIR/web.env" WEB_APPLICATION_URL "${3%/}"
    set_env "$DIR/web.env" NEXTAUTH_URL "${3%/}"
    start; ok "Neue Adressen sind aktiv." ;;
  *) echo "Aufruf: vereinfacht install|update|backup|restore|bank|mail|status|logs|url"; exit 1 ;;
esac
INNER
}

#@ADDON-ANFANG
# Zusatz "Werkzeuge" als gepacktes Archiv (tar.gz, base64).
# Lesbarer Quellcode: Ordner proxmox/integration/files
write_addon() {
base64 -d > "$1" <<'ADDON'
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
ADDON
}
#@ADDON-ENDE

# Programm und Zusatz in den Container kopieren
push_program() { # push_program CTID ORDNER
  pct push "$1" "$2/vereinfacht" /usr/local/bin/vereinfacht --perms 0755
  pct push "$1" "$2/addon.tar.gz" /opt/vereinfacht/addon.tar.gz
  pct exec "$1" -- mkdir -p /opt/vereinfacht/addon
  pct exec "$1" -- chmod 755 /opt/vereinfacht/addon
  pct exec "$1" -- tar -xzf /opt/vereinfacht/addon.tar.gz -C /opt/vereinfacht/addon --no-same-owner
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
  local id="$1" tmp
  [[ "$id" =~ ^[0-9]+$ ]] || die "Ungültige Container-ID: $id"
  has_vereinfacht "$id" || die "In Container $id ist kein fertig installiertes vereinfacht (oder er läuft nicht)."
  tmp=$(mktemp -d)
  # shellcheck disable=SC2064
  trap "rm -rf '$tmp'" EXIT
  write_inner_script "$tmp/vereinfacht"; write_addon "$tmp/addon.tar.gz"
  push_program "$id" "$tmp"
  pct exec "$id" -- /usr/local/bin/vereinfacht update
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

  ask STORAGE     "Speicher für den Container"                    "$(pvesm status --content rootdir | awk 'NR>1 && $3=="active" {print $1}' | { grep -x local-lvm || true; })"
  [[ -n "$STORAGE" ]] || STORAGE=$(pvesm status --content rootdir | awk 'NR>1 && $3=="active" && !f {print $1; f=1}')
  [[ -n "$STORAGE" ]] || die "Kein Speicher für Container gefunden (Inhaltstyp 'Container')."
  TPL_STORE="${TPL_STORE:-$(pvesm status --content vztmpl | awk 'NR>1 && $3=="active" && !f {print $1; f=1}')}"
  [[ -n "$TPL_STORE" ]] || die "Kein Speicher für Container-Templates gefunden (Inhaltstyp 'Container-Template')."
  ask DISK_GB     "Festplatte in GB"                              "25"
  ask RAM_MB      "Arbeitsspeicher in MB (mindestens 4096)"       "4096"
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
  write_inner_script "$tmp/vereinfacht"
  write_addon "$tmp/addon.tar.gz"
  local v
  SERVER_ADDR="$ip"
  for v in SERVER_ADDR CLUB_NAME ADMIN_EMAIL DEMO_DATA API_PORT WEB_PORT API_URL WEB_URL BRANCH; do
    if [[ -n "${!v:-}" ]]; then printf '%s=%q\n' "$v" "${!v}"; fi
  done > "$tmp/install.conf"
  pct exec "$CTID" -- mkdir -p /opt/vereinfacht
  pct push "$CTID" "$tmp/install.conf" /opt/vereinfacht/install.conf
  push_program "$CTID" "$tmp"

  info "Installiere vereinfacht im Container. Das kann eine Weile dauern ..."
  if ! pct exec "$CTID" -- /usr/local/bin/vereinfacht install; then
    echo
    die "Installation abgebrochen (Meldung siehe oben). Der Container bleibt bestehen. Fortsetzen mit: pct exec $CTID -- /usr/local/bin/vereinfacht install"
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
