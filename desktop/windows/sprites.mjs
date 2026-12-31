import { drawStride } from "./stride.mjs"
import { drawStanding } from "./pose-mesh.mjs"
// Pixel poses share a baseline at y=12. A foot is drawn only once, never
// composited over the standing frame. Parts are placed on integer grid points.
import data from "./assets/art.mjs"
const colors = data.palette
const round = Math.round
const sin = Math.sin
function tools(c) {
  const box = (x, y, w, h, key) => {
    c.fillStyle = colors[key]
    c.fillRect(round(x), round(y), w, h)
  }
  const stamp = (rows, x, y) => {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] !== ".") box(x + i, y + j, 1, 1, row[i])
    })
  }
  return { box, stamp }
}
const heads = new Map()
function face(form, closed) {
  const id = form + closed
  if (!heads.has(id)) {
    const rows = data.friends[form === "cat" ? 10 : 11].map((row) =>
      row.replaceAll("EE", closed ? "dd" : "nW").replaceAll("GG", closed ? "ww" : "nn"),
    )
    heads.set(id, rows)
  }
  return heads.get(id)
}
const paw = [".nnn.", "nwwwn", "nwiin", ".nnn."]

// Each frame has its own trim rectangle and a body anchor. Align her torso,
// not the bounding box of the trailing hair. Feet share the same baseline.
const frames = [
  [55, 10, 265, 344, 199],
  [417, 10, 266, 344, 561],
  [779, 10, 266, 344, 923],
  [1142, 10, 265, 344, 1286],
  [66, 374, 267, 310, 158],
  [429, 374, 269, 314, 521],
  [792, 374, 277, 308, 886],
  [1154, 374, 274, 314, 1249],
  [32, 750, 310, 311, 192],
  [406, 730, 302, 283, 495],
  [781, 733, 263, 344, 923],
  [1138, 733, 277, 344, 1281],
]
let courier, reactions, star, explorer
export async function prepareCourier() {
  courier = new Image()
  courier.src = "art/sea-courier.png"
  reactions = new Image()
  reactions.src = "art/reactions.png"
  star = new Image()
  star.src = "art/stargazer.png"
  explorer = new Image()
  explorer.src = "art/explorer.png"
  await Promise.all([courier, reactions, star, explorer].map((img) => img.decode()))
  if (courier.naturalWidth !== 1448 || courier.naturalHeight !== 1086)
    throw Error("Unexpected courier sheet size")
}
function courierPose({ design, closed, rest, walk, phase, wave, act, progress, t, airborne, held }) {
  if (rest > 0.52) return 8
  if (airborne) return 9
  if (walk) return 4 + (Math.floor((phase * 2) / Math.PI) % 4)
  if (held) return 3
  if (closed || rest > 0.08) return 1
  if (wave > 0.05) return 2
  if (act === "hum" && progress > 0.05 && progress < 0.95) return 11
  if (act === "bubbles") return 10
  if (act === "star" && progress > 0.6 && progress < 0.95) return 3
  if (!act && t > 0) {
    const cycle = 12 * (design?.pace || 1)
    const delay = t % cycle
    if (delay > cycle - 1.9) return 3
    if (delay > cycle * 0.42 && delay < cycle * 0.42 + 0.8) return design?.nature === "lively" ? 2 : 15
  }
  return 0
}
// New grip frames pivot at the hair tuft. Standing and crouching align at the soles.
const reactionsAtlas = [
  [122, 5, 411, 604, 332, 122],
  [656, 5, 521, 565, 926, 114],
  [61, 700, 538, 500, 344, 100],
  [708, 658, 460, 560, 946, 112],
]
// The last rows of these two atlases contain the same four reactions.
// Rectangle, torso x and displayed height are registered per pose.
const starRects = [
  [66, 5, 198, 305, 172],
  [380, 5, 197, 305, 485],
  [693, 5, 198, 305, 798],
  [1008, 5, 197, 305, 1112],
  [57, 323, 217, 288, 134],
  [376, 324, 215, 290, 448],
  [690, 323, 218, 287, 762],
  [1003, 323, 216, 291, 1074],
  [53, 653, 226, 276, 164],
  [375, 629, 209, 265, 444],
  [693, 632, 199, 304, 800],
  [1008, 632, 208, 304, 1112],
  [65, 946, 202, 294, 169],
  [375, 948, 211, 278, 480],
  [681, 970, 223, 274, 792],
  [1008, 945, 202, 306, 1110],
]
const explorerRects = [
  [71, 4, 212, 304, 160],
  [384, 4, 212, 305, 474],
  [698, 4, 212, 304, 787],
  [1012, 4, 212, 304, 1102],
  [47, 322, 240, 297, 126],
  [368, 322, 232, 297, 439],
  [674, 322, 239, 297, 752],
  [995, 322, 232, 297, 1067],
  [62, 645, 206, 285, 161],
  [367, 635, 236, 274, 437],
  [698, 633, 213, 301, 790],
  [1006, 633, 221, 301, 1109],
  [63, 943, 221, 298, 157],
  [360, 943, 244, 274, 466],
  [692, 959, 227, 275, 789],
  [1017, 943, 204, 301, 1109],
]

// Apply one shared palette to the entire active animation set. Select only
// saturated hair and cloth hues, preserving faces, outlines and highlights.
function shade(ctx, design) {
  if (design.tint == null) return
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  const buf = pixels.data
  for (let i = 0; i < buf.length; i += 4) {
    if (!buf[i + 3]) continue
    const r = buf[i],
      g = buf[i + 1],
      b = buf[i + 2],
      max = Math.max(r, g, b),
      min = Math.min(r, g, b),
      d = max - min
    if (d < 12 || max < 40) continue
    const hue = ((max === r ? (g - b) / d : max === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360
    const hair = design.role === 2 ? hue > 300 && hue < 355 : hue >= 210 && hue < 298
    const accent = hue >= 150 && hue < 210
    if (!hair && !accent) continue
    const target =
      design.tint + (accent ? -55 : 0) + (hue - (accent ? 175 : design.role === 2 ? 338 : 250)) * 0.35
    const light = (max + min) / 2
    const l = light + design.light * (255 - light) * Math.min(1, (max - 40) / 120)
    const delta = Math.min(l, 255 - l, d * 0.57 * design.intensity)
    for (let ch = 0; ch < 3; ch++) {
      const k = (target / 30 + 12 + [0, 8, 4][ch]) % 12
      buf[i + ch] = l - delta * Math.max(-1, Math.min(1, k - 3, 9 - k))
    }
  }
  ctx.putImageData(pixels, 0, 0)
}
let current
function assemble(design) {
  const role = design.role
  const key = [role, design.tint, design.intensity, design.light].join()
  if (current?.key === key) return current
  const canvas = document.createElement("canvas")
  canvas.width = 4 * 288
  canvas.height = 4 * 272
  const c = canvas.getContext("2d", { willReadFrequently: true })
  c.imageSmoothingQuality = "high"
  const sources = role === 1 ? starRects : role === 2 ? explorerRects : [...frames, ...reactionsAtlas]
  for (const [i, [x, y, w, h, pivot, height]] of sources.entries()) {
    const grip = i === 12 || i === 13
    const ht = height || round((h * 112) / (role ? 305 : 344))
    const src = role === 1 ? star : role === 2 ? explorer : i >= 12 ? reactions : courier
    const cx = (i % 4) * 288 + 144,
      cy = Math.floor(i / 4) * 272 + 144
    const scale = (ht / h) * 2
    const top = cy + (grip ? -124 : (48 - ht) * 2)
    c.drawImage(
      src,
      x - 1,
      y - 1,
      w + 2,
      h + 2,
      cx + round((x - pivot) * scale) - scale,
      top - scale,
      (w + 2) * scale,
      (h + 2) * scale,
    )
  }
  shade(c, design)
  current = { key, canvas }
  return current
}
function drawCourier(c, pose) {
  const r = pose.touch
  let idx
  if (r?.kind === "lift") idx = r.kick ? 13 : 12
  else if (r?.kind === "land") idx = 14
  else if (r?.kind === "head") idx = 15
  else if (r?.kind === "feet") idx = 9
  else if (r?.kind === "tap") idx = 3
  else if (r?.kind === "again") idx = 2
  else idx = courierPose(pose)
  const canvas = pose.design?.atlas || assemble(pose.design || { role: 0 }).canvas
  if (idx >= 4 && idx <= 7 && drawStride(c, canvas, pose.phase, pose.stride)) return
  c.imageSmoothingEnabled = true
  c.imageSmoothingQuality = "high"
  const standing = drawStanding(canvas, idx, pose)
  if (idx === 8) c.translate(0, round(pose.beat * 0.7))
  else if (idx < 4 || idx === 10 || idx === 11) {
    c.translate(standing ? 0 : round(pose.dx * 2), -pose.dance * 2)
    if (idx === 2) c.rotate((pose.wave - 0.55) * 0.08)
    if (idx === 11) c.rotate(0.065 * sin(pose.progress * 8 * Math.PI))
  }
  if (standing) return c.drawImage(standing, -72, -72, 144, 136)
  c.drawImage(canvas, (idx % 4) * 288, Math.floor(idx / 4) * 272, 288, 272, -72, -72, 144, 136)
}

function animal(t, form, pose) {
  const { box, stamp } = t
  const { closed, rest, walk, phase, wave, dx, dy, dance, beat } = pose
  const cat = form === "cat",
    sit = rest > 0.5
  const stride = walk ? sin(phase) : 0
  const y = round(rest * 3) - dance - (walk ? round(Math.abs(stride)) : 0)
  stamp(data.friends[cat ? 4 : 5], 5, (sit ? 0 : -2) + round(beat * (sit ? 0.45 : 1)))
  if (sit) {
    stamp(data.friends[6].slice(0, 8), -6, 3)
    stamp(paw, 5, 8)
  } else {
    stamp(data.friends[6].slice(0, 8), -7, 1 + y)
    for (const side of [-1, 1]) {
      const lift = walk ? round(Math.max(0, side * Math.cos(phase)) * 2) : 0
      const x0 = side < 0 ? -7 : 2
      const reach = side < 0 && wave > 0
      const x = x0 + round(stride * side * 2)
      box(x0 + round(stride * side), 6 + y, 4, 4, "n")
      box(x0 + round(stride * side) + 1, 6 + y, 2, 3, side < 0 ? "w" : "y")
      if (!reach) stamp(paw, x, pose.airborne ? 6 : 8 - lift)
    }
    stamp(data.friends[9], -8, 2 + y)
  }
  const headY = -10 + y + round(dy) + (sit ? 2 + round(0.55 * beat) : 0)
  stamp(face(form, closed), -13 + round(dx), headY)
  if (sit) {
    stamp(paw, -10, 8)
    stamp(paw, -4, 8)
  }
  if (!sit && wave > 0) stamp(paw, -11, round(5 - 3 * wave))
}
export function drawFriend(c, form, pose) {
  c.save()
  if (form === "sailor") drawCourier(c, pose)
  else {
    c.scale(4, 4)
    animal(tools(c), form, pose)
  }
  c.restore()
}
