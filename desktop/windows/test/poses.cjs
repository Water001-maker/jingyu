/* eslint-disable @typescript-eslint/no-require-imports -- Electron test only */
const fs = require("node:fs")
const path = require("node:path")
const sharp = require("sharp")

// Use the real renderer with a fixed animation clock and no desktop capture.
async function sample() {
  const { portrait, effects, setAvatar, s } = window.fixture
  const sheet = document.createElement("canvas")
  sheet.width = 7 * 178
  sheet.height = 4 * 160
  const ctx = sheet.getContext("2d")
  ctx.fillStyle = "#ecf4fa"
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  const sprite = document.createElement("canvas")
  sprite.width = 200
  sprite.height = 184
  const c = sprite.getContext("2d")
  const render = (form, overrides) => {
    c.resetTransform()
    c.clearRect(0, 0, 200, 184)
    c.translate(100, 92)
    const pose = { form, t: 1.1, phase: 0, effort: 0, progress: 0.5, act: "", ...overrides }
    portrait(c, { form, design: pose.design, catPreview: pose.catPreview }, pose)
    effects(c, pose)
  }
  // At full extension both feet are airborne. All other sampled phases
  // include a planted boot, whose sole must remain on the baseline.
  function checkFeet(bottom, inFlight) {
    if (inFlight ? bottom < 131 || bottom >= 138 : Math.abs(bottom - 139) > 1)
      throw Error("Unexpected foot height " + bottom + (inFlight ? " in flight" : " on ground"))
  }
  const poses = [
    {},
    { act: "nap" },
    { effort: 1, t: 0.12, phase: Math.PI / 2, running: true },
    { effort: 1, t: 0.26, phase: Math.PI * 1.5, running: true },
    { act: "hello", t: 1.45 },
    { act: "bubbles" },
    { act: "star", progress: 0.25 },
  ]
  const forms = ["whale", "sailor", "cat", "whale"]
  const cycles = document.createElement("canvas")
  cycles.width = 8 * 138
  cycles.height = 3 * 122
  const check = cycles.getContext("2d")
  check.fillStyle = "#f4f8ff"
  check.fillRect(0, 0, cycles.width, cycles.height)
  const animated = document.createElement("canvas")
  const a = animated.getContext("2d")
  animated.width = 600
  animated.height = 348 * 48
  const clips = ["nap", "run", "hello"]
  for (const [i, form] of forms.entries()) {
    if (i === 3) await setAvatar(s.pet.avatar)
    if (i === 0) await setAvatar()
    poses.forEach((pose, j) => {
      render(form, pose)
      ctx.drawImage(sprite, 178 * j - 11, 160 * i - 6)
    })
    if (i < 3)
      for (let f = 0; f < 8; f++) {
        render(form, { t: f / 16, phase: (Math.PI * f) / 4, running: true, effort: 1 })
        const base = i * 122 + 109
        check.fillStyle = "#b9d8ea"
        check.fillRect(138 * f, base, 138, 1)
        check.drawImage(sprite, 138 * f - 31, base - 140)
        if (form === "sailor") {
          const bytes = c.getImageData(0, 0, 200, 184).data
          let bottom = -1
          for (let j = 3; j < bytes.length; j += 4) if (bytes[j] > 128) bottom = Math.floor(j / 800)
          checkFeet(bottom, f % 4 === 0)
        }
      }
    if (i === 0) {
      render(form, { act: "nap", asleep: true, t: 0 })
      const pixels = c.getImageData(0, 0, 200, 184).data
      let water = 0,
        eye = 0
      for (let j = 0; j < pixels.length; j += 4) {
        const rgb = (pixels[j] << 16) + (pixels[j + 1] << 8) + pixels[j + 2]
        if (rgb === 0x3c94d4) water++
        if (rgb === 0x0d1d39 && (j / 4) % 200 > 58 && Math.floor(j / 800) < 115) eye++
      }
      if (water || eye) throw Error("Whale still awake " + [water, eye])
    }
    if (i > 1) continue
    for (let f = 0; f < 48; f++) {
      const t = f / 16
      clips.forEach((act, j) => {
        const run = act === "run"
        render(form, {
          t,
          act: run ? "" : act,
          phase: Math.PI * 4 * t,
          progress: act === "nap" ? 0.23 + (0.54 * f) / 48 : f / 48,
          effort: run ? 1 : 0,
          running: run,
        })
        a.drawImage(sprite, 200 * j, 348 * f + 174 * i - 4)
      })
    }
  }
  const proof = document.createElement("canvas")
  proof.width = 4 * 176
  proof.height = 3 * 164
  const proofCtx = proof.getContext("2d")
  proofCtx.fillStyle = "#f0f6ff"
  proofCtx.fillRect(0, 0, proof.width, proof.height)
  const posesToCheck = [
    {},
    { t: 4.2 },
    { act: "hello" },
    { held: true },
    ...[0, 1, 2, 3].map((i) => ({ phase: ((i + 0.1) * Math.PI) / 2, running: true, effort: 1 })),
    { act: "nap" },
    { airborne: true },
    { act: "bubbles" },
    { act: "hum" },
  ]
  const unique = new Set()
  for (const [i, p] of posesToCheck.entries()) {
    render("sailor", p)
    const rgba = c.getImageData(0, 0, 200, 184).data
    let ink = 0
    for (let k = 3; k < rgba.length; k += 4) {
      if (rgba[k] < 128) continue
      const x = Math.floor(k / 4) % 200,
        y = Math.floor(k / 800)
      if (x === 0 || x === 199 || y === 0 || y === 183) throw Error("Clipped courier: " + i)
      ink++
    }
    if (ink < 3500) throw Error("Missing sprite: " + i)
    unique.add(sprite.toDataURL())
    proofCtx.drawImage(sprite, 176 * (i % 4) - 12, 164 * Math.floor(i / 4) - 2)
  }
  if (unique.size !== 12) throw Error("Courier frames missing")
  const cast = document.createElement("canvas")
  cast.width = 600
  cast.height = 184 * 80
  const castCtx = cast.getContext("2d")
  const samples = document.createElement("canvas")
  samples.width = 8 * 156
  samples.height = 6 * 150
  const album = samples.getContext("2d")
  album.fillStyle = "#eaf4fa"
  album.fillRect(0, 0, samples.width, samples.height)
  const more = [
    ...posesToCheck,
    { touch: { kind: "lift" } },
    { touch: { kind: "lift", kick: true, tilt: 0.32 } },
    { touch: { kind: "land" } },
    { touch: { kind: "head" } },
  ]
  for (let role = 0; role < 3; role++) {
    const design = window.fixture.identity({
      id: "example" + role,
      temperament: ["calm", "curious", "lively"][role],
      design: { role, hue: [0, 1, 3][role] },
    })
    if (role > 0) {
      const { prepareSet } = await import("./atlas.mjs")
      design.atlas = await prepareSet(role === 1 ? "art/mist.png" : "art/drum.png")
    }
    const variants = new Set()
    for (const [i, p] of more.entries()) {
      render("sailor", { design, ...p })
      const px = c.getImageData(0, 0, 200, 184).data
      let bottom = 0,
        count = 0
      for (let k = 3; k < px.length; k += 4)
        if (px[k] > 127) {
          count++
          const x = (k >>> 2) % 200,
            y = Math.floor(k / 800)
          if (!x || x === 199 || !y || y === 183) throw Error("Cut off " + [role, i])
          bottom = y
        }
      if (count < 3000) throw Error("Empty frame " + [role, i, count])
      if (i >= 4 && i < 8) checkFeet(bottom, i % 2 === 0)
      variants.add(sprite.toDataURL())
      album.drawImage(sprite, 156 * (i % 8) - 22, 150 * (role * 2 + Math.floor(i / 8)) - 8)
    }
    if (variants.size !== 16) throw Error("Duplicate pose " + [role, variants.size])
    for (let f = 0; f < 80; f++) {
      const t = f / 16
      const p =
        f < 10
          ? {}
          : f < 34
            ? { running: true, effort: 1, phase: t * 4 * Math.PI }
            : f < 41
              ? { touch: { kind: "head" } }
              : f < 60
                ? { touch: { kind: "lift", kick: f % 8 > 3, tilt: 0.34 * Math.sin((f - 41) * 0.47) } }
                : f < 63
                  ? { touch: { kind: "land" } }
                  : f < 68
                    ? {}
                    : { act: "nap", progress: (f - 68) / 14 }
      render("sailor", { design, t, ...p })
      castCtx.drawImage(sprite, 200 * role, 184 * f)
    }
  }
  const cats = document.createElement("canvas")
  cats.width = 600
  cats.height = 160 * 96
  const cc = cats.getContext("2d")
  for (let f = 0; f < 96; f++) {
    const t = f / 16
    for (let i = 0; i < 3; i++) {
      const act = [
        ["wand", "yarn", "groom"],
        ["wash", "groom", "wand"],
        ["yarn", "wand", "wash"],
      ][Math.floor(f / 32)][i]
      render("cat", { catPreview: i, act, t, progress: (f % 32) / 32 })
      cc.drawImage(sprite, i * 200, f * 160 - 12)
    }
  }
  return [
    cats.toDataURL(),
    cast.toDataURL(),
    samples.toDataURL(),
    sheet.toDataURL(),
    animated.toDataURL(),
    cycles.toDataURL(),
    proof.toDataURL(),
  ]
}
exports.capture = async (js, output) => {
  const [cats, cast, album, contact, strip, cycles, proof] = (await js("(" + sample.toString() + ")()")).map(
    (url) => Buffer.from(url.split(",")[1], "base64"),
  )
  const kittens = await sharp(cats).ensureAlpha().raw().toBuffer()
  await sharp(kittens, { raw: { width: 600, height: 160 * 96, channels: 4, pageHeight: 160 } })
    .gif({ delay: 90, loop: 0, dither: 0 })
    .toFile(path.join(output, "kitten-actions.gif"))
  fs.writeFileSync(path.join(output, "courier-poses.png"), proof)
  fs.writeFileSync(path.join(output, "poses.png"), contact)
  fs.writeFileSync(path.join(output, "steps.png"), cycles)
  fs.writeFileSync(path.join(output, "ensemble.png"), album)
  const ensemble = await sharp(cast).ensureAlpha().raw().toBuffer()
  await sharp(ensemble, { raw: { width: 600, height: 184 * 80, channels: 4, pageHeight: 184 } })
    .gif({ delay: 60, loop: 0, dither: 0 })
    .toFile(path.join(output, "ensemble.gif"))
  const raw = await sharp(strip).ensureAlpha().raw().toBuffer()
  const courier = Buffer.alloc(600 * 174 * 4 * 48)
  const row = 600 * 174 * 4
  for (let i = 0; i < 48; i++) raw.copy(courier, i * row, (2 * i + 1) * row, (2 * i + 2) * row)
  await sharp(courier, { raw: { width: 600, height: 174 * 48, channels: 4, pageHeight: 174 } })
    .gif({ delay: 60, loop: 0, dither: 0 })
    .toFile(path.join(output, "courier.gif"))
  await sharp(raw, { raw: { width: 600, height: 348 * 48, channels: 4, pageHeight: 348 } })
    .gif({ delay: 60, loop: 0, dither: 0 })
    .toFile(path.join(output, "motions.gif"))
}
