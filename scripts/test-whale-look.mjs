// Offline rendering and classification tests, using the project's TypeScript dependency.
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
const { paintOptions, decodeLook, encodeLook, lookPrefix } = shared
const { localLooks } = load("whale-inspiration", shared)
const { whaleSrc, whaleBackground } = load("whale-sprite", shared)
const cat = {
  name: "喵！",
  voice: "说话清爽简短，爱听海边的故事。记得细节，不确定时就直说。",
  persona: "你是薄荷湾里一只俏皮可爱的二次元小鲸鱼。爱追番，会接梗，喜欢画漫画，开心时会说喵。",
  bio: "住在薄荷色的海湾，把每天听到的好故事装进贝壳。",
  traits: ["爱讲故事", "可爱"],
}
const primary = (draft) => decodeLook(localLooks(draft)[0]).features.map((v, i) => paintOptions[i][v])
assert.deepEqual(primary(cat).slice(0, 4), ["薄荷", "猫耳", "贝壳", "星星眼"])
const neutral = { name: "噜噜", voice: "嗯", bio: "", persona: "", traits: [] }
assert.equal(primary({ ...neutral, voice: "理性而严肃" })[3], "认真脸")
assert.equal(primary({ ...neutral, persona: "森林里负责种花的园丁" })[1], "嫩芽")
assert.equal(primary({ ...neutral, traits: ["技术控"] })[1], "护目镜")
assert.equal(primary({ ...neutral, bio: "在北极冰川等雪花" })[0], "冰川")
assert.equal(primary({ ...neutral, name: "小猫咪" })[1], "猫耳")
for (const profile of [cat, neutral, { ...neutral, name: "月亮", voice: "安静" }]) {
  for (let i = 0; i < 20; i++) {
    const choices = localLooks(profile, i > 0)
    assert.equal(choices.length, 3)
    assert.equal(new Set(choices.map((k) => decodeLook(k).features.slice(0, 2).join())).size, 3)
  }
}
console.log("PASS · name, voice, bio, persona, tags and distinct alternatives")

for (const bad of [
  undefined,
  null,
  [],
  "data:image/jpeg;base64,/9j/AA",
  lookPrefix + "000000",
  lookPrefix + "0000000000000G",
  lookPrefix + "00000000000000\n",
  "<svg/>",
]) {
  assert.equal(decodeLook(bad), null)
  assert.equal(whaleSrc(3, bad), "/buddy3.svg")
}
const features = [0, 0, 0, 0, 0, 0]
const base = encodeLook(features)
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
  assert.equal(decodeLook(encodeLook(outOfRange)), null)
}
console.log("PASS · stable rendering, all 54 design options, variant markings, strict decoding and safe fallback")
