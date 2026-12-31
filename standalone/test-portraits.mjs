import test from "node:test"
import assert from "node:assert/strict"
import { portraitService } from "./portraits.mjs"

const fixture = { whale:"A",first:"human",gender:"女",appearance:"海军蓝发带",reference:"data:image/jpeg;base64,/9j/2Q==" }
const actor = { forms:{cat:"小猫", human:"水手"}, revision:"one" }
const setup = draw => portraitService({ key:"private", allowed:u=>u==="owner",
  brief:async (owner,id)=>owner==="owner" && id==="A"?actor:null,draw })
const signal = new AbortController().signal

test("an unauthenticated, unpaired, malformed or cross-account request cannot start a draw", async()=>{
 let calls=0
 const paint=setup(()=>calls++)
 for(const [user,input,status] of [
  [null,{},401],["guest:abc",fixture,401],["other",fixture,403],
  ["owner",{...fixture,whale:"B"},404],
  ...[{gender:"?"},{first:"other"},{appearance:"a".repeat(401)},{reference:"https://invalid.test/"}]
   .map(change=>["owner",{...fixture,...change},400])
 ])assert.equal((await paint(user,input,signal)).status,status)
 assert.equal(calls,0)
})
test("only visual inputs and an owned brief are forwarded, no simultaneous double submit",async()=>{
 let release
 const wait=new Promise(resolve=>{release=resolve})
 const paint=setup(async(forms,sig,key,options)=>{
  assert.equal(forms,actor.forms)
  assert.equal(key,"private")
  assert.deepEqual(options,{first:"human",gender:"女",appearance:"海军蓝发带",personality:"",reference:Buffer.from("ffd8ffd9","hex")})
  await wait
  return {human:"H",cat:"C",fish:"F"}
 })
 const running=await paint("owner",{...fixture,key:"untrusted",url:"external",private:"do not send"},signal)
 assert.equal((await paint("owner",fixture,signal)).status,409)
 release()
 assert.deepEqual(await running.json(),{sheets:{human:"H",cat:"C",fish:"F"}})
 assert.equal((await paint("owner",fixture,signal)).status,200)
})
test("discard stale results and do not expose provider errors",async()=>{
 const paint=setup(async()=>{actor.revision="two";return {cat:"stale"}})
 assert((await (await paint("owner",fixture,signal)).json()).error)
 const failed=setup(()=>{throw Error("private")})
 assert.doesNotMatch(await (await failed("owner",fixture,signal)).text(),/private/)
})
