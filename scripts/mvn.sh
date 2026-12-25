#!/bin/bash
# Runs a goal of Maven in the project, with what was chosen for it in the panel.
set -euo pipefail
. "$(dirname "$0")/common.sh"

goal="$1"
[ -f pom.xml ] || fail "There is no pom.xml in $(pwd)."

maven="$(chosen maven)"
[ -n "$maven" ] && [ "$maven" != auto ] || maven="$(automatic)"
[ -n "$maven" ] || fail "There is no Maven on this Mac. Download one in the Maven tab."
[ "$maven" != wrapper ] || maven=./mvnw
[ -f "$maven" ] || fail "$maven is not there any more. Choose another Maven in the Maven tab."

arguments=()
modules="$(chosen modules)"
profiles="$(chosen profiles)"
if [ -n "$modules" ]; then
  arguments+=(--projects "$modules")
  # What they need from the project is built too. But nothing is deleted or uploaded that was not chosen.
  case "$goal" in clean | deploy) ;; *) arguments+=(--also-make) ;; esac
fi
[ -z "$profiles" ] || arguments+=(--activate-profiles "$profiles")
[ "$goal" = test ] || [ "$(chosen skip-tests)" != yes ] || arguments+=(-DskipTests)
case "$goal" in
  load) arguments+=(--update-snapshots dependency:go-offline) ;;
  *) arguments+=("$goal") ;;
esac

echo "$maven ${arguments[*]}"
[ -x "$maven" ] || exec /bin/sh "$maven" "${arguments[@]}"
exec "$maven" "${arguments[@]}"
