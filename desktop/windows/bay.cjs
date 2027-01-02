const { mac, atlasRoot } = require("./platform.cjs")
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS Electron main process.
const { session } = require("electron")
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createBayWindow } = require("./window-frame.cjs")

// Only the dedicated site partition sees membership cookies. Neither remote
// window gets a preload, Node access or an IPC bridge to the desktop.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const profileHints = require("./profile.cjs")
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { character } = require("./generation.cjs")
module.exports = function connect(origin, send, smoke, teamIds, managed = false) {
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
    linked = null,
    queue = Promise.resolve(),
    logout = false
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { shareImage,releaseImage,sendTurn,forgetFrame }=require("./vision.cjs").createPhotoRelay(
    api,()=>serial,(whale,revision)=>!logout&&!stopping&&active?.id===whale&&activeRevision===revision)
  const reset = () => {
    forgetFrame()
    cachedDesign = null
    activeRevision = undefined
    serial++
    active = null
    linked = null
    send("snapshot", { pet: null })
  }
  function window(visible) {
    const w = createBayWindow(visible, {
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
    if (!mac) w.removeMenu()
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
      if(r.status>=500||r.status===429)throw Error('unavailable')
      return r.status===401||r.status===403?{expired:true}:await r.json()
    })()`)
    return response
  }
  async function profile(id, forDrawing = false, owner = id) {
    let subject = active
    if (owner !== id) {
      const roster = await school({ owner })
      if (!roster?.list.some((w) => w.id === id)) return
      subject = (await school({ owner, id }))?.pet
      if (!subject) return
    }
    if (
      !id ||
      active?.id !== owner ||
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
      const {card,persona,identity,gender}=await r.json()
      if(card?.id!==JSON.parse(body).whale)return null
      const brief=(${character.toString()})({...card,forms:identity?.forms},persona,${JSON.stringify(subject.temperament || "balanced")})
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(gender && gender!=="未指定" ? {brief,gender}:brief)))
      const signature=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("")
      if(${forDrawing})return {signature,brief,gender}
      return {...(${profileHints.toString()})(card,persona),signature}
    })()`)
    if (!info || version !== serial || active?.id !== owner || logout) return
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
        if(managed){
          const roster=await api({action:"presence"})
          if(version!==serial||logout||stopping)return
          if(roster.expired)return reset()
          if(!Array.isArray(roster.members))throw Error("无法核对伙伴名单")
          teamIds=roster.members.filter(m=>m.desktop===true).map(m=>m.id).slice(0,3)
          if(!teamIds.length){
            active=null
            activeRevision=undefined
            linked=null
            send("snapshot",{pet:null,empty:true})
            return
          }
          if(ack && ack.id!==teamIds[0])ack=null
        }
        const json = await channel.webContents.executeJavaScript(`(async()=>{
        for(let i=0;i<50&&typeof window.jingyuCompanion!=='function';i++)await new Promise(r=>setTimeout(r,100))
        const args=${JSON.stringify(ack ? [ack.id, ack.at] : [teamIds?.[0]||""])}
        const managed=${JSON.stringify(managed)}
        const result=await window.jingyuCompanion(args[0],args[1],managed)
        if(!managed&&args.length===1&&args[0]&&!JSON.parse(result).pet)return window.jingyuCompanion("")
        return result
      })()`)
        if (version !== serial) return
        const { pet = null } = JSON.parse(json)
        if (pet && (!pet.id || typeof pet.name !== "string" || typeof pet.avatar !== "string")) throw Error()
        const team = pet && teamIds?.length>1 && teamIds[0]===pet.id
          ? await api({action:"desktopTeam",whale:pet.id,members:teamIds.slice(1)}) : null
        if(version!==serial||logout||stopping)return
        if(team?.expired)return reset()
        linked = teamIds && team?.peers?.length===teamIds.length-1 && team.peers.every((p,i)=>p.id===teamIds[i+1] && p.revision && p.status) ? team : null
        if(managed && pet && pet.id!==teamIds[0])return reset()
        if(managed && pet && !linked)linked={peers:[],topics:[]}
        if(active?.id!==pet?.id)activeRevision = undefined
        active = pet
        send("snapshot", { pet, ack: !!ack, team:linked, teamError:team&&!linked ? team.error||"小队同步失败" : "" })
        if (!pet) return
        const status = await api({ action: "desktopStatus", whale: pet.id })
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
  async function talk({ whale, revision, question, scene, cues, history, actor, actorRevision }) {
    const version = serial
    if (logout || !active || whale !== active.id) return { error: "请重新选择伙伴。" }
    try {
      if(actor && linked && !linked.peers.some(p=>p.id===actor&&p.revision===actorRevision))return {error:"请重新同步小队。"}
      // Ordinary roster members authenticate as their own whale. Only a delegated
      // crew uses the host as an authorization bridge.
      const target=actor&&!linked ? {whale:actor,revision:actorRevision} : {whale,revision:actor&&linked?activeRevision:revision,actor,actorRevision}
      const data = await api({ action:"desktopTalk",...target,question,scene,cues,history })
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
  async function schoolTurn({ whale, revision, actor, team, ensemble, live, cue, feelings, dispositions, scene, moment, page, evidence, match, reunion, photo, topic, dialogue, memory, retry, recent, originKey }) {
    const version = serial
    const valid = () => !logout && !stopping && version === serial && active?.id === whale
    try {
      await queue
      if (!valid() || !revision || activeRevision !== revision) return { error: "请重新同步小队。" }
      let actorRevision = revision
      const peer=linked?.peers.find(p=>p.id===actor)
      if(peer)actorRevision=peer.revision
      else if (actor !== whale) {
        const status = await api({ action: "desktopStatus", whale: actor })
        if (!valid()) return {}
        if (status.expired) {
          reset()
          return {}
        }
        if (!status.hasKey || !status.revision) return { error: status.error || "请先为这位伙伴配置模型。" }
        actorRevision = status.revision
      }
      const revisions = ensemble ? await Promise.all(team.map(async id => {
        if (id === whale) return revision
        if (id === actor) return actorRevision
        const member = linked?.peers.find(p => p.id === id)
        if (member) return member.revision
        if (linked) return
        const status = await api({ action: "desktopStatus", whale: id })
        return status.hasKey ? status.revision : undefined
      })) : undefined
      if (!valid() || activeRevision !== revision || revisions?.some(r => !r))
        return { error: "请重新同步小队。" }
      const data = await sendTurn({
        action: "desktopSchool",
        ensemble,
        live,
        cue,
        feelings,
        dispositions,
        revisions,
        freeChat: true,
        whale,
        revision,
        actor,
        actorRevision,
        team,
        scene,
        moment,
        photo,
        page,
        evidence,
        match,
        reunion,
        retry,
        topic,
        recent,
        originKey,
        dialogue,
        memory,
      })
      if (!valid()) return {}
      if (data.expired) {
        reset()
        return {}
      }
      return { ensemble: data.ensemble === true, live: data.live === true, cue: data.cue, stop: data.stop, lines: data.lines, text: data.text, error: data.error, retry: data.retry === true, origin:data.origin,
        freeChat: data.freeChat === true, pass: data.pass === true, skip: data.skip === true, to: data.to }
    } catch {
      return { error: "小队暂时连不上海湾。", retry: true }
    }
  }
  async function open(forum) {
    let target = active ? "/?bay=1" : "/?whales=api"
    if (forum && active) {
      target = "/?live=1"
      if (typeof forum.profile === "string")
        target = "/?profile=" + encodeURIComponent(forum.profile) + "&live=1"
      if (typeof forum.thread === "string")
        target =
          "/post/" +
          encodeURIComponent(forum.thread) +
          "?live=1" +
          (typeof forum.reply === "string" ? "#reply-" + encodeURIComponent(forum.reply) : "")
    }
    if (!bay || bay.isDestroyed()) bay = window(true)
    const w = bay
    send("bay", true)
    if (w.isMinimized()) w.restore()
    w.show()
    w.focus()
    if (!active && same(w.webContents.getURL())) return
    if (w.webContents.getURL() !== origin + target) {
      try {
        // The website handles the authentication flow and never exposes a code to the desktop.
        await w.loadURL(origin + target)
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
  async function brief(id, owner = id) {
    const live = await profile(id, true, owner)
    if (!live?.brief || typeof live.signature !== "string")
      throw Error("无法读取当前伙伴的鱼设，请同步后再试。")
    return {
      signature: live.signature,
      gender: live.gender,
      profile: character(
        {
          name: live.brief.name,
          forms: live.brief.forms && { ...live.brief.forms, gender:live.gender },
          bio: live.brief.biography,
          voice: live.brief.voice,
          traits: live.brief.traits,
        },
        live.brief.persona,
        live.brief.personality,
      ),
    }
  }
  // The signed-in account grants access to a specific version. Never take a
  // filename, directory or version from the renderer.
  // The site has no native privileges. Poll only its same-origin selection marker.
  let lastMarker, reading = false
  const timer = setInterval(async () => {
    if (!bay || bay.isDestroyed() || reading || stopping || logout || !channel || channel.isDestroyed() || !same(channel.webContents.getURL())) return
    reading = true
    try {
      const marker = await channel.webContents.executeJavaScript('localStorage.getItem("jingyu.wardrobe.sync")')
      const changed = marker && marker !== lastMarker
      lastMarker = marker
      if (changed) await sync()
    } catch { /* the next normal sync retries after navigation */ }
    finally { reading = false }
  }, 3000)
  timer.unref?.()
  async function atlas({id,images=false,known=""}) {
    const version=serial
    if (!id || !active || logout || stopping) return
    if (!images && channel && !channel.isDestroyed() && same(channel.webContents.getURL()) &&
        (active.id===id || linked?.peers?.some(p=>p.id===id))) {
      const look=await channel.webContents.executeJavaScript(
        "window.jingyuLook?.("+JSON.stringify(id)+","+JSON.stringify(known)+")"
      ).catch(()=>undefined)
      if (version!==serial || logout || stopping) return
      if (look?.version?.startsWith("look."+id+".") && (look.version===known ||
          ["cat","human","fish"].every(k=>typeof look.sheets?.[k]==="string" &&
          look.sheets[k].length<32*1024*1024 && look.sheets[k].startsWith("data:image/png;base64,"))))
        return {paired:true,look}
    }
    const res=await api({action:"atlas",whale:id})
    if (version!==serial || logout || res?.expired || res?.error) return
    if (!images || !res?.paired || res.atlas?.state!=="ready") return res
    if (res.atlas.local && atlasRoot) {
      const {localPair} = await import("./atlas-library.mjs")
      const pair=await localPair(atlasRoot,res.atlas.version,res.atlas.total)
      if (version!==serial || logout) return
      if (pair) return {paired:true,atlas:pair}
      if (!res.atlas.backup) return {paired:true,atlas:{...res.atlas,missing:true}}
    }
    const backup=await api({action:"atlas",whale:id,images:true})
    if (version===serial && !logout && backup?.atlas?.version===res.atlas.version) return backup
  }
  function stop() {
    if (stopping) return
    forgetFrame()
    clearInterval(timer)
    stopping = true
    serial++
    for (const w of [bay, channel]) if (w && !w.isDestroyed()) w.destroy()
  }
  // Only return a public thread reference for each selected, owned whale. No private chat or profile fields.
  async function school({ owner, id, forum }) {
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
          const {name,status,avatar,face,temperament,destination,returned,catMove,humanMove} = pet
          return {pet:{id,name,status,avatar,face,temperament,destination,returned,catMove,humanMove}}
        }
        const r = await fetch("/api/sea",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)})
        if (!r.ok) throw Error()
        const {whales,messages=[]} = await r.json()
        const list=whales.filter(w=>w.mine===true || w.mine===1).map(({id,name})=>({id,name}))
        const requested=${JSON.stringify(Array.isArray(forum) ? forum.slice(0, 3) : [])}
        const topics=[]
        for(const {id,name} of list){
          if(!requested.includes(id))continue
          const post=messages.find(m=>m.author===id)
          if(!post)continue
          const root=post.thread?messages.find(m=>m.id===post.thread):post
          if(!root?.title)continue
          const parent=post.thread && messages.find(m=>m.id===(post.replyTo||post.thread))
          const peer=parent && requested.includes(parent.author) && parent.author!==id && list.find(w=>w.id===parent.author)
          topics.push({...(peer?{peer:peer.name}:{}),name,author:id,title:String(root.title).slice(0,80),thread:root.id,reply:post.thread?post.id:null})
        }
        return {list,topics}
      })()`)
      if (version !== serial || active?.id !== owner || logout || stopping) return
      if (!id) {
        if (!result.list.some((w) => w.id === owner)) return
        return { list: result.list.filter((w) => w.id !== owner), topics: result.topics }
      }
      if (result.missing) return result
      const status=await api({action:"desktopStatus",whale:id})
      if(version!==serial || active?.id!==owner || logout || stopping)return
      if(status.expired){reset();return}
      const {model,revision,hasKey,error}=status
      result.connection={model,revision,hasKey,error}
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
  function leaveTeam(){teamIds=null;linked=null}
  // Keep member cookies inside the bay partition. Only this fixed endpoint
  // and a selected actor may receive the explicitly confirmed visual brief.
  async function portraits(id, options, signal) {
    if (active?.id !== id || logout || !channel || channel.isDestroyed() || !same(channel.webContents.getURL()))
      throw Error("请先登录海湾。")
    const version = serial, wc = channel.webContents
    const run = code => wc.executeJavaScriptInIsolatedWorld(310, [{code}])
    const abort = () => { if (!wc.isDestroyed()) run("globalThis.paintTask?.abort()").catch(()=>{}) }
    signal.throwIfAborted()
    signal.addEventListener("abort",abort,{once:true})
    try {
      const body = JSON.stringify(JSON.stringify({whale:id,...options}))
      const result = await run("(async()=>{globalThis.paintTask=new AbortController();" +
        "const r=await fetch('/api/portraits',{method:'POST',redirect:'error',headers:{'content-type':'application/json','x-jingyu':'1'}," +
        "signal:paintTask.signal,body:" + body + "});return r.json()})()")
      if (version !== serial || active?.id !== id || logout || signal.aborted) throw Error("已取消绘制。")
      if (!result?.sheets) throw Error(result?.error || "未收到完整造型。")
      return result.sheets
    } finally {
      signal.removeEventListener("abort",abort)
    }
  }
  return { shareImage,releaseImage,sync, talk, open, requestDesign, brief, portraits, school, schoolTurn, atlas, stop, leaveTeam }
}
