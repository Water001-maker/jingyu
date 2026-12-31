// Export the existing pixel grids at build time.
// No Apple SDK, duplicate portrait files or runtime source parsing needed.
import { readFileSync, mkdirSync, copyFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"
import { join } from "node:path"

const root = fileURLToPath(new URL(".", import.meta.url))
const source = (name) => readFileSync(join(root, "../mac", name + ".swift"), "utf8")
const arcade = source("ArcadeArt")
const palette = Object.fromEntries(
  Array.from(arcade.matchAll(/"(.)": 0x([a-f0-9]{6})/g), (m) => [m[1], "#" + m[2]]),
)
function grids(s) {
  return Array.from(s.matchAll(/\[\s*"([.a-zW\\()]+)"[\s\S]*?\]/g), (m) =>
    Array.from(m[0].matchAll(/"([^"]+)"/g), (r) =>
      r[1].replaceAll("\\(eye)", "EE").replaceAll("\\(glint)", "GG"),
    ),
  )
}
const friends = grids(source("Forms").split("let eye =")[1].split("let tile =")[0])
const [crab, spark, spiky, shell] = grids(source("BeachArt"))
const [pearl, starfish, crate] = grids(arcade.split("func pearl(")[1])
const tiles = { crab, spark, spiky, shell, pearl, starfish, crate }
assert.equal(friends.length, 8, "Mac pixel sprite layout changed")
for (const rows of [...friends, ...Object.values(tiles)]) {
  assert(rows.length > 0 && rows.every((r) => r.length === rows[0].length))
  for (const c of rows.join("")) assert(c in palette || ".EG".includes(c))
}
const data = { friends, tiles, palette }
assert(!JSON.stringify(data).includes("\\#("))
const dir = join(root, "assets")
mkdirSync(dir, { recursive: true })
copyFileSync(join(root, "../../public/blue-spout.png"), join(dir, "blue.png"))
writeFileSync(join(dir, "art.mjs"), "export default " + JSON.stringify(data) + "\n")
for (const name of ["buddy5.svg", "buddy6.svg"]) {
  copyFileSync(join(root, "../../public", name), join(dir, name))
}
const stories = JSON.parse(readFileSync(join(root, "../school.json"), "utf8"))
writeFileSync(join(dir, "school.mjs"), "export default " + JSON.stringify(stories) + "\n")
