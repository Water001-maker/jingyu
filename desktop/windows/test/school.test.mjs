import test from "node:test"
import { catWalk, gaze, follow, spaceApart, encounter } from "../school-play.mjs"
import assert from "node:assert/strict"
import { School, pictureDuration, repeatsPictureLine, unsupportedObservation, recallTeam, playMoment, listeners } from "../school.mjs"

test("cats cross the work area and return without drifting offscreen",()=>{
  for(const width of [900,1366,2560,3840]){
    const cat={x:width-92,y:720}, area={width,height:800}
    let left=width,right=0
    for(let i=0;i<14;i++){
      const dest=catWalk(cat,area,[],null,()=>.51)
      assert(dest.x>=72 && dest.x<=width-72 && dest.y<=735 && dest.y>=70)
      Object.assign(cat,dest)
      left=Math.min(left,cat.x)
      right=Math.max(right,cat.x)
    }
    assert(left<width*.25 && right>width*.75)
  }
})
test("all three pets follow the same pointer from their own positions", () => {
  const ui = { moved: 10, pointer: { x: 300, y: 260 }, area: { width: 1024, height: 768 } }
  for (const [x, y] of [
    [150, 180],
    [400, 300],
    [650, 160],
  ]) {
    const pet = { x, y, style: { form: "whale" } }
    const { dx, dy } = gaze(pet, ui, 30)
    follow(pet, dx, dy, 0, false, false)
    assert.equal(pet.right, x < 300)
    assert.equal(pet.dy > 0, y < 260)
    assert.equal(pet.angle > 0, y < 260 === x < 300)
    assert.equal(gaze(pet, ui, 2411), undefined)
    assert.equal(gaze(pet, { ...ui, pointer: { x: -1, y: 120 } }, 30), undefined)
    assert.equal(gaze(pet, { ...ui, reduced: true }, 30), undefined)
    follow(pet, 0, 0, 0, false, true)
    assert.equal(pet.angle, 0)
  }
})
test("only heard turns persist across reordered seats in the same team", () => {
  const map = new Map()
  const storage = { getItem: (k) => map.get(k), setItem: (k, v) => map.set(k, v) }
  const team = ["a", "b", "c"]
  const r = recallTeam("a", team, storage)
  for (let i = 0; i < 9; i++) r.heard(team[i % 3], "turn" + i)
  assert.deepEqual(r.past, [])
  assert.deepEqual(recallTeam("a", ["b", "c", "a"], storage).past, r.dialogue.slice(-6))
  assert.deepEqual(recallTeam("a", ["a", "b"], storage).past, [])
  assert.deepEqual(recallTeam("b", team, storage).past, [])
  for(let i=9;i<75;i++)r.heard(team[i%3],"turn"+i,"cat.yarn")
  const saved=recallTeam("a",team,storage)
  assert.equal(saved.archive.length,60)
  assert.equal(saved.archive[0].text,"turn15")
  assert.equal(saved.archive.at(-1).moment,"cat.yarn")
  assert.equal(saved.past.length,6)
  assert.deepEqual(Object.keys(saved.past[0]),["id","text"])
  saved.heard("c","turn75","cat.nuzzle")
  assert.equal(saved.archive.at(-1).first,true)
})
test("only heard opening topics affect the same group's recent topic list",()=>{
  const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}
  for(let i=0;i<10;i++){
    const chat=recallTeam("a",["a","b"],storage)
    chat.heard("a","first","cat.yarn",{key:"forum."+i,label:"今日论坛"})
    chat.heard("b","next","cat.nuzzle",{key:"not-an-opener"})
  }
  const chat=recallTeam("a",["b","a"],storage)
  assert.deepEqual(chat.recent,[9,8,7,6,5,4,3,2].map(i=>"forum."+i))
  assert(!chat.past.some(line=>line.origin))
  assert.deepEqual(recallTeam("a",["a","c"],storage).recent,[])
})
test("only participating actors receive the current animation phase",()=>{
  const pair={form:"cat",start:200,left:{pet:{id:"a"}},right:{pet:{id:"b"}}}
  assert.equal(playMoment(pair,"a",0),"cat.ready")
  assert.equal(playMoment(pair,"c",0),undefined)
  for(const stage of ["yarn","nuzzle","hiss","split","done"]){
    pair.stage=stage
    assert.equal(playMoment(pair,"b",5000),stage==="done"?stage:"cat."+stage)
  }
  pair.form="whale"
  pair.stage="play"
  assert.equal(playMoment(pair,"a",3400),"whale.play")
  assert.equal(playMoment(pair,"a",3800),"whale.touch")
})
test("a bay return reminder waits for both the last reply and the end of play",()=>{
  const g=Object.assign(Object.create(School.prototype),{lines:[],members:[],pair:{stage:"yarn"}})
  assert.equal(g.deferReminder,true)
  g.lines=[["a",""]]
  g.pair=null
  assert.equal(g.deferReminder,true)
  g.lines=[]
  assert.equal(g.deferReminder,false)
})
test("trio roles follow the displayed ball, then disappear once grooming starts",()=>{
  const [left,middle,right]=["a","b","c"].map((id,i)=>({pet:{id},x:310+160*i,y:440}))
  const pair={form:"cat",start:0,left,middle,right}
  const sample=time=>{
    encounter(pair,time,{width:1280,height:720})
    return [left,middle,right].map(p=>playMoment(pair,p.pet.id,time))
  }
  assert.deepEqual(sample(500),["cat.pass","cat.receive","cat.watch"])
  assert.deepEqual(sample(1300),["cat.receive","cat.pass","cat.watch"])
  assert.deepEqual(sample(3000),["cat.pass","cat.watch","cat.receive"])
  assert.deepEqual(sample(8600),Array(3).fill("cat.nuzzle"))
})
test("a directed answer can go back to the opener without starving an unused listener",()=>{
  const team=["a","b","c"]
  const heard=[{id:"a"},{id:"b"}]
  assert.deepEqual(listeners(team,heard,"a"),["a","c"])
  assert.deepEqual(listeners(team,heard,"outside"),["c","a"])
  heard.push({id:"a"})
  assert.deepEqual(listeners(team,heard),["c","b"])
  assert.deepEqual(listeners(team,heard,"b"),["c","b"])
  assert.deepEqual(listeners(team,[...heard,{id:"c"},{id:"b"}],"b"),["a","c"])
})
test("photo reading time accounts for text, not the size of an emoticon",()=>{
  const line="我走前面，你可不许丢下我自己跑了。"
  assert.equal(pictureDuration(line),pictureDuration("(ฅ•ω•ฅ) "+line))
  assert.equal(pictureDuration("好"),3000)
  assert(pictureDuration(line.repeat(2))>pictureDuration(line))
  assert.equal(pictureDuration(line.repeat(6)),8500)
})
test("photo discussions detect reused lines locally but allow a different opinion on a shared object",()=>{
  const history={archive:[{text:"哎，我倒先注意到字幕说融合了民俗、梦核、怪谈，这仨凑在一起！"}],dialogue:[]}
  assert(repeatsPictureLine("(ฅ•ω•ฅ) 我倒先注意到字幕说融合了民俗、梦核、怪谈，这搭配有点上头。",history))
  assert(!repeatsPictureLine("民俗又不冲突，小时候听过的怪谈最容易入梦了。",history))
  history.dialogue=[{text:"谁走前面？"}]
  assert(!repeatsPictureLine("我来，你别把门关上就好。",history))
})
test("two silent listeners finish an extended chat without a retry or phantom line",async t=>{
  const old=globalThis.window
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old})
  const g=Object.create(School.prototype)
  const team=["a","b","c"]
  const history={dialogue:Array.from({length:17},(_,i)=>({id:team[i%3],text:String(i)})),past:[]}
  const round={team,revision:"r",scene:"meet",history,candidates:listeners(team,history.dialogue)}
  const ui={pet:{id:"a"},chat:{model:{revision:"r"}},unoccupied:true}
  Object.assign(g,{ui,round,members:team.slice(1).map(id=>({pet:{id}})),error:"",
    lines:[],bubble:{hidden:true},pearl:{},toy:{},topic:()=>"auto",holdUntil:0})
  const calls=[]
  globalThis.window={desktop:{ask:async(_,data)=>{
    calls.push([data.actor,data.retry,data.dialogue.length,data.dialogue.at(-1).text])
    return {pass:true}
  }}}
  await g.queueTurn()
  assert.deepEqual(calls,[["c",false,10,"16"],["a",false,10,"16"]])
  assert.equal(g.round,null)
  assert(!g.speaking&&!g.retryAt&&!g.error)
  assert.equal(history.dialogue.length,17)
})
test("page OCR cannot witness sounds, smells or pointer position",()=>{
  assert.equal(unsupportedObservation("游戏里的提示音也没新消息。"),true)
  assert.equal(unsupportedObservation("刚才我听见手机响了。"),true)
  assert.equal(unsupportedObservation("要是加个提示音会不会太吵？"),false)
  assert.equal(unsupportedObservation("对象已销毁时，回调就该停了。"),false)
})

test("same task stays quiet, a different issue in the same window can start a round",async()=>{
  const g=Object.create(School.prototype)
  const ui={pet:{id:"a"},screenMode:"front",chat:{model:{revision:"r"}},unoccupied:true}
  const page={keys:["work"],mark:"same",evidence:["subject.chat","issue.loop"]}
  let current=page, opened=0
  Object.defineProperty(g,"automatic",{value:true})
  Object.assign(g,{ui,lines:[],members:[{pet:{id:"b"}}],turn:0,
    lastPage:JSON.stringify(page),readPage:async()=>current,begin:()=>opened++})
  await g.discussPage()
  assert.equal(opened,0)
  current={...page,evidence:["subject.chat","issue.drift"]}
  await g.discussPage()
  await g.discussPage()
  assert.equal(opened,1)
  await g.discussPage(true)
  assert.equal(opened,2)
})

test("a page switch during inference discards the answer without cancelling a pair", async t=>{
  const old=globalThis.window
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old})
  for(const current of ["skip","none",{keys:["coffee"],mark:"other-tab"},{keys:["work"],mark:"here",evidence:["subject.formula","action.lookup"]}]){
    const g=Object.create(School.prototype)
    const history={dialogue:[],past:[{id:"b",text:"unrelated"}]}
    const round={team:["a","b"],scene:"page",revision:"r",history,page:{keys:["work"],mark:"here",evidence:["subject.window","action.reproduce"]}}
    const ui={pet:{id:"a"},screenMode:"front",chat:{model:{revision:"r"}},unoccupied:true}
    const pair={stage:"yarn"}
    Object.assign(g,{ui,round,pair,members:[{pet:{id:"b"}}],lines:[["a",""]],bubble:{},pearl:{},readPage:async()=>current})
    let body
    globalThis.window={desktop:{ask:async(_,data)=>{body=data;return {text:"late answer",freeChat:true}}}}
    await g.generate(round,g.lines[0])
    assert.deepEqual(body.page,["work"])
    assert.deepEqual(body.evidence,round.page.evidence)
    assert.deepEqual(body.memory,[])
    assert(!JSON.stringify(body).includes("here"))
    assert.equal(g.round,null)
    assert.equal(g.pair,pair)
    assert.equal(g.lines.length,0)
    assert.equal(history.dialogue.length,0)
  }
})
test("only automatic photos are cancelled when foreground changes during a reply", async t=>{
  const old=globalThis.window
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old})
  for(const automatic of [true,false]){
    const g=Object.create(School.prototype)
    const history={dialogue:[],past:[]}
    const round={team:["a","b"],scene:"page",revision:"r",history,page:{photo:"picture",automatic}}
    const ui={pet:{id:"a"},screenMode:"",chat:{model:{revision:"r"}},unoccupied:true}
    const calls=[]
    Object.assign(g,{ui,round,owner:"a",photoMode:"browser",members:[{pet:{id:"b"}}],
      lines:[["a",""]],bubble:{hidden:true},pearl:{}})
    globalThis.window={desktop:{ask:async(name,data)=>{
      calls.push(data.op||name)
      assert.equal(data.photo,"picture")
      if(name==="schoolTurn")return {text:"visible"}
      return {same:false}
    }}}
    await g.generate(round,g.lines[0])
    assert.deepEqual(calls,automatic?["schoolTurn","check","end"]:["schoolTurn"])
    assert.equal(g.lines[0]?.[1],automatic?undefined:"visible")
  }
})
test("failed middle speaker retries in place without silencing the third", async t=>{
  const old=globalThis.window
  t.after(()=>{if(old===undefined)delete globalThis.window;else globalThis.window=old})
  const g=Object.create(School.prototype)
  const team=["a","b","c"]
  const history={dialogue:[{id:"a",text:"turn0"}],past:[]}
  const round={team,revision:"r",scene:"meet",history,candidates:["c"]}
  const ui={pet:{id:"a"},chat:{model:{revision:"r"}},unoccupied:true}
  Object.assign(g,{ui,round,members:team.slice(1).map(id=>({pet:{id}})),
    lines:[["a","turn0"],["b",""]],bubble:{hidden:false},topic:()=>"auto",at:42})
  const calls=[]
  globalThis.window={desktop:{ask:async(_,data)=>{
    calls.push([data.actor,data.retry,data.dialogue.length])
    return data.actor==="b"?{retry:true}:{text:"turn2"}
  }}}
  await g.generate(round,g.lines[1])
  assert.deepEqual(calls,[["b",false,1],["b",true,1],["c",false,1]])
  assert.deepEqual(g.lines,[["a","turn0"],["c","turn2"]])
  assert.equal(g.at,42)
  assert.equal(g.bubble.hidden,false)
  assert.equal(g.retryAt,0)
  assert.equal(g.error,"")
  assert.equal(history.dialogue.length,1)
})
test("crowded fish settle near the drop instead of scattering, including corners", () => {
  for (const x of [68, 500, 932])
    for (const y of [66, 400, 734]) {
      const point = { x, y }
      const spots = spaceApart([point, point, point], { width: 1000, height: 800 })
      assert.deepEqual(spots[0], point)
      assert(spots.every((p) => p.y === point.y))
      for (const [i, p] of spots.entries()) {
        assert(p.x >= 68 && p.x <= 932 && p.y >= 66 && p.y <= 734)
        assert(Math.hypot(x - p.x, y - p.y) < 280)
        for (const q of spots.slice(0, i)) assert(Math.abs(p.x - q.x) >= 125 || Math.abs(p.y - q.y) >= 106)
      }
    }
})
test("one local inspection triggers a team discussion and sends no page content", async () => {
  const { Conversation } = await import("../conversation.mjs")
  const calls = [],
    scenes = []
  const ui = {
    screenMode: "front",
    x: 120,
    y: 80,
    school: {
      react: (scene) => {
        scenes.push(scene)
        return true
      },
    },
  }
  const chat = new Conversation(ui)
  const old = globalThis.window
  globalThis.window = {
    desktop: {
      ask: async (name) => {
        calls.push(name)
        return "video local-danmaku bright"
      },
    },
  }
  try {
    await chat.look(true)
    assert.deepEqual(calls, ["inspect"])
    assert.deepEqual(scenes, ["danmaku"])
    assert.deepEqual(chat.observed.cues, ["bright"])
    assert.deepEqual(chat.log, [])
    ui.screenMode = ""
    await chat.look(true)
    assert.equal(calls.length, 1)
  } finally {
    if (old === undefined) delete globalThis.window
    else globalThis.window = old
  }
})

test("late or failed AI calls cannot produce scripted or stale lines", async () => {
  const old = globalThis.window
  const g = Object.create(School.prototype)
  const round = { manual: true, revision: "r", team: ["a", "b"], candidates:[], history: { dialogue: [], past: [] } }
  const line = ["a", ""]
  Object.assign(g, {
    ui: { pet: { id: "a" }, chat: { model: { revision: "r" } }, unoccupied: true, notice: () => {} },
    members: [],
    lines: [line],
    round,
    topic: () => "auto",
    bubble: {},
    pearl: {},
    toy: {},
  })
  try {
    let release
    globalThis.window = {
      desktop: {
        ask: () =>
          new Promise((resolve) => {
            release = resolve
          }),
      },
    }
    const pending = g.generate(round, line)
    g.end()
    release({ text: "stale" })
    await pending
    assert.equal(line[1], "")
    g.round = round
    g.lines = [line]
    const failed = g.generate(round, line)
    release({ error: "offline" })
    await failed
    assert.equal(g.error, "offline")
    assert(!g.speaking && g.bubble.hidden)
    assert.equal(line[1], "")
  } finally {
    if (old === undefined) delete globalThis.window
    else globalThis.window = old
  }
})

test("a cat can bristle and its listener flinches only while present", () => {
  const school = Object.create(School.prototype)
  Object.assign(school, {
    ui: {},
    lines: [["cat", "哼！别抢我的毛线球"]],
    at: 5000,
    spokenAt: 500,
    round: { team: ["cat", "other"] },
  })
  const reaction = (id) => {
    const pose = {}
    school.gesture({ pet: { id }, style: { form: "cat" } }, pose, 1000)
    return pose.act
  }
  assert.equal(reaction("cat"), "hiss")
  assert.equal(reaction("other"), "startle")
  assert.equal(reaction("unrelated"), undefined)
  school.ui.reduced = true
  assert.equal(reaction("cat"), undefined)
})
test("yarn returns to the paw and grooming yields to dragging", async () => {
  const { animalMotion } = await import("../kitten.mjs")
  const frame = (act, progress, touch) => animalMotion({ act, progress, touch })
  const near = frame("yarn", 0.25),
    far = frame("yarn", 0.375)
  assert(near.reach > far.reach && near.ballX > far.ballX && near.ballY > far.ballY)
  assert.equal(frame("groom", 0.5).turn, 1)
  assert.equal(frame("groom", 0.5, { kind: "lift" }).turn, 0)
  assert.equal(frame("wash", 0.5).wash, 1)
})
test("keep chosen artwork and avoid duplicate fallback human roles", async () => {
  const { distinctDesign, identity } = await import("../identity.mjs")
  const base = identity({ id: "test" })
  const other = distinctDesign(base, [base])
  const third = distinctDesign(base, [base, other])
  assert.equal(new Set([base.role, other.role, third.role]).size, 3)
  const custom = { ...base, atlas: {} }
  assert.equal(distinctDesign(custom, [base, other]), custom)
})

test("retired hybrid becomes a normal walking cat and stays out of the menu", async () => {
  const { forms, swims, savedForm, preference } = await import("../behavior.mjs")
  const storage = new Map([["form.a", JSON.stringify({ form: "whaleCat" })]])
  const selected = preference({ getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) }, "a")
  assert.equal(selected.form, "cat")
  assert.equal(savedForm("whaleCat"), "cat")
  assert.equal(JSON.parse(storage.get("form.a")).form, "cat")
  assert.equal(swims("cat"), false)
  assert(!Object.hasOwn(forms, "whaleCat"))
})
