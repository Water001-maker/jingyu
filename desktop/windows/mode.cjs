/* eslint-disable @typescript-eslint/no-require-imports -- Electron main process */
const { spawn } = require("node:child_process")
const { createInterface } = require("node:readline")
const { nativeTool } = require("./platform.cjs")
const fs = require("node:fs")
const modes = { auto: "自动识别", normal: "普通模式", game: "游戏模式" }
const labels = {
  game: "游戏中",
  media: "浏览器 / 影音",
  office: "日常办公",
  normal: "普通桌面",
  pending: "识别中",
  failed: "识别不可用",
}
// JingyuNative accepts just the parent PID. Only Windows emits focus tags.
function activityArgs(platform, pid) {
  return platform === "darwin" ? [String(pid)] : [String(pid), "tags"]
}
class Modes {
  constructor(file, notify) {
    this.file = file
    this.notify = notify
    this.category = "pending"
    let saved = {}
    try {
      saved = JSON.parse(fs.readFileSync(file, "utf8"))
    } catch {}
    this.mode = Object.hasOwn(modes, saved?.mode) ? saved.mode : "auto"
    this.extra = Array.isArray(saved?.extra)
      ? saved.extra.filter((n) => typeof n === "string" && n.length < 250 && !/[|\r\n]/.test(n))
      : []
    this.blocked = this.mode !== "normal"
  }
  status() {
    return {
      mode: this.mode,
      label: modes[this.mode],
      category: labels[this.category],
      blocked: this.blocked,
      extra: this.extra,
    }
  }
  apply(blocked) {
    this.blocked = blocked
    this.notify(this.status())
  }
  sample(sample) {
    const [value,tag]=sample.split("|")
    if (!Object.hasOwn(labels, value)) return
    this.tag=tag
    this.category = value
    if (this.mode !== "auto") return
    if (value === "game" || value === "pending") {
      clearTimeout(this.resume)
      this.resume = null
      this.apply(true)
    } else if (this.blocked && this.seenGame) {
      // Don't flash a pet over a game while the game swaps its render window.
      if (!this.resume)
        this.resume = setTimeout(() => {
          this.resume = null
          if (this.mode === "auto" && this.category !== "game") this.apply(false)
        }, 350)
    } else this.apply(false)
    if (value === "game") this.seenGame = true
  }
  change(mode, extra = this.extra) {
    if (!Object.hasOwn(modes, mode)) return
    this.tag=undefined
    this.mode = mode
    this.extra = extra
    fs.writeFileSync(this.file, JSON.stringify({ mode, extra }))
    this.start()
  }
  stop() {
    clearTimeout(this.resume)
    this.resume = null
    clearTimeout(this.retry)
    clearTimeout(this.timeout)
    const old = this.child
    this.child = null
    if (old) old.kill()
  }
  start() {
    this.stop()
    if (this.mode !== "auto") {
      this.category = "normal"
      this.apply(this.mode === "game")
      return
    }
    this.category = "pending"
    this.seenGame = false
    this.apply(true)
    const child = (this.child = spawn(nativeTool("activity"), activityArgs(process.platform, process.pid), {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    }))
    const failed = () => {
      if (this.child !== child) return
      this.stop()
      this.sample("failed")
      this.retry = setTimeout(() => this.start(), 30000)
    }
    child.once("error", failed)
    child.once("exit", failed)
    child.stdin.on("error", failed)
    child.stdin.end(this.extra.join("|") + "\n")
    this.timeout = setTimeout(failed, 6000)
    createInterface({ input: child.stdout }).on("line", (value) => {
      if (this.child !== child) return
      clearTimeout(this.timeout)
      this.sample(value)
    })
  }
}
// Win+D and shell restore can change the native window without changing the
// renderer's hidden flag. Repair only the pet, never activate another window.
function reconcileWindow(pet, blocked, manual, locked) {
  if (!pet || pet.isDestroyed() || locked) return
  if (blocked || manual) {
    if (pet.isVisible()) pet.hide()
  } else if (pet.isMinimized() || !pet.isVisible()) {
    pet.showInactive()
  }
}
module.exports = { Modes, modes, reconcileWindow, activityArgs }
