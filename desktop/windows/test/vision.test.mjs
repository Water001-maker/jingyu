import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import vision from "../vision.cjs"

const info={whale:"a",team:["a","b","c"],revision:"v1"}
const png=Buffer.from("89504e470d0a1a0a00000000","hex")
function fixture(t){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"pet-photo-"))
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}))
  const state={sent:[],released:[],captures:[],answer:1,mark:"A"}
  const deps={
    settings:path.join(tmp,"settings.json"),blocked:()=>!!state.blocked,window:()=>undefined,
    dialog:{showMessageBox:async()=>({response:state.answer})},
    nativeImage:{createFromBuffer:b=>({isEmpty:()=>false,getSize:()=>({width:8,height:8}),
      toJPEG:quality=>state.compress(quality),resize:()=>({toBitmap:()=>Buffer.alloc(80*48*4,b.at(-1))})})},
    announce:async()=>{state.notices=(state.notices||0)+1;return state.notice?state.notice():true},
    capture:async(_,apps)=>{
      state.captures.push(apps)
      await state.before?.()
      if(apps==="@desktop-check")return state.mark
      return state.mark+" "+(state.image||png).toString("base64")
    },
    bay:()=>({shareImage:async(meta,b)=>{
      state.sent.push([meta,b])
      await state.uploading?.()
      return {photo:"photo"+state.sent.length}
    },releaseImage:async({photo})=>state.released.push(photo)})
  }
  const client=vision.createVision(deps)
  state.call=(op,extra)=>client.handle({...info,op,...extra})
  state.restart=()=>vision.createVision(deps)
  state.suspend=client.suspend
  return state
}
test("the desktop has a separate, team-bound grant and one announced frame per cooldown",async t=>{
  const f=fixture(t)
  f.mark="desk:123-a-b"
  await f.call("auto")
  assert.equal(f.captures.length,0)
  await f.call("consent",{mode:"desktop"})
  assert.equal(await f.restart().handle({...info,op:"scope"}),"desktop")
  assert.equal(await f.call("scope",{team:["a","b"]}),"")
  const ref=await f.call("auto")
  assert.equal(f.notices,1)
  assert.equal(ref.photo,"photo1")
  assert.deepEqual(f.captures,["@desktop-check","@desktop-check","@desktop"])
  assert.deepEqual(f.sent,[[info,png]])
  assert((await f.call("check",ref)).same)
  f.mark="desk:456-b-c"
  assert(!(await f.call("check",ref)).same)
  assert((await f.call("auto")).unchanged)
  assert.equal(f.notices,1)
  assert.equal(f.captures.filter(p=>p==="@desktop").length,1)
})
test("only large approved desktop frames use a smaller JPEG; manual uploads and fallback remain byte-exact",async t=>{
  const raw=Buffer.concat([png,Buffer.alloc(1024*1024)]),jpeg=Buffer.from([255,216,255,225,255,217])
  for(const scenario of ["small","bigger","error","manual","cancel"]){
    const f=fixture(t),qualities=[]
    f.mark="desk:1-ab-ba"
    f.image=raw
    f.compress=q=>{
      qualities.push(q)
      if(scenario==="error")throw Error("unavailable")
      return scenario==="bigger"?Buffer.alloc(raw.length+20):jpeg
    }
    if(scenario==="manual")await f.call("share",{bytes:raw})
    else{
      await f.call("consent",{mode:"desktop"})
      if(scenario==="cancel")f.notice=()=>false
      await f.call("auto")
    }
    assert.deepEqual(qualities,["cancel","manual"].includes(scenario)?[]:[94])
    if(scenario==="cancel")assert.equal(f.sent.length,0)
    else assert.deepEqual(f.sent[0][1],scenario==="small"?jpeg:raw)
  }
})
test("no desktop pixels if a private foreground, cancellation, focus switch or lock interrupts the countdown",async t=>{
  for(const scenario of ["private","cancel","switch","lock","revoke"]){
    const f=fixture(t)
    await f.call("consent",{mode:"desktop"})
    f.mark=scenario==="private"?"skip":"desk:123-a-b"
    f.notice=async()=>{
      if(scenario==="lock")f.blocked=true
      if(scenario==="switch")f.mark="desk:123-c-d"
      if(scenario==="revoke")await f.call("consent",{mode:""})
      return scenario!=="cancel"
    }
    assert.deepEqual(await f.call("auto"),{})
    assert.equal(f.notices||0,scenario==="private"?0:1)
    assert(!f.captures.includes("@desktop"))
    assert.equal(f.sent.length,0)
  }
})

test("manual drop previews locally, sends original on confirmation and releases it once",async t=>{
  const f=fixture(t)
  assert.equal((await f.call("preview",{bytes:png,mode:"drop"})).url,"data:image/png;base64,"+png.toString("base64"))
  assert.equal(f.sent.length,0)
  await assert.rejects(f.call("share",{bytes:Buffer.from("not image")}))
  const ref=await f.call("share",{bytes:png})
  assert.deepEqual(f.sent,[[info,png]])
  assert.deepEqual(f.captures,[])
  await f.call("end",ref)
  await f.call("end",ref)
  assert.deepEqual(f.released,["photo1"])
})
test("no capture by default, on cancellation, team/revision change, lock or revocation",async t=>{
  const f=fixture(t)
  await f.call("auto")
  f.answer=0
  assert.equal(await f.call("consent",{mode:"editor"}),"")
  await f.call("auto")
  f.answer=1
  await f.call("consent",{mode:"editor"})
  assert.equal(await f.restart().handle({...info,op:"scope",team:["a","c","b"]}),"editor")
  await f.call("auto",{team:["a","b"]})
  await f.call("auto",{revision:"v2"})
  f.blocked=true
  await f.call("auto")
  f.blocked=false
  await f.call("consent",{mode:""})
  await f.call("auto")
  assert.deepEqual(f.captures,[])
})
test("stable foreground only, no duplicate upload, old replies suppressed on image or window change",async t=>{
  const f=fixture(t)
  await f.call("consent",{mode:"browser"})
  f.before=()=>{if(f.captures.length===2)f.mark="B"}
  await f.call("auto")
  assert.equal(f.sent.length,0)
  const ref=await f.call("auto")
  assert.deepEqual(f.sent,[[info,png]])
  assert.equal((await f.call("check",ref)).same,true)
  assert.ok(f.captures.every(s=>s.includes("chrome")&&!s.includes("codex")))
  assert.ok((await f.call("auto")).unchanged)
  f.image=Buffer.from(png)
  f.image[11]=255
  assert.equal((await f.call("check",ref)).same,false)
  f.image=png
  f.mark="C"
  assert.equal((await f.call("check",ref)).same,false)
  assert.ok((await f.call("auto")).unchanged)
  assert.equal(f.sent.length,1)
  f.suspend()
  assert.deepEqual(f.released,[ref.photo])
})
test("an identified video can progress during the same conversation without sharing additional frames",async t=>{
  const f=fixture(t)
  f.mark="player:one"
  await f.call("consent",{mode:"browser"})
  f.before=()=>{f.image=Buffer.from(png);f.image[11]=f.captures.length%2?0:255}
  const ref=await f.call("auto")
  assert.equal(ref.photo,"photo1")
  assert.equal((await f.call("check",ref)).same,true)
  assert.equal((await f.call("check",ref)).same,true)
  assert.ok((await f.call("auto")).unchanged)
  assert.equal(f.sent.length,1)
  f.mark="player:other"
  assert.equal((await f.call("check",ref)).same,false)
  f.mark="one"
  assert.equal((await f.call("check",ref)).same,false)
  f.mark="player:one"
  f.blocked=true
  assert.notEqual((await f.call("check",ref)).same,true)
  assert.equal(f.sent.length,1)
})
test("revocation during capture and suspend during upload prevent model access",async t=>{
  const f=fixture(t)
  await f.call("consent",{mode:"office"})
  f.before=()=>f.call("consent",{mode:""})
  assert.deepEqual(await f.call("auto"),{})
  assert.equal(f.sent.length,0)
  f.before=null
  await f.call("consent",{mode:"office"})
  f.uploading=f.suspend
  assert.deepEqual(await f.call("auto"),{})
  assert.deepEqual(f.released,["photo1"])
})

test("keep pixels local until the initiating turn, deliver once, then send cues only",async()=>{
  const requests=[]
  const api=async body=>{
    requests.push(body)
    if(body.mode==="start")return {id:"frame-id"}
    if(body.mode==="append"&&!body.final)return {ok:true}
    return {ensemble:true,live:true,cue:"next"}
  }
  const relay=vision.createPhotoRelay(api,()=>1,()=>true)
  const bytes=Buffer.alloc(299999,42)
  const ticket=await relay.shareImage(info,bytes,()=>true)
  assert.equal(requests.length,1)
  assert(!requests[0].part)
  const turn={...ticket,...info,live:true,ensemble:true,action:"desktopSchool"}
  const [one,two]=await Promise.all([relay.sendTurn(turn),relay.sendTurn(turn)])
  assert.deepEqual(one,two)
  const chunks=requests.slice(1)
  assert.equal(chunks.length,3)
  assert(chunks.every((p,i)=>p.index===i&&p.action==="desktopPhoto"&&p.final===!!p.turn))
  assert.deepEqual(Buffer.concat(chunks.map(c=>Buffer.from(c.part,"base64"))),bytes)
  assert.equal(chunks.at(-1).turn,turn)
  await relay.sendTurn({...turn,cue:one.cue})
  assert.equal(requests.at(-1).action,"desktopSchool")
  assert(!requests.at(-1).part)
  await relay.releaseImage({...ticket,...info})
})
test("revocation between transfer chunks stops the upload before any AI turn",async()=>{
  const requests=[]
  let generation=0
  const relay=vision.createPhotoRelay(async body=>{
    requests.push(body)
    if(body.mode==="start")return {id:"frame-id"}
    if(body.mode==="append")generation++
    return {ok:true}
  },()=>generation,()=>true)
  const ticket=await relay.shareImage(info,Buffer.alloc(300000),()=>true)
  const first=await relay.sendTurn({...ticket,...info,live:true,ensemble:true})
  assert(first.error)
  assert.deepEqual(requests.map(r=>r.mode),["start","append","end"])
  assert(!requests.some(r=>r.turn))
})
