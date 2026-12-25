#!/bin/bash
# Lists the versions of Maven that can be downloaded, the newest first, without alpha, beta and rc.
set -euo pipefail

curl --disable --fail --silent --show-error --proto '=https' --max-time 30 \
  https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/maven-metadata.xml |
  sed -nE 's#.*<version>([3-9][0-9]*(\.[0-9]+)+)</version>.*#\1#p' |
  sort -t. -k1,1nr -k2,2nr -k3,3nr
