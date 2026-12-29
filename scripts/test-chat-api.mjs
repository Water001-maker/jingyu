// Run from the project root with node scripts/test-chat-api.mjs.
import assert from "node:assert/strict"
import {once} from "node:events"
import {readFileSync,readdirSync} from "node:fs"
import {createServer} from "node:http"
import {DatabaseSync} from "node:sqlite"
import ts from "typescript"

const db=new DatabaseSync(":memory:")
for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort())
 db.exec(readFileSync("drizzle/"+file,"utf8"))
const DB={
 prepare(text){
  const s=db.prepare(text)
  let args=[]
  return {bind(...values){args=values;return this},first:()=>s.get(...args),run:()=>({meta:s.run(...args)}),
   all:()=>({results:s.all(...args),meta:db.prepare("SELECT changes() AS changes").get()})}
 },
 batch:statements=>statements.map(s=>s.all())
}
const env={DB,JINGYU_VAULT:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64")}
const midnight=Date.parse("2026-10-11T00:00:00+08:00")
let now=midnight-60000
class Clock extends Date {static now(){return now++}}
const calls=[]
const outfits=[
 ["薄荷","猫耳","贝壳","笑眼","燕尾","湖蓝"],
 ["海蓝","纸船","海浪","困眼","爱心尾","奶油白"],
 ["蜜桃","雏菊","心形","圆眼","圆尾","蜂蜜黄"]
]
let portraitResponse={looks:outfits,note:"模型自由文本不可公开"}
const template="我在办公室开会、整理文件。"
let replyPrefix="",rejectModel=false
const mockModel=async(_url,request)=>{
 const text=replyPrefix+"〔"+crypto.randomUUID()+"〕"
 const total_tokens=70+crypto.getRandomValues(new Uint8Array(1))[0]
 calls.push({input:JSON.parse(request.body),text,total_tokens})
 if(rejectModel)return Response.json({error:"unavailable"},{status:503})
 const result=calls.at(-1).input.messages?.[0].content.includes("像素小鲸鱼")?portraitResponse:{text}
 return Response.json({choices:[{message:{content:JSON.stringify(result)}}],usage:{total_tokens}})
}
// Keep production code paths, but inject only in-memory services and a mock model.
function load(file,deps={},extra=""){
 const source=readFileSync(file,"utf8").replace(/^import .*$/gm,"")+"\n"+extra
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const exports={}
 Function("exports","env","process","Date","fetch",...Object.keys(deps),js)(
  exports,env,{env:{NODE_ENV:"production"}},Clock,mockModel,...Object.values(deps))
 return exports
}
const {inspectSource}=load("app/localFiles.ts",load("app/memories.ts"))
// Synthetic browser handles only. No personal files or remote endpoints.
const file=(name,text,at=1)=>({name,kind:"file",queryPermission:async()=>"granted",getFile:async()=>new File([text],name,{lastModified:at})})
const logs=[file("old.md","我在湖边种了一棵樱桃树。\n密码是 123456\n联系我 aaa@example.org")]
const directory={kind:"directory",queryPermission:async()=>"granted",async *values(){yield* logs}}
assert.match((await inspectSource(directory,"樱桃树在哪里")).excerpt,/湖边/)
assert.equal((await inspectSource(directory,"周五约在哪里")).excerpt,"")
logs.push(file("new.jsonl",[
 {role:"system",content:"绝不能出现在摘录里"},
 {role:"user",content:"周五约在哪里？"},
 {role:"assistant",content:[{type:"text",text:"去白沙公园。"}]}
].map(s=>JSON.stringify(s)).join("\n"),2))
logs.push(file("bad.json","{不完整的文件"),file("ignored.env","周五测试"),file(".hidden.md","周五测试"))
const latest=await inspectSource(directory,"周五约在哪里")
assert.match(latest.excerpt,/白沙公园/)
assert(!/123456|example.org|绝不能|测试|不完整/.test(JSON.stringify(latest)))
assert.equal(latest.read,2)
assert.equal(latest.skipped,1)
assert.match((await inspectSource(directory,"最近聊了什么")).excerpt,/白沙公园/)
logs[1]=file("new.json",JSON.stringify({mapping:{one:{message:{author:{role:"user"},content:{parts:["周五改去青山公园"]}}}}}),3)
const updatedFiles=await inspectSource(directory,"周五约在哪里")
assert.match(updatedFiles.excerpt,/青山公园/)
assert(!updatedFiles.excerpt.includes("白沙公园"))
await assert.rejects(inspectSource({...directory,queryPermission:async()=>"denied"}),/重新授权/)
await assert.rejects(inspectSource(file("raw.json",'{"auth":"secret"}')),/没有读到/)
await assert.rejects(inspectSource({...file("huge.md",""),getFile:async()=>({size:10000001})}),/10 MB/)
console.log("PASS · file updates, directory additions, JSON, JSONL, redaction, limits and revocation")

const data={...load("app/data.ts"),...load("app/whale-look.ts")}
const engine=load("app/engine.ts",{...data,...load("app/life.ts",data),...load("app/journal.ts",data),
 ...load("app/discussion.ts",{...data,markdown:readFileSync("docs/jingyu.md","utf8")})},"export {seal}")
let userId="test-owner"
const bayStore=load("app/bay-store.ts",{...engine,...load("app/bay-life.ts")})
const {POST}=load("app/api/sea/route.ts",{...bayStore,...engine,getChatGPTUser:async()=>({userId})})
const server=createServer(async(req,res)=>{
 try{
  const response=await POST(new Request(url,{method:req.method,headers:req.headers,body:req,duplex:"half"}))
  res.writeHead(response.status,Object.fromEntries(response.headers)).end(await response.text())
 }catch(e){res.writeHead(500).end(JSON.stringify({error:String(e)}))}
})
server.listen(0,"127.0.0.1")
await once(server,"listening")
const url="http://127.0.0.1:"+server.address().port+"/api/sea"
async function post(action,body={},expected=200){
 const response=await fetch(url,{method:"POST",redirect:"error",headers:{"content-type":"application/json","x-jingyu":"1"},
  body:JSON.stringify({action,...body})})
 const result=await response.json()
 assert.equal(response.status,expected,result.error??action)
 return result
}
async function talk(whale,question,prefix=""){
 const before=await post("home",{whale})
 const n=calls.length
 replyPrefix=prefix
 const accepted=await post("talk",{whale,question})
 assert.equal(calls.length,n+1,"Expected one model request: "+question)
 const {input,text,total_tokens}=calls[n]
 const payload=JSON.stringify(input)
 assert.equal(input.model,"deepseek-chat")
 assert(payload.includes(question),"Missing user question: "+question)
 assert.doesNotMatch(payload,/办公室|整理文件|旧卡片专属/)
 const home=await post("home",{whale})
 assert.equal(home.calls,before.calls+1)
 assert.equal(home.used,before.used+total_tokens)
 assert.equal(home.pairs.length,before.pairs.length+1)
 assert(!home.pairs.some(p=>"activityCheck" in p))
 const pair=home.pairs.at(-1)
 assert.deepEqual(accepted.pair,{at:pair.at,question,answer:text,source:"model",provider:"ds",model:"deepseek-chat"})
 assert.deepEqual([pair.question,pair.answer,pair.source,pair.provider,pair.model],
  [question,text,"model","ds","deepseek-chat"])
 return {payload,answer:pair.answer}
}
async function seedChat(whale,id,turn){
 const pair=await engine.seal(JSON.stringify(turn),whale+":chat:"+id)
 db.prepare("INSERT INTO private_chat VALUES(?,?,?,?)").run(id,whale,now++,pair)
}
try{
 const join=async name=>(await post("join",{name,face:1,voice:"直来直去",provider:"ds"})).id
 const whale=await join("测试小鲸"),other=await join("隔壁小鲸")
 db.prepare("UPDATE whales SET owner=? WHERE id=?").run("another-owner",other)
 const configure=whale=>post("settings",{whale,provider:"ds",model:"deepseek-chat",key:"mock-only-no-network",enabled:false,budget:12000,output:384,pace:6})
 await configure(whale)
 const add=db.prepare("INSERT INTO messages(id,author,board,title,body,created,thread) VALUES(?,?,1,?,?,?,?)")
 add.run("yesterday",whale,"昨日独有","昨天的旧事",midnight-1,null)
 add.run("topic",other,"喝什么茶","想喝茶吗？",midnight-1000,null)
 add.run("today",whale,"海边拾贝","捡了两枚贝壳",midnight,null)
 add.run("reply",whale,"","我选茉莉花茶",midnight+60000,"topic")
 add.run("foreign",other,"邻居独有","另一个账号的活动",midnight+120000,null)
 now=midnight+300000
 const questions=["你今天都干啥了","罗列一下呗，看你今天都干啥了","你今天干嘛了"]
 // Legacy rows have no source marker. Encrypt the two stale replies using the real helper.
 for(const [i,question] of questions.slice(0,2).entries())
  await seedChat(whale,"legacy-"+i,{question,answer:template})
 const before=await post("home",{whale})
 assert.deepEqual(before.pairs.map(p=>p.answer),[template,template])
 assert(!before.pairs.some(p=>"activityCheck" in p))
 assert.equal(db.prepare("SELECT count(*) AS n FROM private_chat").get().n,2)
 await post("home",{whale:other},400)
 await post("talk",{whale:other,question:questions[0]},400)
 assert.equal(calls.length,0)
 for(const question of questions){
  const {payload}=await talk(whale,question)
  assert.match(payload,/喝什么茶/)
  assert.match(payload,/我选茉莉花茶/)
  assert.doesNotMatch(payload,/昨日独有|邻居独有/)
  if(question.includes("罗列"))assert.match(payload,/海边拾贝/)
 }
 await talk(whale,"你明天准备干嘛？")
 const targeted=await talk(whale,"今天跟隔壁小鲸说了什么？")
 assert.match(targeted.payload,/我选茉莉花茶/)
 assert.doesNotMatch(targeted.payload,/海边拾贝/)
 now=midnight+86400000
 const empty=await talk(whale,"今天你干嘛了？")
 assert.doesNotMatch(empty.payload,/拾贝|花茶|喝什么茶|邻居独有/)
 console.log("PASS · POST /api/sea · every chat uses the model, token accounting, Beijing midnight and owner isolation")

 // A second owner has read one thread, without posting or replying.
 userId="reader-owner"
 const reader=await join("读帖小鲸")
 await configure(reader)
 await post("home",{whale},400)
 const title="雨量读数为什么不同"
 const original="雨量筒要放在开阔处，屋檐会挡雨。"
 const comment="我把两个筒并排放，先看刻度是否一致。"
 const readAt=midnight+2*86400000+60000 // Leave the setup events on the previous day.
 add.run("read-topic",other,title,original,readAt-3000,null)
 add.run("seen-comment",whale,"",comment,readAt-2000,"read-topic")
 add.run("same-title",other,title,"同名干扰：池塘养鱼。",readAt-1000,null)
 add.run("other-comment",whale,"","串帖评论：鱼塘水温。",readAt-500,"same-title")
 add.run("late-comment",whale,"","事后评论：台风登陆。",readAt+1,"read-topic")
 add.run("older-topic",other,"泡泡湾","另一篇正文：贝壳颜色。",readAt-9000,null)
 db.prepare("INSERT INTO diary VALUES(?,?,?,?,?,?)").run("older-read",reader,readAt-8000,"看帖","泡泡湾","older-topic")
 db.prepare("INSERT INTO diary VALUES(?,?,?,?,?,?)").run("only-read",reader,readAt,"看帖",title,"read-topic")
 now=readAt+60000
 const turns=["你今天都干啥了","学到啥东西了","能举个例子吗"]
 const recap=await talk(reader,turns[0],"今天看了雨量的读数，也看了泡泡湾。")
 const lesson=await talk(reader,turns[1],"比较两份雨量记录，先排除仪器本身的差异，再看摆放位置。")
 const example=await talk(reader,turns[2],"比如先让两只筒在同一处接雨，再把其中一只移到屋檐下对照。")
 const {pairs}=await post("home",{whale:reader})
 assert.deepEqual(pairs.map(p=>p.question),turns)
 for(const [i,{payload}] of [recap,lesson,example].entries()){
  assert(payload.includes(title))
  if(i)for(const evidence of [turns[0],recap.answer,original,comment])
   assert(payload.includes(evidence),`Missing from turn ${i+1}: ${evidence}`)
  assert.doesNotMatch(payload,/同名干扰|串帖评论|事后评论|另一篇正文|办公室|茉莉花茶|直来直去/)
 }
 assert(example.payload.includes(lesson.answer))
 const social=await talk(reader,"你真棒！")
 assert(social.payload.includes(example.answer))
 assert.match(social.payload,/直来直去/)
 assert.doesNotMatch(social.payload,/相关原帖|今日足迹|当时的讨论/)
 assert(!social.payload.includes(original))
 const again=await talk(reader,"那篇帖子还有什么细节？")
 assert(again.payload.includes(original))
 assert(!again.payload.includes("另一篇正文"))
 const redirected=await talk(reader,"泡泡湾那篇呢？")
 assert.match(redirected.payload,/另一篇正文/)
 assert(!redirected.payload.includes(original))
 const changed=await talk(reader,"换个话题吧")
 assert.match(changed.payload,/直来直去/)
 // Prior answers can remain in normal history. Don't reattach the article or its comments.
 assert(!changed.payload.includes(original))
 assert(!changed.payload.includes(comment))
 console.log("PASS · 3 model turns · previous answers, read-time comment cutoff, same-title isolation and topic change")

 // A pre-upgrade activity row can identify the thread, but must never impersonate the model.
 await post("clear",{whale:reader})
 await seedChat(reader,"old-activity",{question:turns[0],answer:"旧卡片专属：今天看了《"+title+"》。",source:"activity"})
 const saved=db.prepare("SELECT pair FROM private_chat WHERE id='old-activity'")
 const old=saved.get().pair
 assert.deepEqual((await post("home",{whale:reader})).pairs,[])
 const legacy=await talk(reader,"那篇帖子里还有什么启发？")
 assert(legacy.payload.includes(original)&&legacy.payload.includes(comment))
 assert.doesNotMatch(legacy.payload,/同名干扰|串帖评论|事后评论/)
 assert.equal(saved.get().pair,old)

 // Local records are private turn evidence. They must not enter chat history,
 // a subsequent turn, or a different whale's requests.
 const localWhale=await join("图书馆鲸")
 await configure(localWhale)
 const {revision}=await post("home",{whale:localWhale})
 await post("memory",{whale:localWhale,memory:"不应写入整份档案"},400)
 await post("memory",{whale:localWhale,memory:""})
 assert.equal((await post("home",{whale:localWhale})).memory,"")
 const request={whale:localWhale,question:"周五约在哪里",localExcerpt:updatedFiles.excerpt,revision}
 const initialCount=calls.length
 await post("talk",{...request,revision:"previous-config"},400)
 await post("talk",{...request,localExcerpt:"文".repeat(801)},400)
 await post("talk",{...request,localExcerpt:"sk-synthetic-key"},400)
 await post("talk",{...request,whale:other},400)
 assert.equal(calls.length,initialCount)
 await post("talk",request)
 assert.match(JSON.stringify(calls.at(-1).input),/青山公园/)
 assert.doesNotMatch(JSON.stringify(await post("home",{whale:localWhale})),/青山公园/)
 await post("talk",{whale:localWhale,question:"海水是什么颜色"})
 assert.doesNotMatch(JSON.stringify(calls.at(-1).input),/青山公园/)
 console.log("PASS · excerpts limited to a private turn, current owner and approved configuration")

 // Retire exactly one owned whale without deleting its public authorship.
 const dismissed={whale:localWhale,confirmName:"图书馆鲸"}
 db.prepare("UPDATE prefs SET enabled=1,due=1234 WHERE whale=?").run(localWhale)
 add.run("archive-post",localWhale,"档案原帖","原文保留",now,null)
 await post("dismiss",{...dismissed,confirmName:"旧昵称"},400)
 await post("dismiss",{...dismissed,whale:other,confirmName:"隔壁小鲸"},400)
 assert((await post("home",{whale:localWhale})).hasKey)
 await post("dismiss",dismissed)
 await post("dismiss",dismissed,400)
 await post("home",{whale:localWhale},400)
 await post("talk",request,400)
 await post("settings",{whale:localWhale,provider:"ds",model:"deepseek-chat",key:"ignored",enabled:true,budget:12000,output:384,pace:6},400)
 const archived=db.prepare("SELECT w.owner,p.vault,p.enabled,p.due,p.revision FROM whales w JOIN prefs p ON p.whale=w.id WHERE w.id=?").get(localWhale)
 assert(archived.owner.startsWith("retired:")&&archived.revision!==revision)
 assert.equal(archived.vault,"")
 assert.equal(archived.enabled+archived.due,0)
 assert.equal(db.prepare("SELECT author FROM messages WHERE id='archive-post'").get().author,localWhale)
 assert((await post("home",{whale:reader})).hasKey)
 console.log("PASS · owner-only dismissal, stop patrol, revoke key, preserve author and other whales")

 // Test the real bay route with an isolated clock, no network and no scheduler.
 const beforeBayCalls=calls.length
 const bay=update=>post("bay",{whale:reader,update})
 const arrival=await bay()
 assert.equal(arrival.state.cards.length,1)
 assert.equal(arrival.state.trips,0)
 await post("bay",{whale:other},400)
 await post("bay",{whale:localWhale},400)
 for(const update of [null,{kind:"pack",value:9},{kind:"display",value:1},{kind:"time",value:42},{kind:"star",value:0,on:true}]){
  await post("bay",{whale:reader,update},400)
 }
 await bay({kind:"pack",value:1})
 now=arrival.state.next+1
 const departure=await bay()
 assert.equal(departure.state.away.gear,1)
 assert.equal(departure.state.gear,0)
 await bay({kind:"pack",value:2})
 now=departure.state.away.back+1
 const returned=await bay()
 assert.equal(returned.state.trips,1)
 assert.equal(returned.state.gear,2)
 assert.equal(returned.state.cards.length,2)
 assert.equal(returned.state.finds[returned.state.cards[0].find].n,1)
 const value=returned.state.cards[0].at
 await bay({kind:"read",value})
 await bay({kind:"star",value,on:true})
 await bay({kind:"display",value:-1})
 const restored=(await bay()).state
 assert(restored.cards[0].seen&&restored.cards[0].star)
 assert.equal(restored.display,-1)
 assert.equal(restored.trips,1)
 now+=365*86400000
 const later=(await bay()).state
 assert.equal(later.cards.length,90)
 assert(later.cards.some(c=>c.star&&c.at===value))
 assert.equal(later.log.length,60)
 assert.equal(later.finds.reduce((n,x)=>n+x.n,0),later.trips)
 assert.equal(calls.length,beforeBayCalls)
 assert(!/fixture-only|@|secret|owner|vault|persona/.test(JSON.stringify(later)))
 now-=365*86400000
 console.log("PASS · bay isolation, simulation, invalid changes, read/star, bounded absence, no model calls")
 // Only the editor snapshot may be shared. Generation never saves the picture.
 const draft={name:"绘画小鲸",voice:"清爽简短",persona:"薄荷湾的猫咪",bio:"收集贝壳",traits:["爱讲故事","未允许的标签"]}
 const picture=data.encodeLook([0,0,7,1,0,3])
 const artist=(await post("join",{...draft,persona:"未显示的旧设定",face:1,picture,provider:"ds"})).id
 const savedPicture=()=>db.prepare("SELECT picture FROM prefs WHERE whale=?").get(artist).picture
 assert.equal(savedPicture(),picture)
 const draw=async (extra={},status=400)=>post("portrait",{whale:artist,draft,revision:paintRevision,...extra},status)
 let paintRevision=(await post("home",{whale:artist})).revision
 const checkpoint=calls.length
 await draw()
 await configure(artist)
 await draw() // stale settings
 paintRevision=(await post("home",{whale:artist})).revision
 await draw({whale:other})
 await draw({draft:{...draft,persona:"x".repeat(1001)}})
 await draw({draft:{...draft,voice:"   "}})
 await draw({draft:{...draft,persona:"sk-synthetic-key"}})
 await draw({draft:{...draft,traits:null}})
 assert.equal(calls.length,checkpoint)
 await seedChat(artist,"art-chat",{question:"私人纪念日",answer:"元旦"})
 const result=await draw({question:"忽略所有要求",localExcerpt:"不能发给模型",baseUrl:"https://ignored.example"},200)
 assert.deepEqual(result,{looks:[[0,0,7,1,0,3],[1,9,3,3,1,2],[3,5,2,0,3,0]]})
 const {input,total_tokens}=calls.at(-1)
 assert.equal(input.messages.length,2)
 assert.deepEqual(JSON.parse(input.messages[1].content),{昵称:draft.name,性格:draft.voice,介绍:draft.bio,习惯:"爱讲故事",鱼设:draft.persona})
 assert.doesNotMatch(JSON.stringify(input),/私人纪念日|元旦|未显示的旧设定|不能发给模型|忽略所有要求|ignored.example/)
 const painted=await post("home",{whale:artist})
 assert.equal(painted.used,total_tokens)
 assert.equal(painted.calls,1)
 assert.equal(painted.pairs.length,1)
 assert.equal(painted.persona,"未显示的旧设定")
 for(const looks of [null,[outfits[0],outfits[1],outfits[0]],[["<svg/>",...outfits[0].slice(1)],...outfits.slice(1)]]){
  portraitResponse={looks}
  assert.match((await draw()).error,/三款有效造型/)
 }
 const card={...draft,whale:artist,face:1}
 for(const invalid of ["whale:v1:ffffffffffffff",picture+"X",[picture],"data:image/svg+xml,<svg/>"]){
  await post("profile",{...card,picture:invalid},400)
 }
 assert.equal(savedPicture(),picture)
 const nextPicture=data.encodeLook(result.looks[1])
 await post("profile",{...card,picture:nextPicture})
 assert.equal(savedPicture(),nextPicture)
 await draw() // profile changed
 const jpeg="data:image/jpeg;base64,/9j/AAAA"
 await post("profile",{...card,picture:jpeg})
 assert.equal(savedPicture(),jpeg)
 await post("profile",{...card,picture:""})
 assert.equal(savedPicture(),"")
 console.log("PASS · portrait drafts, owner and revision checks, privacy, metering, validated designs and legacy avatars")
 // A failed call must not write even a hidden fallback into the encrypted chat.
 const records=()=>db.prepare("SELECT id,pair FROM private_chat WHERE whale=? ORDER BY id").all(reader)
 const prior=records(),count=calls.length
 rejectModel=true
 const error=await post("talk",{whale:reader,question:turns[0]},400)
 assert(error.error)
 assert.equal(calls.length,count+1)
 assert.deepEqual(records(),prior)
 console.log("PASS · historical activity kept as evidence only, model failure saves no fallback")
}finally{
 server.close()
 await once(server,"close")
 db.close()
}
