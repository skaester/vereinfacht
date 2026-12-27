#!/usr/bin/env bash
# Baut die beiden Images aus dem jetzigen Quellcode, z. B. auf GitHub.
# Aufruf im Hauptordner: bash proxmox/images-bauen.sh NAME VERSION   ergibt NAME-api:VERSION und NAME-web:VERSION
set -euo pipefail
name="$1" version="$2"

node proxmox/werkzeuge/einbinden.mjs
git diff --exit-code --stat -- web_application/src/tools || { echo "Bitte 'node proxmox/werkzeuge/einbinden.mjs' ausführen und das Ergebnis mit hochladen." >&2; exit 1; }

docker build -q -t vereinfacht-tooling:bau -f docker/tooling/tooling.Dockerfile .
docker run --rm -e COMPOSER_ALLOW_SUPERUSER=1 -v "$PWD/api:/var/www/html" -w /var/www/html vereinfacht-tooling:bau bash -ec '
  composer install --no-dev --optimize-autoloader --no-interaction --no-progress
  php artisan filament:assets
  php artisan vendor:publish --tag=livewire:assets --force  # die Fassung im Quellcode ist veraltet und passt nicht zu Filament
  npm ci --no-audit --no-fund
  npm run build
  rm -rf node_modules'
for part in api web_application; do
  args=(); [ "$part" = web_application ] && args=(--build-arg "APP_VERSION=$version")
  docker build -t "$name-${part%_application}:$version" "${args[@]}" \
    --label "org.opencontainers.image.source=https://github.com/${GITHUB_REPOSITORY:-skaester/vereinfacht}" \
    --label "org.opencontainers.image.revision=$(git rev-parse HEAD)" \
    --label "org.opencontainers.image.licenses=MIT" \
    -f "docker/$part/$part.Dockerfile" .
done
