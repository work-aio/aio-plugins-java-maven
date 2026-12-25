#!/bin/bash
# Downloads the version of Maven that is in the input, and only keeps it when its checksum is right.
set -euo pipefail
. "$(dirname "$0")/common.sh"

read -r version || true
[[ "$version" =~ ^[0-9]+(\.[0-9]+)+$ ]] || fail "\"$version\" is not a version of Maven."
target="$versions/apache-maven-$version"
[ ! -e "$target" ] || fail "Maven $version is downloaded already."

mkdir -p "$versions"
work="$(mktemp -d "$data/download.XXXXXX")"
trap 'rm -r "$work"' EXIT
address="https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/$version/apache-maven-$version-bin.tar.gz"
# The app stops everything after 2 minutes. This way there is still time to say why.
get() { curl --disable --silent --show-error --location --proto '=https' --max-time "$1" --output "$2" --write-out '%{http_code}' "$3"; }

status="$(get 90 "$work/maven.tar.gz" "$address")" || fail "Maven $version could not be downloaded."
[ "$status" = 200 ] || fail "Maven $version could not be downloaded: the server answered $status."

# Versions from before 2019 only have a SHA-1.
kind=512
status="$(get 10 "$work/sum" "$address.sha512")" || fail "The checksum of Maven $version could not be downloaded."
if [ "$status" = 404 ]; then
  kind=1
  status="$(get 10 "$work/sum" "$address.sha1")" || fail "The checksum of Maven $version could not be downloaded."
fi
[ "$status" = 200 ] || fail "The checksum of Maven $version could not be downloaded: the server answered $status."
expected="$(tr 'A-F' 'a-f' < "$work/sum" | grep -oE '^[0-9a-f]+' | head -1 || true)"
actual="$(shasum -a "$kind" "$work/maven.tar.gz" | cut -d' ' -f1)"
[ -n "$expected" ] && [ "$expected" = "$actual" ] || fail "The download of Maven $version is damaged: its checksum is wrong. Nothing was installed."

mkdir "$work/unpacked"
tar -xzf "$work/maven.tar.gz" -C "$work/unpacked"
[ -f "$work/unpacked/apache-maven-$version/bin/mvn" ] || fail "There is no Maven in the download."
mv "$work/unpacked/apache-maven-$version" "$target"
