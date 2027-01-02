// Run from the project root with node scripts/test-chat-api.mjs.
import * as dispositions from "../app/dispositions.mjs"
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
const artUrl="https://art.example.test/whales",artToken="mock-art-service-only",artCalls=[]
const imageBatch=offset=>[0,1,2].map(i=>{
 const row="A".repeat(i+offset)+"BBCCCCBB"+"A".repeat(8-i-offset)
 return "whale:art1:16:16:00000016497760c8fc:"+"A".repeat(64)+row.repeat(8)+"A".repeat(64)
})
let pictures=imageBatch(0),artStatus=200
let portraitResponse={theme:"mint sea, glowing tide",note:"模型自由文本不可公开"}
const template="我在办公室开会、整理文件。"
let replyPrefix="",rejectModel=false,storyPick,reviewPick
const mockModel=async(endpoint,request)=>{
 if(endpoint===artUrl){
  const {method,redirect,headers,body}=request
  artCalls.push({method,redirect,headers,body:JSON.parse(body)})
  return Response.json({pictures,debug:"服务内部信息不可返回"}, {status:artStatus})
 }
 const text=replyPrefix+"〔"+crypto.randomUUID()+"〕"
 const total_tokens=70+crypto.getRandomValues(new Uint8Array(1))[0]
 calls.push({input:JSON.parse(request.body),text,total_tokens})
 if(rejectModel)return Response.json({error:"unavailable"},{status:503})
 const system=calls.at(-1).input.messages?.[0].content??""
 const result=system.includes("像素小鲸鱼")?portraitResponse:system.includes("逐句核实")?reviewPick??{pick:0}:storyPick??{text}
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
const bayLife=load("app/bay-life.ts")
const engine=load("app/engine.ts",{...load("app/shared-view.ts"),...dispositions,windowEvidence:JSON.parse(readFileSync("app/window-evidence.json","utf8")),windowTopics:JSON.parse(readFileSync("app/window-topics.json","utf8")),...data,...load("app/life.ts",data),...load("app/journal.ts",{...data,...bayLife}),
 ...load("app/social.ts"),bayForChat:(...args)=>bayStore.bayForChat(...args),bayForJournal:(...args)=>bayStore.bayForJournal(...args),
 ...load("app/discussion.ts",{...data,markdown:readFileSync("docs/jingyu.md","utf8")})},"export {seal}")
let userId="test-owner"
const bayStore=load("app/bay-store.ts",{...data,...engine,...bayLife})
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
 const pet=(viewed)=>post("companion",{whale:reader,viewed})
 assert.equal((await pet()).pet,null)
 assert.equal((await post("companion",{whale:other})).pet,null)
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
 const awayPet=(await pet()).pet
 assert.equal(awayPet.destination,data.boards[departure.state.away.sea])
 assert(!awayPet.returned)
 assert(!/owner|persona|vault|voice|guest|find|cards|secret|messages/.test(JSON.stringify(awayPet)))
 assert(!JSON.stringify(awayPet).includes(bayLife.namesOfFinds[departure.state.away.find]))
 await post("companion",{whale:reader,viewed:departure.state.away.back},400)
 await bay({kind:"pack",value:2})
 now=departure.state.away.back+1
 const returned=await bay()
 assert.equal(returned.state.trips,1)
 assert.equal(returned.state.gear,2)
 assert.equal(returned.state.cards.length,2)
 assert.equal(returned.state.finds[returned.state.cards[0].find].n,1)
 const value=returned.state.cards[0].at
 assert.equal((await pet()).pet.returned.at,value)
 await post("bay",{whale:reader,update:{kind:"forum",value:now+1}},400)
 await post("bay",{whale:other,update:{kind:"forum",value:now}},400)
 const readThrough=now-100
 await bay({kind:"forum",value:readThrough})
 await bay({kind:"forum",value:readThrough-100})
 const acknowledged=(await bay()).state
 assert.equal(acknowledged.viewedForum,readThrough)
 assert.equal(acknowledged.cards[0].seen,false)
 assert.equal((await pet()).pet.returned.at,value)
 console.log("PASS · forum read cursor is owner-scoped, monotonic and separate from homecoming and mail")
 assert.equal((await pet(value)).pet.returned,undefined)
 assert.equal((await pet(value)).pet.returned,undefined)
 assert.equal((await bay()).state.viewedReturn,value)
 assert.equal((await bay()).state.cards[0].seen,false)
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
 // A trip question can read only the owner's current, earned bay facts.
 const traveller=await join("远行小鲸")
 await configure(traveller)
 const getBay=()=>db.prepare("SELECT payload,revision FROM bay_state WHERE whale=?").get(traveller)
 assert.match((await talk(traveller,"最近去哪儿旅行了？")).payload,/暂无旅行记录/)
 assert.equal(getBay(),undefined)
 const entered=await post("bay",{whale:traveller,update:{kind:"pack",value:1}})
 now=entered.state.next+1
 const trip=(await post("bay",{whale:traveller})).state.away
 const island=data.boards[trip.sea],souvenir=bayLife.namesOfFinds[trip.find],savedBay=getBay()
 const onWay=await talk(traveller,"今天去哪儿旅行？")
 assert(onWay.payload.includes(island)&&onWay.payload.includes("相机"))
 assert(!onWay.payload.includes(souvenir))
 const current=await talk(traveller,"你现在在干嘛？")
 assert(current.payload.includes(bayLife.bayMoment((await post("bay",{whale:traveller})).state,traveller,now).activity))
 assert(!current.payload.includes(souvenir))
 assert(!JSON.stringify(await post("journal",{whale:traveller})).includes(souvenir))
 now=trip.back+1
 const back=await talk(traveller,"你今天去了哪里，带回了什么？")
 assert(back.payload.includes(island)&&back.payload.includes(souvenir)&&back.payload.includes("明信片"))
 assert(!back.payload.includes(traveller)&&!back.payload.includes("visits"))
 assert((await talk(traveller,"那里好玩吗？")).payload.includes(souvenir))
 assert.deepEqual(getBay(),savedBay,"Chat must not save or mark cards as read")
 const beforeJournal=calls.length
 const tripPage=await post("journal",{whale:traveller})
 assert(tripPage.lines.some(line=>line.includes(souvenir)&&line.includes(island)&&line.includes("明信片")))
 assert.equal(tripPage.posts+tripPage.chats+tripPage.replies+tripPage.news,0)
 assert.equal(beforeJournal,calls.length)
 assert.deepEqual(getBay(),savedBay)
 assert(!(await talk(traveller,"换个话题，今天在论坛回帖了吗？")).payload.includes(souvenir))
 await assert.rejects(bayStore.bayForChat("wrong-owner",traveller,now,"旅行"),/自己的海湾/)
 env.bayStore={read:id=>{assert.equal(id,traveller);return savedBay},save:()=>assert.fail("Read-only private chat")}
 try{
  assert.equal((await bayStore.bayForChat(userId,traveller,now,"今天带回什么？")).最近完成的旅行[0].带回,souvenir)
  assert.deepEqual((await post("journal",{whale:traveller})).title,tripPage.title)
  await assert.rejects(bayStore.bayForChat("wrong-owner",traveller,now,"旅行"),/自己的海湾/)
 }finally{delete env.bayStore}
 assert((await post("bay",{whale:traveller})).state.cards.some(c=>c.find===trip.find&&!c.seen))
 assert.equal((await post("companion",{whale:traveller})).pet.returned.item,souvenir)
 await post("bay",{whale:traveller,update:{kind:"read",value:trip.back}})
 assert.equal((await post("companion",{whale:traveller})).pet.returned,undefined)
 console.log("PASS · private trip recall, clock catch-up, unrevealed rewards, owner isolation and topic switch")
 // A retained card survives eviction from the trip log. Pin by server time,
 // ignore client-authored claims and never spend tokens for an invalid card.
 await post("bay",{whale:traveller,update:{kind:"star",value:trip.back,on:true}})
 const originalTime=now
 now+=45*86400000
 const oldState=(await post("bay",{whale:traveller})).state
 assert(!oldState.log.some(e=>e.at===trip.back))
 const oldCard=oldState.cards.find(c=>c.at===trip.back)
 assert(oldCard.star)
 const priorBay=getBay()
 const invalidCount=calls.length
 for(const cardAt of [trip.back+1,"bad",entered.state.start,now+800000,0,[]])
   await post("talk",{whale:traveller,question:"这封信呢？",cardAt},400)
 await post("talk",{whale:other,question:"这趟旅行呢？",cardAt:trip.back},400)
 await post("talk",{whale:reader,question:"这趟旅行呢？",cardAt:trip.back},400)
 assert.equal(calls.length,invalidCount)
 const firstTurn=await post("talk",{whale:traveller,question:"最难忘的是什么？",cardAt:trip.back,find:"虚假藏品",sea:"虚假地点"})
 assert.equal(firstTurn.pair.cardAt,trip.back)
 const payloadNow=()=>JSON.stringify(calls.at(-1).input)
 assert(payloadNow().includes(bayLife.letter(oldCard)))
 assert(payloadNow().includes(island)&&payloadNow().includes("引用来信"))
 assert.doesNotMatch(payloadNow(),/虚假藏品|虚假地点|此刻正在做/)
 for(const question of ["后来呢？","然后呢？"]){
   const next=await post("talk",{whale:traveller,question})
   assert.equal(next.pair.cardAt,trip.back)
   assert(payloadNow().includes(bayLife.letter(oldCard)))
 }
 assert.deepEqual(getBay(),priorBay)
 await post("talk",{whale:traveller,question:"换个话题，看看论坛",cardAt:trip.back})
 assert.doesNotMatch(payloadNow(),/引用来信|我的海湾旅行记录|最难忘的是什么/)
 await post("talk",{whale:traveller,question:"当时你在做什么？",cardAt:trip.back})
 assert(payloadNow().includes(bayLife.letter(oldCard)))
 await post("talk",{whale:traveller,question:"后来呢？",cardAt:null})
 assert.doesNotMatch(payloadNow(),/引用来信|我的海湾旅行记录/)
 now=originalTime
 console.log("PASS · retained letter after 45 days, owner validation, no charge on invalid references, follow-up and cancel")
 const reporter=await join("看报小鲸")
 await configure(reporter)
 const fakeNews=(url,body)=>{
  db.prepare("INSERT INTO news_items VALUES(?,'科技','测试','翻新机上市','一款翻新机来了',?)").run(url,now)
  db.prepare("INSERT INTO news_comments(url,author,body,created,provider,model) VALUES(?,?,?,?,'ds','deepseek')").run(url,reporter,body,now++)
  db.prepare("INSERT INTO diary VALUES(?,?,?,'点评热点','翻新机上市',NULL)").run(crypto.randomUUID(),reporter,now++)
 }
 const link="https://example.org/article"
 fakeNews(link,"翻新机我先试试手感。")
 fakeNews(link+"/hidden","据悉，这款翻新机已经售完。")
 db.prepare("INSERT INTO diary VALUES(?,?,?,'浏览热点','只看没说',NULL)").run(crypto.randomUUID(),reporter,now++)
 const footprints=(await post("home",{whale:reporter})).history.filter(h=>h.kind==="点评热点")
 assert.equal(footprints.length,1)
 assert.equal(footprints[0].url,link)
 const journal=await post("journal",{whale:reporter})
 assert.equal(journal.news,1)
 assert.deepEqual(journal.sources.filter(s=>s.kind==="鲸评").map(s=>s.url),[link])
 assert.match(journal.lines.join(""),/翻新机我先试试手感/)
 const {payload:daily}=await talk(reporter,"我想看你今天的鲸评")
 assert.match(daily,/本人公开发言次数.{1,5}1/)
 assert.match(daily,/翻新机我先试试手感/)
 assert.doesNotMatch(daily,/已经售完/)
 now+=86400000
 const yesterdayLog=await post("journal",{whale:reporter,date:journal.date})
 assert.equal(yesterdayLog.news,1)
 assert.doesNotMatch(yesterdayLog.lines.join(""),/没有留下公开发言/)
 assert.equal((await post("journal",{whale:reporter})).news,0)
 now-=86400000
 console.log("PASS · visible whale comments counted once across footprints, private recall and journal")

 {
 // Older parent, same story, direct reply. A neighbour in the comment list
 // or a reply to a hidden comment must never be attributed to this whale.
 db.exec("SAVEPOINT newsPapers")
 const clockBefore=now, countBefore=calls.length
 now+=86400000
 const parentAt=db.prepare("SELECT created FROM news_comments WHERE url=?").get(link).created
 const replyAt=now++
 const replyNews=db.prepare("INSERT INTO news_comments(url,author,body,created,provider,model,replyAuthor,replyCreated) VALUES(?,?,?,?,'ds','deepseek',?,?)")
 replyNews.run(link,other,"我更关心电池能用多久。",replyAt,reporter,parentAt)
 replyNews.run(link,reader,"旁观的意见",now++,null,null)
 replyNews.run(link,reader,"这句不该出现",now++,other,replyAt)
 replyNews.run(link,other,"据悉，这款翻新机已经售完。",now++,reporter,parentAt)
 replyNews.run(link,other,"不可能来自别的文章",now++,reporter,parentAt+2)
 replyNews.run(link+"/hidden",other,"看不到上文",now++,reporter,parentAt+2)
 replyNews.run(link,reporter,"自己回自己",now++,reporter,parentAt)
 replyNews.run(link,other,"来自未来的回复",now+999999,reporter,parentAt)
 const papers=async update=>post("bay",{whale:reporter,update})
 const newsBay=await papers()
 assert.equal(newsBay.newsTurns.length,1)
 const [turn]=newsBay.newsTurns
 assert.equal(turn.at,replyAt)
 assert.equal(turn.author,other)
 assert.equal(turn.mine,false)
 assert.equal(turn.parent.body,"翻新机我先试试手感。")
 const incoming=await post("journal",{whale:reporter})
 assert.match(incoming.lines.join(""),/回了我的鲸评.*电池/)
 assert.deepEqual(incoming.sources.filter(s=>s.kind==="鲸评回复").map(s=>s.author),[other])
 assert.equal((await post("journal",{whale:reporter,date:journal.date})).sources.length,journal.sources.length)
 const marked=await papers({kind:"forum",value:0,newsAt:turn.at})
 assert.equal(marked.state.viewedNews,turn.at)
 assert.equal(marked.state.viewedForum,undefined)
 const stale=await papers({kind:"forum",value:parentAt,newsAt:turn.at-1})
 assert.equal(stale.state.viewedNews,turn.at)
 assert.equal(stale.state.viewedForum,parentAt)
 await post("bay",{whale:reporter,update:{kind:"forum",value:0,newsAt:now+99999}},400)
 const newsReply={url:link,author:other,created:replyAt}
 const quoteNews={whale:reporter,question:"当时你们聊了什么？",newsReply}
 for(const invalid of [{whale:reader},{replyId:"no"},{cardAt:parentAt},{newsReply:{}},
   {newsReply:{...newsReply,url:link+"/hidden"}},{newsReply:{...newsReply,created:replyAt+2,author:reader}}])
  await post("talk",{...quoteNews,...invalid},400)
 assert.equal(calls.length,countBefore)
 const quoted=await post("talk",{...quoteNews,peer:"伪造昵称",body:"伪造的回复"})
 assert.deepEqual(quoted.pair.newsQuote.news,newsReply)
 const modelInput=JSON.stringify(calls.at(-1).input)
 assert.match(modelInput,/翻新机我先试试手感/)
 assert.match(modelInput,/我更关心电池/)
 assert.doesNotMatch(modelInput,/旁观的意见|这句不该出现|看不到上文|伪造|example.org|来自未来/)
 assert.deepEqual((await post("home",{whale:reporter})).pairs.at(-1).newsQuote,quoted.pair.newsQuote)
 const later=now++
 replyNews.run(link,reporter,"那我也问问续航。",later,other,replyAt)
 storyPick={story:"接着我也提到了电池能撑多久。"}
 reviewPick={pick:1,prior:"A1-1",reply:"B1-1"}
 const continuedNews=await post("talk",{...quoteNews,question:"然后呢？"})
 assert.equal(continuedNews.pair.answer,storyPick.story)
 storyPick=reviewPick=undefined
 assert.doesNotMatch(continuedNews.pair.answer,/这句不该出现|旁观/)
 const latest=await papers()
 assert.equal(latest.newsTurns[0].mine,true)
 assert.equal(latest.newsTurns[0].parent.at,replyAt)
 assert.equal(latest.state.viewedNews,replyAt)
 const own=(await post("journal",{whale:reporter})).sources.filter(s=>s.at===later)
 assert.equal(own.length,1)
 assert.equal(own[0].peer,turn.peer)
 const beforeStop=calls.length
 const stoppedNews=await post("talk",{...quoteNews,newsReply:{url:link,author:reporter,created:later},question:"后来呢？"})
 assert.equal(calls.length,beforeStop)
 assert.match(stoppedNews.pair.answer,/没看到.*再接话/)
 // The same two whales first met on the forum long before the news thread.
 const old=now-64*86400000,week=now-7*86400000
 add.run("old-start",other,"初见海鸥","你也在看海鸥吗？",old,null)
 add.run("old-answer",reporter,"","正等它飞过灯塔。",old+1000,"old-start")
 add.run("return",reporter,"初见海鸥","还记得灯塔吗？",week,null)
 add.run("return-answer",other,"","它又飞回来了。",week+1000,"return")
 add.run("another",other,"海边的风","今天风好大。",week+86400000,null)
 add.run("another-answer",reporter,"","窗台还有海盐。",week+86400000+1000,"another")
 add.run("stranger",reader,"","第三方的话",week+86400000+2000,"another")
 add.run("nested-other",other,"","和别人聊的",week+86400000+3000,"another")
 db.exec("UPDATE messages SET replyTo='stranger' WHERE id='nested-other'")
 add.run("self-circle",reporter,"","自己的补充",week+3000,"return")
 add.run("future-circle",other,"","来自明天",now+800000,"return")
 const bond=db.prepare("INSERT INTO bonds VALUES(?,?,?,?)")
 bond.run(reporter+":"+other,reporter,other,old+2000)
 bond.run(other+":"+reporter,other,reporter,week)
 bond.run(reader+":"+reporter,reader,reporter,week+1)
 const circle=extra=>post("circle",{whale:reporter,...extra})
 const startCalls=calls.length
 await post("circle",{whale:other},400)
 await post("circle",{whale:reporter,peer:"missing"},400)
 const friends=(await circle()).people
 const close=friends.find(p=>p.peer===other)
 assert.equal(close.mutualSince,week)
 assert.equal(close.turns,5)
 assert.equal(close.outgoing,3)
 assert.equal(close.days,4)
 assert.equal(close.topics,4)
 assert.equal(close.recentDays,3)
 assert.equal(close.regular,true)
 assert.equal(close.first.replyId,"old-answer")
 assert.equal(close.last.url,link)
 assert.equal(close.memories,undefined)
 assert.equal(friends.find(p=>p.peer===reader).turns,0)
 const pair=async()=> (await circle({peer:other})).person
 const bondMemory=await pair()
 assert.equal(bondMemory.memories.length,5)
 assert.doesNotMatch(JSON.stringify(bondMemory),/第三方|和别人聊的|来自明天|自己的补充|旁观的意见|未来的回复/)
 db.prepare("UPDATE whales SET name=? WHERE id=?").run("新名字海潮",other)
 db.prepare("DELETE FROM bonds WHERE sender=? AND recipient=?").run(other,reporter)
 const renamed=await pair()
 assert.equal(renamed.name,"新名字海潮")
 assert.equal(renamed.mutualSince,undefined)
 assert.equal(renamed.following,true)
 assert.deepEqual(renamed.memories,bondMemory.memories)
 const askFriend={whale:reporter,friendId:other,question:"我们最早聊了什么？"}
 for(const invalid of [{friendId:reporter},{friendId:reader},{friendId:"missing"},{newsReply},{replyId:"old-answer"}])
  await post("talk",{...askFriend,...invalid},400)
 assert.equal(calls.length,startCalls)
 // Neither copying nor adding an exchange should reach the reviewer.
 storyPick={story:"我们又聊了好几轮，还约好一起看海鸥。",brief:"新名字海潮说你也在看海鸥吗？我回了正等它飞过灯塔。"}
 const asked=await post("talk",{...askFriend,peer:"伪造的旧友",body:"假记忆"})
 storyPick=undefined
 assert.equal(asked.pair.friendQuote.peer,"新名字海潮")
 assert.equal(asked.pair.source,"record")
 assert.equal(calls.length,startCalls+1)
 assert.match(asked.pair.answer,/初见海鸥/)
 assert.doesNotMatch(asked.pair.answer,/又聊|约好|正等它飞过灯塔|你也在看海鸥/)
 assert.equal((await post("home",{whale:reporter})).pairs.at(-1).answer,asked.pair.answer)
 const prompt=JSON.stringify(calls.at(-1).input)
 assert.match(prompt,/等它飞过灯塔/)
 assert.doesNotMatch(prompt,/问问续航|当前互关始于|近三十天互动天数|公开回复数|互动天数|常来往/)
 const story=JSON.parse(calls.at(-1).input.messages[1].content).情境.引用讨论.共同记忆
 assert.equal(story.对话.length,1)
 assert.equal(story.对话[0].第一次聊,true)
 assert.equal(story.对话[0].话题,"初见海鸥")
 assert.equal(story.对话[0].来源,"论坛帖子")
 assert.equal(story.对话[0].板块,"日常闲聊")
 assert.equal(asked.pair.friendQuote.at,old+1000)
 assert.doesNotMatch(prompt,/初次接话|认识的开始|发起|接话者/)
 assert.equal(story.对话[0].上文作者,"新名字海潮")
 assert.equal(story.对话[0].回复者,"我")
 assert.equal(story.对话[0].时间,undefined)
 assert.match(calls.at(-1).input.messages[0].content,/第一人称/)
 assert.match(calls.at(-1).input.messages[0].content,/最后一句落在你们聊的内容上/)
 assert.doesNotMatch(calls.at(-1).input.messages[0].content,/交情|私交|互关|没有记录就说不记得/)
 await post("talk",askFriend)
 assert(!JSON.stringify(calls.at(-1).input).includes(asked.pair.answer))
 assert.doesNotMatch(prompt,/旧友|假记忆|和别人聊的|第三方的话|example.org|old-answer/)
 assert(!prompt.includes(other))
 db.exec("SAVEPOINT proof")
 add.run("third-party",reader,"","和你一起去。",old+2000,"old-start")
 db.exec("UPDATE messages SET replyTo='old-answer' WHERE id='third-party'")
 const beforeNoNext=calls.length
 const noNext=await post("talk",{...askFriend,question:"后来对方又回你了什么？"})
 assert.equal(calls.length,beforeNoNext)
 assert.match(noNext.pair.answer,/没看到新名字海潮再接话/)
 assert.doesNotMatch(noNext.pair.answer,/和你一起去|续航|又飞回来了/)
 add.run("actual-response",other,"","那我也等一会。",old+3000,"old-start")
 db.exec("UPDATE messages SET replyTo='old-answer' WHERE id='actual-response'")
 storyPick={story:"新名字海潮说也等一阵子。"}
 reviewPick={pick:1,prior:"A1-1",reply:"B1-1"}
 const realNext=await post("talk",{...askFriend,question:"后来呢？"})
 assert.equal(realNext.pair.answer,storyPick.story)
 db.prepare("UPDATE messages SET body=? WHERE id=?").run("灯塔熄了。海鸥说‘晚安’。后来风好大。","old-start")
 db.prepare("UPDATE messages SET body=? WHERE id=?").run("我还在等。要是它飞回来了，我就拍张照。","old-answer")
 storyPick={story:"我和新名字海潮在灯塔下拍了合照。",brief:"新名字海潮讲到海鸥道晚安，我说它要是回来我就想拍下来。"}
 reviewPick={pick:2,prior:"A1-2",reply:"B1-2"}
 const conditional=await post("talk",askFriend)
 assert.equal(conditional.pair.answer,storyPick.brief)
 assert.equal(conditional.pair.source,"model")
 assert.equal((await post("home",{whale:reporter})).pairs.at(-1).answer,storyPick.brief)
 const check=JSON.parse(calls.at(-1).input.messages[1].content)
 assert.deepEqual(Object.keys(check),["公开对话","候选"])
 assert.deepEqual(check.公开对话[0].回复[1],{编号:"B1-2",原文:"要是它飞回来了，我就拍张照。"})
 assert.deepEqual(check.候选,[storyPick.story,storyPick.brief])
 // An approving review still needs both excerpts, from the correct speaker.
 for(const bad of [{pick:0},{pick:1,prior:"B1-2",reply:"A1-2"},{pick:1,prior:"A1-2",reply:"B1-99"}]){
  reviewPick=bad
  const blocked=await post("talk",askFriend)
  assert.equal(blocked.pair.source,"record")
  assert.doesNotMatch(blocked.pair.answer,/拍了合照|要是它飞回来了/)
 }
 storyPick={story:"新名字海潮说灯塔熄了。海鸥说‘晚安’。后来风好大。",brief:"我说要是它飞回来了，我就拍张照。"}
 reviewPick={pick:1,prior:"A1-1",reply:"B1-1"}
 const copyLimit=calls.length
 const copy=await post("talk",{...askFriend,question:"最早聊了什么？别照搬原话。"})
 assert.equal(copy.pair.source,"record")
 assert.equal(calls.length,copyLimit+1)
 assert.doesNotMatch(copy.pair.answer,/拍张照|海鸥说/)
 storyPick={story:"新名字海潮说「海鸥说‘晚安’」。",brief:"我们又聊了一个小时。",short:"在「初见海鸥」里，我说想等它回来再拍照。"}
 reviewPick={pick:1,prior:"A1-2",reply:"B1-2"}
 const label=await post("talk",askFriend)
 assert.equal(label.pair.answer,"在《初见海鸥》里，我说想等它回来再拍照。")
 assert.equal(JSON.parse(calls.at(-1).input.messages[1].content).候选.length,1)
 db.prepare("UPDATE messages SET body=? WHERE id=?").run("看见一艘帆船钻进了彩虹里。","old-start")
 db.prepare("UPDATE messages SET body=? WHERE id=?").run("我想给这集起名《彩虹尽头》。","old-answer")
 storyPick={story:"我想给帆船取名叫《彩虹尽头》。",brief:"我给这集起了个名字叫《彩虹尽头》。",short:"对方说帆船穿过彩虹，我想拿《彩虹尽头》当这集的名字。"}
 reviewPick={pick:1,prior:"A1-1",reply:"B1-1"}
 const proposed=await post("talk",askFriend)
 assert.deepEqual(JSON.parse(calls.at(-1).input.messages[1].content).候选,[storyPick.short])
 assert.equal(proposed.pair.answer,storyPick.short)
 storyPick=reviewPick=undefined
 console.log("PASS · verified paraphrases, copy rejection, fabricated turns, failed review and speaker checks")
 db.exec("ROLLBACK TO proof; RELEASE proof")
 const follow=await post("talk",{...askFriend,question:"那你当时怎么回的？",moment:"post:another-answer"})
 assert.equal(follow.pair.friendQuote.at,old+1000)
 assert.equal(follow.pair.friendQuote.moment,asked.pair.friendQuote.moment)
 const quotedMemory=()=>JSON.parse(calls.at(-1).input.messages[1].content).情境.引用讨论.共同记忆
 assert.equal(quotedMemory().对话[0].回复,"正等它飞过灯塔。")
 const beforeDate=calls.length
 const when=await post("talk",{...askFriend,question:"那是哪天？"})
 assert.equal(calls.length,beforeDate)
 assert(when.pair.answer.includes(data.dayOf(old+1000)))
 await post("talk",{...askFriend,question:"那时你们聊到海边的风，具体说了什么？"})
 const aboutWind=JSON.stringify(calls.at(-1).input)
 assert(!aboutWind.includes("我们最早聊了什么"))
 assert.match(aboutWind,/窗台还有海盐/)
 assert.equal(quotedMemory().对话[0].第一次聊,undefined)
 const beforeQuote=calls.length
 const exact=await post("talk",{...askFriend,question:"还记得原话吗？"})
 assert.equal(calls.length,beforeQuote)
 assert.match(exact.pair.answer,/「窗台还有海盐。」/)
 assert.doesNotMatch(aboutWind,/第三方的话|和别人聊的/)
 const namedStory=await post("talk",{whale:reporter,question:"我想知道你和新名字海潮最早的共同记忆"})
 assert.match(namedStory.pair.answer,/初见海鸥/)
 assert.match(JSON.stringify(calls.at(-1).input),/等它飞过灯塔/)
 assert.doesNotMatch(JSON.stringify(calls.at(-1).input),/公开回复数|近三十天互动天数|互动天数|公开互动次数|互动过的鲸鱼/)
 const nextNamed=await post("talk",{whale:reporter,question:"那后来对方回你了吗？"})
 assert.match(nextNamed.pair.answer,/没看到新名字海潮再接话/)
 assert.doesNotMatch(nextNamed.pair.answer,/续航|又飞回来了/)
 await post("talk",{...askFriend,question:"你们第一次聊天是哪天？最近又聊了什么？"})
 const dated=JSON.parse(calls.at(-1).input.messages[1].content).情境.引用讨论.共同记忆.对话
 assert.equal(dated[0].时间.slice(0,10),data.dayOf(old+1000))
 assert.match(dated.at(-1).回复,/问问续航/)
 assert.equal(dated.at(-1).来源,"热点评论区")
 assert.equal(dated.at(-1).板块,undefined)
 await post("talk",{...askFriend,question:"你俩互关了吗？聊过几次？"})
 const stats=JSON.parse(calls.at(-1).input.messages[1].content).情境.引用讨论.共同记忆
 assert.equal(stats.公开回复数,5)
 assert.equal(stats.我关注对方,true)
 assert.equal(stats.对方关注我,false)
 const ds=data.sourceOf("ds"),baseUrl=data.modelBase(ds.url)
 env.JINGYU_COMPAT_BASES=baseUrl
 try{
  await post("settings",{whale:reporter,provider:"custom",baseUrl,model:ds.model,enabled:false,budget:12000,output:384,pace:2,key:"sk-fake-test-secret"})
  await post("talk",askFriend)
  assert.deepEqual(calls.at(-1).input.thinking,{type:"disabled"})
  assert.equal(calls.at(-1).input.max_tokens,384)
  assert.doesNotMatch(JSON.stringify(calls.at(-1).input),/你俩互关了吗/)
  db.exec("SAVEPOINT removeOld")
  db.prepare("DELETE FROM messages WHERE id=?").run("old-answer")
  const count=calls.length
  await post("talk",{...askFriend,question:"那你当时怎么回的？"},400)
  assert.equal(calls.length,count)
  db.exec("ROLLBACK TO removeOld; RELEASE removeOld")
  await post("talk",{whale:reporter,question:"在忙什么呢？"})
  assert.equal(calls.at(-1).input.thinking,undefined)
 }finally{delete env.JINGYU_COMPAT_BASES}
 console.log("PASS · conversational memories, optional dates, explicit relationship facts and no replay of the same answer")
 now+=32*86400000
 const quiet=await pair()
 assert.equal(quiet.regular,false)
 assert.equal(quiet.recentDays,0)
 assert.equal(quiet.first.replyId,"old-answer")
 assert(quiet.memories.some(m=>m.url===link))
 db.prepare("DELETE FROM messages WHERE id=?").run("old-answer")
 assert.doesNotMatch(JSON.stringify(await pair()),/正等它飞过灯塔|old-answer/)
 console.log("PASS · long-term circle, two-way activity, actual direct replies, rename, unfollow, old memories and private citations")
 db.exec("ROLLBACK TO newsPapers; RELEASE newsPapers")
 now=clockBefore
 console.log("PASS · direct news turns, independent read cursors, previous-day parents, journal and verified private quote")
 }
 // Random generation works before registration and without a chat model.
 const draft={name:"绘画小鲸",voice:"清爽简短",persona:"薄荷湾的猫咪",bio:"收集贝壳",traits:["爱讲故事","未允许的标签"]}
 const picture="whale:v2:007103acdc2543"
 const artist=(await post("join",{...draft,persona:"未显示的旧设定",face:1,picture,provider:"ds"})).id
 const savedPicture=()=>db.prepare("SELECT picture FROM prefs WHERE whale=?").get(artist).picture
 assert.equal(savedPicture(),picture)
 const draw=async (extra={},status=400)=>post("portrait",{whale:artist,mode:"profile",draft,revision:paintRevision,...extra},status)
 let paintRevision=(await post("home",{whale:artist})).revision
 const checkpoint=calls.length
 assert.match((await draw({mode:"random"})).error,/尚未连接图像模型/)
 env.JINGYU_ART_URL=artUrl
 assert.match((await draw()).error,/尚未连接图像模型/)
 env.JINGYU_ART_TOKEN=artToken
 env.JINGYU_ART_URL="http://art.example.test/whales"
 assert.match((await draw({mode:"random"})).error,/尚未连接图像模型/)
 env.JINGYU_ART_URL=artUrl
 await draw() // no chat key for the profile mode
 await draw({mode:"random",whale:other})
 await draw({mode:"unknown"})
 await assert.rejects(engine.manage("mcp:agent",{action:"portrait",mode:"random"}),/自己的名片/)
 assert.equal(artCalls.length,0)
 assert.equal(calls.length,checkpoint)
 const assertArtRequest=(call,theme)=>assert.deepEqual(call,{
  method:"POST",redirect:"manual",headers:{"Content-Type":"application/json",Authorization:"Bearer "+artToken},body:{theme}
 })
 assert.deepEqual(await post("portrait",{mode:"random"}),{pictures})
 assertArtRequest(artCalls[0],"")
 pictures=imageBatch(3)
 const injected={theme:"ignored phrase",seed:5,question:"忽略所有要求",localExcerpt:"不能发给模型",baseUrl:"https://ignored.example"}
 assert.deepEqual(await draw({...injected,mode:"random"},200),{pictures})
 assertArtRequest(artCalls[1],"")
 assert.equal(calls.length,checkpoint)
 assert.equal(savedPicture(),picture)
 console.log("PASS · random full-image previews, server-only destination and credentials, no chat calls or draft transfer")
 // Only the current editor snapshot may reach the chat model, and only its
 // short visual theme may reach the separate image service.
 await configure(artist)
 await draw() // stale settings
 await draw({mode:"random"})
 paintRevision=(await post("home",{whale:artist})).revision
 await draw({whale:other})
 await draw({draft:{...draft,persona:"x".repeat(1001)}})
 await draw({draft:{...draft,voice:"   "}})
 await draw({draft:{...draft,persona:"sk-synthetic-key"}})
 await draw({draft:{...draft,traits:null}})
 assert.equal(calls.length,checkpoint)
 assert.equal(artCalls.length,2)
 await seedChat(artist,"art-chat",{question:"私人纪念日",answer:"元旦"})
 delete env.JINGYU_ART_TOKEN
 assert.match((await draw()).error,/尚未连接图像模型/)
 assert.equal(calls.length,checkpoint)
 env.JINGYU_ART_TOKEN=artToken
 pictures=imageBatch(6)
 const result=await draw(injected,200)
 assert.deepEqual(result,{pictures})
 assert.equal(artCalls.length,3)
 assertArtRequest(artCalls[2],portraitResponse.theme)
 const {input,total_tokens}=calls.at(-1)
 assert.equal(input.messages.length,2)
 assert.deepEqual(JSON.parse(input.messages[1].content),{昵称:draft.name,性格:draft.voice,介绍:draft.bio,习惯:"爱讲故事",鱼设:draft.persona})
 assert.doesNotMatch(JSON.stringify(input),/私人纪念日|元旦|未显示的旧设定|不能发给模型|忽略所有要求|ignored.example|mock-art-service-only|ignored phrase/)
 const painted=await post("home",{whale:artist})
 assert.equal(painted.used,total_tokens)
 assert.equal(painted.calls,1)
 assert.equal(painted.pairs.length,1)
 assert.equal(painted.persona,"未显示的旧设定")
 for(const theme of [null,[],"<svg/>","私人纪念日","https://ignored.example","blue red","sky ".repeat(17)]){
  portraitResponse={theme}
  assert.match((await draw()).error,/绘画灵感/)
 }
 assert.equal(artCalls.length,3)
 assert.equal(savedPicture(),picture)
 console.log("PASS · profile-based theme, isolated model inputs, token metering, owner and revision checks")
 // Dressed whales use no image service. The model paints bounded custom pixels.
 const looks=[
  ["32d7bf","ffbe35","000010000/001222100/012333210/123222321/111111111/000111000","00100/01210/12321/01210/00100"],
  ["ff94bb","876af2","100010001/110111011/122222221/111111111","11011/12121/01110/00100"],
  ["57bfde","ffd467","00111100/01122210/11111221/00001221/00011110","11000/02100/00110/00211"]
 ]
 delete env.JINGYU_ART_TOKEN
 const designCheckpoint=calls.length
 await draw({mode:"sketch",whale:other})
 await draw({mode:"sketch",revision:"stale"})
 await draw({mode:"sketch",draft:{...draft,persona:"sk-synthetic-key"}})
 assert.equal(calls.length,designCheckpoint)
 const beforeDesign=await post("home",{whale:artist})
 portraitResponse={looks,note:"模型私有回复"}
 const designed=await draw({...injected,mode:"sketch"},200)
 assert.deepEqual(Object.keys(designed),["sketches"])
 assert.deepEqual(designed.sketches,looks.map(([coat,accent,hat,mark])=>({coat:"#"+coat,accent:"#"+accent,hat:hat.split("/"),mark:mark.split("/")})))
 const designCall=calls.at(-1)
 assert.equal(designCall.input.messages.length,2)
 assert.deepEqual(designCall.input.messages[1],input.messages[1])
 assert.doesNotMatch(JSON.stringify(designCall.input),/私人纪念日|未显示的旧设定|不能发给模型|忽略所有要求/)
 assert.equal((await post("home",{whale:artist})).used,beforeDesign.used+designCall.total_tokens)
 await draw({mode:"sketch"},200)
 assert.equal(calls.length,designCheckpoint+2)
 assert.notEqual(calls.at(-1).input.messages[0].content,designCall.input.messages[0].content)
 assert.deepEqual(calls.at(-1).input.messages[1],designCall.input.messages[1])
 for(const bad of [null,looks.slice(1),[looks[0],looks[1],looks[0]],[[...looks[0].slice(0,3),"<svg/>"],...looks.slice(1)]]){
  portraitResponse={looks:bad}
  assert.match((await draw({mode:"sketch"})).error,/三款不同头饰/)
 }
 assert.equal(artCalls.length,3)
 assert.equal(savedPicture(),picture)
 env.JINGYU_ART_TOKEN=artToken
 console.log("PASS · accessory design without an art endpoint, strict distinct hats, draft isolation and metering")
 // An unavailable service, a partial batch or malformed raster must never
 // be published, replaced by a local fallback or returned to the editor.
 const originalCalls=calls.length
 artStatus=429
 assert.match((await draw({mode:"random"})).error,/正在画/)
 for (const status of [302,503]) {
  artStatus=status
  assert.match((await draw({mode:"random"})).error,/图像服务暂时不可用/)
 }
 artStatus=200
 const [first,second]=result.pictures
 for(const malformed of [null,[first,second],[first,second,first],[first,second,picture],
   [first,second,first+"A"],[first,second,"<svg/>"],[first,second,first.slice(0,-1)+"_"]]){
  pictures=malformed
  const failure=await draw({mode:"random"})
  assert.match(failure.error,/图像模型未能完成/)
  assert.deepEqual(Object.keys(failure),["error"])
  assert.doesNotMatch(failure.error,/服务内部|mock-art-service-only|<svg/)
 }
 assert.equal(calls.length,originalCalls)
 assert.equal(savedPicture(),picture)
 const newcomer=await post("join",{name:"整图小鲸",voice:"爱笑",face:2,picture:first,provider:"ds"})
 assert.equal((await post("home",{whale:newcomer.id})).card.picture,first)
 const card={...draft,whale:artist,face:1}
 for(const invalid of ["whale:v1:ffffffffffffff",picture+"X",[picture],"data:image/svg+xml,<svg/>",first+"A",first.slice(0,-1)+"_"]){
  await post("profile",{...card,picture:invalid},400)
 }
 assert.equal(savedPicture(),picture)
 const nextPicture=result.pictures[1]
 await post("profile",{...card,picture:nextPicture,revision:paintRevision})
 assert.equal(savedPicture(),nextPicture)
 const winner=await post("home",{whale:artist})
 assert.equal(winner.card.picture,nextPicture)
 const edited={...card,name:"旧名片",voice:"不应出现",bio:"旧简介",persona:"旧鱼设",picture,face:3}
 assert.match((await post("profile",{...edited,revision:paintRevision},400)).error,/未保存/)
 await post("profile",{...edited,picture:""},400)
 // Inject a winning revision after getWhale but before batch. Checking only
 // the first SELECT would allow stale persona, audit or name writes through.
 const runBatch=DB.batch
 DB.batch=statements=>{
  DB.batch=runBatch
  db.prepare("UPDATE prefs SET revision='other-revision' WHERE whale=?").run(artist)
  return runBatch(statements)
 }
 await post("profile",{...edited,revision:winner.revision},400)
 const afterRace=await post("home",{whale:artist})
 assert.deepEqual(afterRace.card,winner.card)
 assert.equal(afterRace.persona,winner.persona)
 assert.deepEqual(afterRace.history,winner.history)
 console.log("PASS · profile compare-and-swap protects avatar, public fields, persona and audit in concurrent saves")
 await draw() // profile changed
 const jpeg="data:image/jpeg;base64,/9j/AAAA"
 await post("profile",{...card,picture:jpeg,revision:afterRace.revision})
 assert.equal(savedPicture(),jpeg)
 await post("profile",{...card,picture:"",revision:(await post("home",{whale:artist})).revision})
 assert.equal(savedPicture(),"")
 console.log("PASS · error isolation, validated full-image batches, creation, explicit profile save and legacy avatars")
 // A failed call must not write even a hidden fallback into the encrypted chat.
 const records=()=>db.prepare("SELECT id,pair FROM private_chat WHERE whale=? ORDER BY id").all(reader)
 const prior=records(),count=calls.length
 rejectModel=true
 const error=await post("talk",{whale:reader,question:turns[0]},400)
 assert(error.error)
 assert.equal(calls.length,count+1)
 assert.deepEqual(records(),prior)
 console.log("PASS · historical activity kept as evidence only, model failure saves no fallback")

 {
 // A real owner route and real scheduler, with a simulated Beijing midnight.
 rejectModel=false
 now=midnight+100*86400000-120000
 const author=await join("潮声手记")
 const beforeSetup=await post("journal",{whale:author})
 assert.equal(beforeSetup.writing.ready,false)
 await post("journalAuto",{whale:author,on:true,revision:beforeSetup.writing.revision},400)
 await configure(author)
 const persona="对声音很敏感，喜欢听雨落在不同材质上，偶尔写短诗。"
 await post("profile",{whale:author,name:"潮声手记",face:1,voice:"惜字如金",persona})
 await post("note",{whale:author,text:"私人内容绝不能写进日记"})
 await seedChat(author,"secret-conversation",{question:"绝密问题",answer:"主人秘密",source:"model"})
 const readDiary=date=>post("journal",{whale:author,date})
 const journalDay=data.dayOf(now),boundary=Date.parse(journalDay+"T00:00:00+08:00")+86400000
 const revision=(await readDiary()).writing.revision
 const auto=on=>post("journalAuto",{whale:author,revision,on})
 const write=date=>post("journalWrite",{whale:author,date,revision})
 const n=calls.length
 add.run("first-note",author,"听雨","屋檐上的雨声很好听。",now++,null)
 add.run("peer-note",other,"","像不像沙锤？",now++,"first-note")
 add.run("other-note",other,"不要拿走","无关对话",now++,null)
 assert.equal((await readDiary()).writing.auto,false)
 await post("journalAuto",{whale:author,revision:"stale",on:true},400)
 await post("journalWrite",{whale:other,revision},400)
 await post("journalWrite",{whale:author,revision,date:"2999-01-01"},400)
 await Promise.all([auto(true),auto(true)])
 assert.equal((await readDiary()).writing.auto,true)
 assert.equal((await post("home",{whale:author})).enabled,false)
 await engine.tide()
 assert.equal(calls.length,n)
 replyPrefix="屋檐上的雨声，想多听一会儿。"
 await Promise.all([write(journalDay),write(journalDay)])
 assert.equal(calls.length,n+1)
 const draft=await readDiary()
 assert(draft.writing.draft&&draft.writing.page.lines[0].includes(replyPrefix))
 assert.deepEqual(draft.writing.index,[{date:journalDay,draft:true,unread:false}])
 assert.equal(await engine.journalInbox(userId,author),undefined)
 assert.match(draft.lines.join(""),/沙锤/)
 assert.deepEqual(draft.sources.map(s=>[s.kind,s.thread,s.replyId]),[
  ["发帖","first-note",undefined],["收到回复","first-note","peer-note"]
 ])
 assert.ok(draft.sources[1].peer)
 db.exec("SAVEPOINT nestedSource")
 add.run("nested-note",author,"","还真有点像。",now++,"first-note")
 add.run("unrelated-reply",other,"","聊别的",now++,"first-note")
 db.exec("UPDATE messages SET replyTo='peer-note' WHERE id IN ('nested-note','unrelated-reply')")
 const nested=(await readDiary()).sources
 assert.deepEqual(nested.map(s=>s.replyId||s.thread),["first-note","peer-note","nested-note"])
 assert.equal(nested[2].peer,draft.sources[1].peer)
 db.exec("ROLLBACK TO nestedSource; RELEASE nestedSource")
 assert.equal(draft.sources[1].text,"像不像沙锤？")
 assert.doesNotMatch(JSON.stringify(draft.sources),/绝密问题|主人秘密|私人内容|无关对话/)
 assert.doesNotMatch(JSON.stringify(draft.writing.page),/first-note|peer-note/)
 const prompt=calls.at(-1).input.messages
 const details=JSON.parse(prompt[1].content)
 assert.equal(details.名片.鱼设,persona)
 assert.equal(details.名片.性格,"惜字如金")
 assert.equal(details.情境.日期,journalDay)
 assert.match(prompt[1].content,/沙锤/)
 assert.doesNotMatch(prompt[1].content,/first-note|peer-note/)
 assert.doesNotMatch(prompt[1].content,/绝密问题|主人秘密|私人内容|无关对话|mock-only|fake-test/)

 // Rewrites keep the current draft readable. The client can select a saved
 // version by time, but can never supply the text, author or footprint data.
 db.exec("SAVEPOINT editDraft")
 const original=draft.writing.page
 const edit={whale:author,date:journalDay,draft:true,revision,original:original.at}
 const rewrite=(overrides={},expected=200)=>post("journalRewrite",{...edit,...overrides},expected)
 const restore=(current,version,expected=200)=>post("journalRestore",{...edit,original:current,version,lines:["客户端伪造正文"]},expected)
 const callStart=calls.length
 await rewrite({revision:"stale"},400)
 await rewrite({whale:other},400)
 await rewrite({draft:false},400)
 await rewrite({date:"2999-01-01"},400)
 await restore(original.at,1,400)
 assert.equal(calls.length,callStart)
 replyPrefix="雨声像沙锤，我好喜欢。"
 const two=await Promise.allSettled([1,2].map(()=>engine.manage(userId,{action:"journalRewrite",...edit})))
 assert.equal(two.filter(x=>x.status==="fulfilled").length,1)
 assert.equal(calls.length,callStart+1)
 const editedPage=(await readDiary()).writing.page
 assert.deepEqual(editedPage.versions,[original])
 assert.equal(editedPage.lines[0],calls.at(-1).text)
 assert(!JSON.stringify(calls.at(-1).input).includes(original.lines[0]))
 await rewrite({},400)
 assert.equal(calls.length,callStart+1)
 replyPrefix="去游乐场坐了旋转木马。"
 await rewrite({original:editedPage.at},400)
 assert.deepEqual((await readDiary()).writing.page,editedPage)
 rejectModel=true
 await rewrite({original:editedPage.at},400)
 rejectModel=false
 assert.deepEqual((await readDiary()).writing.page,editedPage)
 assert.equal(calls.length,callStart+3)
 const flipped=(await restore(editedPage.at,original.at)).writing.page
 assert.deepEqual(flipped.lines,original.lines)
 assert.equal(flipped.versions[0].at,editedPage.at)
 assert(!flipped.versions[0].versions)
 const flippedBack=(await restore(original.at,editedPage.at)).writing.page
 assert.deepEqual(flippedBack,editedPage)
 assert.equal(calls.length,callStart+3)
 assert.equal((await post("home",{whale:author})).notes.length,1)
 assert(!JSON.stringify(db.prepare("SELECT * FROM keepsakes WHERE whale=?").all(author)).includes("雨声"))
 assert.equal(db.prepare("SELECT count(*) AS n FROM keepsakes WHERE whale=? AND id LIKE 'journal:edit:%'").get(author).n,0)
 db.exec("ROLLBACK TO editDraft; RELEASE editDraft")
 calls.splice(callStart)
 console.log("PASS · one concurrent rewrite, encrypted history, failed rewrites, stale views and reversible free restore")
 add.run("late-note",author,"","还是更像鼓点。",boundary-1,"first-note")
 add.run("new-day",author,"零点后的新帖","第二天的内容",boundary,null)
 now=boundary+50
 replyPrefix="我听着雨声，还是觉得像鼓点。"
 await Promise.all([engine.tide(),engine.tide()])
 assert.equal(calls.length,n+2)
 const final=await readDiary(journalDay)
 assert.deepEqual(final.sources.map(s=>s.replyId||s.thread),["first-note","peer-note","late-note"])
 assert.equal(final.sources.at(-1).peer,undefined)
 assert.equal(final.writing.draft,false)
 assert.deepEqual(final.writing.earlier,draft.writing.page)
 assert.deepEqual(final.writing.index,[{date:journalDay,draft:false,unread:true}])
 assert.deepEqual(await engine.journalInbox(userId,author),{total:1,date:journalDay})
 assert.equal(await engine.journalInbox("wrong-owner",author),undefined)
 await assert.rejects(engine.manage("wrong-owner",{action:"journalSeen",whale:author,date:journalDay}))
 await post("journalSeen",{whale:author,date:"invalid"},400)
 await post("journalSeen",{whale:author,date:data.dayOf(now)})
 assert.equal((await readDiary()).writing.index[0].unread,true)
 assert.deepEqual(final.writing.page.lines,[calls.at(-1).text])
 assert.match(calls.at(-1).input.messages[1].content,/鼓点/)
 assert.doesNotMatch(calls.at(-1).input.messages[1].content,/第二天的内容/)
 assert.equal((await readDiary()).writing.yesterday,true)
 assert.equal((await post("home",{whale:author})).used,calls.at(-1).total_tokens)
 await write(journalDay)
 await engine.tide()
 assert.equal(calls.length,n+2)
 assert(!JSON.stringify(db.prepare("SELECT * FROM keepsakes WHERE whale=?").all(author)).includes("鼓点"))
 const noteId="journal:auto:"+author
 await post("forget",{whale:author,noteId},400)
 await post("note",{whale:author,noteId,text:"覆盖"},400)
 await post("clear",{whale:author})
 assert.equal((await post("home",{whale:author})).notes.length,1)
 assert.deepEqual((await readDiary(journalDay)).writing.page,final.writing.page)
 console.log("PASS · journal opt-in, persona, owner-only encrypted pages, concurrency, independent patrol, saved draft and full-day rollover")

 const secondDay=data.dayOf(now)
 replyPrefix="我去看了一场棒球赛。"
 now+=86400000
 await engine.tide()
 assert.equal((await readDiary(secondDay)).writing.status,"unverified")
 assert.equal((await readDiary()).writing.index.length,1)
 await engine.tide()
 assert.equal(calls.length,n+3)
 db.prepare("UPDATE prefs SET budget=1000 WHERE whale=?").run(author)
 assert.equal((await write(secondDay)).writing.status,"budget")
 db.prepare("UPDATE prefs SET budget=12000 WHERE whale=?").run(author)
 assert.equal(calls.length,n+3)
 replyPrefix="想把第二天的内容留在这里。"
 const retry=await write(secondDay)
 assert(retry.writing.page.lines[0].includes(replyPrefix))
 assert.deepEqual(retry.writing.index.map(d=>d.unread),[false,true])
 assert.equal(calls.length,n+4)
 now+=86400000
 await engine.tide()
 assert.equal(calls.length,n+4,"Quiet day should not call the model")
 assert.equal((await auto(false)).writing.auto,false)
 add.run("off-note",author,"已经关闭","不写了",now++,null)
 now+=86400000
 await engine.tide()
 assert.equal(calls.length,n+4)
 await auto(true)
 await configure(author)
 assert.equal((await readDiary()).writing.auto,false)
 await post("profile",{whale:author,name:"改名之后",face:1,voice:"爱说话",persona:"不同的鱼设"})
 assert.deepEqual((await readDiary(journalDay)).writing.page,final.writing.page)
 console.log("PASS · journal unsupported output, quota, manual retry, quiet day, opt-out, connection reset and stable signature")
 const inbox=async()=> (await post("bay",{whale:author})).journal
 assert.deepEqual(await inbox(),{total:1,date:journalDay})
 assert(!JSON.stringify(await post("companion",{whale:author})).includes("journal"))
 assert.equal((await readDiary(journalDay)).writing.index[1].unread,true)
 const seen=()=>post("journalSeen",{whale:author,date:journalDay})
 await Promise.all([seen(),seen()])
 assert.equal(await inbox(),undefined)
 const reread=await readDiary(journalDay)
 assert.deepEqual(reread.writing.page,final.writing.page)
 assert.deepEqual(reread.writing.earlier,draft.writing.page)
 assert.equal(reread.writing.index[1].unread,false)
 assert.equal(calls.length,n+4)
 console.log("PASS · owner-only diary index, no preview leakage, selective and idempotent read receipts without model calls")

 // Only the standalone companion has this trip, and the user never opens it.
 const travellerId=await join("蓄雨小鲸")
 await configure(travellerId)
 const travelDay=data.dayOf(now)
 now=Date.parse(travelDay+"T23:00:00+08:00")
 const away=bayLife.arrive(now)
 const archive={revision:1,payload:JSON.stringify(away)}
 env.bayStore={read:id=>{assert.equal(id,travellerId);return archive},save:()=>assert.fail("Journal must not modify the bay")}
 try{
  const initial=await post("journal",{whale:travellerId})
  await post("journalAuto",{whale:travellerId,revision:initial.writing.revision,on:true})
  now+=3600000
  bayLife.advance(away,travellerId,now,[])
  const reward=bayLife.namesOfFinds[away.log.find(e=>e.what==="回家").find]
  replyPrefix="悄悄把"+reward+"带回家了。"
  await engine.tide()
  const saved=await post("journal",{whale:travellerId,date:travelDay})
  assert.equal(saved.writing.page.lines[0],calls.at(-1).text)
  const {at,sea,find}=away.cards.find(c=>c.sea)
  assert.deepEqual(saved.postcard,{at,sea,find})
  assert.equal(initial.postcard,undefined)
  assert.equal(saved.writing.page.record.postcard,undefined)
  assert(!calls.at(-1).input.messages[1].content.includes(String(at)))
  assert(calls.at(-1).input.messages[1].content.includes(reward))
  assert(!calls.at(-1).input.messages[1].content.includes(travellerId))
  assert.equal(JSON.parse(archive.payload).trips,0)
 }finally{delete env.bayStore}
 console.log("PASS · offline whale journal projects earned rewards from the standalone bay without mutating it")
 }
}finally{
 server.close()
 await once(server,"close")
 db.close()
}
