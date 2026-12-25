#!/bin/bash
# Tells the panel what there is, as lines of fields with tabs between them:
#   maven   source, version, path      a Maven on this Mac
#   wrapper version                    the project has its own
#   auto    path or "wrapper"          what is used when nothing was chosen
#   choice  name, value                what was chosen for this project
#   pom     folder, content in base64  a pom.xml of the project
set -uo pipefail
. "$(dirname "$0")/common.sh"

[ -f mvnw ] && printf 'wrapper\t%s\n' "$(wrapper_version)"
printf 'auto\t%s\n' "$(automatic)"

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

# The app takes 4 MB of output at most. The page follows the modules from the first pom.xml.
[ -f pom.xml ] || exit 0
size=0
while IFS= read -r pom; do
  size=$((size + $(wc -c < "$pom")))
  [ "$size" -lt 2500000 ] || break
  folder="$(dirname "${pom#./}")"
  printf 'pom\t%s\t%s\n' "$folder" "$(base64 < "$pom" | tr -d '\n')"
done <<< "$(find . -maxdepth 6 \( -name '.?*' -o -name target -o -name node_modules -o -name src \) -prune -o -name pom.xml -type f -print | awk '{ print gsub("/", "/"), $0 }' | sort -n | cut -d' ' -f2- | head -300)"
