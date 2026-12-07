#!/usr/bin/env bash
# Build the file to upload to Google Play: a signed App Bundle (.aab).
#
#   scripts/play-bundle.sh [run-id]      (default: newest successful android.yml run on main)
#
# CI (android.yml) builds an unsigned bundle. This downloads it and signs it with the private
# key in signing/ (never committed), which Play registers as your UPLOAD key. Output: store/upload/.
# Play needs an .aab for new apps; an APK is rejected.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -n "${JAVA_HOME:-}" ] || { for j in "$HOME"/.local/opt/jdk-*; do [ -x "$j/bin/java" ] && export JAVA_HOME=$j; done; }
[ -n "${JAVA_HOME:-}" ] && export PATH="$JAVA_HOME/bin:$PATH"
PROPS=signing/keystore.properties
for f in "$PROPS" signing/release.keystore; do [ -f "$f" ] || { echo "missing $f" >&2; exit 1; }; done
prop() { grep "^$1=" "$PROPS" | cut -d= -f2-; }
RUN=${1:-$(gh run list --workflow android.yml --branch main --status success -L 1 --json databaseId -q '.[0].databaseId')}
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
gh run download "$RUN" -n CalmHabits-unsigned-aab -D "$W"
VERSION=$(grep -o 'versionName "[^"]*"' android/app/build.gradle | cut -d'"' -f2)
mkdir -p store/upload
OUT=store/upload/Daylily-$VERSION.aab
cp "$W/CalmHabits-unsigned.aab" "$OUT"
export CH_KS_PASS="$(prop storePassword)" CH_KEY_PASS="$(prop keyPassword)"
jarsigner -keystore signing/release.keystore -storepass:env CH_KS_PASS -keypass:env CH_KEY_PASS \
  -sigalg SHA256withRSA -digestalg SHA-256 "$OUT" "$(prop keyAlias)" >/dev/null
jarsigner -verify "$OUT" | head -1
echo "signed bundle: $OUT (CI run $RUN)"
