#!/bin/bash
# Tells the panel what there is, as lines of fields with tabs between them:
#   maven   source, version, path      a Maven on this Mac
#   wrapper folder, version            a mvnw in the project
#   choice  name, value                what was chosen for this project
#   pom     folder, content in base64  a pom.xml in the project
#   more                               there are more of them than fit
#   root    folder, fresh or stale     what "Load" found out follows; see model.xsl and load.sh
#   loading                            "Load" is running
set -uo pipefail
. "$(dirname "$0")/common.sh"

seen=$'\n'
while IFS=$'\t' read -r source path; do
  [ -n "$path" ] || continue
  # The same one can be found in several ways, such as in PATH and as a folder of Homebrew.
  real="$(realpath "$path")"
  case "$seen" in *$'\n'"$real"$'\n'*) continue ;; esac
  seen="$seen$real"$'\n'
  printf 'maven\t%s\t%s\t%s\n' "$source" "$(version_of "$path")" "$path"
done <<< "$(launchers)"

[ -f "$choice" ] && sed 's/^/choice	/' "$choice"

[ -f "$loading" ] && kill -0 "$(cat "$loading")" 2> /dev/null && echo loading

# The app takes 4 MB of output at most.
size=0
while IFS= read -r pom; do
  [ -n "$pom" ] || continue
  size=$((size + $(wc -c < "$pom")))
  if [ "$size" -gt 1500000 ]; then
    echo more
    break
  fi
  folder="$(dirname "${pom#./}")"
  [ -f "$folder/mvnw" ] && printf 'wrapper\t%s\t%s\n' "$folder" "$(wrapper_version "$folder")"
  printf 'pom\t%s\t%s\n' "$folder" "$(base64 < "$pom" | tr -d '\n')"
done <<< "$(poms)"

sum="$(poms_sum)"
size=0
for model in "$models"/*; do
  [ -f "$model" ] || continue
  size=$((size + $(wc -c < "$model")))
  [ "$size" -lt 1800000 ] || break
  # The first line has the folder, and the sum of the files that were read.
  IFS=$'\t' read -r folder read_sum < "$model"
  [ -f "$folder/pom.xml" ] || continue
  printf 'root\t%s\t%s\n' "$folder" "$([ "$read_sum" = "$sum" ] && echo fresh || echo stale)"
  sed 1d "$model"
done
