import {test} from "node:test"
import assert from "node:assert/strict"
import {randomBytes,scryptSync} from "node:crypto"
import {createAuth} from "./auth.mjs"
import {webOptions} from "./config.mjs"
import {asMember,getChatGPTUser} from "./runtime.mjs"

const origin="https://192.0.2.10"
const password=randomBytes(24).toString("base64url")
const salt=randomBytes(16).toString("hex")
const hash=salt+"."+scryptSync(password,salt,32).toString("hex")
function options(access,site=origin) {
  const saved=process.env
  try {
    process.env={SITE_ORIGIN:site,OWNER_PASSWORD_HASH:hash,DEEPOCEAN_PUBLIC:access}
    return webOptions()
  } finally { process.env=saved }
}
const request=(cookie="",method="GET")=>new Request(origin,{method,headers:{cookie,"oai-authenticated-user-id":"standalone:owner"}})

test("guest access is explicit and HTTPS only",()=>{
  assert.throws(()=>options("1","http://127.0.0.1:18740"))
  for(const access of [undefined,"","0","false"])assert.equal(createAuth(options(access)).visitor(request()),null)
})
test("anonymous visits survive restart, remain separate and cannot claim an owner identity",async()=>{
  const auth=createAuth(options("1"))
  assert.equal(auth.visitor(request("","POST")),null)
  const guests=[auth.visitor(request()),auth.visitor(request())]
  assert.notEqual(guests[0].userId,guests[1].userId)
  await Promise.all(guests.map(async({userId,setCookie})=>{
    assert.match(setCookie,/^__Host-deepocean-guest=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000$/)
    const cookie=setCookie.split(";")[0]
    assert.match(userId,/^guest:[a-f0-9]{64}$/)
    assert(!userId.includes(cookie.split("=")[1]))
    const req=request(cookie,"POST")
    assert.equal(auth.userId(req),null)
    assert.deepEqual(createAuth(options("1")).visitor(req),{userId,setCookie:null})
    assert.equal(auth.visitor(request(cookie),true).setCookie,setCookie)
    await asMember(auth.visitor(req).userId,async()=>{
      await new Promise(resolve=>setImmediate(resolve))
      assert.equal((await getChatGPTUser()).userId,userId)
    })
  }))
  assert.equal(auth.visitor(request("__Host-deepocean-guest=standalone:owner","POST")),null)
})
test("public access never exposes password login, even with the correct password",async()=>{
  const auth=createAuth(options("1"))
  const guest=auth.visitor(request())
  const cookie=guest.setCookie.split(";")[0]
  assert.equal(auth.page().status,404)
  const res=await auth.signIn(new Request(origin+"/auth/login",{method:"POST",headers:{cookie},body:new URLSearchParams({password})}))
  assert.equal(res.status,404)
  assert.equal(res.headers.get("set-cookie"),null)
  const req=request(cookie)
  assert.equal(auth.userId(req),null)
  assert.equal(auth.signOut(req).headers.get("location"),"/")
  assert.equal(auth.visitor(req).userId,guest.userId)
})
test("private deployments keep their own access gate",async()=>{
  const auth=createAuth(options("0"))
  const res=await auth.signIn(new Request(origin+"/auth/login",{method:"POST",body:new URLSearchParams({password})}))
  assert.equal(res.status,303)
  assert.equal(res.headers.get("location"),"/")
  const req=request(res.headers.get("set-cookie").split(";")[0])
  assert.equal(auth.userId(req),"standalone:owner")
  auth.signOut(req)
  assert.equal(auth.userId(req),null)
})
