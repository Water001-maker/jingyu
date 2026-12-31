import "./compile.mjs"
import { createRequire } from "node:module"
import { dirname, join, resolve, relative } from "node:path"
import {
  cpSync,
  mkdirSync,
  rmSync,
  readFileSync,
  writeFileSync,
  createWriteStream,
  readdirSync,
} from "node:fs"
import { pipeline } from "node:stream/promises"
import { ZipFile } from "yazl"
import { NtExecutable, NtExecutableResource, Data, Resource } from "resedit"
import sharp from "sharp"
if (process.platform !== "win32" || process.arch !== "x64") throw Error("Use Windows x64 to package this app")
const require = createRequire(import.meta.url)
const { version, main, productName, name } = require("./package.json")
const binary = require("electron")
// A release can be staged separately from a running development build.
const out = resolve(process.env.JINGYU_DESKTOP_OUT || "../../outputs")
const folder = productName + "-Windows-x64"
const target = join(out, folder),
  app = join(target, "resources/app")
mkdirSync(app, { recursive: true })
rmSync(join(app, "puppy.mjs"), { force: true })
for (const legacy of ["Courier.png", "Letter.png"]) rmSync(join(app, "assets", legacy), { force: true })
cpSync(dirname(binary), target, {
  recursive: true,
  filter: (file) => file !== binary && !file.endsWith("default_app.asar"),
})
for (const f of [
  "index.html",
  "pet.css",
  "main.cjs",
  "mode.cjs",
  "coast.mjs",
  "preload.cjs",
  "bay.cjs",
  "atelier.mjs",
  "atlas-library.mjs",
  "atlas.mjs",
  "generation.cjs",
  "painter.cjs",
  "art/mist.png",
  "art/drum.png",
  "pet.mjs",
  "viewport.mjs",
  "conversation.mjs",
  "stage.mjs",
  "games.mjs",
  "art.mjs",
  "sprites.mjs",
  "kitten.mjs",
  "art/cat-guide.png",
  "art/cat-cow.png",
  "art/cat-rag.png",
  "art/cat-rex.png",
  "pose-mesh.mjs",
  "stride.mjs",
  "gait-fit.mjs",
  "touch.mjs",
  "art/reactions.png",
  "art/explorer.png",
  "art/stargazer.png",
  "profile.cjs",
  "identity.mjs",
  "art/sea-courier.png",
  "behavior.mjs",
  "panels.mjs",
  "school.mjs",
  "school-play.mjs",
  "trio.mjs",
  "assets/buddy5.svg",
  "assets/buddy6.svg",
  "assets/blue.png",
  "assets/art.mjs",
  "assets/activity.exe",
  "assets/scene.exe",
]) {
  cpSync(f, join(app, f), { recursive: true })
}
for(let i=0;i<=8;i++)cpSync("../../public/buddy"+i+".svg",join(app,"assets/buddy"+i+".svg"))
writeFileSync(join(app, "package.json"), JSON.stringify({ version, main, productName, name }))
const exe = NtExecutable.from(readFileSync(binary), { ignoreCert: true })
const res = NtExecutableResource.from(exe)
const icons = await Promise.all(
  [16, 24, 32, 48, 64, 128, 256].map(async (size) => {
    const png = await sharp("assets/blue.png")
      .resize(size, size, { fit: "contain", kernel: "nearest", background: "#00000000" })
      .png()
      .toBuffer()
    return new Data.RawIconItem(png, size, size, 32)
  }),
)
for (const group of Resource.IconGroupEntry.fromEntries(res.entries)) {
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang, icons)
}
for (const info of Resource.VersionInfo.fromEntries(res.entries)) {
  info.setFileVersion(version)
  info.setProductVersion(version)
  for (const lang of info.getAllLanguagesForStringValues()) {
    info.setStringValues(lang, {
      ProductName: productName,
      FileDescription: productName,
      CompanyName: "鲸语",
      OriginalFilename: productName + ".exe",
      InternalName: name,
    })
  }
  info.outputToResourceEntries(res.entries)
}
res.outputResource(exe)
writeFileSync(join(target, productName + ".exe"), Buffer.from(exe.generate()))
cpSync("README.md", join(target, "使用说明.md"))
const archive = join(out, folder + ".zip")
// The bundled Windows tar can emit local codepage names without the UTF-8 flag.
const zip = new ZipFile()
const done = pipeline(zip.outputStream, createWriteStream(archive))
zip.on("error", (err) => zip.outputStream.destroy(err))
for (const f of readdirSync(target, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue
  const file = join(f.parentPath, f.name)
  zip.addFile(file, relative(out, file), { compressionLevel: 5 })
}
zip.end()
await done
console.log(archive)
