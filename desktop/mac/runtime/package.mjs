import { packager } from "@electron/packager"
import { execFileSync } from "node:child_process"
import { join, resolve } from "node:path"
import { mkdirSync, copyFileSync, chmodSync } from "node:fs"
import sharp from "sharp"
import "../../windows/assets.mjs"
import { stageApp, pkg } from "../../windows/stage-app.mjs"

const [, , revision, shot, zip, dmg] = process.argv
const run = (cmd, args, extra={}) => execFileSync(cmd, args, {stdio:"inherit", ...extra})
const { productName, version } = pkg
// The source archive already contains app/dispositions.mjs.
const dir = resolve("staged-desktop")
stageApp(dir, "darwin")
mkdirSync("Whale.iconset")
for (const scale of [1,2]) {
  for (const n of [16,32,128,256,512]) {
    await sharp("public/blue-spout.png")
      .resize(n*scale,n*scale,{fit:"contain",kernel:"nearest",background:"#00000000"})
      .png().toFile("Whale.iconset/icon_"+n+"x"+n+(scale===2?"@2x":"")+".png")
  }
  await sharp("desktop/mac/installer/background.svg",{density:72*scale})
    .png().toFile("background"+(scale===2?"@2x":"")+".png")
}
run("iconutil",["-c","icns","Whale.iconset"])
for (const cpu of ["arm64","x86_64"]) {
  run("xcrun",["swiftc","-O","-D","DESKTOP_HELPER","-target",cpu+"-apple-macosx13.0",
    "desktop/mac/ScreenTalk.swift","desktop/mac/DesktopScene.swift","desktop/mac/runtime/Native.swift",
    "-o","native-"+cpu])
}
run("xcrun",["lipo","-create","native-arm64","native-x86_64","-output","native-universal"])
for (const arch of ["arm64","universal"]) {
  const [dest] = await packager({
    dir, out:resolve("package"), name:productName, platform:"darwin", arch,
    appVersion:version, buildVersion:"22", appBundleId:"fun.deepocean.jingyu.pet",
    executableName:"Jingyu", icon:resolve("Whale.icns"), electronVersion:pkg.devDependencies.electron,
    extendInfo:{LSUIElement:true, NSHighResolutionCapable:true, JingyuRevision:revision,
      NSScreenCaptureUsageDescription:"开启看屏幕搭话后，在本机识别画面主题。"},
    prune:false, asar:false, overwrite:true
  })
  const app = join(dest,productName+".app")
  const helper = join(app,"Contents/Helpers/JingyuNative")
  const bin = join(app,"Contents/MacOS/Jingyu")
  mkdirSync(join(app,"Contents/Helpers"), {recursive:true})
  copyFileSync("native-"+arch,helper)
  chmodSync(helper,0o755)
  copyFileSync("Whale.icns",join(app,"Contents/Resources/Whale.icns"))
  run("plutil",["-extract","LSMinimumSystemVersion","raw","-o","-", join(app,"Contents/Info.plist")])
  run("codesign",["--force","--timestamp=none","--sign","-",helper])
  run("codesign",["--force","--deep","--timestamp=none","--sign","-",app])
  run("codesign",["--verify","--strict","--deep","--all-architectures",app])
  const cpus = arch === "arm64" ? ["arm64"] : ["arm64","x86_64"]
  for (const file of [bin,helper,join(app,"Contents/Frameworks/Electron Framework.framework/Electron Framework")])
    run("xcrun",["lipo",file,"-verify_arch", ...cpus])
  if (arch === "universal" || process.arch === "arm64") {
    run(helper,["--test"])
    run(bin,["--verify-desktop"],{timeout:60000,env:{...process.env,JINGYU_DECK:shot}})
  }
  if (arch === "arm64") {
    run("ditto",["-c","-k","--keepParent",app,zip])
    run("ditto",["-x","-k",zip,"unpacked"])
    run("codesign",["--verify","--deep","--strict","unpacked/"+productName+".app"])
  } else {
    run("dmgbuild",["-s","desktop/mac/installer/layout.py","-D","app="+app,"-D",
      "background="+resolve("background.png"),productName+" "+version,dmg])
    run("bash",["desktop/mac/installer/verify.sh",dmg,version,revision])
  }
}
