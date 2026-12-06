#!/usr/bin/env bash
# The one gate every change must pass (agents and humans alike):
#   scripts/check.sh            lint + unit tests + build + UI smoke test (screenshots in .screens/)
#   scripts/check.sh --fast     lint + unit tests + build
# Exits non-zero on the first failure. Android/Java only compiles in CI (needs JDK 21):
# run `gh workflow run android.yml --ref <branch>` for native changes.
set -euo pipefail
cd "$(dirname "$0")/.."
step() { printf '\n\033[1m▶ %s\033[0m\n' "$1"; }

step "lint (oxlint: errors fail, warnings are reported)"
npx oxlint src tests scripts --quiet

step "unit tests"
for t in tests/*.test.mjs; do echo "· $t"; node "$t" | tail -1; done

step "build"
npm run build --silent >/dev/null && echo ok

if [ "${1:-}" != "--fast" ]; then
  step "UI smoke test"
  node --experimental-websocket scripts/screens.mjs --no-build
fi
printf '\n\033[32m✔ all checks passed\033[0m\n'
