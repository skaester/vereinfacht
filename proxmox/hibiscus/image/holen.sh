#!/usr/bin/env bash
# Lädt die festgelegten Versionen.
set -euo pipefail
hole() { # hole REPO REV
  git init -q "$1"
  git -C "$1" fetch -q --depth 1 "https://github.com/willuhn/$1.git" "$2"
  git -C "$1" checkout -q FETCH_HEAD
}
hole jameica          refs/tags/2.12.0
hole hibiscus         refs/tags/2.12.2
hole hibiscus.server  refs/tags/2.12.2
hole jameica.webadmin f9722e17f3dfa55e6c0718970b9452aa94cfecd2
hole jameica.xmlrpc   2f6a635402dfbdb4376ed0e7e5b2bd1472b5b2db
hole jameica.soap     ce16b5af0ad6a257d0ab37da5f6730f122947eed
hole jameica.sensors  5011efdae43eab346de4ff655b079ed3b509ab82
hole hibiscus.xmlrpc  71e04aa7b7e308be5b33359fe0657d218b6db9ab
hole hibiscus.soap    81be287dcc2c3674612215b88a634c7b939faacb
