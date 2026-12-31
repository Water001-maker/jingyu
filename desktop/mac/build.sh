#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
case "${1:-}" in
  --test-deck)
    # release.mjs already captured the actual signed app with an empty profile.
    test -s outputs/deck-macos.png ;;
  --test) exec bash desktop/mac/legacy-build.sh --test ;;
  --dmg|"") exec node desktop/mac/release.mjs --build ;;
  *) echo "Usage: bash desktop/mac/build.sh [--dmg|--test|--test-deck]" >&2; exit 2 ;;
esac
