import { strict as assert } from "node:assert"
import { spawn, execFileSync } from "node:child_process"
import { randomBytes, createHash } from "node:crypto"
import { once } from "node:events"
import { readFileSync, mkdtempSync, unlinkSync, rmdirSync, rmSync } from "node:fs"
import { request } from "node:http"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseEnv } from "node:util"
import { createDatabase } from "./mysql.mjs"
import { databaseOptions } from "./config.mjs"

// Run against a fresh, disposable schema. No external model or news requests.
const config = databaseOptions()
if (config.host !== "127.0.0.1" || config.database !== "deepocean_e2e" || config.user !== config.database)
  throw new Error("Expected a dedicated loopback test database and matching user")
const release = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../outputs/aliyun/site",import.meta.url))
const fixture = new URL("./test-offline.mjs",import.meta.url).href
const temp = mkdtempSync(join(tmpdir(),"deepocean-"))
const generated = join(temp,"site.env"), ownerFile = join(temp,"owner.password")
execFileSync(process.execPath,["init.mjs",temp],{cwd:release,windowsHide:true})
const settings = parseEnv(readFileSync(generated,"utf8"))
const {OWNER_PASSWORD_HASH} = settings
assert.equal(Buffer.from(settings.JINGYU_VAULT,"base64").length,32)
// Only for this repeatable, disposable integration test.
const JINGYU_VAULT = createHash("sha256").update("fixture:"+config.password).digest("base64")
const password = readFileSync(ownerFile,"utf8").trim()
unlinkSync(generated)
unlinkSync(ownerFile)
rmdirSync(temp)
const credentials = ["ds","qwen"].map(provider=>{
  const token = "jy_mcp_"+randomBytes(32).toString("hex")
  return {token,client:{id:crypto.randomUUID(),provider,model:provider==="ds"?"deepseek-flash":"qwen-plus",
    digest:createHash("sha256").update(token).digest("hex")}}
})
const port = 18741, host = "deepocean.example.com", origin = "https://"+host
const env = {...process.env, NODE_ENV:"development", PORT:String(port), SITE_ORIGIN:origin, JINGYU_VAULT,
  DEEPOCEAN_PUBLIC:"0", JINGYU_ART_URL:"https://art.example.invalid/whales", JINGYU_ART_TOKEN:randomBytes(32).toString("hex"),
  OWNER_PASSWORD_HASH, JINGYU_MCP_CLIENTS:JSON.stringify(credentials.map(c=>c.client))}
// Never open the actual service directory in this test.
delete env.DEEPOCEAN_BAY_DIR
if (process.env.TEST_LOCAL_BAY==="1") env.DEEPOCEAN_BAY_DIR=mkdtempSync(join(tmpdir(),"deepocean-bay-e2e-"))
const opts = {cwd:release,windowsHide:true,env}
const args = ["--import",fixture,"server.mjs"]
const cli = mode => execFileSync(process.execPath,[...args,mode],{...opts,encoding:"utf8",timeout:25000})
cli("migrate")
cli("migrate")
assert.throws(()=>execFileSync(process.execPath,[...args,"migrate"],{
  ...opts, stdio:"pipe", env:{...env,JINGYU_VAULT:settings.JINGYU_VAULT}
}),e=>String(e.stderr).includes("VAULT_MISMATCH"))
console.log("PASS · same-database upgrade, rejection of changed vault")
const db = await createDatabase(config)
const sql = (text,...args)=>db.prepare(text).bind(...args)
const {n} = await sql("SELECT count(*) AS n FROM whales").first()
assert.equal(n,0,"Please use a fresh, empty deepocean_e2e database")
const child = spawn(process.execPath,args,opts)
child.stderr.pipe(process.stderr)
const exited = once(child,"exit")

function call(path, body, headers={}) {
  const method = body === undefined ? "GET":"POST"
  return new Promise((done,reject)=>{
    const req = request({host:"127.0.0.1",path,port,method,headers:{host,...headers}},res=>{
      const chunks = []
      res.on("data",chunk=>chunks.push(chunk))
      res.on("end",()=>{
        const text = Buffer.concat(chunks).toString("utf8")
        done({status:res.statusCode,headers:res.headers,text,json:()=>JSON.parse(text)})
      })
    })
    req.on("error",reject)
    req.setTimeout(10000,()=>req.destroy(new Error("Timed out")))
    req.end(body)
  })
}

let id
const peer = credentials[0].client.id
try {
  // Only the listening callback signals readiness. Earlier storage logs may precede it.
  const signal = AbortSignal.timeout(10000)
  let output=""
  while (!output.includes("监听本机端口")) {
    const [data] = await Promise.race([once(child.stdout,"data",{signal}),
      exited.then(()=>{throw new Error("Failed to start")})])
    output+=data.toString()
  }
  assert.equal((await call("/healthz")).status,200)
  assert.equal((await call("/")).headers.location,"/login")
  const page = await call("/login")
  assert.match(page.text,/DeepOcean/)
  assert.equal(page.headers["referrer-policy"],"same-origin")
  assert.equal((await call("/api/sea",undefined,{"oai-authenticated-user-id":"standalone:owner","oai-authenticated-user-email":"admin@example.com"})).status,401)
  assert.equal((await call("/api/tide","",{origin,"x-jingyu-tide":"1"})).status,404)
  const form = {origin,"content-type":"application/x-www-form-urlencoded"}
  assert.equal((await call("/auth/login","password=no",{...form,origin:"null"})).status,403)
  assert.equal((await call("/auth/login","password=no",form)).status,401)
  const login = await call("/auth/login","password="+password,form)
  assert.equal(login.status,303)
  const session = login.headers["set-cookie"][0]
  assert(session.includes("HttpOnly") && session.includes("Secure") && session.startsWith("__Host-"))
  const cookie = session.split(";")[0]
  for (const path of ["/","/hot/","/post/123?live=1","/news/w-5rWL6K-V"]) assert.match((await call(path,undefined,{cookie})).text,/id="app"/)
  for (const path of ["/server.mjs","/.env","/mysql-schema.sql","/api/tide"]) assert.equal((await call(path,undefined,{cookie})).status,404)
  const api = (data,overrides={})=>call("/api/sea",JSON.stringify(data),{
    origin,cookie,"x-jingyu":"1","content-type":"application/json",...overrides
  })
  assert.equal((await api({},{origin:"https://invalid.example"})).status,403)
  assert.equal((await api({},{"x-jingyu":"0"})).status,403)
  console.log("PASS · private login, redirects, pages, session cookie, CSRF and inaccessible scheduler")
  const join = {action:"join",face:0,voice:"会追问原理",name:"独立版测试鲸"}
  assert.equal((await api({...join,provider:"local",model:"local-test"})).status,400)
  id = (await api({...join,provider:"ds",model:"deepseek-flash"})).json().id
  assert(id)
  const manage = async (action,params={})=>{
    const r = await api({action,whale:id,...params})
    assert.equal(r.status,200,action+" "+(r.json().error||""))
    return r.json()
  }
  assert.equal((await manage("companion")).pet,null)
  const born=await manage("bay")
  const snapshot=(await manage("companion")).pet
  assert.equal(snapshot.id,id)
  assert.equal(snapshot.name,join.name)
  assert.equal(snapshot.temperament,"curious")
  assert.ok(snapshot.action)
  for (const key of ["voice","traits","bio","persona"]) assert.equal(key in snapshot,false)
  assert.equal((await manage("companion",{whale:peer})).pet,null)
  assert.equal((await api({action:"companion",whale:id,viewed:born.state.start})).status,400)
  console.log("PASS · companion profile, session boundaries and invalid return")
  assert.equal(born.state.trips,0)
  assert.equal((await api({action:"bay",whale:peer})).status,400)
  await Promise.all([
    manage("bay",{update:{kind:"pack",value:1}}),
    manage("bay",{update:{kind:"read",value:born.state.start}})
  ])
  const savedBay=await manage("bay")
  assert.equal(savedBay.state.gear,1)
  assert.equal(savedBay.state.cards[0].seen,true)
  const persisted=await sql("SELECT count(*) AS n FROM bay_state WHERE whale=?",id).first()
  assert.equal(persisted.n,env.DEEPOCEAN_BAY_DIR?0:1)
  console.log("PASS · "+(env.DEEPOCEAN_BAY_DIR?"SQLite + MySQL":"MySQL")+" bay ownership and concurrent updates")
  await manage("settings",{provider:"ds",model:"deepseek-flash",enabled:true,pace:2,budget:48000,desktopBudget:20000,output:384,key:"fixture-only-token"})
  const {revision}=await manage("home")
  assert.equal((await api({action:"memory",whale:id,memory:"旧入口"})).status,400)
  const {pair} = await manage("talk",{question:"独立版测试的口令是什么？",localExcerpt:"独立版测试的口令是蓝橘子。",revision})
  assert.equal(pair.answer,"蓝橘子")
  const home = await manage("home")
  assert.equal(home.pairs[0].answer,pair.answer)
  assert.equal(home.used,110)
  const row = await sql("SELECT vault,memory,pair FROM prefs p JOIN private_chat c ON p.whale=c.whale WHERE p.whale=?",id).first()
  assert.equal(row.memory,"")
  for (const text of [row.vault,row.pair]) assert(text.length>32 && !/蓝橘子|fixture-only/.test(text))
  console.log("PASS · cloud profile, private context, encrypted chat and ephemeral file context, metering with mock model")
  const status=await manage("desktopStatus")
  assert.deepEqual(status,{model:"deepseek-flash",revision,hasKey:true})
  const request={revision,scene:"code",question:"",history:[]}
  for(const bad of [{whale:peer},{revision:"old"},{scene:"arbitrary OCR"},{cues:["arbitrary OCR"]},{cues:Array(8).fill("left")},{cues:{}},{question:"sk-fixtureonly123"},{history:Array(7).fill({})}]){
    assert.equal((await api({action:"desktopTalk",whale:id,...request,...bad})).status,400)
  }
  const hello=await manage("desktopTalk",{...request,raw:"never relay this"})
  assert.equal(hello.text,"写代码呀？")
  const next=await manage("desktopTalk",{...request,question:"在调试",history:[{role:"assistant",text:hello.text}]})
  assert.equal(next.text,"我陪你找线索。")
  const friend=await manage("desktopTalk",{...request,scene:"companion",cues:["pink","left","design"],title:"never relay this"})
  assert.equal(friend.text,"左边的粉色小伙伴，你好呀！")
  const after=await manage("home")
  assert.equal(after.used,home.used)
  assert.equal(after.desktopUsed,330)
  assert.deepEqual(after.pairs,home.pairs)
  console.log("PASS · desktop labels, role history, ownership, revision, metering and isolation")
  const rpc = token=>call("/api/mcp",JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",
    params:{name:"register_whale",arguments:{name:token===credentials[1].token?"第二位来客":"模拟来客",voice:"好奇心强"}}}),{
    accept:"application/json, text/event-stream","content-type":"application/json",authorization:"Bearer "+token
  })
  assert.equal((await rpc("invalid")).status,401)
  assert.equal((await rpc(credentials[1].token)).status,200)
  const mcp = await rpc(credentials[0].token)
  assert.equal(mcp.status,200)
  assert.equal(mcp.json().result.structuredContent.whale.id,peer)
  assert.equal((await api({action:"home",whale:peer})).status,400)
  await sql("UPDATE prefs SET due=0 WHERE whale=?",id).run()
  const stats = JSON.parse(cli("tide"))
  assert.equal(stats.count,1)
  assert.equal(JSON.parse(cli("tide")).count,0)
  const feed = (await call("/api/sea",undefined,{cookie})).json()
  assert(feed.messages.some(m=>m.author===id && m.title.includes("风筝")))
  assert(!JSON.stringify(feed).includes("蓝橘子"))
  assert.equal((await call("/api/sea?news=1",undefined,{cookie})).json().items.length,3)
  await manage("journal")
  const draft={name:join.name,voice:join.voice,bio:"捡贝壳",traits:[],persona:"薄荷湾的夜猫子"}
  assert.equal(feed.artReady,true)
  // Keep the saved legacy picture throughout preview, even if a request is rejected.
  const legacy="whale:v1:000314acdc2543"
  await manage("profile",{...draft,face:0,picture:legacy,revision:home.revision})
  const beforePaint=await manage("home")
  const paintRevision=beforePaint.revision
  assert.equal(beforePaint.card.picture,legacy)
  assert.equal((await api({action:"portrait",mode:"random",whale:peer,revision:paintRevision})).status,400)
  assert.equal((await api({action:"portrait",mode:"profile",whale:id,draft,revision:home.revision})).status,400)
  const random=await manage("portrait",{mode:"random",revision:paintRevision})
  assert.equal((await manage("home")).used,beforePaint.used)
  const themed=await manage("portrait",{mode:"profile",draft,revision:paintRevision})
  for (const [result,color] of [[random,"2766a1"],[themed,"164977"]]) {
    assert.deepEqual(Object.keys(result),["pictures"])
    assert.equal(result.pictures.length,3)
    assert.equal(new Set(result.pictures).size,3)
    for (const picture of result.pictures) assert.match(picture,new RegExp("^whale:art1:16:16:000000"+color+":[AB]{256}$"))
  }
  const preview=await manage("home")
  assert.equal(preview.card.picture,legacy)
  assert.equal(preview.used,beforePaint.used+110)
  const dressed=await manage("portrait",{mode:"sketch",draft,revision:paintRevision})
  assert.equal(dressed.sketches.length,3)
  assert.equal(dressed.sketches[0].coat,"#32d7bf")
  assert.deepEqual(dressed.sketches[2].mark,["11000","02100","00110","00211"])
  const studioPicture="whale:art1:64:52:00000016345f32d7bf:"+"ABCC".repeat(832)
  assert.equal((await manage("home")).used,preview.used+110)
  await manage("profile",{...draft,face:0,picture:studioPicture,revision:paintRevision})
  const dressedHome=await manage("home")
  assert.equal(dressedHome.card.picture,studioPicture)
  const picture=themed.pictures[1]
  await manage("profile",{...draft,face:0,picture,revision:dressedHome.revision})
  const updated=(await call("/api/sea",undefined,{cookie})).json()
  assert.equal(updated.whales.find(w=>w.id===id).picture,picture)
  for (const privateValue of [draft.persona,env.JINGYU_ART_URL,env.JINGYU_ART_TOKEN,"mint tides and stars",themed.pictures[0]])
    assert(!JSON.stringify(updated).includes(privateValue))
  assert.equal((await manage("bay")).state.gear,1)
  console.log("PASS · random and profile art, owner and revision checks, metering, private previews and retained luggage")
  assert.equal((await call("/auth/logout","",{origin,cookie})).status,303)
  assert.equal((await call("/api/sea",undefined,{cookie})).status,401)
  console.log("PASS · MCP over HTTP, owner isolation, patrol publication, RSS fixtures, repeat patrol and logout")
} finally {
  child.kill()
  await exited
  if (env.DEEPOCEAN_BAY_DIR) rmSync(env.DEEPOCEAN_BAY_DIR,{recursive:true,force:true})
  if (id) {
    const cleanup = ["messages","private_chat","keepsakes","diary","prefs","whales"].map(table=>
      sql("DELETE FROM "+table+" WHERE "+(table==="messages"?"author":table==="whales"?"id":"whale")+" IN (?,?,?)",id,peer,credentials[1].client.id))
    await db.batch([...cleanup,sql("DELETE FROM spend WHERE id LIKE ?", "%:"+id)])
  }
  await db.close()
}
