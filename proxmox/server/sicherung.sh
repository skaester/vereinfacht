# shellcheck shell=bash
# Sichern und Wiederherstellen für vereinfacht. Wird von /usr/local/bin/vereinfacht
# eingebunden und läuft im Proxmox-Container, nicht in Docker.
#
# Die Web-Anwendung legt nur Aufträge in steuerung/auftrag ab und liest
# steuerung/status. Alles andere macht der Dienst "vereinfacht-sicherung" (agent).
BK="$DIR/backups"; CTL="$DIR/steuerung"; BKCONF="$DIR/sicherung.enc"; BKKEY="$DIR/sicherung.key"; NEXTFILE="$DIR/.sicherung-naechste"
BKLOG="$DIR/sicherung.log"; REQUEST="$CTL/auftrag/auftrag.json"; STATUS="$CTL/status/status.json"
SET_RE='^set-[0-9]{8}-[0-9]{6}$'; FILE_RE='^vereinfacht-[0-9a-f]{6}-[0-9]{8}-[0-9]{6}\.tar\.gpg$'
KEEP_LOCAL=5; export BKTZ=Europe/Berlin

# ---------- Einrichten ----------
setup_agent() { # setup_agent [ohne-neustart]
  local p missing=()
  for p in jq:jq gpg:gnupg smbclient:smbclient; do command -v "${p%%:*}" >/dev/null || missing+=("${p##*:}"); done
  [[ -e /usr/share/zoneinfo/$BKTZ ]] || missing+=(tzdata)
  if [[ ${#missing[@]} -gt 0 ]]; then
    apt-get update -qq && apt-get install -y -qq --no-install-recommends "${missing[@]}" >/dev/null || { warn "Backup-Programme konnten nicht installiert werden: ${missing[*]}"; return 0; }
  fi
  status_set '.' >/dev/null
  cat > /etc/systemd/system/vereinfacht-sicherung.service <<EOF
[Unit]
Description=Sicherung und Wiederherstellung von vereinfacht
After=docker.service

[Service]
ExecStart=/usr/local/bin/vereinfacht agent
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
  if [[ "${1:-}" == ohne-neustart ]]; then systemctl daemon-reload 2>/dev/null || true; return 0; fi
  if systemctl daemon-reload 2>/dev/null && systemctl enable vereinfacht-sicherung >/dev/null 2>&1 && systemctl restart vereinfacht-sicherung; then
    ok "Dienst für Backup & Wiederherstellung läuft."
  else
    warn "Der Dienst für Backup & Wiederherstellung konnte nicht gestartet werden."
  fi
}

# ---------- Status für die Oberfläche (ohne Passwörter) ----------
# Einstellungen samt Passwörtern liegen verschlüsselt auf der Platte. Der Schlüssel liegt
# daneben (nur root), sonst könnte nachts niemand sichern. Er kommt in keine Sicherung.
conf_read() { [[ -f "$BKCONF" ]] && openssl enc -d -aes-256-cbc -pbkdf2 -kfile "$BKKEY" -in "$BKCONF" || true; }
conf_write() { # liest JSON von stdin
  [[ -s "$BKKEY" ]] || (umask 077; secret 32 > "$BKKEY")
  (umask 077; openssl enc -aes-256-cbc -pbkdf2 -salt -kfile "$BKKEY" -out "$BKCONF.neu") && mv "$BKCONF.neu" "$BKCONF"
}
conf() { conf_read | jq -r "$1 // empty"; }

local_list() {
  local f n
  for f in "$BK"/vereinfacht-*.tar.gpg "$BK"/db-*.sql.gz; do
    [[ -f "$f" ]] || continue
    n=$(basename "$f")
    if [[ "$n" == db-* ]]; then
      n=${n#db-}; n="set-${n%.sql.gz}"; [[ "$n" =~ $SET_RE && -f "$BK/config-${n#set-}.tar.gz" ]] || continue
      echo "$n $(cat "$BK"/*-"${n#set-}".* | wc -c)"
    elif [[ "$n" =~ $FILE_RE ]]; then echo "$n $(stat -c %s "$f")"; fi
  done | jq -Rn '[inputs | split(" ") | {id: .[0], size: (.[1] | tonumber)}] | sort_by(.id | capture("(?<t>[0-9]{8}-[0-9]{6})").t) | reverse'
}

status_set() { # status_set JQ-AUSDRUCK [jq-Argumente]
  local expr="$1" tmp old='{}' pub='null' next ver; shift
  mkdir -p "$CTL/status"; tmp=$(mktemp "$CTL/status/.neu.XXXXXX")
  [[ -s "$STATUS" ]] && jq -e . "$STATUS" >/dev/null 2>&1 && old=$(cat "$STATUS")
  [[ -f "$BKCONF" ]] && pub=$(conf_read | jq 'del(.password, .oldPasswords, .net.password)')
  [[ -n "$pub" ]] || pub=null
  next=$(cat "$NEXTFILE" 2>/dev/null || true)
  ver="$(version) $(git -C "$SRC" log -1 --format=%cs)"
  jq --arg ver "$ver" --argjson conf "$pub" --argjson loc "$(local_list)" --arg next "$next" "$@" \
    '.config = $conf | .local = $loc | .next = ($next | tonumber? // null) | .version = ($ver | split(" ") | {name: .[0], date: .[1]}) | '"$expr" <<<"$old" > "$tmp"
  chmod 644 "$tmp"; mv "$tmp" "$STATUS"
}
step() { info "$1"; status_set '.step = $s' --arg s "$1"; }

# ---------- Zeitplan ----------
next_run() { # nächster Termin nach JETZT als Unix-Zeit, leer ohne Zeitplan
  local now="$1" today i d t e freq days dom
  [[ "$(conf .enabled)" == true ]] || return 0
  freq=$(conf .freq); days=$(conf '.days | join("")'); dom=$(conf .dom); t=$(conf .time)
  today=$(TZ=$BKTZ date -d "@$now" +%F)
  for i in $(seq 0 62); do
    d=$(date -u -d "$today +$i day" +%F)
    case "$freq" in
      weekly)  [[ "$days" == *$(date -u -d "$d" +%u)* ]] || continue ;;
      monthly) if [[ "$dom" == last ]]; then [[ $(date -u -d "$d +1 day" +%d) == 01 ]] || continue
               else [[ $(date -u -d "$d" +%-d) == "$dom" ]] || continue; fi ;;
    esac
    # Bei der Umstellung auf Sommerzeit gibt es eine Stunde nicht: dann eine später
    e=$(TZ=$BKTZ date -d "$d $t" +%s 2>/dev/null) || e=$(TZ=$BKTZ date -d "$d 0$((10#${t%:*} + 1)):${t#*:}" +%s)
    if (( e > now )); then echo "$e"; return 0; fi
  done
}
plan_next() { next_run "$(date +%s)" > "$NEXTFILE"; }

# ---------- Verschlüsseln ----------
crypt() { # crypt PASSWORT gpg-Argumente; liest stdin, schreibt stdout
  local home rc=0 pw="$1"; shift
  home=$(mktemp -d /tmp/vgpg.XXXXXX)
  gpg --homedir "$home" --batch --quiet --no-tty --pinentry-mode loopback --passphrase-fd 3 "$@" 3<<<"$pw" 9>&- || rc=$?
  gpgconf --homedir "$home" --kill all >/dev/null 2>&1 9>&- || true
  rm -rf "$home"; return $rc
}
encrypt() { crypt "$1" --symmetric --cipher-algo AES256 --s2k-digest-algo SHA512 --compress-algo none -o -; }
decrypt() { crypt "$1" --decrypt; }

# ---------- Netzlaufwerk (SMB, ohne Einbinden: das darf ein unprivilegierter LXC nicht) ----------
SMB_OUT=""
smb() { # smb BEFEHLE; Ausgabe in SMB_OUT
  local auth rc=0
  auth=$(mktemp /tmp/vsmb.XXXXXX)
  conf_read | jq -r '.net | (.user | split("\\")) as $u | "username = \($u[-1])", (if ($u | length) > 1 then "domain = \($u[0])" else empty end), "password = \(.password)"' > "$auth"
  SMB_OUT=$(timeout 7200 smbclient "//$(conf .net.host)/$(conf .net.share)" -A "$auth" -t 120 -c "$1" 2>&1 </dev/null) || rc=$?
  rm -f "$auth"; return $rc
}
smb_reason() {
  case "$SMB_OUT" in
    *LOGON_FAILURE*|*ACCOUNT_*|*WRONG_PASSWORD*) echo "Benutzername oder Passwort des Netzlaufwerks stimmt nicht." ;;
    *BAD_NETWORK_NAME*)         echo "Diese Freigabe gibt es auf dem Server nicht." ;;
    *ACCESS_DENIED*|*MEDIA_WRITE_PROTECTED*) echo "Dieser Benutzer darf dort nicht schreiben." ;;
    *HOST_UNREACHABLE*|*IO_TIMEOUT*|*CONNECTION_*|*NOT_FOUND*|*NETWORK_UNREACHABLE*|*UNSUCCESSFUL*|"") echo "Das Netzlaufwerk ist nicht erreichbar. Ist es eingeschaltet, stimmen Adresse und Ordner?" ;;
    *DISK_FULL*)                echo "Das Netzlaufwerk ist voll." ;;
    *) echo "Meldung des Netzlaufwerks: $(tail -n 1 <<<"$SMB_OUT" | cut -c1-200)" ;;
  esac
}
# Pfade immer vollständig angeben: So kann kein Befehl im falschen Ordner landen
npath() { local f; f=$(conf .net.folder); printf '%s' "${f:+${f//\//\\}\\}$1"; }
net_on() { [[ "$(conf .net.on)" == true ]]; }
net_mkdir() {
  local part path=""
  while IFS= read -r part; do
    [[ -n "$part" ]] || continue
    path="${path:+$path\\}$part"; smb "mkdir \"$path\"" || true
  done < <(conf .net.folder | tr '/' '\n')
}
net_files() { # Zeilen: NAME GRÖSSE
  # Ein leerer Ordner meldet NO_SUCH_FILE, das ist kein Fehler
  smb "ls \"$(npath 'vereinfacht-*')\"" || [[ "$SMB_OUT" == *NO_SUCH_FILE* ]] || return 1
  awk '$1 ~ /^vereinfacht-[0-9a-f]+-[0-9]+-[0-9]+\.tar\.gpg$/ && $3 ~ /^[0-9]+$/ { print $1, $3 }' <<<"$SMB_OUT" | sort -r
}
net_refresh() {
  local files
  net_on || { status_set '.net = null'; return 0; }
  if smb "ls \"$(npath 'vereinfacht-*')\"" || [[ "$SMB_OUT" == *NO_SUCH_FILE* ]]; then
    files=$(net_files)
    status_set '.net = {time: now, files: [$f | split("\n")[] | select(. != "") | split(" ") | {id: .[0], size: (.[1] | tonumber)}] | sort_by(.id | capture("(?<t>[0-9]{8}-[0-9]{6})").t) | reverse}' --arg f "$files"
  else
    status_set '.net = {time: now, files: (.net.files // []), error: $e}' --arg e "$(smb_reason)"; return 1
  fi
}
net_test() {
  local t; t=$(mktemp /tmp/vtest.XXXXXX); echo "Test von vereinfacht" > "$t"
  net_mkdir
  smb "put \"$t\" \"$(npath vereinfacht-test.txt)\"" && [[ "$SMB_OUT" != *NT_STATUS_* ]] && smb "del \"$(npath vereinfacht-test.txt)\"" && [[ "$SMB_OUT" != *NT_STATUS_* ]] || { rm -f "$t"; return 1; }
  rm -f "$t"
}

# ---------- Sichern ----------
check_pieces() { # check_pieces ORDNER: Sind alle Teile vollständig und lesbar?
  local f
  for f in db.sql.gz dateien.tar.gz config.tar.gz; do [[ -s "$1/$f" ]] || die "In der Sicherung fehlt $f."; done
  for f in "$1"/*.gz; do gzip -t "$f" 2>/dev/null || die "Die Sicherung ist beschädigt ($(basename "$f"))."; done
  zcat "$1/db.sql.gz" | tail -c 300 | grep -q 'Dump completed' || die "Die Datenbank wurde nicht vollständig gesichert."
}

job_backup() {
  local ts name tmp pw f size keep files n=0 own
  pw=$(conf .password); [[ -n "$pw" ]] || die "Es ist noch kein Backup-Passwort festgelegt."
  own=$(conf .id); ts=$(TZ=Europe/Berlin date +%Y%m%d-%H%M%S); name="vereinfacht-$own-$ts.tar.gpg"
  mkdir -p "$BK"; chmod 700 "$BK"; umask 077
  rm -rf "$BK"/.neu.*; tmp=$(mktemp -d "$BK/.neu.XXXXXX"); trap "rm -rf '$tmp'" EXIT
  step "Datenbank, Dateien und Einstellungen werden gesichert ..."
  mkdir "$tmp/t"; make_pieces "$tmp/t" ""
  check_pieces "$tmp/t"
  jq -n --arg c "$(git -C "$SRC" log -1 --format=%h)" --argjson t "$(git -C "$SRC" log -1 --format=%ct)" '{version: 1, created: (now | floor), commit: $c, commitTime: $t}' > "$tmp/t/info.json"
  step "Sicherung wird verschlüsselt und geprüft ..."
  tar -C "$tmp/t" -cf - . | encrypt "$pw" > "$tmp/$name"
  decrypt "$pw" < "$tmp/$name" | tar -tf - | grep 'db.sql.gz' >/dev/null || die "Die Sicherung ließ sich nicht wieder öffnen."
  mv "$tmp/$name" "$BK/$name"
  find "$BK" -maxdepth 1 -name "vereinfacht-$own-*.tar.gpg" | sort -r | tail -n +$((KEEP_LOCAL + 1)) | xargs -r -d '\n' rm -f

  net_on || { ok "Sicherung liegt auf dem Server."; return 0; }
  step "Sicherung wird auf das Netzlaufwerk kopiert ..."
  size=$(stat -c %s "$BK/$name")
  for f in 1 2 3; do
    net_mkdir
    if smb "put \"$BK/$name\" \"$(npath "$name.teil")\"" && smb "rename \"$(npath "$name.teil")\" \"$(npath "$name")\"" \
      && files=$(net_files) && grep -qx "$name $size" <<<"$files"; then n=1; break; fi
    [[ "$SMB_OUT" == *LOGON_FAILURE* ]] && break # nicht mehrfach, sonst sperren manche Geräte
    [[ $f == 3 ]] || sleep "${BK_RETRY:-30}"
  done
  [[ $n == 1 ]] || die "Die Sicherung liegt nur auf dem Server, nicht auf dem Netzlaufwerk. $(smb_reason)"
  # Nur eigene alte Sicherungen löschen, nie die anderer Installationen
  keep=$(conf .keep)
  { grep "^vereinfacht-$own-" <<<"$files" || true; } | sort -r | tail -n +$((keep + 1)) | while read -r f _; do smb "del \"$(npath "$f")\"" || true; done
  net_refresh || true
  ok "Sicherung liegt auf dem Netzlaufwerk und auf dem Server."
}

# ---------- Wiederherstellen ----------
job_apply() { # job_apply ORDNER: Teile einspielen
  local d="$1" c key line val
  c=$(mktemp -d /tmp/vconf.XXXXXX); trap "rm -rf '$c'" EXIT; chmod 700 "$c"
  tar -C "$c" --no-same-owner -xzf "$d/config.tar.gz" api.env web.env
  [[ -f "$c/api.env" && ! -L "$c/api.env" && -f "$c/web.env" && ! -L "$c/web.env" ]] || die "Die Einstellungen in der Sicherung sind unbrauchbar."
  dc stop web_application api
  # Schlüssel gehören zu den Daten. Adressen und Datenbank-Passwort bleiben die dieses Servers
  val=$(sed -n 's/^APP_KEY=//p' "$c/api.env"); [[ -n "$val" ]] || die "In der Sicherung fehlt der Schlüssel."
  set_env "$DIR/api.env" APP_KEY "$val"
  val=$(sed -n 's/^TOOLS_DATA_KEY=//p' "$c/web.env"); [[ -z "$val" ]] || set_env "$DIR/web.env" TOOLS_DATA_KEY "$val"
  if grep -qx 'MAIL_MAILER=log' "$DIR/api.env"; then
    while IFS= read -r line; do key=${line%%=*}; set_env "$DIR/api.env" "$key" "${line#*=}"; done < <(grep -E '^MAIL_[A-Z_]+=' "$c/api.env")
  fi

  step "Datenbank wird wiederhergestellt ..."
  dc up -d database
  for _ in $(seq 60); do dc exec -T database healthcheck.sh --connect --innodb_initialized </dev/null >/dev/null 2>&1 && break; sleep 2; done
  # shellcheck disable=SC2016
  dc exec -T database sh -c 'exec mariadb -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" -e "DROP DATABASE IF EXISTS \`$MARIADB_DATABASE\`; CREATE DATABASE \`$MARIADB_DATABASE\`"' </dev/null
  # shellcheck disable=SC2016
  zcat "$d/db.sql.gz" | dc exec -T database sh -c 'exec mariadb -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" "$MARIADB_DATABASE"'

  step "Dateien und Werkzeuge werden wiederhergestellt ..."
  dc run --rm --no-deps -T --user root --entrypoint sh api -c 'find storage/app -mindepth 1 -delete && tar -C /var/www/html -xzf -' < "$d/dateien.tar.gz"
  if [[ -f "$d/werkzeuge.tar.gz" ]]; then
    dc run --rm --no-deps -T --user root --entrypoint sh web_application -c 'find /data -mindepth 1 -delete && tar -C /data -xzf - && chown -R nextjs:nodejs /data && chmod 700 /data' < "$d/werkzeuge.tar.gz"
  fi
  if [[ -f "$d/bankconfig.tar.gz" && -f "$d/bankdaten.tar.gz" ]]; then
    step "Bankanbindung wird wiederhergestellt ..."
    tar -C "$c" --no-same-owner -xzf "$d/bankconfig.tar.gz" hibiscus.env hibiscus.pw
    [[ ! -L "$c/hibiscus.env" && ! -L "$c/hibiscus.pw" ]] && ! grep -qvE '^HIBISCUS_[A-Z_]+=[A-Za-z0-9:/._-]*$' "$c/hibiscus.env" || die "Die Bankdaten in der Sicherung sind unbrauchbar."
    if [[ -f "$DIR/$BANK_YML" ]]; then dc stop hibiscus; fi
    install -m 600 "$c/hibiscus.env" "$DIR/hibiscus.env"; rm -f "$DIR/hibiscus.pw"; install -m 400 "$c/hibiscus.pw" "$DIR/hibiscus.pw"
    write_bank_config
    docker image inspect vereinfacht-hibiscus:local >/dev/null 2>&1 || dc build hibiscus
    dc run --rm --no-deps -T --entrypoint sh hibiscus -c 'find /daten -mindepth 1 -delete; tar -C /daten -xzf -' < "$d/bankdaten.tar.gz"
  fi
  step "vereinfacht wird gestartet ..."
  start; check_iban
}

pieces_of_set() { # Teile einer Sicherung "set-ZEIT" in einen Ordner holen
  local p f
  for p in db:sql.gz dateien:tar.gz config:tar.gz werkzeuge:tar.gz bankconfig:tar.gz bankdaten:tar.gz; do
    f="$BK/${p%%:*}-$1.${p#*:}"; if [[ -f "$f" ]]; then cp "$f" "$2/${p%%:*}.${p#*:}"; fi
  done
}

job_restore() { # job_restore local|net ID; Passwort optional in $RESTORE_PW
  local place="$1" id="$2" tmp file pw found=0 safe have want
  umask 077; mkdir -p "$BK"; rm -rf "$BK"/.alt.*; tmp=$(mktemp -d "$BK/.alt.XXXXXX"); trap "rm -rf '$tmp'" EXIT; mkdir "$tmp/t" "$tmp/s"
  step "Sicherung wird geholt und geprüft ..."
  if [[ "$place" == local && "$id" =~ $SET_RE ]]; then pieces_of_set "${id#set-}" "$tmp/t"
  elif [[ "$id" =~ $FILE_RE ]]; then
    file="$BK/$id"
    if [[ "$place" == net ]]; then
      file="$tmp/$id"; smb "get \"$(npath "$id")\" \"$file\"" && [[ -s "$file" ]] || die "Die Sicherung konnte nicht geladen werden. $(smb_reason)"
    fi
    [[ -f "$file" ]] || die "Diese Sicherung gibt es nicht mehr."
    while IFS= read -r pw; do
      [[ -n "$pw" ]] || continue
      if decrypt "$pw" < "$file" > "$tmp/offen.tar" 2>/dev/null; then found=1; break; fi
    done < <(printf '%s\n' "${RESTORE_PW:-}"; conf '.password, (.oldPasswords // [])[]')
    [[ $found == 1 ]] || die "Das Backup-Passwort passt nicht zu dieser Sicherung, oder die Datei ist beschädigt."
    tar -tf "$tmp/offen.tar" > "$tmp/inhalt" 2>/dev/null || die "Die Sicherung ist beschädigt."
    ! grep -qvE '^\./((db\.sql|(dateien|config|werkzeuge|bankconfig|bankdaten)\.tar)\.gz|info\.json)?$' "$tmp/inhalt" || die "Die Sicherung hat einen unerwarteten Inhalt."
    tar -C "$tmp/t" --no-same-owner -xf "$tmp/offen.tar"; rm -f "$tmp/offen.tar"
  else die "Unbekannte Sicherung."; fi
  [[ -z "$(find "$tmp/t" -mindepth 1 ! -type f)" ]] || die "Die Sicherung hat einen unerwarteten Inhalt."
  check_pieces "$tmp/t"
  if [[ -f "$tmp/t/info.json" ]]; then
    want=$(jq -r '.commitTime | floor' "$tmp/t/info.json"); have=$(git -C "$SRC" log -1 --format=%ct)
    (( want <= have )) || die "Diese Sicherung stammt von einer neueren vereinfacht-Version. Bitte zuerst vereinfacht aktualisieren."
  fi

  step "Der jetzige Stand wird vorsorglich gesichert ..."
  backup; safe=$(find "$BK" -maxdepth 1 -name 'db-*.sql.gz' | sort | tail -n 1); safe=${safe##*/db-}; safe=${safe%.sql.gz}
  pieces_of_set "$safe" "$tmp/s"; check_pieces "$tmp/s"

  if "$PROG" _apply "$tmp/t"; then
    [[ ! -f "$DIR/zugangsdaten.txt" ]] || printf '\nHinweis: Am %s wurde eine Sicherung wiederhergestellt. Es gelten die Zugangsdaten von damals.\n' "$(TZ=$BKTZ date '+%d.%m.%Y')" >> "$DIR/zugangsdaten.txt"
    ok "Die Sicherung ist wiederhergestellt. Der Stand davor liegt als $(show_time "$safe") auf dem Server."; return 0
  fi
  step "Das hat nicht geklappt. Der vorherige Stand wird zurückgeholt ..."
  if "$PROG" _apply "$tmp/s"; then die "Die Wiederherstellung ist gescheitert. Der vorherige Stand läuft wieder, es ist nichts verloren."; fi
  die "Die Wiederherstellung ist gescheitert, und der vorherige Stand startet nicht. Er liegt als $safe in $BK. Protokoll: $BKLOG"
}
show_time() { local t="${1: -15}"; echo "${t:6:2}.${t:4:2}.${t:0:4} ${t:9:2}:${t:11:2}"; }

# ---------- Löschen ----------
# Die neueste eigene Sicherung bleibt immer: vor Updates und Wiederherstellungen gemachte zählen mit
newest_backup() {
  jq -r --arg own "vereinfacht-$(conf .id)-" 'def t: capture("(?<t>[0-9]{8}-[0-9]{6})").t;
    [(.local // [])[].id, (.net.files // [])[].id] | (map(select(startswith("set-") or startswith($own))) | if length > 0 then . else null end) // . | max_by(t) // empty | t' "$STATUS"
}
job_delete() { # liest den Auftrag von stdin: {backups: [{place, id}]}
  local list place id newest n=0 bad=0 net=0 p f
  list=$(jq -r '.backups | arrays | .[0:500][] | select((.place | IN("local", "net")) and (.id | type == "string")) | "\(.place) \(.id)"' | sort -u) || die "Der Auftrag war nicht lesbar."
  status_set '.'; newest=$(newest_backup)
  step "Sicherungen werden gelöscht ..."
  while read -r place id; do
    [[ "$id" =~ $SET_RE || "$id" =~ $FILE_RE ]] || continue
    if [[ -n "$newest" && "$id" == *"$newest"* ]]; then warn "Die neueste Sicherung bleibt erhalten."; bad=$((bad + 1)); continue; fi
    if [[ "$place" == net ]]; then
      net=1
      if [[ "$id" =~ $FILE_RE ]] && net_on && smb "del \"$(npath "$id")\"" && [[ "$SMB_OUT" != *NT_STATUS_* ]]; then n=$((n + 1)); else bad=$((bad + 1)); fi
    elif [[ "$id" =~ $SET_RE ]]; then
      f=0; for p in db:sql.gz dateien:tar.gz config:tar.gz werkzeuge:tar.gz bankconfig:tar.gz bankdaten:tar.gz; do
        [[ -f "$BK/${p%%:*}-${id#set-}.${p#*:}" ]] && rm -f "$BK/${p%%:*}-${id#set-}.${p#*:}" && f=1
      done
      if [[ $f == 1 ]]; then n=$((n + 1)); else bad=$((bad + 1)); fi
    elif [[ -f "$BK/$id" ]] && rm -f "$BK/$id"; then n=$((n + 1)); else bad=$((bad + 1)); fi
  done <<<"$list"
  [[ $net == 0 ]] || net_refresh || true
  [[ $bad == 0 ]] || die "$n gelöscht, $bad nicht. Die neueste Sicherung bleibt immer erhalten; sonst prüfe, ob das Netzlaufwerk erreichbar ist."
  [[ $n -gt 0 ]] || die "Es wurde nichts gelöscht."
  if [[ $n == 1 ]]; then ok "Die Sicherung ist gelöscht."; else ok "$n Sicherungen sind gelöscht."; fi
}

# ---------- Aufträge ----------
# Prüft einen neuen Zeitplan und ergibt die neue Konfiguration oder {error}
# shellcheck disable=SC2016
SAVE_JQ='
def bad($m): {error: $m};
def txt: if type == "string" then . else "" end;
($old[0] // {}) as $o | .config as $c | ($c.net // {}) as $n
| ($n.host | txt) as $host | ($n.share | txt) as $share | ($n.folder | txt | gsub("\\\\"; "/") | gsub("^/+|/+$"; "")) as $folder | ($n.user | txt) as $user
| ($n.password | txt) as $npw | ($c.password | txt) as $pw
| (if $npw != "" then $npw elif $host == $o.net.host and $user == $o.net.user then ($o.net.password // "") else "" end) as $np
| if ($c.enabled | type) != "boolean" or ($n.on | type) != "boolean" then bad("Unvollständige Angaben.")
  elif ($c.freq | IN("daily", "weekly", "monthly") | not) then bad("Bitte wählen, wie oft gesichert werden soll.")
  elif $c.freq == "weekly" and (($c.days | type) != "array" or ($c.days | length) == 0 or ($c.days | all(IN(1, 2, 3, 4, 5, 6, 7)) | not)) then bad("Bitte mindestens einen Wochentag wählen.")
  elif $c.freq == "monthly" and ($c.dom != "last" and ($c.dom | IN(range(1; 29)) | not)) then bad("Bitte einen Tag im Monat wählen.")
  elif ($c.time | txt | test("^([01][0-9]|2[0-3]):[0-5][0-9]$") | not) then bad("Bitte eine Uhrzeit angeben.")
  elif ($c.keep | IN(range(1; 366)) | not) then bad("Bitte angeben, wie viele Sicherungen bleiben sollen (1 bis 365).")
  elif $pw == "" and ($o.password // "") == "" then bad("Bitte ein Backup-Passwort festlegen.")
  elif $pw != "" and (($pw | length) < 10 or ($pw | length) > 200 or ($pw | test("[[:cntrl:]]"))) then bad("Das Backup-Passwort braucht mindestens 10 Zeichen.")
  elif $n.on and ($host | test("^[A-Za-z0-9]([A-Za-z0-9.-]{0,250})$") | not) then bad("Bitte Namen oder IP-Adresse des Netzlaufwerks angeben.")
  elif $n.on and ($share | test("^[\\p{L}\\p{N}_.$ -]{1,80}$") | not) then bad("Der Name der Freigabe ist ungültig.")
  elif $n.on and ($folder != "") and ($folder | test("^[\\p{L}\\p{N}_. -]{1,80}(/[\\p{L}\\p{N}_. -]{1,80}){0,7}$") | not) then bad("Der Ordner enthält unerlaubte Zeichen.")
  elif $n.on and ($folder | split("/") | any(. == "." or . == "..")) then bad("Der Ordner enthält unerlaubte Zeichen.")
  elif $n.on and ($user == "" or ($user | length) > 100 or ($user | test("[[:cntrl:]]"))) then bad("Bitte den Benutzer des Netzlaufwerks angeben.")
  elif $n.on and ($np == "" or ($np | test("[[:cntrl:]]|^ | $"))) then bad("Bitte das Passwort des Netzlaufwerks eingeben.")
  else {enabled: $c.enabled, freq: $c.freq, days: ($c.days // [] | if type == "array" then map(select(IN(1, 2, 3, 4, 5, 6, 7))) | unique else [] end), dom: (if $c.dom == "last" or ($c.dom | IN(range(1; 29))) then $c.dom else 1 end), time: $c.time, keep: $c.keep,
    net: {on: $n.on, host: $host, share: $share, folder: $folder, user: $user, password: $np},
    id: ($o.id // $newid), password: (if $pw != "" then $pw else $o.password end),
    oldPasswords: ([(if $pw != "" and $pw != $o.password then $o.password else empty end), ($o.oldPasswords // [])[]] | map(select(. != null)) | unique | .[0:20])}
  end'

save_config() { # liest den Auftrag von stdin
  local new err
  new=$(jq --slurpfile old <(conf_read) --arg newid "$(secret 3)" "$SAVE_JQ") || die "Der Auftrag war nicht lesbar."
  err=$(jq -r '.error // empty' <<<"$new"); [[ -z "$err" ]] || die "$err"
  umask 077; [[ -f "$BKCONF" ]] && cp "$BKCONF" "$BKCONF.alt" || rm -f "$BKCONF.alt"
  conf_write <<<"$new"
  if net_on; then
    step "Verbindung zum Netzlaufwerk wird getestet ..."
    if ! net_test; then
      if [[ -f "$BKCONF.alt" ]]; then mv "$BKCONF.alt" "$BKCONF"; else rm -f "$BKCONF"; fi
      die "Nicht gespeichert. $(smb_reason)"
    fi
  fi
  rm -f "$BKCONF.alt"; plan_next; net_refresh || true
  if net_on; then ok "Gespeichert. Die Verbindung zum Netzlaufwerk funktioniert."; else ok "Gespeichert."; fi
}

run_job() { # run_job AUFTRAGSNUMMER ART unterbefehl ... ; ergibt den Erfolg, Meldung im Status
  local id="$1" kind="$2" rc=0 msg; shift 2
  status_set '.busy = $k | .step = "" | .job = $i' --arg k "$kind" --arg i "$id"
  { echo; echo "=== $(TZ=$BKTZ date '+%F %T') $kind"; } >> "$BKLOG"; chmod 600 "$BKLOG"
  "$PROG" "$@" > "$DIR/.sicherung-ausgabe" 2>&1 || rc=$?
  cat "$DIR/.sicherung-ausgabe" >> "$BKLOG"; tail -c 500000 "$BKLOG" > "$BKLOG.neu" && cat "$BKLOG.neu" > "$BKLOG"; rm -f "$BKLOG.neu"
  msg=$(sed 's/\x1b\[[0-9;]*m//g' "$DIR/.sicherung-ausgabe" | if [[ $rc == 0 ]]; then sed -n 's/^ OK //p'; else sed -n 's/^FEHLER: //p'; fi | tail -n 1)
  rm -f "$DIR/.sicherung-ausgabe"
  [[ -n "$msg" ]] || msg=$([[ $rc == 0 ]] && echo "Fertig." || echo "Unerwarteter Fehler. Protokoll: $BKLOG")
  status_set '.busy = null | .step = "" | .result = {job: $i, kind: $k, ok: $o, message: $m, time: now} | if $k == "backup" then .lastBackup = .result else . end' \
    --arg i "$id" --arg k "$kind" --arg m "$msg" --argjson o "$([[ $rc == 0 ]] && echo true || echo false)"
  JOB_MSG="$msg"; return $rc
}

notify_failure() { # E-Mail an den Admin, falls der Versand eingerichtet ist
  grep -qx 'MAIL_MAILER=smtp' "$DIR/api.env" || return 0
  printf '%s\n%s\n' "$ADMIN_EMAIL" "$1" | dc exec -T -u verein api php artisan tinker --execute='
    [$to, $text] = array_map("trim", file("php://stdin"));
    Mail::raw("Die geplante Sicherung von vereinfacht ist fehlgeschlagen.\n\n$text\n\nBitte unter Werkzeuge, Backup & Wiederherstellung nachsehen.", fn ($m) => $m->to($to)->subject("Sicherung von vereinfacht fehlgeschlagen"));' >/dev/null 2>&1 || true
}

agent_tick() {
  local req="" action id place rid next
  JOB_MSG=""
  if [[ -f "$REQUEST" && ! -L "$REQUEST" ]]; then
    req=$(head -c 20000 "$REQUEST" | tr -d '\0'); rm -f "$REQUEST"
    if jq -e 'type == "object"' <<<"$req" >/dev/null 2>&1; then
      action=$(jq -r '.action | strings' <<<"$req"); id=$(jq -r '.id | strings | select(test("^[0-9a-f]{1,40}$"))' <<<"$req")
      case "$action" in
        save)    run_job "$id" save _save <<<"$req" || true ;;
        backup)  run_job "$id" backup _backup </dev/null || true ;;
        list)    run_job "$id" list _list </dev/null || true ;;
        check)   run_job "$id" check _check </dev/null || true ;;
        update)  run_job "$id" update _update "$(jq -r '.version | strings' <<<"$req")" </dev/null || true ;;
        delete)  run_job "$id" delete _delete <<<"$req" || true ;;
        restore) place=$(jq -r '.place | strings' <<<"$req"); rid=$(jq -r '.backup | strings' <<<"$req")
                 RESTORE_PW=$(jq -r '.password | strings' <<<"$req") run_job "$id" restore _restore "$place" "$rid" </dev/null || true ;;
      esac
    fi
    return 0
  fi
  next=$(cat "$NEXTFILE" 2>/dev/null || true)
  if [[ "$next" =~ ^[0-9]+$ ]] && (( next <= $(date +%s) )); then
    plan_next # zuerst weiterstellen, damit ein Fehler keine Endlosschleife auslöst
    run_job "" backup _backup </dev/null || notify_failure "$JOB_MSG"
  fi
}

agent() {
  local next now reminded="" retry=0 checked="" again=0 own
  own=$(git -C "$SRC" rev-parse HEAD)
  # Nach einem Absturz mitten in der Arbeit nicht für immer "beschäftigt" zeigen
  status_set 'if .busy then .result = {job: .job, kind: .busy, ok: false, message: "Der Vorgang wurde unterbrochen (Neustart des Servers?). Bitte prüfen und gegebenenfalls wiederholen.", time: now} | .busy = null else . end'
  while true; do
    touch "$CTL/status/leben"
    next=""; [[ -f "$NEXTFILE" ]] && read -r next < "$NEXTFILE" || true
    if [[ -f "$REQUEST" ]] || [[ "$next" =~ ^[0-9]+$ && $(printf '%(%s)T' -1) -ge "$next" ]]; then "$PROG" agent-tick || true
      # Nach einem Update aus der Oberfläche mit dem neuen Programm weiterlaufen
      [[ "$(git -C "$SRC" rev-parse HEAD)" == "$own" ]] || exec "$PROG" _agent-neu
    fi
    # Einmal am Tag ab 7 Uhr: Erinnerung an Geburtstage und Jubiläen
    TZ=$BKTZ printf -v now '%(%F %H)T' -1
    if [[ "${now% *}" != "$reminded" && "${now#* }" > 06 ]]; then
      reminded=$(cat "$DIR/.erinnert" 2>/dev/null || true)
      if [[ "${now% *}" != "$reminded" ]] && (( SECONDS >= retry )); then
        retry=$((SECONDS + 1800)) # klappt es nicht, z. B. ohne Mailserver, später noch einmal
        if "$PROG" _remind >/dev/null 2>&1; then echo "${now% *}" > "$DIR/.erinnert"; fi
      fi
    fi
    # Einmal am Tag nachsehen, ob es eine neue Version gibt. Installiert wird nur auf Knopfdruck
    if [[ "${now% *}" != "$checked" ]] && (( SECONDS >= again )); then
      again=$((SECONDS + 7200))
      if "$PROG" _check-daily >/dev/null 2>&1; then checked=${now% *}; fi
    fi
    sleep 2
  done
}

# Im Terminal: Sicherung auswählen und zurückspielen
restore_dialog() {
  local list n line pick place id
  net_on && { net_refresh || warn "$(smb_reason)"; }
  status_set '.'
  list=$(jq -r '((.local // [])[] | "local \(.id)"), ((.net.files // [])[] | "net \(.id)")' "$STATUS")
  [[ -n "$list" ]] || die "Keine Sicherung gefunden. Eine Datei vereinfacht-….tar.gpg kannst du nach $BK kopieren."
  n=0; while read -r place id; do n=$((n + 1)); t=${id%.tar.gpg}; printf '%4d  %s  %s\n' "$n" "$(show_time "$t")" "$([[ $place == net ]] && echo Netzlaufwerk || echo Server)"; done <<<"$list"
  read -rp "Welche Sicherung wiederherstellen? Nummer: " pick || die "Abgebrochen."
  [[ "$pick" =~ ^[0-9]+$ ]] && line=$(sed -n "${pick}p" <<<"$list") && [[ -n "$line" ]] || die "Diese Nummer gibt es nicht."
  read -r place id <<<"$line"
  RESTORE_PW=""
  if [[ "$id" == *.gpg ]]; then IFS= read -rsp "Backup-Passwort (Enter = das gespeicherte): " RESTORE_PW || true; echo; fi
  echo "Alle jetzigen Daten werden durch diesen Stand ersetzt. Einzüge und Änderungen danach fehlen dann."
  read -rp "Zum Bestätigen WIEDERHERSTELLEN eingeben: " line || true
  [[ "$line" == WIEDERHERSTELLEN ]] || die "Abgebrochen, nichts geändert."
  export RESTORE_PW; job_restore "$place" "$id"; status_set '.'
}
