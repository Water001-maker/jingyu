#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
app="$dir/鲸语桌宠.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$dir/Whale.iconset" outputs
cp desktop/mac/Info.plist "$app/Contents/"
cp desktop/mac/Art/*.png public/blue-spout.png "$app/Contents/Resources/"
node --input-type=module - "$dir/Whale.iconset" <<'JS'
import sharp from "sharp"
for(const n of [16,32,128,256,512])for(const scale of [1,2]){
  const size=n*scale
  await sharp("public/blue-spout.png").resize(size,size,{kernel:"nearest",fit:"contain",background:"#00000000"})
    .toFile(process.argv[2]+"/icon_"+n+"x"+n+(scale===2?"@2x":"")+".png")
}
JS
iconutil -c icns -o "$app/Contents/Resources/Whale.icns" "$dir/Whale.iconset"
args=(-O)
if [[ "${1:-}" == "--test" ]]; then
    args+=(-D SMOKE)
    plutil -replace CFBundleIdentifier -string fun.deepocean.jingyu.test "$app/Contents/Info.plist"
fi
xcrun swiftc -swift-version 6 -target arm64-apple-macosx13.0 "${args[@]}" desktop/mac/*.swift -o "$app/Contents/MacOS/Jingyu"
# Keep the same Apple Development identity for subsequent local releases.
identity="${JINGYU_SIGN_IDENTITY:-$(git config --local --get jingyu.macSigningIdentity 2>/dev/null || echo -)}"
if [[ "${1:-}" == "--test" ]]; then identity=-; fi
codesign -s "$identity" --force "$app"
codesign --verify --strict --deep "$app"
if [[ "${1:-}" == "--test" ]]; then
    node desktop/mac/test.mjs "$app/Contents/MacOS/Jingyu"
else
    ditto -c -k --keepParent "$app" "outputs/鲸语桌宠-macOS-arm64.zip"
fi
