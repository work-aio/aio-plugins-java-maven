#!/bin/bash
# Removes a version of Maven that download.sh put there. Never touches another one.
set -euo pipefail
. "$(dirname "$0")/common.sh"

read -r version || true
[[ "$version" =~ ^[0-9]+(\.[0-9]+)+$ ]] || fail "\"$version\" is not a version of Maven."
[ -d "$versions/apache-maven-$version" ] || fail "Maven $version was not downloaded here."
rm -r "$versions/apache-maven-$version"
