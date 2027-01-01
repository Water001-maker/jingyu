import { flare } from "./trio.mjs"
import { kitten, loadKittens, previewCat } from "./kitten.mjs"
import { drawFriend, prepareCourier } from "./sprites.mjs"
import data from "./assets/art.mjs"
import { guide, shellPoint, gateGap, strikeZone } from "./games.mjs"

async function load(src) {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}
function surface(w, h) {
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  return canvas.getContext("2d")
}
function pixel(rows) {
  const c = surface(rows[0].length, rows.length)
  rows.forEach((row, y) =>
    [...row].forEach((key, x) => {
      if (key !== ".") {
        c.fillStyle = data.palette[key]
        c.fillRect(x, y, 1, 1)
      }
    }),
  )
  return c.canvas
}
const tiles = Object.fromEntries(Object.entries(data.tiles).map(([k, rows]) => [k, pixel(rows)]))
// Locate only known eye grids. Free-form uploads must keep their own artwork.
export function rig(img) {
  const aspect = img.width / img.height
  const blue = Math.abs(aspect - 64 / 48) < 0.01
  const w = blue ? 64 : Math.abs(aspect - 57 / 46) < 0.005 ? 57 : 64,
    h = blue ? 48 : w === 57 ? 46 : 52
  if (Math.abs(aspect - w / h) > 0.01) return { open: img }
  const source = surface(w, h)
  source.imageSmoothingEnabled = false
  source.drawImage(img, 0, 0, w, h)
  const rgba = source.getImageData(0, 0, w, h).data
  const hex = (x, y) => {
    const i = (y * w + x) * 4
    return rgba[i + 3] === 255 ? (rgba[i] << 16) + (rgba[i + 1] << 8) + rgba[i + 2] : -1
  }
  let x = w,
    y = h,
    endX = 0,
    endY = 0
  const ink = blue ? 0x0d1d39 : w === 57 ? 0x102951 : 0x14294d
  for (let j = blue ? 27 : 19; j < (blue ? 32 : 36); j++)
    for (let i = 7; i < 21; i++)
      if (hex(i, j) === ink) {
        x = Math.min(x, i)
        y = Math.min(y, j)
        endX = Math.max(endX, i)
        endY = Math.max(endY, j)
      }
  if (endX - x < 2 || endX - x > 6 || endY - y < 1 || endY - y > 5) return { open: img }
  const sleepy = surface(w, h)
  sleepy.drawImage(source.canvas, 0, 0)
  for (let j = y; j <= endY; j++) {
    sleepy.drawImage(source.canvas, blue ? x - 1 : endX + 1, j, 1, 1, x, j, endX - x + 1, 1)
  }
  const lid = Math.round((y + endY) / 2)
  sleepy.fillStyle = "#102950"
  sleepy.fillRect(x - 1, lid, 1, 1)
  sleepy.fillRect(x, lid + 1, endX - x + 1, 1)
  sleepy.fillRect(endX + 1, lid, 1, 1)
  const sleep = surface(w, h)
  sleep.drawImage(sleepy.canvas, 0, 0)
  if (blue) {
    sleep.clearRect(0, 0, 36, 12)
    sleep.fillStyle = "#0b254e"
    sleep.fillRect(22, 12, 1, 2)
  }
  return { open: source.canvas, blink: sleepy.canvas, sleep: sleep.canvas, cache: new Map() }
}
let original,
  avatar,
  version = 0
export async function setAvatar(base64) {
  const token = ++version
  const next = base64
    ? await load("data:image/png;base64," + base64)
        .then(rig)
        .catch(() => original)
    : original
  if (token === version) avatar = next
}
export async function prepareArt() {
  original = rig(await load("assets/blue.png"))
  await Promise.all([setAvatar(), prepareCourier(), loadKittens()])
}
const sin = Math.sin
const smooth = (x) => {
  x = Math.min(1, Math.max(0, x))
  return x * x * (3 - 2 * x)
}
function whaleFrame(state, stroke, fish = avatar) {
  const source = fish[state] || fish.open
  if (!fish.cache || !stroke) return source
  const key = state + stroke
  if (!fish.cache.has(key)) {
    const { width: w, height: h } = source
    const c = surface(w, h)
    const joint = Math.round(w * 0.54)
    c.drawImage(source, 0, 0, joint, h, 0, 0, joint, h)
    for (let x = joint; x < w; x++) {
      const bend = Math.round(stroke * smooth((x - joint) / (w * 0.26)))
      c.drawImage(source, x, 0, 1, h, x, bend, 1, h)
    }
    fish.cache.set(key, c.canvas)
  }
  return fish.cache.get(key)
}
// Row 1 expression, row 2 swim cycle, row 3 play, row 4 touch.
export function fishFrame({ touch, arcade, act, t = 0, phase = 0, effort, running, airborne, held, asleep, progress = 0 }) {
  if (arcade?.fish != null) return arcade.fish
  if (touch?.kind === "lift") return touch.kick ? 13 : 12
  if (touch?.kind === "land") return 14
  if (touch?.kind === "feet" || airborne) return 9
  if (touch?.kind === "again" || act === "hiss" || act === "startle") return 15
  if (touch && touch.kind !== "settle" || held) return 3
  if (asleep || act === "nap") return 8
  if (act === "hello") return Math.sin(progress * 20) > -0.6 ? 2 : 0
  if (act === "star") return 9
  if (act === "bubbles") return 10
  if (act === "hum") return 11
  if (running || effort > 0.025 || arcade?.fin) {
    const cycle = arcade && !running ? t * (arcade.fin > 0.4 ? 2.5 : 1) : Math.abs(phase) / (Math.PI * 2)
    return 4 + Math.floor(cycle * 4) % 4
  }
  return t % 4.3 > 4.16 ? 1 : 0
}
// Only blend discrete changes. Keep locomotion, gaze and the held sprite sharp.
// Each actor has its own canvas; the incoming and outgoing layers are flattened
// before mixing so overlapping parts of the same figure stay opaque.
const transitions = new WeakMap()
export function portrait(c, style, pose = {}) {
  if (pose.now == null) {
    transitions.delete(c)
    return render(c, style, pose)
  }
  const cat = style.form==="cat" && !pose.asleep && !pose.touch
  const activity = pose.running ? "stride" : pose.act || "idle"
  const mode = style.form + "/" + (pose.asleep ? "sleep" : pose.touch?.kind ||
    (cat ? activity+(pose.right ? "/right":"/left") : "awake"))
  let state = transitions.get(c)
  if (!state) {
    state = { mode }
    transitions.set(c, state)
  }
  if (state.mode !== mode) {
    state.from = state.last
    state.mode = mode
    state.start = pose.now
    const prior = state.from?.pose
    const planted = cat && state.from?.style.form==="cat" && !prior.asleep && !prior.touch && !pose.airborne
    const turning = planted && prior.right!==pose.right
    state.duration = pose.asleep ? 185 : pose.touch ? 92 : turning ? 190 : cat ? 124 : 125
    state.turning = turning
    state.plant = planted && (pose.social || prior.social)
  }
  state.last = { style:{ ...style }, pose }
  if (!state.from || pose.now - state.start >= state.duration) {
    state.from = null
    return render(c, style, pose)
  }
  const blend = smooth((pose.now - state.start) / state.duration)
  // The cat sheets have side views only. Plant on a closed-eye drawing
  // before changing direction, then step out of it. Keep one opaque face.
  if (state.turning || state.plant) {
    const pivot = Math.sin(Math.PI*blend)
    const facing = blend < .5 ? state.from : state.last
    const blink = state.turning && !state.from.pose.running && blend > .16 && blend < .71
    const frame = blink ? { ...pose, right:facing.pose.right, running:false, effort:0,
      act:"", social:false, sleepy:true, dx:0, dy:0, stride:null } : facing.pose
    c.save()
    c.translate(0,44)
    c.rotate((facing.pose.right ? 1 : -1)*.048*pivot)
    c.scale(1+(state.turning ? -.07 : .025)*pivot,1-.085*pivot)
    c.translate(0,-44)
    render(c,facing.style,frame)
    c.restore()
    return
  }
  const layer = state.layer ??= surface(c.canvas.width, c.canvas.height)
  const transform = c.getTransform()
  c.save()
  c.resetTransform()
  c.globalCompositeOperation = "lighter"
  for (const frame of [state.from, state.last]) {
    layer.resetTransform()
    layer.clearRect(0,0,c.canvas.width,c.canvas.height)
    layer.setTransform(transform)
    render(layer, frame.style, frame.pose)
    c.globalAlpha = frame === state.from ? 1 - blend : blend
    c.drawImage(layer.canvas,0,0)
  }
  c.restore()
}
function render(c, { form, design, avatarRig, coat, catAtlas, fishAtlas, catPreview, variants }, pose = {}) {
  if (form==="cat" && variants?.cat) { catAtlas=null; catPreview=variants.cat-1 }
  if (form==="whale" && variants?.whale) fishAtlas=null
  const {
    t = 0,
    phase = 0,
    effort = 0,
    right = false,
    angle = 0,
    dx = 0,
    dy = 0,
    asleep = false,
    act = "",
    progress: u = 0,
    running = false,
    airborne = false,
  } = pose
  const envelope = act ? smooth(Math.min(u, 1 - u) * 8) : 0
  const rest = asleep ? 1 : act === "nap" ? envelope : 0
  const closed = pose.sleepy || rest > 0.4 || (!act && t % 4.3 > 4.16)
  const beat = sin(t * (rest ? 2.1 : 2.7))
  const wave = act === "hello" ? envelope * (0.65 + 0.35 * sin(u * Math.PI * 8)) : 0
  const dance = act === "hum" ? Math.round(envelope * Math.max(0, sin(u * Math.PI * 10)) * 1.6) : 0
  const flip = right ? -1 : 1
  c.save()
  c.imageSmoothingEnabled = false
  if (pose.arcade) {
    c.translate(0, -(pose.arcade.lift || 0))
    c.rotate(pose.arcade.tilt || 0)
  }
  const touch = pose.touch
  if (touch) {
    const pivot = touch.kind === "lift" ? (form === "sailor" ? -60 : -38) : 38
    c.translate(0, pivot + (touch.y || 0))
    c.rotate(touch.tilt || 0)
    if (touch.kind === "press") c.scale(1.03, 0.95)
    c.translate(0, -pivot)
  }
  c.scale(flip, 1)
  if (pose.feeling && !touch) {
    const {sway,tilt,lift} = pose.feeling
    c.translate(sway,38-lift)
    c.rotate(tilt)
    c.translate(0,-38)
  }
  if (form === "whale") {
    const swim = sin(phase)
    const stroke = Math.round(
      touch?.kind === "lift" ? 4 * sin(t * 16) : rest > 0.4 ? 3 + beat : beat + effort * swim * 5 - wave * 5,
    )
    const img = fishAtlas || whaleFrame(rest > 0.4 ? "sleep" : closed ? "blink" : "open", stroke, avatarRig)
    const k = Math.min(120 / img.width, 92 / img.height)
    c.translate(Math.round(dx * flip * 12), Math.round(dy * 10 + beat * 2 + rest * 9 - wave * 7 - dance * 3))
    c.rotate((angle * flip - dy * 0.1) * (1 - rest) + wave * 0.055 + effort * 0.015 * swim)
    if (fishAtlas) {
      const i = fishFrame(pose)
      c.drawImage(img, (i % 4) * 288, (i >> 2) * 272, 288, 272, -62, -58, 124, 117)
    } else c.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k)
  } else {
    const walk = !touch && !airborne && (running || effort > 0.025)
    if (airborne) c.rotate(angle * flip * 0.35)
    const friendPose = {
      design,
      arcade: pose.arcade,
      cuddle: pose.cuddle,
      social: pose.social, breathing:pose.breathing, hop:pose.hop, reach:pose.reach,
      staticPose: pose.staticPose,
      touch,
      act,
      progress: u,
      t,
      held: pose.held,
      closed,
      rest,
      walk,
      stride: pose.stride,
      phase,
      wave,
      dx: dx * flip,
      dy,
      dance,
      beat,
      airborne: airborne || touch?.kind === "lift",
    }
    if (form === "cat") kitten(c, catAtlas || previewCat(catPreview ?? coat ?? 0), friendPose)
    else drawFriend(c, friendPose)
    flare(c,pose.flare)
  }
  c.restore()
}
function disk(c, x, y, r, fill, stroke = "#153453") {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
  if (stroke) {
    c.lineWidth = 2
    c.strokeStyle = stroke
    c.stroke()
  }
}
function path(c, points, color, w) {
  c.lineCap = "round"
  c.lineJoin = "round"
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  c.lineWidth = w
  c.strokeStyle = color
  c.stroke()
}
function tile(c, name, x, y, k) {
  const img = tiles[name]
  c.drawImage(img, x - (img.width * k) / 2, y - (img.height * k) / 2, img.width * k, img.height * k)
}
export function effects(c, pose) {
  const { act, progress: u, t, right, travel, spray, asleep } = pose
  c.save()
  c.imageSmoothingEnabled = false
  if (pose.touch?.kind === "land") {
    for (const side of [-1, 1]) {
      disk(c, side * 42, 43, 4, "#e3faff", "#72b7c8")
      disk(c, side * 52, 40, 2, "#ffffff", "#72b7c8")
    }
  }
  if (travel) {
    disk(c, 47, -36, 10, "#ff876f")
    disk(c, 47, -36, 3, "#fff", null)
    path(
      c,
      [
        [42, -28],
        [47, -21],
        [52, -28],
      ],
      "#153453",
      2,
    )
  }
  if (!asleep && !act && spray > 0 && spray < 1) {
    for (let i = -3; i <= 3; i++) {
      const a = spray + i * 0.037
      if (a > 0 && a < 1)
        disk(c, (right ? 18 : -18) + i * 14 * a, -27 - 215 * a * (1 - a), 4 - a * 2, "#8beaff", "#349cc4")
    }
  }
  if (act === "star") {
    c.globalAlpha = smooth(Math.min(u, 1 - u) * 8)
    tile(
      c,
      "spark",
      -70 * Math.cos(u * Math.PI),
      -47 - (pose.form === "sailor" ? 27 : 20) * sin(u * Math.PI),
      2,
    )
  }
  if (act === "bubbles")
    for (let i = 0; i < 6; i++) {
      const a = (u * 1.6 + i / 6) % 1
      c.globalAlpha = smooth(Math.min(u, 1 - u) * 8) * Math.min(1, (1 - a) * 5, a * 10)
      disk(
        c,
        (right ? 1 : -1) *
          (pose.form === "whale"
            ? 47 + 36 * a
            : pose.form === "sailor"
              ? 9 + 67 * Math.sqrt(a)
              : 18 + 53 * a) +
          sin(a * 10) * 6,
        pose.form === "sailor" ? -13 - 63 * a ** 1.6 : (pose.form === "whale" ? 15 : 3) - 80 * a,
        3 + 8 * a,
        "#96eeff99",
        "#46aeca",
      )
    }
  if (asleep || ["hello", "nap", "hum"].includes(act)) {
    const asleepNow = asleep || act === "nap"
    const fade = asleep ? 1 : smooth(Math.min(u, 1 - u) * 8)
    for (let i = 0; i < 3; i++) {
      const a = (t * (asleepNow ? 0.33 : 0.5) + i / 3) % 1
      c.globalAlpha = fade * Math.min(1, a * 6, (1 - a) * 5)
      const x = (right ? -1 : 1) * ((pose.form === "sailor" ? 46 : 38) + a * 22 + 4 * sin(6 * a)),
        y = (pose.form === "whale" ? -42 : -30) - 42 * a
      const glyph =
        act === "hello"
          ? [".rr.rr.", "rrrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."]
          : act === "hum"
            ? ["..bbbb", "..b..b", "..b..b", ".bb.bb", "bbb.bb", "bb...."]
            : ["bbbbb", "...bb", "..bb.", ".bb..", "bbbbb"]
      const k = a < 0.57 ? 2 : 3
      c.save()
      c.translate(Math.round(x - 3 * k), Math.round(y))
      c.scale(k, k)
      for (const edge of [1, 0])
        glyph.forEach((row, j) => {
          for (let col = 0; col < row.length; col++)
            if (row[col] !== ".") {
              c.fillStyle = edge ? "white" : act === "hello" ? "#ec4672" : "#255881"
              c.fillRect(col - edge, j - edge, 1 + edge * 2, 1 + edge * 2)
            }
        })
      c.restore()
    }
  }
  c.restore()
}
function ball(c, x, y, spin, beach) {
  c.save()
  c.translate(x, y)
  c.rotate(spin)
  if (beach) {
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3)
      c.beginPath()
      c.moveTo(0, 0)
      c.arc(0, 0, 28, 0, Math.PI / 3 + 0.01)
      c.fillStyle = ["#ff786c", "#fff9ee", "#ffda66", "#fff9ee", "#3bdac8", "#fff9ee"][i]
      c.fill()
    }
    disk(c, 0, 0, 28, "transparent")
    disk(c, -4, -5, 7, "white", null)
  } else {
    disk(c, 0, 0, 15, "#fffdf2")
    for (const i of [-1, 1])
      path(
        c,
        [
          [i * 10, -10],
          [i * 7, 0],
          [i * 10, 10],
        ],
        "#ef6961",
        2,
      )
  }
  c.restore()
}
export function icon(c, name) {
  c.save()
  c.imageSmoothingEnabled = false
  if (name === "beach" || name === "ball") {
    c.scale(name === "beach" ? 0.57 : 1, name === "beach" ? 0.57 : 1)
    ball(c, 0, 0, 0.45, name === "beach")
  } else tile(c, name, 0, 0, Math.floor(36 / tiles[name].width))
  c.restore()
}
export function drawGame(c, g) {
  // Called with the origin at the bottom left, canvas y down.
  c.save()
  c.imageSmoothingEnabled = false
  const ink = "#133252",
    sun = "#ffce53",
    mint = "#54debf"
  const line = (points, color, w) =>
    path(
      c,
      points.map(([x, y]) => [x, -y]),
      color,
      w,
    )
  const footing = (x, y, w) => {
    line(
      [
        [x - w / 2, y],
        [x + w / 2, y],
      ],
      ink,
      9,
    )
    line(
      [
        [x - w / 2, y + 1],
        [x + w / 2, y + 1],
      ],
      "#ffce81",
      4,
    )
  }
  if (g.kind === "fetch") {
    if (!g.done) ball(c, g.ball.x, -g.ball.y, g.spin, true)
  } else if (g.kind === "sling") {
    for (const r of g.layout.rocks) {
      for (let i = 0; i < r.h; i += 23) {
        const h = Math.min(23, r.h - i)
        c.fillStyle = ink
        c.fillRect(r.x, -r.y - i - h, r.w, h)
        c.fillStyle = "#7099bb"
        c.fillRect(r.x + 3, -r.y - i - h + 2, r.w - 6, h - 4)
        c.fillStyle = "#b7d5ec"
        c.fillRect(r.x + 4, -r.y - i - h + 3, r.w * 0.35, 4)
      }
      footing(r.x + r.w / 2, r.y, r.w)
    }
    for (const t of g.towers) {
      footing(t.x, 74, 86)
      for (let j = 0; j < t.crates; j++) tile(c, "crate", t.x, -94 - j * 32, 2)
      if (t.star) tile(c, "starfish", t.x, -t.y, 2)
    }
    footing(180, 74, 94)
    for (const i of [-1, 1]) {
      const fork = [
        [180, 80],
        [180, 117],
        [180 + i * 24, 158],
        [180 + i * 24, 170],
      ]
      line(fork, ink, 18)
      line(fork, "#ce7841", 11)
      line(fork, "#ffcc7c", 5)
      if (g.phase === "ready")
        line(
          [
            [180 + i * 24, 166],
            [g.x, g.y],
          ],
          "#743f50",
          6,
        )
    }
    if (g.pulling) guide(g).forEach((p, i) => disk(c, p.x, -p.y, 3, i % 2 ? sun : mint))
    for (const s of g.splashes)
      for (let i = 0; i < 9; i++) {
        const r = 12 + s.age * 119
        disk(c, s.x + r * sin(i * 0.698), -s.y + r * Math.cos(i * 0.698), 4 - s.age * 9, s.gold ? sun : mint)
      }
  } else if (g.kind === "run") {
    for (const a of g.crabs) tile(c, "crab", a.x, -105, a.hit ? 2 : 3)
  } else if (g.kind === "rain") {
    for (const d of g.drops) tile(c, d.bad ? "spiky" : "spark", d.x, -d.y, 3)
  } else if (g.kind === "dive") {
    for (const gate of g.gates) {
      for (const side of [-1, 1]) {
        const x = gate.x,
          y = gate.y + side * (gateGap(g) + 27)
        const coral = (dx, dy, w, h, color) => {
          c.fillStyle = color
          c.fillRect(Math.round(x + dx), Math.round(-y - side * dy - (side > 0 ? h : 0)), w, h)
        }
        const len = Math.round(side === 1 ? 480 - y : y)
        for (const [border, color] of [
          [3, ink],
          [0, "#e45470"],
        ]) {
          const stem = (dx, dy, w, h) =>
            coral(dx - border, dy - border, w + 2 * border, h + 2 * border, color)
          stem(-10, 0, 20, len)
          stem(-6, -4, 12, 4)
          for (const i of [-1, 1]) {
            const bend = i === 1 ? 24 : 13
            stem(i * 28 - 6, bend, 12, 34)
            stem(i * 28 - 3, bend - 3, 6, 4)
            for (let j = 0; j < 5; j++) stem(i * (24 - 4 * j) - 6, bend + 30 + 4 * j, 12, 10)
            if (!border) {
              coral(i * 28 - 5, bend, 7, 33, "#ffa17f")
              coral(i * 28 - 4, bend, 4, 8, "#ffe9b1")
            }
          }
        }
        coral(-9, 1, 11, len, "#ff947b")
        coral(-7, 1, 5, 16, "#ffefba")
        for (let i = 23; i < len; i += 37) {
          coral(-6, i, 4, 6, "#ffd29a")
          coral(2, i + 11, 4, 4, "#feaf8b")
        }
      }
      if (!gate.collected) tile(c, "pearl", gate.x, -gate.y, 2)
    }
  } else if (g.kind === "baseball") {
    const zone = strikeZone(g)
    line(
      [
        [202 - zone, 170],
        [202 + zone, 170],
      ],
      ink,
      23,
    )
    line(
      [
        [202 - zone, 170],
        [202 + zone, 170],
      ],
      mint,
      17,
    )
    line(
      [
        [202 - zone * 0.37, 170],
        [202 + zone * 0.37, 170],
      ],
      sun,
      17,
    )
    const a = g.phase === "result" ? 1.6 - 1.9 * sin(Math.min(1, g.time * 2.7) * Math.PI) : 1.6
    const bat = [
      [127, 126],
      [127 + Math.cos(a) * 95, 126 + sin(a) * 95],
    ]
    line(bat, ink, 16)
    line(bat, "#ffb969", 10)
    ball(c, g.ball.x, -g.ball.y, g.time * 8, false)
  } else {
    for (let i = 0; i < 3; i++) {
      const { x, y } = shellPoint(g, i)
      const reveal = ["show", "reveal"].includes(g.phase) && i === g.pearl
      if (reveal) tile(c, "pearl", x, -140, 2)
      tile(c, "shell", x, -y - (reveal ? 61 : 0), 4)
    }
  }
  c.restore()
}
