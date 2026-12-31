import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { mkdtempSync, unlinkSync, rmdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Modes } from "../mode.cjs"

test("native foreground rules distinguish games, office and full-screen media", () => {
  const exe = fileURLToPath(new URL("../assets/activity.exe", import.meta.url))
  assert.equal(execFileSync(exe, ["test"], { windowsHide: true, encoding: "utf8" }).trim(), "ok")
})
test("auto receives only a category from the native process and manual modes persist", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "jingyu-mode-"))
  const file = join(dir, "display-mode.json")
  let report
  const snapshot = new Promise((resolve) => {
    report = resolve
  })
  const monitor = new Modes(file, (status) => {
    if (status.category !== "识别中") report(status)
  })
  t.after(() => {
    monitor.stop()
    try {
      unlinkSync(file)
    } catch {}
    rmdirSync(dir)
  })
  assert.equal(monitor.mode, "auto")
  monitor.start()
  const status = await snapshot
  assert.ok(["普通桌面", "游戏中", "日常办公", "浏览器 / 影音"].includes(status.category))
  assert.equal(status.blocked, status.category === "游戏中")
  monitor.change("game", ["测试游戏"])
  assert.equal(monitor.child, null)
  const restored = new Modes(file, () => {})
  assert.deepEqual(restored.extra, ["测试游戏"])
  assert.equal(restored.mode, "game")
  assert.ok(restored.blocked)
  restored.change("normal")
  restored.sample("game")
  assert.equal(restored.blocked, false)
})
