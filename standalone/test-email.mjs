import {test} from "node:test"
import assert from "node:assert/strict"
import {randomBytes} from "node:crypto"
import {DatabaseSync} from "node:sqlite"
import {emailAuth,mailGateway,directMail,normalizeEmail,claimGuest} from "./email.mjs"
import {mkdtempSync,readFileSync,rmSync} from "node:fs"
import {join} from "node:path"
import {tmpdir} from "node:os"
import {emailSessions,emailLifetime} from "./sessions.mjs"
import {createAuth} from "./auth.mjs"

const vault=randomBytes(32).toString("base64")
const origin="https://forum.example"
const email="fish@example.org"
const visitor={userId:"guest:"+"a".repeat(64)}
const post=(body,cookie="")=>new Request(origin,{method:"POST",headers:{"content-type":"application/json","x-jingyu":"1",cookie},body:JSON.stringify(body)})
const token=r=>r.headers.get("set-cookie").split(";")[0]
function fixture(emailStore){
 const auth=createAuth({origin,hash:"x.x",publicAccess:true,emailStore})
 let t=1,code=""
 const claims=[]
 const gateway={send:async(p,c)=>{code=c;return true}}
 const handle=emailAuth({gateway,vault,issue:auth.issue,claim:async(...args)=>claims.push(args),now:()=>t})
 const send=(p=email,ip="test")=>handle(post({email:p}),"send",ip,visitor)
 const check=(cookie,opts={})=>handle(post({email,code,...opts},cookie),"verify","test",visitor)
 return {auth,gateway,send,check,claims,wrong:()=>code==="123456"?"654321":"123456",tick:ms=>{t+=ms}}
}

test("DirectMail sends only to the requested address and rejects malformed inputs",async()=>{
 assert.equal(directMail({}),null)
 assert.throws(()=>directMail({DEEPOCEAN_MAIL:"1"}))
 for(const bad of ["",null,"one..two@example.com","a@b","a@b.com,b@c.com","a@b.com\\r\\nBcc:c@d.com","fish@x..org","a@-test.org"])
   assert.equal(normalizeEmail(bad),"")
 assert.equal(normalizeEmail("  FiSh@Example.Org "),email)
 const api=mailGateway({sendMail:async msg=>{
  assert.equal(msg.to.address,email)
  assert.match(msg.text,/012345/)
  assert.match(msg.subject,/鲸语/)
  return {accepted:[email]}
 }},"sender@example.org")
 assert(await api.send(email,"012345"))
})

test("same verified email binds to the same account on a fresh device, claim is explicit",async()=>{
 const ids=[]
 for(const p of [email,email.toUpperCase(),"other@example.org"]){
  const f=fixture()
  const session=token(await f.check(token(await f.send(p)),{email:p,claim:ids.length===0}))
  const id=f.auth.userId(post({},session))
  assert.match(id,/^email:[a-f0-9]{64}$/)
  assert(!id.includes(email))
  assert.deepEqual(f.claims,ids.length===0?[[visitor.userId,id]]:[])
  ids.push(id)
  f.auth.signOut(post({},session))
  assert.equal(f.auth.userId(post({},session)),null)
 }
 assert.equal(ids[0],ids[1])
 assert.notEqual(ids[1],ids[2])
})
test("no email bypass, resend limits, expiry, replay and concurrent submissions",async()=>{
 const f=fixture()
 assert.equal((await f.send("abc")).status,400)
 assert.equal((await f.check("")).status,400)
 const cookie=token(await f.send())
 assert.equal((await f.send()).status,429)
 assert.equal((await f.check(cookie,{email:"other@example.org"})).status,400)
 assert.equal((await f.check(cookie,{code:f.wrong()})).status,400)
 const attempts=await Promise.all([f.check(cookie),f.check(cookie)])
 assert.deepEqual(attempts.map(x=>x.status).sort(),[200,400])
 assert.equal((await f.check(cookie)).status,400)
 f.tick(60001)
 const next=token(await f.send())
 f.tick(300000)
 assert.equal((await f.check(next)).status,400)
 const last=token(await f.send())
 for(let i=0;i<5;i++)assert.equal((await f.check(last,{code:f.wrong()})).status,400)
 assert.equal((await f.check(last)).status,400)
 f.tick(60001)
 f.gateway.send=async()=>{throw Error(email)}
 const error=await f.send()
 assert.equal(error.status,503)
 assert(!JSON.stringify(await error.json()).includes(email))
 assert(!error.headers.has("set-cookie"))
})

test("only guest whales transfer, and saved posts and likes are merged without duplicates",async()=>{
 const sql=new DatabaseSync(":memory:")
 sql.exec("CREATE TABLE whales(id TEXT,owner TEXT);CREATE TABLE saved(id TEXT PRIMARY KEY,owner TEXT,post TEXT)")
 const guest=visitor.userId, user="email:"+"b".repeat(64)
 for(const owner of [guest,user,"standalone:owner"]) {
  sql.prepare("INSERT INTO whales VALUES(?,?)").run(owner,owner)
  sql.prepare("INSERT INTO saved VALUES(?,?,?)").run(owner+":p",owner,"p")
  sql.prepare("INSERT INTO saved VALUES(?,?,?)").run(owner+":like:m:p",owner,"like:m:p")
 }
 sql.prepare("INSERT INTO saved VALUES(?,?,?)").run(guest+":q",guest,"q")
 sql.prepare("INSERT INTO saved VALUES(?,?,?)").run(guest+":like:m:q",guest,"like:m:q")
 const db={prepare:statement=>({bind:(...args)=>({statement,args})}),async batch(ops){
  for(const {statement,args} of ops){
   const s=statement.startsWith("DELETE g ")? "DELETE FROM saved WHERE post IN (SELECT post FROM saved WHERE owner=?) AND owner=?":statement
   sql.prepare(s).run(...args)
  }
 }}
 await assert.rejects(claimGuest(db,"standalone:owner",user))
 await claimGuest(db,guest,user)
 await claimGuest(db,guest,user)
 assert.equal(sql.prepare("SELECT count(*) n FROM whales WHERE owner=?").get(user).n,2)
 assert.equal(sql.prepare("SELECT count(*) n FROM saved WHERE owner=?").get(user).n,4)
 assert.equal(sql.prepare("SELECT owner FROM saved WHERE id=?").get(user+":like:m:q").owner,user)
 assert.equal(sql.prepare("SELECT count(*) n FROM saved WHERE owner=?").get(guest).n,0)
 sql.close()
})

test("verified email survives server restarts, renews on visits and is revoked on logout",async()=>{
 const directory=mkdtempSync(join(tmpdir(),"jingyu-session-"))
 let time=Date.now()
 const open=(site=origin,key=vault)=>emailSessions({directory,origin:site,vault:key,now:()=>time})
 let store=open()
 try{
  const f=fixture(store)
  const verified=await f.check(token(await f.send()))
  const header=verified.headers.get("set-cookie")
  assert.match(header,/HttpOnly; SameSite=Lax; Max-Age=2592000; Secure/)
  const cookie=token(verified),req=post({},cookie),id=f.auth.userId(req)
  assert.match(id,/^email:[a-f0-9]{64}$/)
  store.close()
  const bytes=readFileSync(join(directory,"email-sessions.sqlite"))
  assert(!bytes.includes(cookie.split("=")[1]))
  assert(!bytes.includes(email))
  for(const args of [["https://other.example"],[origin,randomBytes(32).toString("base64")]]){
   store=open(...args)
   assert.equal(fixture(store).auth.userId(req),null)
   store.close()
  }
  store=open()
  const auth=fixture(store).auth
  assert.deepEqual(auth.resolve(req,true),{userId:id,setCookie:null})
  assert.equal(auth.userId(post({},cookie+"x")),null)
  time+=29*86400000
  assert.equal(auth.resolve(req,true).setCookie,header)
  assert.equal(auth.resolve(req,true).setCookie,null)
  time+=2*86400000
  assert.equal(auth.userId(req),id)
  assert.match(auth.signOut(req).headers.get("set-cookie"),/Max-Age=0/)
  store.close()
  store=open()
  assert.equal(fixture(store).auth.userId(req),null)
 }finally{
  store.close()
  rmSync(directory,{recursive:true,force:true})
 }
})

test("email sessions rotate, limit devices, and expire without activity",()=>{
 let time=Date.now()
 const store=emailSessions({origin,vault,now:()=>time})
 try{
  assert.throws(()=>store.issue(visitor.userId))
  const id="email:"+"b".repeat(64)
  const first=store.issue(id),second=store.issue(id,first)
  assert.equal(store.lookup(first),null)
  assert.equal(store.lookup(second).userId,id)
  const others=Array.from({length:16},()=>store.issue(id))
  assert.equal(store.lookup(second),null)
  assert(others.every(token=>store.lookup(token)?.userId===id))
  time+=emailLifetime*1000
  assert.equal(store.lookup(others[0],true),null)
 }finally{store.close()}
})

test("resend cooldown leaves the original challenge usable after reopening the dialog",async()=>{
 const f=fixture(),cookie=token(await f.send())
 f.tick(12345)
 const limited=await f.send(email.toUpperCase())
 assert.equal(limited.status,429)
 assert.equal(limited.headers.get("retry-after"),"48")
 assert(!limited.headers.has("set-cookie"))
 assert.equal((await f.check(cookie)).status,200)
 assert.equal((await f.check(cookie)).status,400)
})

test("resend delay covers overlapping address, network and site quotas",async()=>{
 const f=fixture()
 for(let i=0;i<5;i++){
  assert.equal((await f.send()).status,200)
  if(i<4)f.tick(60000)
 }
 const daily=await f.send()
 assert.equal(daily.status,429)
 assert.equal(daily.headers.get("retry-after"),String(86400-240))
 f.tick(86400000-240000)
 assert.equal((await f.send()).status,200)
 const g=fixture()
 for(let i=0;i<12;i++)assert.equal((await g.send("user"+i+"@example.org")).status,200)
 assert.equal((await g.send()).headers.get("retry-after"),"3600")
 for(let i=12;i<100;i++)assert.equal((await g.send("user"+i+"@example.org","network-"+i)).status,200)
 assert.equal((await g.send()).headers.get("retry-after"),"86400")
})
