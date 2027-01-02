/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS Electron main process. */
const {
  app,
  BrowserWindow,
  screen,
  Tray,
  shell,
  Menu,
  ipcMain,
  nativeImage,
  powerMonitor,
  dialog,
} = require("electron")
const path = require("node:path")
const fs = require("node:fs")
const { execFile } = require("node:child_process")
const { pathToFileURL } = require("node:url")
// Only the main process uses this opt-in key. Do not pass it to CLI helpers.
const pairKey = process.env.JINGYU_ZHIENT_API_KEY?.trim()
delete process.env.JINGYU_ZHIENT_API_KEY
const painter = require("./painter.cjs")
const { character, catConcept } = require("./generation.cjs")
let peers = new Set()
let selected = null,
  painting
const { Modes, modes, reconcileWindow } = require("./mode.cjs")
const smoke = process.argv.includes("--smoke") && !app.isPackaged
const { mac, atlasRoot, nativeTool } = require("./platform.cjs")
const checkBundle = process.argv.includes("--verify-desktop")
const verify = checkBundle || process.argv.includes("--verify-guest")
const managed = !verify && (!smoke || process.env.PET_CHECK_MANAGED==="1")
let activeIds = []
let league
const returns=require("./returning.cjs").returning(payload=>{
  if(league?.enabled()&&!locked&&!hidden&&!activity?.blocked)send("return-chat",{...payload,ids:activeIds})
})
// Only smoke fixtures may inject IDs. The installed app asks the signed-in
// bay for its roster and never restores an old launch list.
const bayTeam=smoke && process.argv.find(a=>a.startsWith("--bay-team="))
const visitingFish=bayTeam||process.argv.find(a=>a.startsWith("--local-fish="))
const twoRounds=process.argv.find(a=>a.startsWith("--local-rounds="))
const visitingPeople=twoRounds||process.argv.find(a=>a.startsWith("--local-people="))
const visitFlag=visitingFish||visitingPeople||process.argv.find(a=>a.startsWith("--local-cats="))
const trio = !managed && smoke && visitingFish && process.env.PET_CHECK_FORMS === "1" && visitFlag?.split("=")[1]?.split(",")
function partyStatus(state) {
  if(!managed && !trio)return
  fs.writeFile(path.join(app.getPath("userData"),managed||visitingFish?"local-fish.json":twoRounds?"local-rounds.json":visitingPeople?"local-people.json":"local-cats.json"),JSON.stringify({
    pid:process.pid,time:Date.now(),visible:pet?.isVisible(),state
  }),()=>{})
}
const root = __dirname
const home = pathToFileURL(path.join(root, "index.html")).href
if (smoke || verify) app.setPath("userData", fs.mkdtempSync(path.join(app.getPath("temp"), "jingyu-test-")))
if (!mac) app.setAppUserModelId("fun.deepocean.jingyu.pet")
app.enableSandbox()
let pet,
  activity,
  manualHide = false,
  tray,
  bay,
  last,
  area,
  ignoring = true,
  screenMode = "",
  watching = false,
  hidden = false,
  locked = false,
  dragging = false
const send = (type, value) => {
  if (pet && !pet.isDestroyed()) pet.webContents.send("update", type, value)
}
const trusted = (e) =>
  pet &&
  !pet.isDestroyed() &&
  e.sender === pet.webContents &&
  e.senderFrame === pet.webContents.mainFrame &&
  e.senderFrame.url === home
function display(d, dragPoint) {
  area = d.workArea
  send("area", { ...area, id: d.id, dragPoint })
  last = null
}
function show() {
  if (!pet || pet.isDestroyed() || activity?.blocked || manualHide) return
  hidden = false
  if (!smoke && !verify) pet.showInactive()
  send("hidden", false)
  if(!locked)returns.resume()
}
function modeChanged(status) {
  if (!pet || pet.isDestroyed() || tray?.isDestroyed()) return
  send("mode", status)
  tray?.setToolTip("鲸语桌宠 · " + status.label + (status.mode === "auto" ? " · " + status.category : ""))
  if (status.blocked || manualHide) {
    if(league?.enabled()&&activity.category!=="pending"&&!locked)returns.pause(activity.tag)
    if (!hidden) {
      hidden = true
      vision.suspend()
      dragging = false
      hit(false)
      send("suspend")
      send("hidden", true)
      pet.hide()
    }
  } else if (hidden) show()
  else if(!mac&&!smoke&&!verify)reconcileWindow(pet,false,false,locked)
}
async function addGame() {
  const { filePaths } = await dialog.showOpenDialog({
    title: "选择游戏本体，启动器无需添加",
    properties: ["openFile"],
    filters: [{ name: "游戏程序", extensions: [mac ? "app" : "exe"] }],
  })
  if (!filePaths.length) return
  const name = path.parse(filePaths[0]).name.toLowerCase()
  if (name && !activity.extra.includes(name)) activity.change(activity.mode, [...activity.extra, name])
}
function modeMenu() {
  return [
    ...Object.entries(modes).map(([value, label]) => ({
      label,
      type: "radio",
      checked: activity.mode === value,
      click: () => activity.change(value),
    })),
    { type: "separator" },
    ...(league?[{label:"回来时打招呼和点评",type:"checkbox",checked:league.enabled(),enabled:activeIds.length>=2,
      click:async item=>{
        if(!item.checked){league.toggle(false);returns.reset();return}
        const before=JSON.stringify(activeIds)
        const choice=await dialog.showMessageBox({type:"question",title:"回来时打招呼和点评",
          message:"让当前小队在重新出现时和你打招呼？",detail:"仅分享可识别的应用类别或游戏名。英雄联盟有结算时还会分享英雄、时长、战绩与胜负。使用桌宠 AI 额度，不截屏、不读窗口内容、不传玩家昵称。记录仅在本机。",buttons:["开启","取消"],cancelId:1,defaultId:1})
        if(choice.response===0&&before===JSON.stringify(activeIds)){league.toggle(true);modeChanged(activity.status())}
      }}]:[]),
    { label: "添加游戏程序…", click: addGame },
    ...activity.extra.map((name) => ({
      label: "移除 " + name.replaceAll("&", "&&") + (mac ? ".app" : ".exe"),
      click: () =>
        activity.change(
          activity.mode,
          activity.extra.filter((n) => n !== name),
        ),
    })),
  ]
}
function hit(enabled) {
  if (!pet || pet.isDestroyed() || ignoring === !enabled) return
  ignoring = !enabled
  pet.setIgnoreMouseEvents(ignoring)
}
function menu(opts = {}) {
  const run = (id) => () => {
    if (id === "quit") return app.quit()
    if (activity.blocked) return
    if (hidden) {
      manualHide = false
      show()
    }
    send("action", id)
  }
  const item = (label, id) => ({ label, click: run(id) })
  const sub = (label, entries) => ({
    label,
    submenu: Object.entries(entries).map(([id, name]) => item(name, id)),
  })
  const sep = { type: "separator" }
  const modeItem = { label: "显示模式 · " + modes[activity.mode], submenu: modeMenu() }
  if (activity.blocked)
    return Menu.buildFromTemplate([
      {
        label: activity.mode === "game" ? "游戏模式 · 已隐藏" : "自动识别 · " + activity.status().category,
        enabled: false,
      },
      ...modeMenu(),
      sep,
      item("退出鲸语桌宠", "quit"),
    ])
  const library = atlasRoot && path.join(atlasRoot, "library")
  const gallery = library && path.join(library,"index.html")
  const entries = [
    ...(hidden ? [item("显示伙伴", "show")] : []),
    modeItem,
    sep,
    ...(opts.playing
      ? [item("结束游戏", "end")]
      : [
          item("看看近况", "status"),
          item("聊一聊", "chat"),
          item("同屏伙伴", "school"),
          item("更多互动", "menu"),
          sub("日常动作", opts.acts || {}),
          item("CG 回顾", "gallery"),
          ...(gallery && fs.existsSync(gallery) ? [{
            label: "本地伙伴图鉴",
            click: async () => {
              if (await shell.openPath(gallery)) shell.showItemInFolder(gallery)
            },
          }] : []),
          item("归航来信", "letter"),
        ]),
    sub("快速开始", opts.games || {}),
    sep,
    item("我的海湾", "bay"),
    item("立即同步", "sync"),
    item("主动搭话设置", "talk"),
    ...(screenMode ? [item("看一眼桌面", "look")] : []),
    item(opts.pin ? "恢复自由游动" : "固定在这里", "pin"),
    item(opts.quiet ? "恢复提醒" : "免打扰", "quiet"),
    sep,
    ...(!hidden ? [item("暂时隐藏", "hide")] : []),
    item("退出鲸语桌宠", "quit"),
  ]
  return Menu.buildFromTemplate(entries.filter((i) => !i.submenu || i.submenu.length))
}
let options = {}
function trayMenu() {
  const m = menu(options)
  send("native", true)
  m.once("menu-will-close", () => send("native", false))
  tray?.popUpContextMenu(m)
}
function inspect(p, page = false, apps = "") {
  const metadata=apps==="@desktop-check"
  if ((!screenMode && !apps) || hidden || locked || (watching&&!metadata) || smoke || (warning&&!apps)) return "skip"
  if(!metadata)watching=true
  const dip = { x: area.x + Math.round(p.x), y: area.y + Math.round(p.y) }
  const point = mac ? dip : screen.dipToScreenPoint(dip)
  const mode=apps ? "photo" : page ? (mac?"front":"page") : screenMode
  const args=[mode,String(process.pid),String(point.x),String(point.y)]
  if(apps)args.push(apps)
  if (page && !mac) for (const {x,y} of (p.masks||[]).slice(0,4)) {
    const mask=screen.dipToScreenPoint({x:area.x+Math.round(x),y:area.y+Math.round(y)})
    args.push(String(mask.x),String(mask.y))
  }
  return new Promise((resolve) =>
    execFile(
      nativeTool("scene"),
      args,
      { windowsHide: true, timeout: 15000, maxBuffer: apps ? 12*1024*1024 : 256 },
      (err, out) => {
        if(!metadata)watching=false
        if (err || (!screenMode && !apps) || hidden || locked) return resolve("capture")
        if(apps)return resolve(out.trim())
        if (!page) return resolve(out.trim())
        const [tags,mark]=out.trim().split(" #")
        const [topic,frame]=tags.split("|")
        const labels=topic.split(" ")
        const keys=mac ? [labels.find(k=>k.startsWith("local-"))?.slice(6)||labels[0]] : labels
        if (!mac && !mark || ["skip","none","ocr","capture","desktop","companion"].includes(keys[0]))
          return resolve(keys[0])
        resolve({keys,mark,...(frame?{evidence:frame.split(",")}: {})})
      },
    ),
  )
}
const consentFile = () => path.join(app.getPath("userData"), "screen-mode")
function setMode(mode) {
  if (!["", "front", "whole"].includes(mode)) return
  fs.writeFileSync(consentFile(), mode)
  screenMode = mode
}
async function confirm(type, model) {
  if (smoke) return false
  const ai = type === "auto",
    whole = type === "whole"
  const message = ai
    ? "允许 " + model + " 主动搭话？"
    : whole
      ? "允许识别伙伴所在的整个屏幕？"
      : "允许识别前台窗口的可见区域？"
  const detail = ai
    ? "会发送名片、鱼设、时段和最近两句伙伴台词，使用当前模型及额度，没有每日次数上限。启用屏幕搭话后还会发送固定场景标签。"
    : "此项只授权本机截图与文字识别，不上传截图、窗口标题或原文。「一起看图」的原图分享另行授权和关闭。小队只讨论前台页面，向模型发送固定的主题和工作线索标签（如查找失败、定时器回调、两项成本的高低），全员使用 DeepSeek Flash 时伙伴们各自决定是否接话，使用主伙伴桌宠额度。聊天记录保存在本机。敏感信息过滤可能遗漏，请在处理私密资料前关闭。"
  const { response } = await dialog.showMessageBox(pet, {
    type: "question",
    message,
    detail,
    buttons: ["取消", "允许并开启"],
    cancelId: 0,
    defaultId: 0,
  })
  return response === 1
}
let pickedReference
async function chooseReference(id) {
  if (!id || id !== selected || painting) return
  const result = await dialog.showOpenDialog({
    title: "选择角色参考图", properties: ["openFile"],
    filters: [{ name: "PNG / JPEG", extensions: ["png", "jpg", "jpeg"] }],
  })
  if (result.canceled || id !== selected) return
  try {
    const file = result.filePaths[0]
    const stat = fs.lstatSync(file)
    if (!stat.isFile() || stat.size > 16 * 1024 * 1024) throw Error()
    const img = nativeImage.createFromBuffer(fs.readFileSync(file))
    if (img.isEmpty()) throw Error()
    const {width, height} = img.getSize()
    const clean = Math.max(width, height) > 1536 ? img.resize(width > height ? { width: 1536 } : { height: 1536 }) : img
    const token = require("node:crypto").randomUUID()
    pickedReference = { id, token, png: clean.toPNG() }
    return { token, preview: clean.resize(width > height ? { width: 144 } : { height: 144 }).toDataURL() }
  } catch { return { error: "请选择可读取的 PNG 或 JPEG，最大 16 MB。" } }
}
function compactReference(png) {
  const image = nativeImage.createFromBuffer(png)
  const {width,height} = image.getSize()
  for (const side of [1024,768,512,384]) {
    const size = Math.min(side,Math.max(width,height))
    const jpg = image.resize(width > height ? {width:size} : {height:size}).toJPEG(84)
    if (jpg.length <= 175000) return "data:image/jpeg;base64," + jpg.toString("base64")
  }
  throw Error("参考图过大，请换一张。")
}
async function paint(data) {
  const id = data?.id ?? null
  const owner = data?.owner ?? id
  if (
    owner !== id &&
    (!owner || !id || data.import || data.outfit || !["cat", "fish", "daily", "auto"].includes(data.kind))
  )
    return { error: "请重新选择伙伴。" }
  const host=selected
  const importing=id && id===owner && (data.kind==="importSet" || data.import)
  const owned=importing && host && id!==host && !peers.has(id) && (await bay.school({owner:host,id}))?.pet?.id===id
  const allowed=()=>host===selected && (owner===selected || (importing && (peers.has(id) || owned)))
  if (painting || !allowed()) return { error: "请等待当前任务完成，或重新选择伙伴。" }
  const job = (painting = new AbortController())
  try {
    if (data.kind === "importSet" && id && id === owner) {
      const result = await dialog.showOpenDialog({
        title: "导入三形态套装", properties: ["openFile"],
        filters: [{ name: "鲸语套装", extensions: ["jingyu"] }],
      })
      if (result.canceled || !allowed() || job.signal.aborted) return { error: "已取消导入。" }
      try {
        const file = result.filePaths[0]
        const stat = fs.lstatSync(file)
        if (!stat.isFile() || stat.size > 64 * 1024 * 1024) throw Error()
        const bundle = JSON.parse(fs.readFileSync(file, "utf8"))
        const legacy = bundle.format === "jingyu-1"
        if (!legacy && bundle.format !== "jingyu-2") throw Error()
        if (!legacy && (bundle.whale !== id || !Number.isSafeInteger(bundle.at)))
          return { error: "这套造型属于其他伙伴，请切换到原伙伴后导入。" }
        const sheets = {}
        for (const k of ["cat","human","fish"]) {
          const src = bundle[k]
          if (typeof src !== "string" || !src.startsWith("data:image/png;base64,")) throw Error()
          const png = Buffer.from(src.slice(22), "base64")
          if (png.readUInt32BE(0) !== 0x89504e47 || png.readUInt32BE(16) > 2560 || png.readUInt32BE(20) > 2560) throw Error()
          sheets[k] = src
        }
        const personality = typeof bundle.personality === "string" ? bundle.personality.slice(0,240) : ""
        if (legacy) {
          const icon = nativeImage.createFromDataURL(sheets.cat)
          if (icon.isEmpty()) throw Error()
          const choice = await dialog.showMessageBox({
            title: "确认旧套装归属", type: "question",
            icon: icon.crop({x:0,y:0,width:Math.floor(icon.getSize().width/4),height:Math.floor(icon.getSize().height/4)}).resize({width:128}),
            message: "旧套装没有伙伴信息，确认给「" + String(data.name || id).slice(0,60) + "」添加这套造型？",
            buttons: ["取消","确认导入"], defaultId:0, cancelId:0,
          })
          if (!allowed() || job.signal.aborted || choice.response !== 1) return { error: "已取消导入。" }
        }
        return { sheets, signature: legacy ? "import" : "look."+id+"."+bundle.at, green: bundle.green === true, personality }
      } catch { return { error: "请使用包含三张动作图的鲸语套装。" } }
    }
    if (data.import) {
      const result = await dialog.showOpenDialog({
        title: "导入 4 × 4 透明动作图",
        properties: ["openFile"],
        filters: [{ name: "PNG", extensions: ["png"] }],
      })
      if (result.canceled || !allowed() || job.signal.aborted) return { error: "已取消导入。" }
      return { src: painter.png(result.filePaths[0]), signature: "import" }
    }
    if (!smoke) return { error: "请在海湾管理造型。" }
    const { signature, profile, gender } = id
      ? await bay.brief(id, owner)
      : { signature: "guest", profile: character({ name: "访客" }, data.persona, "balanced") }
    const outfit = typeof data.outfit === "string" ? data.outfit.trim().slice(0, 120) : ""
    if (["男", "女", "中性", "未指定"].includes(data.gender)) profile.gender = data.gender
    const appearance = typeof data.appearance === "string" ? data.appearance.trim().slice(0,400) : ""
    if (appearance) profile.appearance = appearance
    const picked = data.token && pickedReference?.id === id && pickedReference.token === data.token ? pickedReference.png : null
    if (data.token && !picked) return { error: "请重新选择参考图。" }
    const cat = data.kind === "cat" ? catConcept(profile) : null
    const day = data.kind === "daily" ? data.day : null
    if (data.kind === "daily" && (!id || !/^\d{4}-\d{2}-\d{2}$/.test(day)))
      return { error: "请同步伙伴和日期。" }
    const fish = data.kind === "fish"
    const reference = picked || (outfit || day || (fish && data.reference) ? painter.referenceImage(data.reference) : null)
    if (!id && !profile.persona && !outfit) return { error: "请写一句人物设定。" }
    if (data.expected && data.expected !== signature) return { error: "鱼设已更新，请重新同步。" }
    if (job.signal.aborted || selected !== owner) return { error: "伙伴已切换。" }
    if (data.kind === "set") {
      if (!id || id !== owner) return {error:"请先选择自己的伙伴。"}
      const options = {
        appearance,
        gender: data.gender || gender || "未指定", personality: data.personality || profile.voice,
        first: data.first || "cat", reference,
      }
      if (!smoke) {
        const { response } = await dialog.showMessageBox(pet, {
          type: "question", message: "绘制小鱼、小猫和人形？",
          detail: "鲸语不收费。Zhient 会收到性别、性格、外貌提示词、造型与动作描述" + (reference ? "及所选参考图" : "") + (pairKey ? "。将使用本机接口额度，取消或失败也可能产生渠道费用。" : "。由海湾测试画室转交，完成后保存到本机。"),
          buttons: ["取消", "开始绘制"], defaultId: 0, cancelId: 0,
        })
        if (response !== 1 || job.signal.aborted || selected !== id) return { error: "已取消绘制。" }
      }
      const { drawSet } = await import("./atlas-zhient.mjs")
      const sheets = smoke
        ? await require("./test/smoke.cjs").set(drawSet, profile.forms, job.signal, options)
        : pairKey ? await drawSet(profile.forms, job.signal, pairKey, options)
        : await bay.portraits(id, { ...options, reference: reference ? compactReference(reference) : "" }, job.signal)
      if (job.signal.aborted || selected !== id) return { error: "已取消绘制。" }
      if ((await bay.brief(id)).signature !== signature) return { error: "鱼设已更新，已保留旧造型。" }
      if (job.signal.aborted || selected !== id) return { error: "已取消绘制。" }
      pickedReference = undefined
      return { sheets, signature, green: true }
    }
    const src = smoke
      ? require("./test/smoke.cjs").draw(profile, outfit, reference, data.kind)
      : await painter.draw(profile, job.signal, outfit, reference, { cat, day, fish })
    if (job.signal.aborted || selected !== owner) return { error: "已取消绘制。" }
    return { src, signature, cat }
  } catch (e) {
    return {
      error: job.signal.aborted
        ? "已取消绘制。"
        : /^(Codex|请|已|无法读取|没有|绘制|此账号|画室|未完成整套)/.test(e.message)
          ? e.message
          : data.kind === "set" ? "绘制未完成，请检查 Zhient 配置和网络，已保留旧造型。" : "未完成绘制，请检查网络和 Codex 登录。",
    }
  } finally {
    if (painting === job) painting = null
  }
}
// Opt-in local observation of the just-displayed automatic desktop chat.
// No pixels, OCR, access tokens, window titles or historical messages are logged.
const {createVision,scopeKey}=require("./vision.cjs")
let viewReportUntil=managed&&!smoke&&process.argv.includes("--report-desktop-chat")?Date.now()+120*60*1000:0
let reportedRounds=0
function viewReport(event,value){
  if(Date.now()<viewReportUntil)console.log("VIEW "+JSON.stringify({at:Date.now(),event,value}))
}
let warning
function notifyDesktop(){
  if(warning||!pet?.isVisible()||hidden||locked||activity?.blocked)return false
  const ticket=Date.now()
  return new Promise(resolve=>{
    const timer=setTimeout(()=>finish(false),8500)
    function finish(allowed,masks){
      clearTimeout(timer)
      warning=null
      resolve(allowed&&Date.now()-ticket>=4950&&pet&&!pet.isDestroyed()&&pet.isVisible()&&!hidden&&!locked&&!activity?.blocked&&{masks})
    }
    warning={ticket,finish}
    viewReport("countdown",5)
    send("desktop-notice",ticket)
  })
}
const vision = createVision({
  dialog,clipboard:require("electron").clipboard,nativeImage,
  settings:path.join(app.getPath("userData"),"vision-settings.json"),
  window:()=>pet, bay:()=>bay, blocked:()=>hidden||locked||!!activity?.blocked,
  capture:async(p,apps)=>{
    const value=mac?"skip":await inspect(p,true,apps)
    if(apps==="@desktop")viewReport("capture",value.includes(" ")?"ok":(["private","large","skip","ocr","capture"].includes(value)?value:"error"))
    return value
  },
  announce:notifyDesktop,report:viewReport,
})
ipcMain.handle("ask", async (e, name, data) => {
  if (!trusted(e)) return
  switch (name) {
    case "chooseReference": return smoke ? chooseReference(data?.id) : undefined
    case "clearReference": pickedReference = undefined; return
    case "paint":
      return paint(data)
    case "atlas":
      return bay.atlas(data)
    case "vision": {
      const result=await vision.handle(data).catch(()=>({error:"无法读取图片，请选择 8 MB 内的 PNG、JPEG 或 WebP。"}))
      if(data?.op==="scope"&&data.team?.length>=2&&Date.now()<viewReportUntil)viewReport("scope",{mode:result,key:scopeKey(data),count:data.team.length})
      if(data?.op==="auto"&&!result?.unchanged)viewReport("ready",!!result?.photo)
      if(data?.op==="check"&&!result?.same)viewReport("context","changed")
      return result
    }
    case "schoolTurn": {
      if((data.match||data.reunion)&&(!league?.enabled()||locked||data.whale!==selected||
        JSON.stringify([...activeIds].sort())!==JSON.stringify([...data.team].sort())))return {}
      const reply=await bay.schoolTurn(data)
      if(data.photo&&data.ensemble)viewReport("turn",{count:reply?.lines?.length||0,live:!!reply?.live,stop:reply?.stop,failed:!!reply?.error,retry:!!reply?.retry})
      return reply
    }
    case "school":
      return bay.school(data)
    case "talk":
      return bay.talk(data)
    case "auto":
      return confirm("auto", data)
    case "page": return inspect(data,true)
    case "inspect":
      return inspect(data)
    case "screen":
      if (data === "" || (data === "front" && screenMode === "whole") || (await confirm(data))) setMode(data)
      return screenMode
    case "local-cats":
      if(managed ? !activeIds.length : !trio)return
      try {
        const {localCats}=await import("./atlas-library.mjs")
        return await localCats(atlasRoot,managed?activeIds:trio,managed||visitingFish?"whale":visitingPeople?"human":"cat")
      } catch {
        if (!managed && !bayTeam) partyStatus("missing")
        return
      }
    case "init":
      return {
        managed,localCats:!!trio,localFish:managed||!!trio&&!!visitingFish,bayTeam:managed||!!trio&&!!bayTeam,localPeople:!!trio&&!!visitingPeople,twoRounds:!!trio&&!!twoRounds,
        screenMode,
        canCapture: !mac,
        reportView: Date.now()<viewReportUntil,
        reader: app.accessibilitySupportEnabled,
        smoke,
        area,
        mode: activity.status(),
        openLooks: process.argv.includes("--open-looks") && !verify,
        courierRun: process.argv.includes("--courier-run") && !verify,
        keepSchool: process.argv.includes("--keep-school"),
        catParty: process.argv.includes("--cat-party") && !verify && !smoke,
        schoolDemo: process.argv.includes("--school-demo") && !verify && !smoke,
      }
  }
})
ipcMain.on("command", (e, name, data) => {
  if (!trusted(e)) return
  switch (name) {
    case "desktop-ready":
      if(warning&&warning.ticket===data?.ticket)warning.finish(data.ready===true,data.masks)
      break
    case "match-report":
      if(process.argv.includes("--report-match")&&league?.enabled())console.log("MATCH "+JSON.stringify(data))
      break
    case "view-speech":
      if(typeof data?.name==="string"&&typeof data.text==="string"&&data.text.length<=120)viewReport("speech",{name:data.name,text:data.text,first:!!data.first})
      break
    case "view-end":
      viewReport("end",{count:data?.count,complete:data?.complete===true,why:data?.why})
      if(data?.complete&&data.count>=2&&++reportedRounds>=3)viewReportUntil=0
      break
    case "party-status":
      partyStatus(data)
      break
    case "leave-team":
      if(managed)return
      bay.leaveTeam()
      break
    case "hit":
      hit(!hidden && data)
      break
    case "drag":
      dragging = !hidden && (data === "team" ? "team" : !!data)
      break
    case "mode":
      if (!smoke && !verify) activity.change(data)
      break
    case "addGame":
      if (!smoke && !verify) addGame()
      break
    case "cancelPaint":
      painting?.abort()
      break
    case "design":
      bay.requestDesign(data)
      break
    case "sync":
      bay.sync(data)
      break
    case "forum":
      bay.open(data || {})
      break
    case "bay":
      bay.open()
      break
    case "quit":
      app.quit()
      break
    case "viewport":
      if (area.x === data.originX && area.y === data.originY) {
        const { x, y, width, height } = data.bounds
        const prior = pet.getBounds()
        if (prior.width === width && prior.height === height) pet.setPosition(area.x + x, area.y + y)
        else pet.setBounds({ x: area.x + x, y: area.y + y, width, height })
      }
      break
    case "focus":
      if (pet.isFocusable() !== data) pet.setFocusable(data)
      if (data && !smoke && !hidden) pet.focus()
      break
    case "hide":
      manualHide = true
      modeChanged(activity.status())
      break
    case "menu":
      options = data
      break
    case "native":
      trayMenu()
      break
    case "monitor": {
      const d = screen.getAllDisplays().find((d) => d.id === data)
      if (d) display(d)
      break
    }
  }
})
async function start() {
  const test = smoke ? require("./test/smoke.cjs") : null
  const origin = smoke ? await test.fixture() : "https://101.37.15.189"
  if (!smoke && fs.existsSync(consentFile())) {
    const mode = fs.readFileSync(consentFile(), "utf8")
    if (["front", "whole"].includes(mode)) screenMode = mode
  }
  const icon = nativeImage
    .createFromPath(path.join(root, "assets/blue.png"))
    .resize({ width: 32, height: 32 })
  if (mac) Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "鲸语桌宠", submenu: [{ role: "quit" }] }, { role: "editMenu" }
  ]))
  if (!smoke && !verify) tray = new Tray(mac ? icon.resize({ width: 18, height: 18 }) : icon)
  tray?.setToolTip("鲸语桌宠 · 右键打开菜单")
  tray?.on("right-click", trayMenu)
  tray?.on("click", () => {
    if (activity.blocked) trayMenu()
    else if (hidden) {
      manualHide = false
      show()
    } else send("action", "menu")
  })
  area = screen.getPrimaryDisplay().workArea
  pet = new BrowserWindow({
    x: area.x + area.width - 258,
    y: area.y + area.height - 196,
    width: 212,
    height: 196,
    focusable: false,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    resizable: false,
    maximizable: false,
    minimizable: mac,
    fullscreenable: false,
    icon,
    title: "鲸语桌宠",
    webPreferences: {
      preload: path.join(root, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      offscreen: smoke && !!process.env.PET_RECORD_PLAY,
      devTools: !app.isPackaged,
    },
  })
  if (mac) {
    pet.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true })
  } else pet.removeMenu()
  activity = new Modes(path.join(app.getPath("userData"), "display-mode.json"), modeChanged)
  if(!mac&&managed&&!smoke)league=require("./league.cjs").monitor({
    file:path.join(app.getPath("userData"),"league-review.json"),
    ready:()=>!locked&&!!pet&&!pet.isDestroyed(),
    deliver:match=>returns.result(match)
  })
  const timers = []
  const stopTimers = () => {
    hidden = true
    for (const timer of timers.splice(0)) clearInterval(timer)
  }
  app.on("before-quit", () => {
    stopTimers()
    painting?.abort()
    returns.reset()
    league?.stop()
    bay?.stop()
    activity.stop()
  })
  if (smoke || verify) activity.blocked = false
  pet.setIgnoreMouseEvents(true)
  pet.webContents.on("will-navigate", (e) => e.preventDefault())
  pet.webContents.setWindowOpenHandler(() => ({ action: "deny" }))
  pet.on("blur", () => {
    if (!pet.isDestroyed() && pet.isFocusable() && !painting) send("blur")
  })
  pet.once("closed", () => {
    stopTimers()
    app.quit()
  })
  pet.webContents.on("render-process-gone", () => app.quit())
  let guest = false
  bay = require("./bay.cjs")(
    origin,
    (type, value) => {
      if (type === "snapshot") {
        const id = value.pet?.id ?? null
        const ids=id ? [id,...(value.team?.peers||[]).map(p=>p.id)] : []
        const changed=JSON.stringify(ids)!==JSON.stringify(activeIds)
        activeIds=ids
        league?.roster(activeIds)
        if(changed){
          returns.reset()
          if(process.argv.includes("--report-match"))console.log("RETURN",activeIds.length,league?.enabled())
          if(league?.enabled()){
            if(hidden||activity.blocked||locked)returns.pause(locked?undefined:activity.tag)
            else returns.resume()
          }
        }
        if (id !== selected) { painting?.abort(); pickedReference = undefined }
        peers=new Set(value.team?.peers?.map(p=>p.id) || [])
        selected = id
        if (!id) guest = true
      }
      send(type, value)
    },
    smoke || verify,
    bayTeam && trio,
    managed,
  )
  await pet.loadURL(home)
  const layout = () => display(screen.getDisplayMatching(area))
  for (const event of ["display-added", "display-removed", "display-metrics-changed"])
    screen.on(event, layout)
  const update = () =>
    send("idle", {
      seconds: powerMonitor.getSystemIdleTime(),
      reader: app.accessibilitySupportEnabled,
      displays: screen.getAllDisplays().map((d) => ({ id: d.id, name: d.label || String(d.id) })),
    })
  update()
  layout()
  if (smoke) {
    await test.run(pet, bay, activity)
    return
  }
  if (checkBundle) {
    activity.notify = () => {} // Check the helper without hiding the test window.
    activity.start()
    send("snapshot", { pet: null })
    for (let attempt = 0; attempt < 60; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 150))
      const content = await pet.webContents.executeJavaScript("document.body.innerText")
      if (content.includes("登录海湾")) send("action", "deck")
      if (!content.includes("海湾游乐岛") || !content.includes("专属画册")) continue
      if (["pending", "failed"].includes(activity.category)) continue
      const ready = await pet.webContents.executeJavaScript(
        'document.querySelectorAll("canvas[data-form]").length === 3 && document.querySelectorAll("button.game:not(.surprise)").length === 7'
      )
      if (!ready) continue
      const image = await pet.webContents.capturePage(undefined, { stayHidden: true })
      if (image.isEmpty()) continue
      if (process.env.JINGYU_DECK) fs.writeFileSync(process.env.JINGYU_DECK, image.toPNG())
      activity.stop()
      console.log("Desktop OK", activity.category, process.platform, process.arch, app.getVersion(), image.getSize())
      app.exit(0)
      return
    }
    activity.stop()
    throw Error("Desktop verification failed, foreground helper: " + activity.category)
  }
  if (verify) {
    setTimeout(() => app.exit(4), 30000)
    await bay.sync()
    for (let i = 0; i < 60; i++) {
      const ready = await pet.webContents.executeJavaScript('document.body.innerText.includes("登录海湾")')
      if (ready) break
      if (i === 59) throw Error("The guest prompt did not render")
      await new Promise((r) => setTimeout(r, 100))
    }
    console.log("Guest snapshot:", guest)
    app.exit(guest ? 0 : 3)
    return
  }
  hidden = true
  send("hidden", true)
  activity.start()
  for (const event of ["suspend", "lock-screen"])
    powerMonitor.on(event, () => {
      if(league?.enabled())returns.pause()
      locked = true
      vision.suspend()
      send("suspend")
    })
  for (const event of ["resume", "unlock-screen"])
    powerMonitor.on(event, () => {
      locked = false
      if(!hidden&&!activity.blocked)returns.resume()
      bay.sync()
    })
  timers.push(
    setInterval(() => {
      if (hidden || locked || pet.isDestroyed()) return
      const p = screen.getCursorScreenPoint(),
        x = p.x - area.x,
        y = p.y - area.y
      if (!last || last.x !== x || last.y !== y) {
        last = { x, y }
        send("pointer", last)
        if (x < 0 || x >= area.width || y < 0 || y >= area.height) {
          if (!dragging) hit(false)
          else if (dragging !== "team") {
            const d = screen.getDisplayNearestPoint(p)
            if (d.id !== screen.getDisplayMatching(area).id)
              display(d, { x: p.x - d.workArea.x, y: p.y - d.workArea.y })
          }
        }
      }
    }, 25),
  )
  timers.push(
    setInterval(() => {
      update()
      if (!mac) reconcileWindow(pet, activity.blocked || hidden, manualHide, locked)
    }, 1500),
    setInterval(() => bay.sync(), 60000),
  )
  bay.sync()
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on("second-instance", (_event, argv) => {
    if(argv.includes("--refresh-vision")){
      if(!mac&&managed&&!smoke){
        vision.reload()
        send("reload-vision")
      }
      return
    }
    if(argv.includes("--tour")){
      if (!manualHide && !locked && !activity?.blocked) send("action","tour")
      return
    }
    if(argv.includes("--open-looks")){
      if (!manualHide && !locked && !activity?.blocked) send("action","looks")
      return
    }
    if((managed||bayTeam)&&argv.includes("--school-chat")){
      if (!manualHide && !locked && !activity?.blocked) send("school-chat")
      return
    }
    if (trio && argv.includes(visitFlag)) {
      send("replay-trio")
      return
    }
    if (argv.includes("--cat-party")) {
      send("cat-party")
      return
    }
    if (argv.includes("--school-meet")) {
      if (!manualHide && !locked && !activity?.blocked) send("school-meet")
      return
    }
    if (argv.includes("--school-demo")) {
      if (!manualHide && !locked && !activity?.blocked) send("school-demo")
      return
    }
    if (pet && activity && !activity.blocked) {
      manualHide = false
      show()
      send("action", "status")
    }
  })
  app
    .whenReady()
    .then(start)
    .catch((err) => {
      console.error(err)
      app.exit(1)
    })
}
