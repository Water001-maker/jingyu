import test from "node:test"
import assert from "node:assert/strict"
import {stateFor, stageLines, feelingPose, comfortPath, beatDuration} from "../together.mjs"
import {dispositionKeys} from "../dispositions.mjs"
import {feelingTraits,validDispositions} from "../../../app/dispositions.mjs"
import {School,recallTeam} from "../school.mjs"

const team=["a","b","c"]
const response={ensemble:true,origin:{key:"page.photo",label:"一起看图"},lines:[
  {id:"b",mood:"美",text:"好漂亮。"},
  {id:"b",mood:"喜",to:"a",text:"想多看会。"},
  {id:"a",mood:"暖",to:"b",text:"我也是。"},
  {id:"b",mood:"静",to:"a",text:"嗯。"}
]}

test("the actual cast chooses who speaks and can agree, pause, repeat a speaker or stay quiet",()=>{
  const rows=stageLines(response,team)
  assert.deepEqual(rows.map(r=>r[0]),["b","b","a","b"])
  assert.equal(rows[2][1],"我也是。")
  assert.equal(rows[0][2].origin.key,"page.photo")
  assert(!rows[1][2].origin)
  assert.deepEqual(stageLines({ensemble:true,lines:[]},team),[])
  for(const part of [{id:"missing"},{to:"missing"},{to:"b"},{text:""},{mood:"run()"},{text:"长".repeat(121)}]){
    const lines=structuredClone(response.lines)
    Object.assign(lines[0],part)
    assert.equal(stageLines({ensemble:true,lines},team),null)
  }
  assert.equal(stageLines({ensemble:true,lines:response.lines.slice(0,2)},team),null)
  assert.equal(stageLines({text:"old server"},team),null)
})

test("a longer live utterance survives the complete turn without clipping",()=>{
  const text="长".repeat(92)
  const bundle={ensemble:true,live:true,cue:"next",lines:[{id:"a",mood:"奇",text}]}
  assert.equal(stageLines(bundle,team)[0][1],text)
  assert.equal(stageLines({...bundle,lines:[{id:"a",mood:"奇",text:"长".repeat(121)}]},team),null)
})
test("reading time follows cadence without flashing a brief agreement",()=>{
  assert(beatDuration("嗯。")>=1900)
  assert(beatDuration("好看。")<beatDuration("我也很喜欢这个颜色。"))
  assert(beatDuration("我也很喜欢这个颜色。",false,true)<beatDuration("我也很喜欢这个颜色。"))
  assert(beatDuration("啊！",true)>=2500)
  assert(beatDuration("好".repeat(60))<=8500)
})
test("all forms react within their normal frame and gently return to baseline",()=>{
  for(const form of ["cat","whale","sailor"])for(const mood of "怕惊喜美羞哄逗奇静倔笑暖")for(const listening of [false,true]){
    const f=time=>feelingPose(form,mood,listening,time,3200)
    assert(!f(0)&&!f(3200)&&!f(-50)&&!f(4000))
    if(listening)assert(!f(240))
    for(let i=300;i<3200;i+=50){
      const pose=f(i)
      assert(Math.abs(pose.lift)<=10&&Math.abs(pose.tilt)<=0.15&&Math.abs(pose.sway)<=6)
      assert(pose.progress>0&&pose.progress<1)
    }
    assert(Math.abs(f(3199).lift)<.001)
  }
  assert.equal(stateFor({pet:{status:"在家睡觉"}},true),"困倦")
  assert.equal(stateFor({route:{}},true),"玩耍中")
  assert.equal(stateFor({route:{}},false),"兴奋")
})

test("only each role's own narrow local disposition overrides the public fallback, never free text",()=>{
  const labels=dispositionKeys("名字和住址都不分享，很傲娇，偶尔害羞，爱捉弄人。并不胆小。")
  assert.deepEqual(labels,["guarded","shy","playful"])
  assert.deepEqual(dispositionKeys("并不害羞，不是傲娇，不胆小，一点也不怕黑。"),[])
  const qualities=feelingTraits("温柔，个人资料","直来直去",labels)
  assert.match(qualities[0],/嘴硬/)
  assert(!qualities.join("").match(/个人资料|住址|反应快/))
  assert(validDispositions([labels,[]],2))
  assert(!validDispositions([labels,["arbitrary"]],2))
  assert(!validDispositions([["soft","soft"],[]],2))
})
test("rotating the opener rotates the matching profile and state without mixing members",t=>{
  const original=globalThis.localStorage
  t.after(()=>{globalThis.localStorage=original})
  const data=new Map([["persona.fish.a","傲娇，私人信息"],["persona.fish.c","好奇心强"]])
  globalThis.localStorage={getItem:key=>data.get(key)}
  const a=Object.assign(pet("a",80),{chat:{model:{revision:"r"}}})
  const b=pet("b",240),c=pet("c",500)
  c.route={}
  const g=Object.assign(Object.create(School.prototype),{ui:a,owner:"a",lines:[],members:[b,c],pearl:{},bubble:{},queueTurn(){}})
  g.begin([c,a,b],"page",true,{photo:"myphoto",automatic:false})
  assert.deepEqual(g.round.team,["c","a","b"])
  assert.deepEqual(g.round.dispositions,[["curious"],["guarded"],[]])
  assert.deepEqual(g.round.feelings,["兴奋","放松","放松"])
  assert(!JSON.stringify(g.round).includes("私人信息"))
})

function pet(id,x){return {pet:{id,name:id},x,y:370,style:{form:"cat"},el:{},shown:true}}
const area={width:1100,height:800}
test("comfort paths move only the initiator, never stack cats and never override a drag or a user action",()=>{
  const a=pet("a",80),b=pet("b",450),c=pet("c",730)
  const all=[a,b,c]
  a.area=area
  a.unoccupied=true
  a.chat={}
  const g=Object.assign(Object.create(School.prototype),{ui:a,members:[b,c],round:{ensemble:true,team},lines:[],bubble:{},pearl:{}})
  assert.deepEqual(comfortPath(b,a,all,area).dest,{x:180,y:370})
  c.x=185
  assert.equal(comfortPath(b,a,all,area),undefined)
  c.x=860
  assert.equal(comfortPath(c,a,all,area),undefined)
  assert(comfortPath(c,a,[a,c],area).dest.x>=c.x-380)
  for(const flag of ["reduced","quiet","pin","tour","drag","playing"]){
    a[flag]=true
    g.respond(b,a,"暖",1000)
    assert(!b.slide)
    a[flag]=false
  }
  b.clip={manual:true}
  g.respond(b,a,"暖",1000)
  assert(!b.slide)
  b.clip=null
  g.respond(b,a,"美",1000)
  assert(!b.slide)
  g.respond(b,a,"哄",1000)
  assert.equal(b.slide.to.x,180)
  assert(!a.trip&&!c.slide)
  assert.equal(b.x,450)
  g.end(true)
  assert(!b.slide)
})

test("the visible transcript keeps page replies while later play prompts stay private",()=>{
  let value
  const storage={getItem:()=>value,setItem:(_,v)=>{value=v}}
  const log=()=>recallTeam("a",team,storage)
  log().heard("a","来玩吧。","cat.ready",{key:"play",label:"玩耍"})
  for(const key of ["page.photo","page.work","page.coffee"]){
    const view=log()
    view.heard("b","这行是图里的。",undefined,{key})
    view.heard("a","同一轮的回复。")
  }
  const after=log()
  assert.equal(after.archive.length,7)
  assert.deepEqual(after.past,[{id:"a",text:"来玩吧。"}])
  assert.deepEqual(after.recent,["play"])
  value=JSON.stringify(after.archive.slice(1).map(({localOnly,...row})=>row))
  assert.deepEqual(log().past,[])
})
function harness(t,automatic){
  const originalWindow=globalThis.window,originalDocument=globalThis.document
  t.after(()=>{globalThis.window=originalWindow;globalThis.document=originalDocument})
  const calls=[],shown=[],saved=new Map()
  const history=recallTeam("a",team,{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)})
  const round={manual:!automatic,scene:"page",revision:"r",ensemble:true,feelings:["放松","好奇","安静"],history,team,page:{photo:"ticket",automatic}}
  const a=Object.assign(pet("a",100),{chat:{model:{revision:"r"}},unoccupied:true,area,notice(){},pin:true})
  const g=Object.assign(Object.create(School.prototype),{ui:a,members:[pet("b",300),pet("c",550)],round,keys:[],owner:"a",next:Infinity,
    toy:{},pearl:{},photoMode:"browser",lines:[["a",""]],bubble:{hidden:true,style:{},offsetHeight:70,replaceChildren(name,text){shown.push([name.textContent,text])}}})
  g.autoKey=g.consentKey
  for(const m of g.members){
    m.ctx={setTransform(){},clearRect(){}}
    m.shown=true
  }
  a.pointer={x:100,y:700}
  a.drag=true // freeze unrelated locomotion in this minimal DOM fixture
  globalThis.document={createElement:()=>({}),createTextNode:v=>v}
  let current=true
  globalThis.window={desktop:{ask:async(name,data)=>{
    calls.push([name,data])
    if(name==="schoolTurn")return response
    return {same:current}
  }}}
  return {g,round,shown,calls,switchPage:()=>{current=false}}
}
test("an automatic encounter cannot throw away the photo before inference starts",t=>{
  const {g}=harness(t,true)
  let meets=0
  g.round=null
  g.lines=[]
  g.ui.pin=false
  g.ui.trip={kind:"roam"}
  g.members[0].x=230
  g.meet=()=>{meets++;return true}
  g.encounterAfter=0
  g.checking=true
  g.frame(Date.now())
  assert.equal(meets,0)
  g.checking=false
  g.frame(Date.now())
  assert.equal(meets,1)
})
function liveHarness(t,answers){
  const game=harness(t,true)
  const {g,round,shown}=game,requests=[],ends=[]
  g.linked=true
  g.photoMode="desktop"
  g.ui.reportViewEnd=(...args)=>ends.push(args)
  const ask=window.desktop.ask
  window.desktop.ask=async(name,data)=>{
    if(name!=="schoolTurn")return ask(name,data)
    assert.equal(data.live,true)
    assert.equal(data.actor,team[0])
    assert.deepEqual(data.dialogue,[])
    assert.deepEqual(data.memory,[])
    assert.equal(data.photo,"ticket")
    assert.equal(shown.length,requests.length)
    requests.push(data)
    return answers(requests.length-1,data)
  }
  const now=Date.now
  let time=now()
  Date.now=()=>time
  t.after(()=>{Date.now=now})
  const advance=async()=>{
    time=g.at?Math.max(time+10,g.at+1):time+16
    g.frame(time)
    await new Promise(r=>setImmediate(r))
  }
  return {...game,round,advance,requests,ends}
}
const liveRow=n=>({ensemble:true,live:true,cue:"cue"+n,origin:response.origin,lines:[
  {id:team[n%3],mood:"暖",text:"说给伙伴听"+n}
]})
const quiet={ensemble:true,live:true,lines:[],stop:"quiet"}
test("live playback acknowledges only displayed lines and lets silence end either a short or a long exchange",async t=>{
  for(const length of [1,2,23]){
    const {g,round,shown,requests,ends,advance}=liveHarness(t,n=>n<length?liveRow(n):quiet)
    await g.generate(round,g.lines[0])
    assert.equal(requests.length,1)
    assert.equal(shown.length,0)
    // A prefetched line that waited behind a bubble needs one fresh
    // context check, then the next paint can display it.
    for(let n=0;n<length*3+2&&g.round;n++)await advance()
    assert.equal(g.round,null)
    assert.equal(shown.length,length)
    assert.equal(requests.length,length+1)
    assert.deepEqual(requests.map(p=>p.cue),[undefined,...Array.from({length},(_,n)=>"cue"+n)])
    assert.deepEqual(ends,[[length,true,"quiet"]])
    assert.equal(round.history.archive.length,length)
    assert.equal(round.history.archive.filter(p=>p.first).length,1)
    assert(round.history.archive.every(p=>p.localOnly))
    assert(!JSON.stringify(round.history.archive).includes("cue"))
  }
})
test("a slow speaker can think past bubble expiry, without replay, double calls or a phantom pause ending the round",async t=>{
  let release
  const {g,round,shown,advance,requests,ends}=liveHarness(t,n=>n===0?liveRow(0):n===1?new Promise(r=>{release=r}):quiet)
  await g.generate(round,g.lines[0])
  await advance()
  await advance()
  await advance()
  assert.equal(shown.length,1)
  assert.equal(requests.length,2)
  assert.equal(ends.length,0)
  assert(g.round&&g.bubble.hidden)
  release(liveRow(1))
  await new Promise(r=>setImmediate(r))
  await advance()
  await advance()
  assert.equal(shown.length,2)
  assert.deepEqual(ends,[[2,true,"quiet"]])
})
test("live speech is discarded on focus change, error, repeated cue or late reply to an abandoned round",async t=>{
  for(const mode of ["switch","failure","same","cancel"]){
    let release
    const {g,round,shown,advance,ends,switchPage}=liveHarness(t,n=>n===0?liveRow(0):new Promise(r=>{release=r}))
    await g.generate(round,g.lines[0])
    await advance()
    if(mode==="switch")switchPage()
    if(mode==="cancel")g.end(true)
    release(mode==="failure"?{error:"offline"}:mode==="same"?liveRow(0):liveRow(1))
    await new Promise(r=>setImmediate(r))
    await advance()
    assert.equal(shown.length,1)
    assert.equal(round.history.archive.length,1)
    assert.deepEqual(ends,[[1,false,["switch","cancel"].includes(mode)?"interrupted":"error"]])
  }
})

test("an older server queues the full scene, records only heard lines and discards the rest on an automatic page change",async t=>{
  const {g,round,calls,shown,switchPage}=harness(t,true)
  await g.generate(round,g.lines[0])
  assert.equal(calls[0][1].ensemble,true)
  assert.deepEqual(calls[0][1].feelings,round.feelings)
  assert.equal(round.history.archive.length,0)
  g.frame(Date.now())
  assert.deepEqual(shown,[["b","好漂亮。"]])
  switchPage()
  g.frame(g.at+1)
  await new Promise(resolve=>setImmediate(resolve))
  assert(!g.round&&!g.lines.length)
  assert.equal(round.history.archive.length,1)
  assert.equal(round.history.archive[0].mood,"美")
  assert.deepEqual(calls.map(([name,data])=>data.op||name),["schoolTurn","check","check","end"])
})
test("a manual image has no foreground check, preserves repeated speakers and stores no draft or photo",async t=>{
  const {g,round,calls,shown,switchPage}=harness(t,false)
  switchPage()
  await g.generate(round,g.lines[0])
  const realNow=Date.now
  let time=realNow()
  t.after(()=>{Date.now=realNow})
  Date.now=()=>time
  for(let frame=0;frame<35 && g.round;frame++){
    g.frame(time)
    await Promise.resolve()
    time+=g.at?3200:16
  }
  assert.deepEqual(shown,response.lines.map(p=>[p.id,p.text]))
  assert.deepEqual(round.history.archive.map(p=>p.text),response.lines.map(p=>p.text))
  assert(!JSON.stringify(round.history.archive).includes("ticket"))
  assert.deepEqual(calls.map(([name,data])=>data.op||name),["schoolTurn","end"])
})
