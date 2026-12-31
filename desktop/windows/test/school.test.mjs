import test from "node:test"
import { gaze, follow, spaceApart } from "../school-play.mjs"
import assert from "node:assert/strict"
import { School, recallTeam } from "../school.mjs"

test("all three pets follow the same pointer from their own positions", () => {
  const ui = { moved: 10, pointer: { x: 300, y: 260 }, area: { width: 1024, height: 768 } }
  for (const [x, y] of [
    [150, 180],
    [400, 300],
    [650, 160],
  ]) {
    const pet = { x, y, style: { form: "whale" } }
    const { dx, dy } = gaze(pet, ui, 30)
    follow(pet, dx, dy, 0, false, false)
    assert.equal(pet.right, x < 300)
    assert.equal(pet.dy > 0, y < 260)
    assert.equal(pet.angle > 0, y < 260 === x < 300)
    assert.equal(gaze(pet, ui, 2411), undefined)
    assert.equal(gaze(pet, { ...ui, pointer: { x: -1, y: 120 } }, 30), undefined)
    assert.equal(gaze(pet, { ...ui, reduced: true }, 30), undefined)
    follow(pet, 0, 0, 0, false, true)
    assert.equal(pet.angle, 0)
  }
})
test("only heard turns persist across reordered seats in the same team", () => {
  const map = new Map()
  const storage = { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v) }
  const team = ["a", "b", "c"]
  const r = recallTeam("a", team, storage)
  for (let i = 0; i < 9; i++) r.heard(team[i % 3], "turn" + i)
  assert.deepEqual(r.past, [])
  assert.deepEqual(recallTeam("a", ["b", "c", "a"], storage).past, r.dialogue.slice(-6))
  assert.deepEqual(recallTeam("a", ["a", "b"], storage).past, [])
  assert.deepEqual(recallTeam("b", team, storage).past, [])
})
test("crowded fish settle near the drop instead of scattering, including corners", () => {
  for (const x of [68, 500, 932])
    for (const y of [66, 400, 734]) {
      const point = { x, y }
      const spots = spaceApart([point, point, point], { width: 1000, height: 800 })
      assert.deepEqual(spots[0], point)
      assert(spots.every((p) => p.y === point.y))
      for (const [i, p] of spots.entries()) {
        assert(p.x >= 68 && p.x <= 932 && p.y >= 66 && p.y <= 734)
        assert(Math.hypot(x - p.x, y - p.y) < 280)
        for (const q of spots.slice(0, i)) assert(Math.abs(p.x - q.x) >= 125 || Math.abs(p.y - q.y) >= 106)
      }
    }
})
test("one local inspection triggers a team discussion and sends no page content", async () => {
  const { Conversation } = await import("../conversation.mjs")
  const calls = [],
    scenes = []
  const ui = {
    screenMode: "front",
    x: 120,
    y: 80,
    school: {
      react: (scene) => {
        scenes.push(scene)
        return true
      },
    },
  }
  const chat = new Conversation(ui)
  const old = globalThis.window
  globalThis.window = {
    desktop: {
      ask: async (name) => {
        calls.push(name)
        return "video local-danmaku bright"
      },
    },
  }
  try {
    await chat.look(true)
    assert.deepEqual(calls, ["inspect"])
    assert.deepEqual(scenes, ["danmaku"])
    assert.deepEqual(chat.observed.cues, ["bright"])
    assert.deepEqual(chat.log, [])
    ui.screenMode = ""
    await chat.look(true)
    assert.equal(calls.length, 1)
  } finally {
    if (old === undefined) delete globalThis.window
    else globalThis.window = old
  }
})

test("late or failed AI calls cannot produce scripted or stale lines", async () => {
  const old = globalThis.window
  const g = Object.create(School.prototype)
  const round = { manual: true, revision: "r", team: ["a", "b"], history: { dialogue: [], past: [] } }
  const line = ["a", ""]
  Object.assign(g, {
    ui: { pet: { id: "a" }, chat: { model: { revision: "r" } }, unoccupied: true, notice: () => {} },
    members: [],
    lines: [line],
    round,
    topic: () => "auto",
    bubble: {},
    pearl: {},
    toy: {},
  })
  try {
    let release
    globalThis.window = {
      desktop: {
        ask: () =>
          new Promise((resolve) => {
            release = resolve
          }),
      },
    }
    const pending = g.generate(round, line)
    g.end()
    release({ text: "stale" })
    await pending
    assert.equal(line[1], "")
    g.round = round
    g.lines = [line]
    const failed = g.generate(round, line)
    release({ error: "offline" })
    await failed
    assert.equal(g.error, "offline")
    assert(!g.speaking && g.bubble.hidden)
    assert.equal(line[1], "")
  } finally {
    if (old === undefined) delete globalThis.window
    else globalThis.window = old
  }
})

test("a cat can bristle and its listener flinches only while present", () => {
  const school = Object.create(School.prototype)
  Object.assign(school, {
    ui: {},
    lines: [["cat", "哼！别抢我的毛线球"]],
    at: 5000,
    spokenAt: 500,
    round: { team: ["cat", "other"] },
  })
  const reaction = (id) => {
    const pose = {}
    school.gesture({ pet: { id }, style: { form: "cat" } }, pose, 1000)
    return pose.act
  }
  assert.equal(reaction("cat"), "hiss")
  assert.equal(reaction("other"), "startle")
  assert.equal(reaction("unrelated"), undefined)
  school.ui.reduced = true
  assert.equal(reaction("cat"), undefined)
})
test("yarn returns to the paw and grooming yields to dragging", async () => {
  const { animalMotion } = await import("../kitten.mjs")
  const frame = (act, progress, touch) => animalMotion({ act, progress, touch })
  const near = frame("yarn", 0.25),
    far = frame("yarn", 0.375)
  assert(near.reach > far.reach && near.ballX > far.ballX && near.ballY > far.ballY)
  assert.equal(frame("groom", 0.5).turn, 1)
  assert.equal(frame("groom", 0.5, { kind: "lift" }).turn, 0)
  assert.equal(frame("wash", 0.5).wash, 1)
})
test("keep chosen artwork and avoid duplicate fallback human roles", async () => {
  const { distinctDesign, identity } = await import("../identity.mjs")
  const base = identity({ id: "test" })
  const other = distinctDesign(base, [base])
  const third = distinctDesign(base, [base, other])
  assert.equal(new Set([base.role, other.role, third.role]).size, 3)
  const custom = { ...base, atlas: {} }
  assert.equal(distinctDesign(custom, [base, other]), custom)
})

test("retired hybrid becomes a normal walking cat and stays out of the menu", async () => {
  const { forms, swims, savedForm, preference } = await import("../behavior.mjs")
  const storage = new Map([["form.a", JSON.stringify({ form: "whaleCat" })]])
  const selected = preference({ getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) }, "a")
  assert.equal(selected.form, "cat")
  assert.equal(savedForm("whaleCat"), "cat")
  assert.equal(JSON.parse(storage.get("form.a")).form, "cat")
  assert.equal(swims("cat"), false)
  assert(!Object.hasOwn(forms, "whaleCat"))
})
