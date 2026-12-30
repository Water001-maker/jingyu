// Offline, deterministic checks. No database, network, model or real timers.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import ts from "typescript"
const source = readFileSync(new URL("../app/bay-life.ts", import.meta.url), "utf8")
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const { arrive, advance, changeBay, weatherAt, bayHour, bayStatus, bayMoment, petTemperament, pendingReturn, minute, hour, letter, namesOfFinds } =
  await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"))
assert.equal(petTemperament("很活泼", "慢热"), "calm")
assert.equal(petTemperament("好奇", "调皮、可爱"), "lively")
assert.equal(petTemperament("喜欢追问"), "curious")
assert.equal(petTemperament("温柔又活泼"), "balanced")
assert.equal(petTemperament(), "balanced")
const day = 24 * hour,
  morning = Date.parse("2026-01-02T09:00:00+08:00")
const peers = [
  { id: "future", since: morning + day },
  { id: "guest", since: morning },
  { id: "resident", since: 0 },
]
const update = (s, kind, value, on) => changeBay(s, { kind, value, on })
const go = (s, now) => advance(s, "resident", now, peers)
const life = arrive(morning)
assert.equal(life.next, morning + 15 * minute)
assert.equal(go(life, life.next - 1).away, null)
assert.equal(go(life, life.next).away.back, morning + 50 * minute)
assert.equal(go(life, life.away.back - 1).trips, 0)
go(life, life.away.back)
assert.equal(life.cards.length, 2)
assert.equal(life.display, life.cards[0].find)
assert.equal(life.log.filter((e) => e.what === "回家").length, 1)
assert.equal(life.trips, 1)
for (const [k, v] of [
  ["pack", 2.5],
  ["pack", -1],
  ["pack", 6],
  ["pack", "1"],
  ["read", NaN],
  ["display", -2],
  ["display", 18],
  ["star", life.start],
  ["grant", 0],
]) {
  const before = structuredClone(life)
  assert(!update(life, k, v))
  assert.deepEqual(life, before)
}
const one = structuredClone(life)
for (let i = 0; i < 100; i++) go(life, morning + 50 * minute)
assert.deepEqual(one, life)
assert(update(life, "display", -1))
assert(update(life, "display", one.display))
console.log("PASS · first trip, invalid actions and repeat reads")

for (let gear = 1; gear <= 5; gear++) {
  const s = arrive(morning)
  assert(update(s, "pack", gear))
  go(s, s.next)
  assert.equal(s.gear, 0)
  assert.equal(s.away.gear, gear)
  const { back, sea, find } = s.away
  assert.equal(Math.floor(find / 3) + 1, sea)
  assert(update(s, "pack", 2))
  go(s, back)
  assert.equal(s.gear, 2)
  assert(letter(s.cards[0]).includes(namesOfFinds[find]))
  if (gear === 1) assert.match(letter(s.cards[0]), /相机/)
  if (gear === 3) assert.equal(s.next, back + hour)
  if (gear === 4) assert(letter(s.cards[0]).length > letter({ ...s.cards[0], gear: 0 }).length)
  if (gear === 5) {
    assert.deepEqual(s.visits, [{ at: back, until: back + 55 * minute, id: "guest" }])
    assert.equal(bayStatus(s, "resident", back)[0], "朋友来访")
    assert.equal(bayStatus(s, "resident", back + 55 * minute)[0], "在家休息")
  }
  go(s, s.next)
  assert.notEqual(s.away.sea, sea)
}
const explorer = arrive(morning)
const seas = new Set()
for (let i = 0; i < 6; i++) {
  update(explorer, "pack", 2)
  go(explorer, explorer.next)
  seas.add(explorer.away.sea)
  go(explorer, explorer.away.back)
}
assert.equal(seas.size, 6)
for (let i = 0; i < 40; i++) {
  update(explorer, "pack", i % 2 ? 1 : 4)
  go(explorer, explorer.next)
  const { back } = explorer.away
  go(explorer, back)
  assert.equal(explorer.cards[0].at, back)
}
console.log("PASS · camera, telescope, snack, book, gift and mutually eligible guests")

const dark = arrive(morning + 12 * hour)
go(dark, morning + 13 * hour)
assert.equal(bayHour(dark.next), 7)
assert.equal(bayStatus(dark, "resident", morning + 14 * hour)[0], "在家睡觉")
const weathers = new Set()
for (let h = 0; h < 24 * 60; h++) {
  const at = morning + h * hour
  const weather = weatherAt("resident", at)
  assert.equal(weather, weatherAt("resident", at))
  if (bayHour(at) >= 19 || bayHour(at) < 6) assert.notEqual(weather, 3)
  weathers.add(weather)
}
assert.equal(weathers.size, 4)
const end = morning + 30 * day
const online = arrive(morning)
for (let t = morning; t <= end; t += 20 * minute) go(online, t)
const offline = go(arrive(morning), end)
assert.deepEqual(offline, online)
const favorites = offline.cards.slice(0, 30)
for (const c of favorites) assert(update(offline, "star", c.at, true))
assert(!update(offline, "star", offline.cards[30].at, true))
go(offline, end + 3650 * day)
assert.equal(offline.cards.length, 90)
assert.equal(offline.cards.at(-1).at, morning)
for (const c of favorites) assert(offline.cards.some((x) => x.at === c.at && x.star))
assert.equal(
  offline.finds.reduce((sum, f) => sum + f.n, 0),
  offline.trips,
)
assert(offline.trips < 24 * 121 && offline.log.length <= 60 && offline.visits.length <= 30)
assert.equal(new Set(offline.cards.map((c) => c.at)).size, 90)
assert.equal(new Set(offline.log.map((e) => e.what + e.at)).size, offline.log.length)
console.log("PASS · night, weather, 30 days online vs offline, bounded 10-year absence and star cap")

for (const gear of [1,4]) {
  const state=arrive(morning)
  update(state,"pack",gear)
  assert.equal(bayMoment(state,"resident",morning).action,"pack")
  const at=state.next
  advance(state,"resident",at,[])
  const middle=at+14*minute
  const moment=bayMoment(state,"resident",middle)
  assert.equal(moment.action,gear===1?"camera":"book")
  assert.notEqual(moment.greeting,moment.again)
  assert.notEqual(moment.greeting,bayMoment(state,"resident",middle,"安静慢热").greeting)
  assert.deepEqual(moment,bayMoment(state,"resident",middle))
  assert(!JSON.stringify(moment).includes(namesOfFinds[state.away.find]))
  const home=state.away.back
  advance(state,"resident",home,[])
  assert.equal(bayMoment(state,"resident",home).action,"return")
  assert.notEqual(moment.key,bayMoment(state,"resident",home).key)
  const card=state.cards[0]
  assert.match(letter(card),gear===1?/终于拍到/:/小鱼念了你装的故事书/)
  assert(!letter({...card,scene:undefined}).includes("终于拍到"))
  assert.equal(bayMoment(state,"resident",morning+14*hour).action,"sleep")
}
console.log("PASS · contextual touch, personality, deterministic props, linked letters and sleep")

const progress = structuredClone(one)
const firstAt = pendingReturn(progress).at
assert(!update(progress, "viewed", progress.start))
assert(!update(progress, "viewed", firstAt + 1))
assert(update(progress, "viewed", firstAt))
assert.equal(pendingReturn(progress), undefined)
assert(!progress.cards[0].seen)
go(progress, progress.next)
assert(!update(progress, "viewed", progress.away.back))
go(progress, progress.away.back)
const secondAt = pendingReturn(progress).at
assert(update(progress, "read", firstAt))
assert.equal(pendingReturn(progress).at, secondAt)
progress.cards = progress.cards.filter(c => c.at !== secondAt)
assert(update(progress, "viewed", secondAt))
assert(update(progress, "viewed", firstAt))
assert.equal(progress.viewedReturn, secondAt)
assert.equal(pendingReturn(progress), undefined)
assert.equal(progress.trips, 2)
console.log("PASS · idempotent shared progress, late and future acknowledgements, return without letter")
