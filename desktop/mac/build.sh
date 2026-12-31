#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
mode="${1:-}"
deckOnly=0
if [[ "$mode" == "--test-deck" ]]; then mode=--test; deckOnly=1; fi
case "$mode" in
  --dmg)
    if command -v dmgbuild >/dev/null; then
      builder=(dmgbuild)
    elif command -v uvx >/dev/null; then
      builder=(uvx --from dmgbuild==2.0.0 dmgbuild)
    else
      echo "请先安装 uv 或 dmgbuild 2.0.0" >&2
      exit 1
    fi ;;
  --test|"") ;;
  *) echo "Usage: bash desktop/mac/build.sh [--test|--test-deck|--dmg]" >&2; exit 2 ;;
esac
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
app="$dir/鲸语桌宠.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$dir/Whale.iconset" outputs
cp desktop/mac/Info.plist "$app/Contents/"
if [[ -n "${JINGYU_ARCHIVE_REVISION:-}" ]]; then
    plutil -insert JingyuRevision -string "$JINGYU_ARCHIVE_REVISION" "$app/Contents/Info.plist"
elif git rev-parse --verify HEAD >/dev/null 2>&1; then
    revision=$(git rev-parse HEAD)
    if [[ -n "$(git status --porcelain -- desktop/mac desktop/school.json public)" ]]; then
        revision="$revision-dirty"
    fi
    plutil -insert JingyuRevision -string "$revision" "$app/Contents/Info.plist"
    echo "鲸语桌宠源码 $revision"
fi
cp desktop/school.json desktop/mac/Art/*.png public/blue-spout.png "$app/Contents/Resources/"
node --input-type=module - "$dir/Whale.iconset" "$app/Contents/Resources" <<'JS'
import sharp from "sharp"
for (const id of [5, 6]) {
  await sharp("public/buddy"+id+".svg").resize(228,184,{kernel:"nearest"})
    .png().toFile(process.argv[3]+"/buddy"+id+".png")
}
for(const n of [16,32,128,256,512])for(const scale of [1,2]){
  const size=n*scale
  await sharp("public/blue-spout.png").resize(size,size,{kernel:"nearest",fit:"contain",background:"#00000000"})
    .toFile(process.argv[2]+"/icon_"+n+"x"+n+(scale===2?"@2x":"")+".png")
}
JS
iconutil -c icns -o "$app/Contents/Resources/Whale.icns" "$dir/Whale.iconset"
args=(-O)
if [[ "$mode" == "--test" ]]; then
    args+=(-D SMOKE)
    plutil -replace CFBundleIdentifier -string fun.deepocean.jingyu.test "$app/Contents/Info.plist"
fi
binary="$app/Contents/MacOS/Jingyu"
compile() {
    xcrun swiftc -swift-version 6 -target "$1-apple-macosx13.0" "${args[@]}" desktop/mac/*.swift -o "$2"
}
if [[ "$mode" == "--dmg" ]]; then
    compile arm64 "$dir/arm64"
    compile x86_64 "$dir/x86_64"
    xcrun lipo -create "$dir/arm64" "$dir/x86_64" -output "$binary"
elif [[ "$mode" == "--test" ]]; then
    compile "$(uname -m)" "$binary"
else
    compile arm64 "$binary"
fi
# Keep the same Apple Development identity for subsequent local releases.
identity="${JINGYU_SIGN_IDENTITY:-$(git config --local --get jingyu.macSigningIdentity 2>/dev/null || echo -)}"
if [[ "$mode" == "--test" ]]; then identity=-; fi
codesign -s "$identity" --force "$app"
codesign --verify --all-architectures --strict --deep "$app"
if [[ "$mode" == "--test" ]]; then
    if [[ "$deckOnly" == 1 ]]; then "$binary" --test-deck; else node desktop/mac/test.mjs "$binary"; fi
elif [[ "$mode" == "--dmg" ]]; then
    version=$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")
    image="鲸语桌宠-$version-macOS-universal.dmg"
    node --input-type=module - "$dir" <<'JS'
import sharp from "sharp"
for (const scale of [1, 2]) {
  await sharp("desktop/mac/installer/background.svg", {density: 72 * scale})
    .png().toFile(process.argv[2] + "/background" + (scale === 2 ? "@2x" : "") + ".png")
}
JS
    "${builder[@]}" -s desktop/mac/installer/layout.py -D "app=$app" \
        -D "background=$dir/background.png" "鲸语桌宠 $version" "$dir/$image"
    bash desktop/mac/installer/verify.sh "$dir/$image"
    mv "$dir/$image" "outputs/$image"
    (cd outputs && shasum -a 256 "$image" > "$image.sha256")
    echo "已生成 outputs/${image}（未公证）"
else
    ditto -c -k --keepParent "$app" "outputs/鲸语桌宠-macOS-arm64.zip"
fi
