import { Trio } from "./trio.mjs"
import { prepareSet } from "./atlas.mjs"
import { advanceStride, gameStride } from "./stride.mjs"
import { Atelier, galleryDays, loadGalleryImage } from "./atelier.mjs"
import { identity, chooseIdle } from "./identity.mjs"
import { press, track, contact, zone, reply } from "./touch.mjs"
import { prepareArt, portrait, effects, setAvatar, rig } from "./art.mjs"
import { arcadeMotion, games, clamp, ease, random, runSpeed } from "./games.mjs"
import {
  swims,
  whaleCoat,
  actionPool,
  actionTiming,
  forms,
  actsFor,
  isCat,
  catIdle,
  available,
  choose,
  preference,
} from "./behavior.mjs"
import { panelHTML, previews } from "./panels.mjs"
import { Conversation } from "./conversation.mjs"
import { catWalk, gaze, follow } from "./school-play.mjs"
import { School } from "./school.mjs"
import { Stage } from "./stage.mjs"
import { viewport } from "./viewport.mjs"

const { ask, command, on } = window.desktop
const buddy = document.querySelector("#buddy"),
  field = document.querySelector("#field"),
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
if(settings.managed)buddy.hidden=true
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
  const base = viewport(area, s, content, s.playing && !extent)
  const bounds = base.width === area.width && base.height === area.height ? base : school.bounds(base)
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
  smoke: settings.smoke,
  mode: settings.mode,
  style: { ...preference(localStorage), design: identity(null) },
  pin: localStorage.pin === "1",
  quiet: localStorage.quiet === "1",
  reader: settings.reader,
  screenMode: settings.screenMode,
  canCapture: settings.canCapture,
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
    return !this.school?.playingTogether(this) && !this.clip?.manual && !this.tour && this.pet?.status === "在家睡觉" && !(this.previewAwake && this.school?.localVisit)
  },
  get reduced() {
    return (this.reader && !this.tour) || motion.matches
  },
  get playing() {
    return !!stage.game
  },
  groupCapture(active) {
    command("drag", active && (school.members.length ? "team" : true))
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
  changeForm(form, quick = false) {
    if (!Object.hasOwn(forms, form)) return
    this.style.form = form
    localStorage.setItem("form." + (this.pet?.id || "guest"), JSON.stringify({ form }))
    refreshIdentity()
    if (quick) this.close()
    else this.show(this.opened==="menu"?"menu":"deck",false)
  },
  get panelActor() {
    if(this.opened==="chat"||this.opened==="clear")return this.chatTarget || this
    if(this.opened==="bubble")return this.message?.kind==="forms" ? school.selected || this : this
    return this.ownerActor || this
  },
  get currentChat() {
    return this.chatTarget?.chat || this.chat
  },
  reportTeam: reportRound,
  reportViewEnd: settings.reportView ? (count,complete,why)=>command("view-end",{count,complete,why}) : undefined,
  openChat(actor) {
    this.close()
    this.chatTarget=actor===this?null:actor
    this.show("chat")
  },
  forum(data) {
    this.close()
    chat.interrupt()
    this.bay = true
    command("forum", data)
  },
  nativeMenu() {
    command("menu", {
      playing: this.playing,
      acts: actsFor(this.style.form),
      games: names,
      pin: this.pin,
      quiet: this.quiet,
    })
  },
  stop() {
    endTour()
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
    this.picture=this.crop=null
    this.imageError=""
    if (this.opened && this.opened !== "bubble") command("focus", false)
    if (this.opened === "chat") this.currentChat.draft = panel.querySelector("input").value
    this.chatTarget=null
    if (this.opened === "games" && stage.game) stage.game.paused = !!this.wasPaused
    this.gallery = null
    this.trail = []
    this.ownerActor = null
    this.opened = ""
    panel.hidden = true
    panel.replaceChildren()
    this.until = 0
    this.message = null
    this.hit()
  },
  trail: [],
  show(key, focus = true, target) {
    if (key==="bubble") {
      this.trail=[]
      this.ownerActor=null
    } else if (focus && this.opened && !["bubble","chat","clear","gallery","illustration"].includes(this.opened) &&
               (this.opened!==key || (target && target!==this.panelActor))) {
      this.trail.push({page:this.opened, actor:this.panelActor, scroll:panel.scrollTop})
    }
    if(target)this.ownerActor=target
    if(focus || key==="bubble")school.end()
    if (this.opened === "chat" && key !== "chat") this.currentChat.draft = panel.querySelector("input").value
    if(key!=="chat"&&key!=="clear")this.chatTarget=null
    if (key !== "bubble") chat.interrupt()
    if (!this.playing) this.stop()
    if (key === "games" && stage.game && this.opened !== "games") {
      this.wasPaused = stage.game.paused
      stage.game.paused = true
    }
    if (key === "deck" && this.pet && !this.hints) command("design", this.pet.id)
    if (key !== "gallery" && key !== "illustration") this.gallery = null
    if(key!=="vision"){this.picture=this.crop=null;this.imageError=""}
    this.opened = key
    this.until = 0
    panel.className = key==="wardrobe" ? "closet" : key
    const actor=this.panelActor
    panel.innerHTML = panelHTML(key, {
      ...this, actor, pet:actor.pet, style:actor.style, atelier:wardrobe(actor),
      bubble: this.message,
      model: chat.model,
      snoozed: chat.snoozed,
      automatic: chat.automatic,
      aiIssue: chat.aiIssue,
      screenStatus: chat.screenStatus,
    })
    if(focus)panel.scrollTop=0
    panel.hidden = false
    if(key==="vision")picturePreview()
    if(key==="history"){
      const log=panel.querySelector(".school-log")
      if(log)log.scrollTop=log.scrollHeight
    }
    if (this.gallery) {
      panel.scrollTop = 0
      for (const image of panel.querySelectorAll("img[data-day]"))
        loadGalleryImage(image, this.gallery.id, image.dataset.day)
    }
    previews(panel, this.panelActor.style)
    if (key === "bubble" || this.playing) command("focus", false)
    else if (focus) command("focus", true)
    if (key === "looks" && !atelier.state.busy) {
      panel.querySelector('[data-id="tour"], [data-id="studio.importSet"]')?.focus({preventScroll:true})
    }
    if (key === "chat") {
      this.currentChat.render()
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
          ["menu", "更多互动"],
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
            ["menu", "更多互动"],
          ]
    this.bubble({ title, line, buttons, kind: "status" }, ms)
  },
  greet(zone) {
    if (this.opened === "chat" && !school.members.length) return this.show("chat")
    if (this.message?.kind === "remark") return action(this.message.reply ? "respond" : "chat")
    const again = this.message?.kind === "touch" || (this.message?.kind === "forms" && school.selected === this)
    const kind = again ? "again" : zone
    const line = reply(
      kind,
      this.style.form,
      this.lastReply,
      again ? this.pet?.again : this.pet?.greeting,
      this.style.design,
    )
    this.lastReply = line
    if (school.members.length && this.pet) {
      school.greet(this, line)
      this.recent = { kind, start: now() }
      return
    }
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
          ["school.forum", "论坛动态"],
          ["menu", "更多互动"],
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
      swims(this.style.form) &&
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
    const anchor = this.panelActor
    let x = anchor.x - w / 2,
      y = anchor.y - h - (anchor.style.form === "sailor" ? 74 : 64)
    if (y < 8) {
      if (anchor.y + h + 64 < area.height - 8) y = anchor.y + 64
      else {
        x = anchor.x < area.width / 2 ? anchor.x + 75 : anchor.x - w - 75
        y = anchor.y - h / 2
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
      (stage.direct && inside(field, p)) ||
      (!this.playing && (school.drag || school.visibleMembers.some((m) => inside(m.el, p)))) ||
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
const school = (s.school = new School(s, pointerPosition, { portrait, rig, identity, effects, prepare:prepareMember }))
const atelier = (s.atelier = new Atelier(s, () => {
  refreshIdentity()
  if (s.panelActor===s && ["menu","wardrobe","deck", "closet", "studio", "looks"].includes(s.opened)) s.show(s.opened, false)
  else previews(panel, s.panelActor.style)
}))
function variants(m) {
  const key="variant."+school.formKey(m)
  m.style.variants={cat:Number(localStorage.getItem(key+".cat"))||0,whale:Number(localStorage.getItem(key+".whale"))||0}
  m.style.ownHuman=m.card?.human
}
function prepareMember(m) {
  variants(m)
  if(m.pet.src)return
  const w = m.atelier = new Atelier(s,()=>{
    const a=w.state
    if (!school.members.includes(m) || a.id!==m.pet.id || a.loading)return
    m.style.catAtlas=a.cat || m.card?.cat
    m.style.fishAtlas=a.fish || (a.fishId==="original" && a.fishes?.length ? null : m.card?.fishAtlas)
    m.base=w.apply(identity(m.pet,a.mode==="original"?-1:0))
    if(m.card?.human && !m.base.atlas && a.mode==="own")
      m.base={...m.base,atlas:m.card.human,name:"专属人形",theme:"专属"}
    school.refreshLooks()
    if(s.panelActor===m && ["menu","closet","studio","wardrobe","looks"].includes(s.opened))s.show(s.opened,false)
  })
  w.select(m.pet.id)
}
function wardrobe(m) {
  if(m===s)return atelier
  return m.atelier || {state:{days:[],items:[],mode:"original"}}
}
function refreshIdentity() {
  const base = identity(
    s.pet ? { ...s.pet, design: s.hints } : null,
    atelier.state.mode === "original" ? -1 : 0,
  )
  s.style.coat = whaleCoat(s.pet)
  const card = (school.localVisit || school.linked) && visitors?.[0]?.id === s.pet?.id ? visitors?.[0] : null
  s.card=card
  if(s.pet)variants(s)
  else s.style.variants={}
  s.style.fishAtlas = atelier.state.fish || (atelier.state.fishId !== "original" || !atelier.state.fishes?.length ? card?.fishAtlas : null)
  s.style.catAtlas = atelier.state.cat || card?.cat
  if (card?.fish) s.style.avatarRig = card.fish
  s.style.catPreview = { calm: 0, lively: 1, curious: 2 }[s.pet?.temperament] ?? 0
  s.style.design = atelier.apply(base)
  if (card?.human && atelier.state.mode==="own" && !s.style.design.atlas)
    s.style.design={...s.style.design,atlas:card.human,name:"专属人形",theme:"专属"}
  school.refreshLooks()
}

function snapshot({ pet, ack, team, teamError, empty }) {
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
  if(settings.managed){
    buddy.hidden=!pet
    if(!pet)dots.hidden=true
    if(!pet){
      s.close()
      s.stop()
      scenePending=false
      visitors=null
      if(empty)command("party-status",{stage:"empty",players:[]})
    }
  }
  s.pet = pet
  s.team=team
  if(settings.bayTeam){
    const different=school.linked && (!team || changed || team.peers.length!==school.members.length ||
      team.peers.some((p,i)=>p.id!==school.members[i].pet.id))
    if(different)school.disconnect()
    if(team && !school.linked){
      scenePending=true
      if(settings.managed)loadManagedCards(team)
      else useTeamFaces()
    }
    if(team && school.linked){
      school.connect(team,visitors)
      if(s.opened==="forum"||s.opened==="menu"||s.opened==="school"||s.message?.kind==="forms")s.show(s.opened,false)
      reportRound("synced")
    }
    if(teamError)command("party-status",{stage:"unavailable",error:teamError})
  }
  if (!changed) atelier.refreshSheets()
  for (const member of school.members) member.atelier?.refreshSheets()
  if(!settings.managed)school.sync()
  if(settings.smoke) atelier.roster()
  refreshIdentity()
  s.connecting = false
  s.offline = false
  s.saving = false
  if(teamError && !s.opened && !s.hidden)s.notice(teamError)
  s.synced = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
  if (avatar) setAvatar(pet?.avatar).then(() => previews(panel, s.panelActor.style))
  if (s.asleep && !s.clip?.manual && !s.playing && s.trip?.kind !== "lap") s.stop()
  if (s.message?.kind === "invite" && !available(pet, false)) s.close()
  if (ack && pet?.returned) s.notice("提醒尚未确认，请稍后重试。")
  else if (seen && s.message?.kind === "status") s.close()
  else if (s.message?.kind === "status") s.status(s.until ? 10000 : 0)
  else if (!empty && !s.opened && !s.playing && !s.quiet && !pet && (changed || first)) s.status(10000)
  if (!startCourier()) checkReturn()
  if (pet && (atelier.state.series || s.style.form === "sailor" || s.opened === "deck"))
    command("design", pet.id)
}
// Explicit local preview only. Never change the saved form or the bay clock.
function endTour() {
  if (!s.tour) return
  s.style.form = s.tour.original
  s.tour = null
  document.title = "鲸语桌宠"
}
function startTour() {
  if (motion.matches || s.playing || s.drag || s.hidden || s.mode.blocked || !atelier.state.fish || !atelier.state.cat || !atelier.state.own) return
  s.close()
  s.stop()
  s.tour = {
    original: s.style.form,
    steps: [
      ["whale","lap"], ["whale","bubbles"], ["whale","hello"],
      ["cat","lap"], ["cat","yarn"], ["cat","hiss"],
      ["sailor","lap"], ["sailor","hello"], ["sailor","hum"],
    ],
  }
  advanceTour()
}
function advanceTour() {
  if (!s.tour || s.trip || s.clip) return
  if (s.reduced || s.hidden || s.opened || s.drag || s.playing || !s.tour.steps.length) return endTour()
  const [form, act] = s.tour.steps.shift()
  s.style.form = form
  document.title = "鲸语桌宠 · " + forms[form] + " · " + (act === "lap" ? "跑一圈" : actsFor(form)[act])
  if (act === "lap") lap(true)
  else s.animate(act)
}
function lap(touring = false) {
  if (s.playing || s.drag || motion.matches) return
  s.close()
  if (!touring) s.stop()
  const left = s.x > area.width / 2
  const span = Math.min(area.width * 0.52, touring ? 820 : 1050)
  const x = clamp(s.x + (left ? -span : span), 86, area.width - 86)
  const duration = clamp(
    Math.abs(x - s.x) / (s.style.form === "sailor" ? s.style.design.speed * 1.42 : 158),
    2,
    9,
  )
  s.swimTo({ x, y: clamp(s.y, 80, area.height - 72) }, touring ? Math.min(4.2, duration) : duration, "lap")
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
  // Periodic bay snapshots also call this during play. Leave the delivery
  // pending until the idle loop can present it without closing the group.
  if (s.clip?.manual || school.deferReminder || !s.pet?.returned || s.presented === s.pet.returned.at || s.opened || !s.free || s.offline) return
  s.presented = s.pet.returned.at
  s.status(35000)
}
function previewSchool() {
  if (!settings.schoolDemo || s.connecting || s.hidden || s.mode.blocked) return false
  if (!s.pet || s.offline || !s.unoccupied || (s.opened && s.message?.kind !== "status")) {
    settings.schoolDemo = false
    return false
  }
  if (s.message?.kind === "status") s.close()
  if (!chat.model.revision && !chat.model.error) return false
  if (!school.preview()) return false
  if (settings.keepSchool) school.save()
  settings.schoolDemo = false
  return true
}
async function openGallery(day) {
  const target = s.panelActor
  if (!target?.pet || target.pet.src) return s.show("gallery")
  const gallery = (s.gallery = {
    id: target.pet.id,
    name: target.pet.name,
    days: [],
    loading: true,
    page: 0,
    index: 0,
  })
  s.show("gallery")
  try {
    gallery.days = await galleryDays(gallery.id)
  } catch {
    gallery.error = true
  }
  if (s.gallery !== gallery) return
  gallery.loading = false
  const index = gallery.days.indexOf(day)
  if (index >= 0) gallery.index = index
  s.show(index >= 0 ? "illustration" : "gallery", false)
}
function browseGallery(op) {
  const g = s.gallery
  if (!g) return
  if (op === "back") return action("back")
  if (op === "zoom") {
    const button = panel.querySelector(".cg-full")
    if (!button) return
    const zoomed = button.classList.toggle("zoomed")
    button.setAttribute("aria-pressed", String(zoomed))
    panel.querySelector(".cg-zoom").textContent = zoomed ? "适应窗口" : "查看原图"
    button.scrollLeft = (button.scrollWidth - button.clientWidth) / 2
    button.scrollTop = (button.scrollHeight - button.clientHeight) / 2
    return
  }
  if (op === "list" || op === "older" || op === "newer") {
    if (op === "list") g.page = Math.floor(g.index / 6)
    else g.page += op === "older" ? 1 : -1
    g.page = clamp(g.page, 0, Math.max(0, Math.ceil(g.days.length / 6) - 1))
    return s.show("gallery", false)
  }
  const index = op === "previous" ? g.index + 1 : op === "next" ? g.index - 1 : Number(op)
  if (!Number.isInteger(index) || !g.days[index]) return
  g.index = index
  s.show("illustration", false)
}
function picturePreview(){
  const frame=panel.querySelector(".viewfinder")
  if(!frame || !s.picture)return
  const img=frame.querySelector("img"),box=frame.querySelector("div")
  img.onload=()=>{if(s.opened==="vision"){s.position();s.hit()}}
  img.src=s.picture
  s.crop=null
  let start
  const point=e=>{
    const r=img.getBoundingClientRect()
    return [clamp((e.clientX-r.left)/r.width,0,1),clamp((e.clientY-r.top)/r.height,0,1)]
  }
  frame.onpointerdown=e=>{
    e.preventDefault()
    frame.setPointerCapture(e.pointerId)
    start=point(e);box.hidden=true;s.crop=null
  }
  frame.onpointermove=e=>{
    if(!start)return
    const p=point(e),x=Math.min(p[0],start[0]),y=Math.min(p[1],start[1])
    const w=Math.abs(p[0]-start[0]),h=Math.abs(p[1]-start[1])
    box.hidden=w<0.015||h<0.015
    s.crop=box.hidden?null:[x,y,w,h]
    Object.assign(box.style,{left:x*100+"%",top:y*100+"%",width:w*100+"%",height:h*100+"%"})
  }
  frame.onpointerup=frame.onpointercancel=()=>{start=null}
}
async function pictureAction(mode,file){
  if(s.busy)return
  if(!school.visibleMembers.length||school.localVisit)return s.notice("请先选择自己的同屏伙伴。")
  if(mode==="share"){
    if(!s.picture||s.opened!=="vision")return
    if(school.checking)return s.notice("请等本次识别完成再分享。")
    const img=panel.querySelector(".viewfinder img")
    if(!img?.naturalWidth)return
    let url=s.picture
    if(s.crop){
      const [x,y,w,h]=s.crop.map((v,i)=>Math.round(v*(i%2?img.naturalHeight:img.naturalWidth)))
      if(!w||!h)return
      const canvas=document.createElement("canvas")
      canvas.width=w;canvas.height=h
      canvas.getContext("2d").drawImage(img,x,y,w,h,0,0,w,h)
      url=canvas.toDataURL()
    }
    const binary=atob(url.split(",")[1]),bytes=new Uint8Array(binary.length)
    for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i)
    s.close()
    await new Promise(resolve=>setTimeout(resolve,350))
    if(!school.free)return s.notice("暂时无法分享，请退出游戏或免打扰后重试。")
    return school.sharePhoto(bytes)
  }
  if(mode==="cancel"){s.picture=null;s.imageError="";return s.show("vision",false)}
  s.busy=true
  const info=school.photoInfo()
  try{
    if(["off","desktop","browser","editor","office"].includes(mode)){
      const chosen=await ask("vision",{...info,op:"consent",mode:mode==="off"||mode===school.photoMode?"":mode})
      if(typeof chosen==="string"){
        school.photoMode=chosen
        school.next=now()+2600
        school.pageStatus=""
        s.imageError=""
      }else s.imageError=chosen.error
    }else{
      if(mode==="capture"){
        s.close()
        await new Promise(resolve=>setTimeout(resolve,450))
      }
      if(file?.size>8*1024*1024)throw Error()
      const result=await ask("vision",{...info,op:"preview",mode,bytes:await file?.arrayBuffer()})
      if(s.hidden||s.pet?.id!==info.whale)return
      s.imageError=result.error||""
      s.picture=result.url||null
    }
  }catch{s.imageError="请选择一张 8 MB 以内的图片。"}
  finally{s.busy=false}
  if(!s.hidden&&s.pet?.id===info.whale)s.show("vision",true)
}
document.addEventListener("dragover",e=>e.preventDefault())
document.addEventListener("drop",e=>{
  e.preventDefault()
  const file=e.dataTransfer?.files[0]
  if(file?.type.startsWith("image/"))void pictureAction("drop",file)
})
document.addEventListener("paste",e=>{
  if(s.opened!=="vision")return
  const file=e.clipboardData?.files[0]
  if(file){e.preventDefault();void pictureAction("drop",file)}
})
async function action(id) {
  if (!id || s.busy) return
  if(id==="vision"){await school.refreshScope();return s.show("vision")}
  if(id.startsWith("picture."))return pictureAction(id.slice(8))
  if (id==="back") {
    const prior=s.trail.pop()
    if(!prior)return s.show("menu",false,s.panelActor)
    if(prior.actor!==s && !school.members.includes(prior.actor))return s.close()
    s.show(prior.page,false,prior.actor)
    panel.scrollTop=prior.scroll
    return
  }
  const actor=s.panelActor
  if(actor!==s && !school.members.includes(actor))return s.close()
  const w=wardrobe(actor)
  function variant(form,n) {
    if(!actor.pet){actor.style.variants={...actor.style.variants,[form]:n};return}
    localStorage.setItem("variant."+school.formKey(actor)+"."+form,String(n))
    variants(actor)
  }
  if(id==="chance"){
    const gifts={
      cat:[["一团毛线","yarn"],["一根羽毛","wand"],["一片猫薄荷","wash"]],
      whale:[["一颗珍珠","bubbles"],["一颗海星","star"],["一只海螺","hum"]],
      sailor:[["一张乐谱","hum"],["一张星图","star"],["一张明信片","hello"]]
    }[actor.style.form]
    const first=choose(gifts)
    s.boxes=[first,choose(gifts.filter(it=>it!==first))]
    s.prize=null
    return s.show("chance")
  }
  if(/^find\.[01]$/.test(id) && s.opened==="chance" && !s.prize){
    const [prize,act]=s.boxes[Number(id.slice(-1))]
    s.prize=prize
    s.show("chance",false)
    return school.perform(actor,act,true)
  }
  if (id==="wardrobe") return s.show(actor.style.form==="sailor"?"closet":"wardrobe")
  if (/^variant.[0-3]$/.test(id)) {
    variant(actor.style.form,Number(id.slice(-1)))
    return s.show("wardrobe",false)
  }
  if(id==="menu") { s.close();return s.show("menu",true,s) }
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
    if (s.opened === "menu" || s.opened==="more") s.show(s.opened,false)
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
  if (id === "gallery") return openGallery()
  if (id === "viewCG") return openGallery(w.state.days[w.state.index])
  if (id.startsWith("gallery.")) return browseGallery(id.slice(8))
  if (id === "studio" || id === "looks" || id === "closet") return s.show(id)
  if (/^studio\.(?:importSet|next|prev|restoreCat|wear(?:Cat|Fish)\.[\w-]+)$/.test(id)) {
    if(id.startsWith("studio.wearCat"))variant("cat",0)
    if(id.startsWith("studio.wearFish"))variant("whale",0)
    return w.studio?.(id.slice(7))
  }
  if (/^art\.(?:original|mist|drum|own|import|wear\.[\w-]+)$/.test(id)) return w.paint?.(id.slice(4))
  if (id.startsWith("art.") || id.startsWith("studio.") || id.startsWith("generate.") || id==="atelier") return
  if (id.startsWith("form.")) return s.changeForm(id.slice(5))
  if (Object.hasOwn(games, id) || id === "random") {
    chat.interrupt()
    stage.start(id === "random" ? choose(Object.keys(games)) : id)
    return
  }
  if (["pause", "resume", "retry", "end", "play", "new"].includes(id) || id.startsWith("pick.")) {
    stage.control(id)
    return
  }
  if (id === "tour") return startTour()
  if (id === "lap") {
    if(actor===s)return lap()
    s.close()
    if(!actor.shown || s.reduced)return s.notice("请先显示这只伙伴并启用动态效果。")
    const x=clamp(actor.x+(actor.x>area.width/2?-1:1)*Math.min(850,area.width*.52),86,area.width-86)
    actor.recent=actor.clip=actor.route=null
    actor.right=x>actor.x
    actor.slide={manual:true,x:actor.x,y:actor.y,to:{x,y:actor.y},start:now(),ms:Math.max(2000,Math.abs(x-actor.x)*5)}
    actor.next=now()+actor.slide.ms+8000
    return
  }
  if (id === "games") {
    s.show("games")
    return
  }
  if (s.playing) stage.end(true)
  if (Object.hasOwn(actsFor(actor.style.form), id)) return school.perform(actor,id)
  if (id === "send") {
    await s.currentChat.send()
    return
  }
  if (id === "clearLog") {
    const current=s.currentChat, model=current.model
    current.reset()
    current.configure(model)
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
        school.pageStatus=school.lastPage=""
        school.pageCooldowns?.clear()
        school.next=now()+1800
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
    if(school.visibleMembers.length && !school.localVisit){
      await new Promise(resolve=>setTimeout(resolve,320))
      await school.discussPage(true)
    }
    else await chat.look(true)
    return
  }
  if (["menu", "chat", "deck", "talk", "more", "acts", "letter", "clear", "monitors", "mode"].includes(id))
    s.show(id)
}
// A requested play session can be queued behind game mode without bringing
// the pet window above the game or changing the saved display mode.
let scenePending=settings.localCats, visitors, lastWait=""
let roundForm="sailor", roundDelay=0
async function loadCards(cards,team) {
  const loaded=await Promise.all(cards.map(async ({id,name,cat,human,face,fishSheet})=>{
    const card={id,name}
    if(fishSheet)card.fishAtlas=await prepareSet(fishSheet,false,false,true)
    if(cat)card.cat=await prepareSet(cat,true)
    if(human)card.human=await prepareSet(human,false)
    if(settings.twoRounds || settings.localFish){
      if(!Number.isInteger(face)||face<0||face>8)throw Error("缺少伙伴头像")
      const image=new Image()
      image.src=card.fishSrc="assets/buddy"+face+".svg"
      await image.decode()
      card.fish=rig(image)
    }
    return card
  }))
  if(team&&s.team!==team)return
  visitors=loaded
  if(!team)command("party-status","ready")
}
async function loadManagedCards(team){
  visitors=null
  const members=[s.pet,...team.peers]
  const local=await ask("local-cats").catch(()=>null)
  if(team!==s.team)return
  const base=members.map(({id,name,face})=>({id,name,face:Number.isInteger(face)?face:0}))
  const cards=base.map(p=>({...local?.find(c=>c.id===p.id),...p}))
  try{await loadCards(cards,team)}catch{
    if(team===s.team)await loadCards(base,team)
  }
}
// A new computer may have the team selection but no local sprite library.
// Only the authorized server snapshot can supply peers in this case.
let needsCards=false
function useTeamFaces() {
  if(!needsCards || !s.team || !s.pet)return
  needsCards=false
  loadCards([s.pet,...s.team.peers].map(({id,name,face})=>({
    id,name,face:Number.isInteger(face)&&face>=0&&face<=8?face:0
  }))).catch(()=>command("party-status","invalid"))
}
if(settings.localCats)ask("local-cats").then(cards=>{
  if(cards)return loadCards(cards)
  if(settings.bayTeam){needsCards=true;useTeamFaces()}
}).catch(()=>command("party-status","invalid"))
function reportRound(stage){
  const players=[s,...school.members].map((p,i)=>[p.pet.name,
    roundForm==="whale"?!!p.style.avatarRig:p.style.design.atlas===visitors[i].human,Math.round(p.x),Math.round(p.y)])
  if(settings.localFish){
    if(settings.reportView&&stage==="speaking"&&school.round?.page?.automatic&&school.photoMode==="desktop"){
      const row=school.round.history.archive.at(-1)
      if(row?.localOnly)command("view-speech",{name:school.pets.find(p=>p.id===row.id)?.name,text:row.text,first:row.first})
    }
    command("party-status",{stage,players,linked:!!school.linked,automatic:school.automatic,pageEnabled:!!s.screenMode,
      pair:school.pair && [school.pair.left,school.pair.middle,school.pair.right].filter(Boolean).map(p=>p.pet.name), play:school.pair?.stage,
      speakers:school.round?.history.dialogue.map(line=>school.pets.find(p=>p.id===line.id)?.name),
      forms:[s,...school.members].map(p=>({
      form:p.style.form,cat:!!p.style.catAtlas,human:!!p.style.design.atlas,
      status:p.pet.status,ai:!!p.chat?.model?.hasKey,forum:!!school.forumRows?.some(row=>row.author===p.pet.id)
    }))})
    return
  }
  command("party-status",{stage,form:roundForm,players})
}
function localPlay(time) {
  if(!visitors || !scenePending)return false
  if(settings.bayTeam && (!s.team || s.connecting || s.pet?.id!==visitors[0].id || s.team.peers.some((p,i)=>p.id!==visitors[i+1]?.id)))return false
  if(s.opened==="bubble" && s.message?.kind==="status")s.close()
  // Sync the live team even while game mode hides the window. Scripted
  // demonstrations still wait for an ordinary desktop before playing.
  const reason=s.connecting?"connecting":s.pet?.id!==visitors[0].id?"owner":
    settings.bayTeam?(s.playing||s.drag||school.drag||s.opened||!chat.model.revision?"busy":""):
    s.hidden||s.mode.blocked?"hidden":
    s.asleep&&settings.localPeople&&!settings.twoRounds?"asleep":s.reduced?"reduced":s.quiet?"quiet":!school.free||s.playing?"busy":""
  if(reason){
    s.previewAwake=false
    if(reason!==lastWait)command("party-status",reason)
    lastWait=reason
    if(reason==="owner")visitors=null
    return false
  }
  if(settings.localFish){
    scenePending=false
    roundForm="whale"
    // Keep each actor's saved selection in a free-play session.
    if(settings.bayTeam){
      school.connect(s.team,visitors)
      for(const m of school.members)m.chat.configure(m.pet.connection||chat.model)
    }else school.visitCats(visitors.slice(1),null)
    const group=[s,...school.members]
    group.forEach((p,i)=>{
      p.style.avatarRig=visitors[i].fish
      p.next=p.nextRoam=time+2800+i*2300
    })
    refreshIdentity()
    reportRound("ready")
    return true
  }
  if(settings.twoRounds){
    if(time<roundDelay)return true
    if(!school.localVisit)school.visitCats(visitors.slice(1),"sailor")
    const group=[s,...school.members]
    if(group.length!==3||group.some((p,i)=>p.pet.id!==visitors[i].id)){
      scenePending=s.previewAwake=false
      return false
    }
    s.previewAwake=true
    if(!school.pair){
      group.forEach((p,i)=>{
        p.style.form=roundForm
        p.style.avatarRig=visitors[i].fish
      })
      refreshIdentity()
      if(!school.gather())return false
      lastWait=""
    }
    const phase=school.pair?.stage||"gather"
    if(phase!==lastWait){
      lastWait=phase
      reportRound(phase)
    }
    return true
  }
  if(settings.localPeople){
    scenePending=false
    school.visitCats(visitors.slice(1),"sailor")
    s.style.form="sailor"
    refreshIdentity()
    school.trio=new Trio(school,value=>command("party-status",value))
    return true
  }
  if(!school.localVisit){
    school.visitCats(visitors.slice(1))
    s.style.form="cat"
    refreshIdentity()
  }
  const group=[s,...school.members]
  if(group.length!==3 || group.some((p,i)=>p.style.form!=="cat"||p.style.catAtlas!==visitors[i].cat)){
    s.previewAwake=false
    visitors=null
    return false
  }
  // Only the requested local animation plays while the bay character sleeps.
  s.previewAwake=true
  if(!school.pair){
    if(!school.gather())return false
    lastWait=""
  }
  const stage=school.pair?.stage||"gather"
  if(stage!==lastWait){
    lastWait=stage
    command("party-status",{stage,players:group.map(p=>[p.pet.name,p.style.form,!!p.style.catAtlas,Math.round(p.x)])})
  }
  return true
}
function catParty() {
  if (
    !settings.catParty ||
    !s.pet ||
    s.connecting ||
    s.offline ||
    atelier.state.loading ||
    school.members.length !== 2
  )
    return false
  if (settings.catParty === true) {
    settings.catParty = s.pet.id
    for (const p of [s, ...school.members]) {
      p.style.form = "cat"
      localStorage.setItem(p === s ? "form." + s.pet.id : school.formKey(p), JSON.stringify({ form: "cat" }))
    }
    refreshIdentity()
  }
  if (settings.catParty !== s.pet.id || [s, ...school.members].some((p) => p.style.form !== "cat")) {
    settings.catParty = false
    return false
  }
  if (
    s.hidden ||
    s.mode.blocked ||
    s.playing ||
    s.asleep ||
    s.reduced ||
    s.bay ||
    s.drag ||
    school.drag ||
    s.quiet
  )
    return false
  if (s.opened === "bubble" && s.message?.kind === "status") s.close()
  if (!school.free || !school.gather()) return false
  settings.catParty = false
  return true
}
function activity() {
  if (s.tour) return
  if (settings.openLooks && !s.connecting && s.pet && !atelier.state.loading && !s.hidden && !s.mode.blocked) {
    settings.openLooks = false
    return s.show("looks")
  }
  const time = now()
  if (s.until && time > s.until) s.close()
  if (school.trio || localPlay(time) || catParty() || school.inPair(s)) return
  if (s.hidden || (settings.managed && !s.pet)) return
  if (atelier.state.series) atelier.check()
  if (previewSchool() || startCourier() || s.trip?.kind === "lap") return
  if ((school.speaking && !school.round?.page) || school.drag) return
  checkReturn()
  if (!settings.smoke && !s.screenMode && school.automatic && school.visibleMembers.length &&
      !localStorage.pageHintShown && !school.pair && school.free && s.canSpeak() && !s.reduced) {
    localStorage.pageHintShown="1"
    s.bubble({title:"小队闲聊",kind:"pageHint",line:"开启前台窗口识别后，我们只聊当前页面。看不清时就安静玩。",
      buttons:[["look","开启识别…"],["close","稍后"]]},14000)
    return
  }
  if (!school.pair && !school.speaking && !(school.visibleMembers.length && school.automatic))
    chat.tick(time, s.idle, s.canSpeak())
  if (school.resting(time,s)) return
  if (!s.free || s.connecting || s.trip || s.clip || chat.busy || chat.sending) return
  const following = s.opened === "chat" && !s.chatTarget && !chat.draft && !inside(panel, s.pointer)
  if (s.opened && !following) return
  const home = available(s.pet, s.offline)
  if (
    !following &&
    home &&
    !school.pair && !school.speaking &&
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
  if (!s.pin && !following && home && !isCat(s.style.form) && time >= s.nextPeek) {
    s.nextPeek = time + random(540000, 900000)
    s.swimTo({ x: s.x < area.width / 2 ? 31 : area.width - 31, y: area.height - 58 }, 2.2, "corner")
  } else if (!s.pin && time >= s.nextRoam) {
    if (isCat(s.style.form)) {
      const target=catWalk(s,area,school.visibleMembers,s.pointer)
      s.nextRoam=time+2500
      if (!target) return
      const duration=clamp(Math.hypot(target.x-s.x,target.y-s.y)/135,1.6,7)
      s.swimTo(target,duration,"roam")
      s.nextRoam=time+duration*1000+random(5000,10500)
      return
    }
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
    if (!swims(s.style.form)) {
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
      isCat(s.style.form) && Math.random() < 0.72
        ? catIdle(s.pet, s.lastAct)
        : s.style.form === "sailor"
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
  const lift = (kind === "roam" || kind === "lap") && !swims(s.style.form) ? 0 : 22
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
  const animating = s.clip || s.recent || school.members.some(m => m.shown && (m.clip || m.recent || m.slide || m.route)) ||
    school.trio || school.pair || school.drag || school.speaking || s.trip
  const interval = animating ? 9 : s.playing || s.drag ? 14 : 38
  if (s.hidden || ms - lastFrame < interval) return
  const dt = Math.min(0.1, (ms - lastFrame) / 1000)
  lastFrame = ms
  const time = now()
  const reaction = contact(s, s.drag, time, dt, !!s.asleep, s.reduced || s.playing)
  const { touch } = reaction
  if (s.drag && touch?.kind === "lift") {
      const d = s.drag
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
  stage.update(dt)
  if (!s.playing && !school.drag) {
    s.size = 1
    move(dt)
  }
  if (s.clip && (time - s.clip.start > s.clip.duration || s.reduced || s.asleep)) s.clip = null
  if (s.tour) advanceTour()
  school.trio?.tick(dt,time)
  school.frame(time, dt)
  if (settings.bayTeam && school.linked && school.pair?.stage && school.pair.stage!==school.pair.reported) {
    school.pair.reported=school.pair.stage
    reportRound("play")
  }
  if (school.drag) {
    // Keep the primary actor's last painted frame (including its gaze).
    dots.hidden = true
    s.hit()
    return
  }
  if(scenePending && school.localVisit && school.pair?.stage==="done" && settings.twoRounds){
    reportRound("done")
    if(roundForm==="sailor"){
      roundForm="whale"
      roundDelay=time+3200
      school.holdUntil=roundDelay+600
    }else scenePending=s.previewAwake=false
  }else if(scenePending && school.localVisit && school.pair?.stage==="done"){
    scenePending=false
    s.previewAwake=false
    command("party-status",{stage:"done",players:[s,...school.members].map(p=>[p.pet.name,p.style.form,!!p.style.catAtlas,Math.round(p.x)])})
  }
  const act = s.clip?.act || "",
    progress = s.clip ? (time - s.clip.start) / s.clip.duration : 0
  const vx = s.x - oldX,
    vy = s.y - oldY
  oldX = s.x
  oldY = s.y
  const still = motion.matches || (((s.asleep && !s.playing) || (s.reader && !s.tour)) && s.trip?.kind !== "lap") || stage.game?.paused
  const effort = still || touch ? 0 : clamp(Math.hypot(vx, vy) / Math.max(0.01, dt) / 320, 0, 1)
  const runner = stage.game?.kind === "run" && stage.game.phase === "play" && !stage.game.done
  const airborne = runner && stage.game.y > 131
  const running = runner && !airborne && !s.reduced
  const walking = !still && !touch && !s.playing && !!s.trip &&
    (s.trip.kind === "lap" || Math.hypot(vx, vy) > 0.001)
  if (!still && runner) {
    const g = stage.game
    g.stride = gameStride(g.stride, runSpeed(g), dt, running && !g.landing)
  } else if (walking) {
    s.trip.stride = advanceStride(s.trip.stride, Math.hypot(vx, vy), dt)
  }
  const lateral = ["rain", "fetch"].includes(stage.game?.kind) && !stage.entry && !stage.game.done
  if (lateral && !still) {
    const game = stage.game
    const speed = Math.min(250, Math.abs(vx) / Math.max(dt,0.001))
    game.pace = speed + ((game.pace || 0) - speed) * Math.exp(-dt / 0.085)
    game.stride = game.pace > 4 ? advanceStride(game.stride,game.pace * dt,dt) : null
  }
  const stride = running || lateral ? stage.game.stride : walking ? s.trip.stride : undefined
  if (stride) s.phase = stride.phase
  else if (!still && !touch && !s.drag && !runner) s.phase += Math.min(0.9, Math.hypot(vx,vy) * Math.PI * 2 / 65)
  const look = !still && gaze(s, s, time)
  let dx = look?.dx || 0,
    dy = look?.dy || 0
  if (!look && !still && !s.drag && !s.playing && !s.quiet && !school.speaking) {
    if (act === "star") {
      dx = -Math.cos(progress * Math.PI)
      dy = -1
    } else if (act === "bubbles") dy = -0.9
    else if (act !== "nap" && time < s.screenTime) {
      dx = s.screenPeek.x
      dy = s.screenPeek.y
    }
  }
  if (runner || ["baseball", "dive", "shells"].includes(stage.game?.kind)) s.right = true
  else if (!s.drag && Math.abs(vx) > (walking ? 0.001 : 0.35)) s.right = vx > 0
  follow(s, dx, dy, vy, s.trip || s.playing || (!look && act), still || touch)
  const activeStyle=stage.game && stage.actor ? stage.actor.style : s.style
  const arcade = s.reduced ? undefined : arcadeMotion(stage.game, stage.age)
  const pose = {
    arcade,
    touch,
    t: s.reduced ? 0 : stage.game ? stage.age : ms / 1000,
    staticPose: still || s.reduced,
    running: running || walking || !!(lateral && stride),
    airborne,
    form: activeStyle.form,
    held: s.message?.kind === "touch",
    phase: arcade && !runner && !stride && activeStyle.form === "whale" ? stage.age * 10 : s.phase,
    stride,
    effort: stride ? 0.25 + 0.75 * stride.strength : Math.max(effort, activeStyle.form === "whale" ? arcade?.fin || 0 : 0),
    right: s.right,
    dx: s.dx,
    dy: s.dy,
    angle: s.angle,
    act,
    progress,
    now: s.reduced || s.playing ? undefined : time,
    sleepy: reaction.sleepy,
    asleep: reaction.asleep && !s.playing && s.trip?.kind !== "lap" && !s.drag,
    travel: !!s.pet?.destination && !s.playing,
    spray: s.spray && !s.playing && !still ? (time - s.spray) / 1000 : 0,
  }
  c.resetTransform()
  c.clearRect(0, 0, 400, 368)
  c.scale(2, 2)
  // Keep the small fractional displacement inside the 2x canvas.
  const moving = walking || school.pair
  c.translate(moving ? 100 + (s.x - Math.round(s.x)) : 100, moving ? 92 + (s.y - Math.round(s.y)) : 92)
  c.globalAlpha = stage.game?.flash > 0.1 ? 0.55 : 1
  school.gesture(s, pose, time)
  portrait(c, activeStyle, pose)
  effects(c, pose)
  const w = 132 * s.size,
    h = (activeStyle.form === "sailor" ? 128 : 106) * s.size
  buddy.style.width = w + "px"
  buddy.style.height = h + "px"
  buddy.style.left = Math.round(s.x - w / 2) + "px"
  buddy.style.top = Math.round(s.y - h / 2) + "px"
  buddy.firstElementChild.style.transform = "scale(" + s.size + ")"
  dots.hidden = (settings.managed && !s.pet) || s.playing || !!s.drag || !!s.opened || Math.hypot(s.pointer.x - s.x, s.pointer.y - s.y) > 107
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
  } else if (!school.drag) {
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
  if (e.button !== 0 || school.drag) return
  const p = pointerPosition(e)
  buddy.setPointerCapture(e.pointerId)
  if (stage.game?.kind === "fetch" && stage.game.done) {
    const { x, y } = s
    stage.end(true)
    Object.assign(s, { x, y })
  }
  if (s.playing) return stage.pull(p)
  if (s.message?.kind === "remark" || s.message?.kind === "status") s.close()
  school.end()
  s.stop()
  chat.interrupt()
  s.spray = 0
  s.drag = press(p, s.x, s.y, now())
  s.groupCapture(true)
}
function drop(e) {
  stage.drop()
  if (!s.drag) return
  const d = s.drag
  s.drag = null
  s.groupCapture(false)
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
      if (d.moved && school.meet(s)) {
        s.hit()
        return
      }
      s.quip(d.turns >= 2 || d.peak > 800 ? "shake" : d.moved ? "land" : "hold")
      s.recent = { kind: "land", start: now() }
    }
  } else if (e.type === "pointerup") {
    s.greet(zone(d))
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
field.onpointerdown = (e) => {
  if (e.button !== 0 || !e.isPrimary || !stage.direct) return
  e.preventDefault()
  stage.press()
}
document.onclick = (e) => {
  const id = e.target.closest("[data-id]")?.dataset.id
  if (id) action(id)
}
document.oninput = (e) => {
  if (e.target.tagName === "INPUT") s.currentChat.draft = e.target.value
}
document.onkeydown = (e) => {
  if (e.isComposing) return
  if (s.opened==="vision" && (e.ctrlKey||e.metaKey) && e.code==="KeyV"){e.preventDefault();return pictureAction("paste")}
  if (s.opened === "looks" && (e.ctrlKey || e.metaKey) && e.code === "KeyO") {
    e.preventDefault()
    return action("studio.importSet")
  }
  if (stage.direct && (e.code === "Space" || e.key === " ") && !e.metaKey && !e.ctrlKey && !e.altKey &&
      !e.target.closest?.("input,textarea,[contenteditable]")) {
    e.preventDefault()
    if (!e.repeat) stage.press()
    return
  }
  if (s.opened === "illustration" && ["Escape", "ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault()
    return browseGallery({ Escape: "list", ArrowLeft: "previous", ArrowRight: "next" }[e.key])
  }
  if (e.key === "Escape") {
    if (s.opened) s.close()
    else if (s.playing) stage.end()
  }
  if (e.key === "Enter" && e.target.tagName === "INPUT") s.currentChat.send()
}
// This overlay is non-focusable and never steals a click from another app.
async function notifyDesktopFrame(ticket){
  const label=document.createElement("div")
  label.className="desktop-countdown"
  label.setAttribute("role","status")
  let ready=false
  const epoch=school.pageEpoch
  const valid=()=>epoch===school.pageEpoch&&!s.hidden&&!document.hidden&&school.checking&&school.free&&school.automatic&&
    school.photoMode==="desktop"&&!s.chat.snoozed&&!school.speaking
  try{
    if(!valid())return
    document.body.append(label)
    for(let i=5;i>0;i--){
      if(!valid())return
      label.textContent=i+" 秒后分享整个桌面给小队 · 点任意伙伴取消"
      await new Promise(resolve=>setTimeout(resolve,1000))
    }
    ready=valid()&&label.getBoundingClientRect().width>0
  }finally{
    label.remove()
    await new Promise(resolve=>setTimeout(resolve,200))
    command("desktop-ready",{ticket,ready:ready&&valid(),masks:school.photoInfo().masks})
  }
}
on((type, value) => {
  if(type==="return-chat")return school.welcome(value)
  if(type==="desktop-notice")return void notifyDesktopFrame(value)
  if(type==="reload-vision"){
    school.end(true)
    school.photoKey=""
    school.next=Date.now()+1800
    void school.refreshScope()
    return
  }
  switch (type) {
    case "pointer":
      pointer(value)
      break
    case "action":
      if (value === "tour") {
        if (s.opened !== "looks") s.show("looks")
        panel.querySelector('[data-id="tour"]')?.click()
        break
      }
      action(value)
      break
    case "replay-trio":
      if(settings.localCats && !school.trio && !school.pair){
        roundForm="sailor"
        roundDelay=0
        scenePending=true
      }
      break
    case "cat-party":
      settings.catParty = true
      catParty()
      break
    case "school-meet":
      if (school.free && school.members.length) school.gather()
      break
    case "school-chat":
      if(school.linked && school.free)void school.discussPage(true)
      break
    case "school-demo":
      settings.schoolDemo = true
      previewSchool()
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
      if(school.linked)void school.refreshScope()
      if(school.linked)for(const m of school.members)m.chat.configure(m.pet.connection||value)
      s.currentChat.render()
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
      if (stage.direct) stage.control("pause")
      school.end()
      if (!s.busy && !s.native && s.opened !== "looks") {
        s.close()
        chat.interrupt()
      }
      break
    case "suspend":
      school.end()
      school.drag = null
      s.drag = null
      s.groupCapture(false)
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
      if (value) school.end()
      s.catching = false
      if (!value) {
        startCourier()
        s.hit()
      }
      break
  }
})
s.nativeMenu()
if (!s.quiet && !settings.managed) s.status(10000)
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
