#!/usr/bin/env bash
# Publish a signed Android release.
#
#   scripts/release.sh v2.3.0 notes.md
#
# 1. tags the current commit and pushes it; CI builds an unsigned release APK
# 2. downloads that APK, signs it here with the private key in signing/ (never committed),
#    using the key-rotation lineage so phones with the old sideload build update in place
# 3. creates the GitHub release with CalmHabits.apk attached
#
# signing/ holds: release.keystore, keystore.properties, lineage.bin. Back it up somewhere safe:
# without it no further updates can be published to installed apps.
set -euo pipefail
cd "$(dirname "$0")/.."

TAG=${1:?usage: scripts/release.sh vX.Y.Z notes.md}
NOTES=${2:?usage: scripts/release.sh vX.Y.Z notes.md}
BT=${ANDROID_BUILD_TOOLS:-$HOME/Android/Sdk/build-tools/35.0.0}
[ -n "${JAVA_HOME:-}" ] || { for j in "$HOME"/.local/opt/jdk-*; do [ -x "$j/bin/java" ] && export JAVA_HOME=$j; done; }
[ -n "${JAVA_HOME:-}" ] && export PATH="$JAVA_HOME/bin:$PATH"
PROPS=signing/keystore.properties
for f in "$PROPS" signing/release.keystore signing/lineage.bin "$NOTES"; do [ -f "$f" ] || { echo "missing $f" >&2; exit 1; }; done
prop() { grep "^$1=" "$PROPS" | cut -d= -f2-; }

VERSION=$(grep -o 'versionName "[^"]*"' android/app/build.gradle | cut -d'"' -f2)
[ "v$VERSION" = "$TAG" ] || { echo "build.gradle versionName is $VERSION, not ${TAG#v}" >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean" >&2; exit 1; }

git push origin HEAD
git tag "$TAG"
git push origin "$TAG"

echo "waiting for CI…"
sleep 10
RUN=$(gh run list --workflow android.yml --branch "$TAG" -L 1 --json databaseId -q '.[0].databaseId')
gh run watch "$RUN" --exit-status >/dev/null

W=$(mktemp -d)
trap 'rm -rf "$W"' EXIT
gh run download "$RUN" -n CalmHabits-unsigned -D "$W"
export CH_KS_PASS="$(prop storePassword)"
"$BT/zipalign" -f -p 4 "$W/CalmHabits-unsigned.apk" "$W/aligned.apk"
"$BT/apksigner" sign --out "$W/CalmHabits.apk" \
  --ks android/app/calmhabits-sideload.keystore --ks-key-alias calmhabits --ks-pass pass:calmhabits \
  --next-signer --ks signing/release.keystore --ks-key-alias "$(prop keyAlias)" --ks-pass env:CH_KS_PASS \
  --lineage signing/lineage.bin --rotation-min-sdk-version 28 \
  "$W/aligned.apk"
"$BT/apksigner" verify --print-certs "$W/CalmHabits.apk" | grep -i "sha-256" | head -2

gh release create "$TAG" "$W/CalmHabits.apk" --title "$TAG" --notes-file "$NOTES" --latest
echo "published $TAG"
