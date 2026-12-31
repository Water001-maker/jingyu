import { clamp, ease } from "./games.mjs"

const guests = [
  { id: "guest5", name: "桃桃", temperament: "lively", src: "assets/buddy5.svg" },
  { id: "guest6", name: "小橘", temperament: "curious", src: "assets/buddy6.svg" },
]
const awake = (pet) => pet && pet.status !== "在家睡觉"
const bayKey = (id) => "bay:" + id

export function script(pets, first, turn, recent, stories) {
  const group = pets.filter(awake)
  if (group.length < 2) return []
  const i = first ? group.findIndex((p) => p.id === first) : turn % group.length
  if (i < 0) return []
  const a = group[i],
    b = group[(i + 1) % group.length],
    c = group[(i + 2) % group.length]
  function pick(key) {
    const ids = stories.flatMap(([kind], index) => (kind === key && !recent.includes(index) ? [index] : []))
    return ids[Math.floor(Math.random() * ids.length)]
  }
  const topic = a.returned ? "returned" : a.destination ? "travel" : a.temperament
  const index = pick(topic) ?? pick(a.temperament) ?? pick("any")
  recent.push(index)
  if (recent.length > 6) recent.shift()
  const [, question, answer, last] = stories[index]
  const facts = {
    name: Array.from(b.name).slice(0, 8).join(""),
    place: a.returned?.place || a.destination,
    item: a.returned?.item,
  }
  return [
    [a.id, question.replace(/\{(name|place|item)\}/g, (_, key) => facts[key])],
    [b.id, answer],
    [c.id, last],
  ]
}

export class School {
  members = []
  keys = []
  list = []
  recent = []
  lines = []
  revision = 0
  turn = 0
  automatic = true
  next = 0
  constructor(ui, position, stories) {
    this.stories = stories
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
  get choices() {
    return [
      ...guests.map((p) => ({ key: p.id, name: p.name + " · 本地访客" })),
      ...this.list.map((p) => ({ key: bayKey(p.id), name: p.name })),
    ].filter((p) => !this.keys.includes(p.key))
  }
  save() {
    if (this.owner)
      localStorage.setItem(
        "school." + this.owner,
        JSON.stringify({ keys: this.keys, automatic: this.automatic }),
      )
  }
  sync() {
    const owner = this.ui.pet?.id
    const version = ++this.revision
    if (owner !== this.owner) {
      this.end()
      this.drag = null
      this.owner = owner
      this.list = []
      this.turn = 0
      this.recent = []
      this.error = ""
      for (const m of this.members) m.el.remove()
      this.members = []
      let saved
      try {
        if (owner) saved = JSON.parse(localStorage.getItem("school." + owner))
      } catch {
        saved = null
      }
      this.automatic = saved?.automatic !== false
      this.keys = Array.isArray(saved?.keys)
        ? [...new Set(saved.keys)]
            .filter(
              (k) =>
                typeof k === "string" &&
                (guests.some((g) => g.id === k) ||
                  (k.startsWith("bay:") && k.length > 4 && k !== bayKey(owner))),
            )
            .slice(0, 2)
        : []
    }
    if (!owner) return
    for (const m of this.members)
      if (!this.keys.includes(m.key)) {
        this.end()
        if (this.drag?.m === m) this.drag = null
        m.el.remove()
      }
    this.members = this.members.filter((m) => this.keys.includes(m.key))
    for (const key of this.keys) {
      const guest = guests.find((g) => g.id === key)
      if (guest) this.attach(key, guest)
      else this.load(key, version)
    }
  }
  async load(key, version) {
    const id = key.slice(4)
    const data = await window.desktop.ask("school", { owner: this.owner, id }).catch(() => null)
    if (version !== this.revision || !this.keys.includes(key)) return
    if (data?.pet?.id === id) this.attach(key, data.pet)
    else if (data?.missing) {
      this.keys = this.keys.filter((k) => k !== key)
      this.save()
      this.sync()
      if (this.free) this.ui.notice("请先让这只鲸鱼去一次自己的海湾，再邀请它。")
    } else this.error = "暂时连不上海湾，稍后重试"
  }
  attach(key, pet) {
    let m = this.members.find((m) => m.key === key)
    const src = pet.src || "data:image/png;base64," + pet.avatar
    if (m) {
      if (m.pet.avatar !== pet.avatar) m.el.firstChild.src = src
      if (!awake(pet)) this.end()
      m.pet = pet
      m.el.title = pet.name
      return
    }
    const s = this.ui
    const el = document.createElement("button")
    el.title = pet.name
    el.className = "school-fish"
    const img = new Image()
    img.src = src
    img.draggable = false
    el.append(img)
    document.body.insertBefore(el, this.bubble)
    const sign = s.x > s.area.width / 2 ? -1 : 1
    const spots = [1, -1, 2, -2].map((n) => clamp(s.x + n * sign * 218, 68, s.area.width - 68))
    const x =
      spots.find((x) => [s, ...this.members].every((other) => Math.abs(other.x - x) > 155)) ?? spots[0]
    m = { pet, key, el, x, y: s.y, right: x < s.x, next: Date.now() + 14000 + Math.random() * 7000 }
    this.members.push(m)
    this.end()
    this.next = Date.now() + 2000
    this.encounterAfter = this.next + 60000
    el.onclick = (e) => {
      if (!e.detail) this.start(m.pet.id)
    }
    el.onpointerdown = (e) => {
      if (e.button !== 0) return
      s.close()
      this.end()
      m.route = null
      this.drag = { start: this.position(e), m, x: m.x, y: m.y }
      el.setPointerCapture(e.pointerId)
    }
    el.onpointermove = (e) => {
      const d = this.drag
      if (!d || d.m !== m) return
      const p = this.position(e)
      const dx = p.x - d.start.x,
        dy = p.y - d.start.y
      if (!d.moved && Math.hypot(dx, dy) < 4) return
      d.moved = true
      m.x = d.x + dx
      m.y = d.y + dy
    }
    el.onpointerup =
      el.onpointercancel =
      el.onlostpointercapture =
        (e) => {
          if (this.drag?.m !== m) return
          const { moved } = this.drag
          this.drag = null
          m.next = Date.now() + 35000
          if (!moved && e.type === "pointerup") this.start(m.pet.id)
        }
  }
  async action(id) {
    const s = this.ui
    if (id === "school") {
      this.list = []
      this.error = ""
      s.show("school")
      if (!this.owner || this.keys.length >= 2) return
      const owner = this.owner
      const data = await window.desktop.ask("school", { owner }).catch(() => null)
      if (this.owner !== owner || s.opened !== "school") return
      if (data?.list) this.list = data.list
      else this.error = "暂时无法读取海湾"
      s.show("school", false)
      return
    }
    if (!this.owner) return
    if (id === "school.chat") {
      s.close()
      this.start()
      return
    }
    if (id === "school.auto") {
      this.automatic = !this.automatic
      this.next = Date.now() + 2000
      this.save()
      s.show("school", false)
      return
    }
    const [op, n] = id.slice(7).split(".")
    if (op === "add" && this.keys.length < 2 && this.choices[n]) this.keys.push(this.choices[n].key)
    if (op === "remove") this.keys = this.keys.filter((_, i) => i !== Number(n))
    if (op === "clear") this.keys = []
    this.save()
    s.close()
    this.sync()
  }
  start(first) {
    if (!this.free || this.pets.filter(awake).length < 2) return
    this.ui.stop()
    this.lines = script(this.pets, first, this.turn++, this.recent, this.stories)
    this.at = 0
  }
  end() {
    if (this.speaking) {
      this.next = Date.now() + 95000 + Math.random() * 55000
      this.encounterAfter = Date.now() + 60000
    }
    this.bubble.hidden = true
    this.lines = []
  }
  frame(time) {
    if (!this.members.length) return
    const s = this.ui,
      { width, height } = s.area
    if (!this.free || this.lines.some(([id]) => !this.pets.some((p) => p.id === id && awake(p)))) this.end()
    if (
      !this.speaking &&
      this.automatic &&
      time >= this.next &&
      this.free &&
      !s.chat.snoozed &&
      !s.trip &&
      !s.clip
    ) {
      this.next = time + 25000
      this.start()
    }
    if (
      !this.speaking &&
      this.automatic &&
      this.free &&
      !s.asleep &&
      !s.chat.snoozed &&
      !s.clip &&
      !s.trip &&
      time >= this.encounterAfter
    ) {
      const near = this.members.find((m) => {
        const gap = Math.hypot(m.x - s.x, m.y - s.y)
        return m.route && awake(m.pet) && gap >= 165 && gap <= 245
      })
      if (near) this.start(near.pet.id)
    }
    if (this.speaking && this.at && time >= this.at) {
      if (this.lines.length === 1) this.end()
      else {
        this.lines.shift()
        this.at = 0
      }
    }
    const speaker = this.speaking && (this.members.find((m) => m.pet.id === this.lines[0][0]) || s)
    if (speaker) {
      const other = speaker === s ? this.members.find((m) => awake(m.pet)) : speaker
      if (other && !s.asleep) s.right = s.x < other.x
      if (!this.at) {
        const name = document.createElement("strong")
        name.textContent = speaker.pet.name
        this.bubble.replaceChildren(name, document.createTextNode(this.lines[0][1]))
        this.bubble.hidden = false
        this.at = time + Math.max(3400, this.lines[0][1].length * 220)
      }
      const h = this.bubble.offsetHeight
      this.bubble.style.left = clamp(speaker.x - 101, 4, width - 206) + "px"
      this.bubble.style.top =
        clamp(speaker.y > h + 64 ? speaker.y - h - 60 : speaker.y + 60, 4, height - h - 4) + "px"
    }
    for (const m of this.members) {
      m.el.hidden = s.playing
      if (s.playing) {
        m.route = null
        continue
      }
      const animate = !s.reduced && awake(m.pet) && !s.quiet
      const crowded = (x) =>
        [s, ...this.members].some((p) => p !== m && Math.abs(p.x - x) < 145 && Math.abs(p.y - m.y) < 100)
      if (!this.free || !animate || s.pin || speaker || Math.hypot(m.x - s.pointer.x, m.y - s.pointer.y) < 80)
        m.route = null
      else if (!m.route && (time >= m.next || crowded(m.x))) {
        const x = clamp(m.x + (Math.random() < 0.5 ? -1 : 1) * (165 + Math.random() * 200), 68, width - 68)
        if (!crowded(x) && Math.abs(x - m.x) > 70) {
          m.route = { start: time, x: m.x, y: m.y, target: x }
          m.right = x > m.x
        }
      }
      if (m.route) {
        const r = m.route,
          t = clamp((time - r.start) / 3500, 0, 1)
        m.x = r.x + (r.target - r.x) * ease(t)
        m.y = r.y - 30 * Math.sin(Math.PI * t)
        if (t >= 1) {
          m.route = null
          m.next = time + 14000 + Math.random() * 18000
        }
      }
      if (speaker && awake(m.pet)) m.right = m.x < (m === speaker ? s : speaker).x
      m.x = clamp(m.x, 68, width - 68)
      m.y = clamp(m.y, 58, height - 58)
      m.el.style.left = Math.round(m.x - 55) + "px"
      m.el.style.top = Math.round(m.y - 45) + "px"
      m.el.firstChild.style.transform =
        "translateY(" +
        (animate ? 3 * Math.sin(time / 670 + m.x * 0.01) : 0) +
        "px) scaleX(" +
        (m.right ? -1 : 1) +
        ")"
    }
  }
  bounds(box) {
    if (!this.members.length || this.ui.playing) return box
    let { x, y, width, height } = box
    let right = x + width,
      bottom = y + height
    for (const el of [...this.members.map((m) => m.el), this.bubble]) {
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
