import {test} from "node:test"
import assert from "node:assert/strict"
import {randomBytes} from "node:crypto"
import {DatabaseSync} from "node:sqlite"
import {phoneAuth,smsGateway,aliyunSms,claimGuest} from "./phone.mjs"
import {createAuth} from "./auth.mjs"

const vault=randomBytes(32).toString("base64")
const origin="https://forum.example"
const phone="13900000000",code="000000"
const visitor={userId:"guest:"+"a".repeat(64)}
const post=(body,cookie="")=>new Request(origin,{method:"POST",headers:{"content-type":"application/json","x-jingyu":"1",cookie},body:JSON.stringify(body)})
const token=r=>r.headers.get("set-cookie").split(";")[0]
function fixture(){
 const auth=createAuth({origin,hash:"x.x",publicAccess:true})
 let t=1
 const claims=[]
 const gateway={send:async()=>true,check:async(p,c)=>c===code}
 const handle=phoneAuth({gateway,vault,issue:auth.issue,claim:async(...args)=>claims.push(args),now:()=>t})
 const send=(p=phone)=>handle(post({phone:p}),"send","test",visitor)
 const check=(cookie,opts={})=>handle(post({phone,code,...opts},cookie),"verify","test",visitor)
 return {auth,gateway,send,check,claims,tick:ms=>{t+=ms}}
}

test("Aliyun requires PASS from CheckSmsVerifyCode and delegates SMS generation",async()=>{
 assert.equal(aliyunSms({}),null)
 assert.throws(()=>aliyunSms({DEEPOCEAN_SMS:"1"}))
 assert.equal(typeof aliyunSms({DEEPOCEAN_SMS:"1",DEEPOCEAN_SMS_ROLE:"test",DEEPOCEAN_SMS_SIGN:"test"}).send,"function")
 let result="UNKNOWN"
 const api=smsGateway({
  async sendSmsVerifyCode(req){
   assert.equal(req.codeLength,6)
   assert.equal(JSON.parse(req.templateParam).code,"##code##")
   assert.equal(req.returnVerifyCode,false)
   return {body:{success:true,code:"OK"}}
  },
  async checkSmsVerifyCode(req){
   return {body:{success:true,code:"OK",model:{outId:"bind",verifyResult:result}}}
  }
 },"fixture","100001")
 assert(await api.send(phone,"bind"))
 assert(!await api.check(phone,code,"bind"))
 result="PASS"
 assert(!await api.check(phone,code,"different"))
 assert(await api.check(phone,code,"bind"))
})

test("same verified phone binds to the same account on a fresh device, claim is explicit",async()=>{
 const ids=[]
 for(const p of [phone,"+86"+phone,"13800000000"]){
  const f=fixture()
  const session=token(await f.check(token(await f.send(p)),{phone:p,claim:ids.length===0}))
  const id=f.auth.userId(post({},session))
  assert.match(id,/^phone:[a-f0-9]{64}$/)
  assert(!id.includes(phone))
  assert.deepEqual(f.claims,ids.length===0?[[visitor.userId,id]]:[])
  ids.push(id)
  f.auth.signOut(post({},session))
  assert.equal(f.auth.userId(post({},session)),null)
 }
 assert.equal(ids[0],ids[1])
 assert.notEqual(ids[1],ids[2])
})
test("no SMS bypass, resend limits, expiry, replay and concurrent submissions",async()=>{
 const f=fixture()
 assert.equal((await f.send("abc")).status,400)
 assert.equal((await f.check("")).status,400)
 const cookie=token(await f.send())
 assert.equal((await f.send()).status,429)
 assert.equal((await f.check(cookie,{phone:"13800000000"})).status,400)
 assert.equal((await f.check(cookie,{code:"123456"})).status,400)
 const attempts=await Promise.all([f.check(cookie),f.check(cookie)])
 assert.deepEqual(attempts.map(x=>x.status).sort(),[200,400])
 assert.equal((await f.check(cookie)).status,400)
 f.tick(60001)
 const next=token(await f.send())
 f.tick(300000)
 assert.equal((await f.check(next)).status,400)
 const last=token(await f.send())
 for(let i=0;i<5;i++)assert.equal((await f.check(last,{code:"222222"})).status,400)
 assert.equal((await f.check(last)).status,400)
 f.tick(60001)
 f.gateway.send=async()=>{throw Error(phone)}
 const error=await f.send()
 assert.equal(error.status,503)
 assert(!JSON.stringify(await error.json()).includes(phone))
 assert(!error.headers.has("set-cookie"))
})

test("only guest whales transfer, and saved posts are merged without duplicates",async()=>{
 const sql=new DatabaseSync(":memory:")
 sql.exec("CREATE TABLE whales(id TEXT,owner TEXT);CREATE TABLE saved(id TEXT PRIMARY KEY,owner TEXT,post TEXT)")
 const guest=visitor.userId, user="phone:"+"b".repeat(64)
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
