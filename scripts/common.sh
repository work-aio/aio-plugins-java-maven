# Used by the other scripts. The bash of macOS is version 3.2.

# Not in the folder of the plugin: an update replaces that one.
data="$HOME/Library/Application Support/aio-maven"
versions="$data/versions"
# The project that this runs in, as a name for its files.
key="$(pwd -P | shasum | cut -c1-40)"
top="$(pwd -P)"
# What was chosen for it, what "Load" found out, and the number of a "Load" that is running.
choice="$data/projects/$key"
models="$data/models/$key"
loading="$data/loading/$key"

fail() {
  echo "$1" >&2
  exit 1
}

# The version of the Maven that a launcher starts. Asking Maven itself needs Java, and time.
version_of() {
  local real folder jar
  real="$(realpath "$1" 2> /dev/null)" || return 0
  folder="$(dirname "$(dirname "$real")")"
  # Homebrew has its own launcher beside "libexec".
  for jar in "$folder"/lib/maven-core-*.jar "$folder"/libexec/lib/maven-core-*.jar; do
    [ -f "$jar" ] || continue
    jar="${jar##*/maven-core-}"
    echo "${jar%.jar}"
    return 0
  done
}

# The version that the wrapper in a folder downloads.
wrapper_version() {
  sed -n 's#^distributionUrl=.*/apache-maven-\(.*\)-bin\..*#\1#p' "$1"/.mvn/wrapper/maven-wrapper.properties 2> /dev/null | head -1
}

# All launchers on this Mac, each as: source, tab, path. The order is the one in which "auto" takes them.
launchers() {
  local file
  while IFS= read -r file; do
    [ -n "$file" ] && printf 'PATH\t%s\n' "$file"
  done <<< "$(type -ap mvn)"
  for file in "$versions"/*/bin/mvn; do
    [ -f "$file" ] && printf 'Downloaded\t%s\n' "$file"
  done
  for file in /opt/homebrew/Cellar/maven*/*/bin/mvn /usr/local/Cellar/maven*/*/bin/mvn; do
    [ -f "$file" ] && printf 'Homebrew\t%s\n' "$file"
  done
  for file in "$HOME"/.sdkman/candidates/maven/*/bin/mvn; do
    [ -f "$file" ] && printf 'SDKMAN\t%s\n' "$file"
  done
  # Older wrappers unpack one folder deeper than newer ones.
  for file in "$HOME"/.m2/wrapper/dists/*/*/bin/mvn "$HOME"/.m2/wrapper/dists/*/*/*/bin/mvn; do
    [ -f "$file" ] && printf 'Wrapper\t%s\n' "$file"
  done
  for file in {/opt,/usr/local,"$HOME"}/{apache-maven,maven}*/bin/mvn; do
    [ -f "$file" ] && printf 'Folder\t%s\n' "$file"
  done
  for file in {,"$HOME"}/Applications/*.app/Contents/plugins/maven*/lib/maven*/bin/mvn; do
    [ -f "$file" ] && printf 'IntelliJ\t%s\n' "$file"
  done
  return 0
}

# One line of what was chosen for the project: maven, skip-tests or profiles.
chosen() {
  [ -f "$choice" ] || return 0
  sed -n "s/^$1	//p" "$choice"
}

# The wrapper for a folder of the project: its own, or the one at the top. Nothing when there is none.
wrapper() {
  local folder
  for folder in "$top/$1" "$top"; do
    [ -f "$folder/mvnw" ] || continue
    echo "$folder/mvnw"
    return 0
  done
}

# The launcher to start in a folder of the project, or the reason why there is none.
launcher() {
  local maven
  maven="$(chosen maven)"
  if [ "$maven" = wrapper ]; then
    maven="$(wrapper "$1")"
    [ -n "$maven" ] || fail "There is no mvnw in this project. Choose another Maven in the Maven tab."
  elif [ -z "$maven" ] || [ "$maven" = auto ]; then
    maven="$(wrapper "$1")"
    [ -n "$maven" ] || maven="$(launchers | cut -f2 | sed -n 1p)"
    [ -n "$maven" ] || fail "There is no Maven on this Mac. Download one in the Maven tab."
  fi
  [ -f "$maven" ] || fail "$maven is not there any more. Choose another Maven in the Maven tab."
  echo "$maven"
}

# Starts a launcher, also one that may not be executed itself.
start() {
  local maven="$1"
  shift
  if [ -x "$maven" ]; then "$maven" "$@"; else /bin/sh "$maven" "$@"; fi
}

# All pom.xml files of the project, those at the top first. Those below "src" are for tests.
poms() {
  find . -maxdepth 6 \( -name '.?*' -o -name target -o -name node_modules -o -name src \) -prune -o -name pom.xml -type f -print |
    awk '{ print gsub("/", "/"), $0 }' | sort -k1,1n -k2 | cut -d' ' -f2- | awk 'NR <= 300'
}

# Changes whenever one of them does.
poms_sum() {
  poms | while IFS= read -r pom; do echo "$pom"; cat "$pom"; done | shasum | cut -c1-40
}
