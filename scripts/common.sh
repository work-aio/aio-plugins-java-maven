# Used by the other scripts. The bash of macOS is version 3.2.

# Not in the folder of the plugin: an update replaces that one.
data="$HOME/Library/Application Support/aio-maven"
versions="$data/versions"
# What was chosen for the project that this runs in.
choice="$data/projects/$(pwd -P | shasum | cut -c1-40)"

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

# The version that the wrapper of the project downloads.
wrapper_version() {
  sed -n 's#^distributionUrl=.*/apache-maven-\(.*\)-bin\..*#\1#p' .mvn/wrapper/maven-wrapper.properties 2> /dev/null | head -1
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

# One line of what was chosen for the project: maven, skip-tests, profiles or modules.
chosen() {
  [ -f "$choice" ] || return 0
  sed -n "s/^$1	//p" "$choice"
}

# What "auto" stands for in this project: "wrapper", or the path of a launcher. Nothing when there is none.
automatic() {
  if [ -f mvnw ]; then echo wrapper; else launchers | cut -f2 | sed -n 1p; fi
}
