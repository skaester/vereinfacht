# shellcheck shell=bash
# vereinfacht aus der Oberfläche aktualisieren. Wird von sicherung.sh eingebunden.
# Gegenüber "vereinfacht update" strenger: Passt etwas nicht, bleibt die bisherige
# Version mit allen Werkzeugen, denn sonst verschwände auch der Update-Knopf.
VERSION_FILE="$DIR/.version"; U_START="$DIR/.update-gestartet"; U_SAFE="$DIR/.update-sicherung"
IMAGES=(vereinfacht-api vereinfacht-web vereinfacht-hibiscus)

installed() { cat "$VERSION_FILE" 2>/dev/null || git -C "$SRC" rev-parse HEAD; }
mark_version() { git -C "$SRC" rev-parse HEAD > "$VERSION_FILE"; }

job_check() { # Gibt es etwas Neues, und passen die Erweiterungen dazu?
  local old new tmp fits=true count=0 list="" known=true
  old=$(installed)
  git -C "$SRC" fetch -q --depth 300 origin "$BRANCH" || die "GitHub ist gerade nicht erreichbar. Bitte später noch einmal versuchen."
  new=$(git -C "$SRC" rev-parse FETCH_HEAD)
  if [[ "$new" != "$old" ]]; then
    if git -C "$SRC" merge-base --is-ancestor "$old" "$new" 2>/dev/null; then
      count=$(git -C "$SRC" rev-list --count --no-merges "$old..$new")
      list=$(git -C "$SRC" log --no-merges -n 100 --format='%cs %s' "$old..$new")
    else known=false; fi
    tmp=$(mktemp -d "$DIR/.pruefung.XXXXXX"); trap "rm -rf '$tmp'" EXIT
    git -C "$SRC" archive "$new" | tar -x -C "$tmp"
    for f in iban-verschluesseln einbinden; do
      docker run --rm -v "$tmp:/src" -v "$DIR/addon:/addon:ro" "$TOOLING" node "/addon/$f.mjs" /src || fits=false
    done
  fi
  status_set '.update = {time: now, commit: $n, date: $d, count: $c, known: $k, fits: $f, changes: [$l | split("\n")[] | select(. != "") | {date: .[0:10], title: .[11:]}]}' \
    --arg n "$new" --arg d "$(git -C "$SRC" log -1 --format=%cs "$new")" --argjson c "$count" --argjson k "$known" --argjson f "$fits" --arg l "$list"
  if [[ "$new" == "$old" ]]; then ok "vereinfacht ist auf dem neuesten Stand."
  elif [[ $fits == true ]]; then ok "Es gibt eine neue Version."
  else ok "Es gibt eine neue Version, aber unsere Erweiterungen passen noch nicht dazu."; fi
}

update_run() { # läuft als eigener Prozess, damit job_update jeden Fehler auffangen kann
  STRICT=1; TARGET="$1"
  info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; status_set '.step = $s' --arg s "$*"; }
  backup
  find "$BK" -maxdepth 1 -name 'db-*.sql.gz' | sort | tail -n 1 | sed 's/.*db-//; s/\.sql\.gz$//' > "$U_SAFE"
  fetch_source; write_config
  if [[ -f "$DIR/$BANK_YML" ]]; then write_bank_config; fi
  build
  touch "$U_START"
  start; check_database; check_iban
  mark_version
}

job_update() { # job_update COMMIT: nur die Version, die bei der Prüfung angezeigt wurde
  local want="$1" old free i log reason tmp safe
  old=$(installed)
  [[ "$want" =~ ^[0-9a-f]{40}$ && "$want" == "$(jq -r '.update.commit // empty' "$STATUS")" ]] || die "Bitte zuerst neu nach Updates suchen."
  [[ "$want" != "$old" ]] || die "Diese Version ist schon installiert."
  [[ "$(jq -r '.update.fits' "$STATUS")" == true ]] || die "Unsere Erweiterungen passen noch nicht zu dieser Version. Es wurde nichts geändert."
  free=$(df -BM --output=avail "$DIR" | tail -n 1 | tr -dc 0-9)
  (( free >= 5000 )) || die "Zu wenig Speicherplatz: $((free / 1000)) GB frei, nötig sind 5 GB. Es wurde nichts geändert."

  rm -f "$U_START" "$U_SAFE"
  for i in "${IMAGES[@]}"; do if docker image inspect "$i:local" >/dev/null 2>&1; then docker tag "$i:local" "$i:vorher"; fi; done
  log=$(mktemp "$DIR/.update-log.XXXXXX"); tmp=$(mktemp -d "$DIR/.update-alt.XXXXXX"); trap "rm -rf '$log' '$tmp'" EXIT; chmod 700 "$tmp"
  if "$PROG" _update-run "$want" 2>&1 | tee "$log"; then
    drop_old
    docker image prune -f >/dev/null; docker builder prune -f --filter until=168h >/dev/null
    status_set '.update = {time: now, commit: $c, count: 0, known: true, fits: true, changes: []}' --arg c "$want"
    ok "Update abgeschlossen. vereinfacht ist jetzt auf dem Stand vom $(git -C "$SRC" log -1 --format=%cd --date=format:%d.%m.%Y)."
    return 0
  fi

  reason=$(sed 's/\x1b\[[0-9;]*m//g' "$log" | sed -n 's/^FEHLER: //p' | tail -n 1); reason=${reason:-Unerwarteter Fehler.}
  step "Das hat nicht geklappt. Die bisherige Version wird zurückgeholt ..."
  git -C "$SRC" reset -q --hard "$old" && git -C "$SRC" clean -fdxq || true
  for i in "${IMAGES[@]}"; do if docker image inspect "$i:vorher" >/dev/null 2>&1; then docker tag "$i:vorher" "$i:local"; fi; done
  if [[ ! -f "$U_START" ]]; then
    drop_old; die "Das Update hat nicht geklappt, die bisherige Version läuft unverändert weiter. Grund: $reason"
  fi
  # Die neue Version kann die Datenbank schon umgebaut haben, deshalb auch die Daten zurückholen
  safe=$(cat "$U_SAFE"); pieces_of_set "$safe" "$tmp"
  if (check_pieces "$tmp") && "$PROG" _apply "$tmp"; then
    drop_old; die "Das Update hat nicht geklappt. Die bisherige Version läuft wieder, mit den Daten von direkt vor dem Update. Grund: $reason"
  fi
  die "Das Update ist gescheitert, und die bisherige Version startet nicht. Die Daten liegen als $safe in $BK. Protokoll: $BKLOG"
}
drop_old() { local i; for i in "${IMAGES[@]}"; do docker rmi "$i:vorher" >/dev/null 2>&1 || true; done; rm -f "$U_START" "$U_SAFE"; }
