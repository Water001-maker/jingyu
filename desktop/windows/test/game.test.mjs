import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  createGame,
  arcadeMotion,
  advance,
  tap,
  aim,
  guide,
  release,
  games,
  runSpeed,
  totalScore,
  gateGap,
  strikeZone,
} from "../games.mjs"
import { preference, actionPool, available, observation, request } from "../behavior.mjs"

test("pause freezes every game, including fetch idle and ball physics", () => {
  for (const kind of Object.keys(games)) {
    const g = createGame(kind, { width: 1280, height: 720, start: { x: 200, y: 200 } })
    tap(g)
    g.paused = true
    const before = structuredClone(g)
    advance(g, 60)
    assert.deepEqual(g, before)
  }
})
test("crab double jump, damage, failure and bounded endless speed", () => {
  const g = createGame("run")
  tap(g)
  tap(g)
  tap(g)
  tap(g)
  assert.equal(g.jumps, 2)
  advance(g, 0.28)
  assert(g.y > 180)
  advance(g, 20)
  assert.equal(g.lives, 0)
  assert(g.done)
  const win = createGame("run")
  tap(win)
  for (let i = 0; i < 45; i++) {
    win.crabs[0].x = 64
    advance(win, 0.015)
  }
  assert.equal(win.score, 45)
  assert(!win.done && runSpeed(win) > runSpeed(g) && runSpeed(win) < 470)
})
test("rain continues past 35s and 12 stars, penalizes misses and hazards", () => {
  for (const [bad, n] of [
    [false, 12],
    [true, 3],
  ]) {
    const g = createGame("rain")
    g.drops = Array.from({ length: n }, () => ({ x: 400, y: 149, v: 100, bad }))
    tap(g)
    advance(g, 0.1)
    assert.equal(!!g.done, bad)
    assert.equal(g.score, bad ? 0 : 12)
  }
  const g = createGame("rain")
  tap(g)
  g.drops = []
  g.spawn = 100
  advance(g, 36)
  assert(!g.done)
  g.drops = Array.from({ length: 9 }, () => ({ x: 100, y: 149, v: 120 }))
  advance(g, 0.05)
  assert.equal(g.lives, 0)
  assert(g.done)
})
test("shell swaps keep the pearl with its shell and continue after five rounds and stay trackable", () => {
  const g = createGame("shells")
  for (let n = 1; n <= 21; n++) {
    tap(g)
    while (g.phase === "show") advance(g, 0.002)
    assert(g.duration >= 0.23 && g.swaps <= 10)
    const start = g.pearl
    const next = start === g.a ? g.b : start === g.b ? g.a : start
    advance(g, g.duration + 0.01)
    assert.equal(g.pearl, next)
    advance(g, 5)
    assert.equal(g.phase, "pick")
    tap(g, g.pearl)
    advance(g, 1.41)
    assert.equal(g.score, n)
  }
  assert(!g.done)
  for (let i = 0; i < 3; i++) {
    advance(g, 10)
    tap(g, (g.pearl + 1) % 3)
    advance(g, 1.5)
  }
  assert(g.done)
})
test("sling guide matches launch, hits, collapses crates, bounces and reuses layout", () => {
  const g = createGame("sling", { level: 2 })
  assert.equal(g.shots, 5)
  const copy = structuredClone(g.layout)
  aim(g, { x: 80, y: 98 })
  const path = guide(g)
  assert(path.length > 6)
  release(g)
  advance(g, 1 / 120)
  assert.deepEqual(path[0], { x: g.x, y: g.y })
  const t = g.towers[0]
  g.x = t.x
  g.y = t.y
  advance(g, 0.01)
  assert.equal(g.score, 1)
  const target = g.towers[1],
    count = target.crates
  g.x = target.x - 36
  g.y = 93
  g.vy = 0
  g.vx = 100
  advance(g, 0.01)
  assert.equal(target.crates, count - 1)
  assert(g.vx < 0)
  // Approach the exposed side, not the narrow gap between adjacent rocks.
  const r = g.layout.rocks.at(-1)
  g.x = r.x - 12
  g.y = r.y + 18
  g.vx = 220
  g.vy = 0
  advance(g, 0.01)
  assert(g.vx < 0)
  advance(g, 4)
  assert.equal(target.y, 100 + target.crates * 32)
  assert.deepEqual(g.layout, copy)
  assert.deepEqual(createGame("sling", { layout: g.layout, level: 2 }).layout, copy)
  assert.equal(g.shots, 4)
})
test("sling continues on the last shot, banks points and limits ammo", () => {
  const g = createGame("sling")
  for (let i = 1; i <= 10; i++) {
    g.phase = "return"
    g.from = { x: 320, y: 200 }
    g.shots = 0
    g.score = g.towers.length
    const total = totalScore(g)
    advance(g, 0.5)
    assert.equal(g.level, i + 1)
    assert.equal(totalScore(g), total)
    assert(!g.done)
  }
  assert.equal(g.shots, g.towers.length)
  g.shots = 0
  g.phase = "return"
  g.from = { x: 230, y: 184 }
  advance(g, 0.5)
  assert(g.done)
})
test("baseball keeps pitching, tightens the zone and ends on three misses", () => {
  const g = createGame("baseball")
  tap(g)
  for (let n = 0; n < 25; n++) {
    advance(g, (g.ball.x - 202) / g.speed)
    tap(g)
    while (g.phase === "result") advance(g, 0.005)
  }
  assert.equal(g.homers, 25)
  assert(!g.done && strikeZone(g) < 50)
  advance(g, 15)
  assert(g.done)
})
test("dive uses discrete strokes and gravity independently of mouse height", () => {
  const a=createGame("dive"), b=createGame("dive")
  tap(a); tap(b)
  advance(a,0.18,{x:0,y:0})
  advance(b,0.18,{x:0,y:480})
  assert.equal(a.y,b.y)
  assert(a.y>232 && a.vy>0)
  const rising=arcadeMotion(a,0.18)
  advance(a,0.34)
  assert(a.y<232 && a.vy<0)
  const falling=arcadeMotion(a,0.52)
  assert(rising.tilt<0 && falling.tilt>0)
  assert.notEqual(rising.cat, falling.cat)
  assert.notEqual(rising.human, falling.human)
  tap(a)
  assert(a.vy>0)
  advance(a,1.1)
  assert.equal(a.y,74)
  for(let i=0;i<20;i++){ tap(a); advance(a,0.06) }
  assert(a.y<=406)
})
test("first press launches the runner, the second jumps again, then landing restores both", () => {
  const g=createGame("run")
  tap(g)
  assert.equal(g.jumps,1)
  advance(g,0.23)
  assert.equal(arcadeMotion(g,.23).human,9)
  tap(g)
  advance(g,.07)
  const velocity=g.vy
  tap(g)
  assert.equal(g.vy,velocity)
  for(let i=0;i<120 && g.jumps;i++)advance(g,.01)
  assert.equal(g.jumps,0)
  assert.equal(arcadeMotion(g,1).cat,15)
  tap(g)
  assert.equal(g.jumps,1)
})
test("dive only resolves each gate once", () => {
  const g = createGame("dive")
  tap(g)
  g.gates = [{ x: 130, y: 150 }]
  advance(g, 0.05)
  assert.equal(g.lives, 2)
  for (let i = 0; i < 22; i++) {
    g.gates = [{ x: 130, y: g.y }]
    advance(g, 0.05)
  }
  assert.equal(g.score, 22)
  assert(!g.done)
  assert(gateGap({ passed: 100 }) < gateGap(g))
})
test("beach ball accelerates past six, stays catchable and punishes camping", () => {
  for (const width of [840, 1200, 2560, 3840]) {
    const make = () =>
      createGame("fetch", { width, height: Math.round(width * 0.6), start: { x: width / 2, y: 100 } })
    const g = make()
    const times = []
    for (let i = 0; i < 6000 && !g.done && g.score < 30; i++) {
      const before = g.score
      advance(g, 1 / 60, { x: g.ball.x, y: 138 })
      if (g.score !== before) times.push(i)
    }
    assert.equal(g.score, 30)
    assert(times[29] - times[24] < times[5] - times[0])
    const idle = make()
    advance(idle, 25, { x: width / 2, y: 140 })
    assert(idle.done && idle.lives === 0)
    const timeout = make()
    timeout.idle = 44.99
    timeout.px = 120
    timeout.py = 120
    advance(timeout, 0.1, { x: 120, y: 120 })
    assert(timeout.expired)
  }
})
test("fast descending balls cannot skip over the player between physics ticks", () => {
  const g = createGame("fetch", { width: 3840, height: 2160, start: { x: 1200, y: 115 } })
  g.phase = "flying"
  g.score = 100
  g.ball = { x: 1200, y: 179, vx: 0, vy: -9600 }
  advance(g, 1 / 120, { x: 1200, y: 157 })
  assert.equal(g.score, 101)
  assert(g.ball.vy > 0)
  assert(g.ball.y > g.y)
})
test("per-resident style inheritance, sleep and action weights", () => {
  const map = new Map([["form.guest", JSON.stringify({ form: "cat", pixel: true })]])
  const storage = {
    setItem: (k, v) => map.set(k, v),
    getItem: (k) => map.get(k),
    removeItem: (k) => map.delete(k),
  }
  assert.equal(preference(storage, "a").form, "cat")
  assert.equal(preference(storage, "b").form, "whale")
  assert.deepEqual(preference(storage, "a"), { form: "cat" })
  map.set("form.retired", JSON.stringify({ form: "dog" }))
  assert.equal(preference(storage, "retired").form, "whale")
  assert.equal(JSON.parse(map.get("form.retired")).form, "whale")
  const pool = actionPool({ temperament: "curious", action: "rain" }, "hum")
  assert(!pool.includes("hum"))
  assert.equal(pool.filter((k) => k === "star").length, 6)
  assert.equal(pool.filter((k) => k === "nap").length, 5)
  assert(!available({ status: "在家睡觉" }, false))
  assert(!available({ status: "在家休息", returned: {} }, false))
  assert(available({ status: "在家休息" }, false))
})
test("model payload only carries known labels and bounded conversation", () => {
  const found = observation("companion pink left unknown code")
  assert.equal(observation("toString blue"), null)
  const history = Array.from({ length: 24 }, (_, i) => ({
    role: i % 2 ? "user" : "assistant",
    text: String(i),
    raw: "discard",
  }))
  const auto = request("abc", "rev", history, "", found)
  assert.deepEqual(auto.cues, ["pink", "left", "code"])
  assert.deepEqual(auto.history, [
    { role: "assistant", text: "20" },
    { role: "assistant", text: "22" },
  ])
  assert.equal(request("abc", "rev", history, "msg").history.length, 6)
  assert.equal(observation("companion right", found).cues[0], "moved")
})
test("Windows OCR recognizes a generated image and rejects sensitive keywords without desktop capture", () => {
  assert.equal(
    execFileSync("assets/scene.exe", ["test"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 15000,
    }).trim(),
    "ok",
  )
})
