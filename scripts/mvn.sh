#!/bin/bash
# Runs Maven, with what was chosen for the project in the panel.
#   mvn.sh GOAL INPUT    INPUT has, with tabs between them: a folder with a pom.xml, the modules of it
#                        that are meant, and the goal when GOAL is empty. Without it: the whole project.
set -euo pipefail
. "$(dirname "$0")/common.sh"

# With tabs behind it, so that no field is missing.
input="${2:-}"$'\t\t'
root="$(cut -f1 <<< "$input")"
root="${root:-.}"
modules="$(cut -f2 <<< "$input")"
goal="${1:-$(cut -f3 <<< "$input")}"
[[ "$goal" =~ ^[A-Za-z0-9_][A-Za-z0-9_.:@-]*$ ]] || fail "\"$goal\" is not a goal of Maven."
maven="$(launcher "$root")"
profiles="$(chosen profiles)"
skip="$(chosen skip-tests)"

cd "$root"
[ -f pom.xml ] || fail "There is no pom.xml in $(pwd). The Maven tab shows the projects in it."
arguments=()
if [ -n "$modules" ]; then
  arguments+=("--projects=$modules")
  # What they need from the project is built too. But nothing is deleted, uploaded or started that was not chosen.
  case "$goal" in validate | compile | test | package | verify | install) arguments+=(--also-make) ;; esac
fi
[ -z "$profiles" ] || arguments+=("--activate-profiles=$profiles")
[ "$goal" = test ] || [ "$skip" != yes ] || arguments+=(-DskipTests)
arguments+=("$goal")

echo "$maven ${arguments[*]}"
start "$maven" "${arguments[@]}"
