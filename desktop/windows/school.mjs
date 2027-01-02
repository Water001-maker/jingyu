import { press, track, contact, zone, reply } from "./touch.mjs"
import { dispositionKeys } from "./dispositions.mjs"
import { stateFor, stageLines, feelingPose, comfortPath, beatDuration } from "./together.mjs"
import { advanceStride } from "./stride.mjs"
import { clamp, ease } from "./games.mjs"
import { distinctDesign, chooseIdle } from "./identity.mjs"
import { Conversation } from "./conversation.mjs"
import {
  isCat,
  catIdle,
  catActs,
  savedForm,
  catReply,
  actionPool,
  actionDuration,
  actionTiming,
  forms,
  swims,
  whaleCoat,
} from "./behavior.mjs"
import { catWalk, catBounds, catSpeechTop, canPair, encounter, interests, distance, gaze, follow, spaceApart } from "./school-play.mjs"

const awake = (pet) => pet && pet.status !== "在家睡觉"
const bayKey = (id) => "bay:" + id

function positionMember(m, { width, height }) {
  m.x = clamp(m.x, 68, width - 68)
  m.y = clamp(m.y, 58, height - 58)
  m.el.style.left = Math.round(m.x - 55) + "px"
  m.el.style.top = Math.round(m.y - 45) + "px"
}

export function pictureDuration(text){
  // Count readable characters so a kaomoji doesn't add seconds of silence.
  const units=(text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[A-Za-z0-9]+/gu)||[]).length
  return clamp(1050+units*135,3000,8500)
}

// The page observer may only supply text-derived labels. A reviewer can
// miss an unsupported first-person observation, so discard it before
// showing or remembering the draft. Conditional proposals remain valid.
export function unsupportedObservation(text) {
  return /(?:我|咱|刚才|明明).{0,6}(?:听见|听到|闻到|摸到)|(?:提示音|铃声|背景音|脚步声|音效|说话声|耳机里|鼠标指针|光标位置)/u.test(text)
    && !/如果|要是|假如|不妨|可以加|建议|应该加/u.test(text)
}

// Compare locally, without putting a previous screenshot or its dialogue into the next prompt.
export function repeatsPictureLine(text,history){
  const clean=s=>s.normalize("NFKC").replace(/[^\p{Script=Han}A-Za-z0-9]/gu,"").toLowerCase()
  const line=clean(text)
  if(line.length<5)return false
  const chunks=new Set(Array.from({length:line.length-3},(_,i)=>line.slice(i,i+4)))
  const prior=[...(history.archive??[]).slice(-16),...history.dialogue.slice(-5)]
  return prior.some(({text})=>{
    const old=clean(text)
    if(line===old || line.length>=9 && old.startsWith(line.slice(0,9)))return true
    if(Math.min(line.length,old.length)<10)return false
    let hits=0
    for(const chunk of chunks)if(old.includes(chunk))hits++
    return hits>=Math.max(5,chunks.size*.52)
  })
}

export function recallTeam(owner, team, storage) {
  const key = "school.memory." + JSON.stringify([owner, ...[...team].sort()])
  let archive = []
  try {
    const saved = JSON.parse(storage.getItem(key))
    if (Array.isArray(saved))
      archive = saved
        .filter((row) => team.includes(row?.id) && typeof row.text === "string" && row.text.length <= 120)
        .slice(-60)
  } catch {
    /* corrupt or disabled local storage */
  }
  const dialogue = []
  // Photo and foreground lines belong to the local transcript only. An old
  // truncated transcript may start in the middle of an unidentified scene.
  let localOnly=true
  const reusable=archive.filter(row=>{
    if(row.first)localOnly=String(row.origin?.key||"").startsWith("page.")
    return !(row.localOnly??localOnly)
  })
  const past = reusable.slice(-6).map(({id,text})=>({id,text}))
  return {
    archive,
    past,
    recent: reusable.filter(row=>row.first && typeof row.origin?.key==="string")
      .slice(-8).reverse().map(row=>row.origin.key),
    dialogue,
    heard(id, text, moment, origin, mood) {
      if (!team.includes(id) || !text?.trim()) return
      const at = Date.now()
      const first = dialogue.length === 0
      dialogue.push({ id, text })
      if(first)localOnly=String(origin?.key||"").startsWith("page.")
      archive.push({ id, text, at, first, moment, localOnly, ...(mood?{mood}:{}), ...(first&&origin?{origin}:{}) })
      if(archive.length>60)archive.shift()
      try {
        storage.setItem(key, JSON.stringify(archive))
      } catch {
        /* storage full */
      }
    },
  }
}

export function playMoment(pair, actor, time) {
  if (!pair || ![pair.left,pair.middle,pair.right].some(p=>p?.pet?.id===actor)) return
  if (pair.stage==="done") return "done"
  if (!pair.stage) return pair.form+".ready"
  if (pair.stage==="yarn" && pair.pass) {
    if (pair.pass.sender.pet.id===actor) return "cat.pass"
    if (pair.pass.receiver.pet.id===actor) return "cat.receive"
    return "cat.watch"
  }
  if (pair.form==="whale" && pair.stage==="play" && time-pair.start>=3400 && time-pair.start<5800)
    return "whale.touch"
  return pair.form+"."+pair.stage
}

// Ask each listener at most once per *heard* line. A declined turn is
// private and does not advance the conversation or reset this list.
export function listeners(team, dialogue, to) {
  const order=dialogue.map(row=>row.id)
  const speaker=order.at(-1)
  // A long two-way exchange should leave room for the third listener.
  // They can decline, in which case the addressed pet still gets the turn.
  const waiting=id=>order.length>=3 && !order.slice(-3).includes(id)
  return team.filter(id=>id!==speaker).sort((a,b)=>
    Number(waiting(b))-Number(waiting(a)) || Number(b===to)-Number(a===to) || order.lastIndexOf(a)-order.lastIndexOf(b))
}

export class School {
  members = []
  keys = []
  list = []
  lines = []
  revision = 0
  turn = 0
  get visibleMembers() {
    return this.members.filter(m=>m.shown!==false)
  }
  get chatStatus() {
    const s=this.ui
    if(this.localVisit)return "本地访客"
    if(!s.chat.model.revision)return "等待模型连接"
    if(!this.automatic)return this.autoKey ? "小队变更，请重开" : "已关闭"
    if(s.offline || s.connecting)return "已开 · 等待联网"
    if(s.quiet || s.chat.snoozed)return "已开 · 免打扰中"
    if(!this.visibleMembers.length)return "已开 · 等待同屏"
    if([s,...this.visibleMembers].filter(m=>awake(m.pet)).length<2)return "已开 · 等待醒来"
    if(this.photoMode)return this.pageStatus||"已开 · 自动看图"
    if(!s.screenMode)return "待开启页面识别"
    if(this.error)return "已开 · 等待重试"
    if(this.pageStatus)return this.pageStatus
    return "已开 · 收起后约"+Math.max(2,Math.ceil((this.next-Date.now())/1000))+"秒"
  }
  get automatic() {
    if(this.localVisit)return false
    return !!this.ui.chat.model.revision && this.autoKey === this.consentKey
  }
  get consentKey() {
    return JSON.stringify([this.ui.chat.model.revision, ...[...this.keys].sort()])
  }
  next = 0
  holdUntil = 0
  constructor(ui, position, art) {
    this.art = art
    this.toy = document.createElement("div")
    this.toy.hidden = true
    document.body.insertBefore(this.toy, ui.panel)
    this.pearl = document.createElement("div")
    this.pearl.className = "school-pearl"
    this.pearl.hidden = true
    document.body.insertBefore(this.pearl, ui.panel)
    this.ui = ui
    this.position = position
    this.bubble = document.createElement("aside")
    this.bubble.className = "school-speech"
    this.bubble.hidden = true
    this.bubble.setAttribute("aria-live", "polite")
    document.body.insertBefore(this.bubble, ui.panel)
  }
  get speaking() {
    return this.lines.length > 0
  }
  get deferReminder() {
    return !!(this.pair || this.speaking || this.trio || this.drag ||
      this.members.some(m=>m.clip?.manual))
  }
  get free() {
    const s = this.ui
    return (
      s.unoccupied &&
      !s.opened &&
      !s.offline &&
      !s.connecting &&
      !s.chat.busy &&
      !s.chat.sending &&
      !this.drag
    )
  }
  get pets() {
    return [this.ui.pet, ...this.members.map((m) => m.pet)]
  }
  get transcript() {
    const pets = [this.ui,...this.visibleMembers].map(p=>p.pet).filter(Boolean)
    if(!this.owner || pets.length<2 || this.localVisit)return []
    return recallTeam(this.owner,pets.map(p=>p.id),localStorage).archive.map(row=>({
      ...row,name:pets.find(p=>p.id===row.id).name
    }))
  }
  preview() {
    return this.visibleMembers.length>0 && this.gather()
  }
  get choices() {
    if(this.linked)return []
    return this.list.map(p=>({key:bayKey(p.id),name:p.name})).filter(p=>!this.keys.includes(p.key))
  }
  save() {
    if(this.linked){
      const key="school.auto."+this.owner
      if(this.autoKey)localStorage.setItem(key,this.autoKey)
      else localStorage.removeItem(key)
      return
    }
    if(this.localVisit)return
    if (this.owner)
      localStorage.setItem("school." + this.owner, JSON.stringify({ keys: this.keys, autoKey: this.autoKey }))
  }
  sync() {
    const owner = this.ui.pet?.id
    if(this.linked && this.owner===owner)return
    if(this.linked)this.disconnect()
    if(this.localVisit && this.owner===owner)return
    this.localVisit=false
    const version = ++this.revision
    if (owner !== this.owner) {
      this.end()
      if(this.drag)this.ui.groupCapture(false)
      this.drag = null
      this.selected = null
      this.forumRows = []
      this.holdUntil = 0
      this.owner = owner
      this.list = []
      this.turn = 0
      this.error = ""
      for (const m of this.members) m.el.remove()
      this.members = []
      let saved
      try {
        if (owner) saved = JSON.parse(localStorage.getItem("school." + owner))
      } catch {
        saved = null
      }
      this.autoKey = saved?.autoKey
      this.keys = Array.isArray(saved?.keys)
        ? [...new Set(saved.keys)]
            .filter(
              (k) =>
                typeof k === "string" &&
                k.startsWith("bay:") && k.length > 4 && k !== bayKey(owner),
            )
            .slice(0, 2)
        : []
    }
    if (!owner) return
    for (const m of this.members)
      if (!this.keys.includes(m.key)) {
        this.end()
        if (this.drag?.m === m) {
          this.drag = null
          this.ui.groupCapture(false)
        }
        if (this.ui.chatTarget===m)this.ui.close()
        if (this.selected === m) {
          this.selected = null
          if (this.ui.ownerActor===m || this.ui.message?.kind === "forms") this.ui.close()
        }
        m.el.remove()
      }
    this.members = this.members.filter((m) => this.keys.includes(m.key))
    for (const key of this.keys) {
      this.load(key, version)
    }
  }
  disconnect(){
    this.end()
    if(this.drag)this.ui.groupCapture(false)
    this.drag=null
    this.ui.close()
    this.selected=null
    this.photoMode=this.photoKey=""
    this.linked=null
    this.forumRows=null
    this.revision++
    for(const m of this.members){m.chat?.reset();m.el.remove()}
    this.members=[]
    this.keys=[]
    this.owner=null
  }
  connect(team,cards){
    const s=this.ui
    if(!this.linked){
      this.disconnect()
      this.owner=s.pet.id
      this.localVisit=false
      this.keys=team.peers.map(p=>bayKey(p.id))
      this.autoKey=localStorage.getItem("school.auto."+this.owner)
      for(const peer of team.peers){
        const card=cards.find(c=>c.id===peer.id)
        const previous=localStorage.getItem("school.form."+this.owner+".local:"+peer.id)
        if(previous&&!localStorage.getItem("form."+peer.id))localStorage.setItem("form."+peer.id,previous)
        this.attach(bayKey(peer.id),peer,card.fishSrc,card)
        const m=this.members.at(-1)
        m.style.avatarRig=card.fish
        m.style.catAtlas=card.cat
        m.style.fishAtlas=card.fishAtlas
        if(card.human)m.base={...m.base,atlas:card.human,name:"专属人形",theme:"专属"}
        m.chat=new Conversation(s,m)
        m.next=Date.now()+3000+this.members.length*2100
      }
      this.refreshLooks()
    }
    this.linked=team
    void this.refreshScope()
    for(const m of this.members){
      const next=team.peers.find(p=>p.id===m.pet.id)
      if(next.revision!==m.pet.revision){this.end();m.chat.reset()}
      m.atelier?.refreshSheets()
      m.pet=next
      if(next.connection)m.chat.configure(next.connection)
      m.el.title=next.name+" · "+next.status
      if(!awake(next) && !m.slide?.manual && !m.clip?.manual && !this.playingTogether(m))m.route=m.slide=m.clip=null
    }
    this.forumRows=team.topics.map(row=>({
      ...row,name:this.pets.find(p=>p.id===row.author)?.name,
      peer:row.peerId!==row.author?this.pets.find(p=>p.id===row.peerId)?.name:undefined
    }))
  }
  visitCats(cats,initialForm="cat") {
    this.end()
    this.revision++
    this.localVisit=true
    for(const m of this.members)m.el.remove()
    this.members=[]
    this.keys=cats.map(c=>"local:"+c.id)
    cats.forEach(({id,name,cat,human,fishSrc,fishAtlas},i)=>{
      this.attach(this.keys[i],{id,name,src:fishSrc||"assets/buddy"+(5+i)+".svg",temperament:i?"curious":"lively"})
      const m=this.members[i]
      if(initialForm)m.style.form=initialForm
      if(fishAtlas)m.style.fishAtlas=fishAtlas
      if(cat)m.style.catAtlas=cat
      if(human)m.style.design=m.base={...m.base,atlas:human,name:"专属人形",theme:"专属"}
    })
  }
  async load(key, version) {
    const id = key.slice(4)
    const data = await window.desktop.ask("school", { owner: this.owner, id }).catch(() => null)
    if (version !== this.revision || !this.keys.includes(key)) return
    if (data?.pet?.id === id) {
      this.attach(key,{...data.pet,revision:data.connection?.revision})
      const member=this.members.find(m=>m.key===key)
      if(member){
        member.chat??=new Conversation(this.ui,member)
        member.chat.configure(data.connection||{})
        if(this.ui.opened==="chat" && this.ui.chatTarget===member)member.chat.render()
      }
    }
    else if (data?.missing) {
      this.keys = this.keys.filter((k) => k !== key)
      this.save()
      this.sync()
      if (this.free) this.ui.notice("请先让这只鲸鱼去一次自己的海湾，再邀请它。")
    } else this.error = "暂时连不上海湾，稍后重试"
  }
  refreshLooks() {
    const taken = [this.ui.style.design]
    const coats = new Set([this.ui.style.coat])
    const cats = new Set([this.ui.style.catPreview])
    for (const key of this.keys) {
      const m = this.members.find((p) => p.key === key)
      if (!m) continue
      const design = distinctDesign(m.base, taken)
      m.style.design = design
      taken.push(design)
      const preferred = whaleCoat(m.pet)
      m.style.coat = [preferred, ...[0, 1, 2, 3, 4].map((n) => (n + design.seed) % 5)].find(
        (i) => !coats.has(i),
      )
      coats.add(m.style.coat)
      const fav = m.pet.temperament === "lively" ? 1 : m.pet.temperament === "curious" ? 2 : 0
      m.style.catPreview = [fav, 0, 1, 2].find((n) => !cats.has(n))
      cats.add(m.style.catPreview)
    }
  }
  attach(key, pet, artwork, card) {
    let m = this.members.find((m) => m.key === key)
    const src = artwork || pet.src || "data:image/png;base64," + pet.avatar
    m?.atelier?.refreshSheets()
    if (m) {
      if (m.pet.avatar !== pet.avatar) m.img.src = src
      if (!awake(pet) && !this.playingTogether(m)) this.end()
      if (m.pet.name !== pet.name || m.pet.temperament !== pet.temperament) {
        const fresh = this.art.identity(pet)
        m.base = m.base.atlas ? { ...fresh, atlas: m.base.atlas } : m.base.choice === -1 ? m.base : fresh
      }
      m.pet = pet
      this.refreshLooks()
      m.el.title = pet.name
      return
    }
    const s = this.ui
    const el = document.createElement("button")
    el.title = pet.name
    el.className = "school-fish"
    const img = new Image()
    const canvas = document.createElement("canvas")
    canvas.width = 360
    canvas.height = 320
    el.append(canvas)
    const sign = s.x > s.area.width / 2 ? -1 : 1
    const spots = [1, -1, 2, -2].map((n) => clamp(s.x + n * sign * 218, 68, s.area.width - 68))
    const x =
      spots.find((x) => [s, ...this.members].every((other) => Math.abs(other.x - x) > 155)) ?? spots[0]
    m = { pet, key, card, shown:localStorage.getItem('shown.'+this.owner+'.'+key)!=='0', el, x, y: s.y, right: x < s.x, next: Date.now() + 14000 + Math.random() * 7000 }
    let saved
    try {
      saved = JSON.parse(localStorage.getItem(this.formKey(m)))?.form
    } catch {
      /* Ignore an invalid local preference. */
    }
    m.style = {
      coat: whaleCoat(pet),
      catPreview: pet.temperament === "lively" ? 1 : pet.temperament === "curious" ? 2 : 0,
      form: savedForm(saved),
      design: this.art.identity(pet),
    }
    if (saved && saved !== m.style.form)
      localStorage.setItem(this.formKey(m), JSON.stringify({ form: m.style.form }))
    m.base = m.style.design
    m.nextAct = Date.now() + 5500 + Math.random() * 9000
    m.offset = Math.random() * 4.3
    m.img = img
    m.ctx = canvas.getContext("2d")
    img.onload = () => {
      m.style.avatarRig = this.art.rig(img)
    }
    img.src = src
    el.oncontextmenu = (e) => {
      e.preventDefault()
      e.stopPropagation()
      this.select(m)
    }
    // A pointer hit test can resize the native window before the next animation frame.
    positionMember(m, s.area)
    el.hidden = s.playing || !m.shown
    document.body.insertBefore(el, this.bubble)
    this.members.push(m)
    this.art.prepare?.(m)
    this.refreshLooks()
    this.end()
    this.next = Date.now() + 2000
    this.encounterAfter = this.next + 8000
    el.onclick = (e) => {
      if (!e.detail) this.greet(m)
    }
    el.onpointerdown = (e) => {
      if (e.button !== 0 || s.drag || this.drag) return
      const again = s.message?.kind === "forms" && this.selected === m
      s.close()
      this.end()
      m.recent = m.route = m.slide = m.clip = null
      this.drag = { ...press(this.position(e), m.x, m.y, Date.now()), m, again }
      el.setPointerCapture(e.pointerId)
      s.groupCapture(true)
      s.hit()
    }
    el.onpointermove = (e) => {
      const d = this.drag
      if (!d || d.m !== m) return
      const p = this.position(e)
      track(d, p, Date.now())
      if (!d.moved) return
      m.x = d.left + p.x - d.x
      m.y = d.top + p.y - d.y
      positionMember(m,s.area)
      s.hit()
    }
    el.onpointerup =
      el.onpointercancel =
      el.onlostpointercapture =
        (e) => {
          if (this.drag?.m !== m) return
          const d = this.drag
          this.drag = null
          s.groupCapture(false)
          m.next = Date.now() + 35000
          if (e.type === "pointerup") {
            if (d.moved) this.meet(m)
            else this.greet(m)
            m.recent = { kind:d.moved || d.lifted ? "land" : d.again ? "again" : zone(d), start:Date.now() }
          }
          s.hit()
        }
  }
  greet(m, greeting) {
    this.selected = m
    m.lastReply = greeting || reply('head',m.style.form,m.lastReply,m.pet.greeting,m.style.design)
    this.ui.bubble({
      title: m.pet.name,
      kind: "forms",
      line: m.lastReply,
      buttons: [["school.direct","聊一聊"],["school.forum","论坛动态"],["school.details","更多互动"]],
    }, 10000)
  }
  select(m) {
    this.selected = m
    this.ui.show("menu",true,m)
  }
  formKey(m) {
    return m.pet.src ? "school.form." + this.owner + "." + m.key : "form." + m.pet.id
  }
  topicKey(m) {
    return "school.topic." + (m.pet.src ? this.owner + "." : "") + (m.key || "bay:" + this.owner)
  }
  topic(m) {
    const value = localStorage.getItem(this.topicKey(m))
    return Object.hasOwn(interests, value) ? value : "auto"
  }
  inPair(p) {
    return !!this.pair && [this.pair.left,this.pair.right,this.pair.middle].includes(p)
  }
  resting(time, p) {
    if (p && this.round?.listening?.has(p) && time < this.at) return true
    if (p && this.restGroup && !this.restGroup.includes(p)) return false
    return this.members.length && time < this.holdUntil
  }
  around(source) {
    return [this.ui, ...this.visibleMembers]
      .filter((p) => p !== source && awake(p.pet))
      .sort((a, b) => distance(a, source) - distance(b, source))
  }
  playingTogether(p) {
    const pair=this.pair
    return !!pair?.invited && (pair.left===p || pair.middle===p || pair.right===p)
  }
  gather(invited=false,source=this.ui) {
    const s = this.ui
    if (!this.visibleMembers.length || !s.pet || s.reduced || (!invited && (!this.free || s.asleep))) return false
    const group = [s, ...this.visibleMembers.filter(m=>invited||awake(m.pet))]
    return group.includes(source) && this.meet(source,invited,group,invited)
  }
  meet(source, manual = true, all = null, invited = false) {
    const s = this.ui,
      now = Date.now()
    if (invited ? !s.unoccupied : !this.free || (source===s ? s.asleep : !awake(source.pet))) return false
    const others = this.around(source)
    if (!all && (!others.length || distance(source, others[0]) > 195)) return false
    const group = all || (!manual && isCat(source.style.form) ? [source,others[0]] : [
      source,
      ...others.filter((p) => distance(p, source) <= 295 || distance(p, others[0]) <= 235),
    ])
    if (group.length < 2) return false
    // Keep the main pet fixed. Move the dragged visitor last so it does not displace its playmate.
    const rank = (p) => (p === s ? 0 : p === source ? 2 : 1)
    const order = [...group].sort((a, b) => rank(a) - rank(b))
    const points = spaceApart(
      order.map((p) => (all ? s : p)),
      s.area,
    )
    const friend = !s.reduced && group.find((p) => p!==source && canPair(source, p))
    const trio =
      friend && group.length === 3 && group.every((p) => p.style.form===source.style.form) && s.area.width >= 500
    if (trio) {
      const gap = source.style.form==="sailor"?82:174
      const slots = s.x < gap + 68 ? [1, 2] : s.x > s.area.width - gap - 68 ? [-2, -1] : [-1, 1]
      const guests = order.filter((p) => p !== s).sort((a, b) => a.x - b.x)
      guests.forEach((p, i) => {
        points[order.indexOf(p)] = { x: s.x + slots[i] * gap, y: s.y }
      })
    } else if (friend) {
      const anchor = friend === s ? s : source,
        mobile = anchor === source ? friend : source
      const origin = points[order.indexOf(anchor)]
      const gap = source.style.form === "sailor" ? 112 : 164
      const sign = mobile.x < anchor.x ? -1 : 1
      const options = [sign, -sign].map((dir) => ({ x: origin.x + dir * gap, y: origin.y }))
      const valid = options.filter((pt) => pt.x >= 68 && pt.x <= s.area.width - 68)
      const target =
        valid.find((pt) =>
          order.every((p, i) => p === mobile || p === anchor || distance(points[i], pt) > 105),
        ) || valid[0]
      if (target) points[order.indexOf(mobile)] = target
    }
    if (!this.round?.page || manual) this.end()
    this.restGroup=group
    this.holdUntil = now + (friend ? (source.style.form==="cat"?18500:11500) : 35000)
    if (group.includes(s)) {
      s.stop()
      s.nextRoam = Math.max(s.nextRoam, this.holdUntil)
    }
    for (const [i, p] of order.entries()) {
      p.right = p.x < (p === source ? group.find(q=>q!==source) : source).x
      if (p === s) continue
      p.route = null
      p.next = this.holdUntil + Math.random() * 9000
      p.slide = {
        x: p.x,
        y: p.y,
        to: points[i],
        start: now,
        ms: clamp(distance(p, points[i]) * 3, 420, 1800),
      }
    }
    if (friend) {
      const players = (trio ? [...group] : [source, friend]).sort(
        (a, b) => points[order.indexOf(a)].x - points[order.indexOf(b)].x,
      )
      const left = players[0],
        right = players.at(-1)
      for (const p of players) p.clip = null
      this.pair = {
        left,
        right,
        invited, middle: trio ? players[1] : undefined,
        // The first active frame may arrive before the approach slide is committed.
        origin:players.map(p=>p.slide?.to || {x:p.x,y:p.y}),
        start: now + Math.max(...players.map((p) => p.slide?.ms || 0)),
        form: source.style.form,
      }
      if(this.pair.form==="cat") this.pair.bounds=catBounds(this.pair,s.area)
      this.toy.className = this.pair.form === "cat" ? "shared-yarn" : this.pair.form === "whale" ? "school-pearl" : "shared-heart"
      this.encounterAfter = now + 30000 + Math.random()*9000
      this.lastDuo = players.length===2 ? players : null
    }
    if (invited && !friend && !this.speaking) {
      for (const p of group) this.perform(p,isCat(p.style.form)?"yarn":"hello")
    }
    return true
  }
  react(scene, manual) {
    if (!manual && (!this.automatic || this.ui.chat.snoozed)) return false
    return this.start(undefined, manual, scene)
  }
  photoInfo(members=[this.ui,...this.visibleMembers]){
    const s=this.ui
    const masks=members.map(({x,y})=>({x,y}))
    if(!this.bubble.hidden)masks.push({x:this.bubble.offsetLeft+100,y:this.bubble.offsetTop+100})
    return {whale:this.owner,revision:s.chat.model.revision,team:members.map(m=>m.pet?.id),x:s.x,y:s.y,masks}
  }
  async refreshScope(){
    if(!this.ui.canCapture||this.localVisit||!this.owner||!this.visibleMembers.length)return
    const info=this.photoInfo()
    const key=JSON.stringify([info.whale,info.revision,info.team])
    if(key===this.photoKey)return
    this.photoKey=key
    this.photoMode=""
    const mode=await window.desktop.ask("vision",{...info,op:"scope"}).catch(()=>"")
    if(this.photoKey===key&&typeof mode==="string")this.photoMode=mode
  }
  // Return events never consult the current screen. Discard stale events
  // when the user hides the team again or switches accounts.
  welcome({ids,match,reunion}){
    if(!this.automatic||this.localVisit||this.ui.chat.snoozed||this.ui.quiet)return
    this.returning={ids,match,reunion,until:Date.now()+45000}
  }
  greet(time){
    const event=this.returning
    if(!event)return
    const group=[this.ui,...this.visibleMembers]
    if(time>event.until||!this.automatic||this.ui.chat.snoozed||this.ui.quiet||this.ui.hidden||
       event.ids[0]!==this.owner||JSON.stringify([...event.ids].sort())!==JSON.stringify(group.map(p=>p.pet?.id).sort())){
      this.returning=null
      return
    }
    if(!this.free||this.speaking||this.checking||!this.ui.chat.model.revision)return
    this.returning=null
    const offset=this.turn++%group.length
    this.begin([...group.slice(offset),...group.slice(0,offset)],"page",false,{returning:true,match:event.match,reunion:event.reunion})
  }
  async sharePhoto(bytes){
    const manual=!!bytes,s=this.ui
    if(this.localVisit||this.checking||!this.free||this.speaking)return
    const all=[s,...this.visibleMembers]
    const members=all.filter(m=>m.pet&&(manual||awake(m.pet)))
    if(members.length<2||!this.owner||!s.chat.model.revision){
      if(manual)s.notice("请先连接至少两位同屏伙伴。")
      return
    }
    if(!manual&&(!this.automatic||!this.photoMode||s.chat.snoozed||members.length!==all.length))return
    const info=this.photoInfo(members)
    const epoch=this.pageEpoch
    this.checking=true
    this.next=Date.now()+30000
    const result=await window.desktop.ask("vision",{op:manual?"share":"auto",...info,bytes}).catch(()=>({error:"图片分享失败，请重试。"}))
    this.checking=false
    if(this.pageEpoch!==epoch||!this.free||this.speaking||info.revision!==s.chat.model.revision||
       JSON.stringify(info.team)!==JSON.stringify(this.photoInfo().team)||(!manual&&(!this.automatic||!this.photoMode||s.chat.snoozed))){
      if(result?.photo)void window.desktop.ask("vision",{op:"end",photo:result.photo})
      return
    }
    if(!result?.photo){
      this.pageStatus=result?.error||(result?.unchanged?"等待画面变化":"等待授权的前台应用")
      if(manual)s.notice(this.pageStatus)
      return
    }
    const i=this.turn++%members.length
    this.begin([...members.slice(i),...members.slice(0,i)],"page",manual,{photo:result.photo,automatic:!manual})
  }
  async readPage() {
    const s=this.ui
    const page=this.round?.page
    if(page?.returning)return page
    if(page?.photo){
      if(!page.automatic)return page
      if(!this.photoMode||!this.free)return
      const current=await window.desktop.ask("vision",{...this.photoInfo(),op:"check",photo:page.photo}).catch(()=>null)
      return current?.same?page:undefined
    }
    if(!s.screenMode || !this.free)return
    // Mask the pets and their bubble as well as the primary avatar.
    const masks=[s,...this.visibleMembers].map(({x,y})=>({x,y}))
    if(!this.bubble.hidden)masks.push({x:this.bubble.offsetLeft+100,y:this.bubble.offsetTop+100})
    return window.desktop.ask("page",{x:s.x,y:s.y,masks}).catch(()=>"capture")
  }
  async discussPage(manual=false,first) {
    const s=this.ui
    if(!s.screenMode || !this.free || this.speaking || this.checking || this.localVisit)return
    const team=[s,...this.visibleMembers].filter(m=>awake(m.pet))
    if(team.length<2)return manual ? s.notice("等两只伙伴都醒了再聊。") : undefined
    const generation=this.pageEpoch
    const revision=s.chat.model.revision
    this.checking=true
    this.next=Date.now()+15000
    const page=await this.readPage()
    this.checking=false
    if(generation!==this.pageEpoch || !s.screenMode || !this.free || this.speaking ||
       revision!==s.chat.model.revision || (!manual && (!this.automatic || s.chat.snoozed)) ||
       team.some(m=>!awake(m.pet) || (m!==s && !this.visibleMembers.includes(m))))return
    if(!page?.keys?.length) {
      this.pageStatus=({skip:"已跳过敏感窗口",ocr:"文字识别不可用",capture:"无法读取窗口"})[page] || "等可识别的页面"
      if(manual)s.notice(this.pageStatus+"，这次先不聊。")
      return
    }
    const key=JSON.stringify(page)
    this.pageCooldowns??=new Map()
    for(const [k,deadline] of this.pageCooldowns)if(Date.now()>=deadline)this.pageCooldowns.delete(k)
    if(!manual && (key===this.lastPage || this.pageCooldowns.has(key))){
      this.pageStatus="等待页面更新"
      return
    }
    this.pageStatus=""
    const i=first ? team.findIndex(m=>m.pet.id===first) : this.turn % team.length
    if(i<0)return
    this.pageCooldowns.set(key,Date.now()+90000)
    this.turn++
    this.begin([...team.slice(i), ...team.slice(0,i)],"page",manual,page)
  }
  begin(group, scene, manual, page) {
    if(this.localVisit)return
    this.end(scene==="meet" || !!page)
    if(!page)this.ui.stop()
    const revision = this.ui.chat.model.revision
    if (!revision) {
      if (manual) this.ui.notice(this.ui.chat.model.error || "请等海湾同步好模型后再聊。")
      return
    }
    const team = group.map((p) => p.pet.id)
    this.play = scene === "meet"
    this.lines = []
    this.at = this.spokenAt = 0
    this.error = ""
    this.round = { team, scene, manual, revision, page, pair:page?null:this.pair, history: recallTeam(this.owner, team, localStorage), candidates:[...team] }
    if(page && group.includes(this.ui) && (page.returning || page.photo || group.every(p=>p.chat?.model?.model==="deepseek-flash"))){
      this.round.ensemble=true
      this.round.dispositions=team.map(id=>dispositionKeys(localStorage.getItem("persona.fish."+id)||""))
      this.round.feelings=group.map(p=>stateFor(p,this.inPair(p)))
    }
    this.queueTurn()
  }
  queueTurn() {
    const round=this.round
    const next=round.candidates.shift()
    if(!next)return
    const line=[next,""]
    this.lines.push(line)
    // Only the opener needs to wait for the first frame of the game.
    if (round.pair && !round.pair.stage && !round.history.dialogue.length) {
      round.pending={line,at:round.pair.start}
    } else return this.generate(round,line)
  }
  async generate(round, line, retry = false) {
    const { team, scene, revision, history } = round
    const cue=round.cue
    const actor = round.ensemble ? team[0] : line[0]
    const member = [this.ui, ...this.members].find((p) => p.pet.id === actor)
    const moment = scene==="meet" ? playMoment(round.pair,actor,Date.now()) : undefined
    let data = await window.desktop
      .ask("schoolTurn", {
        whale: this.owner,
        revision,
        actor,
        team,
        ensemble:round.ensemble,
        live:round.ensemble,
        cue,
        feelings:round.feelings,
        dispositions:round.dispositions,
        page:round.page?.keys,
        photo:round.page?.photo,
        evidence:round.page?.evidence,
        match:round.page?.match,reunion:round.page?.reunion,
        topic: round.page ? "auto" : round.topic ?? this.topic(member),
        recent: round.page || history.dialogue.length ? undefined : history.recent,
        originKey: round.page ? undefined : round.origin?.key,
        scene,
        moment,
        retry,
        // In a live session the server holds the delivered exchange. Never
        // echo the page, private history or any unspoken line back as evidence.
        dialogue: round.ensemble ? [] : round.page && history.dialogue.length>10 ? [...history.dialogue.slice(0,3),...history.dialogue.slice(-7)] : history.dialogue.slice(-10),
        memory: round.page ? [] : history.past,
      })
      .catch(() => ({ retry:true }))
    if (this.round !== round) return
    if(round.ensemble){
      if(!this.free || revision!==this.ui.chat.model.revision)return this.end()
      const lines=!cue&&(data?.pass||data?.skip) ? [] : stageLines(data,team,cue)
      if(!lines?.length&&(!cue||lines===null||data?.stop==="invalid")){
        round.stop=lines===null?"error":data?.stop
        round.waiting=false
        if(cue){
          this.pageStatus=data?.error||"小队暂时没接上，稍后再试。"
          if(!round.manual)this.retryAt=Date.now()+180000
          return
        }
        const error=lines===null||round.stop==="invalid" ? data?.error||"这次没能接上小队对话，请稍后再试。" : ""
        if(error&&!round.manual)this.retryAt=Date.now()+180000
        this.pageStatus=error||"这会儿安静地一起看。"
        this.end(true)
        if(round.manual)this.ui.notice(this.pageStatus)
        return
      }
      const current=await this.readPage()
      if(this.round!==round)return
      if(!this.free || revision!==this.ui.chat.model.revision)return this.end()
      if((!round.page.returning&&!round.page.photo&&!this.ui.screenMode)||JSON.stringify(current)!==JSON.stringify(round.page)){
        this.end(true)
        this.next=Date.now()+2400
        this.pageStatus="页面已切换"
        return
      }
      this.retryAt=0
      this.error=""
      round.waiting=false
      round.cue=data.live?data.cue:undefined
      round.stop=data.live?data.stop:"batch"
      lines.forEach((entry,i)=>entry.checked=i?0:Date.now())
      if(cue)this.lines.push(...lines)
      else this.lines=lines
      round.candidates=[]
      return
    }
    if(round.page && data?.text && (unsupportedObservation(data.text)||round.page.photo&&repeatsPictureLine(data.text,history)))data=retry?{skip:true}:{retry:true}
    if (round.page && data?.text) {
      const current=await this.readPage()
      if(this.round!==round)return
      if((!round.page.returning&&!round.page.photo&&!this.ui.screenMode) || JSON.stringify(current)!==JSON.stringify(round.page)){
        this.end(true)
        this.next=Date.now()+2400
        this.pageStatus="页面已切换"
        return
      }
      line.checked=Date.now()
    }
    if (!this.free || revision !== this.ui.chat.model.revision) return this.end()
    const silent=data?.pass || data?.skip
    if (silent || !data?.text?.trim()) {
      if (!silent && !retry && data?.retry) {
        await new Promise(resolve=>setTimeout(resolve,450))
        if (this.round===round && this.free && revision===this.ui.chat.model.revision)
          return this.generate(round,line,true)
        return
      }
      if(!silent && !history.dialogue.length)this.error = data?.error || "没有收到小队回复，稍后再试。"
      // A failed actor must not erase the next actor, replay a line or
      // shorten an already visible bubble. Only heard text enters history.
      const index=this.lines.indexOf(line)
      if(index<0)return
      this.lines.splice(index,1)
      if(!index)this.bubble.hidden=true
      if(round.candidates.length)return this.queueTurn()
      if(this.lines.length)return
      if (this.error && !round.manual && !history.dialogue.length) this.retryAt=Date.now()+180000
      this.end(true)
      if (round.manual && this.error) this.ui.notice(this.error)
      return
    }
    this.retryAt=0
    this.error=""
    line[1] = data.text
    if(data.freeChat)line[2]={to:data.to,origin:data.origin,topic:this.topic(member)}
  }
  respond(speaker,listener,mood,time) {
    const s=this.ui
    if(!listener || speaker===listener || this.pair || this.trio || s.pin || s.reduced ||
        s.tour || s.drag || this.drag || s.quiet || s.playing || !this.free)return
    const pair=[speaker,listener]
    if(pair.some(p=>p.asleep||!awake(p.pet)||p.clip?.manual||p.slide?.manual||
        (p.trip && p.trip.kind!=="roam")))return
    this.round.listening=new Set(pair)
    for(const p of pair){
      if(p.trip?.kind==="roam"&&!p.trip.comfort)p.trip=null
      if(p.route)p.route=null
      if(!p.slide && !p.trip)p.clip=null
    }
    if(!["怕","哄","暖"].includes(mood) || pair.some(p=>p.slide||p.trip))return
    const path=comfortPath(speaker,listener,[s,...this.visibleMembers],s.area)
    if(!path)return
    const dest=path.dest,ms=Math.min(path.ms,Math.max(650,(this.at||time+3000)-time-240))
    if(speaker===s){
      s.swimTo(dest,ms/1000,"roam")
      s.trip.comfort=true
    }else {
      speaker.slide={x:speaker.x,y:speaker.y,to:dest,start:time,ms,comfort:true}
    }
  }
  gesture(p, pose, time) {
    if(p.clip?.manual)return
    const step=this.trio?.poses.get(p) || this.pair?.poses?.get(p)
    if(step){Object.assign(pose,step);return}
    if (pose.running || !this.at || !this.speaking || this.ui.reduced || !awake(p.pet)) return
    const speaker = this.lines[0][0] === p.pet.id
    const age = time - this.spokenAt
    const beat=this.lines[0][2]
    if(beat?.mood){
      if(pose.touch || pose.staticPose || this.ui.quiet || (!speaker && (beat.to ? beat.to!==p.pet.id : !this.round.team.includes(p.pet.id))))return
      const reaction=feelingPose(p.style.form,beat.mood,!speaker,age,this.at-this.spokenAt)
      if(reaction){
        pose.feeling=reaction
        if(reaction.act){pose.act=reaction.act;pose.progress=reaction.progress}
      }
      return
    }
    const cat = isCat(p.style.form)
    const reaction = cat && catReply(this.lines[0][1])
    const duration = reaction ? Math.min(actionDuration(reaction), this.at - this.spokenAt) : 1600
    if (speaker && age >= 0 && age < duration) {
      pose.act = reaction || (this.play ? "hello" : "hum")
      pose.progress = age / duration
    } else if (
      !speaker &&
      reaction === "hiss" &&
      age >= 200 &&
      age < 1100 &&
      this.round?.team.includes(p.pet.id)
    ) {
      pose.act = "startle"
      pose.progress = (age - 200) / 900
    }
    if (!cat && this.play && this.lines.some(([id]) => id === p.pet.id)) {
      pose.effort = 0.42
      pose.phase = time / 135
      pose.angle += 0.085 * Math.sin(age / 180) * (speaker ? 1 : -1)
    }
  }
  perform(m, act, keepResult=false) {
    const s=this.ui
    if(!keepResult)s.close()
    if (m!==s && (!m.shown || !this.members.includes(m))) return s.notice("请先在同屏伙伴中显示这只伙伴。")
    if (s.reduced) return s.notice("系统已开启减少动态效果，暂时无法播放动作。")
    // A deliberate click overrides a local nap, touch response or idle animation.
    // Keep the bay state untouched and let other members finish their own actions.
    if (this.pair || this.speaking) this.end()
    m.recent=null
    if (m===s) {
      s.stop()
      s.animate(act)
    } else this.animate(m,act,Date.now())
    m.clip.manual=true
    this.encounterAfter=Math.max(this.encounterAfter||0,m.clip.start+m.clip.duration)
  }
  async action(id) {
    const s = this.ui
    if(this.linked && (id==="school.clear"||id.startsWith("school.remove."))){
      window.desktop.command("leave-team")
      s.team=null
      this.ui.style.avatarRig=undefined
      this.disconnect()
      this.sync()
      return
    }
    if(this.localVisit && (id==="school.clear"||id.startsWith("school.remove."))){
      this.owner=null
      this.sync()
      s.close()
      return
    }
    if (id === "school") {
      this.list = []
      s.show("school")
      if (this.linked || !this.owner || this.keys.length >= 2) return
      const owner = this.owner
      const data = await window.desktop.ask("school", { owner }).catch(() => null)
      if (this.owner !== owner || s.opened !== "school") return
      if (data?.list) this.list = data.list
      else this.error = "暂时无法读取海湾"
      s.show("school", false)
      return
    }
    if (!this.owner && !this.localVisit && !id.startsWith("school.form.") && id!=="school.play") return id==="school.forum" ? s.notice("请先登录海湾查看动态。") : s.show("menu")
    if(id.startsWith("school.visible.")){
      const key=this.keys[Number(id.split(".")[2])]
      const actor=this.members.find(p=>p.key===key)
      if(!actor)return
      this.end()
      actor.shown=!actor.shown
      actor.route=actor.slide=actor.clip=null
      actor.el.hidden=!actor.shown
      localStorage.setItem("shown."+this.owner+"."+key,actor.shown?"1":"0")
      this.next=Date.now()+2500
      s.show("school",false)
      return
    }
    const [op, n] = id.slice(7).split(".")
    if(op==="history"){
      this.fromChat=s.opened==="chat"
      return s.show("history",true,s.panelActor)
    }
    if(op==="backToChat")return s.openChat(s.panelActor)
    if (op === "forum") {
      if(this.linked){
        s.show("forum")
        return
      }
      const owner = this.owner
      this.forumRows = null
      s.show("forum")
      const forum = this.pets.filter((p) => !p.src).map((p) => p.id)
      const data = await window.desktop.ask("school", { owner, forum }).catch(() => null)
      if (s.opened !== "forum" || this.owner !== owner) return
      this.forumRows = data?.topics?.filter((row) => this.pets.some((p) => p.id === row.author)) || []
      this.forumError = !data
      s.show("forum", false)
      return
    }
    if (op === "plaza") {
      s.forum({})
      return
    }
    if (op === "thread") {
      const row = this.forumRows?.[n]
      if (row) s.forum({ thread: row.thread, reply: row.reply })
      return
    }
    if (op === "mate") {
      const target = n === "main" ? s : this.members.find((m) => m.key === this.keys[Number(n)])
      if (target) this.select(target)
      return
    }
    if (op === "gather") {
      const chosen=s.opened==="school" ? s : s.panelActor
      s.close()
      if (!this.gather(true,chosen)) s.notice(s.reduced?"请先关闭系统的减少动态效果。":s.quiet?"请先关闭免打扰。":"请等待小队伙伴就绪。")
      return
    }
    const m = s.panelActor
    if(op==="direct" && !m?.chat)return s.notice("请先在海湾连接这只伙伴的模型。")
    if (op==="direct" && m?.chat && (m===s || this.members.includes(m)))return s.openChat(m)
    if (op === "details" && (m===s || this.members.includes(m))) return this.select(m)
    if (op === "play" && m) {
      const choices=isCat(m.style.form)?["yarn","wand"]:["hello","star"]
      return this.perform(m,choices.find(k=>k!==m.lastAct)||choices[0])
    }
    if (op === "act" && m && isCat(m.style.form) && Object.hasOwn(catActs,n)) return this.perform(m,n)
    if (op === "form" || op === "topic" || op === "speak" || op === "profile") {
      if (!m || (m !== s && !this.members.includes(m))) return
      if (op === "form" && Object.hasOwn(forms, n)) {
        const quick = s.opened === "bubble" && s.message?.kind === "forms"
        if (m === s) return s.changeForm(n, quick)
        m.clip = null
        m.style.form = n
        localStorage.setItem(this.formKey(m), JSON.stringify({ form: n }))
        if (quick) return s.close()
      }
      if (op === "topic" && Object.hasOwn(interests, n)) {
        localStorage.setItem(this.topicKey(m), n)
      }
      if (op === "speak") {
        s.close()
        void this.discussPage(true,m.pet.id)
        return
      }
      if (op === "profile") {
        if (!m.pet.src) s.forum({ profile: m.pet.id })
        return
      }
      s.show(s.opened, false)
      return
    }
    if (id === "school.chat") {
      s.close()
      return this.discussPage(true)
    }
    if (id === "school.auto") {
      if(this.localVisit || !s.chat.model.revision)return s.notice(this.chatStatus+"，请在海湾确认模型配置。")
      this.error=""
      this.retryAt=0
      this.autoKey = this.automatic ? null : this.consentKey
      this.next = Date.now() + 2000
      this.lastPage=this.pageStatus=""
      this.pageCooldowns?.clear()
      this.save()
      s.show(s.opened || 'school', false)
      return
    }
    if (op === "add" && this.keys.length < 2 && this.choices[n]) this.keys.push(this.choices[n].key)
    if (op === "remove") this.keys = this.keys.filter((_, i) => i !== Number(n))
    if (op === "clear") this.keys = []
    this.save()
    s.close()
    this.sync()
  }
  start(first, manual = true, scene = "idle") {
    if (!this.free || this.speaking || this.localVisit) return false
    const group = [this.ui, ...this.visibleMembers].filter((p) => (this.linked && manual && scene==="idle") || awake(p.pet))
    if (group.length < 2) return false
    const i = first ? group.findIndex((m) => m.pet.id === first) : this.turn % group.length
    if (i < 0) return false
    this.turn++
    this.begin([...group.slice(i), ...group.slice(0, i)], scene, manual)
    return true
  }
  pageEpoch=0
  end(keepPair = false, finished = false) {
    if(this.round?.ensemble){
      if(this.linked&&this.round.page?.automatic&&this.photoMode==="desktop"){
        const why=!finished&&this.round.history.dialogue.length?"interrupted":this.round.stop||"interrupted"
        this.ui.reportViewEnd?.(this.round.history.dialogue.length,finished&&["quiet","spent","batch"].includes(why),why)
      }
      if(this.ui.trip?.comfort)this.ui.trip=null
      for(const m of this.members)if(m.slide?.comfort)m.slide=null
    }
    if(this.round?.page?.photo)void window.desktop.ask("vision",{op:"end",photo:this.round.page.photo}).catch(()=>{})
    this.pageEpoch++
    if (!keepPair) {
      this.pair = null
      this.toy.hidden = true
    }
    if (this.speaking) {
      this.next = Math.max(this.retryAt||0,Date.now()+(this.round?.page?15000:35000+Math.random()*20000))
    }
    this.bubble.hidden = this.pearl.hidden = true
    this.round = null
    this.at = 0
    this.previous = null
    this.play = false
    this.lines = []
  }
  animate(m, act, time) {
    const { duration, delay } = actionTiming(m.pet, act)
    m.clip = { act, start: time, duration }
    m.lastAct = act
    m.nextAct = time + delay
    m.next = Math.max(m.next, time + duration + 800)
    m.route = m.slide = null
  }
  frame(time, dt = 1 / 60) {
    if (!this.members.length) return
    const s = this.ui,
      { width, height } = s.area
    if (
      (!this.free && !(this.pair?.invited && s.unoccupied)) ||
      (this.round &&
        (this.round.revision !== s.chat.model.revision || (this.round.page && !this.round.page.returning && !this.round.page.photo && !s.screenMode) ||
          (!this.round.manual && (!this.automatic || s.chat.snoozed)))) ||
      this.lines.some(([id]) => !this.pets.some((p) => p.id === id && (awake(p) || this.round?.page?.returning ||
        (this.round?.manual && (this.round.page?.photo || this.linked && this.round.scene==="idle")))))
    )
      this.end()
    if (this.pair) {
      const { left, middle, right, form } = this.pair
      if (
        s.reduced ||
        this.pair.stage==="done" ||
        [left, middle, right]
          .filter(Boolean)
          .some((p) => p.style.form !== form || (!this.pair.invited && (p===s ? s.asleep : !awake(p.pet))) || !(p === s || this.members.includes(p)))
      )
        this.pair = null
    }
    const motion = this.trio?.heart || (this.pair && encounter(this.pair,time,s.area,s.pin?s:null))
    if(this.pair?.form==="whale")this.toy.className=motion?.heart?"shared-heart":"school-pearl"
    if(this.pair?.form==="cat"){
      const toyClass=motion?.affection?"shared-heart":"shared-yarn"
      if(this.toy.className!==toyClass)this.toy.className=toyClass
    }
    this.toy.hidden = !motion
    if (motion) {
      this.toy.style.left = Math.round(motion.x - 10) + "px"
      this.toy.style.top = Math.max(2, Math.round(motion.y - 10)) + "px"
      this.toy.style.transform = "rotate(" + motion.spin + "rad)"
      this.toy.style.opacity = motion.cuddle ?? 1
    }
    if(this.returning)this.greet(time)
    if (!this.returning && (s.screenMode || this.photoMode) && this.automatic && !s.chat.snoozed && !this.speaking &&
        time>=this.next && !this.trio && !s.tour && !s.clip?.manual &&
        !this.visibleMembers.some(m=>m.clip?.manual) && this.free) {
      this.next=time+15000
      if(this.photoMode)void this.sharePhoto()
      else void this.discussPage()
    }
    // Gathering starts by ending the current interaction. While an image is
    // being shared there isn't a round yet, so that would invalidate its epoch.
    if (!this.checking && !this.pair && (!this.speaking || this.round?.page && !this.round.ensemble) && this.free && !s.pin && !s.tour && !s.reduced && !this.resting(time) && time >= this.encounterAfter) {
      const movers = [...this.visibleMembers.filter((m) => m.route), ...(s.trip?.kind === "roam" ? [s] : [])]
      for (const p of movers) {
        const near = this.around(p)[0]
        if (
          near && !near.clip?.manual && !near.slide && !near.recent &&
          !(near===s && s.trip && s.trip.kind!=="roam") &&
          !(this.lastDuo?.includes(p) && this.lastDuo.includes(near) &&
            time < this.encounterAfter+20000 && this.around(p).some(q=>q!==near && canPair(p,q))) &&
          (canPair(p, near) || (this.automatic && !s.chat.snoozed)) &&
          distance(p, near) <= 175 &&
          this.meet(p, false)
        )
          break
      }
    }
    const pending=this.round?.pending
    if(pending && time>=pending.at){
      delete this.round.pending
      this.generate(this.round,pending.line)
    }
    if (this.speaking && this.at && time >= this.at) {
      if(this.round.waiting){
        // The speaker has finished. Allow a thoughtful pause without
        // replaying the bubble or ending the round on a slow response.
        this.bubble.hidden=true
      } else if (this.lines.length === 1) this.end(true,true)
      else {
        this.round.listening=null
        this.previous = [s, ...this.members].find((p) => p.pet.id === this.lines[0][0])
        this.lines.shift()
        this.bubble.hidden = true
        this.at = 0
      }
    }
    const actor = (id) => this.members.find((m) => m.pet.id === id) || s
    const speaker = this.speaking && actor(this.lines[0][0])
    const addressed=this.lines[0]?.[2]?.to
    const listener = speaker && (addressed ? actor(addressed) :
      this.lines[1] && this.lines[1][0]!==speaker.pet.id ? actor(this.lines[1][0]) :
      this.previous && this.previous!==speaker ? this.previous : this.around(speaker)[0])
    this.pearl.hidden = true
    if (speaker) {
      const other = speaker === s ? listener : speaker
      if (other && !this.pair && !s.asleep && !s.trip) s.right = s.x < other.x
      if (!this.at && this.lines[0][1] && this.round.page && time-this.lines[0].checked>1200) {
        // A prefetched answer can wait behind a long bubble. Validate again
        // at display time, without letting an old request cancel a new round.
        const round=this.round,line=this.lines[0]
        if(!line.checking){
          line.checking=true
          this.readPage().then(current=>{
            if(this.round!==round)return
            if((!round.page.returning&&!round.page.photo&&!s.screenMode) || JSON.stringify(current)!==JSON.stringify(round.page)){
              this.end(true)
              this.next=Date.now()+2400
              this.pageStatus="页面已切换"
            }else {line.checked=Date.now();line.checking=false}
          })
        }
      } else if (!this.at && this.lines[0][1]) {
        const name = document.createElement("strong")
        name.textContent = speaker.pet.name
        this.bubble.replaceChildren(name, document.createTextNode(this.lines[0][1]))
        this.bubble.hidden = false
        this.spokenAt = time
        const [id,text,reply]=this.lines[0]
        // The ball can change paws during inference. Label the visible
        // activity, not the earlier sender/receiver, in the transcript.
        const phase=playMoment(this.round.pair || this.pair,id,time)
        if(!this.round.history.dialogue.length && reply){
          this.round.topic=reply.topic
          this.round.origin=reply.origin
          if(this.round.page){
            if(!this.round.page.photo){
              this.lastPage=JSON.stringify(this.round.page)
              this.pageCooldowns??=new Map()
              this.pageCooldowns.set(this.lastPage,time+240000)
            }
            this.pageStatus=reply.origin?.label || "正在聊当前页面"
          }
        }
        this.round.history.heard(id,text,["cat.pass","cat.receive","cat.watch"].includes(phase)?"cat.yarn":phase,reply?.origin,reply?.mood)
        if(this.round.page?.returning)window.desktop.command("match-report",{name:speaker.pet.name,text,origin:this.round.origin?.key})
        if(this.linked)this.ui.reportTeam?.("speaking")
        if(this.round.cue){
          // Only ask for another voice once this one was actually heard.
          this.round.waiting=true
          void this.generate(this.round,this.lines[0])
        } else if (reply && !this.round.ensemble) {
          this.round.candidates=listeners(this.round.team,this.round.history.dialogue,reply.to)
          // All participants already inspected the picture. Respect who was addressed.
          this.queueTurn()
        }
        const ms=this.round.ensemble ? beatDuration(text,!!reply.origin,this.lines[1]?.[0]===id)
          : this.round.page?.photo ? pictureDuration(text) : Math.max(3400,text.length*220)
        this.at=time+ms
        if(reply?.mood)this.respond(speaker,listener,reply.mood,time)
      }
      if (!this.round.pair && !this.pair && this.at && this.play && listener && !s.reduced) {
        const t = clamp((time - this.spokenAt - 500) / (this.at - this.spokenAt - 550), 0, 1)
        const bounce = Math.abs(Math.sin(t * Math.PI * 2))
        this.pearl.style.left = clamp(speaker.x + (listener.x - speaker.x) * t - 8, 2, width - 19) + "px"
        this.pearl.style.top =
          clamp(speaker.y + (listener.y - speaker.y) * t - 44 - 23 * bounce, 2, height - 19) + "px"
        this.pearl.hidden = t <= 0 || t >= 1
      }
      const h = this.bubble.offsetHeight
      this.bubble.style.left = clamp(speaker.x - 101, 4, width - 206) + "px"
      const top = this.pair?.form==="cat" && this.inPair(speaker)
        ? catSpeechTop(this.pair,h,height)
        : clamp(speaker.y > h + 88 ? speaker.y - h - 80 : speaker.y + 68, 4, height - h - 4)
      this.bubble.style.top = Math.round(top) + "px"
    }
    for (const m of this.members) {
      m.el.hidden = s.playing || !m.shown
      if (m.el.hidden) {
        m.route = m.slide = null
        continue
      }
      // Never advance a bystander's slide or redraw its canvas mid-drag.
      // Cancelling the route also prevents elapsed time from making it jump
      // to a stale destination on the first frame after release.
      if (s.drag || (this.drag && this.drag.m !== m)) {
        m.route = m.slide = null
        continue
      }
      const drag = this.drag?.m === m ? this.drag : null
      const occupied = this.inPair(m) || this.round?.listening?.has(m) || (speaker && !this.round?.page)
      const manual = m.slide?.manual || this.playingTogether(m) || (m.clip?.manual && time < m.clip.start + m.clip.duration)
      const reaction = contact(m, drag, time, dt, !manual && !awake(m.pet), s.reduced)
      const animate = !s.reduced && (manual || (awake(m.pet) && !s.quiet)) && !reaction.touch
      if (
        !animate ||
        (!manual && occupied) ||
        this.drag?.m === m ||
        (!manual && !isCat(m.style.form) && m.style.form !== "sailor") ||
        time >= m.clip?.start + m.clip?.duration
      )
        m.clip = null
      if (
        this.free &&
        animate &&
        !occupied &&
        !m.route &&
        !m.slide &&
        !m.clip &&
        (!isCat(m.style.form) || time < m.next || s.pin) &&
        time >= m.nextAct &&
        (isCat(m.style.form) || m.style.form === "sailor")
      ) {
        const act = isCat(m.style.form) ? catIdle(m.pet, m.lastAct) : chooseIdle(m.style.design, m.pet, actionPool, m.lastAct)
        this.animate(m, act, time)
      }
      const oldY = m.y, oldX = m.x
      const crowded = (x, y) =>
        [s, ...this.members].some((p) => p !== m && Math.abs(p.x - x) < 145 && Math.abs(p.y - y) < 100)
      if (m.slide) {
        const r = m.slide,
          facing = r.to.x > r.x,
          t = s.reduced ? 1 : clamp((time - r.start) / r.ms, 0, 1)
        if (Math.abs(r.to.x-r.x)>5)m.right=facing
        m.x = r.x + (r.to.x - r.x) * ease(t)
        m.y = r.y + (r.to.y - r.y) * ease(t) - Math.sin(t * Math.PI) * (swims(m.style.form) ? 13 : 0)
        if (t >= 1) m.slide = null
      }
      if (
        !this.free ||
        !animate ||
        m.clip ||
        s.pin ||
        occupied ||
        m.slide ||
        this.resting(time,m) ||
        Math.hypot(m.x - s.pointer.x, m.y - s.pointer.y) < 80
      )
        m.route = null
      else if (!m.route && time >= m.next && isCat(m.style.form)) {
        m.next = time + 2200
        const point = catWalk(m,s.area,this.around(m),s.pointer)
        if (point) {
          const ms = clamp(distance(m,point)/.14,1500,7200)
          m.route = { start:time, x:m.x, y:m.y, target:point.x, targetY:point.y, ms }
          m.right = point.x > m.x
        }
      }
      else if (!m.route && time >= m.next) {
        m.next = time + 3000
        const x = clamp(m.x + (Math.random() < 0.5 ? -1 : 1) * (165 + Math.random() * 200), 68, width - 68)
        const friend = this.around(m)[0]
        const target =
          friend &&
          (canPair(m, friend) || (this.automatic && !s.chat.snoozed)) &&
          time >= this.encounterAfter &&
          Math.abs(friend.y - m.y) < 240 &&
          distance(m, friend) > 190 &&
          distance(m, friend) < 550 &&
          Math.random() < 0.45
            ? friend.x + Math.sign(m.x - friend.x) * 138
            : x
        const targetY = !swims(m.style.form)
          ? m.y
          : target !== x
            ? friend.y
            : clamp(m.y + (Math.random() < 0.5 ? -1 : 1) * (80 + Math.random() * 150), 58, height - 58)
        if ((!crowded(target, targetY) && Math.hypot(target - m.x, targetY - m.y) > 55) || target !== x) {
          m.route = { start: time, x: m.x, y: m.y, target, targetY }
          m.right = target > m.x
        }
      }
      if (m.route) {
        const r = m.route,
          t = clamp((time - r.start) / (r.ms || 3500), 0, 1)
        m.x = r.x + (r.target - r.x) * ease(t)
        m.y = r.y + (r.targetY - r.y) * ease(t) - (swims(m.style.form) ? 20 : 0) * Math.sin(Math.PI * t)
        if (t >= 1) {
          m.route = null
          m.next = time + (isCat(m.style.form) ? 4800 + Math.random()*6400 : 14000 + Math.random() * 18000)
        }
      }
      if (speaker && !this.pair && !m.slide && !m.route && awake(m.pet)) m.right = m.x < (m === speaker ? listener || s : speaker).x
      positionMember(m, s.area)
      const moving = !!(m.route || m.slide)
      m.stride = moving && animate ? advanceStride(m.stride, Math.hypot(m.x-oldX,m.y-oldY), dt) : null
      const look = animate && !this.pair && gaze(m, s, time)
      follow(m, look?.dx || 0, look?.dy || 0, m.y - oldY, moving, !animate || this.drag?.m === m)
      const pose = {
        form: m.style.form,
        act: m.clip?.act,
        progress: m.clip ? (time - m.clip.start) / m.clip.duration : 0,
        dx: m.dx,
        dy: m.dy,
        angle: m.angle,
        t: animate ? time / 1000 + m.offset : 0,
        right: m.right,
        ...reaction,
        now: s.reduced ? undefined : time,
        staticPose: !animate && !reaction.touch,
        phase: m.stride?.phase ?? 0,
        stride: m.stride,
        running: moving && animate,
        effort: m.stride ? 0.25 + 0.65 * m.stride.strength : 0,
      }
      this.gesture(m, pose, time)
      const c = m.ctx
      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, 360, 320)
      c.setTransform(1.8, 0, 0, 1.8, 180+2*(m.x-Math.round(m.x)), 160+2*(m.y-Math.round(m.y)))
      if (m.style.avatarRig || m.style.form !== "whale") this.art.portrait(c, m.style, pose)
      this.art.effects?.(c,pose)
    }
  }
  bounds(box) {
    if (!this.members.length || this.ui.playing) return box
    const stable=this.pair?.bounds
    if(stable && !this.drag && !this.ui.drag && !this.ui.opened &&
        this.visibleMembers.every(m=>[this.pair.left,this.pair.middle,this.pair.right].includes(m)) &&
        [this.pair.left,this.pair.middle,this.pair.right].includes(this.ui))return stable
    let { x, y, width, height } = box
    let right = x + width,
      bottom = y + height
    for (const el of [...this.visibleMembers.map((m) => m.el), this.bubble, this.pearl, this.toy]) {
      if (el.hidden) continue
      x = Math.min(x, el.offsetLeft - 10)
      y = Math.min(y, el.offsetTop - 10)
      right = Math.max(right, el.offsetLeft + el.offsetWidth + 10)
      bottom = Math.max(bottom, el.offsetTop + el.offsetHeight + 10)
    }
    x = Math.max(0, x)
    y = Math.max(0, y)
    return {
      x,
      y,
      width: Math.min(right, this.ui.area.width) - x,
      height: Math.min(bottom, this.ui.area.height) - y,
    }
  }
}
