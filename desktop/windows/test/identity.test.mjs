import test from "node:test"
import assert from "node:assert/strict"
import { identity, chooseIdle } from "../identity.mjs"
import { actionPool } from "../behavior.mjs"
import profileHints from "../profile.cjs"
import { press, track, swing, response, reply } from "../touch.mjs"

test("profile hints are categorical, stable for one resident and reflect explicit preferences", () => {
  const design = profileHints({ voice: "活泼", bio: "歌手" }, "安静的薄荷绿发天文学家，爱听音乐")
  assert.deepEqual(design, { role: 1, hue: 2, interest: 0, mood: 0 })
  const pet = { id: "42", name: "浪花", temperament: "lively", design }
  const a = identity(pet)
  assert.deepEqual(a, identity({ ...pet, action: "rain" }))
  assert.equal(a.theme, "薄荷")
  assert.equal(a.name, "观星师")
  assert.equal(a.favorite, "hum")
  assert.equal(a.nature, "calm")
  const b = identity({ ...pet, design: profileHints({}, "开朗的红发探险家") })
  assert.equal(b.name, "探险家")
  assert.equal(b.theme, "珊瑚")
  assert.ok(b.speed > a.speed && b.pace < a.pace)
  assert.equal(identity(pet, -1).tint, null)
  assert.equal(identity(null).name, "小信使")
  assert.deepEqual(identity(pet, 123), identity(pet, 123))
  const variety = new Set(Array.from({ length: 24 }, (_, i) => identity({ id: "fish" + i }).theme))
  assert.ok(variety.size > 3)
  for (let i = 0; i < 30; i++) assert.notEqual(chooseIdle(a, pet, actionPool, "hum"), "hum")
})
test("lifting, shaking, damped recovery and landing respond to pointer movement", () => {
  const d = press({ x: 0, y: 0 }, 0, 0, 100)
  track(d, { x: 1, y: 0 }, 250)
  assert.equal(swing(d, 250, 0.05), null)
  track(d, { x: 1, y: 0 }, 275)
  assert.equal(swing(d, 275, 0.02).kind, "lift")
  for (const [i, x] of [45, -45, 45].entries()) track(d, { x, y: 0 }, 300 + i * 20)
  const r = swing(d, 345, 0.09)
  assert.ok(r.kick && r.tilt > 0 && d.turns === 2)
  for (let i = 0; i < 90; i++) swing(d, 365 + i * 17, 1 / 60)
  assert.ok(Math.abs(d.rotation) < 0.01)
  assert.equal(response("land", 40).kind, "land")
  assert.ok(response("land", 210).y < 0)
  assert.equal(response("land", 550), null)
})
test("touch lines vary with role without immediate repeats", () => {
  const person = identity({ id: "a", design: { role: 2 } })
  let last = ""
  for (let i = 0; i < 40; i++) {
    const line = reply("head", "sailor", last, null, person)
    assert.notEqual(line, last)
    assert.match(line, /护目镜|风吹/)
    last = line
  }
})
