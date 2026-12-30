import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import ts from "typescript"
const source = readFileSync(new URL("../app/rally.ts", import.meta.url), "utf8")
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const { Rally, goal } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"))
for (const fps of [15, 30, 60, 120]) {
  const game = new Rally()
  game.press()
  game.step(0.5)
  const before = game.position
  game.press()
  game.paused = true
  game.step(3600)
  assert.deepEqual(game.position, before)
  assert(!game.canHit)
  game.press()
  game.step(2)
  assert.equal(game.phase, "miss")
  game.press()
  for (let i = 0; i < goal; i++) {
    for (let j = 0; j < 2 * fps && !game.canHit; j++) game.step(1 / fps)
    assert(game.canHit)
    game.step(0.15)
    const contact = game.position
    game.press()
    assert.deepEqual(game.position, contact)
    game.press()
    assert.equal(game.hits, i + 1)
    for (let j = 0; j < 2 * fps && game.phase === "outgoing"; j++) game.step(1 / fps)
  }
  assert.equal(game.phase, "won")
  game.press()
  assert.equal(game.hits, 0)
  assert.equal(game.phase, "incoming")
}
console.log(
  "PASS · rally timing, continuous arcs, pause, misses, double clicks, six-ball win and replay at 15–120 fps",
)

for (const timing of [0.7901, 0.9, 1, 1.079]) {
  const game = new Rally()
  game.press()
  for (let hit = 0; hit < goal; hit++) {
    game.step(game.duration * timing - game.time)
    assert(game.canHit)
    game.press()
    while (game.phase === "outgoing") {
      const { x, y } = game.position
      assert(x >= 9 && x <= 231 && y >= 9 && y <= 131)
      game.step(1 / 120)
    }
  }
  assert.equal(game.phase, "won")
}
console.log("PASS · early and late returns stay entirely within the court")
