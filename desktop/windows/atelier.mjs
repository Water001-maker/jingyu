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
async function record(key, value, additions = []) {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction("residents", value ? "readwrite" : "readonly")
    const store = tx.objectStore("residents")
    for (const item of additions) store.put(item.png, ["outfit", key, item.id])
    const request = value ? store.put(value, key) : store.get(key)
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}
async function decode(src) {
  const im = new Image()
  im.src = src
  await im.decode()
  if (im.width !== 1152 || im.height !== 1088) throw Error("这套动作图无法读取。")
  prepareStride(im)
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
      outfit: "",
      busy: false,
      loading: true,
    })
    a.mode = localStorage.getItem("art." + a.key) || "own"
    a.auto = !!id && localStorage.getItem("autoArt." + a.key) === "yes"
    this.load(a)
  }
  async load(a) {
    try {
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
      a.note = "上次的动作图读取失败，可先切换其他造型。"
    } finally {
      a.loading = false
      if (a === this.state) {
        this.redraw()
        this.check()
      }
    }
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
  check() {
    const a = this.state
    if (
      !a.auto ||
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
  async paint(kind) {
    const a = this.state
    if (kind === "cancel") {
      a.cancel = true
      window.desktop.command("cancelPaint")
      return
    }
    if (a.busy || a.loading) return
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
          persona,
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
