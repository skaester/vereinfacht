# shellcheck shell=bash
# Neue Versionen suchen und installieren, aus der Oberfläche oder im Terminal.
# Eine Version ist ein Git-Tag v1.2.3. Installiert ist immer der Stand in $SRC,
# er enthält auch dieses Programm. Die Images dazu baut GitHub.
U_START="$DIR/.update-gestartet"; U_SAFE="$DIR/.update-sicherung"

latest_version() {
  git ls-remote --tags --refs "$REPO_URL" 'v*' | sed -n 's#.*refs/tags/\(v[0-9]\+\.[0-9]\+\.[0-9]\+\)$#\1#p' | sort -V | tail -n 1
}
fetch_version() { # fetch_version VERSION: laden, aber noch nicht verwenden
  git -C "$SRC" remote set-url origin "$REPO_URL"
  git -C "$SRC" fetch -q --depth 300 origin "+refs/tags/$1:refs/tags/$1"
}
newer() { [[ "$1" != "$2" && "$(printf '%s\n' "$1" "$2" | sort -V | tail -n 1)" == "$1" ]]; } # Ist $1 neuer als $2?
uses_images() { grep -q "image: $IMAGE-api:" "$DIR/docker-compose.yml" 2>/dev/null; } # sonst alte, selbst gebaute Fassung

# Abschnitte aus NEUES.md, die neuer sind als Version $1
news_since() { awk -v old="## $1" '$0 == old { exit } /^## v/ { show = 1 } show' | sed 's/^## v/Version /'; }

job_check() {
  local cur new count=0 list="" notes="" ready=true
  cur=$(version); new=$(latest_version) || die "GitHub ist gerade nicht erreichbar. Bitte später noch einmal versuchen."
  [[ -n "$new" ]] || die "Es ist noch keine Version veröffentlicht."
  if newer "$new" "$cur"; then
    fetch_version "$new" || die "GitHub ist gerade nicht erreichbar. Bitte später noch einmal versuchen."
    count=$(git -C "$SRC" rev-list --count --no-merges "HEAD..$new")
    list=$(git -C "$SRC" log --no-merges -n 100 --format='%cs %s' "HEAD..$new")
    notes=$(git -C "$SRC" show "$new:proxmox/NEUES.md" 2>/dev/null | news_since "$cur") || true
    for i in api web; do docker buildx imagetools inspect "$IMAGE-$i:$new" >/dev/null 2>&1 || ready=false; done
  else new="$cur"; fi
  status_set '.update = {time: now, version: $n, date: $d, count: $c, ready: $r, notes: $t, changes: [$l | split("\n")[] | select(. != "") | {date: .[0:10], title: .[11:]}]}' \
    --arg n "$new" --arg d "$(git -C "$SRC" log -1 --format=%cs "$new")" --argjson c "$count" --argjson r "$ready" --arg t "$notes" --arg l "$list"
  if [[ "$new" == "$cur" ]]; then ok "vereinfacht ist auf dem neuesten Stand."
  elif [[ $ready == true ]]; then ok "Es gibt eine neue Version: $new"
  else ok "Version $new wird gerade noch gebaut. Bitte in etwa 15 Minuten noch einmal suchen."; fi
}

update_run() { # update_run VERSION: eigener Prozess, damit job_update jeden Fehler auffangen kann
  info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; status_set '.step = $s' --arg s "$*"; }
  backup
  find "$BK" -maxdepth 1 -name 'db-*.sql.gz' | sort | tail -n 1 | sed 's/.*db-//; s/\.sql\.gz$//' > "$U_SAFE"
  info "Lade Version $1 ..."
  fetch_version "$1" || die "Die neue Version konnte nicht von GitHub geladen werden."
  pull_images "$1"
  git -C "$SRC" reset -q --hard "$1"; git -C "$SRC" clean -fdxq
  "$PROG" _switch # ab hier arbeitet schon das Programm der neuen Version
}
update_switch() {
  info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; status_set '.step = $s' --arg s "$*"; }
  write_config
  if [[ -f "$DIR/$BANK_YML" ]]; then
    write_bank_config
    info "Baue Hibiscus ..."
    dc build hibiscus || warn "Hibiscus konnte nicht neu gebaut werden, die bisherige Fassung läuft weiter."
  fi
  touch "$U_START"
  start; check_database; check_iban
}

job_update() { # job_update VERSION
  local want="$1" old free log tmp reason safe f
  [[ "$want" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Diese Version gibt es nicht."
  old=$(git -C "$SRC" rev-parse HEAD)
  if uses_images; then newer "$want" "$(version)" || die "Diese Version ist schon installiert."; fi
  free=$(df -BM --output=avail "$DIR" | tail -n 1 | tr -dc 0-9)
  (( free >= 3000 )) || die "Zu wenig Speicherplatz: $((free / 1000)) GB frei, nötig sind 3 GB. Es wurde nichts geändert."

  rm -f "$U_START" "$U_SAFE"
  log=$(mktemp "$DIR/.update-log.XXXXXX"); tmp=$(mktemp -d "$DIR/.update-alt.XXXXXX"); trap "rm -rf '$log' '$tmp'" EXIT; chmod 700 "$tmp"
  mkdir "$tmp/yml" "$tmp/daten"; cp "$DIR"/docker-compose*.yml "$tmp/yml/"
  if "$PROG" _update-run "$want" 2>&1 | tee "$log"; then
    cleanup_images; rm -f "$U_START" "$U_SAFE"
    rm -rf "$DIR/addon" "$DIR/addon.tar.gz" "$DIR/.version" "$DIR/.iban-verschluesselt" # Reste der selbst gebauten Fassung
    status_set '.update = {time: now, version: $v, count: 0, ready: true, changes: []}' --arg v "$want"
    ok "Update abgeschlossen. Installiert ist jetzt Version $want."
    return 0
  fi

  reason=$(sed 's/\x1b\[[0-9;]*m//g' "$log" | sed -n 's/^FEHLER: //p' | tail -n 1); reason=${reason:-Unerwarteter Fehler.}
  step "Das hat nicht geklappt. Die bisherige Version wird zurückgeholt ..."
  git -C "$SRC" reset -q --hard "$old"
  for f in "$tmp"/yml/*; do cat "$f" > "$DIR/$(basename "$f")"; done
  if [[ ! -f "$U_START" ]]; then
    die "Das Update hat nicht geklappt, die bisherige Version läuft unverändert weiter. Grund: $reason"
  fi
  # Die neue Version kann die Datenbank schon umgebaut haben, deshalb auch die Daten zurückholen
  safe=$(cat "$U_SAFE"); pieces_of_set "$safe" "$tmp/daten"
  if (check_pieces "$tmp/daten") && "$PROG" _apply "$tmp/daten"; then
    rm -f "$U_START" "$U_SAFE"
    die "Das Update hat nicht geklappt. Die bisherige Version läuft wieder, mit den Daten von direkt vor dem Update. Grund: $reason"
  fi
  die "Das Update ist gescheitert, und die bisherige Version startet nicht. Die Daten liegen als $safe in $BK. Protokoll: $BKLOG"
}

cleanup_images() { # alte Versionen löschen, sie belegen je etwa 1 GB
  local v i; v=$(version)
  for i in $(docker images --format '{{.Repository}}:{{.Tag}}' | grep -E "^($IMAGE-(api|web)|vereinfacht-(api|web|tooling)):" || true); do
    [[ "$i" == "$IMAGE-api:$v" || "$i" == "$IMAGE-web:$v" ]] || docker rmi "$i" >/dev/null 2>&1 || true
  done
  docker image prune -f >/dev/null; docker builder prune -f --filter until=168h >/dev/null
}
