#!/bin/bash
# Saves what was chosen for this project. The input has lines of a name, a tab and a value.
set -euo pipefail
. "$(dirname "$0")/common.sh"

mkdir -p "$(dirname "$choice")"
new="$(mktemp "$choice.XXXXXX")"
trap 'rm -f "$new"' EXIT
while IFS=$'\t' read -r name value; do
  case "$name" in
    maven | skip-tests | profiles | modules) printf '%s\t%s\n' "$name" "$value" >> "$new" ;;
    *) fail "There is nothing called \"$name\" to choose." ;;
  esac
done
mv "$new" "$choice"
