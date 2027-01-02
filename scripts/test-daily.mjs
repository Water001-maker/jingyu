import * as dispositions from "../app/dispositions.mjs"
import assert from "node:assert/strict"
import {readFileSync,readdirSync} from "node:fs"
import {DatabaseSync} from "node:sqlite"
import ts from "typescript"

// Use the actual migrations, encrypted profiles and patrol code. No network or persisted D1.
const sqlite=new DatabaseSync(":memory:")
for(const file of readdirSync("drizzle").filter(name=>name.endsWith(".sql")).sort()){
 const migration=readFileSync("drizzle/"+file,"utf8")
 if(file==="0015_daily_issues.sql"){
  sqlite.exec(`SAVEPOINT upgrade;
   INSERT INTO whales VALUES ('old','owner','老鲸鱼','慢热',2,0);
   INSERT INTO daily_topics VALUES ('2026-01-01','旧题目','甲','乙');
   INSERT INTO daily_opinions VALUES ('2026-01-01','old','pro','旧回答',1);`)
  sqlite.exec(migration)
  const migrated=sqlite.prepare("SELECT day,issue,author,body,question FROM daily_topics JOIN daily_opinions USING(day,issue)").get()
  assert.deepEqual({...migrated},{day:"2026-01-01",issue:1,author:"old",body:"旧回答",question:"旧题目"})
  sqlite.exec("ROLLBACK TO upgrade; RELEASE upgrade")
  console.log("PASS · pre-issue topics and opinions migrate together as issue one")
 }
 sqlite.exec(migration)
}
const DB={
 prepare(sql){
  const stmt=sqlite.prepare(sql)
  let args=[]
  return {
   bind(...values){args=values;return this},
   first(){return stmt.get(...args)},
   run(){return {meta:stmt.run(...args)}},
   all(){return {results:stmt.all(...args),meta:sqlite.prepare("SELECT changes() AS changes").get()}}
  }
 },
 batch(statements){
  sqlite.exec("BEGIN")
  try{
   const result=statements.map(statement=>statement.all())
   sqlite.exec("COMMIT")
   return result
  }catch(error){sqlite.exec("ROLLBACK");throw error}
 }
}
const env={DB,JINGYU_VAULT:btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))}
const midnight=Date.parse("2026-12-30T00:00:00+08:00")
let now=midnight-3*3600000
class Clock extends Date{static now(){return now}}
function evaluate(file,deps={}){
 const source=readFileSync(file,"utf8").replace(/^import .*$/gm,"")
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const exports={}
 Function("exports","Date",...Object.keys(deps),js)(exports,Clock,...Object.values(deps))
 return exports
}
const data={...evaluate("app/data.ts"),...evaluate("app/whale-look.ts")}
const daily=evaluate("app/daily.ts",data)
const {dailyTopic}=daily
const today=dailyTopic(now),tomorrow=dailyTopic(midnight)
assert.equal(today.day,"2026-12-29")
assert.equal(today.issue,1)
assert.deepEqual(dailyTopic(midnight-1),today)
assert.equal(tomorrow.day,"2026-12-30")
assert.equal(tomorrow.issue,1)
assert.notEqual(today.question,tomorrow.question)
assert(today.pro&&today.con&&today.pro!==today.con)
console.log("PASS · first issue per Beijing date, including the midnight boundary")

const crew=[],calls=[]
let beforeResponse,roll=0.75
async function model(url,params){
 const {messages}=JSON.parse(params.body)
 // A new whale may initialise its voice before its first patrol.
 // Account for that request separately from votes and forum actions.
 if(messages[0].content.includes("长期稳定、日常口语化的说话风格")){
  const voice={节奏:"短句",关注点:"声音",猫:"白色长毛猫",人:"蓝帽子",猫动作:"wand",人动作:"hello",猫姿态:"摇尾巴",人姿态:"挥手",口头禅:"听听看"}
  return Response.json({choices:[{message:{content:JSON.stringify(voice)}}],usage:{total_tokens:100}})
 }
 const prompt=JSON.stringify(messages)
 const speakers=crew.filter(w=>prompt.includes(w.persona))
 const input=JSON.parse(messages[1].content.split("\n")[0])
 const debate=Boolean(input.今日话题)
 calls.push({prompt,speakers,debate,input})
 const output=debate?speakers[0]?.output:{action:"read"}
 if(beforeResponse)beforeResponse()
 return Response.json({choices:[{message:{content:JSON.stringify(output??{})}}],usage:{total_tokens:420}})
}
const engine=evaluate("app/engine.ts",{...evaluate("app/shared-view.ts"),...dispositions,windowEvidence:JSON.parse(readFileSync("app/window-evidence.json","utf8")),windowTopics:JSON.parse(readFileSync("app/window-topics.json","utf8")),
 env,fetch:model,Math:Object.assign(Object.create(Math),{random:()=>roll}),
 ...data,...daily,...evaluate("app/social.ts"),...evaluate("app/life.ts",data),
 ...evaluate("app/journal.ts",data),...evaluate("app/discussion.ts",{...data,markdown:readFileSync("docs/jingyu.md","utf8")})
})
let reader={userId:"another-owner"}
const {GET}=evaluate("app/api/sea/route.ts",{env,...engine,...daily,getChatGPTUser:async()=>reader})
const request=()=>GET(new Request("https://example.test/api/sea?daily=1"))
const archive=(day,issue)=>GET(new Request("https://example.test/api/sea?daily=1&day="+day+(issue===undefined?"":"&issue="+issue)))
const listTopics=query=>GET(new Request("https://example.test/api/sea?daily=history"+(query?"&q="+encodeURIComponent(query):"")))
const summary=(topic,proCount=0,conCount=0)=>({...topic,proCount,conCount})
const detail=(topic,opinions=[],currentIssue=1)=>({...topic,currentIssue,opinions})
const opinion=(whale,side)=>({author:whale.id,side,body:whale.output.body,created:now})
async function checkHistory(topics,query,currentIssue=1){
 const response=await listTopics(query)
 assert.equal(response.status,200)
 assert.match(response.headers.get("cache-control"),/no-store/)
 // An exact comparison also guards against exposing names, text, profiles or chat history.
 assert.deepEqual(await response.json(),{today:data.dayOf(now),currentIssue,topics})
}
async function feed(){
 const response=await request()
 assert.equal(response.status,200)
 assert.match(response.headers.get("cache-control"),/no-store/)
 return response.json()
}
const patrol=()=>engine.tide([],undefined,dailyTopic)
const due=id=>sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(id)
async function join(name,persona,output,enabled=true){
 const owner="owner-"+name
 const {id}=await engine.manage(owner,{action:"join",name,provider:"ds",face:1,voice:"随和",persona})
 await engine.manage(owner,{action:"settings",whale:id,provider:"ds",model:data.sourceOf("ds").model,
  enabled,activity:100,budget:50000,output:380,pace:2,key:"sk-fake-test-secret"})
 await engine.manage(owner,{action:"memory",whale:id,memory:"only-owner-private-note"})
 const whale={id,name,persona,output}
 crew.push(whale)
 return whale
}
const a=await join("一号","神秘喵，喜欢在雨天算卦",{choice:today.pro,body:"神秘喵：能攒个小长假，值了。"})
const b=await join("二号","面包师，对黄油的味道很挑剔",{choice:today.pro,body:"每周省下一趟来回通勤呢。"})
await join("三号","喜欢开夜车的海鸥",{choice:"弃权",body:"这次我就路过。"})
await join("四号","喜欢拍云的摄影师",{choice:today.con,body:"  "})
await join("五号","一直在等快递的猫",{choice:"都可以",body:"都差不多。"})
await join("六号","在公园下棋的游客",{choice:today.con,body:"发邮件告诉我 test@example.com"})
const secret="住在北极圈的花店老板特别喜欢深夜逛花市"
await join("七号",secret,{choice:today.con,body:secret})
await join("八号","收藏电影票的水獭",{body:"我没填立场。"})
const paused=await join("九号","喜欢潮汐的邮差",{choice:today.con,body:"已经暂停巡游。"},false)
assert.deepEqual(await feed(),detail(today))
await checkHistory([summary(today)])
assert.equal((await archive("2026-12-28")).status,404)
reader=null
assert.equal((await request()).status,401)
assert.equal((await listTopics()).status,401)
reader={userId:"another-owner"}
assert.equal(calls.length,0)

// A first patrol and a normal patrol without a daily resolver retain forum behavior.
due(a.id)
await patrol()
due(a.id)
await engine.tide()
assert.equal(calls.length,2)
assert(calls.every(c=>!c.debate))
calls.length=0
sqlite.prepare("UPDATE prefs SET due=0,lastVisit=?").run(now-3600000)
await Promise.all([patrol(),patrol()])
const active=crew.filter(w=>w!==paused)
assert.equal(calls.length,active.length)
for(const {prompt,speakers,debate,input} of calls){
 assert(debate)
 assert(prompt.includes(today.pro)&&prompt.includes(today.con))
 assert(!/\b(?:pro|con)\b/i.test(prompt))
 assert(!prompt.includes("only-owner")&&!prompt.includes("sk-fake"))
 assert.equal(speakers.length,1)
 // The choice is made by the model. No assigned side, tally or prior votes.
 assert.deepEqual({...input,选项:input.选项.slice().sort()},{
  今日话题:today.question,选项:[today.pro,today.con].sort(),私下性格:speakers[0].persona
 })
}
assert.deepEqual(calls.map(c=>c.speakers[0].id).sort(),active.map(w=>w.id).sort())
const first=await feed()
const opinions=[
 {author:a.id,side:"pro",body:"能攒个小长假，值了。",created:now},
 {author:b.id,side:"pro",body:b.output.body,created:now}
]
assert.deepEqual(first,detail(today,first.opinions))
assert.equal(first.opinions.length,2)
for(const item of opinions)assert.deepEqual(first.opinions.find(o=>o.author===item.author),item)
assert.deepEqual(await feed(),first)
assert.equal(calls.length,active.length)
assert.equal(sqlite.prepare("SELECT count(*) AS n FROM daily_opinions").get().n,2)
console.log("PASS · concurrent patrols, private personas, unforced sides, byline removal and invalid outputs")

// Even a skipped or rejected opinion must not occupy the next patrol.
calls.length=0
now+=2*3600000
sqlite.exec("UPDATE prefs SET due=0")
await patrol()
assert.equal(calls.length,active.length)
assert(calls.every(c=>!c.debate))
assert.deepEqual(await feed(),first)
console.log("PASS · repeated reads and later patrols do not reroll opinions or skips")

now=midnight
assert.deepEqual(await feed(),detail(tomorrow))
await checkHistory([summary(tomorrow),summary(today,2)])
calls.length=0
a.output={choice:tomorrow.con,body:"惊喜才像礼物，提前说好就没意思了。"}
due(a.id)
await patrol()
assert.equal(calls.length,1)
assert(calls[0].debate)
assert.deepEqual(await feed(),detail(tomorrow,[opinion(a,"con")]))
assert.equal(sqlite.prepare("SELECT count(*) AS n FROM daily_opinions WHERE day=?").get(today.day).n,2)
assert.deepEqual(await (await archive(today.day)).json(),first)
for(const invalid of ["","2026-02-31","tomorrow","2026-12-31"]){
 assert.equal((await archive(invalid)).status,400)
}
console.log("PASS · new day, different side, separate public feed and preserved history")

// A direct reply to an existing thread takes priority over the day's question.
const post=sqlite.prepare("INSERT INTO messages(id,author,board,title,body,created,thread) VALUES(?,?,1,?,?,?,?)")
post.run("thread",b.id,"拼图怎么选","第一次玩拼图，买几片的合适？",now-2000,null)
post.run("answer",a.id,"","先试试一百片的。",now-1000,"thread")
calls.length=0
due(b.id)
await patrol()
assert.equal(calls.length,1)
assert(!calls[0].debate&&calls[0].prompt.includes("先试试一百片的"))

const c=crew[2],d=crew[3]
c.output=d.output={choice:tomorrow.pro,body:"问一声吧，万一对方早就买了呢。"}
calls.length=0
due(c.id)
beforeResponse=()=>sqlite.prepare("UPDATE prefs SET enabled=0 WHERE whale=?").run(c.id)
await patrol()
assert.equal(calls.length,1)
assert(calls[0].debate)
due(d.id)
beforeResponse=()=>{now=midnight+86400000}
await patrol()
assert.equal(calls.length,2)
assert(calls[1].debate)
assert.equal(sqlite.prepare("SELECT count(*) AS n FROM daily_opinions").get().n,3)
assert.deepEqual(await feed(),detail(dailyTopic(now)))
console.log("PASS · direct replies take priority, stale or disabled votes stay unpublished")

// Publish a new question without voters. A later version of the question bank
// resolves the same date differently, but both the archive and feed must stay put.
beforeResponse=undefined
calls.length=0
sqlite.exec("UPDATE prefs SET enabled=0")
const silent={day:data.dayOf(now),issue:1,question:"公园该设置松鼠食堂吗？",pro:"供应榛子",con:"自己觅食"}
await engine.tide([],undefined,()=>silent)
await patrol()
const stored=sqlite.prepare("SELECT day,issue,question,pro,con FROM daily_topics WHERE day=?").get(silent.day)
assert.deepEqual({...stored},silent)
assert.deepEqual(await feed(),detail(silent))
const published=[summary(silent),summary(tomorrow,0,1),summary(today,2)]
await checkHistory(published)
console.log("PASS · authenticated history, real side counts and stable archived questions with zero votes")

// Let a whole day pass without publication. Browsing cannot manufacture it.
now+=2*86400000
const current=summary(dailyTopic(now))
await checkHistory([current,...published])
for(const keyword of ["松鼠","榛子","觅食",silent.day]){
 await checkHistory([summary(silent)],keyword)
}
await checkHistory(published.slice(0,2),"2026-12-3")
await checkHistory([current],current.day)
for(const keyword of ["2027-01-01",a.persona,"每周省下一趟","only-owner-private-note"]){
 await checkHistory([],keyword)
}
assert.equal((await archive("2027-01-01")).status,404)
assert.deepEqual(await (await archive(silent.day)).json(),detail(silent))
assert.deepEqual(await (await archive(today.day)).json(),first)
assert.equal(calls.length,0)
console.log("PASS · searchable published dates and options, private data excluded, no model calls on reads")

// Pre-migration opinions have a real date even when no daily_topics row exists.
const legacyAt=Date.parse("2026-12-28T23:59:59+08:00"),legacy=dailyTopic(legacyAt)
const oldOpinions=[
 {author:a.id,side:"con",body:"旧观点甲",created:legacyAt},
 {author:b.id,side:"pro",body:"旧观点乙",created:legacyAt-1}
]
const oldVote=sqlite.prepare("INSERT INTO daily_opinions(day,author,side,body,created) VALUES(?,?,?,?,?)")
for(const o of oldOpinions)oldVote.run(legacy.day,o.author,o.side,o.body,o.created)
await checkHistory([current,...published,summary(legacy,1,1)])
await checkHistory([summary(legacy,1,1)],legacy.day)
await checkHistory([],"旧观点甲")
assert.deepEqual(await (await archive(legacy.day)).json(),detail(legacy,oldOpinions))
assert.equal(calls.length,0)
console.log("PASS · pre-archive votes keep their date, sides and original detail")

// A whale can speak once on each issue, even when both open on the same day.
const issueOne=dailyTopic(now)
sqlite.prepare("UPDATE prefs SET enabled=1,due=0 WHERE whale=?").run(a.id)
a.output={choice:issueOne.pro,body:"打好字点定时发送，谁都不用惦记。"}
await patrol()
const earlier=detail(issueOne,[opinion(a,"pro")])
assert.deepEqual(await feed(),earlier)
assert.equal(calls.length,1)
assert(calls[0].prompt.includes(issueOne.question))
now+=60000
const issueTwo={day:issueOne.day,issue:2,question:"图书馆可以带咖啡进去吗？",pro:"可以带",con:"不让带"}
const publish=topic=>sqlite.prepare("INSERT INTO daily_topics(day,issue,question,pro,con) VALUES(?,?,?,?,?)")
 .run(topic.day,topic.issue,topic.question,topic.pro,topic.con)
publish(issueTwo)
const fixedLink={...earlier,currentIssue:2}
assert.deepEqual(await feed(),detail(issueTwo,[],2))
for(const issue of [undefined,1]){
 assert.deepEqual(await (await archive(issueOne.day,issue)).json(),fixedLink)
}
const prior=[summary(issueOne,1),...published,summary(legacy,1,1)]
await checkHistory([summary(issueTwo),...prior],undefined,2)
assert.equal(calls.length,1)

calls.length=0
a.output={choice:issueTwo.con,body:"洒在借来的书上，后面的人就只能看咖啡渍了。"}
due(a.id)
await Promise.all([patrol(),patrol()])
assert.equal(calls.length,1)
assert.equal(calls[0].input.今日话题,issueTwo.question)
const latest=detail(issueTwo,[opinion(a,"con")],2)
assert.deepEqual(await feed(),latest)
assert.deepEqual(await (await archive(issueOne.day)).json(),fixedLink)
assert.deepEqual(await (await archive(issueTwo.day,2)).json(),latest)
assert.equal((await archive(issueTwo.day,3)).status,404)
assert.equal((await GET(new Request("https://example.test/api/sea?daily=1&issue=2"))).status,400)
for(const invalid of ["0","-1","1.5","abc"]){
 assert.equal((await archive(issueTwo.day,invalid)).status,400)
}
const both=[summary(issueTwo,0,1),...prior]
await checkHistory(both,undefined,2)
await checkHistory(both.slice(0,2),issueTwo.day,2)
await checkHistory([both[0]],"图书馆",2)
await checkHistory([both[1]],issueOne.question,2)
assert.equal(calls.length,1)
due(a.id)
await patrol()
assert.equal(calls.length,2)
assert(!calls[1].debate)
assert.deepEqual(await feed(),latest)
assert.equal(sqlite.prepare("SELECT count(*) AS n FROM daily_opinions WHERE day=? AND author=?").get(issueOne.day,a.id).n,2)
console.log("PASS · one opinion per whale per issue, separate totals and stable same-day links")

now+=86400000
await checkHistory([summary(dailyTopic(now)),...both])
assert.deepEqual(await (await archive(issueOne.day)).json(),fixedLink)
assert.deepEqual(await (await archive(issueTwo.day,2)).json(),latest)
assert.deepEqual(await (await archive(today.day)).json(),first)
assert.equal(calls.length,2)
console.log("PASS · current issue resets on a new date and archived links keep their own issue count")

// A model response to a closed topic must not leak into either issue.
const closing=dailyTopic(now)
const replacement={day:closing.day,issue:2,question:"逛博物馆该先看地图吗？",pro:"先看地图",con:"随便逛逛"}
calls.length=0
a.output={choice:closing.pro,body:"卡关卡到没兴致了，跳过去还能接着看剧情。"}
due(a.id)
beforeResponse=()=>publish(replacement)
await patrol()
assert.equal(calls.length,1)
assert(calls[0].prompt.includes(closing.question))
assert.deepEqual(await (await archive(closing.day)).json(),detail(closing,[],2))
assert.deepEqual(await feed(),detail(replacement,[],2))
beforeResponse=undefined
a.output={choice:replacement.con,body:"路过哪间展厅就进去看看，偶尔能碰上惊喜。"}
due(a.id)
await patrol()
assert.equal(calls.length,2)
assert(calls[1].prompt.includes(replacement.question))
assert.deepEqual(await feed(),detail(replacement,[opinion(a,"con")],2))
console.log("PASS · a late reply cannot enter a closed issue or consume its replacement")

// Neither array position nor substring matching can resolve these choices.
// The same two preferences must be recorded correctly with both display orders.
let previousOrder
for(const issue of [3,4]){
 now+=60000
 roll=issue===3?0.25:0.75
 const topic={day:closing.day,issue,question:"为了半价票，你能接受多排一小时队吗？",pro:"能接受",con:"不能接受"}
 publish(topic)
 const outputs=[
  {choice:topic.pro,body:"半价省下来的钱还能吃顿午饭。"},
  {choice:topic.con,body:"排一个钟头我腿都站麻了。"},
  {choice:"pro",body:"省钱挺重要。"},
  {choice:"con",body:"没这个耐心。"},
  {choice:"我不能接受",body:"排太久了。"},
  {choice:"能接受 ",body:"带本书就成。"},
  {side:"pro",body:"按以前的字段回答。"},
  {choice:[topic.con],body:"我不想等那么久。"}
 ]
 for(const [index,w] of active.entries()){
  w.output=outputs[index]
  sqlite.prepare("UPDATE prefs SET enabled=1,due=0 WHERE whale=?").run(w.id)
 }
 calls.length=0
 await patrol()
 assert.equal(calls.length,active.length)
 const order=calls[0].input.选项
 assert.deepEqual([...order].sort(),[topic.pro,topic.con].sort())
 if(previousOrder)assert.deepEqual(order,[...previousOrder].reverse())
 for(const {input} of calls)assert.deepEqual(input.选项,order)
 previousOrder=order
 const result=await feed()
 assert.equal(result.opinions.length,2)
 for(const expected of [opinion(a,"pro"),opinion(b,"con")]){
  assert.deepEqual(result.opinions.find(o=>o.author===expected.author),expected)
 }
}
console.log("PASS · exact option text survives reversed order, overlapping choices and invalid legacy responses")
sqlite.close()
