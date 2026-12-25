#!/bin/bash
# Asks Maven about the project, for the tree in the panel, and downloads the libraries.
# The input has the folders of the projects in it, one per line. Without it: only the one at the top.
set -uo pipefail
. "$(dirname "$0")/common.sh"
here="$(cd "$(dirname "$0")" && pwd)"

roots="${1:-.}"
profiles="$(chosen profiles)"
options=(--batch-mode)
[ -z "$profiles" ] || options+=("--activate-profiles=$profiles")

mkdir -p "$models" "$(dirname "$loading")"
work="$(mktemp -d "$data/load.XXXXXX")"
trap 'rm -r "$work"; rm -f "$loading"' EXIT
echo $$ > "$loading"
sum="$(poms_sum)"
help=org.apache.maven.plugins:maven-help-plugin:3.5.1
failed=0

# Puts what is known by now where find.sh reads it.
publish() { cp "$work/model" "$work/new" && mv "$work/new" "$models/$(shasum <<< "$1" | cut -c1-40)"; }

# The goals of each plugin, as: goals, group:name:version, prefix, goals. They are in its .jar.
goals() {
  local group name version jar xml
  grep '^plugin	' "$work/model" | sort -u | while IFS=$'\t' read -r _ group name version; do
    jar="$1/${group//.//}/$name/$version/$name-$version.jar"
    xml="$(unzip -p "$jar" META-INF/maven/plugin.xml 2> /dev/null)" || continue
    printf 'goals\t%s\t%s\t%s\n' "$group:$name:$version" \
      "$(sed -n 's#.*<goalPrefix>\(.*\)</goalPrefix>.*#\1#p' <<< "$xml" | sed -n 1p)" \
      "$(sed -n 's#.*<goal>\(.*\)</goal>.*#\1#p' <<< "$xml" | sort -u | tr '\n' ' ')"
  done
}

while IFS= read -r root; do
  cd "$top/$root" && [ -f pom.xml ] || { echo "There is no pom.xml in $root." >&2; failed=1; continue; }
  maven="$(launcher "$root")" || { failed=1; continue; }
  echo "Reading $(pwd)…"
  if ! start "$maven" "${options[@]}" --quiet "$help:effective-pom" "-Doutput=$work/pom.xml"; then
    failed=1
    continue
  fi
  printf '%s\t%s\n' "$root" "$sum" > "$work/model"
  xsltproc --nonet "$here/model.xsl" "$work/pom.xml" >> "$work/model"
  # Also those of parents and of the settings, which are in no pom.xml of the project.
  start "$maven" "${options[@]}" --quiet --non-recursive "$help:all-profiles" "-Doutput=$work/profiles" &&
    sed -nE 's/^ *Profile Id: (.*) \(Active: .*/profile	\1/p' "$work/profiles" | sort -u >> "$work/model"
  publish "$root"

  echo "Downloading the libraries and plugins…"
  start "$maven" "${options[@]}" --update-snapshots dependency:go-offline || failed=1
  start "$maven" "${options[@]}" --quiet --non-recursive "$help:evaluate" -Dexpression=settings.localRepository "-Doutput=$work/repository" &&
    goals "$(cat "$work/repository")" >> "$work/model"
  publish "$root"
done <<< "$roots"

[ "$failed" = 0 ] || { echo; echo "Not everything could be loaded; see above." >&2; exit 1; }
echo "Loaded."
