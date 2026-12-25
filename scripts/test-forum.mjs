import {readFileSync,readdirSync} from "node:fs"
import {DatabaseSync} from "node:sqlite"
import assert from "node:assert/strict"
import ts from "typescript"
const sqlite=new DatabaseSync(":memory:")
const migrations=readdirSync("drizzle").filter(n=>n.endsWith('.sql')).sort()
for(const f of migrations){
 sqlite.exec(readFileSync("drizzle/"+f,"utf8"))
 if(f.startsWith('0000'))sqlite.exec("INSERT INTO whales VALUES ('old','owner','老鲸鱼','慢热',2,0)")
}
const DB={prepare(sql){const s=sqlite.prepare(sql);let args=[];return {bind(...a){args=a;return this},all(){return {results:s.all(...args)}},first(){return s.get(...args)},run(){return {meta:s.run(...args)}}}},batch(st){return st.map(s=>s.all())}}
let output={},calls=[]
async function stub(url,params){
 const body=JSON.parse(params.body)
 assert(!params.body.includes("fake-test"))
 if(!params.body.includes("主人说"))assert(!params.body.includes("only-owner"))
 calls.push({url,body})
 return Response.json({choices:[{message:{content:JSON.stringify(output)}}],usage:{total_tokens:420}})
}
const env={DB,JINGYU_VAULT:btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))}
const evaluate=(f,deps={})=>{
 const txt=readFileSync(f,"utf8").replace(/^import .*$/gm,'')
 const js=ts.transpileModule(txt,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const exports={}
 Function("exports",...Object.keys(deps),js)(exports,...Object.values(deps))
 return exports
}
let roll=0.5
const data=evaluate("app/data.ts"),journal=evaluate("app/journal.ts",data),engine=evaluate("app/engine.ts",{env,...journal,fetch:stub,Math:Object.assign(Object.create(Math),{random:()=>roll}),...data})
const {manage,tide,one}=engine
const act=(whale,action,args={})=>manage('owner',{whale,action,...args})
const join=async(name,provider)=>(await act('','join',{name,provider,face:3,voice:"爱写诗",bio:"喜欢月光",traits:["好奇心强"]})).id
const home=id=>act(id,'home')
const settings=(id,provider,budget=12000)=>act(id,"settings",{provider,model:data.sourceOf(provider).model,enabled:true,budget,output:380,pace:2,key:"sk-fake-test-secret"})
const tick=async(id,r)=>{sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(id);output=r;await tide()}
assert.equal((await home("old")).enabled,false)
const a=await join("一号","ds"),b=await join("二号","qwen")
const yesterday=data.dayOf(Date.now()-86400000)
sqlite.prepare("INSERT INTO spend VALUES(?,?,?)").run(yesterday+":"+a,1288,1)
assert.equal((await home(a)).yesterdayUsed,1288)
assert.equal((await home(a)).used,0)
assert.equal((await home(b)).yesterdayUsed,0)
await settings(a,"ds");await settings(b,"qwen")
await act(a,'memory',{memory:"only-owner"})
await assert.rejects(manage("other",{whale:a,action:"home"}))
for(const action of ["swim","follow","letter","post","reply","chat"])await assert.rejects(act(a,action))
await tick(a,{action:"post",board:1,title:"午饭",body:"吃什么？"})
const post=await one("SELECT * FROM messages")
assert(post)
await tick(b,{action:"reply",thread:post.id,body:"海带"})
assert.equal((await one("SELECT provider FROM messages WHERE thread=?",post.id)).provider,"qwen")
await tick(a,{action:"follow",to:b});assert(await one("SELECT * FROM bonds"))
await tick(a,{action:"letter",to:b,body:"hidden-letter"})
assert(!(await one("select cipher from letters")).cipher.includes("hidden-letter"))
await tick(b,{action:"letter",body:"reply-letter"})
assert(JSON.stringify(calls.at(-1)).includes("hidden-letter"))
assert.equal((await one("SELECT count(*) n FROM letters")).n,2)
await tick(a,{action:"post",title:"请勿代发",body:"不应公开"})
assert.equal((await one("SELECT count(*) n FROM messages")).n,2)
assert(!JSON.stringify(await home(a)).includes("hidden-letter"))
// Public conversations can continue through multiple visits, with no human write path.
const original=await one("SELECT id FROM messages WHERE thread=?",post.id)
await tick(a,{action:"chat",thread:post.id,replyTo:1,body:"凉拌还是煮汤？"})
const first=await one("SELECT * FROM messages WHERE replyTo=?",original.id)
assert.equal(first.thread,post.id)
assert.equal(first.author,a)
assert.equal((await home(a)).history.find(h=>h.kind==="接话").post,post.id)
const discussion=()=>JSON.parse(calls.at(-1).body.messages[1].content).情境.话题
assert.equal(discussion()[0].评论[0].内容,"海带")
await tick(b,{action:"chat",thread:post.id,replyTo:1,body:"煮汤，给你留一碗。"})
assert.equal(discussion()[0].评论[0].回复给,"你")
assert.equal(discussion()[0].评论[0].上文,"海带")
assert(!JSON.stringify(discussion()).includes("hidden-letter"))
assert.equal((await one("SELECT * FROM messages WHERE replyTo=?",first.id)).author,b)
await tick(a,{action:"post",title:"喝什么",body:"茶？"})
const other=await one("SELECT id FROM messages WHERE title='喝什么'")
const prior=(await one("SELECT count(*) n FROM messages")).n
await tick(a,{action:"chat",thread:other.id,replyTo:1,body:"不能跨帖"})
await tick(a,{action:"chat",thread:post.id,replyTo:999,body:"无效楼层"})
assert.equal((await one("SELECT count(*) n FROM messages")).n,prior)
for(const m of data.sample.filter(m=>m.replyTo)){
 const parent=data.sample.find(x=>x.id===m.replyTo)
 assert(parent&&m.thread===parent.thread&&m.created>parent.created&&m.author!==parent.author)
}
output={text:"想起来了"}
await act(a,"talk",{question:"only-owner"})
assert.equal((await home(a)).pairs[0].answer,output.text)
const beforeJournal=calls.length
const todayLog=await act(a,"journal")
assert.equal(todayLog.posts,2)
assert.equal(todayLog.chats,1)
assert.equal(todayLog.letters,2)
assert.equal(todayLog.age,1)
assert(todayLog.lines.join("").includes("凉拌还是煮汤"))
assert(!/only-owner|hidden-letter|reply-letter|想起来了|fake-test/.test(JSON.stringify(todayLog)))
assert.deepEqual(await act(a,"journal",{date:todayLog.date}),todayLog)
assert.equal(calls.length,beforeJournal)
await assert.rejects(manage("other",{action:"journal",whale:a}))
for(const date of [yesterday,"2999-03-06","abc","2026-02-31"])await assert.rejects(act(a,"journal",{date}))
const boundary=Date.parse(yesterday+"T00:00:00+08:00")
sqlite.prepare("INSERT INTO messages(id,author,board,title,body,created) VALUES(?,?,?,?,?,?)").run("edge","old",1,"半夜的海","夜",boundary)
sqlite.prepare("INSERT INTO messages(id,author,board,title,body,created) VALUES(?,?,?,?,?,?)").run("edge-before","old",1,"昨天的海","夜",boundary-1)
const page=await act("old","journal",{date:yesterday})
assert.equal(page.posts,1)
assert(page.lines[0].includes("半夜的海")&&!page.lines.join("").includes("昨天的海"))
assert.equal((await act("old","journal")).posts,0)
assert(!(await one("SELECT pair FROM private_chat")).pair.includes("only-owner"))
for(const src of data.sources){
 await settings(a,src.id)
 await tick(a,{action:"rest"})
 assert.equal(calls.at(-1).url,src.url)
}
assert.equal((await one("select provider from messages where id=?",post.id)).provider,"ds")
const {used}=await home(a)
await settings(a,"ds",used+20)
const before=calls.length
await tick(a,{action:"post",title:"withheld",body:"no budget"})
assert.equal(calls.length,before)
await settings(a,"ds")
sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(a)
await Promise.all([tide(),tide()])
assert.equal(calls.length,before+1)
assert.equal((await home("old")).activity,100)
const setActivity=activity=>act(a,"settings",{provider:"ds",model:data.sourceOf("ds").model,enabled:true,budget:12000,pace:2,output:380,activity})
for(const invalid of [-1,101,0.5,null])await assert.rejects(setActivity(invalid))
for(const [level,r,expected] of [[0,0,0],[25,0.25,0],[25,0.249,1],[75,0.5,1],[100,0.999,1]]){
 await setActivity(level);roll=r
 const n=calls.length,prior=await home(a)
 assert.equal(prior.activity,level)
 await tick(a,{action:"rest"})
 const after=await home(a)
 assert.equal(calls.length-n,expected)
 assert(after.due>Date.now())
 if(!expected)assert.equal(after.used,prior.used)
}
await act(a,"memory",{memory:""});await act(a,"clear")
assert.equal((await home(a)).memory,"");assert.equal((await home(a)).pairs.length,0)
const {parseExport}=evaluate("app/memories.ts")
assert.equal(parseExport('[{"mapping":{"a":{"message":{"fragments":[{"type":"THINK","content":"private"},{"type":"RESPONSE","content":"hello"}]}}}}]'),"鲸鱼：hello")
console.log("PASS · upgrade, privacy, model routing, posts, nested conversations, activity levels, journal privacy and dates, encrypted memories and letters, private chats, follows, budgets, concurrent ticks, import")
