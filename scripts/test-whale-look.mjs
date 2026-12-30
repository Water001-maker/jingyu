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
    if(name==="./classic-weights.json")return {default:JSON.parse(readFileSync(new URL("../app/classic-weights.json",import.meta.url)))}
    if(name==="./whale-sprite")return sprite
    if(name==="./whale-inspiration")return inspiration
    assert.equal(name, "./whale-look")
    return shared
  })
  return loaded
}
const shared = load("whale-look")
const { paintOptions, decodeLook, lookPrefix } = shared
const sprite=load("whale-sprite", shared)
const { whaleSrc, whaleBackground } = sprite
const inspiration=load("whale-inspiration",shared)
const {paintBatch}=load("whale-painter",shared)
const cat = {
  name: "喵！",
  voice: "说话清爽简短，爱听海边的故事。记得细节，不确定时就直说。",
  persona: "你是薄荷湾里一只俏皮可爱的二次元小鲸鱼。爱追番，会接梗，喜欢画漫画，开心时会说喵。",
  bio: "住在薄荷色的海湾，把每天听到的好故事装进贝壳。",
  traits: ["爱讲故事", "可爱"],
}
const primary = (draft) => inspiration.matchProfile(draft).map((axis,i)=>paintOptions[i][axis[0].index])
assert.deepEqual(primary(cat).slice(0, 4), ["薄荷", "猫耳", "贝壳", "星星眼"])
const neutral = { name: "噜噜", voice: "嗯", bio: "", persona: "", traits: [] }
assert.equal(primary({ ...neutral, voice: "理性而严肃" })[3], "认真脸")
assert.equal(primary({ ...neutral, persona: "森林里负责种花的园丁" })[1], "嫩芽")
assert.equal(primary({ ...neutral, traits: ["技术控"] })[1], "护目镜")
assert.equal(primary({ ...neutral, bio: "在北极冰川等雪花" })[0], "冰川")
assert.equal(primary({ ...neutral, name: "小猫咪" })[1], "猫耳")
for (const profile of [cat, neutral, { ...neutral, name: "月亮", voice: "安静" }]) {
  const history=[]
  for (let i=0;i<20;i++) {
    const sheet=paintBatch(profile,history)
    assert.equal(sheet.length,3)
    for(const {picture,print} of sheet){
      const art=shared.decodeArt(picture)
      assert.equal(art.width,64)
      assert.equal(art.height,52)
      for(let x=38;x<62;x++){
        const column=Array.from({length:52},(_,y)=>art.pixels[y*64+x]).join("")
        assert.doesNotMatch(column,/[^A]A+[^A]/,"gap trapped under the fluke")
      }
      assert.equal(history.slice(-18).some(p=>p.body===print.body||p.hat===print.hat),false)
      assert.match(whaleSrc(0,picture),/^data:image\/svg/)
      history.push(print)
    }
  }
}
console.log("PASS · profile cues, 60 redraws with distinct recent silhouettes and headwear")
const looks=[
  ["32d7bf","ffbe35","000010000/001222100/012333210/123222321/111111111/000111000","00100/01210/12321/01210/00100"],
  ["ff94bb","876af2","100010001/110111011/122222221/111111111","11011/12121/01110/00100"],
  ["57bfde","ffd467","00111100/01122210/11111221/00001221/00011110","11000/02100/00110/00211"]
 ]
const sketches=shared.designFromModel(looks)
const drawn=paintBatch(cat,[],sketches)
assert.throws(()=>paintBatch(cat,drawn.map(p=>p.print),sketches),/重复/)
for(const [i,{picture,print}] of drawn.entries()){
  assert.equal(print.hat,shared.silhouette(sketches[i].hat))
  assert.equal(print.mark,shared.silhouette(sketches[i].mark))
  assert.equal(shared.decodeArt(picture).palette[2],looks[i][0])
}
for(const invalid of ["000/000/000","111/111/111","11111111111111/11/11","<script>","111/121/114","110/111/110\n"]){
  assert.equal(shared.designFromModel([[...looks[0].slice(0,2),invalid,looks[0][3]],...looks.slice(1)]),null)
}
const recolored=looks[0][2].replaceAll("1","2")
assert.equal(shared.designFromModel([looks[0],looks[1],[...looks[2].slice(0,2),recolored,looks[2][3]]]),null)
console.log("PASS · freeform model pixels, exact palette, rejecting unsafe and repeated designs")
assert.deepEqual(paintBatch(cat,[]).map(p=>p.labels[1]), ["猫耳","纸船","蝴蝶结"])
const brief = {...cat,voice:"说话清爽简短，爱听海边的故事。",persona:"薄荷湾里一只俏皮可爱的二次元小鲸鱼，爱追番，喜欢画漫画，开心时会说喵。",bio:"住在薄荷色的海湾，把故事装进贝壳。",traits:["爱讲故事"]}
assert.deepEqual(paintBatch(brief,[]).map(p=>p.labels[1]), ["猫耳","纸船","蝴蝶结"])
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
let mirrored = 0
for (let i = 0; i < 300; i++) {
  const picture = lookPrefix + "000314" + i.toString(16).padStart(8, "0")
  const original = whaleSrc(0, picture)
  const expected = decodeURIComponent(original).replace('<g transform="translate(64 0) scale(-1 1)">', '<g>')
  if (expected !== decodeURIComponent(original)) mirrored++
  assert.equal(decodeURIComponent(whaleSrc(0, picture, true)), expected)
  assert.equal(whaleSrc(0, picture), original)
}
assert(mirrored > 0 && mirrored < 300)
console.log("PASS · 300 desktop sprites aligned,", mirrored, "mirrored originals preserved")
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
