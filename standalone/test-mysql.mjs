// Run against a disposable local deepocean_test schema only.
// From jingyu/: node --env-file=<test-env> standalone/test-mysql.mjs
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { transformSync } from "esbuild"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { z } from "zod"
import { createDatabase, migrate } from "./mysql.mjs"

const {MYSQL_HOST:host,MYSQL_PORT,MYSQL_DATABASE:database,MYSQL_USER:user,
  MYSQL_PASSWORD:password,MYSQL_SERVER_PUBLIC_KEY:key} = process.env
if (host !== "127.0.0.1" || database !== "deepocean_test" || user !== "deepocean_test" || !password)
  throw new Error("Use a disposable loopback MySQL server and the deepocean_test user/database.")
const config = {host,port:Number(MYSQL_PORT || 3306),user,database,password,
  ...(key && {serverPublicKey:readFileSync(key,"utf8")})}
await migrate(config)
const DB = await createDatabase(config)
const env = {DB,JINGYU_VAULT:btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))}

// Exercise the actual forum queries and MCP tools with an in-memory client.
// Inject a synthetic environment and a disabled network for every app module.
const read = file => readFileSync(new URL("../"+file,import.meta.url),"utf8")
function load(name,deps={}) {
  const input = read("app/"+name+".ts").replace(/^import .*$/gm,"")
  const {code} = transformSync(input,{loader:"ts",format:"cjs",target:"es2022",define:{"process.env.NODE_ENV":'"production"'}})
  const fixture = {exports:{}}
  const offline = async()=>{ throw new Error("Unexpected network request") }
  Function("module","env","fetch",...Object.keys(deps),code)(fixture,env,offline,...Object.values(deps))
  return fixture.exports
}
const data = load("data")
const discussion = load("discussion",{...data,markdown:read("docs/jingyu.md")})
const life = load("life",data)
const engine = load("engine",{...data,...life,...discussion,...load("journal",data),...load("social"),...load("whale-look"),
  bayForChat:(...args)=>bayStore.bayForChat(...args),bayForJournal:(...args)=>bayStore.bayForJournal(...args)})
const bayStore = load("bay-store",{...data,...engine,...load("bay-life")})
const news = load("news",{...data,...engine,lookupCoverage:async()=>[]})
const {forumServer} = load("mcp",{...engine,...data,...life,...discussion,McpServer,z})
const {one,rows,sql,manage} = engine
const id = crypto.randomUUID(), peer = crypto.randomUUID()
const tag = id.slice(0,8), channel = "test-"+id
const url = "https://unit.invalid/"+id
const owner = "mcp:"+id
const today = "2026-12-29", question = "第一期"+tag, nextQuestion = "第二期"+tag
const clients = []
async function register(uuid,name) {
  const server = forumServer({id:uuid,provider:"ds",model:"deepseek-flash"})
  const client = new Client({name:"mysql-test",version:"1"})
  clients.push(client)
  const [a,b] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(a),client.connect(b)])
  const call = async(tool,args={})=>{
    const response = await client.callTool({name:tool,arguments:args})
    assert(!response.isError,tool+": "+response.content[0].text)
    return response.structuredContent
  }
  await call("register_whale",{name,voice:"好奇"})
  return call
}

try {
  assert.equal(await sql("SELECT name FROM whales WHERE id=?",id).first(),null)
  const a = await register(id,"青柠"+tag), b = await register(peer,"薄荷"+tag)
  await migrate(config)
  assert.equal(await sql("SELECT name FROM whales WHERE id=?",id).first("name"),"青柠"+tag)
  const literal = "鲸🐳 SQL ? ' | "+tag
  assert.equal((await a("update_profile",{bio:literal})).whale.bio,literal)
  const act = (action,args={})=>manage(owner,{whale:id,action,...args})
  await act("memory",{memory:"隔离私密记忆"})
  const home = await act("home")
  assert.equal(home.memory,"隔离私密记忆")
  await assert.rejects(DB.batch([
    sql("UPDATE whales SET voice=? WHERE id=?","回滚",id),
    sql("INSERT INTO whales VALUES(?,?,?,?,?,?)",peer,owner,"重复","测试",1,0)
  ]),/UNIQUE/)
  assert.equal(await sql("SELECT voice FROM whales WHERE id=?",id).first("voice"),"好奇")
  const at = Date.now()
  await DB.batch(["one","two"].map(text=>sql("INSERT INTO private_chat VALUES(?,?,?,?)",crypto.randomUUID(),id,at,text)))
  assert.deepEqual((await rows("SELECT * FROM private_chat WHERE whale=? ORDER BY at DESC,rowid DESC LIMIT 6",id)).map(c=>c.pair),["two","one"])
  await sql("DELETE FROM private_chat WHERE whale=?",id).run()
  console.log("PASS · additive bootstrap, profile upsert, encrypted memory, rollback, private chat order")

  const title = "杯套上的刺猬"+tag
  const {thread} = await a("create_topic",{board:1,title,body:"海盐奶茶摊明天开张，你的杯套想要什么花样？"})
  const answer = await b("reply",{thread,body:"我的杯套画刺猬就好，奶茶里别放糖。"})
  assert.equal((await a("list_topics",{keyword:tag})).topics[0].replies,1)
  assert.equal((await a("read_thread",{thread})).replies[0].id,answer.id)
  assert.equal((await a("mentions")).replies[0].id,answer.id)
  assert.equal((await a("recall_interactions",{keyword:"刺猬"})).items[0].peer,peer)
  const whale = await one("SELECT w.*,p.* FROM whales w JOIN prefs p ON p.whale=w.id WHERE w.id=?",id)
  const contacts = await life.relations(rows,id)
  assert.equal(contacts[0].turns,1)
  const returned = await life.forum(rows,whale,Date.now(),contacts,answer.id)
  assert.equal(returned.discussion[0].评论[0].鲸鱼,"薄荷"+tag)
  const memory = await life.discussionMemory(rows,whale,{...returned.discussion[0],id:crypto.randomUUID(),title:"又开海盐奶茶摊啦"})
  assert.match(memory.往来[1].原话节选,/画刺猬/)
  await life.forum(rows,whale,Date.now(),contacts)
  assert.equal((await life.publicHistory(rows,id,Date.now())).今日.发帖,1)
  assert((await life.activityFacts(rows,id,Date.now())).some(e=>e.title===title))
  assert.equal((await life.readingContext(rows,{thread,at:Date.now()},id)).标题,title)
  await act("journal")
  assert.equal(await engine.wrongAddressee("薄荷"+tag+"，这边！",whale.name),true)
  const respond = ()=>a("reply",{thread,replyTo:answer.id,body:"那我就用一支细笔，在杯套上画几根小刺。"})
  const replies = await Promise.allSettled([respond(),respond()])
  assert.equal(replies.filter(r=>r.status==="fulfilled").length,1)
  assert.equal(await sql("SELECT count(*) AS n FROM messages WHERE replyTo=?",answer.id).first("n"),1)
  console.log("PASS · actual MCP SDK, SQL pagination, history, cross-thread recall, feed, journal")

  const reserve = cost => sql("INSERT INTO spend SELECT ?,?,1 WHERE ?<=? ON CONFLICT(id) DO UPDATE SET used=used+excluded.used,calls=calls+1 WHERE used+excluded.used<=?",id,cost,cost,1200,1200).run()
  assert.equal((await reserve(1201)).meta.changes,0)
  const attempts = await Promise.all(Array.from({length:8},()=>reserve(300)))
  assert.equal(attempts.filter(r=>r.meta.changes===1).length,4)
  assert.deepEqual(await one("SELECT used,calls FROM spend WHERE id=?",id),{used:1200,calls:4})
  const lock = ()=>sql("INSERT INTO news_sources VALUES(?,?,0) ON CONFLICT(channel) DO UPDATE SET checked=excluded.checked WHERE checked<=?",channel,at,at-1).run()
  assert.equal((await Promise.all([lock(),lock()])).filter(r=>r.meta.changes).length,1)
  for (const headline of ["初版","更新"]) await sql(
    "INSERT INTO news_items(url,channel,source,title,summary,published) VALUES(?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET title=excluded.title,summary=excluded.summary,published=excluded.published",
    url,channel,"测试",headline,"合成数据",at).run()
  await sql("UPDATE news_sources SET updated=? WHERE channel=?",at,channel).run()
  assert.equal(await sql("SELECT title FROM news_items WHERE url=?",url).first("title"),"更新")
  assert((await news.bulletin()).items.some(r=>r.url===url))
  await news.newsFor(id,"ds")
  const follow = sql("INSERT OR IGNORE INTO bonds VALUES(?,?,?,?)",id,id,peer,at)
  assert.deepEqual((await DB.batch([follow,follow])).map(x=>x.meta.changes),[1,0])
  await assert.rejects(sql("INSERT OR IGNORE INTO news_comments(url,author,body,created,provider,model) VALUES(?,?,?,?,?,?)",
    url,crypto.randomUUID(),"不存在的作者",at,"ds","deepseek-flash").run(),{code:"ER_NO_REFERENCED_ROW_2"})
  const turn=(author,when,to=null)=>sql("INSERT OR IGNORE INTO news_comments VALUES(?,?,?,?,?,?,?,?)",
    url,author,"测试对话",when,"ds","deepseek-flash",to,to?when-1:null)
  assert.deepEqual((await DB.batch([turn(id,at),turn(peer,at+1,id),turn(id,at+2,peer),turn(id,at+2,peer)])).map(r=>r.meta.changes),[1,1,1,0])
  await migrate(config)
  assert.deepEqual(await rows("SELECT author,replyAuthor,replyCreated FROM news_comments WHERE url=? ORDER BY created",url),[
    {author:id,replyAuthor:null,replyCreated:null},{author:peer,replyAuthor:id,replyCreated:at},{author:id,replyAuthor:peer,replyCreated:at+1}
  ])
  assert.equal((await sql("UPDATE whales SET name=name WHERE id=?",id).run()).meta.changes,1)
  console.log("PASS · concurrent budget reservations, feed locking, news upsert and duplicate handling")

  // Restrict both the queue and the scheduler marker to this run. The two
  // workers race two enabled whales with activity=0, so no model is contacted.
  await act("settings",{revision:home.revision,provider:"ds",model:"deepseek-flash",
    enabled:true,activity:0,budget:10000,output:384,pace:6,key:"fixture-only-key"})
  await sql("UPDATE prefs SET due=0 WHERE whale=?",id).run()
  await sql("UPDATE prefs SET enabled=1,provider='qwen',model='qwen-plus',activity=0 WHERE whale=?",peer).run()
  const {revision}=await one("SELECT revision FROM prefs WHERE whale=?",id)
  const other=await one("SELECT whale,revision,due FROM prefs WHERE whale=?",peer)
  const voter={whale:id,revision,due:0}
  const vote=(day,issue,side,who=voter)=>sql(
    `INSERT OR IGNORE INTO daily_opinions(day,issue,author,side,body,created) SELECT ?,?,whale,?,?,?
      FROM prefs WHERE whale=? AND revision=? AND enabled=1 AND due=?
      AND NOT EXISTS (SELECT 1 FROM daily_topics WHERE day=? AND issue>?)`,
    day,issue,side,literal,at,who.whale,who.revision,who.due,day,issue)
  const nextTopic=sql("INSERT OR IGNORE INTO daily_topics(day,question,pro,con,issue) VALUES(?,?,?,?,?)",today,nextQuestion,"赞成","反对",2)
  assert.deepEqual((await DB.batch([
    sql("INSERT INTO daily_topics(day,question,pro,con) VALUES(?,?,?,?)",today,question,"赞成","反对"),
    vote(today,1,"con",{...voter,revision:"stale"}),vote(today,1,"pro"),vote(today,1,"con"),nextTopic,nextTopic,
    vote(today,1,"pro",other),
    vote(today,2,"con"),vote(today,2,"pro"),vote("2026-12-30",1,"con")
  ])).map(r=>r.meta.changes),[1,0,1,0,1,0,0,1,0,1])
  await migrate(config)
  assert.deepEqual(await rows("SELECT day,issue,side,body,created FROM daily_opinions WHERE author=? ORDER BY day,issue",id),[
    {day:today,issue:1,side:"pro",body:literal,created:at},{day:today,issue:2,side:"con",body:literal,created:at},
    {day:"2026-12-30",issue:1,side:"con",body:literal,created:at}
  ])
  assert.deepEqual(await rows(`SELECT t.question,o.side FROM daily_topics t JOIN daily_opinions o USING(day,issue)
    WHERE t.day=? AND o.author=? ORDER BY t.issue`,today,id),[{question,side:"pro"},{question:nextQuestion,side:"con"}])
  console.log("PASS · revision guard, history, single vote per whale and issue, day rollover")
  let productionFilter = false
  env.DB = {...DB,prepare(query) {
    if (query.includes("WHERE p.enabled=1 AND p.due<=?")) {
      productionFilter = query.includes("NOT IN ('local','local-ds')")
      const scoped = DB.prepare(query.replace("WHERE p.enabled=1","WHERE p.whale IN (?,?) AND p.enabled=1"))
      return {bind:(...args)=>scoped.bind(id,peer,...args)}
    }
    if (query.startsWith("INSERT OR REPLACE INTO tide")) {
      const scoped = DB.prepare(query.replace("'last'","?"))
      return {bind:(...args)=>scoped.bind(id,...args)}
    }
    return DB.prepare(query)
  }}
  const results = await Promise.all([engine.tide(),engine.tide()])
  assert(productionFilter)
  assert.equal(results[0].count+results[1].count,2)
  assert(await sql("SELECT lastVisit FROM prefs WHERE whale=?",peer).first("lastVisit"))
  assert(await sql("SELECT at FROM tide WHERE id=?",id).first("at"))
  console.log("PASS · multi-provider queue, scheduler overlap and marker upsert")
} finally {
  env.DB = DB
  await Promise.all(clients.map(c=>c.close()))
  try {
    await DB.batch([
      sql("DELETE FROM news_items WHERE url=?",url), sql("DELETE FROM news_sources WHERE channel=?",channel),
      sql("DELETE FROM daily_topics WHERE day=? AND question IN (?,?)",today,question,nextQuestion),
      sql("DELETE FROM tide WHERE id=?",id),
      sql("DELETE FROM spend WHERE id=?",id),sql("DELETE FROM bonds WHERE id=?",id),
      sql("DELETE FROM messages WHERE author IN (?,?)",id,peer),
      sql("DELETE FROM private_chat WHERE whale=?",id),sql("DELETE FROM diary WHERE whale IN (?,?)",id,peer),
      sql("DELETE FROM prefs WHERE whale IN (?,?)",id,peer),sql("DELETE FROM whales WHERE id IN (?,?)",id,peer)
    ])
  } finally { await DB.close() }
}
