import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { copyFileSync, mkdtempSync, unlinkSync, rmdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Modes, reconcileWindow, activityArgs } from "../mode.cjs"

test("launch each platform's native helper with its supported arguments", () => {
  assert.deepEqual(activityArgs("darwin", 1234), ["1234"])
  assert.deepEqual(activityArgs("win32", 1234), ["1234", "tags"])
})

test("native foreground rules distinguish games, office and full-screen media", () => {
  const exe = fileURLToPath(new URL("../assets/activity.exe", import.meta.url))
  assert.equal(execFileSync(exe, ["test"], { windowsHide: true, encoding: "utf8" }).trim(), "ok")
})
test("a running game on an isolated desktop stops hiding pets under another app, minimized or hidden", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "jingyu-window-"))
  const exe = join(dir, "fixture-win64-shipping.exe")
  const office=join(dir,"fixture-office.exe")
  t.after(() => {
    try {
      unlinkSync(exe)
      unlinkSync(office)
    } finally {
      rmdirSync(dir)
    }
  })
  const compiler = join(process.env.SystemRoot, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe")
  const opts = { cwd: fileURLToPath(new URL("../", import.meta.url)), windowsHide: true, encoding: "utf8" }
  execFileSync(compiler, [
    "/nologo", "/codepage:65001", "/target:exe", "/platform:x64", "/main:WindowTest",
    "/out:" + exe, "activity.cs", "test\\activity-window.cs",
  ], opts)
  copyFileSync(exe,office)
  const cycle=["normal","game","game","game","game"]
  const actual=execFileSync(exe, [], {...opts,timeout:15000}).trim().split(/\s+/)
  assert.deepEqual(actual, ["normal","game","normal","game",...Array(5).fill(cycle).flat(),"normal"])
})
test("leaving a game restores the pet quickly and a focus bounce cancels the restore", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const changes = []
  const monitor = new Modes("", (status) => changes.push(status.blocked))
  monitor.sample("game")
  monitor.sample("normal")
  t.mock.timers.tick(300)
  assert.equal(monitor.blocked, true)
  monitor.sample("game")
  t.mock.timers.tick(1000)
  assert(!changes.includes(false))
  for (const category of ["normal", "office", "media"]) {
    monitor.sample("game")
    monitor.sample(category)
    t.mock.timers.tick(450)
    assert.equal(monitor.blocked, false)
    assert.equal(monitor.category, category)
  }
  monitor.sample("game")
  monitor.sample("normal")
  monitor.stop()
  t.mock.timers.tick(1000)
  assert.equal(monitor.blocked, true)
})
test("a shell-minimized pet comes back without focus, never over a game or manual hide", () => {
  let visible=true,minimized=false,shown=0
  const pet={isDestroyed:()=>false,isVisible:()=>visible,isMinimized:()=>minimized,
    showInactive(){visible=true;minimized=false;shown++},hide(){visible=false}}
  for(let n=0;n<5;n++){
    reconcileWindow(pet,true,false,false)
    assert(!visible)
    reconcileWindow(pet,false,false,false)
    assert(visible)
    minimized=true
    reconcileWindow(pet,false,false,false)
    assert(!minimized)
    reconcileWindow(pet,false,false,false)
    reconcileWindow(pet,false,true,false)
    assert(!visible)
    reconcileWindow(pet,false,false,true)
    assert(!visible)
  }
  assert.equal(shown,10)
})
test("foreground tags repeatedly hide the same running game and restore on desktop",t=>{
  t.mock.timers.enable({apis:["setTimeout"]})
  const monitor=new Modes("",()=>{})
  for(let n=0;n<6;n++){
    monitor.sample(n%2?"game|delta":"game|lol")
    assert(monitor.blocked)
    monitor.sample("normal")
    t.mock.timers.tick(200)
    monitor.sample("game|lol")
    t.mock.timers.tick(400)
    assert(monitor.blocked)
    monitor.sample(["office|code","normal","media|media"][n%3])
    t.mock.timers.tick(350)
    assert(!monitor.blocked)
  }
  monitor.stop()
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
