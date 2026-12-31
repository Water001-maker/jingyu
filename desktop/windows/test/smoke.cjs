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
let server,
  fail = false,
  signedIn = true,
  id = "one",
  seen = false,
  revision = "r1",
  profiles = 0,
  turns = 0
let draws = 0,
  persona = "蓝色头发，喜欢观察星空的天文学家",
  rejectArt = false
exports.draw = (profile, outfit, reference) => {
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
exports.fixture = async () => {
  fs.mkdirSync(output, { recursive: true })
  assert(
    fs.existsSync(path.join(site, "index.html")),
    "Run npm --prefix standalone run build before smoke testing",
  )
  server = createServer(async (req, res) => {
    const file = req.url.split("?")[0]
    if (file === "/api/sea") {
      if (req.method === "GET") {
        res.setHeader("content-type", "application/json")
        return res.end(JSON.stringify({
          whales: [
            { id, name: "小浪花", mine: 1 },
            { id: "friend", name: "星砂", mine: true, bio: "private" },
            { id: "other", name: "其他人的鲸鱼", mine: 0 },
          ],
          messages: [{ body: "not for the renderer" }],
        }))
      }
      assert.equal(req.headers["x-jingyu"], "1")
      let body = ""
      for await (const chunk of req) body += chunk
      const query = JSON.parse(body)
      res.setHeader("content-type", "application/json")
      if (fail) return res.writeHead(503).end()
      if (!signedIn) return res.writeHead(401).end()
      const send = (obj) => res.end(JSON.stringify(obj))
      if (query.action === "home") {
        profiles++
        assert.equal(query.whale, id)
        return send({
          card: { id, name: "小浪花", voice: "好奇", traits: "探索" },
          persona,
          pairs: ["not for the renderer"],
        })
      }
      if (query.action === "desktopStatus") return send({ model: "mock", hasKey: true, revision })
      if (query.action === "desktopTalk") {
        assert.equal(query.whale, id)
        assert.equal(query.revision, revision)
        assert.equal(query.scene, "idle")
        assert.deepEqual(query.cues, [])
        if (turns === 1) assert.equal(query.history.at(-1).text, "陪我看海吗？")
        turns++
        return send({ text: query.question ? "好呀！" : "陪我看海吗？" })
      }
      assert.equal(query.action, "companion")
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
          name: "小浪花",
          face: 1,
          activity: "收拾小贝壳",
          greeting: "嗨",
          again: "再来一次",
          status: id === "one" ? "在家休息" : "在家睡觉",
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
    if (e.level === "error") errors.push(e.message)
  })
  const js = (code) => pet.webContents.executeJavaScript(code)
  const read = (code) => js("(( {s,chat,stage,action,pointer,activity} )=>(" + code + "))(window.fixture)")
  const act = (id) => read("action(" + JSON.stringify(id) + ")")
  const until = async (test) => {
    for (let i = 0; i < 100; i++) {
      if (await test()) return
      await wait(60)
    }
    throw Error("Timeout: " + test + " " + errors.join())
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
    await bay.sync()
    await until(() => read("chat.model.hasKey"))
    assert(await read('s.pet.avatar.length>128 && s.message?.kind==="status"'))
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
    assert.deepEqual(await read("s.school.list"), [{ id: "friend", name: "星砂" }])
    await act("school.add.0")
    await act("school")
    await act("school.add.1")
    await until(() => read("s.school.members.length===2"))
    await read("s.reader=false,s.school.next=0,s.school.frame(Date.now())")
    assert(await read("s.school.speaking && s.school.lines.length===3"))
    await read("s.school.at=1,s.school.frame(Date.now())")
    assert.equal(await read("s.school.bubble.querySelector('strong').textContent"), "桃桃")
    await act("school.clear")
    assert(await read("!s.school.members.length && !s.school.speaking"))
    assert.equal(turns, 0)
    console.log("PASS owned roster, three pets, local turn-taking and cleanup")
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
    for (const form of ["cat", "dog", "sailor", "whale"]) {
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
    await act("atelier")
    await panelShot("atelier")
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
    await act("art.enable")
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
    await act("art.draw")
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
    await act("look.海盐水手服")
    await panelShot("closet")
    await act("art.dress")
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
      assert.deepEqual(result.slice(0, 4), ["none", "rgba(0, 0, 0, 0)", "0px", "none"], game)
      assert(result[4] > 0.88, game + " should have a transparent canvas: " + result[4])
      assert.equal(result[5], false, game + " should pass through the middle of the canvas")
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
      "PASS 4 pixel forms, 5 actions, pin, mute, hit regions, transparent gameplay, pause and result for all 7 games",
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
    await act("atelier")
    await panelShot("guest-art")
    assert(await read('s.panel.querySelector("[data-id=bay]")?.textContent.includes("邮箱登录")'))
    assert(await read("!!s.panel.querySelector('textarea') && !s.atelier.state.own"))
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
