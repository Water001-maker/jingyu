import { directGame, games, createGame, advance, tap, aim, release, score, totalScore, clamp, ease } from "./games.mjs"
import { drawGame } from "./art.mjs"
const btn = (id, name) => `<button data-id="${id}">${name}</button>`
const $ = (id) => document.getElementById(id)
const field = $("field"),
  bar = $("bar"),
  controls = $("controls")

export class Stage {
  constructor(ui) {
    this.ui = ui
  }
  get direct() {
    return directGame(this.game?.kind) && !this.game.done && !this.game.paused && !this.ui.opened
  }
  press() {
    if (!this.direct) return
    this.control("play")
  }
  start(kind, options = {}) {
    const s = this.ui
    if (!this.game) this.actor=s.panelActor
    s.close()
    s.stop()
    if (!this.game) this.home = { x: s.x, y: s.y }
    this.from = { x: s.x, y: s.y }
    this.entry = s.reduced ? 0 : 0.55
    this.age = 0
    this.game = createGame(kind, {
      width: s.area.width,
      height: s.area.height,
      start: { x: s.x, y: s.area.height - s.y },
      reduced: s.reduced,
      ...options,
    })

    this.finishAt = null
    this.recordKey = "arcade.best." + (kind === "dive" ? "dive.tap" : kind)
    this.best = Math.max(0, Number(localStorage.getItem(this.recordKey)) || 0)
    this.newBest = false
    const fetch = kind === "fetch"
    // The game lives on the desktop. Keep the transparent canvas close to the
    // sprites, anchored just above the taskbar. Only beach ball uses the full work area.
    const { width: W, height: H } = s.area
    const scale = fetch ? 1 : Math.min(kind === "sling" ? 1.06 : 1.32, (W - 24) / 800, (H - 76) / 480)
    this.scale = scale
    const width = fetch ? W : Math.ceil(800 * scale)
    const height = fetch ? H : Math.ceil(({ baseball: 340, shells: 365, run: 455 }[kind] || 480) * scale)
    this.left = Math.round((W - width) / 2)
    this.bottom = H + (kind === "sling" ? Math.round(40 * scale) : 0)
    const top = H - height
    const hudY = fetch ? 12 : top - 56
    this.extent = fetch ? null : { x: this.left, y: hudY, width, height: H - hudY }
    Object.assign(field.style, {
      left: this.left + "px",
      top: top + "px",
      width: width + "px",
      height: height + "px",
    })
    bar.style.top = hudY + "px"
    controls.style.left = this.left + (["run", "baseball", "dive"].includes(kind) ? 130 : 400) * scale + "px"
    controls.style.setProperty("--choice-width", 122 * scale + "px")
    this.dragging = false
    field.width = Math.round(width * devicePixelRatio)
    field.height = Math.round(height * devicePixelRatio)
    field.hidden = bar.hidden = false
    localStorage.invite = Date.now() + 7200000
    this.refresh()
    this.update(0)
    s.hit()
    s.nativeMenu()
  }
  end(immediate = false) {
    if (!this.game) return
    const g = this.game
    if (g.done && !immediate)
      this.actor?.chat?.afterGame("刚刚玩了" + games[g.kind][0] + "，" + score(g).replace(/♥/g, "") + "！")
    this.game = null
    this.actor = null
    this.input(false)
    this.extent = null
    this.dragging = false
    bar.hidden = controls.hidden = field.hidden = true
    field.width = field.height = 1
    if (!immediate && !this.ui.reduced) this.ui.swimTo(this.home, 0.65, "return")
    else Object.assign(this.ui, this.home)
    this.ui.hit()
    this.ui.nativeMenu()
  }
  control(id) {
    const g = this.game
    if (!g) return
    switch (id) {
      case "pause":
        g.paused = !g.paused
        g.idle = 0
        break
      case "resume":
        g.paused = false
        this.ui.close()
        break
      case "retry":
        return this.start(g.kind, { layout: g.level === 1 ? g.layout : undefined })
      case "new":
        return this.start("sling")
      case "end":
        return this.end()
      case "play":
        tap(g)
        break
      default:
        if (id.startsWith("pick.")) tap(g, Number(id.slice(5)))
    }
    this.refresh()
  }
  pull(p) {
    const g = this.game
    if (g.kind !== "sling" || g.phase !== "ready" || g.paused || this.entry > 0) return
    this.dragging = true
    aim(g, this.local(p))
  }
  local(p) {
    return { x: (p.x - this.left) / this.scale, y: (this.bottom - p.y) / this.scale }
  }
  drop() {
    if (this.dragging && this.game) release(this.game)
    this.dragging = false
  }
  input(active) {
    if (active === this.listening) return
    this.listening = active
    field.classList.toggle("tap", active)
    window.desktop.command("focus", active)
  }
  refresh() {
    this.input(this.direct)
    const g = this.game
    const title = games[g.kind][0]
    const verdict = g.paused
      ? "已暂停"
      : g.done
        ? this.newBest
          ? "新纪录！"
          : "本局结束"
        : g.verdict ||
          (g.kind === "fetch"
            ? g.phase === "missed"
              ? "差一点！再来"
              : "移到球下方"
            : g.kind === "shells"
              ? {
                  show: "看准珍珠",
                  swap: "看仔细啦",
                  pick: "藏在哪里？",
                  reveal: g.choice === g.pearl ? "猜对啦！" : "再试试",
                }[g.phase]
              : "")
    const hint = { run: "空格 / 单击 · 二段跳", dive: "空格 / 单击 · 上浮", baseball: g.phase === "ready" ? "空格 / 单击 · 发球" : "空格 / 单击 · 挥棒" }
    const note = verdict || hint[g.kind] || (g.phase === "ready" ? g.hint : "")
    const html =
      btn("games", title + " ▾") +
      "<span>" +
      (g.kind === "sling" ? "第 " + g.level + " 关　" : "") +
      score(g) +
      "　最佳 " +
      this.best +
      "</span>" +
      (note ? "<small>" + note + "</small>" : "") +
      (g.done ? "" : btn("pause", g.paused ? "继续" : "暂停")) +
      btn("retry", g.done ? "再来一局" : "重试") +
      (g.kind === "sling" ? btn("new", "随机重开") : "") +
      btn("end", "✕")
    if (this.bar !== html) {
      this.bar = html
      bar.innerHTML = html
    }
    const action = g.phase === "ready" ? {rain:"接星星", shells:"开始寻宝"}[g.kind] : ""
    const actions =
      g.done || g.paused
        ? ""
        : g.phase === "pick"
          ? ["左边", "中间", "右边"].map((v, i) => btn("pick." + i, v)).join("")
          : action
            ? btn("play", action)
            : ""
    if (actions !== this.buttons) {
      this.buttons = actions
      controls.innerHTML = actions
    }
    controls.hidden = !actions
    controls.classList.toggle("pick", g.phase === "pick")
  }
  update(dt) {
    const g = this.game,
      s = this.ui
    if (!g) return
    const p = this.local(s.pointer)
    if (this.dragging) aim(g, p)
    if (!g.paused) {
      this.age += dt
      if (this.entry > 0) this.entry = Math.max(0, this.entry - dt)
      else advance(g, dt, p)
    }
    const points = totalScore(g)
    if (points > this.best) {
      this.best = points
      this.newBest = true
      localStorage.setItem(this.recordKey, String(points))
    }
    if (g.expired) {
      this.end()
      return
    }
    const u = ease(1 - this.entry / 0.55)
    const x = this.left + g.x * this.scale,
      y = this.bottom - g.y * this.scale
    s.x = this.from.x + (x - this.from.x) * u
    s.y = this.from.y + (y - this.from.y) * u
    s.size = 1 + ((g.kind === "fetch" ? 1 : g.kind === "sling" ? 0.39 : 0.78) * this.scale - 1) * u
    if (g.kind === "fetch" && g.done) {
      const elapsed = this.age - (this.finishAt ??= this.age)
      const f = s.reduced ? 1 : ease(clamp(elapsed / 0.62, 0, 1))
      s.x += (this.home.x - s.x) * f
      s.y += (this.home.y - s.y) * f
      if (elapsed >= 45) {
        this.end(true)
        return
      }
    } else this.finishAt = null
    this.refresh()
    const c = field.getContext("2d")
    c.resetTransform()
    c.clearRect(0, 0, field.width, field.height)
    c.scale(devicePixelRatio, devicePixelRatio)

    c.translate(0, field.height / devicePixelRatio + this.bottom - s.area.height)
    c.scale(this.scale, this.scale)
    c.globalAlpha = u
    c.imageSmoothingEnabled = false
    drawGame(c, g)
  }
}
