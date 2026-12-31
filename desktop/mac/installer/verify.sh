#!/bin/bash
# Validate the app *inside* the final image. Finder metadata added after
# signing (for example by hiding the .app extension) can break verification.
set -euo pipefail
image="${1:?Expected a DMG path}"
hdiutil verify "$image"
mount=$(mktemp -d)
cleanup() {
    if [[ -n "${attached:-}" ]]; then hdiutil detach "$mount" >/dev/null; fi
    rmdir "$mount"
}
trap cleanup EXIT
hdiutil attach -readonly -nobrowse -noautoopen -mountpoint "$mount" "$image" >/dev/null
attached=1
app="$mount/鲸语桌宠.app"
bin="$app/Contents/MacOS/Jingyu"
test "$(readlink "$mount/Applications")" = /Applications
test -x "$bin"
if [[ -n "${2:-}" ]]; then
    test "$(plutil -extract CFBundleShortVersionString raw -o - "$app/Contents/Info.plist")" = "$2"
fi
for arch in arm64 x86_64; do xcrun lipo "$bin" -verify_arch "$arch"; done
codesign --verify --all-architectures --deep --strict "$app"
if [[ -n "${3:-}" ]]; then
    test "$(plutil -extract JingyuRevision raw -o - "$app/Contents/Info.plist")" = "$3"
fi
