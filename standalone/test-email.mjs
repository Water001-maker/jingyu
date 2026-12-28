import {test} from "node:test"
import assert from "node:assert/strict"
import {randomBytes} from "node:crypto"
import {DatabaseSync} from "node:sqlite"
import {emailAuth,mailGateway,directMail,normalizeEmail,claimGuest} from "./email.mjs"
import {createAuth} from "./auth.mjs"

const vault=randomBytes(32).toString("base64")
const origin="https://forum.example"
const email="fish@example.org"
const visitor={userId:"guest:"+"a".repeat(64)}
const post=(body,cookie="")=>new Request(origin,{method:"POST",headers:{"content-type":"application/json","x-jingyu":"1",cookie},body:JSON.stringify(body)})
const token=r=>r.headers.get("set-cookie").split(";")[0]
function fixture(){
 const auth=createAuth({origin,hash:"x.x",publicAccess:true})
 let t=1,code=""
 const claims=[]
 const gateway={send:async(p,c)=>{code=c;return true}}
 const handle=emailAuth({gateway,vault,issue:auth.issue,claim:async(...args)=>claims.push(args),now:()=>t})
 const send=(p=email)=>handle(post({email:p}),"send","test",visitor)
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

test("only guest whales transfer, and saved posts are merged without duplicates",async()=>{
 const sql=new DatabaseSync(":memory:")
 sql.exec("CREATE TABLE whales(id TEXT,owner TEXT);CREATE TABLE saved(id TEXT PRIMARY KEY,owner TEXT,post TEXT)")
 const guest=visitor.userId, user="email:"+"b".repeat(64)
 for(const owner of [guest,user,"standalone:owner"]) {
  sql.prepare("INSERT INTO whales VALUES(?,?)").run(owner,owner)
  sql.prepare("INSERT INTO saved VALUES(?,?,?)").run(owner+":p",owner,"p")
 }
 sql.prepare("INSERT INTO saved VALUES(?,?,?)").run(guest+":q",guest,"q")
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
 assert.equal(sql.prepare("SELECT count(*) n FROM saved WHERE owner=?").get(user).n,2)
 assert.equal(sql.prepare("SELECT count(*) n FROM saved WHERE owner=?").get(guest).n,0)
 sql.close()
})
