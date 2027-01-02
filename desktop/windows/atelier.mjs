import { prepareStride } from "./stride.mjs"
import { prepareSet } from "./atlas.mjs"
import { identity } from "./identity.mjs"

let opening
function database() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("jingyu-art", 1)
    request.onupgradeneeded = () => request.result.createObjectStore("residents")
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  return opening
}
async function record(key, value, additions = [], daily) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction("residents", value ? "readwrite" : "readonly")
    const store = tx.objectStore("residents")
    if (daily) store.add(daily.src, ["daily", daily.key, daily.day])
    for (const item of additions) store.put(item.png, ["outfit", key, item.id])
    const request = value ? store.put(value, key) : store.get(key)
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}
// The gallery reads the original PNGs, independently of today's outfit and the drawing queue.
export async function galleryDays(id) {
  const days = await record(["album", "fish." + id])
  return Array.isArray(days)
    ? days
        .filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
        .sort()
        .reverse()
    : []
}
export async function loadGalleryImage(el, id, day) {
  try {
    const src = await record(["daily", "fish." + id, day])
    if (!el.isConnected) return
    if (!src?.startsWith("data:image/png;base64,")) throw Error()
    el.src = src
    await el.decode()
  } catch {
    el.alt = "这张 CG 无法读取"
    el.removeAttribute("src")
    el.classList.add("missing")
  }
}
export function localDay(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-")
}
export function nextDrawing(a, day) {
  if (!a.cat) return "cat"
  if (!a.own) return "auto"
  if (!a.fish && !a.fishes?.length && !a.managed) return "fish"
  if (!a.days.includes(day)) return "daily"
}
async function decode(src, cat = false) {
  const im = new Image()
  im.src = src
  await im.decode()
  if (im.width !== 1152 || im.height !== 1088) throw Error("这套动作图无法读取。")
  if (!cat) prepareStride(im)
  return im
}
function outfit(atlas, signature, label) {
  const thumb = document.createElement("canvas")
  thumb.width = 144
  thumb.height = 136
  thumb.getContext("2d").drawImage(atlas, 0, 0, 288, 272, 0, 0, 144, 136)
  return { id: crypto.randomUUID(), signature, label, thumb: thumb.toDataURL() }
}
async function save(a, item, atlas, add = false) {
  const items = add ? [item, ...a.items] : a.items
  const additions = []
  if (a.legacy) additions.push(a.legacy)
  if (add) additions.push({ id: item.id, png: atlas.toDataURL() })
  await record(a.key, { items, active: item.id }, additions)
  a.legacy = null
  a.items = items
  a.active = item.id
  a.saved = item.signature
  a.own = atlas
}
// Keep large sheets out of the thumbnail index. The active pointer, archive
// and optional human outfit always change in the same IndexedDB transaction.
async function saveCat(key, cat, writePair) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction("residents", "readwrite")
    const store = tx.objectStore("residents")
    const current = store.get(["cat", key])
    const previous = store.get(["previousCat", key])
    const index = store.get(["cats", key])
    index.onsuccess = () => {
      const cats = index.result || []
      function archive(item) {
        if (!item) return
        item.id ||= crypto.randomUUID()
        if (cats.some(c => c.id === item.id)) return
        cats.unshift({ id: item.id, breed: item.breed, thumb: item.thumb })
        store.put(item, ["catLook", key, item.id])
      }
      // Import both slots from older versions before either gets replaced.
      archive(previous.result)
      if (current.result && !current.result.id && current.result.png === cat.png) current.result.id = cat.id
      archive(current.result)
      archive(cat)
      if (current.result && current.result.id !== cat.id) store.put(current.result, ["previousCat", key])
      store.put(cat, ["cat", key])
      store.put(cats, ["cats", key])
    }
    writePair?.(store)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
async function catState(a) {
  const cat = await record(["cat", a.key])
  if (!cat) return
  if (!cat.id) {
    // The current legacy slot has no stable id until the first edit.
    cat.id = cat.remote ? cat.signature : crypto.randomUUID()
    await saveCat(a.key, cat)
  }
  a.cat = await decode(cat.png, true)
  a.breed = cat.breed
  a.catId = cat.id
  a.previousCat = !!(await record(["previousCat", a.key]))
  a.cats = (await record(["cats", a.key])) || []
  for (const item of a.cats) {
    if (item.thumb) continue
    const old = await record(["catLook", a.key, item.id])
    if (old) item.thumb = outfit(await decode(old.png, true)).thumb
  }
}
// Fetch a complete pair at most once per version, even when the wardrobe
// and a second pet are joining at the same time. Keep manual outfits active.
const downloads = new Map()
export function syncSheets(id) {
  if (!downloads.has(id)) downloads.set(id, importSheets(id).finally(() => downloads.delete(id)))
  return downloads.get(id)
}
async function importSheets(id) {
  const key = "fish." + id
  const known = await record(["bayLook", key])
  const info = await window.desktop.ask("atlas", { id, known })
  if (info?.look) {
    const {version, sheets} = info.look
    if (version === known) return { managed:true }
    await storeSet(key, sheets, version.split("/")[0], false, () => true, true, version)
    localStorage.setItem("art." + key, "own")
    return { managed:true, changed:true, selected:true }
  }
  if (!info) return { managed: true, waiting: true }
  if (!info.paired) return { managed: false }
  const version = info.atlas?.version
  if (!version || info.atlas.state !== "ready") return { managed: true, waiting: true }
  if (await record(["remote", key]) === version) return { managed: true }
  const { atlas } = (await window.desktop.ask("atlas", { id, images: true })) || {}
  if (atlas?.missing) return { managed:true, waiting:true, missing:true }
  if (atlas?.version !== version || !atlas.cat || !atlas.human) return { managed: true, waiting: true }
  await storeSet(key, atlas, version, true)
  return { managed: true, changed: true }
}
async function storeSet(key, atlas, version, remote, valid = () => true, green = false, fromBay = "") {
  const cat = await prepareSet(atlas.cat, true, green)
  const human = await prepareSet(atlas.human, false, green)
  const fish = !remote || atlas.fish ? await prepareSet(atlas.fish, false, green, true) : null
  if (!valid()) return false
  const item = { ...outfit(human, version, remote ? "鱼设造型" : "专属造型"), remote }
  if (version?.startsWith("look.")) item.id = version
  const png = human.toDataURL()
  const kitten = { id: remote ? version : item.id, png: cat.toDataURL(), thumb: outfit(cat).thumb,
    signature: version, breed: "鱼设小猫", remote }
  await saveCat(key, kitten, store => {
    if (fish) saveFish(store, key, item.id, fish)
    const old = store.get(key)
    old.onsuccess = () => {
      const previous = old.result
      const items = previous?.items || []
      let active = previous?.active
      if (previous?.png) {
        active = crypto.randomUUID()
        items.push({ id: active, label: "初始造型", signature: previous.signature, thumb: previous.png })
        store.put(previous.png, ["outfit", key, active])
      }
      const existing = items.find(it => it.id === item.id || (remote && it.remote && it.signature === version))
      const target = existing || item
      if (!remote || !active || items.find(it => it.id === active)?.remote) active = target.id
      store.put(png, ["outfit", key, target.id])
      store.put({ items: existing ? items : [item, ...items], active }, key)
    }
    if (remote) store.put(version, ["remote", key])
    if (fromBay) store.put(fromBay, ["bayLook", key])
  })
  return true
}
function saveFish(store, key, id, fish) {
  const looks = store.get(["fishLooks", key])
  looks.onsuccess = () => {
    const thumb = outfit(fish).thumb
    store.put([{ id, thumb }, ...(looks.result || []).filter(it => it.id !== id)], ["fishLooks", key])
    store.put(fish.toDataURL(), ["fishLook", key, id])
    store.put(id, ["fishActive", key])
  }
}
export async function savedFish(id) {
  const key = "fish." + id
  const active = await record(["fishActive", key])
  return active && active !== "original" ? decode(await record(["fishLook", key, active]), true) : null
}
export async function savedCat(id) {
  const cat = await record(["cat", "fish." + id])
  return cat && decode(cat.png, true)
}
const samples = new Map()
export function sample(key) {
  if (!samples.has(key))
    samples.set(
      key,
      prepareSet("art/" + key + ".png").catch((e) => {
        samples.delete(key)
        throw e
      }),
    )
  return samples.get(key)
}
const demos = { mist: ["雾灯", "calm"], drum: ["赤鼓", "lively"] }
// Read only the selected outfit of an invited whale. No background generation.
export async function wornDesign(id, base) {
  const key = "fish." + id
  const mode = localStorage.getItem("art." + key) || "own"
  if (mode === "original") return identity({ id }, -1)
  if (Object.hasOwn(demos, mode)) return { ...base, atlas: await sample(mode) }
  const saved = await record(key)
  const png = saved?.png || (saved?.active && (await record(["outfit", key, saved.active])))
  return png ? { ...base, atlas: await decode(png) } : base
}
export class Atelier {
  constructor(ui, redraw) {
    this.ui = ui
    this.redraw = redraw
    this.select(null)
  }
  select(id) {
    const a = (this.state = {
      id,
      key: id ? "fish." + id : "guest",
      note: "",
      items: [],
      days: [],
      series: false,
      outfit: "",
      busy: false,
      loading: true,
    })
    a.mode = localStorage.getItem("art." + a.key) || "own"
    a.auto = this.ui.smoke && !!id && localStorage.getItem("autoArt." + a.key) === "yes"
    this.load(a)
  }
  async load(a) {
    try {
      if (a.id) {
        const synced = await syncSheets(a.id).catch(() => ({ managed: true, waiting: true }))
        if (synced.selected) a.mode = "own"
        a.managed = synced.managed
        a.waiting = synced.waiting
        a.missing = synced.missing
        await catState(a)
        a.fishes = (await record(["fishLooks", a.key])) || []
        a.fishId = (await record(["fishActive", a.key])) || "original"
        a.fish = await savedFish(a.id)
        a.personality ??= localStorage.getItem("persona." + a.key) || ""

        a.days = (await record(["album", a.key])) || []
        if (a === this.state && a.days.length) await this.viewDay(a, 0)
      }
      const saved = await record(a.key)
      if (saved?.png) {
        // Older builds stored just one atlas. Migrate it atomically on the next save.
        a.own = await decode(saved.png)
        a.saved = saved.signature
        const item = outfit(a.own, a.saved, "初始造型")
        a.items = [item]
        a.active = item.id
        a.legacy = { id: item.id, png: saved.png }
      } else if (saved?.items) {
        a.items = saved.items
        a.active = saved.active
        const item = a.items.find((x) => x.id === a.active)
        a.own = await decode(await record(["outfit", a.key, item.id]))
        a.saved = item.signature
      }
      if (Object.hasOwn(demos, a.mode)) a.demo = await sample(a.mode)
    } catch {
      a.readFailed = true
      a.note = "上次的动作图读取失败，可先切换其他造型。"
    } finally {
      a.loading = false
      if (a === this.state) {
        this.redraw()
        this.check()
      }
    }
  }
  async refreshSheets() {
    const a = this.state
    if (!a.id || a.busy || a.loading || a.syncing) return
    a.syncing = true
    try {
      const synced = await syncSheets(a.id)
      if (a !== this.state) return
      a.managed = synced.managed
      a.waiting = synced.waiting
      a.missing = synced.missing
      if (synced.changed) {
        if (synced.selected) a.mode = "own"
        a.loading = true
        await this.load(a)
      }
    } catch { /* Keep the previous wardrobe while offline. */ }
    finally { a.syncing = false }
  }
  apply(design) {
    const a = this.state
    if (a.mode === "own" && a.own) return { ...design, name: "专属人形", theme: "专属", atlas: a.own }
    if (a.demo && Object.hasOwn(demos, a.mode)) {
      const [name, temperament] = demos[a.mode]
      return { ...identity({ id: a.mode, temperament }), name, theme: name, atlas: a.demo }
    }
    return design
  }
  async viewDay(a, index) {
    const day = a.days[index]
    if (!day) return
    a.index = index
    const src = await record(["daily", a.key, day])
    if (a.days[a.index] === day) a.picture = src
    if (index === 0) a.latest = src
  }
  async produce(a, kind, day, owner, input) {
    if (!a.id) throw Error("请先在海湾选中伙伴。")
    if (a.managed && kind === "auto") throw Error("请等待海湾完成动作图。")
    const daily = kind === "daily"
    owner.note =
      (owner === a ? "" : a.name + " · ") +
      (kind === "auto" ? "正在绘制人形…" : daily ? "正在按专属人形绘制今日 CG…" : kind === "fish" ? "正在画小鱼的 16 个姿势…" : "正在画这只猫的 16 个姿势…")
    this.redraw()
    const result = await window.desktop.ask("paint", {
      owner: owner.id, ...input,
      id: a.id,
      kind,
      expected: a.signature,
      day,
      reference: daily ? a.own.src || a.own.toDataURL() : kind === "fish" ? a.cat?.src : undefined,
    })
    if (result.error) throw Error(result.error)
    const img = daily ? new Image() : await prepareSet(result.src, kind === "cat", false, kind === "fish")
    if (daily) {
      img.src = result.src
      await img.decode()
      if (img.width < 640 || img.height < 360 || img.width / img.height < 1.2)
        throw Error("未收到横向 CG，请重试。")
    }
    if (owner !== this.state || owner.cancel) return
    if (a.signature && a.signature !== result.signature) throw Error("鱼设已变化，请重新绘制。")
    if (kind === "auto") {
      await save(a, outfit(img, result.signature, "专属造型 1"), img, true)
      a.mode = "own"
      localStorage.setItem("art." + a.key, "own")
      a.note = "专属人形已放入衣柜。"
    } else if (kind === "fish") {
      const db = await database()
      const id = crypto.randomUUID()
      await new Promise((resolve,reject) => {
        const tx = db.transaction("residents","readwrite")
        saveFish(tx.objectStore("residents"), a.key, id, img)
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
      })
      a.fishes = await record(["fishLooks", a.key])
      a.fishId = id
      a.fish = img
      a.note = "专属小鱼已保存。"
    } else if (daily) {
      const days = [...a.days, day].sort().reverse()
      await record(["album", a.key], days, [], { day, key: a.key, src: result.src })
      a.days = days
      a.index = days.indexOf(day)
      a.picture = result.src
      if (!a.index) a.latest = result.src
      a.note = "今日 CG 已保存。"
    } else {
      await saveCat(a.key, { ...result.cat, png: img.toDataURL(), thumb: outfit(img).thumb, signature: result.signature })
      await catState(a)
      a.note = "专属小猫已保存。"
    }
  }
  // Only a roster containing a previously opted-in fish inherits consent on this device.
  async roster() {
    const a = this.state
    const enabled = localStorage.getItem("studio.auto")
    if (!a.id || !enabled || a.fetching) return
    a.fetching = true
    try {
      const data = await window.desktop.ask("school", { owner: a.id })
      if (this.state !== a || !data?.list || enabled !== localStorage.getItem("studio.auto")) return
      const ids = [a.id, ...data.list.map((w) => w.id)]
      const known = JSON.parse(enabled)
      if (!ids.some((id) => known.includes(id))) return
      localStorage.setItem("studio.auto", JSON.stringify(ids))
      a.series = true
      const day = localDay()
      a.completed ??= new Map()
      if (!a.queue?.length) a.queue = data.list.filter((w) => a.completed.get(w.id) !== day)
      if (!a.signature) window.desktop.command("design", a.id)
      this.check()
    } catch {
      a.note = "无法同步鲸群，请稍后重试。"
    } finally {
      a.fetching = false
    }
  }
  async companions(owner, day) {
    if (!owner.queue?.length) return
    owner.busy = true
    owner.cancel = false
    const current = () =>
      this.state === owner &&
      owner.series &&
      !owner.cancel &&
      !this.ui.hidden &&
      !this.ui.offline &&
      !this.ui.playing &&
      !this.ui.mode?.blocked
    try {
      while (current() && owner.queue.length) {
        const { id, name } = owner.queue.shift()
        const a = { id, name, key: "fish." + id, items: [], days: [] }
        await this.load(a)
        if (a.readFailed || a.waiting) continue
        for (let kind; current() && (kind = nextDrawing(a, day)); ) {
          const tried = "studio.tried." + a.key
          if (localStorage.getItem(tried) === day + kind) break
          localStorage.setItem(tried, day + kind)
          await this.produce(a, kind, day, owner)
          if (this.state !== owner || owner.cancel) return
          owner.note = name + " · " + a.note
          const m = this.ui.school.members.find((p) => p.pet.id === id && !p.pet.src)
          if (m) {
            m.style.catAtlas = a.cat
            m.style.fishAtlas = a.fish
            if (kind === "auto") m.base = { ...m.base, atlas: a.own }
            this.ui.school.refreshLooks()
          }
        }
        if (!nextDrawing(a, day)) owner.completed.set(a.id, day)
      }
    } catch (e) {
      owner.note = owner.cancel
        ? "绘制已取消。"
        : e.message && /[\u4e00-\u9fa5]/.test(e.message)
          ? e.message
          : "伙伴绘制失败，已保留旧形象。"
    } finally {
      owner.busy = false
      if (this.state === owner) this.redraw()
    }
  }
  async studio(op) {
    const a = this.state
    if (!a.id) return
    if (op === "next" || op === "prev") {
      await this.viewDay(a, a.index + (op === "next" ? 1 : -1))
    } else if (op === "toggle") {
      a.series = !a.series
      if (a.series) localStorage.setItem("studio.auto", JSON.stringify([a.id]))
      else {
        localStorage.removeItem("studio.auto")
        a.queue = []
      }
      a.note = a.series ? "已开启自动绘制。" : "已停止后续自动绘制。"
      if (a.series) {
        this.roster()
        this.check()
      }
    } else if (op === "set" || op === "importSet") {
      return this.paint(op)
    } else if (a.busy || a.loading) return
    else if (op.startsWith("wearFish.")) {
      const id = op.slice(9)
      if (id !== "original" && !a.fishes?.some(it => it.id === id)) return
      try {
        const fish = id === "original" ? null : await decode(await record(["fishLook", a.key, id]), true)
        await record(["fishActive", a.key], id)
        a.fishId = id
        a.fish = fish
        a.note = "已切换小鱼造型。"
      } catch { a.note = "无法读取这套小鱼造型。" }
    } else if ((op === "restoreCat" || op.startsWith("wearCat.")) && !a.busy && !a.loading && !a.syncing) {
      a.busy = true
      try {
        const cat = op === "restoreCat" ? await record(["previousCat", a.key])
          : await record(["catLook", a.key, op.slice(8)])
        if (!cat || a !== this.state) return
        await decode(cat.png, true)
        await saveCat(a.key, cat)
        await catState(a)
        a.note = "已切换猫造型。"
      } catch {
        a.note = "无法读取这套猫造型。"
      } finally {
        a.busy = false
      }
    } else if (op === "cat" || op === "fish" || op === "daily") {
      return this.paint(op)
    }
    if (a === this.state) this.redraw()
  }
  check() {
    // Interactive builds only consume finished artwork from the bay or local imports.
    if (!this.ui.smoke) return
    const a = this.state
    if (a.waiting || a.syncing || (a.managed && (!a.cat || !a.own))) return
    if (a.series && a.id) {
      const ui = this.ui
      if (
        a.loading ||
        a.readFailed ||
        a.busy ||
        ui.offline ||
        ui.hidden ||
        ui.playing ||
        ui.mode?.blocked ||
        ui.connecting
      )
        return
      const day = localDay()
      const kind = nextDrawing(a, day)
      if (!kind) {
        if (
          !a.managed && a.auto &&
          a.signature &&
          a.mode === "own" &&
          a.signature !== a.saved &&
          this.ui.style.form === "sailor" &&
          localStorage.getItem("tried." + a.key) !== a.signature
        )
          return this.paint("auto")
        return this.companions(a, day)
      }
      if (localStorage.getItem("studio.tried." + a.key) === day + kind) {
        if (!a.note) {
          a.note = "上次自动绘制未完成，可手动重试。"
          this.redraw()
        }
        return this.companions(a, day)
      }
      return this.paint(kind)
    }
    if (
      a.managed || !a.auto ||
      !a.id ||
      a.mode !== "own" ||
      !a.signature ||
      a.loading ||
      a.busy ||
      a.signature === a.saved ||
      this.ui.style.form !== "sailor" ||
      this.ui.offline ||
      this.ui.hidden ||
      this.ui.playing
    )
      return
    if (localStorage.getItem("tried." + a.key) !== a.signature) this.paint("auto")
  }
  toggle(on) {
    const a = this.state
    a.auto = !!a.id && on
    localStorage.setItem("autoArt." + a.key, a.auto ? "yes" : "no")
  }
  async paint(kind, draft = {}) {
    const a = this.state
    const input = { gender:draft.gender, appearance:draft.appearance?.trim(), token:draft.reference?.token }
    if (kind === "cancel") {
      a.cancel = true
      window.desktop.command("cancelPaint")
      return
    }
    if (a.busy || a.loading) return
    const day = localDay()
    if (kind === "daily" && (!a.own || a.days.includes(day))) return
    if (a.id && ["auto", "cat", "fish", "daily"].includes(kind))
      localStorage.setItem("studio.tried." + a.key, day + kind)
    const persona = a.draft?.trim()
    const changing = kind === "dress"
    if (changing && (!a.own || a.mode !== "own" || !a.outfit.trim())) {
      a.note = "请选中一套专属造型，写下想换的衣服。"
      this.redraw()
      return
    }
    const generate = changing || ["auto", "draw", "enable"].includes(kind)
    if (generate && !changing && !a.id && !persona) {
      a.note = "先写一句人物设定。"
      this.redraw()
      return
    }
    if (kind === "enable") this.toggle(true)
    if (kind === "disable") {
      this.toggle(false)
      a.note = "已关闭自动重绘。"
      this.redraw()
      return
    }
    a.busy = true
    a.cancel = false
    a.note = ""
    try {
      if (kind === "cat" || kind === "fish" || kind === "daily" || (kind === "auto" && !a.own && a.series)) {
        await this.produce(a, kind, day, a, input)
        return
      }
      if (kind === "set" || kind === "importSet") {
        const importing = kind === "importSet"
        if (!a.id || a.syncing) return
        a.note = importing ? "正在导入三种形态…" : "正在绘制三种形态，共 48 格动作…"
        localStorage.setItem("persona." + a.key, a.personality || "")
        this.redraw()
        const name = this.ui.pet?.id === a.id ? this.ui.pet.name : this.ui.school?.members.find(m=>m.pet.id===a.id)?.pet.name
        const result = await window.desktop.ask("paint", { id: a.id, name, kind, expected: a.signature,
          ...input, first: draft.first, personality: a.personality?.trim() })
        if (result.error) throw Error(result.error)
        const valid = () => a === this.state && !a.cancel && (importing || !a.signature || result.signature === a.signature)
        if (!valid() || !(await storeSet(a.key, result.sheets, result.signature, false, valid, result.green))) {
          a.note = a.cancel ? "已取消绘制。" : "鱼设已更新，已保留旧造型。"
          return
        }
        if (importing) {
          this.toggle(false)
          if (result.personality) localStorage.setItem("persona." + a.key, a.personality = result.personality)
        }
        await window.desktop.ask("clearReference")
        a.mode = "own"
        localStorage.setItem("art." + a.key, "own")
        await this.load(a)
        a.note = "新造型已保存，随时可以切换。"
        return
      }
      if (kind.startsWith("wear.")) {
        const item = a.items.find((i) => i.id === kind.slice(5))
        if (!item) return
        if (item.id !== a.active || !a.own) {
          const atlas = await decode(await record(["outfit", a.key, item.id]))
          if (a !== this.state) return
          await save(a, item, atlas)
        }
        if (a.saved !== a.signature) this.toggle(false)
        kind = "own"
      } else if (generate || kind === "import") {
        if (generate && a.signature) localStorage.setItem("tried." + a.key, a.signature)
        a.note = generate ? "Codex 正在绘制 16 个姿势，可以先收起窗口。" : "请选择透明 PNG。"
        this.redraw()
        const result = await window.desktop.ask("paint", {
          id: a.id,
          persona, ...input,
          outfit: changing ? a.outfit.trim() : undefined,
          reference: changing ? a.own.src || a.own.toDataURL() : undefined,
          import: kind === "import",
          expected: kind === "auto" ? a.signature : null,
        })
        if (a !== this.state) return
        if (result.error) throw Error(result.error)
        const atlas = await prepareSet(result.src)
        if (a.cancel || a !== this.state) return
        if (generate && a.id && a.signature && result.signature !== a.signature)
          throw Error("鱼设已经变化，请同步后重新绘制。")
        const label = changing
          ? a.outfit.trim().slice(0, 24)
          : (generate ? "专属造型 " : "导入造型 ") + (a.items.length + 1)
        await save(a, outfit(atlas, result.signature, label), atlas, true)
        if (a !== this.state) return
        a.outfit = ""
        a.draft = ""
        if (kind === "import") this.toggle(false)
        a.note = "已放入衣柜，随时可以换回。"
        kind = "own"
      } else if (Object.hasOwn(demos, kind)) {
        a.demo = await sample(kind)
      } else if (kind !== "original" && kind !== "own") return
      if (a !== this.state) return
      a.mode = kind
      localStorage.setItem("art." + a.key, kind)
      if (kind !== "own") this.toggle(false)
    } catch (e) {
      a.note = a.cancel
        ? "绘制已取消。"
        : e.message && /[\u4e00-\u9fa5]/.test(e.message)
          ? e.message
          : "无法保存动作图，已保留当前形象。"
    } finally {
      a.busy = false
      if (a === this.state) {
        this.redraw()
        if (a.note && !this.ui.opened && this.ui.free && !this.ui.trip) this.ui.notice(a.note)
      }
    }
  }
}
