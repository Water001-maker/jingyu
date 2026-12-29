// Offline pixel art and legacy rendering tests, using the project's TypeScript dependency.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import ts from "typescript"

function load(file, shared) {
  const source = readFileSync(new URL("../app/" + file + ".ts", import.meta.url), "utf8")
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const loaded = {}
  Function(
    "exports",
    "require",
    js,
  )(loaded, (name) => {
    assert.equal(name, "./whale-look")
    return shared
  })
  return loaded
}
const shared = load("whale-look")
const { paintOptions, decodeLook, lookPrefix } = shared
const { whaleSrc, whaleBackground } = load("whale-sprite", shared)
const legacy = "whale:v1:000314acdc2543"
const upgraded = lookPrefix + legacy.slice(-14)
assert.equal(decodeLook(legacy).version, 1)
assert.equal(decodeLook(upgraded).version, 2)
assert.deepEqual(decodeLook(legacy).features, decodeLook(upgraded).features)
const oldImage = whaleSrc(0, legacy)
const newImage = whaleSrc(0, upgraded)
assert.match(oldImage, /^data:image\/svg/)
assert.notEqual(oldImage, newImage)
const shapes = new Set(Array.from({ length: 16 }, (_, seed) =>
  whaleSrc(0, lookPrefix + "000314" + seed.toString(16).padStart(8, "0")),
))
assert.equal(shapes.size, 16)
for (let i = 0; i < 100; i++) whaleSrc(0, lookPrefix + "000314" + i.toString(16).padStart(8, "0"))
assert.equal(whaleSrc(3, legacy), oldImage)
assert.equal(whaleSrc(3, upgraded), newImage)
console.log("PASS · legacy variants, stable v1/v2 rendering after cache eviction")

for (const bad of [
  undefined,
  null,
  [],
  "data:image/jpeg;base64,/9j/AA",
  "whale:v3:000314acdc2543",
  lookPrefix + "000000",
  lookPrefix + "0000000000000G",
  lookPrefix + "00000000000000\n",
  "<svg/>",
]) {
  assert.equal(decodeLook(bad), null)
  assert.equal(whaleSrc(3, bad), "/buddy3.svg")
}
const features = [0, 0, 0, 0, 0, 0]
const base = lookPrefix + "00000001234567"
assert.deepEqual(decodeLook(base).features, features)
assert.equal(whaleSrc(0, base), whaleSrc(3, base))
assert.notEqual(whaleSrc(0, lookPrefix + "00000000000000"), whaleSrc(0, lookPrefix + "000000ffffffff"))
for (const [i, options] of paintOptions.entries()) {
  const images = new Set()
  for (const j of options.keys()) {
    const look = features.slice()
    look[i] = j
    const code = lookPrefix + look.map((v) => v.toString(16)).join("") + "004d3fa0"
    assert.deepEqual(decodeLook(code).features, look)
    assert.match(whaleBackground(code), /^#[0-9a-f]{6}$/)
    const src = whaleSrc(0, code)
    assert.match(src, /^data:image\/svg\+xml;charset=utf-8,/)
    const svg = decodeURIComponent(src.slice(src.indexOf(",") + 1))
    assert.match(svg, /^<svg .*viewBox="0 0 64 52".*<\/svg>$/)
    assert.doesNotMatch(svg, /undefined|NaN|script|href|<text|<image|喵|薄荷/)
    images.add(src)
  }
  assert.equal(images.size, options.length)
  const outOfRange = features.slice()
  outOfRange[i] = options.length
  assert.equal(decodeLook(lookPrefix + outOfRange.map(v => v.toString(16)).join("") + "00000000"), null)
}
console.log("PASS · stable rendering, all 54 design options, variant markings, strict decoding and safe fallback")

// A full image is independent of the built-in whale designs. Check runs at
// both edges of a row, repeated colours, blank space and opaque black.
const { decodeArt } = shared
const pixels = "A".repeat(13) + "BBB" + "BBCC" + "A".repeat(16 * 17 - 21) + "D"
const art = "whale:art1:16:17:00000076bfff133355000000:" + pixels
assert.deepEqual(decodeArt(art), {
  width: 16, height: 17, palette: ["000000", "76bfff", "133355", "000000"], pixels,
})
assert.equal(decodeLook(art), null)
assert.match(whaleBackground(art), /^#[0-9a-f]{6}$/)
assert.equal(whaleSrc(0, art), whaleSrc(3, art))
const artSvg = decodeURIComponent(whaleSrc(0, art).split(",")[1])
assert.match(artSvg, /width="18" height="17" viewBox="0 0 16 17" shape-rendering="crispEdges"/)
assert.match(artSvg, /stroke="#76bfff" d="M13 0h3M0 1h2"/)
assert.match(artSvg, /stroke="#133355" d="M2 1h2"/)
assert.match(artSvg, /stroke="#000000" d="M15 16h1"/)
assert.equal(artSvg.match(/<path /g).length, 3)
assert.doesNotMatch(artSvg, /<rect|<image|<text|script|href|undefined|NaN/)
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
const colors = Array.from({ length: 64 }, (_, n) => n.toString(16).padStart(6, "0")).join("")
const largest = "whale:art1:64:64:" + colors + ":" + alphabet.repeat(64)
assert.equal(decodeArt(largest).palette.length, 64)
assert.equal(decodeURIComponent(whaleSrc(0, largest)).match(/<path /g).length, 63)
const smallest = "whale:art1:16:16:000000abcdef:" + "B".repeat(256)
assert.ok(decodeArt(smallest))
for (const bad of [
  null, undefined, [], {}, "whale:v2:000314acdc2543", "data:image/jpeg;base64,/9j/AA",
  art.replace("art1", "art2"), art.replace(":16:", ":016:"), art.replace(":16:", ":1e1:"),
  "whale:art1:15:16:000000ffffff:" + "B".repeat(15 * 16),
  "whale:art1:16:65:000000ffffff:" + "B".repeat(16 * 65),
  smallest.replace("000000", "123456"), smallest.replace("abcdef", "ABCDEF"),
  smallest.replace("abcdef", "abc"), smallest.replace("abcdef", "<svg/>"),
  smallest.replace("abcdef", "ffffff".repeat(64)), smallest.replaceAll("B", "A"),
  smallest.slice(0, -1), smallest + "A", smallest + "\n",
  ...["C", "@", "+", "/", "\n", ":", "_"].map(token => smallest.slice(0, -1) + token),
]) {
  assert.equal(decodeArt(bad), null)
  if (decodeLook(bad)) continue
  assert.equal(whaleBackground(bad), undefined)
  assert.equal(whaleSrc(2, bad), "/buddy2.svg")
}
console.log("PASS · full indexed art, transparent pixels, palette bounds and invalid input fallback")
