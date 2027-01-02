/* eslint-disable @typescript-eslint/no-require-imports -- Loaded by the Electron main process. */
const { app } = require("electron")
const assert = require("node:assert/strict")
const path = require("node:path")
const fs = require("node:fs")
const { createServer } = require("node:http")
const { once } = require("node:events")
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const output = path.resolve(__dirname, "../../../outputs/windows-qa")
const site = path.resolve(output, "../aliyun/site/public")
const qaNames = process.env.PET_RECORD_PLAY ? JSON.parse(process.env.PET_QA_NAMES || "[]") : []
let server,
  fail = false,
  signedIn = true,
  id = "one",
  seen = false,
  revision = "r1",
  profiles = 0,
  turns = 0
let hiddenIds=[]
const studioJobs = []
let queuedPair = null, downloads = 0
let draws = 0,
  persona = "蓝色头发，喜欢观察星空的天文学家",
  rejectArt = false
exports.draw = (profile, outfit, reference, kind) => {
  if (kind) studioJobs.push([profile.name, kind])
  if (kind === "fish") return require("../painter.cjs").png(path.resolve(__dirname,"../art/mist.png"))
  if (kind === "auto") {
    assert.equal(profile.persona,profile.name==="红珊瑚"?"开朗的小猫":"慵懒的小布偶猫")
    return require("../painter.cjs").png(path.resolve(__dirname, "../art/mist.png"))
  }
  if (kind === "cat" || kind === "daily") {
    if (kind === "daily") assert(Buffer.isBuffer(reference))
    return require("../painter.cjs").png(
      path.resolve(
        __dirname,
        kind === "cat"
          ? profile.name === "星砂"
            ? "../art/cat-rag.png"
            : "../art/cat-cow.png"
          : "../art/cat-guide.png",
      ),
    )
  }
  if (outfit) {
    assert.equal(outfit, "海盐水手服")
    assert(Buffer.isBuffer(reference) && reference.length > 4000)
  }
  assert.equal(profile.persona, persona)
  assert(!JSON.stringify(profile).includes("not for the renderer"))
  draws++
  return require("../painter.cjs").png(
    path.resolve(
      __dirname,
      rejectArt
        ? "../assets/blue.png"
        : draws > 1
          ? process.env.PET_RUN_ATLAS || "../art/drum.png"
          : "../art/mist.png",
    ),
  )
}
let setCalls = 0, invalidSet = false
exports.set = async (drawSet, forms, signal, settings) => {
  return drawSet(forms, signal, "fixture", settings, async (url, options) => {
    setCalls++
    assert.equal(options.redirect, "error")
    assert.equal(options.headers.authorization, "Bearer fixture")
    if (setCalls === 1) { assert(settings.reference?.length > 1000); assert.equal(settings.appearance,"海蓝领巾") }
    const prompt = options.body.get("prompt")
    assert(prompt.includes("女") && !prompt.includes(persona))
    const kind = prompt.includes("forked whale tail") ? "fish" : prompt.includes("same original kitten") ? "cat" : "human"
    const file = invalidSet && kind === "fish" ? path.resolve(__dirname, "../assets/blue.png")
      : process.env.PET_CHECK_ATLAS === "accept" ? path.resolve(output, "../" + kind + ".original")
      : path.resolve(__dirname, "../art", {cat:"cat-cow.png",human:"drum.png",fish:"mist.png"}[kind])
    return Response.json({ data: [{ b64_json: fs.readFileSync(file).toString("base64") }] })
  })
}
exports.fixture = async () => {
  fs.mkdirSync(output, { recursive: true })
  assert(
    fs.existsSync(path.join(site, "index.html")),
    "Run npm --prefix standalone run build before smoke testing",
  )
  server = createServer(async (req, res) => {
    const file = req.url.split("?")[0]
    if (file === "/api/portraits" && req.method==="POST") {
      assert.equal(req.headers.origin,"http://"+req.headers.host)
      assert.equal(req.headers["x-jingyu"],"1")
      let body = ""
      for await (const chunk of req) body += chunk
      const input = JSON.parse(body)
      assert.equal(input.whale,id)
      assert.equal(input.appearance,"蓝色水手领")
      assert(!body.includes(persona) && !input.key)
      return res.end(JSON.stringify({sheets:{cat:"cat",fish:"fish",human:"human"}}))
    }
    if (file === "/api/sea") {
      if (req.method === "GET") {
        res.setHeader("content-type", "application/json")
        return res.end(
          JSON.stringify({
            whales: [
              { id, name: "小浪花", mine: 1 },
              { id: "coral", name: "红珊瑚", mine: 1 },
              { id: "friend", name: "星砂", mine: true, bio: "private" },
              { id: "other", name: "其他人的鲸鱼", mine: 0 },
            ],
            messages: [
              { id: "t", author: "other", title: "晴天出海", body: "not for the renderer" },
              { id: "r", author: "friend", thread: "t", body: "not for the renderer" },
            ],
          }),
        )
      }
      assert.equal(req.headers["x-jingyu"], "1")
      let body = ""
      for await (const chunk of req) body += chunk
      const query = JSON.parse(body)
      res.setHeader("content-type", "application/json")
      if (fail) return res.writeHead(503).end()
      if (!signedIn) return res.writeHead(401).end()
      const send = (obj) => res.end(JSON.stringify(obj))
      if(query.action==="presence"){
        const ids=process.argv.find(a=>a.startsWith("--bay-team=")).split("=")[1].split(",")
        return send({members:ids.map((id,i)=>({id,desktop:!hiddenIds.includes(id),forum:i!==1}))})
      }
      if(query.action==="desktopResident" && query.whale!==id){
        return send({pet:{id:query.whale,name:"新主角",face:2,status:"在家休息",temperament:"calm"}})
      }
      if (query.action === "atlas") {
        if (!queuedPair) return send({ paired: false, atlas: null })
        const { cat, human, ...meta } = queuedPair
        if (query.images) downloads++
        return send({ paired: true, atlas: query.images ? queuedPair : meta })
      }
      if (query.action === "home") {
        if (query.whale === "coral")return send({card:{id:"coral",name:"红珊瑚"},persona:"开朗的小猫"})
        if (query.whale === "friend")
          return send({ card: { id: "friend", name: "星砂" }, persona: "慵懒的小布偶猫" })
        profiles++
        assert.equal(query.whale, id)
        return send({
          card: { id, name: "小浪花", voice: "好奇", traits: "探索" },
          persona,
          ...(process.env.PET_CHECK_ATLAS ? { identity: { forms: {
            cat: "像素奶牛猫", human: "像素星空水手", catPose: "跳", humanPose: "跑",
          } } } : {}),
          pairs: ["not for the renderer"],
        })
      }
      if (query.action === "desktopStatus") return send(query.whale==="friend"?{model:"second",hasKey:true,revision:"second-key"}:{ model: "mock", hasKey: true, revision })
      if(query.action==="desktopTeam"){
        if(!process.env.PET_CHECK_MANAGED)assert.equal(query.whale,id)
        const peers=query.members.map((peer,i)=>({
          id:peer,connection:{revision:"peer-"+peer,hasKey:true,model:"model-"+peer},name:qaNames[i+1] || ["多一勺","再来一颗"][i],revision:"peer-"+peer,
          status:i?"正在旅行":"在家休息",activity:i?"读书":"吹海风",temperament:"calm"
        }))
        return send({peers,topics:[id,...query.members].map((author,i)=>({author,thread:"thread"+i,title:"帖子"+i}))})
      }
      if (query.action === "desktopSchool") {
        assert.equal(query.whale, id)
        assert.equal(query.actorRevision,process.env.PET_CHECK_FORMS && query.actor!==id ? "peer-"+query.actor : query.actor==="friend"?"second-key":revision)
        assert(query.team.includes(query.actor))
        assert.equal(query.freeChat,true)
        if(query.scene==="page"){
          assert.deepEqual(query.memory,[])
          assert(!body.includes("LOCAL_ONLY"))
          assert.equal(query.page.length,1)
        }
        if(query.dialogue.length>=3)return send({pass:true})
        if (process.env.PET_RECORD_PLAY) {
          const lines = ["毛线球往左边跑啦，谁来接一下？", "接到了！看我把它传给对面。", "慢一点嘛，我尾巴都要绕进去了。"]
          assert(query.dialogue.every((line,i)=>line.id===query.team[i] && line.text===lines[i]))
          return send({text:lines[query.dialogue.length],freeChat:true})
        }
        assert(query.dialogue.every((line, i) => line.text.endsWith("turn" + i)))
        assert(!body.includes("not for the renderer"))
        return send({
          freeChat:true,
          text: process.env.PET_CHECK_AUTO==="natural" ? "turn"+query.dialogue.length : [query.actor, query.topic, query.scene, "turn" + query.dialogue.length].join(" "),
        })
      }
      if (query.action === "desktopTalk" && query.whale==="friend"){
        assert.equal(query.revision,"second-key")
        assert.deepEqual(query.history,[])
        return send({text:"星砂的独立回复"})
      }
      if (query.action === "desktopTalk") {
        assert.equal(query.whale, id)
        assert.equal(query.revision, revision)
        assert.equal(query.scene, "idle")
        assert.deepEqual(query.cues, [])
        if(process.env.PET_CHECK_FORMS){
          assert.equal(query.actorRevision,query.actor?"peer-"+query.actor:undefined)
          assert.deepEqual(query.history,[])
          return send({text:"reply-"+(query.actor||id)})
        }
        if (turns === 1) assert.equal(query.history.at(-1).text, "陪我看海吗？")
        turns++
        return send({ text: query.question ? "好呀！" : "陪我看海吗？" })
      }
      assert.equal(query.action, process.env.PET_CHECK_MANAGED?"desktopResident":"companion")
      if (query.whale === "coral")return send({pet:{id:"coral",name:"红珊瑚",face:5,status:"在家休息",temperament:"lively"}})
      if (query.whale === "friend") {
        assert.deepEqual(query, { action: "companion", whale: "friend" })
        return send({ pet: { id: "friend", name: "星砂", face: 2, status: "在家休息", temperament: "calm" } })
      }
      if (query.viewed !== undefined) {
        assert.equal(query.whale, "one")
        assert.equal(query.viewed, 12345)
        seen = true
      }
      return send({
        pet: {
          id,
          name: qaNames[0] || "小浪花",
          face: 1,
          activity: "收拾小贝壳",
          greeting: "嗨",
          again: "再来一次",
          status: process.env.PET_RECORD_PLAY ? "正在旅行" : id === "one" ? "在家休息" : "在家睡觉",
          temperament: "curious",
          action: "swim",
          returned: seen ? undefined : { at: 12345, place: "泡泡湾", item: "彩虹贝" },
        },
      })
    }
    if (!/^\/(|buddy\d\.svg|assets\/[\w-]+\.(js|css)|favicon\.svg|blue-spout\.png)$/.test(file))
      return res.writeHead(404).end()
    const target = path.join(site, file === "/" ? "index.html" : file)
    if (!fs.existsSync(target)) return res.writeHead(404).end()
    res.setHeader(
      "content-type",
      {
        ".js": "text/javascript",
        ".css": "text/css",
        ".html": "text/html",
        ".svg": "image/svg+xml",
        ".png": "image/png",
      }[path.extname(target)],
    )
    res.end(fs.readFileSync(target))
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  return "http://127.0.0.1:" + server.address().port
}
exports.run = async (pet, bay, activity) => {
  const errors = []
  pet.webContents.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message+" at "+e.sourceId+":"+e.lineNumber)
  })
  const js = (code) => pet.webContents.executeJavaScript(code)
  const read = (code) => js("(( {s,chat,stage,action,pointer,activity} )=>(" + code + "))(window.fixture)")
  const act = (id) => read("action(" + JSON.stringify(id) + ")")
  const until = async (test) => {
    for (let i = 0; i < 100; i++) {
      if (await test()) return
      await wait(60)
    }
    const positions=await read("({pointer:s.pointer,area:s.area,poses:[s,...s.school.members].map(({x,y,dy,right})=>({x,y,dy,right}))})").catch(()=>null)
    throw Error("Timeout: " + test + " jobs="+JSON.stringify(studioJobs)+" " + errors.join() + JSON.stringify(positions))
  }
  const shot = async (name, rect) => {
    await wait(180)
    await pet.webContents.capturePage(rect, { stayHidden: true })
    await wait(120)
    const image = await pet.webContents.capturePage(rect, { stayHidden: true })
    assert(!image.isEmpty())
    fs.writeFileSync(path.join(output, name + ".png"), image.toPNG())
  }
  const panelShot = async (name) => {
    await wait(100)
    const rect = await read("s.panel.getBoundingClientRect().toJSON()")
    assert(rect.x >= 0 && rect.y >= 0)
    await shot(name, {
      x: Math.floor(rect.x) - 6,
      y: Math.floor(rect.y) - 6,
      width: Math.ceil(rect.width) + 12,
      height: Math.ceil(rect.height) + 12,
    })
  }
  try {
    await until(() => js("!!window.fixture"))
    await read("s.close()")
    if (process.env.PET_CHECK_ARCADE === "1") {
      await require("./arcade.cjs").check(pet,read,until,shot)
      assert.deepEqual(errors, [])
      return app.exit(0)
    }
    if (process.env.PET_CHECK_FORMS === "1") {
      id = process.argv.find(arg=>/^--(local-fish|bay-team)=/.test(arg)).split("=")[1].split(",")[0]
      await bay.sync()
      if (process.env.PET_RECORD_PLAY) await require("./record-play.cjs").check(pet,read,until,output)
      else if(process.env.PET_CHECK_MANAGED && !process.env.PET_CHECK_AUTO){
        const ids=process.argv.find(a=>a.startsWith("--bay-team=")).split("=")[1].split(",")
        const check=async visible=>{
          hiddenIds=ids.filter(id=>!visible.includes(id))
          await bay.sync()
          await until(()=>read(visible.length?"s.school.linked && s.pet?.id==="+JSON.stringify(visible[0])+"&&s.school.members.length==="+(visible.length-1):"!s.pet && !s.school.members.length && document.querySelector('#buddy').hidden"))
          if(!visible.length)return
          assert.deepEqual(await read("[s,...s.school.members].map(p=>p.pet.id)"),visible)
          assert(await read("s.school.members.every(m=>m.chat.model.revision==='peer-'+m.pet.id)"))
          assert.deepEqual(await read("s.school.choices"),[])
        }
        await check(ids)
        await check([ids[0],ids[2]])
        await check(ids.slice(1))
        await check([ids[1]])
        await check([])
        await check(ids)
        console.log("PASS authorized roster 3/2/2/1/0/3, independent revisions, no phantom guests")
        for (const desktop of ["normal","office|code","media|media","normal","office|sheet"]) {
          activity.sample("game|lol")
          await until(()=>read("s.hidden && !s.school.speaking"))
          activity.sample(desktop)
          await until(()=>read("!s.hidden && s.school.visibleMembers.length===2"))
          assert.deepEqual(await read("[s,...s.school.visibleMembers].map(p=>p.pet.id)"),ids)
        }
        console.log("PASS five foreground game and desktop switches kept the same three companions")
      }
      else await require("./group-forms.cjs").check(pet, read, until, shot, activity)
      assert.deepEqual(errors, [])
      return app.exit(0)
    }
    await bay.sync()
    await until(() => read("chat.model.hasKey"))
    assert(await read('s.pet.avatar.length>128 && s.message?.kind==="status"'))
    if (process.env.PET_CHECK_DRAG) {
      await require("./group-drag.cjs").check(pet,read,until,output)
      assert.deepEqual(errors,[])
      return app.exit(0)
    }
    if (process.env.PET_CHECK_ATLAS) {
      const fromBay = await bay.portraits(id,{appearance:"蓝色水手领",gender:"女",first:"fish"},new AbortController().signal)
      assert.deepEqual(fromBay,{cat:"cat",fish:"fish",human:"human"})
      const png = require("../painter.cjs").png
      const local = process.env.PET_CHECK_ATLAS === "local"
      const real = local || process.env.PET_CHECK_ATLAS === "accept"
      const sheet = kind => png(real ? path.resolve(output, "../tafi-" + kind + ".png") :
        path.resolve(__dirname, "../art", kind === "cat" ? "cat-rag.png" : "mist.png"))
      queuedPair = { state: "painting", done: 1, version: "test-v1" }
      await read("s.atelier.select(s.pet.id)")
      await until(() => read("!s.atelier.state.loading && s.atelier.state.waiting"))
      assert.equal(downloads, 0)
      queuedPair = { state: "ready", version: "test-v1", done: 2, cat: png(path.resolve(__dirname, "../art/cat-rag.png")), human: sheet("human") }
      if (local) {
        const { saveSheet, versionOf } = await import("../atlas-library.mjs")
        const root = process.env.LOCALAPPDATA = fs.mkdtempSync(path.join(app.getPath("temp"), "jingyu-smoke-"))
        app.on("quit", () => fs.rmSync(root, { recursive: true, force: true }))
        const forms = {cat:"蓝猫",human:"水手",catPose:"玩线球",humanPose:"跑步"}
        const version = versionOf("one",forms)
        queuedPair = { state:"ready", version, done:2, local:true, backup:false }
        await read("s.atelier.refreshSheets()")
        await until(() => read("s.atelier.state.missing"))
        assert.equal(downloads, 0)
        for (const kind of ["cat","human"]) {
          await saveSheet(path.join(root,"JingyuAtlas"),version,forms,kind,Buffer.from(sheet(kind).split(",")[1],"base64"))
        }
      }
      await read("s.atelier.refreshSheets()")
      await until(() => read("!!s.atelier.state.own && !!s.atelier.state.cat"))
      assert.equal(await read("s.atelier.state.items.length"), 1)
      await read("s.atelier.select(s.pet.id)")
      await until(() => read("!s.atelier.state.loading && !!s.atelier.state.own"))
      assert.equal(downloads, local ? 0 : 1)
      assert.equal(studioJobs.length + draws, 0)
      const first = await read("s.atelier.state.active")
      queuedPair = { state:"ready", version:"test-v2", done:2, cat:png(path.resolve(__dirname, "../art/cat-rex.png")), human:sheet("human") }
      await read("s.atelier.refreshSheets()")
      await until(() => read("s.atelier.state.items.length === 2"))
      assert(await read("s.atelier.state.items.some(item=>item.id===" + JSON.stringify(first) + ")"))
      assert.equal(studioJobs.length + draws, 0)
      assert(await read("s.atelier.state.previousCat"))
      await act("studio.restoreCat")
      assert(await read("!!s.atelier.state.cat && s.atelier.state.note.includes('切换猫造型')"))
      assert.equal(studioJobs.length + draws, 0)
      await act("studio")
      await act("looks")
      assert.equal(await read("s.opened"), "looks")
      assert(await read("!s.panel.querySelector('textarea,[data-id=\"studio.set\"]') && !/性别|生成|绘制/.test(s.panel.innerText)"))
      await act("studio.set")
      assert.equal(await read("s.opened"),"looks")
      const {dialog} = require("electron")
      const pickFile = async (file, op) => {
        const original = dialog.showOpenDialog
        dialog.showOpenDialog = async () => ({canceled:false,filePaths:[file]})
        try { await act(op) } finally { dialog.showOpenDialog = original }
      }
      // Exercise legacy artwork fixtures directly. The pet has no generation controls.
      const originalDialog=dialog.showOpenDialog
      dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path.resolve(__dirname,"../art/cat-guide.png")]})
      try {
        await read("(async()=>{const reference=await window.desktop.ask('chooseReference',{id:s.pet.id});await s.atelier.paint('set',{gender:'女',first:'cat',appearance:'海蓝领巾',reference})})()")
      } finally {dialog.showOpenDialog=originalDialog}
      await act("studio")
      assert.equal(setCalls, 3, await read("s.atelier.state.note"))
      assert.equal(await read("s.atelier.state.cats.length"), 3, await read("s.atelier.state.note"))
      assert.equal(await read("s.atelier.state.items.length"), 3)
      assert.equal(await read("document.querySelectorAll('[data-id^=\"studio.wearCat.\"]').length"), 3)
      assert.equal(await read("new Set(s.atelier.state.cats.map(c => c.thumb)).size"), 3)
      const third = await read("s.atelier.state.catId")
      const latestSheet = await read("s.atelier.state.cat.src")
      const initial = await read("s.atelier.state.cats[2].id")
      invalidSet = true
      const activeFish = await read("s.atelier.state.fishId")
      assert(await read("!!s.style.fishAtlas"))
      await act("studio.wearFish.original")
      assert.equal(await read("!!s.style.fishAtlas"), false)
      await act("studio.wearFish." + activeFish)
      assert(await read("!!s.style.fishAtlas"))
      await panelShot("three-studio")
      await read("s.atelier.paint('set',{gender:'女',first:'cat'})")
      assert.equal(setCalls, 6)
      assert.equal(await read("s.atelier.state.catId"), third)
      assert.equal(await read("s.atelier.state.items.length"), 3)
      await act("studio.wearCat." + initial)
      await act("art.wear." + first)
      await read("s.atelier.select(s.pet.id)")
      await until(() => read("!s.atelier.state.loading && !!s.atelier.state.own"))
      assert.equal(await read("s.atelier.state.fishId"), activeFish)
      assert.equal(await read("s.atelier.state.catId"), initial)
      assert((await read("s.style.catAtlas.src")) !== latestSheet)
      assert.equal(await read("s.atelier.state.active"), first)
      await act("studio.wearCat." + third)
      assert.equal(await read("s.atelier.state.catId"), third)
      assert((await read("s.style.catAtlas.src")) === latestSheet)
      assert.equal(setCalls, 6)
      assert.equal(studioJobs.length + draws, 0)
      if (process.env.PET_CHECK_ATLAS === "accept") {
        await act("looks")
        await pickFile(path.resolve(output, "../塔菲喵-三形态.jingyu"), "studio.importSet")
        assert.equal(await read("s.atelier.state.saved"), "import", await read("s.atelier.state.note"))
        assert(await read("!!s.style.fishAtlas && !!s.style.catAtlas && !!s.style.design.atlas"))
        assert.equal(setCalls, 6)
        await panelShot("imported-set")
      }
      console.log("PASS pending, 3 x 16 generation, failed sheet rollback, three saved looks, cached relaunch and no generation on switch")
      return app.exit(0)
    }
    // Encoding GIFs can outlast the first automatic greeting. Keep it out of the viewport test.
    await read("chat.next=Date.now()+180000")
    if (!process.env.PET_SKIP_POSES) await require("./poses.cjs").capture(js, output)
    if (process.env.PET_POSES_ONLY) return app.exit(0)
    await act("letter")
    await panelShot("letter")
    assert(await read('s.panel.innerText.includes("彩虹贝")'))
    await act("picture")
    assert(await read('s.panel.querySelector("footer").hidden'))
    await act("next")
    await act("next")
    await act("next")
    assert(!seen)
    await act("status")
    await act("ack")
    await until(() => read("!s.pet.returned"))
    assert(seen)
    console.log("PASS site bridge, avatar, letter, shared acknowledgement")
    await act("school")
    assert.deepEqual(await read("s.school.list"), [{id:"coral",name:"红珊瑚"},{ id: "friend", name: "星砂" }])
    // The account roster is asynchronous. Only confirmed IDs may be attached.
    const initial = await read(`(async()=>{
      await action("school.add.0")
      for(let i=0;i<100&&!s.school.members.length;i++)await new Promise(r=>setTimeout(r,30))
      s.hit()
      const m=s.school.members[0]
      return {left:m.el.offsetLeft,top:m.el.offsetTop,x:m.x,y:m.y,view:s.view}
    })()`)
    assert.equal(initial.left, Math.round(initial.x - 55))
    assert.equal(initial.top, Math.round(initial.y - 45))
    assert(initial.view.width <= 450 && initial.view.height <= 220, JSON.stringify(initial))
    await act("school")
    await until(()=>read("s.school.members.length===1"))
    await act("school.add.0")
    await until(() => read("s.school.members.length===2"))
    await act("school.mate.1")
    await act("school.direct")
    assert(await read("s.opened==='chat' && s.currentChat.model.model==='second'"))
    await read("s.currentChat.draft='在吗',s.currentChat.send()")
    assert(await read("s.currentChat.log.at(-1).text==='星砂的独立回复' && chat.log.length===0"))
    await read("s.close()")
    assert(await read("!s.school.automatic"))
    await act("school.auto")
    await read("s.close(),s.reader=false,s.school.next=0,s.school.frame(Date.now())")
    assert(await read("!s.school.speaking && s.school.automatic"))
    await read("s.screenMode='front',s.school.readPage=async()=>({keys:['video'],mark:'LOCAL_ONLY'}),s.school.next=0,s.school.frame(Date.now())")
    await until(()=>read("s.school.speaking && s.school.round.team.length===3"))
    await until(() => read("s.school.lines[1]?.[1]?.endsWith('turn1')"))
    await read("s.school.at=1,s.school.frame(Date.now())")
    assert.equal(await read("s.school.bubble.querySelector('strong').textContent"), "红珊瑚")
    await read("s.hit()")
    await shot("school")
    await until(() => read("s.school.lines[1]?.[1]==='friend auto page turn2'"))
    // Walking locks the facing direction. Isolate the idle gaze check from
    // roaming timers that may already have fired while generating pose GIFs.
    await read(`(() => {
      const until = Date.now() + 8000
      s.school.at = 1
      s.school.frame(Date.now())
      s.school.end()
      s.stop()
      s.nextAct = s.nextRoam = s.nextPeek = until
      s.x = s.area.width - 138
      s.y = s.area.height - 110
      s.school.members.forEach((m, i) => {
        m.route = m.slide = m.clip = null
        m.next = m.nextAct = until
        m.x = s.x - 218 * (i + 1)
        m.y = s.y
      })
      s.hit()
      pointer({x:(s.x+s.school.members[1].x)/2+32,y:s.y-120})
    })()`)
    await until(() =>
      read(
        "[s,...s.school.members].every(p=>p.dy<0 && Math.abs(p.angle)>0.005 && p.right===(p.x<s.pointer.x))",
      ),
    )
    await shot("school-up")
    await read("pointer({x:(s.x+s.school.members[1].x)/2-32,y:Math.min(s.area.height-1,s.y+100)})")
    await until(() => read("[s,...s.school.members].every(p=>p.dy>0 && p.right===(p.x<s.pointer.x))"))
    await shot("school-down")
    await read("s.style.form='cat'")
    for (const i of [0, 1]) {
      await act("school.mate." + i)
      await act("school.form.cat")
    }
    await read("s.close(),s.hit()")
    assert(await read("s.style.form==='cat'&&s.school.members.every(m=>m.style.form==='cat')"))
    assert.equal(await read("new Set([s,...s.school.members].map(m=>m.style.coat)).size"), 3)
    assert.equal(await read("new Set([s,...s.school.members].map(m=>m.style.design.role)).size"), 3)
    await shot("school-kittens")
    await act("school.mate.0")
    await act("school.act.yarn")
    assert(await read("s.school.members[0].clip?.act==='yarn'"))
    await read("s.style.form='whale'")
    for (const form of ["cat", "sailor"]) {
      await read("[s,...s.school.members].forEach(m=>{m.style.form='" + form + "';m.clip=null}),s.hit()")
      await shot("school-" + form)
      const previous = await read("s.school.autoKey")
      await read("s.school.autoKey=null")
      assert(await read("s.school.gather()"))
      assert(await read("!s.school.speaking"))
      await until(() => read("s.school.pair && !s.school.toy.hidden"))
      assert.equal(await read("s.school.toy.className"), form === "cat" ? "shared-yarn" : "shared-heart")
      await wait(850)
      await shot("pair-" + form)
      await read("s.school.end(),s.school.autoKey=" + JSON.stringify(previous))
    }
    await read("s.style.form='whale'")
    await act("school.mate.1")
    await act("school.form.whale")
    await act("school.mate.0")
    await act("school.form.cat")
    await act("school.topic.sea")
    assert(
      await read(
        "s.school.members[0].style.form==='cat' && s.school.topic(s.school.members[0])==='sea' && s.style.form==='whale' && s.school.members[1].style.form==='whale'",
      ),
    )
    await panelShot("school-mate")
    await act("school.mate.1")
    assert.equal(await read("s.panel.querySelectorAll('.forms .form').length"), 3)
    await act("school.form.sailor")
    assert(
      await read(
        "JSON.parse(localStorage.getItem('form.friend')).form==='sailor' && s.school.members[0].style.form==='cat'",
      ),
    )
    await act("school.form.whale")
    await act("school.mate.0")
    await act("school.form.sailor")
    await wait(200)
    await act("school.form.whale")
    await act("school.forum")
    assert.deepEqual(await read("s.school.forumRows"), [
      { author: "friend", name: "星砂", title: "晴天出海", thread: "t", reply: "r" },
    ])
    assert(!(await read("s.panel.innerText.includes('not for the renderer')")))
    await panelShot("school-forum")
    await act("school")
    await panelShot("school-menu")
    await act("school.gather")
    await until(() => read(
      "s.school.pair?.middle && !s.school.toy.hidden && s.school.toy.className==='school-pearl'",
    ))
    await shot("school-play")
    assert(await read("!s.school.members.some(m=>m.route) && s.school.pair.invited"))
    assert(await read("s.school.pair?.form==='whale' && s.school.resting(Date.now()+5000) && !s.school.resting(Date.now()+12000)"))
    // Use a mixed-form encounter to exercise the longer chat-only hold below.
    await read("s.school.end(),s.school.members[0].style.form='cat',s.hit()")
    await wait(150)
    const companion = await read(
      "({x:Math.round(s.school.members[0].x-s.view.x),y:Math.round(s.school.members[0].y-s.view.y)})",
    )
    pet.webContents.sendInputEvent({ type: "mouseDown", ...companion, button: "left", clickCount: 1 })
    await until(() => read("!!s.school.drag"))
    const meetPoint = await read("({x:Math.round(s.x-s.view.x),y:Math.round(s.y-s.view.y)})")
    pet.webContents.sendInputEvent({
      type: "mouseMove",
      ...meetPoint,
      button: "left",
      modifiers: ["leftButtonDown"],
    })
    await until(() => read("s.school.drag?.moved"))
    pet.webContents.sendInputEvent({ type: "mouseUp", ...meetPoint, button: "left", clickCount: 1 })
    await until(() => read("!s.school.drag && s.school.resting(Date.now()+33000)"))
    assert(await read("!s.school.speaking"))
    await read("s.school.frame(Date.now()+1800)")
    assert(await read("s.school.resting(Date.now()+33000)&&Math.abs(s.x-s.school.members[0].x)>=125"))
    await read("s.school.end()")
    assert(await read("s.school.meet(s)"))
    await read("s.school.end()")
    assert(await read("s.school.react('video',true)&&s.school.round.team.length===3"))
    await until(() => read("s.school.lines[1]?.[1]?.endsWith('video turn1')"))
    await read("s.school.frame(Date.now()),s.hit()")
    await shot("school-video")
    // frame() tests proximity before advancing a route. Start a fresh walk
    // from a known position, independent of the previous encounter's slides.
    const encounter = await read(`(() => {
      const g = s.school, [walker, other] = g.members, now = Date.now()
      g.end()
      g.holdUntil = g.encounterAfter = 0
      const dir = s.x > s.area.width / 2 ? -1 : 1
      for (const [m, offset] of [[walker,160],[other,360]]) {
        m.slide = m.route = null
        m.x = s.x + dir * offset
        m.y = s.y
      }
      walker.route = { x: walker.x, y: walker.y, start: now, target: s.x + dir * 130, targetY: s.y }
      g.frame(now)
      return [g.restGroup?.includes(walker), g.restGroup?.includes(s), !walker.route,
        g.resting(now + 33000, walker), !!g.resting(now + 36000, walker)]
    })()`)
    assert.deepEqual(encounter, [true, true, true, true, false])
    assert(await read("s.school.resting(Date.now()) && !s.school.speaking"))
    assert.equal(turns, 0)
    console.log("PASS separate forms and topics, encounter, bubble play, screen tags and real thread links")
    assert(await read("getComputedStyle(s.school.bubble).pointerEvents==='none'"))
    await act("school")
    await act("school.auto")
    await act("close")
    await read("s.school.next=0,s.school.frame(Date.now())")
    assert(await read("!s.school.automatic && !s.school.speaking && s.school.bubble.hidden"))
    await act("school.chat")
    await until(()=>read("s.school.speaking && s.school.round.scene==='page'"))
    const previousInvite = await read("localStorage.getItem('invite')")
    await act("run")
    await until(() => read("s.playing && s.school.bubble.hidden && s.school.members.every(m=>m.el.hidden)"))
    await act("end")
    await until(() => read("!s.playing && s.school.members.every(m=>!m.el.hidden)"))
    // Starting a game sets a two-hour cooldown. Keep the invitation test independent.
    await read(
      previousInvite === null
        ? "localStorage.removeItem('invite')"
        : "localStorage.invite=" + JSON.stringify(previousInvite),
    )
    await act("school.auto")
    await act("school.clear")
    assert(await read("!s.school.members.length && !s.school.speaking"))
    assert.equal(turns, 0)
    console.log("PASS owned roster, three pets, per-speaker AI requests and cleanup")
    // Exercise the actual input handlers, including focus loss and pointer capture.
    await read("s.close(),pointer({x:s.x,y:s.y})")
    const point = () => read("({x:Math.round(s.x-s.view.x),y:Math.round(s.y-s.view.y)})")
    const checkCompact = async (w, h) => {
      const view = await read("s.view")
      await until(() => {
        const bounds = pet.getBounds()
        return Math.abs(bounds.width - view.width) <= 1 && Math.abs(bounds.height - view.height) <= 1
      })
      assert(view.width <= w && view.height <= h, JSON.stringify(view))
      assert(!pet.isFocusable() && !pet.isFocused())
      await until(() =>
        read("Math.abs(innerWidth-s.view.width)<=1 && Math.abs(innerHeight-s.view.height)<=1"),
      )
      await wait(75)
    }
    await checkCompact(212, 196)
    const start = await point()
    const input = (type, p, button = "left") =>
      pet.webContents.sendInputEvent({ type, ...p, button, clickCount: 1 })
    input("mouseDown", start)
    input("mouseUp", start)
    await until(() => read('s.message?.kind==="touch"'))
    await checkCompact(305, 345)
    const firstLine = await read("s.message.line")
    const repeat = await point()
    assert.equal(await read("document.elementFromPoint(s.x-s.view.x,s.y-s.view.y)?.id"), "buddy")
    input("mouseDown", repeat)
    input("mouseUp", repeat)
    await until(async () => (await read("s.message?.line")) !== firstLine)
    await checkCompact(305, 345)
    const drag = await point()
    const desktopX = await read("s.x")
    const to = { x: drag.x - 70, y: drag.y - 80 }
    input("mouseDown", drag)
    await until(() => read("!!s.drag"))
    pet.webContents.sendInputEvent({
      type: "mouseMove",
      ...to,
      button: "left",
      modifiers: ["leftButtonDown"],
    })
    await wait(80)
    input("mouseUp", to)
    await until(() => read("!s.drag&&s.nextRoam-Date.now()>30000"))
    assert(Math.abs((await read("s.x")) - (desktopX - 70)) < 3)
    assert(await read('s.message?.kind==="reaction"'))
    await act("close")
    await checkCompact(212, 196)
    console.log("PASS non-activating native bounds for touch, repeated tap and drag")
    await read(
      "s.reader=false,s.firstOffer=0,chat.next=Date.now()+240000,s.nextAct=Date.now()+60000,activity()",
    )
    assert(await read('s.message?.kind==="invite"'))
    await act("decline")
    assert(await read("Number(localStorage.invite)>Date.now()+14000000"))
    console.log("PASS pointer input, repeated greeting, drag cooldown and invitation")
    await act("menu")
    await panelShot("menu")
    await act("mode")
    await panelShot("mode")
    assert.equal(profiles, 0)
    await act("deck")
    await until(() => read("s.hints?.role===1 && s.hints?.hue===1 && !s.atelier.state.loading"))
    assert(await read("Object.keys(s.hints).sort().join(',')==='hue,interest,mood,role'"))
    await panelShot("island")
    assert.deepEqual(await read("Array.from(s.panel.querySelectorAll('.forms canvas'),c=>c.dataset.form)"), [
      "whale",
      "cat",
      "sailor",
    ])
    for (const form of ["cat", "sailor", "whale"]) {
      await act("form." + form)
      assert(
        await read(
          'Array.from(s.panel.querySelectorAll("canvas")).every(el=>el.getContext("2d").getImageData(0,0,el.width,el.height).data.some(v=>v>0))',
        ),
      )
    }
    await panelShot("pixel")
    await act("form.sailor")
    await panelShot("courier-deck")
    for(const tab of ["deck","closet","studio","looks"]){
      await act(tab)
      assert(await read("!s.panel.querySelector('textarea,[data-appearance],[data-personality]') && !/性别|生成|绘制|鱼设|Codex/.test(s.panel.innerText)"),tab)
    }
    for(const op of ["art.enable","art.draw","studio.toggle","studio.set","generate.start"])await act(op)
    assert.equal(draws+studioJobs.length,0)
    await act("closet")
    assert.equal(profiles, 1)
    async function checkStride() {
      assert(
        await read(`(()=>{
        const canvas=document.createElement("canvas")
        canvas.width=400
        canvas.height=368
        const c=canvas.getContext("2d")
        c.setTransform(2,0,0,2,200,184)
        const frames=new Set()
        for(const phase of [.2,.5,.8,1.1]){
          c.clearRect(-100,-92,200,184)
          window.fixture.portrait(c,s.style,{running:true,phase})
          frames.add(canvas.toDataURL())
        }
        return frames.size===4
      })()`),
        "registered art should animate within a single stride slot",
      )
    }
    await read("s.atelier.paint('enable')")
    await checkStride()
    assert(await read("!!s.style.design.atlas"), await read("s.atelier.state.note"))
    let saved = await read("s.atelier.state.saved")
    assert.equal(saved.length, 64)
    // Upgrade a one-sheet save written by the previous release, then redraw.
    await read(`(async()=>{
      const a=s.atelier.state
      const legacy={png:a.own.toDataURL(),signature:a.saved}
      const db=await new Promise((resolve,reject)=>{
        const open=indexedDB.open("jingyu-art",1)
        open.onsuccess=()=>resolve(open.result)
        open.onerror=()=>reject(open.error)
      })
      await new Promise((resolve,reject)=>{
        const tx=db.transaction("residents","readwrite"),store=tx.objectStore("residents")
        store.put(legacy,a.key)
        store.delete(["outfit",a.key,a.active])
        tx.oncomplete=resolve
        tx.onabort=()=>reject(tx.error)
      })
      db.close()
      s.atelier.select(a.id)
      s.atelier.state.signature=a.signature
    })()`)
    await until(() => read("!s.atelier.state.loading"))
    assert(
      await read("!!s.atelier.state.legacy && s.atelier.state.items.length===1 && !!s.style.design.atlas"),
    )
    assert.equal(draws, 1)
    await bay.sync()
    await until(() => read("s.atelier.state.signature===s.atelier.state.saved"))
    assert.equal(draws, 1)
    persona = "火山里的红色锦鲤，爱打鼓，性格活泼"
    revision = "r1a"
    await bay.sync()
    await until(() => read("!s.atelier.state.busy && s.atelier.state.saved!==" + JSON.stringify(saved)))
    assert.equal(draws, 2)
    saved = await read("s.atelier.state.saved")
    assert(await read("s.style.design.nature==='lively'"))
    rejectArt = true
    await read("s.atelier.paint('draw')")
    rejectArt = false
    assert(await read("s.atelier.state.note.includes('透明') && !!s.style.design.atlas"))
    assert.equal(await read("s.atelier.state.saved"), saved)
    await act("art.mist")
    assert(await read("s.style.design.name==='雾灯'"))
    await act("art.drum")
    assert(await read("s.style.design.name==='赤鼓'"))
    await act("art.own")
    await bay.sync()
    assert.equal(draws, 3)
    assert(await read("s.atelier.state.saved===s.atelier.state.signature && !!s.style.design.atlas"))
    await act("closet")
    assert(await read("s.atelier.state.items.length===2"))
    const ownId = await read("s.atelier.state.active")
    const older = await read("s.atelier.state.items[1].id")
    await act("art.wear." + older)
    await checkStride()
    assert.equal(await read("s.atelier.state.active"), older)
    assert.equal(draws, 3)
    await act("art.wear." + ownId)
    await read("s.atelier.state.outfit='海盐水手服'")
    await panelShot("closet")
    await read("s.atelier.paint('dress')")
    await checkStride()
    assert.equal(draws, 4)
    assert(
      await read("s.atelier.state.items.length===3&&s.atelier.state.items[0].label==='海盐水手服'"),
      await read("s.atelier.state.note"),
    )
    await act("art.wear." + ownId)
    await checkStride()
    assert.equal(await read("s.atelier.state.active"), ownId)
    await act("deck")
    await panelShot("ai-deck")
    await act("studio")
    assert(
      await read("window.desktop.ask('paint',{owner:s.pet.id,id:'other',kind:'cat'}).then(r=>!!r.error)"),
    )
    await panelShot("studio")
    await read("s.atelier.studio('toggle')")
    await until(() => read("!!s.atelier.state.picture&&!s.atelier.state.busy"))
    assert(await read("!!s.style.catAtlas && s.atelier.state.days.length===1"))
    await read("s.atelier.studio('daily')")
    assert.equal(await read("s.atelier.state.days.length"), 1)
    await until(async () => studioJobs.length >= 11 && (await read("!s.atelier.state.busy")))
    assert.deepEqual(studioJobs, [
      ["小浪花", "cat"],
      ["小浪花", "fish"],
      ["小浪花", "daily"],
      ["红珊瑚", "cat"],
      ["红珊瑚", "auto"],
      ["红珊瑚", "fish"],
      ["红珊瑚", "daily"],
      ["星砂", "cat"],
      ["星砂", "auto"],
      ["星砂", "fish"],
      ["星砂", "daily"],
    ])
    await read("s.atelier.studio('toggle')")
    await read("s.atelier.select(s.pet.id)")
    await until(() => read("!s.atelier.state.loading && !!s.style.catAtlas && !!s.atelier.state.latest"))
    // Add earlier days only in the isolated smoke profile. No image prompts on review.
    await act("studio")
    await act("viewCG")
    await until(() => read("s.opened==='illustration'&&s.panel.querySelector('img').naturalWidth>0"))
    assert(await read("s.panel.querySelector('img').src===s.atelier.state.latest"))
    await act("gallery.zoom")
    assert(await read("!!s.panel.querySelector('.cg-full.zoomed')"))
    await act("gallery.list")
    assert.equal(await read("s.panel.querySelectorAll('.cg-card').length"), 1)
    await panelShot("cg-single")
    await read(`(async()=>{
      const db=await new Promise((resolve,reject)=>{
        const request=indexedDB.open("jingyu-art",1)
        request.onsuccess=()=>resolve(request.result)
        request.onerror=()=>reject(request.error)
      })
      const a=s.atelier.state
      const tx=db.transaction("residents","readwrite"),store=tx.objectStore("residents")
      const dates=Array.from({length:7},(_,i)=>"2020-05-0"+(i+1))
      for(const day of dates)store.put(a.latest,["daily",a.key,day])
      store.put([...dates,...a.days],["album",a.key])
      await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject})
      db.close()
    })()`)
    await act("menu")
    await act("studio")
    assert(await read("!!s.panel.querySelector('[data-id=gallery]')"))
    await act("gallery")
    await until(() =>
      read(
        "s.panel.querySelectorAll('.cg-card').length===6 && [...s.panel.querySelectorAll('img')].every(i=>i.naturalWidth>0)",
      ),
    )
    await panelShot("cg-history")
    await act("gallery.older")
    assert.equal(await read("s.panel.querySelectorAll('.cg-card').length"), 2)
    await act("gallery.6")
    await until(() => read("s.panel.querySelector('img')?.naturalWidth>0"))
    assert.equal(await read("s.panel.querySelector('img').dataset.day"), "2020-05-02")
    await panelShot("cg-large")
    await read("document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}))")
    assert.equal(await read("s.panel.querySelector('img').dataset.day"), "2020-05-01")
    await read("document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))")
    assert.equal(await read("s.panel.querySelector('img').dataset.day"), "2020-05-02")
    await read("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
    assert(await read("s.opened==='gallery'&&s.gallery.page===1"))
    await act("gallery.back")
    assert(await read("s.opened==='studio'&&!s.gallery"))
    assert.equal(studioJobs.length, 11)
    console.log("PASS CG archive, paging, original PNG, keyboard and no generation")
    await act("deck")
    await read("chat.next=Date.now()+240000")
    await act("lap")
    assert(await read("s.trip?.kind==='lap'"))
    await until(() => read("s.trip?.elapsed>.1"))
    const before = pet.getBounds()
    const motion = await read(`(async()=>{
      const view=new Set(),sprite=document.querySelector("#buddy canvas").getContext("2d")
      const start=s.x
      let empty=0
      for(let i=0;i<48;i++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        view.add(JSON.stringify(s.view))
        const data=sprite.getImageData(0,0,400,368).data
        let ink=0
        for(let j=3;j<data.length;j+=128)if(data[j]>128)ink++
        if(ink<50)empty++
      }
      return {changes:view.size-1,empty,distance:Math.round(Math.abs(s.x-start))}
    })()`)
    assert.deepEqual(pet.getBounds(), before)
    assert.equal(motion.empty, 0)
    assert.equal(motion.changes, 0)
    assert(motion.distance > 2)
    console.log("PASS 48 motion frames", motion)
    await read("s.stop()")
    await act("close")
    await read("s.stop(),s.nextPeek=s.nextRoam=s.nextAct=Date.now()+30000,pointer({x:5,y:5})")
    await shot("courier-idle")
    assert(
      await read('pointer({x:s.x,y:s.y-30}),s.recent?.kind==="head"'),
      await read(
        "JSON.stringify([s.free,s.reduced,s.opened,s.trip,s.clip,s.recent,s.overHead,s.strokeAfter,s.style.form,s.x,s.y,Date.now()])",
      ),
    )
    input("mouseDown", await point())
    await until(() => read("!!s.drag?.noted"))
    await shot("held")
    input("mouseUp", await point())
    await until(() => read("!s.drag"))
    await act("close")
    await wait(600)
    await act("nap")
    await read("s.clip.start=Date.now()-3400")
    await shot("sailor-nap")
    await act("form.whale")
    await act("nap")
    await read("s.clip.start=Date.now()-3400")
    await shot("whale-nap")
    await act("form.cat")
    for (const actName of ["bubbles", "star", "nap", "hum", "hello"]) {
      await act(actName)
      assert.equal(await read("s.clip?.act"), actName)
    }
    await act("menu")
    await act("pin")
    await act("quiet")
    assert(await read("s.pin && s.quiet"))
    await act("quiet")
    await act("pin")
    await act("close")
    await read("pointer({x:s.x,y:s.y})")
    assert(await read("s.catching"))
    await read("pointer({x:5,y:5})")
    assert(!(await read("s.catching")))
    const checkDesktop = async (game) => {
      const result = await read(`(() => {
        const field=document.querySelector("#field")
        const css=getComputedStyle(field)
        const sample=document.createElement("canvas")
        sample.width=160
        sample.height=96
        const c=sample.getContext("2d")
        c.drawImage(field,0,0,160,96)
        const rgba=c.getImageData(0,0,160,96).data
        let empty=0
        for(let i=3;i<rgba.length;i+=4) if(!rgba[i]) empty++
        pointer({x:s.area.width/2 + (s.x<s.area.width/2 ? 125 : -125),y:s.area.height-field.offsetHeight*.63})
        return [css.pointerEvents,css.backgroundColor,css.borderWidth,css.boxShadow,empty/(160*96),s.catching]
      })()`)
      const direct = await read("!!stage.direct")
      assert.equal(result[0], direct ? "auto" : "none")
      assert(["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0.004)"].includes(result[1]),result[1])
      assert.deepEqual(result.slice(2,4), ["0px","none"], game)
      assert(result[4] > 0.88, game + " should have a transparent canvas: " + result[4])
      assert.equal(result[5], direct, game + " only direct play catches clicks")
    }
    for (const game of ["baseball", "run", "rain", "dive", "shells", "sling", "fetch"]) {
      await read("pointer({x:5,y:5})")
      if (game === "run") await act("form.sailor")
      if (game === "sling") await act("form.whale")
      await act(game)
      await read("stage.entry=0,stage.update(.05)")
      assert(
        await read("!s.catching && s.playing"),
        JSON.stringify(
          await read(
            '({game:stage.game?.kind,hit:s.catching,playing:s.playing,p:s.pointer,panel:s.opened,rect:document.querySelector("#buddy").getBoundingClientRect().toJSON()})',
          ),
        ),
      )
      await act("pause")
      assert(await read("stage.game.paused"))
      await read("stage.update(0)")
      await checkDesktop(game)
      await read(
        '(()=>{const b=document.querySelector("#bar button").getBoundingClientRect();pointer({x:b.x+b.width/2+s.view.x,y:b.y+b.height/2+s.view.y})})()',
      )
      assert(await read("s.catching"), game + " toolbar")
      await act("pause")
      await act("play")
      await read("stage.update(.02)")
      await checkDesktop(game)
      await shot("board-" + game)
      if (game === "sling") {
        await read("stage.pull({x:s.x,y:s.y}),pointer({x:s.x-48,y:s.y+64}),stage.update(.03)")
        await shot("sling")
        await read("stage.drop()")
        assert.equal(await read("stage.game.phase"), "flying")
      }
      await read("stage.game.score=37,stage.game.done=true,stage.update(0)")
      assert(await read("stage.best===37 && document.querySelector('#bar').innerText.includes('最佳 37')"))
      await checkDesktop(game)
      await act("retry")
      assert(await read("stage.best===37 && stage.game.score===0 && !stage.game.done"))
      await act("end")
      await read("s.stop()")
      await until(() => read("s.view.width<=212 && s.view.height<=196"))
      await checkCompact(212, 196)
    }
    await act("form.cat")
    await act("close")
    console.log(
      "PASS 3 forms, 5 actions, pin, mute, hit regions, transparent gameplay, pause and result for all 7 games",
    )
    await read("localStorage.auto=chat.model.revision,chat.start(null,true)")
    await act("chat")
    await until(() => pet.isFocusable())
    await read('chat.draft="出发吧",chat.send()')
    assert.equal(turns, 2)
    assert.equal(await read("chat.log.at(-1).text"), "好呀！")
    await read('s.panel.querySelector("input").value="草稿"')
    pet.emit("blur")
    await until(() => read("!s.opened"))
    await checkCompact(212, 196)
    await act("chat")
    assert.equal(await read('s.panel.querySelector("input").value'), "草稿")
    await panelShot("chat")
    revision = "r2"
    await bay.sync()
    await until(() => read("!chat.automatic && !chat.log.length && !chat.draft"))
    fail = true
    await bay.sync()
    await until(() => read('s.offline && s.pet?.id==="one"'))
    fail = false
    id = "two"
    await bay.sync()
    await until(() => read('s.asleep && !s.offline && s.style.form==="whale"'))
    await until(() => read("!s.atelier.state.loading"))
    assert(await read("!s.atelier.state.own && !s.style.design.atlas"))
    id = "one"
    await bay.sync()
    await until(() => read("s.atelier.state.saved===" + JSON.stringify(saved) + " && !!s.style.design.atlas"))
    await until(() => read('s.style.form==="cat"'))
    assert.equal(await read("s.atelier.state.active"), ownId)
    assert.equal(await read("s.atelier.state.items.length"), 3)
    signedIn = false
    await bay.sync()
    await until(() => read("!s.pet&&!chat.model.hasKey && !s.atelier.state.loading"))
    await act("form.sailor")
    await act("studio")
    await panelShot("guest-art")
    assert(await read('s.panel.querySelector("[data-id=bay]")?.textContent.includes("登录")'))
    assert(await read("!s.panel.querySelector('textarea') && !s.atelier.state.own"))
    await act("close")
    console.log(
      "PASS per-fish drawing, profile update, invalid sheet rollback, independent saved sets and guest mode",
    )
    await act("run")
    await read("pointer({x:s.x,y:s.y})")
    activity.sample("game")
    await until(() => read("s.hidden && !s.playing"))
    activity.sample("office")
    activity.sample("game")
    await wait(1900)
    assert(await read("s.hidden"))
    activity.sample("media")
    await until(() => read("!s.hidden"))
    await read("pointer({x:s.x,y:s.y})")
    assert(await read("s.catching"))
    activity.change("game")
    await until(() => read("s.hidden"))
    activity.change("normal")
    await until(() => read("!s.hidden"))
    console.log("PASS auto hide, no transient popup, media restore, manual modes")
    assert.deepEqual(errors, [])
    console.log(
      "PASS chat, draft, revision invalidation, offline recovery, per-whale style, sleep and logout",
    )
    pet.close()
  } catch (err) {
    console.error(err, errors)
    app.exit(1)
  }
}
