import { advanceStride } from "./stride.mjs"
import { Atelier } from "./atelier.mjs"
import { identity, chooseIdle } from "./identity.mjs"
import { press, track, swing, response, reply } from "./touch.mjs"
import { prepareArt, portrait, effects, setAvatar } from "./art.mjs"
import { games, clamp, ease, random, runSpeed } from "./games.mjs"
import { actionPool, actionTiming, forms, acts, available, choose, preference } from "./behavior.mjs"
import { panelHTML, previews } from "./panels.mjs"
import { Conversation } from "./conversation.mjs"
import stories from "./assets/school.mjs"
import { School } from "./school.mjs"
import { Stage } from "./stage.mjs"
import { viewport } from "./viewport.mjs"

const { ask, command, on } = window.desktop
const buddy = document.querySelector("#buddy"),
  dots = document.querySelector("#dots"),
  panel = document.querySelector("#panel")
const c = buddy.querySelector("canvas").getContext("2d")
const motion = matchMedia("(prefers-reduced-motion: reduce)")
const now = () => Date.now()
const inside = (el, p) => {
  if (el.hidden) return false
  const r = el.getBoundingClientRect()
  const x = p.x - view.x,
    y = p.y - view.y
  return x >= r.left && x < r.right && y >= r.top && y < r.bottom
}
const names = Object.fromEntries(Object.entries(games).map(([id, [name]]) => [id, name]))
const settings = await ask("init")
let area = settings.area
let view = { x: 0, y: 0 }
function layoutWindow() {
  const rect = panel.hidden
    ? null
    : {
        x: panel.offsetLeft,
        y: panel.offsetTop,
        width: panel.offsetWidth,
        height: panel.offsetHeight,
      }
  const extent = stage.extent
  const content =
    extent && rect
      ? {
          x: Math.min(extent.x, rect.x),
          y: Math.min(extent.y, rect.y),
          width: Math.max(extent.x + extent.width, rect.x + rect.width) - Math.min(extent.x, rect.x),
          height: Math.max(extent.y + extent.height, rect.y + rect.height) - Math.min(extent.y, rect.y),
        }
      : extent || rect
  const bounds = school.bounds(viewport(area, s, content, s.playing && !extent))
  if (Object.keys(bounds).every((k) => bounds[k] === view[k])) return
  view = bounds
  document.body.style.left = -view.x + "px"
  document.body.style.top = -view.y + "px"
  command("viewport", { originX: area.x, originY: area.y, bounds })
}
function setArea(next) {
  area = next
  view = { x: 0, y: 0 }
  document.body.style.setProperty("--work-width", area.width + "px")
  document.body.style.setProperty("--work-height", area.height + "px")
}
setArea(area)
await prepareArt()
const s = {
  get area() {
    return area
  },
  get view() {
    return view
  },
  panel,
  mode: settings.mode,
  style: { ...preference(localStorage), design: identity(null) },
  pin: localStorage.pin === "1",
  quiet: localStorage.quiet === "1",
  reader: settings.reader,
  screenMode: settings.screenMode,
  displays: [],
  pointer: { x: -300, y: -300 },
  idle: 0,
  x: area.width - 152,
  y: area.height - 94,
  size: 1,
  phase: 0,
  dx: 0,
  dy: 0,
  angle: 0,
  right: false,
  nextRoam: now() + 12000,
  nextPeek: now() + 110000,
  nextAct: now() + 6000,
  firstOffer: now() + 240000,
  screenTime: 0,
  screenPeek: {},
  synced: "",
  connecting: true,
  hidden: false,
  opened: "",
  page: 0,
  until: 0,
  get asleep() {
    return this.pet?.status === "在家睡觉"
  },
  get reduced() {
    return this.reader || motion.matches
  },
  get playing() {
    return !!stage.game
  },
  get free() {
    return this.unoccupied && !this.asleep
  },
  get unoccupied() {
    return (
      !this.hidden &&
      !this.native &&
      !this.bay &&
      !this.drag &&
      !this.playing &&
      !this.quiet &&
      !this.reader &&
      !this.busy
    )
  },
  canSpeak() {
    return this.free && !this.opened && !this.trip && !this.clip && !this.connecting && !chat.snoozed
  },
  get near() {
    return Math.hypot(this.pointer.x - this.x, this.pointer.y - this.y) < 84
  },
  nativeMenu() {
    command("menu", { playing: this.playing, acts, games: names, pin: this.pin, quiet: this.quiet })
  },
  stop() {
    this.recent = null
    if (this.trip?.kind === "corner") {
      this.x = this.trip.start.x
      this.y = this.trip.start.y
    }
    this.trip = null
    this.clip = null
    this.size = 1
  },
  swimTo(target, duration, kind) {
    this.trip = { target, duration, kind, start: { x: this.x, y: this.y }, elapsed: 0 }
  },
  peek(cues) {
    this.screenPeek = {
      x: cues.includes("left") ? -1 : cues.includes("right") ? 1 : 0,
      y: cues.includes("above") ? -1 : cues.includes("below") ? 1 : 0,
    }
    this.screenTime = now() + 3000
  },
  close() {
    if (this.opened && this.opened !== "bubble") command("focus", false)
    if (this.opened === "chat") chat.draft = panel.querySelector("input").value
    if (this.opened === "games" && stage.game) stage.game.paused = !!this.wasPaused
    this.opened = ""
    panel.hidden = true
    panel.replaceChildren()
    this.until = 0
    this.message = null
    this.hit()
  },
  show(key, focus = true) {
    school.end()
    if (this.opened === "chat" && key !== "chat") chat.draft = panel.querySelector("input").value
    if (key !== "bubble") chat.interrupt()
    if (!this.playing) this.stop()
    if (key === "games" && stage.game && this.opened !== "games") {
      this.wasPaused = stage.game.paused
      stage.game.paused = true
    }
    if ((key === "deck" || key === "atelier") && this.pet && !this.hints) command("design", this.pet.id)
    this.opened = key
    this.until = 0
    panel.className = key
    panel.innerHTML = panelHTML(key, {
      ...this,
      bubble: this.message,
      model: chat.model,
      snoozed: chat.snoozed,
      automatic: chat.automatic,
      aiIssue: chat.aiIssue,
      screenStatus: chat.screenStatus,
    })
    panel.hidden = false
    previews(panel, this.style)
    if (key === "bubble" || this.playing) command("focus", false)
    else if (focus) command("focus", true)
    if (key === "chat") {
      chat.render()
      panel.querySelector("input").focus()
    }
    this.position()
    this.hit()
  },
  bubble(message, ms = 0, focus = false) {
    this.message = message
    this.show("bubble", focus)
    this.until = ms ? now() + ms : 0
  },
  notice(line) {
    this.bubble(
      {
        title: "鲸语 · 桌面伙伴",
        line,
        buttons: [
          ["bay", this.pet ? "我的海湾" : "邮箱登录"],
          ["deck", "化形 · 一起玩"],
        ],
      },
      6500,
    )
  },
  status(ms = 0) {
    const r = this.pet,
      item = r?.returned
    const title = this.offline
      ? "暂时离线" + (this.synced ? " · " + this.synced + " 同步" : "")
      : !r
        ? "鲸语 · 桌面伙伴"
        : r.name + " · " + (item ? "旅行归来" : r.destination || r.status)
    const line = this.offline
      ? "我在这里等网络回来。"
      : this.connecting
        ? "沿着浪花来啦…"
        : !r
          ? "登录海湾，接自己的伙伴来。"
          : item
            ? "上次从" + item.place + "带回了" + item.item + "！"
            : r.eta
              ? r.activity + "，约 " + r.eta + " 回家。"
              : r.activity + "。"
    const buttons =
      item && !this.offline
        ? [
            ["ack", "看过了"],
            ["letter", "归航来信"],
            ["bay", "海湾"],
          ]
        : [
            ["bay", r ? "我的海湾" : "邮箱登录"],
            ["deck", "化形 · 一起玩"],
          ]
    this.bubble({ title, line, buttons, kind: "status" }, ms)
  },
  greet(zone) {
    if (this.opened === "chat") return this.show("chat")
    if (this.message?.kind === "remark") return action(this.message.reply ? "respond" : "chat")
    const again = this.message?.kind === "touch"
    const kind = again ? "again" : zone
    const line = reply(
      kind,
      this.style.form,
      this.lastReply,
      again ? this.pet?.again : this.pet?.greeting,
      this.style.design,
    )
    this.lastReply = line
    this.bubble(
      {
        title:
          this.pet?.name ||
          (this.style.form === "whale"
            ? "小蓝鲸"
            : this.style.form === "sailor"
              ? this.style.design.name
              : forms[this.style.form]),
        line,
        kind: "touch",
        buttons: [
          ["chat", "聊一聊"],
          ["deck", "化形 · 一起玩"],
        ],
      },
      5000,
    )
    this.recent = { kind, start: now() }
  },
  quip(kind) {
    if (this.quiet || this.opened === "chat" || this.hidden || this.asleep) return
    const line = reply(kind, this.style.form, this.lastReply, null, this.style.design)
    this.lastReply = line
    this.bubble(
      {
        title:
          this.pet?.name || (this.style.form === "sailor" ? this.style.design.name : forms[this.style.form]),
        line,
        kind: "reaction",
        buttons: [],
      },
      2200,
    )
  },
  animate(act) {
    const { duration, delay } = actionTiming(this.pet, act)
    this.spray = 0
    this.clip = { act, start: now(), duration }
    this.lastAct = act
    this.nextAct = now() + delay
  },
  spout() {
    if (
      this.style.form === "whale" &&
      !this.clip &&
      this.free &&
      !this.opened &&
      !this.reduced &&
      (!this.spray || now() - this.spray > 7000)
    )
      this.spray = now()
  },
  position() {
    if (panel.hidden) return
    const w = panel.offsetWidth,
      h = panel.offsetHeight
    let x = this.x - w / 2,
      y = this.y - h - (this.style.form === "sailor" ? 74 : 64)
    if (y < 8) {
      if (this.y + h + 64 < area.height - 8) y = this.y + 64
      else {
        x = this.x < area.width / 2 ? this.x + 75 : this.x - w - 75
        y = this.y - h / 2
      }
    }
    panel.style.left = Math.round(clamp(x, 8, area.width - w - 8)) + "px"
    panel.style.top = Math.round(clamp(y, 8, area.height - h - 8)) + "px"
  },
  hit() {
    layoutWindow()
    const p = this.pointer,
      g = stage.game
    const interactive =
      !g || (g.kind === "sling" && g.phase === "ready" && !g.paused) || (g.kind === "fetch" && g.done)
    buddy.style.pointerEvents = interactive ? "auto" : "none"
    const hit = !!(
      this.drag ||
      stage.dragging ||
      (!this.playing && (school.drag || school.members.some((m) => inside(m.el, p)))) ||
      (interactive && inside(buddy, p)) ||
      inside(dots, p) ||
      inside(panel, p) ||
      (this.playing &&
        (inside(document.querySelector("#bar"), p) || inside(document.querySelector("#controls"), p)) &&
        Array.from(document.querySelectorAll("#bar button, #controls button")).some((button) =>
          inside(button, p),
        ))
    )
    if (this.catching !== hit) {
      command("hit", hit)
      this.catching = hit
    }
  },
}
const stage = new Stage(s),
  chat = (s.chat = new Conversation(s))
const school = (s.school = new School(s, pointerPosition, stories))
const atelier = (s.atelier = new Atelier(s, () => {
  refreshIdentity()
  if (["atelier", "deck", "closet"].includes(s.opened)) s.show(s.opened, false)
  else previews(panel, s.style)
}))
function refreshIdentity() {
  const base = identity(s.pet ? { ...s.pet, design: s.hints } : null, -1)
  s.style.design = atelier.apply(base)
}

function snapshot({ pet, ack }) {
  const changed = s.pet?.id !== pet?.id,
    first = s.connecting,
    avatar = s.pet?.avatar !== pet?.avatar
  const seen = s.pet?.returned && !pet?.returned
  if (changed) {
    s.close()
    stage.end(true)
    s.stop()
    chat.reset()
    s.style = preference(localStorage, pet?.id)
    s.hints = null
    atelier.select(pet?.id ?? null)
    s.lastReply = null
    s.presented = null
    s.firstOffer = now() + 240000
    s.lastAct = ""
    s.nextAct = now() + 6000
  }
  s.pet = pet
  school.sync()
  refreshIdentity()
  s.connecting = false
  s.offline = false
  s.saving = false
  s.synced = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
  if (avatar) setAvatar(pet?.avatar).then(() => previews(panel, s.style))
  if (s.asleep && !s.playing && s.trip?.kind !== "lap") s.stop()
  if (s.message?.kind === "invite" && !available(pet, false)) s.close()
  if (ack && pet?.returned) s.notice("提醒尚未确认，请稍后重试。")
  else if (seen && s.message?.kind === "status") s.close()
  else if (s.message?.kind === "status") s.status(s.until ? 10000 : 0)
  else if (!s.opened && !s.playing && !s.quiet && !pet && (changed || first)) s.status(10000)
  if (!startCourier()) checkReturn()
  if (pet && (s.style.form === "sailor" || s.opened === "deck")) command("design", pet.id)
}
function lap() {
  if (s.playing || s.drag || motion.matches) return
  s.close()
  s.stop()
  const left = s.x > area.width / 2
  const span = Math.min(area.width * 0.52, 1050)
  const x = clamp(s.x + (left ? -span : span), 86, area.width - 86)
  const duration = clamp(
    Math.abs(x - s.x) / (s.style.form === "sailor" ? s.style.design.speed * 1.42 : 158),
    2,
    9,
  )
  s.swimTo({ x, y: clamp(s.y, 80, area.height - 72) }, duration, "lap")
  s.nextRoam = now() + duration * 2000 + 7500
  s.nextAct = s.nextRoam + 4500
}
function startCourier() {
  if (!settings.courierRun || s.connecting || atelier.state.loading || s.hidden || s.mode.blocked)
    return false
  settings.courierRun = false
  s.style = { form: "sailor" }
  localStorage.setItem("form." + (s.pet?.id || "guest"), JSON.stringify(s.style))
  refreshIdentity()
  lap()
  return true
}
function checkReturn() {
  if (!s.pet?.returned || s.presented === s.pet.returned.at || s.opened || !s.free || s.offline) return
  s.presented = s.pet.returned.at
  s.status(35000)
}
async function action(id) {
  if (!id || s.busy) return
  if (id === "school" || id.startsWith("school.")) return school.action(id)
  if (id === "close") {
    s.close()
    return
  }
  if (id === "quit" || id === "hide" || id === "bay") {
    s.close()
    chat.interrupt()
    stage.end(true)
    s.stop()
    if (id === "bay") s.bay = true
    command(id)
    return
  }
  if (id === "sync") {
    s.close()
    command("sync")
    return
  }
  if (id === "show") {
    command("sync")
    return
  }
  if (id === "ack") {
    if (!s.saving && s.pet?.returned) {
      s.saving = true
      command("sync", { id: s.pet.id, at: s.pet.returned.at })
    }
    return
  }
  if (id === "pin" || id === "quiet") {
    s[id] = !s[id]
    localStorage[id] = s[id] ? "1" : "0"
    if (!s.playing) s.stop()
    if (s.opened === "menu") s.show("menu")
    else s.close()
    s.nativeMenu()
    return
  }
  if (id.startsWith("monitor.")) {
    s.close()
    command("monitor", Number(id.slice(8)))
    return
  }
  if (id.startsWith("mode.")) {
    s.close()
    command("mode", id.slice(5))
    return
  }
  if (id === "addGame") {
    s.close()
    command("addGame")
    return
  }
  if (id === "atelier" || id === "closet") return s.show(id)
  if (id.startsWith("look.")) {
    const input = panel.querySelector("textarea[data-outfit]")
    if (input) input.value = atelier.state.outfit = id.slice(5)
    return
  }
  if (id.startsWith("art.")) return atelier.paint(id.slice(4))
  if (id.startsWith("form.")) {
    s.style = { form: id.slice(5) }
    localStorage.setItem("form." + (s.pet?.id || "guest"), JSON.stringify(s.style))
    refreshIdentity()
    s.show("deck")
    return
  }
  if (Object.hasOwn(games, id) || id === "random") {
    chat.interrupt()
    stage.start(id === "random" ? choose(Object.keys(games)) : id)
    return
  }
  if (["pause", "resume", "retry", "end", "play", "new"].includes(id) || id.startsWith("pick.")) {
    stage.control(id)
    return
  }
  if (id === "lap") return lap()
  if (id === "games") {
    s.show("games")
    return
  }
  if (s.playing) stage.end(true)
  if (Object.hasOwn(acts, id)) {
    s.close()
    if (s.asleep || s.reduced) return s.notice("伙伴睡着或系统减少动态效果时暂停动作。")
    s.animate(id)
    return
  }
  if (id === "send") {
    await chat.send()
    return
  }
  if (id === "clearLog") {
    const model = chat.model
    chat.reset()
    chat.configure(model)
    s.show("chat")
    return
  }
  if (id === "chat" && s.message?.kind === "remark" && chat.log.at(-1)?.text !== s.message.line)
    chat.append(s.message.line)
  if (id === "letter") s.page = 0
  if (id === "picture") {
    const footer = panel.querySelector("footer")
    footer.hidden = !footer.hidden
    s.position()
    return
  }
  if (id === "next") {
    if (++s.page === 3) s.close()
    else s.show("letter")
    return
  }
  if (id === "status") {
    s.status()
    command("sync")
    return
  }
  if (id === "respond") {
    s.notice(s.message.reply)
    return
  }
  if (id === "decline") {
    localStorage.invite = now() + 14400000
    s.close()
    s.nextPeek = 0
    return
  }
  if (id === "snooze") {
    localStorage.until = chat.snoozed ? 0 : now() + 3600000
    chat.interrupt()
    s.close()
    return
  }
  if (id === "sample") {
    s.bubble(
      { title: "示例 · 没有读取屏幕", line: "想把这片海的颜色也放进画板里。", buttons: [["close", "好呀"]] },
      7000,
    )
    return
  }
  if (id === "auto" || id === "screen" || id === "whole" || (id === "look" && !s.screenMode)) {
    if (id === "auto" && !chat.model.hasKey) return action("bay")
    chat.interrupt()
    s.busy = true
    try {
      if (id === "auto") {
        const { revision, model } = chat.model
        if (chat.automatic) {
          localStorage.removeItem("auto")
          chat.scene = null
        } else if ((await ask("auto", model)) && chat.model.revision === revision) {
          localStorage.auto = revision
          chat.cooldown = 0
          chat.next = now() + 4000
        }
      } else {
        const mode =
          id === "whole" ? (s.screenMode === "whole" ? "front" : "whole") : s.screenMode ? "" : "front"
        s.screenMode = await ask("screen", mode)
        s.nativeMenu()
        chat.scene = chat.observed = null
        chat.screenStatus = ""
        chat.nextLook = now() + 60000
      }
    } finally {
      s.busy = false
    }
    if (id !== "look" || !s.screenMode) {
      s.show("talk")
      return
    }
  }
  if (id === "look") {
    s.close()
    await chat.look(true)
    return
  }
  if (["menu", "chat", "deck", "talk", "more", "acts", "letter", "clear", "monitors", "mode"].includes(id))
    s.show(id)
}
function activity() {
  const time = now()
  if (s.until && time > s.until) s.close()
  if (s.hidden) return
  if (startCourier() || s.trip?.kind === "lap") return
  if (school.speaking || school.drag) return
  checkReturn()
  chat.tick(time, s.idle, s.canSpeak())
  if (!s.free || s.connecting || s.trip || s.clip || chat.busy || chat.sending) return
  const following = s.opened === "chat" && !chat.draft && !inside(panel, s.pointer)
  if (s.opened && !following) return
  const home = available(s.pet, s.offline)
  if (
    !following &&
    home &&
    !chat.snoozed &&
    time >= s.firstOffer &&
    time >= Number(localStorage.invite || 0)
  ) {
    localStorage.invite = time + 5400000
    s.bubble(
      {
        title: s.pet.name + " · 陪我玩",
        line: "你动动鼠标，带我去接球吧！",
        kind: "invite",
        buttons: [
          ["fetch", "一起玩"],
          ["decline", "下次吧"],
        ],
      },
      18000,
    )
    return
  }
  if (s.reduced || (s.near && time - s.moved < 2400)) return
  if (!s.pin && !following && home && time >= s.nextPeek) {
    s.nextPeek = time + random(540000, 900000)
    s.swimTo({ x: s.x < area.width / 2 ? 31 : area.width - 31, y: area.height - 58 }, 2.2, "corner")
  } else if (!s.pin && time >= s.nextRoam) {
    const distance = random(240, 540)
    let target,
      cost = Infinity
    for (let i = 0; i < 24; i++) {
      const p =
        Math.random() < 0.65
          ? { x: random(85, area.width - 85), y: area.height - random(68, 138) }
          : { x: Math.random() < 0.5 ? 83 : area.width - 83, y: random(110, area.height - 100) }
      const delta = Math.abs(Math.hypot(s.x - p.x, s.y - p.y) - distance)
      if (delta < cost) {
        target = p
        cost = delta
      }
    }
    if (s.style.form !== "whale") {
      const direction = s.x < area.width / 2 ? 1 : -1
      target = { x: clamp(s.x + direction * distance, 70, area.width - 70), y: s.y }
    }
    s.swimTo(
      target,
      clamp(
        Math.hypot(s.x - target.x, s.y - target.y) / (s.style.form === "sailor" ? s.style.design.speed : 110),
        1.5,
        10,
      ),
      "roam",
    )
    s.nextRoam =
      time +
      random(12000, 28000) * (s.style.form === "sailor" ? s.style.design.pace : 1) +
      s.trip.duration * 1000
  } else if (!following && time >= s.nextAct)
    s.animate(
      s.style.form === "sailor"
        ? chooseIdle(s.style.design, s.pet, actionPool, s.lastAct)
        : choose(actionPool(s.pet, s.lastAct)),
    )
}
function move(dt) {
  const trip = s.trip
  if (!trip) return
  if (!["return", "lap"].includes(trip.kind) && (!s.free || s.reduced || s.pin)) {
    s.stop()
    return
  }
  if (
    trip.kind === "roam" &&
    ((s.near && now() - s.moved < 2400) ||
      (s.opened === "chat" && (inside(panel, s.pointer) || chat.draft || chat.sending)))
  )
    return
  trip.elapsed += dt
  const { duration, start, target, elapsed, kind } = trip
  const end = kind === "corner" ? duration * 2 + 2.5 : kind === "lap" ? duration * 2 : duration
  const t = clamp(
    Math.min(elapsed, kind === "corner" || kind === "lap" ? end - elapsed : duration) / duration,
    0,
    1,
  )
  const u = ease(t)
  s.x = start.x + (target.x - start.x) * u
  const lift = (kind === "roam" || kind === "lap") && s.style.form !== "whale" ? 0 : 22
  s.y = start.y + (target.y - start.y) * u - lift * Math.sin(t * Math.PI)
  if (elapsed >= end) {
    s.trip = null
    if (kind === "roam" && Math.random() < 0.4) s.spout()
  }
}
let lastFrame = 0,
  oldX = s.x,
  oldY = s.y
function frame(ms) {
  requestAnimationFrame(frame)
  const interval = s.trip && s.style.form === "sailor" ? 9 : s.playing || s.drag || s.trip ? 14 : 38
  if (s.hidden || ms - lastFrame < interval) return
  const dt = Math.min(0.1, (ms - lastFrame) / 1000)
  lastFrame = ms
  const time = now()
  let touch = null
  if (s.drag) {
    const d = s.drag
    if (!d.lifted && time - d.started >= 165) track(d, d.previous, time)
    if (d.lifted && !s.reduced) {
      touch = swing(d, time, dt)
      // Align the held sprite with the pointer without moving the OS cursor.
      const grip = s.style.form === "sailor" ? 60 : 36
      s.x = clamp(d.previous.x + (d.left - d.x) * (1 - touch.amount), 71, area.width - 71)
      s.y = clamp(
        d.previous.y + (d.top - d.y) * (1 - touch.amount) + grip * touch.amount,
        68,
        area.height - 64,
      )
      if (!d.noted && time - d.started > 430) {
        d.noted = true
        s.quip("lift")
      }
    }
  } else if (s.recent && !s.reduced && !s.playing) {
    touch = response(s.recent.kind, time - s.recent.start)
    if (!touch) s.recent = null
  }
  stage.update(dt)
  if (!s.playing) {
    s.size = 1
    move(dt)
  }
  if (s.clip && (time - s.clip.start > s.clip.duration || s.reduced || s.asleep)) s.clip = null
  school.frame(time)
  const act = s.clip?.act || "",
    progress = s.clip ? (time - s.clip.start) / s.clip.duration : 0
  const vx = s.x - oldX,
    vy = s.y - oldY
  oldX = s.x
  oldY = s.y
  const still = motion.matches || ((s.asleep || s.reader) && s.trip?.kind !== "lap") || stage.game?.paused
  const effort = still || touch ? 0 : clamp(Math.hypot(vx, vy) / Math.max(0.01, dt) / 320, 0, 1)
  const runner = stage.game?.kind === "run" && stage.game.phase === "play" && !stage.game.done
  const airborne = runner && stage.game.y > 131
  const running = runner && !airborne && !s.reduced
  // A lap reverses through zero velocity. Keep the running pose through the turn.
  const walking =
    !still &&
    !touch &&
    !s.playing &&
    s.style.form === "sailor" &&
    !!s.trip &&
    (s.trip.kind === "lap" || Math.hypot(vx, vy) > 0.001)
  if (!still) {
    const distance = running ? runSpeed(stage.game) * dt : Math.hypot(vx, vy)
    if (walking) s.trip.stride = advanceStride(s.trip.stride, distance, dt)
    const phaseRate = (distance * Math.PI * 2) / (running ? 85 : 65)
    s.phase += walking ? Math.min(phaseRate, dt * Math.PI * 6) : Math.min(0.9, phaseRate)
  }
  let dx = 0,
    dy = 0
  if (!still && !s.drag && !s.playing && !s.quiet && !school.speaking) {
    if (act === "star") {
      dx = -Math.cos(progress * Math.PI)
      dy = -1
    } else if (act === "bubbles") dy = -0.9
    else if (act === "nap") dy = 0
    else if (time < s.screenTime) {
      dx = s.screenPeek.x
      dy = s.screenPeek.y
    } else if (time - s.moved < 2400 && !s.opened) {
      const x = s.pointer.x - s.x,
        y = s.pointer.y - s.y,
        d = Math.hypot(x, y)
      const k = clamp(1 - d / 460, 0, 1) / Math.max(36, d)
      dx = x * k
      dy = y * k
    }
  }
  s.dx += (dx - s.dx) * 0.28
  s.dy += (dy - s.dy) * 0.28
  if (runner || ["baseball", "dive", "shells"].includes(stage.game?.kind)) s.right = true
  else if (!s.drag && Math.abs(vx) > (walking ? 0.001 : 0.35)) s.right = vx > 0
  // A standing person leans toward the pointer. Mirroring here would swap
  // the hand holding their prop every time the pointer crosses the face.
  else if (s.style.form !== "sailor" && !s.trip && Math.abs(dx) > 0.22 && !act) s.right = dx > 0
  const tilt = still || touch ? 0 : clamp(vy * 0.033 + s.dy * 0.26, -0.38, 0.38) * (s.right ? 1 : -1)
  s.angle += (tilt - s.angle) * 0.22
  const pose = {
    touch,
    t: s.reduced ? 0 : stage.game ? stage.age : ms / 1000,
    staticPose: still || s.reduced || s.playing,
    running: running || walking,
    airborne,
    form: s.style.form,
    held: s.message?.kind === "touch",
    phase: s.phase,
    stride: walking ? s.trip.stride : undefined,
    effort: running ? 1 : effort,
    right: s.right,
    dx: s.dx,
    dy: s.dy,
    angle: s.angle,
    act,
    progress,
    asleep: s.asleep && !s.playing && s.trip?.kind !== "lap" && !s.drag,
    travel: !!s.pet?.destination && !s.playing,
    spray: s.spray && !s.playing && !still ? (time - s.spray) / 1000 : 0,
  }
  c.resetTransform()
  c.clearRect(0, 0, 400, 368)
  c.scale(2, 2)
  // Keep the small fractional displacement inside the 2x canvas.
  c.translate(walking ? 100 + (s.x - Math.round(s.x)) : 100, walking ? 92 + (s.y - Math.round(s.y)) : 92)
  c.globalAlpha = stage.game?.flash > 0.1 ? 0.55 : 1
  portrait(c, s.style, pose)
  effects(c, pose)
  const w = 132 * s.size,
    h = (s.style.form === "sailor" ? 128 : 106) * s.size
  buddy.style.width = w + "px"
  buddy.style.height = h + "px"
  buddy.style.left = Math.round(s.x - w / 2) + "px"
  buddy.style.top = Math.round(s.y - h / 2) + "px"
  buddy.firstElementChild.style.transform = "scale(" + s.size + ")"
  dots.hidden = s.playing || !!s.drag || !!s.opened || Math.hypot(s.pointer.x - s.x, s.pointer.y - s.y) > 107
  const effectAtRight = (s.asleep || act) && !s.right
  dots.style.left = clamp(s.x + (effectAtRight ? -78 : 47), 4, area.width - 35) + "px"
  dots.style.top = clamp(s.y - 59, 4, area.height - 30) + "px"
  s.position()
  s.hit()
}
function pointer(p) {
  if (s.pointer.x !== p.x || s.pointer.y !== p.y) s.moved = now()
  s.pointer = p
  if (s.drag) {
    const d = s.drag
    track(d, p, now())
    if (d.moved) {
      s.x = clamp(d.left + p.x - d.x, 67, area.width - 67)
      s.y = clamp(d.top + p.y - d.y, 56, area.height - 56)
      if (s.opened && s.opened !== "chat" && s.message?.kind !== "reaction") s.close()
    }
  } else {
    if (s.near && !s.hover) s.spout()
    const head = s.style.form === "sailor" && Math.abs(p.x - s.x) < 30 && p.y - s.y > -56 && p.y - s.y < -11
    if (
      head &&
      !s.overHead &&
      s.free &&
      !s.reduced &&
      !s.opened &&
      !s.trip &&
      !s.clip &&
      !s.recent &&
      now() > (s.strokeAfter || 0)
    ) {
      s.recent = { kind: "head", start: now() }
      s.strokeAfter = now() + 4200
    }
    s.overHead = head
  }
  s.hover = s.near
  s.hit()
}
function pointerPosition(e) {
  // Native drags can span moves/resizes of the small window. Synthetic
  // Electron tests only supply client coordinates.
  return settings.smoke
    ? { x: e.clientX + view.x, y: e.clientY + view.y }
    : { x: e.screenX - area.x, y: e.screenY - area.y }
}
buddy.onpointerdown = (e) => {
  if (e.button !== 0) return
  const p = pointerPosition(e)
  buddy.setPointerCapture(e.pointerId)
  if (stage.game?.kind === "fetch" && stage.game.done) {
    const { x, y } = s
    stage.end(true)
    Object.assign(s, { x, y })
  }
  if (s.playing) return stage.pull(p)
  s.stop()
  chat.interrupt()
  s.spray = 0
  s.drag = press(p, s.x, s.y, now())
  command("drag", true)
}
function drop(e) {
  stage.drop()
  if (!s.drag) return
  const d = s.drag
  s.drag = null
  command("drag", false)
  if (d.moved || d.lifted) {
    if (!d.moved) {
      s.x = d.left
      s.y = d.top
    }
    s.nextRoam = now() + 35000
    s.nextPeek = Math.max(s.nextPeek, s.nextRoam)
    if (d.moved) localStorage.point = JSON.stringify({ x: s.x, y: s.y, display: s.display })
    if (s.message?.kind === "reaction") s.close()
    if (e.type === "pointerup") {
      s.quip(d.turns >= 2 || d.peak > 800 ? "shake" : d.moved ? "land" : "hold")
      s.recent = { kind: "land", start: now() }
    }
  } else if (e.type === "pointerup") {
    const y = d.y - d.top
    s.greet(y < -10 ? "head" : y > 23 ? "feet" : "tap")
  }
  s.hit()
}
buddy.onpointermove = (e) => {
  if (s.drag || stage.dragging) pointer(pointerPosition(e))
}
buddy.onpointerup = buddy.onpointercancel = buddy.onlostpointercapture = drop
buddy.onclick = (e) => {
  if (!e.detail) action("status")
}
dots.onclick = () => action("menu")
document.oncontextmenu = (e) => {
  e.preventDefault()
  if (s.opened === "chat" && panel.contains(e.target)) s.show("clear")
  else if (s.playing || s.reader) command("native")
  else action("menu")
}
document.onclick = (e) => {
  const id = e.target.closest("[data-id]")?.dataset.id
  if (id) action(id)
}
document.oninput = (e) => {
  if (e.target.tagName === "TEXTAREA")
    atelier.state[e.target.hasAttribute("data-outfit") ? "outfit" : "draft"] = e.target.value
  if (e.target.tagName === "INPUT") chat.draft = e.target.value
}
document.onkeydown = (e) => {
  if (e.isComposing) return
  if (e.key === "Escape") {
    if (s.opened) s.close()
    else if (s.playing) stage.end()
  }
  if (e.key === "Enter" && e.target.tagName === "INPUT") chat.send()
}
on((type, value) => {
  switch (type) {
    case "pointer":
      pointer(value)
      break
    case "action":
      action(value)
      break
    case "snapshot":
      snapshot(value)
      break
    case "offline":
      s.connecting = false
      s.offline = true
      s.saving = false
      if (startCourier()) break
      if (s.message?.kind === "invite") s.close()
      if (s.message?.kind === "status") s.status(9000)
      break
    case "design":
      if (s.pet && value.id === s.pet.id) {
        const state = atelier.state
        const changed = state.signature !== value.signature
        state.signature = value.signature
        s.hints = value.hints
        refreshIdentity()
        if (changed) atelier.redraw()
        atelier.check()
      }
      break
    case "model":
      chat.configure(value)
      chat.render()
      if (s.opened === "talk") s.show("talk", false)
      break
    case "idle":
      s.idle = value.seconds
      s.reader = value.reader
      s.displays = value.displays
      break
    case "area": {
      setArea(value)
      stage.end(true)
      s.stop()
      const point = JSON.parse(localStorage.point || "null")
      if (
        !s.display &&
        point &&
        point.display !== value.id &&
        s.displays.some((d) => d.id === point.display)
      ) {
        command("monitor", point.display)
        break
      }
      s.display = value.id
      const pos =
        value.dragPoint ||
        (point?.display === value.id ? point : { x: value.width - 152, y: value.height - 94 })
      s.x = clamp(pos.x, 67, value.width - 67)
      s.y = clamp(pos.y, 56, value.height - 56)
      if (s.drag && value.dragPoint)
        s.drag = { ...press(pos, pos.x, pos.y, now()), moved: true, lifted: now() }
      break
    }
    case "blur":
      school.end()
      if (!s.busy && !s.native) {
        s.close()
        chat.interrupt()
      }
      break
    case "suspend":
      school.end()
      school.drag = null
      s.drag = null
      command("drag", false)
      s.close()
      s.stop()
      stage.end(true)
      chat.interrupt()
      break
    case "native":
      s.native = value
      break
    case "notice":
      s.notice(value)
      break
    case "bay":
      s.bay = value
      break
    case "mode":
      s.mode = value
      if (s.opened === "mode" && !value.blocked) s.show("mode", false)
      break
    case "hidden":
      s.hidden = value
      s.catching = false
      if (!value) {
        startCourier()
        s.hit()
      }
      break
  }
})
s.nativeMenu()
if (!s.quiet) s.status(10000)
if (settings.smoke)
  window.fixture = {
    identity,
    atelier,
    s,
    stage,
    chat,
    action,
    pointer,
    activity,
    portrait,
    effects,
    setAvatar,
  }
setInterval(activity, 500)
requestAnimationFrame(frame)
