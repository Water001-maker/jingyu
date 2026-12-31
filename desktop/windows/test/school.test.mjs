import test from "node:test"
import assert from "node:assert/strict"
import { script as choose } from "../school.mjs"
import { readFileSync } from "node:fs"
const stories = JSON.parse(readFileSync(new URL("../../school.json", import.meta.url)))
const script = (pets, first, turn, recent) => choose(pets, first, turn, recent, stories)

const a = { id: "a", name: "云朵", temperament: "calm" }
const b = { id: "b", name: "小橘", temperament: "lively" }
const c = { id: "c", name: "桃桃", temperament: "curious" }
test("school alternates, rotates the opener, and leaves sleepers alone", () => {
  const recent = []
  for (let i = 0; i < 150; i++) {
    const lines = script([a, b, c], null, i, recent)
    assert.equal(lines[0][0], [a, b, c][i % 3].id)
    assert.equal(new Set(lines.map((row) => row[0])).size, 3)
    assert.equal(new Set(recent).size, recent.length)
    for (const [, line] of lines) assert.doesNotMatch(line, /[{}]/)
  }
  const nap = { ...b, status: "在家睡觉" }
  assert.deepEqual(
    script([a, nap, c], "c", 0, []).map((r) => r[0]),
    ["c", "a", "c"],
  )
  assert.deepEqual(script([a, nap], null, 0, []), [])
})
test("the opener can talk about its own return or current trip", () => {
  const visitor = { ...b, returned: { place: "暖流港", item: "彩虹贝" } }
  assert.match(script([a, visitor], "b", 0, [])[0][1], /暖流港.*彩虹贝/)
  assert.match(script([{ ...a, destination: "泡泡湾" }, b], null, 0, [])[0][1], /泡泡湾/)
})
