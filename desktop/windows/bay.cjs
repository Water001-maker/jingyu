// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS Electron main process.
const { BrowserWindow, session } = require("electron")

// Only the dedicated site partition sees membership cookies. Neither remote
// window gets a preload, Node access or an IPC bridge to the desktop.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const profileHints = require("./profile.cjs")
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { character } = require("./generation.cjs")
module.exports = function connect(origin, send, smoke) {
  const sea = session.fromPartition(smoke ? "fixture" : "persist:jingyu-bay")
  sea.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  sea.setPermissionCheckHandler(() => false)
  const same = (url) => {
    try {
      return new URL(url).origin === origin
    } catch {
      return false
    }
  }
  let cachedDesign,
    activeRevision,
    stopping = false
  let bay,
    channel,
    serial = 0,
    active = null,
    queue = Promise.resolve(),
    logout = false
  const reset = () => {
    cachedDesign = null
    activeRevision = undefined
    serial++
    active = null
    send("snapshot", { pet: null })
  }
  function window(visible) {
    const w = new BrowserWindow({
      show: false,
      width: 1060,
      height: 730,
      minWidth: 420,
      minHeight: 550,
      title: "鲸语 · 我的海湾",
      autoHideMenuBar: true,
      webPreferences: {
        session: sea,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        devTools: false,
      },
    })
    w.removeMenu()
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }))
    function guard(e) {
      if (!same(e.url)) e.preventDefault()
    }
    w.webContents.on("will-navigate", guard)
    w.webContents.on("will-redirect", guard)
    if (visible) {
      w.webContents.on("did-start-navigation", ({ url, isMainFrame }) => {
        if (isMainFrame && same(url) && new URL(url).pathname === "/auth/logout") {
          logout = true
          reset()
        }
      })
      w.webContents.on("did-finish-load", () => {
        logout = false
        sync()
      })
      w.on("blur", () => {
        // A visitor may need to switch to their email client for a one-time code.
        if (active && !w.isDestroyed() && w.isVisible() && !w.isMinimized()) w.hide()
      })
      w.on("hide", () => {
        send("bay", false)
        sync()
      })
      w.on("closed", () => {
        bay = null
        logout = false
        send("bay", false)
        sync()
      })
    }
    return w
  }
  async function api(body) {
    if (!channel || channel.isDestroyed() || !same(channel.webContents.getURL())) throw Error()
    const response = await channel.webContents.executeJavaScript(`(async()=>{
      const r=await fetch('/api/sea',{method:'POST',redirect:'error',
        headers:{'content-type':'application/json','x-jingyu':'1'},
        body:${JSON.stringify(JSON.stringify(body))},signal:AbortSignal.timeout(42000)})
      return r.status===401||r.status===403?{expired:true}:await r.json()
    })()`)
    return response
  }
  async function profile(id, forDrawing = false) {
    if (
      !id ||
      active?.id !== id ||
      logout ||
      !channel ||
      channel.isDestroyed() ||
      !same(channel.webContents.getURL())
    )
      return
    const version = serial
    const info = await channel.webContents.executeJavaScript(`(async()=>{
      const body=${JSON.stringify(JSON.stringify({ action: "home", whale: id }))}
      const r=await fetch('/api/sea',{method:'POST',redirect:'error',headers:{'content-type':'application/json','x-jingyu':'1'},body,signal:AbortSignal.timeout(12000)})
      if(!r.ok)return null
      const {card,persona}=await r.json()
      if(card?.id!==JSON.parse(body).whale)return null
      const brief=(${character.toString()})(card,persona,${JSON.stringify(active.temperament || "balanced")})
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(brief)))
      const signature=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("")
      if(${forDrawing})return {signature,brief}
      return {...(${profileHints.toString()})(card,persona),signature}
    })()`)
    if (!info || version !== serial || active?.id !== id || logout) return
    return info
  }
  // Evaluate only the character fields in the isolated site partition.
  // The home response must never be sent to the desktop renderer.
  async function design(whale, revision) {
    const version = serial
    if (!active || active.id !== whale || !channel || !same(channel.webContents.getURL())) return
    if (
      cachedDesign?.id === whale &&
      cachedDesign.revision === revision &&
      Date.now() - cachedDesign.at < 300000
    )
      return cachedDesign.hints
    try {
      const result = await profile(whale)
      if (!result || version !== serial || active?.id !== whale) return
      const { role, hue, interest, mood, signature } = result
      if (![role, hue, interest, mood].every(Number.isInteger)) return
      const hints = { role, hue, interest, mood }
      cachedDesign = { id: whale, revision, signature, hints, at: Date.now() }
      return hints
    } catch {
      return
    }
  }
  function sync(ack) {
    if (stopping) return Promise.resolve()
    const version = serial
    queue = queue
      .then(async () => {
        if (stopping || logout || version !== serial) return
        if (ack && (!active || ack.id !== active.id || ack.at !== active.returned?.at)) return
        if (!channel || channel.isDestroyed()) {
          channel = window(false)
          await channel.loadURL(origin + "/?companion=1")
        }
        if (!same(channel.webContents.getURL())) throw Error()
        const json = await channel.webContents.executeJavaScript(`(async()=>{
        for(let i=0;i<50&&typeof window.jingyuCompanion!=='function';i++)await new Promise(r=>setTimeout(r,100))
        return window.jingyuCompanion(...${JSON.stringify(ack ? [ack.id, ack.at] : [""])})
      })()`)
        if (version !== serial) return
        const { pet = null } = JSON.parse(json)
        if (pet && (!pet.id || typeof pet.name !== "string" || typeof pet.avatar !== "string")) throw Error()
        activeRevision = undefined
        active = pet
        send("snapshot", { pet, ack: !!ack })
        if (!pet) return
        const status = await api({ action: "desktopStatus", whale: pet.id }).catch(() => ({
          error: "无法确认模型配置",
        }))
        if (version !== serial) return
        if (status.expired) return reset()
        const { model, revision, hasKey, error } = status
        send("model", { model, revision, hasKey, error })
        activeRevision = revision
      })
      .catch(() => {
        if (version !== serial) return
        if (channel && !channel.isDestroyed()) channel.destroy()
        channel = null
        send("offline")
      })
    return queue
  }
  async function talk({ whale, revision, question, scene, cues, history }) {
    const version = serial
    if (logout || !active || whale !== active.id) return { error: "请重新选择伙伴。" }
    try {
      const data = await api({ action: "desktopTalk", whale, revision, question, scene, cues, history })
      if (version !== serial || active?.id !== whale) return {}
      if (data.expired) {
        reset()
        return {}
      }
      return { text: data.text, error: data.error }
    } catch {
      return { error: "连接超时或网络不可用，请稍后再试。" }
    }
  }
  async function open() {
    if (!bay || bay.isDestroyed()) bay = window(true)
    const w = bay
    send("bay", true)
    if (w.isMinimized()) w.restore()
    w.show()
    w.focus()
    if (!active && same(w.webContents.getURL())) return
    if (!same(w.webContents.getURL()) || w.webContents.getURL() !== origin + "/?bay=1") {
      try {
        // The website handles the authentication flow and never exposes a code to the desktop.
        await w.loadURL(origin + (active ? "/?bay=1" : "/?whales=api"))
      } catch {
        if (!w.isDestroyed()) {
          w.hide()
          send("notice", "暂时连不上海湾，请稍后重试。")
        }
      }
    }
  }
  // The wardrobe requests the selected fish only. Wait for its matching model revision.
  function requestDesign(id) {
    const version = serial
    if (!id || active?.id !== id || logout) return
    queue = queue.then(async () => {
      if (version !== serial || active?.id !== id || logout || activeRevision == null) return
      const hints = await design(id, activeRevision)
      if (hints && version === serial && active?.id === id && !logout)
        send("design", { id, hints, signature: cachedDesign.signature })
    })
  }
  async function brief(id) {
    const live = await profile(id, true)
    if (!live?.brief || typeof live.signature !== "string")
      throw Error("无法读取当前伙伴的鱼设，请同步后再试。")
    return {
      signature: live.signature,
      profile: character(
        {
          name: live.brief.name,
          bio: live.brief.biography,
          voice: live.brief.voice,
          traits: live.brief.traits,
        },
        live.brief.persona,
        live.brief.personality,
      ),
    }
  }
  function stop() {
    if (stopping) return
    stopping = true
    serial++
    for (const w of [bay, channel]) if (w && !w.isDestroyed()) w.destroy()
  }
  // No messages, profile fields, credentials or third-party whales leave the site window.
  async function school({ owner, id }) {
    const version = serial
    if (
      !owner ||
      active?.id !== owner ||
      logout ||
      stopping ||
      !channel ||
      channel.isDestroyed() ||
      !same(channel.webContents.getURL()) ||
      id === owner
    )
      return
    try {
      const result = await channel.webContents.executeJavaScript(`(async()=>{
        const id = ${JSON.stringify(id)}
        if (id) {
          const {pet} = JSON.parse(await window.jingyuCompanion(id))
          if (!pet || pet.id !== id) return {missing:true}
          const {name,status,avatar,temperament,destination,returned} = pet
          return {pet:{id,name,status,avatar,temperament,destination,returned}}
        }
        const r = await fetch("/api/sea",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)})
        if (!r.ok) throw Error()
        const {whales} = await r.json()
        return {list:whales.filter(w=>w.mine===true || w.mine===1).map(({id,name})=>({id,name}))}
      })()`)
      if (version !== serial || active?.id !== owner || logout || stopping) return
      if (!id) {
        if (!result.list.some((w) => w.id === owner)) return
        return { list: result.list.filter((w) => w.id !== owner) }
      }
      if (result.missing) return result
      if (
        result.pet.id === id &&
        typeof result.pet.name === "string" &&
        typeof result.pet.avatar === "string"
      )
        return result
    } catch {
      return
    }
  }
  return { sync, talk, open, requestDesign, brief, school, stop }
}
