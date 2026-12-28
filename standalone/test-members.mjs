import {test} from "node:test"
import assert from "node:assert/strict"
import {randomBytes,createHash} from "node:crypto"
import {createAuth} from "./auth.mjs"
import {webOptions} from "./config.mjs"
import {asMember,getChatGPTUser} from "./runtime.mjs"

const origin="https://192.0.2.10"
const codes=[0,1].map(()=>randomBytes(24).toString("base64url"))
const members=codes.map((code,i)=>({id:"member-"+i,digest:createHash("sha256").update(code).digest("hex")}))
function options(entries,site=origin) {
  const saved=process.env
  try {
    process.env={SITE_ORIGIN:site,OWNER_PASSWORD_HASH:"0".repeat(32)+"."+"0".repeat(64),DEEPOCEAN_MEMBERS:JSON.stringify(entries)}
    return webOptions()
  } finally { process.env=saved }
}
test("reject ambiguous or insecure membership",()=>{
  for(const list of [[],[...members,members[0]],[members[0],{...members[1],digest:members[0].digest}],
    [{...members[0],id:"mcp:user"}],[{...members[0],digest:"bad"}]])assert.throws(()=>options(list))
  assert.throws(()=>options(members,"http://127.0.0.1:18740"))
})
test("individual sessions, identity isolation, logout and revocation",async()=>{
  const auth=createAuth(options(members))
  const login=code=>auth.signIn(new Request(origin+"/auth/login",{method:"POST",body:new URLSearchParams({password:code})}))
  assert.match(await auth.page().text(),/个人登录码/)
  assert.equal((await login("wrong")).status,401)
  const reqs=await Promise.all(codes.map(async(code,i)=>{
    const r=await login(code)
    assert.equal(r.status,303)
    const set=r.headers.get("set-cookie")
    assert.match(set,/HttpOnly.*Secure/)
    assert(!set.includes(code))
    const req=new Request(origin,{headers:{cookie:set.split(";")[0],"oai-authenticated-user-id":"standalone:owner"}})
    assert.equal(auth.userId(req),"standalone:member-"+i)
    return req
  }))
  await Promise.all(reqs.map((req,i)=>asMember(auth.userId(req),async()=>{
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal((await getChatGPTUser()).userId,"standalone:member-"+i)
  })))
  auth.signOut(reqs[0])
  assert.equal(auth.userId(reqs[0]),null)
  assert.equal(auth.userId(reqs[1]),"standalone:member-1")
  assert.equal(createAuth(options([members[0]])).userId(reqs[1]),null)
})
