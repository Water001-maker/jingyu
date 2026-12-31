export const games = {
  run: ["横行海岸", "空格或单击跳跃，空中再按二段跳", "crab"],
  rain: ["流星拾光", "躲海胆，每漏三颗星扣一心", "spark"],
  shells: ["贝壳寻宝", "看准珍珠，换位越来越快", "shell"],
  sling: ["小鱼弹射", "往左下拉伙伴，松手救海星", "starfish"],
  baseball: ["潮汐棒球", "球进绿区挥棒，金色全垒打", "ball"],
  dive: ["珊瑚潜游", "空格或单击上浮，停下就下沉", "pearl"],
  fetch: ["沙滩接球", "移动鼠标顶球，越接越快", "beach"],
}
export const directGame = kind => ["run", "dive", "baseball"].includes(kind)
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const random = (a, b) => a + Math.random() * (b - a)
const approach = (x, target, d) => x + clamp(target - x, -d, d)
export const ease = (t) => t * t * (3 - 2 * t)

// Keep a playable reaction window even in very long runs.
const ramp = (n, scale) => n / (n + scale)
export const runSpeed = (g) => 232 + 238 * ramp(g.score, 16)
export const strikeZone = (g) => 62 - 21 * ramp(g.pitches, 12)
export const gateGap = (g) => 56 - 19 * ramp(g.passed, 14)
const fallTime = (g) => (1.14 - 0.77 * ramp(g.score, 7)) * (g.reduced ? 1.28 : 1)
export const totalScore = (g) => g.score + (g.banked || 0)

// Arcade uses 800 × 480 logical units, y up. Fetch spans the monitor's work area.
export function createGame(kind, options = {}) {
  const g = {
    kind,
    phase: "ready",
    time: 0,
    score: 0,
    lives: 3,
    x: 130,
    y: 131,
    flash: 0,
    paused: false,
    reduced: options.reduced,
    level: options.level || 1,
    hint: games[kind][1],
  }
  switch (kind) {
    case "run":
      return Object.assign(g, { crabs: [{ x: 490 }, { x: 820 }], vy: 0, jumps: 0 })
    case "rain":
      return Object.assign(g, {
        x: 400,
        y: 113,
        misses: 0,
        spawn: 0.45,
        drops: [
          { x: 327, y: 350, v: 184 },
          { x: 545, y: 292, v: 189, bad: true },
        ],
      })
    case "shells":
      return Object.assign(g, { round: 1, pearl: Math.floor(random(0, 3)) })
    case "baseball":
      return Object.assign(g, { pitches: 0, homers: 0, ball: { x: 734, y: 206 } })
    case "dive":
      return Object.assign(g, { y: 232, vy: 0, passed: 0, gates: [{ x: 530, y: 246 }] })
    case "fetch": {
      const { width: w, height: h, start } = options
      Object.assign(g, { w, h, ...start, idle: 0, side: start.x < w / 2 ? 1 : -1, spin: 0 })
      prepare(g)
      return g
    }
    case "sling": {
      const n = g.level === 1 ? 2 : 3
      const layout = options.layout || {
        towers: Array.from({ length: n }, (_, i) => ({
          x: (n === 2 ? 480 + i * 220 : 438 + i * 142) + random(-16, 16),
          crates: Math.floor(random(1, Math.min(5, g.level + 3))),
        })),
        rocks: [{ x: random(275, 307), y: 78, w: random(38, 56), h: random(54, 136) }],
      }
      if (!options.layout && (g.level > 1 || Math.random() < 0.5))
        layout.rocks.push({ x: layout.rocks[0].x - 56, y: 78, w: 42, h: random(28, 72) })
      return Object.assign(g, {
        x: 180,
        y: 168,
        layout,
        banked: options.banked || 0,
        shots: layout.towers.length + (g.level < 3 ? 2 : g.level < 6 ? 1 : 0),
        towers: layout.towers.map((t) => ({ ...t, y: 100 + t.crates * 32, fall: 0, star: true })),
        splashes: [],
      })
    }
    default:
      throw Error("未知游戏")
  }
}
function setPhase(g, phase) {
  g.phase = phase
  g.time = 0
}
function finish(g) {
  g.done = true
  setPhase(g, "done")
}
function hurt(g) {
  g.flash = 0.38
  if (--g.lives === 0) finish(g)
}
function pitch(g) {
  setPhase(g, "pitch")
  const pressure = ramp(g.pitches, 10)
  g.speed = random(405, 535) + pressure * 375
  g.bend = random(12, 88)
  g.ball = { x: 734, y: 206 }
  g.verdict = ""
}
function swing(g, miss = false) {
  const gap = g.ball.x - 202
  g.hit = !miss && Math.abs(gap) <= strikeZone(g)
  g.home = g.hit && Math.abs(gap) <= strikeZone(g) * 0.37
  if (g.hit) g.score++
  if (g.home) g.homers++
  g.verdict = miss ? "漏球啦" : g.home ? "全垒打！" : g.hit ? "安打！" : gap > 0 ? "挥早了" : "挥晚了"
  g.contact = { ...g.ball }
  g.pitches++
  if (!g.hit) hurt(g)
  if (g.done) return
  setPhase(g, "result")
}
export function tap(g, choice) {
  if (g.paused || g.done) return
  if (g.kind === "baseball") {
    if (g.phase === "ready") pitch(g)
    else if (g.phase === "pitch") swing(g)
  } else if (g.kind === "shells") {
    if (g.phase === "ready") {
      g.swaps = Math.min(10, g.round + 2)
      setPhase(g, "show")
    } else if (g.phase === "pick" && [0, 1, 2].includes(choice)) {
      g.choice = choice
      if (choice === g.pearl) g.score++
      setPhase(g, "reveal")
    }
  } else if (g.kind !== "sling" && g.kind !== "fetch") {
    if (g.phase === "ready") setPhase(g, "play")
    if (g.kind === "run" && g.jumps < 2) {
      g.vy = g.jumps++ === 0 ? 558 : 470
      g.landing = 0
    }
    if (g.kind === "dive") g.vy = 248
  }
}
function nextSwap(g) {
  g.a = Math.floor(random(0, 3))
  g.b = (g.a + Math.floor(random(1, 3))) % 3
  g.duration = (0.64 - 0.41 * ramp(g.round - 1, 5)) * (g.reduced ? 1.25 : 1)
  setPhase(g, "swap")
}
export function shellPoint(g, i) {
  let x = 278 + 122 * i,
    y = 154
  if (g.phase === "swap" && (i === g.a || i === g.b)) {
    const t = clamp(g.time / g.duration, 0, 1)
    x += 122 * ((i === g.a ? g.b : g.a) - i) * ease(t)
    y += (i === g.a ? 1 : -1) * (g.reduced ? 38 : 57) * Math.sin(t * Math.PI)
  }
  return { x, y }
}

export function aim(g, p) {
  if (g.kind !== "sling" || g.phase !== "ready" || g.paused) return
  g.pulling = true
  g.x = clamp(p.x, 80, 180)
  g.y = clamp(p.y, 96, 168)
}
export function release(g) {
  if (!g.pulling) return
  g.pulling = false
  g.vx = (180 - g.x) * 8
  g.vy = (168 - g.y) * 8
  g.x = 180
  g.y = 168
  if (g.vx < 64 || g.paused) return
  g.shots--
  setPhase(g, "flying")
}
export function guide(g) {
  const trial = structuredClone(g),
    points = []
  release(trial)
  trial.splashes = []
  for (let i = 0; i < 180 && trial.phase === "flying" && !trial.splashes.length; i++) {
    sling(trial, 1 / 120)
    if (i % 5 === 0) points.push({ x: trial.x, y: trial.y })
    if (points.length >= Math.max(9, 36 - 3 * (g.level - 1))) break
  }
  return points
}
function bounce(g, { x, y, w, h }, stone) {
  const dx = g.x - clamp(g.x, x, x + w),
    dy = g.y - clamp(g.y, y, y + h),
    d = Math.hypot(dx, dy)
  if (!d || d >= 13) return false
  const nx = dx / d,
    ny = dy / d,
    dot = g.vx * nx + g.vy * ny
  if (dot >= 0) return false
  g.x += nx * (13 - d)
  g.y += ny * (13 - d)
  const impulse = dot * (stone ? 1.52 : 1.22)
  g.vx -= impulse * nx
  g.vy -= impulse * ny
  g.splashes.push({ x: g.x, y: g.y, age: 0 })
  return true
}
function sling(g, dt) {
  g.splashes = g.splashes.filter((s) => (s.age += dt) < 0.34)
  for (const t of g.towers) {
    const base = 100 + t.crates * 32
    if (t.y > base) {
      t.fall += 820 * dt
      t.y = Math.max(base, t.y - t.fall * dt)
    }
    if (t.y === base) t.fall = 0
  }
  if (g.phase === "return") {
    const u = ease(clamp(g.time / 0.46, 0, 1))
    g.x = g.from.x + (180 - g.from.x) * u
    g.y = g.from.y + (168 - g.from.y) * u + 66 * Math.sin(u * Math.PI)
    if (u === 1 || g.reduced) {
      g.x = 180
      g.y = 168
      if (g.score === g.towers.length) {
        const next = createGame("sling", { level: g.level + 1, banked: totalScore(g), reduced: g.reduced })
        Object.assign(g, next)
      } else if (!g.shots) finish(g)
      else setPhase(g, "ready")
    }
    return
  }
  if (g.phase !== "flying") return
  g.x += g.vx * dt
  g.y += g.vy * dt - 390 * dt * dt
  g.vy -= 780 * dt
  for (const rock of g.layout.rocks) bounce(g, rock, true)
  for (const t of g.towers) {
    if (t.star && Math.hypot(g.x - t.x, g.y - t.y) < 36) {
      t.star = false
      g.score++
      g.vx *= 0.82
      g.vy *= 0.68
      g.splashes.push({ x: t.x, y: t.y, age: 0, gold: true })
    }
    for (let j = 0; j < t.crates; j++) {
      if (bounce(g, { x: t.x - 26, y: 78 + 32 * j, w: 52, h: 32 }, false)) {
        t.crates--
        break
      }
    }
  }
  if (g.y <= 91) {
    g.y = 91
    g.vy = Math.abs(g.vy) * 0.39
    g.vx *= 0.73
  }
  if (
    g.x < 10 ||
    g.x > 812 ||
    g.time > 3 ||
    (g.y <= 92 && Math.abs(g.vy) < 38) ||
    g.score === g.towers.length
  ) {
    g.from = { x: g.x, y: g.y }
    setPhase(g, "return")
  }
}
function prepare(g) {
  setPhase(g, "ready")
  g.ball = { x: g.w / 2 + g.side * g.w * random(0.24, 0.34), y: g.h - 100, vx: 0, vy: 0 }
}
function fetchStep(g, dt, p) {
  if (p.x !== g.px || p.y !== g.py) {
    g.px = p.x
    g.py = p.y
    g.idle = 0
  }
  g.idle += dt
  if (g.idle > 45) {
    g.expired = true
    return
  }
  const previousGap = g.ball.y - g.y
  const blend = 1 - Math.exp(-36 * dt),
    top = g.h - 100
  g.x += (clamp(p.x, 65, g.w - 65) - g.x) * blend
  g.y += (clamp(p.y - 42, 58, top * 0.48) - g.y) * blend
  const fall = fallTime(g),
    gravity = (2 * (top - 30)) / fall ** 2,
    b = g.ball
  if (g.phase === "ready") {
    if (g.time >= (g.score ? 0.55 : 0.9)) {
      setPhase(g, "flying")
      b.vx = (-g.side * g.w * random(0.085, 0.145)) / fall
    }
  } else if (g.phase === "missed") {
    if (g.time >= 0.8) {
      g.side *= -1
      prepare(g)
    }
  } else {
    b.x += b.vx * dt
    b.y += b.vy * dt - (gravity * dt * dt) / 2
    b.vy -= gravity * dt
    if (b.x < 54 || b.x > g.w - 54) {
      b.x = clamp(b.x, 54, g.w - 54)
      b.vx *= -1
    }
    if (!g.reduced) g.spin -= (b.vx * dt) / 39
    const dx = Math.abs(b.x - g.x),
      dy = b.y - g.y
    // A fast ball on a tall display can cross the whole contact band in one tick.
    const contact = 58 - 0.005 * dx * dx
    if (b.vy <= 0 && previousGap >= 0 && dx < 63 - 21 * ramp(g.score, 9) && dy < contact) {
      b.y = g.y + contact
      g.time = 0
      g.score++
      const pressure = ramp(g.score, 10)
      const nextFall = fallTime(g)
      const nextGravity = (2 * (top - 30)) / nextFall ** 2
      b.vy = Math.sqrt(2 * nextGravity * (top - b.y))
      // Aim into open space. Off-centre contact also steers the rebound.
      const edge = Math.min(b.x, g.w - b.x)
      const inward = b.x < g.w / 2 ? 1 : -1
      g.side =
        edge < g.w * 0.38
          ? inward
          : Math.abs(b.x - g.x) > 15
            ? Math.sign(b.x - g.x)
            : Math.random() < 0.5
              ? -1
              : 1
      const span = Math.min(g.w, 1920) * (0.24 + pressure * 0.24) * random(0.88, 1.12)
      const duration = (2 * b.vy) / nextGravity
      b.vx = g.side * Math.min(span / duration, g.reduced ? 730 : 1050)
    } else if (b.y <= 30) {
      hurt(g)
      if (!g.done) setPhase(g, "missed")
    }
  }
}
function step(g, dt, p) {
  if (g.phase === "ready" && !["sling", "fetch"].includes(g.kind)) return
  g.time += dt
  g.flash = Math.max(0, g.flash - dt)
  switch (g.kind) {
    case "sling":
      return sling(g, dt)
    case "fetch":
      return fetchStep(g, dt, p)
    case "run": {
      g.landing = Math.max(0, (g.landing || 0) - dt)
      g.vy -= 1400 * dt
      g.y = Math.max(131, g.y + g.vy * dt)
      if (g.y === 131) {
        if (g.jumps) g.landing = 0.105
        g.jumps = 0
        g.vy = 0
      }
      for (const c of g.crabs) {
        c.x -= dt * runSpeed(g)
        if (!c.hit && Math.abs(c.x - 130) < 44 && g.y < 173) {
          c.hit = true
          hurt(g)
          if (g.done) return
        }
      }
      if (g.crabs[0].x < 65) {
        if (!g.crabs.shift().hit) g.score++
        g.crabs.push({ x: g.crabs[0].x + Math.max(runSpeed(g) * 0.91, 275) + random(0, 130) })
      }
      break
    }
    case "rain": {
      const pressure = ramp(g.time, 36)
      g.spawn -= dt
      g.x = approach(g.x, clamp(p.x, 58, 742), 740 * dt)
      if (g.spawn <= 0) {
        g.drops.push({
          x: random(
            Math.max(78, (g.lastDrop ?? 400) - 330 + pressure * 120),
            Math.min(722, (g.lastDrop ?? 400) + 330 - pressure * 120),
          ),
          y: 412,
          bad: !g.lastBad && Math.random() < 0.23 + pressure * 0.16,
          v: 190 + pressure * 252,
        })
        g.lastDrop = g.drops.at(-1).x
        g.lastBad = g.drops.at(-1).bad
        g.spawn = 0.68 - pressure * 0.34
      }
      for (const d of g.drops) {
        d.y -= dt * d.v
        if (d.y < 149) {
          if (Math.abs(d.x - g.x) <= 55) {
            if (d.bad) hurt(g)
            else g.score++
          } else if (!d.bad && ++g.misses === 3) {
            g.misses = 0
            hurt(g)
          }
          if (g.done) break
        }
      }
      g.drops = g.drops.filter((d) => d.y >= 149)

      break
    }
    case "shells":
      if (g.phase === "show" && g.time >= 1.35 - 0.58 * ramp(g.round - 1, 6)) nextSwap(g)
      else if (g.phase === "swap" && g.time >= g.duration) {
        if (g.pearl === g.a) g.pearl = g.b
        else if (g.pearl === g.b) g.pearl = g.a
        if (--g.swaps === 0) setPhase(g, "pick")
        else nextSwap(g)
      } else if (g.phase === "reveal") {
        const t = g.time / 1.4,
          u = clamp(Math.min(t, 1 - t) * 3.5, 0, 1)
        g.x = 130 + (148 + 122 * g.choice) * u
        g.y = 131 + 144 * u + Math.sin(u * Math.PI) * 55
        if (t >= 1) {
          if (g.choice !== g.pearl) hurt(g)
          if (!g.done) {
            g.round++
            g.pearl = Math.floor(random(0, 3))
            setPhase(g, "ready")
            tap(g)
          }
        }
      }
      break
    case "baseball":
      if (g.phase === "pitch") {
        const x = 734 - g.speed * g.time,
          t = (734 - x) / 532
        g.ball = { x, y: 170 + 36 * (1 - t) + g.bend * 4 * t * (1 - t) }
        if (x < 76) swing(g, true)
      } else if (g.time >= 1.02 - 0.49 * ramp(g.pitches, 12)) {
        pitch(g)
      } else if (g.hit) {
        g.ball = {
          x: g.contact.x + g.time * (g.home ? 680 : 440),
          y: g.contact.y + g.time * ((g.home ? 480 : 300) - 340 * g.time),
        }
      } else g.ball.x -= g.speed * dt
      break
    case "dive": {
      // Each press gives one impulse. A held key must not sustain flight.
      g.vy = Math.max(-365, g.vy - 980 * dt)
      g.y = clamp(g.y + g.vy * dt, 74, 406)
      if (g.y === 74 || g.y === 406) g.vy = 0
      for (const gate of g.gates) {
        gate.x -= (174 + 201 * ramp(g.passed, 15)) * dt
        const dx = Math.abs(gate.x - g.x),
          dy = Math.abs(gate.y - g.y)
        if (!gate.passed && gate.x < g.x - 56) {
          gate.passed = true
          g.passed++
        }
        if (!gate.resolved && dx < 56 && dy > gateGap(g)) {
          gate.resolved = true
          hurt(g)
          if (g.done) return
        }
        if (!gate.resolved && dx < 33 && dy < 34) {
          gate.resolved = gate.collected = true
          g.score++
        }
      }
      const last = g.gates.at(-1)
      if (last.x < 592)
        g.gates.push({
          x: last.x + random(250, 320) - 40 * ramp(g.passed, 16),
          y: clamp(last.y + random(-140, 140), 150, 326),
        })
      g.gates = g.gates.filter((t) => t.x >= -55)
    }
  }
}
export function advance(g, seconds, p = { x: 400, y: 240 }) {
  while (seconds > 0 && !g.paused && !g.done && !g.expired) {
    const dt = Math.min(seconds, 1 / 120)
    step(g, dt, p)
    seconds -= dt
  }
}
// Motion is derived from the same simulation as collisions. Sprite indices refer
// to the active partner's own 4x4 sheets, never a shared game character.
export function arcadeMotion(g, t) {
  if (!g || g.done) return
  const breath = Math.sin(t * 4)
  const idle = { lift: 1.8 * breath, tilt: 0, fin: 0.32 }
  if (g.phase === "ready") return idle
  if (g.kind === "run") {
    if (g.y > 131 || g.vy > 0) {
      return { cat: g.vy > 100 ? 3 : g.vy > -170 ? 4 : 6, human: 9, fish: 9,
        tilt: clamp(-g.vy / 2600, -0.2, 0.18), fin: 1 }
    }
    if (g.landing > 0) return {cat:15, human:14, fish:14, tilt:0.04, fin:0.8}
    return {fin:1}
  }
  if (g.kind === "dive") {
    const stroke = (t * 2.25) % 1
    return {
      cat: g.vy > 128 ? 3 : 4 + Math.floor(stroke * 4),
      human: g.vy > 0 ? 9 : 10, fish: g.vy > 128 ? 9 : 4 + Math.floor(stroke * 4),
      tilt: clamp(-g.vy / 1000, -0.26, 0.32),
      fin: 0.85, lift: 1.5 * Math.sin(stroke * Math.PI * 2)
    }
  }
  if (g.kind === "baseball" && g.phase === "result" && g.time < 0.38) {
    const swing = Math.sin(Math.PI * g.time / 0.38)
    return { cat:3, human:2, fish:2, lift:7*swing, tilt:0.24*swing, fin:1 }
  }
  if (g.kind === "sling" && g.phase === "flying") return {cat:3,human:9,fish:9,fin:1}
  if (g.kind === "shells" && g.phase === "reveal") return { ...idle,cat:2,human:2,fish:2 }
  return idle
}
export function score(g) {
  const hearts = "♥".repeat(g.lives)
  switch (g.kind) {
    case "sling":
      return "★ " + totalScore(g) + "　剩 " + g.shots + " 发"
    case "baseball":
      return hearts + "　命中 " + g.score + "　全垒打 " + g.homers
    case "shells":
      return hearts + "　第 " + g.round + " 轮　找到 " + g.score
    case "fetch":
      return hearts + "　接住 " + g.score
    case "rain":
      return hearts + "　★ " + g.score + "　漏 " + g.misses + "/3"
    default:
      return hearts + "　" + g.score
  }
}
