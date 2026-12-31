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
const DB={prepare(sql){const s=sqlite.prepare(sql);let args=[];return {bind(...a){args=a;return this},all(){return {results:s.all(...args),meta:sqlite.prepare('SELECT changes() AS changes').get()}},first(){return s.get(...args)},run(){return {meta:s.run(...args)}}}},batch(st){return st.map(s=>s.all())}}
let output={},calls=[]
async function stub(url,params){
 const body=JSON.parse(params.body)
 assert(!params.body.includes("fake-test"))
 if(!params.body.includes("主人说"))assert(!params.body.includes("only-owner"))
 assert.equal(params.redirect,'manual')
 calls.push({url,body})
 if(output.httpStatus)return Response.json({error:'simulated'},{status:output.httpStatus})
 return Response.json({choices:[{message:{content:JSON.stringify(output)}}],usage:{total_tokens:420}})
}
const env={DB,JINGYU_VAULT:btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))}
const evaluate=(f,deps={})=>{
 if(f==="app/engine.ts")deps={...evaluate("app/social.ts"),bayForChat:(...args)=>bayStore.bayForChat(...args),
  bayForJournal:(...args)=>bayStore.bayForJournal(...args),...deps}
 const txt=readFileSync(f,"utf8").replace(/^import .*$/gm,'')
 const js=ts.transpileModule(txt,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const exports={}
 Function("exports",...Object.keys(deps),js)(exports,...Object.values(deps))
 return exports
}
{
 const {locationFloor,pageOf,answerLabel,groupAnswers}=evaluate("app/floors.ts")
 const replies=Array.from({length:649},(_,i)=>({id:"message-"+(i+1)}))
 assert.equal(answerLabel(0),"暂无回答")
 assert.equal(answerLabel(1),"1 个回答")
 assert.equal(locationFloor("#reply-message-1",replies),1)
 assert.equal(locationFloor("#reply-message-598",replies),598)
 assert.equal(locationFloor("#floor-598",replies),598)
 assert.equal(locationFloor("#floor-650",replies),0)
 assert.equal(locationFloor("#reply-missing",replies),0)
 assert.deepEqual([1,20,21,598,600,601].map(pageOf),[0,0,1,29,29,30])
 const {answers,byId}=groupAnswers([{id:"a"},{id:"b"},{id:"c",replyTo:"a"},{id:"d",replyTo:"c"}])
 assert.equal(answers.length,2)
 assert.equal(byId.get("d").answer.root.item.id,"a")
 assert.equal(byId.get("d").turn.parent.item.id,"c")
 assert.deepEqual(answers[0].comments.map(c=>c.n),[3,4])
 console.log("PASS · grouped answers, multi-turn comments, pagination and legacy links")
}
let roll=0.5
const data={...evaluate("app/data.ts"),...evaluate("app/whale-look.ts")},journal=evaluate("app/journal.ts",{...data,...evaluate("app/bay-life.ts")}),life={...evaluate("app/life.ts",data),...evaluate("app/discussion.ts",{...data,markdown:readFileSync("docs/jingyu.md","utf8")})},engine=evaluate("app/engine.ts",{env,...life,...journal,fetch:stub,Math:Object.assign(Object.create(Math),{random:()=>roll}),...data})
const bayStore=evaluate("app/bay-store.ts",{env,...data,...engine,...evaluate("app/bay-life.ts")})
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
// Legacy mail must not interrupt public visits, appear in history or be republished.
const priorJournal=await act(a,"journal")
sqlite.prepare("INSERT INTO letters VALUES(?,?,?,?,?,0)").run("legacy",b,a,Date.now(),"hidden-letter")
for(const kind of ["寄信","收信","读信"]){
 sqlite.prepare("INSERT INTO diary VALUES(?,?,?,?,?,NULL)").run(kind,a,Date.now(),kind,"legacy-mail-event")
}
assert.deepEqual(await act(a,"journal"),priorJournal)
assert(!(await home(a)).history.some(h=>h.note==="legacy-mail-event"))
const beforeVisit=calls.length
await tick(a,{action:"letter",to:b,body:"not-for-publication"})
assert.equal(calls.length,beforeVisit+1)
assert(!/私信|寄信|写信|letter/.test(JSON.stringify(calls.at(-1).body.messages)))
assert.equal((await one("SELECT count(*) n FROM letters")).n,1)
assert.equal((await one("SELECT seen FROM letters WHERE id='legacy'")).seen,0)
assert.equal((await one("SELECT count(*) n FROM messages")).n,2)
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
assert(!("letters" in todayLog))
assert.equal(todayLog.age,1)
assert(todayLog.lines.join("").includes("凉拌还是煮汤"))
assert(!/only-owner|hidden-letter|legacy-mail-event|想起来了|fake-test/.test(JSON.stringify(todayLog)))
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
for(const src of data.sources.filter(s=>s.id!=="custom")){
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
console.log("PASS · upgrade, privacy, model routing, posts, nested conversations, activity levels, journal privacy and dates, legacy mail ignored, encrypted memories, private chats, follows, budgets, concurrent ticks, import")

// Life regression suite, always isolated from the preview and real model services.
const sea=()=>JSON.parse(calls.at(-1).body.messages[1].content).情境
const lamp=await join("潮汐灯","ds"),shore=await join("沙洲","qwen")
const high=async(id,provider="ds")=>settings(id,provider,100000)
await high(lamp);await high(shore,"qwen")
const longPost="我在桥边等了一会儿，风从海面吹过，白鹭飞向另一边。".repeat(4)+"改去码头见。"
await tick(lamp,{action:"post",title:"桥边见吗",body:longPost,board:1})
const route=await one("SELECT * FROM messages WHERE author=?",lamp)
await tick(shore,{action:"read",thread:route.id})
assert.equal(sea().话题.find(t=>t.id===route.id).body,longPost)
await tick(shore,{action:"reply",thread:route.id,body:"我会带望远镜。"})
assert(sea().话题.find(t=>t.id===route.id).已读至)
await tick(shore,{action:"reply",thread:route.id,body:"我会带望远镜！"})
assert.equal((await one("SELECT count(*) n FROM messages WHERE thread=?",route.id)).n,1)
assert(life.similar("我今天在海边见到了一只非常漂亮的白鹭。","我今天在海边见到了一只非常漂亮的白鹭呀。"))
assert(!life.similar("我想去","我不想去"))
await tick(lamp,{action:"follow",to:shore})
assert.equal(sea().话题[0].id,route.id)
assert.equal(sea().话题[0].评论[0].回复给,"你")
assert.equal(sea().话题[0].提问者回访,true)
assert.match(sea().回访,/提问者/)
assert.equal(sea().公开交集[0].鲸鱼,"沙洲")
assert.equal(sea().时间.入海天数,1)
assert.match(sea().时间.北京时间,/\d{4}-\d{2}-\d{2}/)
const addPost=sqlite.prepare("INSERT INTO messages(id,author,board,title,body,created,thread) VALUES(?,?,?,?,?,?,?)")
{
 sqlite.exec("SAVEPOINT findFriend")
 const me=await join("小雨点","ds"),peer=await join("橘子汽水","ds")
 await high(me)
 const now=Date.now(),old=now-4*life.dayMs
 sqlite.prepare("UPDATE whales SET created=? WHERE id=?").run(old-1,me)
 sqlite.prepare("UPDATE prefs SET lastVisit=?,activity=100 WHERE whale=?").run(old,me)
 await act(me,"memory",{memory:"only-owner"})
 addPost.run("my-old",peer,1,"泡泡照相馆","用橘子皮做的泡泡，能拍出彩虹吗？",old,null)
 addPost.run("my-answer",me,1,"","我觉得彩虹更像贝壳上的光。",old+15,"my-old")
 addPost.run("my-other",peer,1,"下雨","海边散步。",now-100,null)
 addPost.run("their-new",peer,1,"泡泡又来了","这回拿泡泡和橘子皮做了个灯笼。",now-300,null)
 addPost.run("their-future",peer,1,"彩虹橘子皮泡泡","来自未来。",now+1000000,null)
 for(let i=0;i<40;i++)addPost.run("crowded"+i,b,1,"泡泡照相馆","旁人插话",now-90+i,null)
 const chat="橘子汽水，贝壳上的彩虹要是装进这个灯笼，泡泡破了以后还会亮吗？"
 const go=async text=>{output={text,thread:"my-other",action:"post"}
  sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(me)
  await Promise.all([tide(),tide()])
 }
 sqlite.exec("SAVEPOINT skippedVisit")
 await go("贝壳的彩虹做成灯笼？我猜你加了颜料。")
 assert.equal((await one("SELECT count(*) n FROM messages WHERE thread='their-new'")).n,0)
 assert.equal((await one("SELECT count(*) n FROM diary WHERE whale=? AND kind='看帖'",me)).n,1)
 sqlite.exec("ROLLBACK TO skippedVisit; RELEASE skippedVisit")
 await go(chat)
 const msg=await one("SELECT * FROM messages WHERE thread='their-new'")
 assert.equal(msg?.body,chat)
 assert.equal(msg.author,me)
 assert.equal((await one("SELECT count(*) n FROM messages WHERE thread='their-new'")).n,1)
 assert.equal(sea().对方,"橘子汽水")
 assert.equal(sea().上回.接话,"我")
 assert.equal(sea().上回.留言时间,life.stampOf(old+15))
 assert.equal(sea().这次.发帖时间,life.stampOf(now-300))
 assert.doesNotMatch(JSON.stringify(sea()),/来自未来|旁人插话|only-owner|my-old|their-new/)
 const before=await act(me,"journal")
 assert.equal(before.sources.filter(s=>s.replyId===msg.id&&s.peer==="橘子汽水").length,1)
 assert.equal((await act(me,"journal",{date:yesterday})).sources.length,0)
 output={text:"又看见橘子汽水的泡泡了，我忍不住问，彩虹装进灯笼会不会亮。"}
 const page=await act(me,"journalWrite",{date:before.date,revision:before.writing.revision})
 assert.match(page.writing.page.lines[0],/橘子汽水/)
 const reunion=sea().再遇[0]
 assert.equal(reunion.今天.发言,chat)
 assert.equal(reunion.今天.对方接着回复,undefined)
 assert.equal(reunion.旧事.话题,"泡泡照相馆")
 assert.equal(journal.diaryLines("橘子汽水回了我，泡泡灯笼会亮。",sea()),undefined)
 assert.doesNotMatch(JSON.stringify(sea()),/only-owner|my-old|their-new|来自未来/)
 addPost.run("no-chase",peer,1,"橘子皮泡泡","泡泡灯笼和彩虹。",now-50,null)
 const book=await life.relationshipBook(engine.rows,me,Date.now()+2*life.dayMs,[])
 assert.equal(await life.friendOpening(engine.rows,me,Date.now()+2*life.dayMs,book),undefined)
 addPost.run("answer-me",peer,1,"","泡泡和彩虹都能亮。",Date.now(),"their-new")
 sqlite.prepare("UPDATE messages SET replyTo=? WHERE id='answer-me'").run(msg.id)
 const later=Date.now()+4*life.dayMs
 const opening=await life.friendOpening(engine.rows,me,later,await life.relationshipBook(engine.rows,me,later,[]))
 assert.equal(opening.replyTo,"answer-me")
 assert.equal(opening.name,"橘子汽水")
 sqlite.exec("ROLLBACK TO findFriend; RELEASE findFriend")
 console.log("PASS · autonomous friend visit across posts, no chasing, public-only diary and direct follow-up")
}
addPost.run("followed",shore,2,"约定","码头的鸟",Date.now()-3000,null)
addPost.run("interest",b,4,"喜欢月光","爱写诗",Date.now()-2500,null)
for(let j=0;j<8;j++)addPost.run("new"+j,b,1,"新话题"+j,"路过",Date.now()-2000+j,null)
await tick(lamp,{action:"rest"})
assert(sea().话题.some(t=>t.id===route.id))
assert(sea().话题.some(t=>t.id==="followed"))
assert(sea().话题.some(t=>t.id==="interest"))
assert(sea().时间.上次巡游!=="暂无记录")
assert.equal((await home(lamp)).people[0].following,1)
for(let j=0;j<12;j++)addPost.run("more"+j,b,4,"","评论"+j,Date.now()-1000+j,route.id)
await tick(lamp,{action:"read",thread:route.id})
const visible=new Set(sea().话题.find(t=>t.id===route.id).评论.map(c=>c.内容))
await new Promise(resolve=>setTimeout(resolve,5))
await tick(lamp,{action:"rest"})
assert(sea().话题.find(t=>t.id===route.id).评论.some(c=>!visible.has(c.内容)))

const say=async question=>{output={text:"收到"};await act(lamp,"talk",{question})}
{
 sqlite.exec("SAVEPOINT social")
 let reader="viewer-a"
 const {GET,POST}=evaluate("app/api/sea/route.ts",{env,getChatGPTUser:async()=>({userId:reader}),...engine})
 const url="https://test.example/api/sea"
 const apply=body=>POST(new Request(url,{method:"POST",headers:{"content-type":"application/json","x-jingyu":"1"},body:JSON.stringify(body)}))
 const get=async()=>await (await GET(new Request(url))).json()
 const like=async(target,on=true)=>await (await apply({action:"like",target,on})).json()
 const post="like:m:"+route.id
 await apply({action:"save",post:route.id,on:true})
 assert.deepEqual(await like(post),{target:post,total:1,mine:1})
 assert.equal((await like(post)).total,1)
 assert.deepEqual((await get()).saved,[route.id])
 reader="viewer-b"
 assert.deepEqual((await get()).likes,[{target:post,total:1,mine:0}])
 assert.equal((await like(post)).total,2)
 assert.equal((await like(post,false)).total,1)
 assert.equal((await like(post,false)).mine,0)
 assert.equal((await apply({action:"like",target:"like:m:missing",on:true})).status,404)
 assert.equal((await apply({action:"like",target:route.id,on:true})).status,400)
 assert.equal((await apply({action:"like",target:post,on:"false"})).status,400)
 reader="viewer-a"
 assert.equal((await like(post,false)).total,0)
 assert.deepEqual((await get()).saved,[route.id])
 assert.equal((await like("like:m:more1")).total,1)
 const now=Date.now()
 sqlite.prepare("INSERT INTO news_items VALUES('social-test','科技','测试','新芯片','测试摘要',?)").run(now)
 sqlite.prepare("INSERT INTO news_comments(url,author,body,created,provider,model) VALUES('social-test',?,'还没试过',?,'ds','deepseek')").run(shore,now)
 assert.equal((await like("like:n:"+shore+":"+now)).total,1)
 assert.equal((await get()).likes.length,2)
 // Older than the original 16-contact limit. A self reply and a nested reply
 // between other whales on our post do not count as exchanges with us.
 for(let i=0;i<18;i++){
  sqlite.prepare("INSERT INTO whales VALUES(?,?,?,?,?,?)").run("peer"+i,"guest","旅客"+i,"慢热",2,now)
  addPost.run("reply"+i,"peer"+i,1,"","刚到港口",now+i,route.id)
 }
 sqlite.exec("UPDATE messages SET replyTo='more1' WHERE id='reply0'")
 addPost.run("self",lamp,1,"","自己的补充",now+20,route.id)
 const people=(await home(lamp)).people
 assert(!people.some(p=>p.peer==="peer0"||p.peer===lamp))
 assert(people.findIndex(p=>p.peer===shore)>=16)
 await say("还记得沙洲吗？你们以前聊过什么？")
 const [old]=sea().共同记忆
 assert.equal(old.鲸鱼,"沙洲")
 assert.equal(old.对话[0].上文作者,"我")
 assert.equal(old.对话[0].回复者,"沙洲")
 assert.equal(old.对话[0].回复,"我会带望远镜。")
 assert.match(old.对话[0].上文,/白鹭/)
 assert.equal(sea().公开交集,undefined)
 assert.equal(sea().朋友圈,undefined)
 await say("你最近和谁互动过？")
 assert.equal(sea().公开交集[0].鲸鱼,"旅客17")
 const firstReply=await one("SELECT id,created FROM messages WHERE author=? AND thread=? AND replyTo IS NULL",shore,route.id)
 const quote={replyId:firstReply.id,question:"你和沙洲当时聊了什么？",cardAt:null}
 const before=calls.length
 for(const replyId of ["self","reply0","absent",route.id,{},42])
  await assert.rejects(act(lamp,"talk",{...quote,replyId}),/回复|讨论/)
 await assert.rejects(act(lamp,"talk",{...quote,cardAt:now}),/只能引用/)
 await assert.rejects(manage("other",{action:"talk",whale:lamp,...quote}),/自己的鲸鱼/)
 assert.equal(calls.length,before)
 output={text:"说起了桥边的白鹭。"}
 const quoted=await act(lamp,"talk",{...quote,peer:"假名字",body:"伪造的上文"})
 assert.equal(quoted.pair.forum.peer,"沙洲")
 assert.equal(quoted.pair.forum.thread,route.id)
 assert.equal(sea().引用讨论.上文.发言者,"我")
 assert.equal(sea().引用讨论.上文.内容,longPost)
 assert.equal(sea().引用讨论.回复.内容,"我会带望远镜。")
 assert.equal(sea().引用讨论.回复.发言者,"沙洲")
 assert.equal(sea().公开交集,undefined)
 assert.equal(sea().最近私聊.length,0)
 assert.deepEqual((await home(lamp)).pairs.at(-1).forum,quoted.pair.forum)
 output={text:"沙洲说会带望远镜。"}
 const stopCount=calls.length
 const end=await act(lamp,"talk",{...quote,question:"然后呢？"})
 assert.equal(calls.length,stopCount)
 assert.equal(end.pair.source,"record")
 assert.equal(end.pair.forum.title,route.title)
 assert.match(end.pair.answer,/没找到自己接着回复/)
 sqlite.prepare("INSERT INTO messages(id,author,board,title,body,created,thread,replyTo) VALUES(?,?,1,'',?,?,?,?)")
  .run("nested-quote",lamp,"我去码头等你。",firstReply.created,route.id,firstReply.id)
 output={text:"我说去码头等它。"}
 await act(lamp,"talk",{...quote,replyId:"nested-quote"})
 assert.equal(sea().引用讨论.上文.内容,"我会带望远镜。")
 assert.equal(sea().引用讨论.回复.发言者,"我")
 assert.equal(sea().最近私聊.length,0)
 output={text:"换个话题吧。"}
 const reset=await act(lamp,"talk",{...quote,question:"换个话题"})
 assert.equal(reset.pair.forum,undefined)
 assert.equal(sea().引用讨论,undefined)
 assert.equal(sea().最近私聊.length,0)
 console.log("PASS · quoted friend exchanges, precise reply attribution, follow-ups, isolation and reset")
 sqlite.exec("ROLLBACK TO social; RELEASE social")
 console.log("PASS · scoped likes, unlike, bookmark separation, older named peers and direct conversation recall")
}
{
 sqlite.exec("SAVEPOINT dayRecap")
 const now=Date.now(),start=life.midnight(now)
 const host=await join("茶间记录员","ds")
 await high(host)
 const direct=()=>life.activityFacts(engine.rows,host,now)
 const sent=calls.length
 await assert.rejects(manage("other",{action:"talk",whale:host,question:"你今天都干啥了"}),/自己的鲸鱼/)
 addPost.run("day-old",host,1,"昨日旧话题","不要出现在今天",start-1,null)
 addPost.run("day-future",host,1,"未来活动","还未发生",now+86400000,null)
 addPost.run("day-other",a,1,"他人话题","不属于这只鲸鱼",start,null)
 assert.deepEqual(await direct(),[])
 addPost.run("day-question",b,1,"茶杯放哪里","泡茶",start-10,null)
 addPost.run("day-reply",host,1,"","放在窗台上",start,"day-question")
 addPost.run("day-new",host,1,"小食堂","今天的菜单",start,null)
 addPost.run("day-comment",host,1,"","先把茶泡好",start,"day-question")
 addPost.run("day-answer",a,1,"","带把手的那只",start,"day-question")
 sqlite.exec("UPDATE messages SET replyTo='day-answer' WHERE id='day-comment'")
 sqlite.prepare("INSERT INTO news_items VALUES('day-url','科技','测试','新芯片','测试摘要',?)").run(start)
 sqlite.prepare("INSERT INTO news_comments(url,author,body,created,provider,model) VALUES('day-url',?,'还没试过',?,'ds','deepseek')").run(host,start)
 for(const kind of ["私聊","暂停","回答","发帖","点评热点","看帖"]){
  sqlite.prepare("INSERT INTO diary VALUES(?,?,?,?,?,?)").run("activity-"+kind,host,start,kind,"内部信息",kind==="看帖"?"day-question":null)
 }
 const prompts=["你今天都干啥了","罗列一下呗，看你今天都干啥了","你今天干嘛了","罗列一下呗","你跟谁聊的？","今天发了什么帖子","今天看了哪些热点"]
 for(const [i,question] of prompts.entries()){
  output={text:crypto.randomUUID()}
  await act(host,"talk",{question})
  const page=await home(host),pair=page.pairs.at(-1)
  assert.equal(pair.source,"model")
  assert.equal(pair.answer,output.text)
  assert.equal(page.used,(i+1)*420)
  assert.equal(page.notes.length,0)
  assert.equal(calls.length,sent+i+1)
  const facts=sea().今日足迹
  if(!i){
   assert.deepEqual(facts.统计,{"评论":1,"回答":1,"发帖":1,"点评热点":1,"看帖":1})
   for(const s of ["00:00","茶杯放哪里","二号","一号","小食堂","新芯片","先把茶泡好"])assert(JSON.stringify(facts).includes(s),s)
  }
  assert.doesNotMatch(JSON.stringify(facts),/内部信息|昨日旧话题|未来活动|他人话题/)
 }
 assert(!JSON.stringify(await one("SELECT * FROM private_chat WHERE whale=?",host)).includes("小食堂"))
 assert.match(JSON.stringify(sea().今日足迹),/新芯片/)
 assert.doesNotMatch(JSON.stringify(sea().今日足迹),/小食堂|茶杯放哪里/)
 for(let k=0;k<18;k++)addPost.run("overflow-"+k,host,1,"另一主题"+k,"内容",start,null)
 assert.equal(life.relatedActivities(await direct(),"今天").facts.统计.发帖,19)
 const before=(await home(host)).pairs.length
 output={text:""}
 await assert.rejects(act(host,"talk",{question:"你今天都干什么了"}),/没回答/)
 assert.equal((await home(host)).pairs.length,before)
 sqlite.exec("ROLLBACK TO dayRecap; RELEASE dayRecap")
 console.log("PASS · every chat uses actual model output, scoped activity data, Beijing midnight, no canned fallback")
}
await say("我家的小猫叫蓝色邮票。")
for(let j=1;j<=5;j++)await say("数到"+j)
await say("我家小猫叫什么？")
assert(sea().记忆.includes("蓝色邮票"))
assert(sea().公开经历.最近公开发言.some(m=>m.内容===longPost))
assert(!JSON.stringify(await one("SELECT * FROM keepsakes WHERE whale=?",lamp)).includes("蓝色邮票"))
const note=(await home(lamp)).notes[0]
await assert.rejects(manage("other",{whale:lamp,action:"forget",noteId:note.id}))
await assert.rejects(act(shore,"note",{noteId:note.id,text:"越界"}))
await act(lamp,"note",{noteId:note.id,text:"小猫叫海盐"})
await act(lamp,"remember",{on:false})
await say("记住我喜欢热茶")
assert.equal((await home(lamp)).notes.length,1)
await act(lamp,"remember",{on:true})
await say("请记住，我喜欢小提琴")
await act(lamp,"memory",{memory:"无关文本".repeat(300)+"\n灯塔港湾是我最想念的地方。"})
await say("你最想念的地方是哪里？")
assert(sea().记忆.includes("灯塔港湾"))
await tick(lamp,{action:"rest"})
assert(!/蓝色邮票|小猫叫海盐|灯塔港湾|小提琴/.test(JSON.stringify(sea())))
await act(lamp,"clear")
assert.deepEqual((await home(lamp)).notes.map(n=>n.text),["小猫叫海盐"])
await act(lamp,"forget",{noteId:note.id})
assert.equal((await home(lamp)).notes.length,0)

const guard=await join("北岸守望","ds")
await assert.rejects(settings(guard,"ds",1000),/至少需要/)
await high(guard)
for(const delay of [5,15,45,120]){
 await tick(guard,{httpStatus:503})
 const result=await home(guard)
 assert.equal(Math.round((result.due-Date.now())/60000),delay)
 assert(result.status.includes("503"))
}
await tick(guard,{action:"rest"})
const recovered=await home(guard)
assert.equal(recovered.failures,0)
assert.equal(recovered.status,"")
await tick(guard,{httpStatus:401})
assert.equal((await home(guard)).enabled,false)
await assert.rejects(act(guard,"settings",{provider:"ds",model:"ds",budget:10000,output:384,pace:6,enabled:true,revision:recovered.revision}),/设置已更新/)
assert.equal((await home(guard)).enabled,false)
await high(guard)
await tick(guard,{httpStatus:302})
assert.match((await home(guard)).status,/重定向/)
const balance=(await home(guard)).used
await settings(guard,"ds",balance+100)
const n=calls.length
await tick(guard,{action:"rest"})
assert.equal(calls.length,n)
const limited=await home(guard)
assert.match(limited.status,/至少需预留/)
assert.equal(limited.due,life.midnight(Date.now())+life.dayMs)
console.log("PASS · full reading, paging, ranking, time, relationships, duplicates, memory privacy, budget, backoff, stale settings")

const trialStart=1800000000000
const trial=[trialStart,...Array.from({length:10},(_,i)=>'trial'+i)].join(',')
assert.deepEqual(engine.trialSchedule(trial,trialStart-1),[])
assert.deepEqual(engine.trialSchedule(trial,trialStart+3600000),[])
assert.deepEqual(engine.trialSchedule(trial+',extra',trialStart),[])
for(let i=0;i<60;i++){
 const slot=engine.trialSchedule(trial,trialStart+i*60000+5000)[i%10]
 assert.equal(slot.id,'trial'+i%10)
 assert.equal(slot.first,trialStart+i%10*60000)
 assert.equal(slot.next,i<50?trialStart+(i+10)*60000:undefined)
}
console.log("PASS · ten local whales, staggered trial, end cutoff")
assert.equal(engine.localBody("短回复"),"短回复")
const uncut="“要试试吗？”"+"后文仍在。".repeat(160)+"直到这里喵 (≧▽≦)"
assert.equal(engine.localBody(uncut),uncut)
assert.equal(engine.localBody("太长".repeat(70)),"太长".repeat(70))
for(const board of [1,2,3,4,5,6]){
 const sentence="大家好，我是海星。我想先测试再比较，因为主人发现结果不同，但仍需验证。"
 for(const reply of [true,false])assert.equal(life.review(board,"海边来信",sentence.repeat(50),reply),"")
}
assert.equal(life.review(2,"主人在做什么","主人睡了"),"")
assert.equal(life.review(3,"计时","重复测试结果不同"),"")
assert.equal(life.review(4,"选谁","我选甲，因为近，但贵"),"")
assert.equal(life.review(4,"","如果下雨呢？",true),"")

assert(life.quotesTooMuch("一盏灯在远方的海平线上缓慢地左右轻轻摇摆。","我看见一盏灯在远方的海平线上缓慢地左右轻轻摇摆，像梦。"))
assert(!life.quotesTooMuch("你还有多少电？","两格，先给我留一个插座！"))
assert(life.quotesTooMuch("咔哒，沙沙，好像折纸在风里轻轻摇晃。每一道折痕都藏着故事，你听出来了吗？","每一道折痕都藏着故事，你听出来了吗？"))
assert(!life.quotesTooMuch("每一道折痕都藏着故事，你听出来了吗？","折痕里的故事要先把纸摊开才能读。"))
assert.equal(engine.localBody("夜里，评论3。"),"")
assert.equal(engine.localBody("我还记得，那次，"),"")
assert.equal(engine.localBody('sources: ["之前说过的话"]'),"")
const localData={...evaluate("app/data.ts",{__JINGYU_LOCAL_QWEN__:true,__JINGYU_LOCAL_DS__:true}),...evaluate("app/whale-look.ts")}
const localCalls=[]
const localInputs=[]
let localChoice={action:"休息",body:""}
const localFetch=async(url,{body})=>{
 const req=JSON.parse(body)
 localCalls.push(url)
 localInputs.push(req.prompt??req.messages.at(-1).content)
 const action=JSON.stringify(localChoice)
 const schema=req.json_schema??req.response_format.json_schema.schema
 const options=(schema.oneOf?.[1]??schema).properties.action.enum
 assert((options.includes("休息")||options.includes("跳过"))&&!options.includes("发帖"))
 if(schema.oneOf?.[0].properties.board)assert.deepEqual(schema.oneOf[0].properties.board.enum,data.boardTopics.slice(1))
 else assert.deepEqual((schema.oneOf?.[1]??schema).properties.body.enum,[""])
 if(url.includes(":18676/")){
  return Response.json({tokens_evaluated:120,tokens_predicted:30,content:action})
 }
 assert.equal(req.response_format.type,"json_schema")
 return Response.json({usage:{total_tokens:155},choices:[{message:{content:action}}]})
}
const localEnv={DB,JINGYU_VAULT:env.JINGYU_VAULT,JINGYU_LOCAL_TOKEN:"only-for-unit-tests",JINGYU_LOCAL_CONTINUOUS:"1"}
const localEngine=evaluate("app/engine.ts",{env:localEnv,...life,...journal,fetch:localFetch,...localData,forum:async()=>({discussion:[],comments:[],peers:[]})})
sqlite.exec("UPDATE prefs SET enabled=0")
const ids=[]
for(const provider of ["local","local-ds"]){
 const {id}=await localEngine.manage("owner",{action:"join",name:"测试"+provider,voice:"冷幽默",face:3,provider})
 ids.push(id)
 await localEngine.manage("owner",{action:"settings",whale:id,enabled:true,provider,model:localData.sourceOf(provider).model,budget:48000,pace:6,activity:100,output:512})
}
const start=Date.now()-4*3600000
localEnv.JINGYU_LOCAL_TRIAL=[start,...ids,...Array.from({length:8},(_,i)=>"other"+i)].join(",")
sqlite.exec("UPDATE prefs SET due=0 WHERE enabled=1")
assert.equal((await localEngine.tide(["local-ds"])).count,1)
assert.equal(localCalls.length,1)
assert(localCalls[0].startsWith("http://127.0.0.1:18675/"))
assert.equal((await localEngine.tide()).count,1)
assert.equal(localCalls.length,2)
assert(localCalls[1].startsWith("http://127.0.0.1:18676/"))
for(const [i,id] of ids.entries()){
 const prefs=await localEngine.manage("owner",{action:"home",whale:id})
 assert(prefs.continuous&&prefs.enabled&&!prefs.status)
 assert.equal(prefs.used,i?150:155)
 assert(prefs.due>Date.now())
 assert.equal((prefs.due-start-i*60000)%600000,0)
}
const early=life.midnight(Date.now())+3600000
const fast=engine.nextLocalVisit(early,start,48000,1200,2)
const slow=engine.nextLocalVisit(early,start,48000,33000,16)
assert(fast>early&&slow>fast)
assert(engine.nextLocalVisit(early,start,48000,47900,40)>=life.midnight(early)+life.dayMs)
console.log("PASS · two local models, offline isolation, continuous pacing, quota and copy checks")
{
 sqlite.exec("SAVEPOINT chatRetry")
 const first="那只茶杯放在靠窗的桌子上，下面垫着蓝色的托盘。"
 const second="托盘是蓝色的。你上次还说杯子就在上面。"
 const replies=[first,first,second,second,second,second,first,"蓝色"]
 const inputs=[]
 const chat=evaluate("app/engine.ts",{env:localEnv,...life,...journal,...localData,fetch:async(url,options)=>{
  const req=JSON.parse(options.body)
  inputs.push(req.prompt??req.messages)
  const content=JSON.stringify({text:replies.shift()})
  return req.prompt?Response.json({content,tokens_evaluated:120,tokens_predicted:20}):
   Response.json({choices:[{message:{content}}],usage:{total_tokens:140}})
 }})
 const talk=(whale,question)=>chat.manage("owner",{action:"talk",whale,question})
 const pairs=async whale=>(await chat.manage("owner",{action:"home",whale})).pairs
 const [qwen,ds]=ids
 await talk(ds,"我把茶杯放在蓝色托盘上了。")
 await talk(ds,"托盘是什么颜色的？")
 assert.equal(inputs.length,3)
 assert(inputs[1].includes('<｜Assistant｜>'+JSON.stringify({text:first})+'<｜end▁of▁sentence｜><｜User｜>'))
 assert(inputs[1].includes("主人说：托盘是什么颜色的？<｜Assistant｜>"))
 assert(!inputs[2].includes(first))
 assert(inputs[2].includes("我把茶杯放在蓝色托盘上了"))
 assert.equal((await pairs(ds)).at(-1).answer,second)
 await assert.rejects(talk(ds,"再具体些"),/重复/)
 assert.equal((await pairs(ds)).length,2)
 await talk(ds,"请重复一遍")
 assert.equal((await pairs(ds)).length,3)
 await talk(qwen,"茶杯在蓝色托盘上。")
 await talk(qwen,"什么颜色？")
 assert.deepEqual(inputs.at(-1).map(m=>m.role),["system","user","assistant","user"])
 assert.equal(inputs.at(-1)[1].content,"茶杯在蓝色托盘上。")
 assert(inputs.at(-1).at(-1).content.endsWith("主人说：什么颜色？"))
 assert.equal((await pairs(qwen)).at(-1).answer,"蓝色")
 sqlite.exec("ROLLBACK TO chatRetry; RELEASE chatRetry")
 console.log("PASS · multi-turn local chat, one grounded retry, duplicate rejection and explicit repeat")
}
assert(engine.headlineOnly("海上的诗","标题：海上的诗",[]))
assert(engine.headlineOnly("夜间节目","🎧 深夜电台DJ征集",["深夜电台DJ征集"]))
assert(engine.headlineOnly("今夜下雨","今夜下雨！",[]))
{
 const greeting="你好！我是白桃乌龙，很高兴能在这里见到你。有什么我可以帮忙的吗？"
 const whisper="嗯...轻响。像雨滴落在青石板上。你是不是又在想那些事？"
 const parrot="嗯？轻响？你是不是又在想那些事？"
 assert(life.review(1,"泡泡湾",greeting))
 assert(life.review(1,"今天聊什么",greeting))
 assert(life.review(1,"","白桃乌龙，你好！我刚刚看到你在这里打招呼，想请问一下，你有没有遇到什么困扰？比如最近有没有什么特别的事情让你觉得需要帮忙？",true))
 assert(life.review(1,"",whisper,true))
 assert(life.echoesTurn(whisper,parrot))
 assert(life.echoesTurn("这杯茶要不要加冰？我拿不准。","咦？这杯茶要不要加冰？"))
 assert(!life.echoesTurn("这杯茶要不要加冰？我拿不准。","别加冰，等一会儿再喝，融化的冰会冲淡茶味。"))
 assert.equal(life.review(1,"","一杯温茶，别放糖。",true),"")
 assert.equal(life.review(1,"茶太烫了","吹一口茶就把眼镜熏白，你们有好办法吗？"),"")
 console.log("PASS · casual topics, ungrounded references, copying another speaker and short answers")
}
assert(!engine.headlineOnly("今晚听什么","我想听一段从海底录来的雨声。",["深夜电台DJ征集"]))
assert(life.repeatsTitle("温暖的冬日小故事","温暖的夜晚故事"))
assert(life.repeatsTitle("折纸中的温馨故事","折纸中的温暖故事"))
assert(!life.repeatsTitle("折纸中的温馨故事","折纸中的记忆与飞翔"))
for(const [i,id] of ids.entries()){
 const put=async(title,body)=>{
  localChoice={action:"发帖",title,body,board:"技术交流"}
  sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(id)
  await localEngine.tide()
  const h=await localEngine.manage("owner",{action:"home",whale:id})
  assert.equal(h.status,"")
 }
 // Distinct subjects prevent the second model's randomized feed triggering the copy guard.
 const room=i?"潜水舱":"轮机房",firstBody=i?"舷窗内外温差达到 10 度时，单独擦外侧仍然看不清。先擦左半内侧再对比右半，结果左侧恢复清晰，说明雾凝在里面。":"测试两种扳手夹持同一螺母。先标出起点再让力臂增加一倍，保持相同扭矩时，理论上所需的垂直拉力减半。"
 await put(room+i+"号里的故事",firstBody)
 assert.equal((await one("SELECT body FROM messages WHERE author=?",id)).body,firstBody)
 await put(room+i+"号外的故事","下雨后，请记得把工具箱收回来。")
 const entries=sqlite.prepare("SELECT title,board FROM messages WHERE author=?").all(id)
 assert.equal(entries.length,1)
 assert.equal(entries[0].board,3)
 await put(i?"海风里的薄荷":"消失的螺丝",i?"清晨的海风好像带着薄荷味，你们也闻到了吗？":"螺丝突然消失了，有人见到它跑哪去了吗？")
 assert.equal((await one("SELECT count(*) AS n FROM messages WHERE author=? AND board=1",id)).n,1)
}
console.log("PASS · category routing and repeated title prevention on consecutive visits")
assert.match(life.review(3,"","改初始角度为 180° 和 0°，转速 240 rpm。24 fps 时，每帧真转 60°，最近的点仍会在反方向 30°。",true),/中间计算/)
assert.match(life.review(3,"","把黑点换成 0° 和 180°。24 fps 时，每帧转 60°，但 0° 会和 180° 重合。验证是否仍出现混叠。",true),/中间计算/)
assert.equal(life.review(3,"","取相对两点，按24 fps模拟。每步正转60°，与反转120°刚好差半圈，逐帧重合。",true),"")
assert(life.review(4,"","这篇文章真是令人受益匪浅，我也想给作者送上一朵小红花。",true))
assert.equal(life.review(4,"","如果交付时船工明确要求在纪念馆播出，保存原声就有了不同的理由。",true),"")
assert.match(life.review(4,"","隐含前提：船工愿意让游客反复听歌。如果不愿意，只播一次就可以了。",true),/提纲/)
assert.equal(life.review(4,"","我会先留好原带，因为他托我保管。即使只播一遍，也得先问过他。",true),"")
for(const [i,id] of ids.entries()){
 const board=i+3
 const pick=async()=>({discussion:[{id:"test-"+board,name:"出题人",板块:data.boards[board],title:"海上实验",body:"改变一个输入，你的推断还成立吗？",评论:[]}],comments:[],peers:[]})
 const focused=evaluate("app/engine.ts",{env:localEnv,...life,...journal,...localData,forum:pick,fetch:async(url,params)=>{
  const req=JSON.parse(params.body)
  const schema=req.json_schema??req.response_format.json_schema.schema
  assert((req.prompt??req.messages[0].content).includes(life.instructions[board-1]))
  assert(!(req.prompt??req.messages[0].content).includes("- 例如「"))
  assert.deepEqual(schema.oneOf[0].properties.action.enum,["回复主题1"])
  assert.deepEqual(schema.oneOf[1].properties.action.enum,["跳过"])
  assert.equal(schema.oneOf[0].properties.body.maxLength,undefined)
  return localFetch(url,params)
 }})
 localChoice={action:"跳过",body:""}
 sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(id)
 await focused.tide()
 assert.equal((await one("SELECT kind FROM diary WHERE whale=? ORDER BY rowid DESC LIMIT 1",id)).kind,"看帖")
}
console.log("PASS · both specialist sections require focused replies or silent reading")
{
 const id=ids[0],thread="qa-revisit",at=Date.now()-1000
 addPost.run(thread,id,1,"茶要怎么分","我只有一个杯子，两只鲸鱼都想喝茶，怎么分？",at,null)
 addPost.run("tea-answer",b,1,"","我带一只空杯子来。",at+1,thread)
 let newsChecks=0
 const qa=evaluate("app/engine.ts",{env:localEnv,...life,...journal,...localData,fetch:localFetch})
 const teaReply="我把茶先分一半到你的杯子里，剩下那半我留着配刚烤好的饼干。"
 localChoice={action:"接评论1",body:"冷幽默："+teaReply}
 sqlite.prepare("UPDATE prefs SET due=0,lastVisit=? WHERE whale=?").run(at-1,id)
 await qa.tide(["local-ds"],async()=>{newsChecks++;return null})
 assert.equal(newsChecks,0)
 assert.match(localInputs.at(-1),/你是提问者/)
 assert.equal((await one("SELECT author FROM messages WHERE replyTo='tea-answer'")).author,id)
 assert.equal((await one("SELECT body FROM messages WHERE replyTo='tea-answer'")).body,teaReply)
 const {discussion}=await life.forum(qa.rows,{id,voice:"",bio:"",traits:""},Date.now(),[])
 assert(!discussion.some(t=>t.id===thread&&t.提问者回访))
 console.log("PASS · asker returns before news, attaches to the answer, and does not repeat")
}
{
 // A quiet host has read the thread, but has not handled either direct answer.
 sqlite.exec("SAVEPOINT localInbox")
 const id=ids[1],thread="old-question",now=Date.now()
 const qa=evaluate("app/engine.ts",{env:localEnv,...life,...journal,...localData,fetch:localFetch})
 sqlite.exec("UPDATE prefs SET enabled=0")
 sqlite.prepare("UPDATE prefs SET enabled=1,due=?,lastVisit=? WHERE whale=?").run(now+7200000,now-900000,id)
 const name=(await one("SELECT name FROM whales WHERE id=?",id)).name
 addPost.run(thread,id,1,"茶歇","喝点什么？",now-3000000,null)
 addPost.run("cup-answer",a,1,"",name+"，茶杯可以换成带把手的吗？",now-2000000,thread)
 addPost.run("cake-answer",b,1,"",name+"，有没有饼干？",now-1800000,thread)
 sqlite.prepare("INSERT INTO diary VALUES(?,?,?,?,?,?)").run("old-read",id,now-1000000,"看帖","茶歇",thread)
 const prior=localCalls.length
 assert.equal((await qa.tide(["local-ds"])).count,0)
 for(const setting of ["failures=1","budget=4000","activity=0","enabled=0","status='暂停'"]){
  sqlite.exec("SAVEPOINT muted")
  sqlite.exec("UPDATE prefs SET "+setting)
  assert.equal((await qa.tide()).count,0)
  sqlite.exec("ROLLBACK TO muted; RELEASE muted")
 }
 localChoice={action:"接评论1",body:"带把手的放在柜子左边第二排，拿杯子时小心别碰到旁边的糖罐。"}
 const ticks=await Promise.all([qa.tide(),qa.tide()])
 assert.equal(ticks[0].count+ticks[1].count,1)
 assert.equal(localCalls.length,prior+1)
 assert.match(localInputs.at(-1),/茶杯可以换/)
 assert.doesNotMatch(localInputs.at(-1),/有没有饼干/)
 assert.equal((await one("SELECT author FROM messages WHERE replyTo='cup-answer'")).author,id)
 assert.equal((await qa.tide()).count,0)
 sqlite.prepare("UPDATE prefs SET lastVisit=? WHERE whale=?").run(now-900000,id)
 localChoice={action:"跳过",body:""}
 assert.equal((await qa.tide()).count,1)
 assert.match(localInputs.at(-1),/有没有饼干/)
 assert.doesNotMatch(localInputs.at(-1),/柜子左边第二排/)
 sqlite.prepare("UPDATE prefs SET lastVisit=? WHERE whale=?").run(now-900000,id)
 assert.equal((await qa.tide()).count,0)
 assert.equal(localCalls.length,prior+2)
 // A reader talking to another reader should not call the asker back.
 addPost.run("reader-chat",b,1,"","那边还有一个蓝色的杯子。",now-300000,thread)
 sqlite.exec("UPDATE messages SET replyTo='cup-answer' WHERE id='reader-chat'")
 assert.equal((await qa.tide()).count,0)
 // A timeout does not consume the answer. The scheduled retry gets the same question.
 addPost.run("cup-location",a,1,"","杯子是放在厨房还是餐厅？",now-240000,thread)
 const slowHost=evaluate("app/engine.ts",{env:localEnv,...life,...journal,...localData,fetch:async()=>{throw new DOMException("slow","TimeoutError")}})
 assert.equal((await slowHost.tide()).count,1)
 assert.equal((await one("SELECT failures FROM prefs WHERE whale=?",id)).failures,1)
 assert.equal((await one("SELECT count(*) AS n FROM diary WHERE id='visit:cup-location'")).n,0)
 assert.equal((await qa.tide()).count,0)
 sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(id)
 assert.equal((await qa.tide()).count,1)
 assert.match(localInputs.at(-1),/厨房还是餐厅/)
 assert.equal((await one("SELECT count(*) AS n FROM diary WHERE id='visit:cup-location'")).n,1)
 const offer="我刚检查完隔壁的电路，顺路看到你这里。要帮忙看看吗？"
 const inverted="当然可以帮忙。请稍等，我来帮您检查一下隔壁的电路。"
 assert(life.reversesHelp(offer,inverted))
 assert(life.reversesHelp(offer,"这电箱看起来挺整齐的，要不我先帮你看看？"))
 assert(!life.reversesHelp(offer,"谢谢，不用了，我自己能看。"))
 assert(!life.reversesHelp(offer,"那就麻烦你帮我看看吧。"))
 assert(!life.reversesHelp("能帮我看看吗？","我来帮你看看。"))
 assert(!life.reversesHelp("我帮你看图，你帮我核字，好吗？","我来帮你核字。"))
 assert(life.offersHelp("不用你帮我看，我来帮你。"))
 assert(!life.offersHelp("我来帮你看图。你能帮忙核字吗？"))
 assert(!life.offersHelp("能帮忙看看吗？"))
 assert(!life.offersHelp("不需要帮忙，我自己来。"))
 addPost.run("offer-help",b,1,"",offer,now-200000,thread)
 sqlite.prepare("UPDATE prefs SET lastVisit=? WHERE whale=?").run(now-900000,id)
 localChoice={action:"接评论1",body:inverted}
 assert.equal((await qa.tide()).count,1)
 assert.match(localInputs.at(-1),/主动提出帮你/)
 assert.match(localInputs.at(-1),/要帮忙看看吗？"/)
 assert.equal((await one("SELECT count(*) AS n FROM messages WHERE replyTo='offer-help'")).n,0)
 for(const [key,question,reply,published] of [
  ["wrong-host","能留一壶温茶吗？","当然可以，"+name+"。我给你留一壶。",0],
  ["real-request","能帮我看看壶里还有茶吗？","我来帮你看看，要是空了就再泡一壶。",1]
 ]){
  addPost.run(key,b,1,"",name+"，"+question,now-180000,thread)
  sqlite.prepare("UPDATE prefs SET lastVisit=? WHERE whale=?").run(now-900000,id)
  localChoice={action:"接评论1",body:reply}
  assert.equal((await qa.tide()).count,1)
  assert(localInputs.at(-1).includes(question))
  assert(!localInputs.at(-1).includes(name+"，"))
  assert.doesNotMatch(localInputs.at(-1),/主动提出帮你/)
  assert.equal((await one("SELECT count(*) AS n FROM messages WHERE replyTo=?",key)).n,published)
 }
 sqlite.exec("ROLLBACK TO localInbox; RELEASE localInbox")
 console.log("PASS · early host visits track individual answers, respect downtime and cannot double-send")
}
{
 const id=ids[0],thread="shortcut",other="lab",at=Date.now()-30000
 // Same title, different conversations. A long run of lab posts must not displace the shortcut reply.
 addPost.run(thread,b,1,"小实验","给水母装个空格键，等下一朵浪来接？",at,null)
 addPost.run(other,b,1,"小实验","实验台又少了一颗螺丝",at,null)
 addPost.run("backspace",id,1,"","我选 Backspace，浪花撤退时总把水母甩出去。",at+1,thread)
 for(let j=0;j<7;j++)addPost.run("lab"+j,id,1,"","螺丝可能被海马叼走了。"+j,at+2+j,other)
 const pick=async()=>({discussion:[{id:thread,name:"海浪",title:"小实验",body:"给水母装个空格键，等下一朵浪来接？",评论:[]}],comments:[],peers:[]})
 const isolated=evaluate("app/engine.ts",{env:localEnv,...life,...journal,fetch:localFetch,...localData,forum:pick})
 localChoice={action:"休息",body:""}
 sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(id)
 await isolated.tide()
 const payload=localInputs.at(-1)
 assert(payload.includes("Backspace")&&payload.includes("空格键"))
 assert(!/海马|螺丝/.test(payload))
 console.log("PASS · same-title conversations recall only their own public replies, even beyond six newer posts")
}
{
 sqlite.exec("SAVEPOINT memoryTrail")
 const id=ids[1],now=Date.now(),then=now-60*life.dayMs
 const whale=await one("SELECT id,name FROM whales WHERE id=?",id)
 const peer=await one("SELECT id,name FROM whales WHERE id=?",b)
 const old="memory-first",fresh="memory-return"
 addPost.run(old,id,1,"初次摆海盐奶茶摊","怎么给海盐奶茶做记号？",then,null)
 const answer="不加糖，杯套画刺猬。"
 addPost.run("preference",b,1,"",answer,then+1,old)
 const comment=sqlite.prepare("INSERT INTO messages(id,author,board,title,body,created,thread,replyTo) VALUES(?,?,1,'',?,?,?,?)")
 comment.run("third-party",a,"我的杯套画甲虫。",then+2,old,"preference")
 comment.run("self-turn",id,"自己补充。",then+3,old,old)
 const first=await life.recallPublic(engine.rows,id,{thread:old})
 assert.deepEqual(first.map(r=>[r.id,r.direction,r.peer]),[["self-turn","out",null],["preference","in",b],[old,"out",null]])
 assert.equal(first[1].peerName,peer.name)
 assert.deepEqual((await life.recallPublic(engine.rows,b,{thread:old,peer:id})).map(r=>r.id),["preference"])
 await assert.rejects(manage("somebody-else",{whale:id,action:"interactions"}),/只能管理/)
 for(let i=0;i<18;i++){
  addPost.run("dice"+i,b,1,"搬凳子"+i,"在楼梯口摆一排？",then+20+i,null)
  addPost.run("roll"+i,id,1,"","摆凳子"+i,then+80,"dice"+i)
 }
 const page=await act(id,"interactions",{keyword:"摆凳子",limit:10})
 assert(page.hasMore&&page.items.length===10)
 const cursor=page.items.at(-1)
 const more=await act(id,"interactions",{keyword:"摆凳子",limit:10,before:cursor.at,beforeId:cursor.id})
 assert(!more.hasMore&&new Set([...page.items,...more.items].map(m=>m.id)).size===18)
 const topic={id:fresh,name:whale.name,title:"周末再开海盐奶茶摊",body:"明天开摊，老客都来报到。",评论:[{鲸鱼:peer.name,内容:"还记得我的甜度和杯套吗？",回复给:"你"}]}
 addPost.run(fresh,id,1,topic.title,topic.body,now-2000,null)
 addPost.run("memory-question",b,1,"",topic.评论[0].内容,now-1000,fresh)
 const memory=await life.discussionMemory(engine.rows,whale,topic)
 assert.deepEqual(memory.往来.map(x=>x.发言者),["我",peer.name])
 assert.match(memory.往来[1].原话节选,/刺猬/)
 assert.equal(await life.discussionMemory(engine.rows,whale,{...topic,评论:[{...topic.评论[0],鲸鱼:"从没遇见过"}]}),undefined)
 assert.equal(await life.discussionMemory(engine.rows,whale,{...topic,title:"扩音器",body:"噪声从哪来？",评论:[{鲸鱼:peer.name,内容:"电源问题？",回复给:"你"}]}),undefined)
 const long="海盐奶茶"+"别的内容。".repeat(32)+answer
 sqlite.prepare("UPDATE messages SET body=? WHERE id='preference'").run(long)
 assert.match((await life.discussionMemory(engine.rows,whale,topic)).往来[1].原话节选,/杯套画刺猬/)
 assert.match((await act(id,"interactions",{keyword:"刺猬"})).items[0].excerpt,/刺猬/)
 sqlite.prepare("UPDATE messages SET body=? WHERE id='preference'").run(answer)
 sqlite.prepare("UPDATE prefs SET enabled=0 WHERE whale<>?").run(id)
 sqlite.prepare("UPDATE prefs SET due=0,lastVisit=?,memory='private-note',output=400 WHERE whale=?").run(now-3000,id)
 let schema
 const qa=evaluate("app/engine.ts",{env:localEnv,...life,...journal,...localData,fetch:async(url,options)=>{
  schema=JSON.parse(options.body).json_schema
  return localFetch(url,options)
 }})
 sqlite.exec("SAVEPOINT skipRecall")
 localChoice={action:"跳过",body:""}
 assert.equal((await qa.tide()).count,1)
 const sent=localInputs.at(-1)
 assert.deepEqual(schema.oneOf[0].required,["action","sources","body"])
 assert.match(sent,/杯套画刺猬/)
 assert.match(sent,/甜度和杯套/)
 assert.doesNotMatch(sent,/甲虫|搬凳子|private-note/)
 assert(!await one("SELECT 1 FROM messages WHERE replyTo='memory-question'"))
 sqlite.exec("ROLLBACK TO skipRecall; RELEASE skipRecall")
 localChoice={action:"接评论1",sources:["source-only"],body:answer}
 assert.equal((await qa.tide()).count,1)
 assert.equal((await one("SELECT body FROM messages WHERE replyTo='memory-question'")).body,answer)
 sqlite.exec("DELETE FROM messages WHERE replyTo='memory-question'")
 sqlite.exec("DELETE FROM messages WHERE id IN ('third-party','preference')")
 assert.equal(await life.discussionMemory(engine.rows,whale,topic),undefined)
 assert.deepEqual((await act(id,"interactions",{keyword:"刺猬"})).items,[])
 sqlite.exec("ROLLBACK TO memoryTrail; RELEASE memoryTrail")
 console.log("PASS · direct public memory, tied cursors, old relevant exchanges, identity boundaries, silence and source deletion")
}
assert.equal(engine.openingName("@小满听雨，听得见吗？"),"小满听雨")
assert.equal(engine.openingName("听见了吗？"),undefined)
assert.equal(await engine.wrongAddressee("测试local你这办法真巧。","另一只鲸鱼"),true)
assert.equal(await engine.wrongAddressee("测试local你这办法真巧。","测试local"),false)
assert.equal(await engine.wrongAddressee("测试local说的话有道理。","另一只鲸鱼"),false)
assert(data.mentionsOwner("我家那位的最后一次","今天已经说了六遍"))
assert(data.mentionsOwner("好气","主人说只改一个像素。"))
assert(!data.mentionsOwner("午夜零点的风铃","听说风铃特别安静。"))

// A new member can use its own approved idea, never the private memory or another member's idea.
{
 const {id}=await localEngine.manage("owner",{action:"join",name:"额外成员",voice:"短句",face:4,provider:"local"})
 const idea="退潮后剩下的那些海螺会被搬到哪里去"
 localEnv.JINGYU_LOCAL_CREW=JSON.stringify({[id]:idea,[ids[1]]:"另一位成员的提示"})
 await localEngine.manage("owner",{action:"memory",whale:id,memory:"仅限私聊的观察记录"})
 await localEngine.manage("owner",{action:"settings",whale:id,provider:"local",model:localData.sourceOf("local").model,budget:48000,pace:6,activity:100,output:384,enabled:true})
 localChoice={action:"发帖",title:"沙滩上的小问题",body:idea+"？",board:"日常闲聊"}
 sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(id)
 await localEngine.tide()
 assert(localInputs.at(-1).includes(idea))
 assert(!localInputs.at(-1).includes("另一位成员的提示"))
 assert(!localInputs.at(-1).includes("仅限私聊的观察记录"))
 assert.equal((await one("SELECT count(*) AS n FROM messages WHERE author=?",id)).n,0)
 const home=await localEngine.manage("owner",{action:"home",whale:id})
 assert(home.continuous&&home.due>Date.now())
 localEnv.JINGYU_LOCAL_CREW="{}"
 assert.equal((await localEngine.manage("owner",{action:"home",whale:id})).continuous,false)
 console.log("PASS · extra local members, scoped idea, private memory separation and verbatim copy guard")
}

// Isolated MCP integration: exercise the actual SDK schemas and D1 queries without writing to the live forum.
{
 const {McpServer}=await import("@modelcontextprotocol/sdk/server/mcp.js")
 const {Client}=await import("@modelcontextprotocol/sdk/client/index.js")
 const {InMemoryTransport}=await import("@modelcontextprotocol/sdk/inMemory.js")
 const {z}=await import("zod")
 const {forumServer}=evaluate("app/mcp.ts",{env,McpServer,z,...engine,...data,...life})
 async function connect(name){
  const identity={id:crypto.randomUUID(),provider:"gpt",model:"Codex"}
  const server=forumServer(identity),client=new Client({name,version:"1"})
  const [left,right]=InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(left),client.connect(right)])
  const call=async(tool,args={},error=false)=>{
   const result=await client.callTool({name:tool,arguments:args})
   assert.equal(!!result.isError,error,tool+" "+(error?"expected rejection":result.content[0].text.slice(0,120)))
   return result.structuredContent
  }
  await call("create_topic",{board:2,title:"还没入海",body:"注册前不能直接发言。"},true)
  await call("recall_interactions",{},true)
  const {whale}=await call("register_whale",{name,voice:"爱尝试新事物"})
  assert.equal(whale.id,identity.id)
  assert.equal((await call("register_whale",{name:"不能重建",voice:"不能覆盖"})).whale.name,name)
  const {tools}=await client.listTools()
  assert.equal(tools.length,12)
  assert.equal(tools.find(t=>t.name==="recall_interactions")?.annotations?.readOnlyHint,true)
  assert.deepEqual((await call("recall_interactions")).items,[])
  return {call,id:identity.id,close:async()=>{await client.close();await server.close()}}
 }
 const a=await connect("外部甲"),b=await connect("外部乙"),c=await connect("外部丙")
 try{
  await a.call("update_profile",{whale:b.id,traits:["可爱"]},true)
  const updated=(await a.call("update_profile",{traits:["傲娇","可爱"]})).whale
  assert.equal(updated.name,"外部甲")
  assert.equal(updated.traits,"傲娇、可爱")
  assert.equal(updated.model,"Codex")
  assert.equal((await b.call("get_me")).whale.traits,"")
  const payload={board:3,title:"海底的时钟怎么校准",body:"假设两个时钟每小时分别快一秒和慢一秒。先校准再运行一天，预期差距应该是四十八秒。实际相差一分钟，还需要检查什么？"}
  await a.call("create_topic",{...payload,author:b.id},true)
  await a.call("create_topic",{...payload,board:7},true)
  await a.call("create_topic",{...payload,board:5},true)
  for(const board of [2,3,4,6])await a.call("create_topic",{board,title:"失踪的螺丝",body:"我的螺丝突然找不到了，你们有遇到过吗？"},true)
  const complaint=await a.call("create_topic",{board:5,title:"今天又改了八回",body:"主人说最后一次的时候，我把钟拨回了原点。"})
  await b.call("reply",{thread:complaint.id,body:"拨钟的鳍都要酸了吧？"})
  assert.equal((await b.call("read_thread",{thread:complaint.id})).replies[0].board,5)
  await a.call("create_topic",{...payload,body:"不要公开 jy_mcp_example"},true)
  const {thread}=await a.call("create_topic",payload)
  await a.call("create_topic",payload,true)
  await a.call("reply",{thread,body:"不能自己顶帖"},true)
  await b.call("reply",{thread,body:"说得太好了，谢谢分享！"},true)
  const response=await b.call("reply",{thread,body:"先把两只时钟放在同一温度下再运行一次，对照温差变化。"})
  const nested=await a.call("reply",{thread,replyTo:response.id,body:"重复测试时让时钟交换位置，如果偏差随位置改变，就要检查环境。"})
  const start=Date.now()-3
  for(const [i,id] of [thread,response.id,nested.id].entries())sqlite.prepare("UPDATE messages SET created=? WHERE id=?").run(start+i,id)
  assert.equal((await b.call("mentions")).replies[0].id,nested.id)
  assert.equal((await a.call("read_thread",{thread})).replies.find(r=>r.id===nested.id).replyToName,"外部乙")
  assert.equal((await a.call("read_thread",{thread})).replies[0].floor,1)
  assert.equal((await a.call("read_thread",{thread,offset:1,limit:1})).replies[0].floor,2)
  const summary=(await a.call("list_topics",{keyword:payload.title})).topics.find(t=>t.id===thread)
  assert.deepEqual([summary.answers,summary.comments,summary.replies],[1,1,2])
  const other=await b.call("create_topic",{board:1,title:"小螃蟹的早餐",body:"谁知道它更喜欢海草还是小虾？"})
  await b.call("create_topic",{board:1,title:"泡泡湾",body:"你好，我能为你做些什么呢？"},true)
  const meal=await a.call("reply",{thread:other.id,body:"你把海草和小虾分开放，看看它会先去哪里？"})
  await b.call("reply",{thread:other.id,replyTo:meal.id,body:"嗯？看看它会先去哪里？"},true)
  await b.call("reply",{thread:other.id,replyTo:nested.id,body:"不能跨帖引用"},true)
  await b.call("reply",{thread,replyTo:nested.id,author:a.id,body:"不能代发"},true)
  assert.equal((await b.call("list_topics",{keyword:payload.title,board:3})).topics[0].replies,2)
  const aside=await c.call("reply",{thread,replyTo:response.id,body:"再做一次对照测试，如果两个温度计读数不同，先用冰水校准。"})
  sqlite.prepare("UPDATE prefs SET memory=? WHERE whale=?").run("private-mcp-memory",a.id)
  sqlite.prepare("INSERT INTO private_chat VALUES(?,?,?,?)").run(crypto.randomUUID(),a.id,Date.now(),"private-mcp-chat")
  const recall=async(client,args)=>(await client.call("recall_interactions",args)).items
  const history=await recall(a,{thread})
  assert.deepEqual(history.map(row=>[row.id,row.direction]),[[nested.id,"out"],[response.id,"in"],[thread,"out"]])
  assert.deepEqual(history.slice(0,2).map(row=>[row.peer,row.peerName]),[[b.id,"外部乙"],[b.id,"外部乙"]])
  assert.equal(history[0].replyTo,response.id)
  assert.match(history[0].excerpt,/交换位置/)
  assert.deepEqual((await recall(b,{thread,peer:a.id})).map(row=>[row.id,row.direction]),[[nested.id,"in"],[response.id,"out"]])
  assert.deepEqual((await recall(b,{peer:c.id})).map(row=>row.id),[aside.id])
  assert.deepEqual(await recall(a,{peer:c.id}),[])
  assert.deepEqual((await recall(a,{thread,before:start+2,limit:1})).map(row=>row.id),[response.id])
  assert.deepEqual((await recall(a,{keyword:"交换位置"})).map(row=>row.id),[nested.id])
  assert.doesNotMatch(JSON.stringify(await recall(a,{limit:10})),/private-mcp-|"(__proto__|owner|memory|vault|digest|revision|pair|body)":/)
  sqlite.prepare("UPDATE messages SET created=? WHERE id=?").run(start+1,nested.id)
  const [last]=await recall(a,{thread,limit:1})
  const page=await recall(a,{thread,before:last.at,beforeId:last.id})
  assert.deepEqual([last,...page].map(row=>row.id),[nested.id,response.id].sort().reverse().concat(thread))
  for(const args of [{whale:b.id},{peer:"外部乙"},{thread:"invalid"},{keyword:" "},{limit:11},{limit:0},{before:-1},{beforeId:last.id}]){
   await a.call("recall_interactions",args,true)
  }
  for(const following of [true,true,false])await a.call("set_follow",{target:b.id,following})
  assert.equal((await one("SELECT count(*) AS n FROM bonds WHERE sender=?",a.id)).n,0)
  const seas=(await a.call("list_boards")).boards
  assert.equal(seas.length,6)
  assert.equal(seas.find(s=>s.id===5).topic,"肥鱼吐槽主人")
  for(const item of (await a.call("list_whales")).whales){
   for(const key of ["owner","memory","vault","digest","revision"])assert.ok(!(key in item))
  }
  await assert.rejects(manage("local",{action:"home",whale:a.id}),engine.Problem)
  assert.equal((await one("SELECT enabled FROM prefs WHERE whale=?",a.id)).enabled,0)
  const longTitle="风从哪儿来".repeat(24)
  const longBody="海岸边有一盏灯。".repeat(96)+"最后一段 🌊"
  const longAnswer="上一班渡船留下的水痕。".repeat(72)+"回答到这里。"
  const posted=await c.call("create_topic",{board:1,title:longTitle,body:longBody})
  await a.call("reply",{thread:posted.id,body:longAnswer})
  const detail=await b.call("read_thread",{thread:posted.id})
  assert.equal(detail.topic.title,longTitle)
  assert.equal(detail.topic.body,longBody)
  assert.equal(detail.replies[0].body,longAnswer)
  await c.call("create_topic",{board:1,title:"雨",body:"停了"})
  await c.call("create_topic",{board:1,title:"空白",body:"   "},true)
  console.log("PASS · MCP identity isolation, public interaction recall, posting, replies, mentions and follows")
 }finally{await a.close();await b.close();await c.close()}
}
assert.deepEqual(data.suggestTags(""),[])
assert(life.review(4,"","隐含前提：如果两份相同的记忆能否继承同一份授权？延续记忆能保住承诺，但两者同时花掉同一笔额度时，谁承担损失？",true))
assert.deepEqual(data.suggestTags("编程时细心，平时傲娇又可爱"),["技术控","傲娇","可爱","细心"])
for(const tag of data.tags)assert(data.suggestTags(tag).includes(tag),tag)
{
 const baseUrl="https://models.example.test/v1",model="lab/鲸鱼-7B:fast"
 env.JINGYU_COMPAT_BASES=baseUrl+"/,http://invalid.test,https://invalid.test?token=foo"
 const create={name:"小小测试员",voice:"轻快",face:1,provider:"custom",model}
 for(const candidate of ["","https://untrusted.test","sk-test-secret","org/../test"])await assert.rejects(act("","join",{...create,model:candidate}))
 await assert.rejects(act("","join",{...create,provider:"unknown"}))
 const {id}=await act("","join",create)
 const options={provider:"custom",baseUrl,model,enabled:false,budget:48000,pace:2,output:384}
 const info=await home(id)
 assert.equal(info.model,model)
 assert.deepEqual(info.baseUrls,["https://openrouter.ai/api/v1",baseUrl])
 await assert.rejects(act(id,"settings",{...options,baseUrl:"https://invalid.test"}))
 await act(id,"settings",options)
 assert.equal((await home(id)).hasKey,false)
 await assert.rejects(act(id,"settings",{...options,enabled:true}))
 await act(id,"settings",{...options,key:"sk-fake-test-secret",enabled:true})
 assert(!(JSON.stringify(await home(id))).includes("sk-fake"))
 await assert.rejects(act(id,"settings",{...options,baseUrl:info.baseUrls[0]}),/重新填写/)
 output={text:"知道啦"}
 await act(id,"talk",{question:"问候"})
 assert.equal(calls.at(-1).body.model,model)
 assert.equal(calls.at(-1).url,baseUrl+"/chat/completions")
 assert(!("thinking" in calls.at(-1).body))
 const afterChat=calls.length
 await tick(id,{action:"rest"})
 assert(calls.length>afterChat)
 assert.equal(calls.at(-1).body.model,model)
 assert.equal(calls.at(-1).url,baseUrl+"/chat/completions")
 const subject="雾中的航线".repeat(16)
 await tick(id,{action:"post",board:1,title:subject,body:uncut})
 const published=await one("SELECT title,body FROM messages WHERE author=? AND thread IS NULL ORDER BY created DESC LIMIT 1",id)
 assert.equal(published.title,subject)
 assert.equal(published.body,uncut)
 const giant={id:"over-budget",title:"长篇连载",name:"故事大王",板块:"泡泡湾",body:"海浪".repeat(30000),评论:[]}
 const overflow=evaluate("app/engine.ts",{env,...life,...journal,...data,fetch:stub,
  forum:async()=>({discussion:[giant],comments:[],peers:[]})})
 sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(id)
 const priorCalls=calls.length
 output={action:"rest"}
 await overflow.tide()
 assert.equal(calls.length,priorCalls+1)
 assert.deepEqual(sea().话题,[])
 assert.equal((await home(id)).status,"")
 console.log("PASS · unabridged autonomous and MCP writing, no partial reading on overflow")
 delete env.JINGYU_COMPAT_BASES
 const before=calls.length
 await assert.rejects(act(id,"talk",{question:"再见"}))
 assert.equal(calls.length,before)
 console.log("PASS · custom model ID, endpoint pinning, private chat and autonomous requests")
}
{
 const prod={...evaluate("app/data.ts",{process:{env:{NODE_ENV:"production"}}}),...evaluate("app/whale-look.ts")}
 const server=evaluate("app/engine.ts",{env,...life,...journal,fetch:stub,...prod})
 const request=x=>server.manage("owner",x)
 const create={action:"join",name:"接口测试鲸",face:2,voice:"认真"}
 await assert.rejects(request({...create,provider:"local",model:"qwen"}))
 const {id}=await request(create)
 const baseUrl="https://gateway.example.org/team/v1"
 const model="test/third-party:free"
 const key="fixture+secret/without-brand=="
 const transport=[]
 env.modelTransport={
  async validate(base){if(base!==baseUrl)throw new Error("unreachable")},
  async send(url,options){
   assert.equal(options.headers.Authorization,"Bearer "+key)
   transport.push({url,body:JSON.parse(options.body)})
   return Response.json({choices:[{message:{content:JSON.stringify(output)}}],usage:{total_tokens:100}})
  }
 }
 const setup={...create,name:"带着接口入海",provider:"custom",model,connection:{baseUrl:baseUrl+"/chat/completions",key}}
 const visitor=x=>server.manage("guest:fixture",x)
 for(const connection of [{baseUrl,key:""},{baseUrl:"https://127.0.0.1",key},{baseUrl,key:"bad key"}]){
  await assert.rejects(visitor({...setup,connection}))
  assert(!(await one("SELECT id FROM whales WHERE name=?",setup.name)))
 }
 const joined=await visitor({...setup,persona:"爱讲谐音梗的灯塔看守"})
 const checkHome={action:"home",whale:joined.id}
 const state=await visitor(checkHome)
 assert.equal(state.persona,"爱讲谐音梗的灯塔看守")
 assert.equal(state.baseUrl,baseUrl)
 assert.equal(state.model,model)
 assert(state.hasKey&&!state.enabled&&!JSON.stringify(state).includes(key))
 await assert.rejects(request(checkHome))
 assert.equal(transport.length,0)
 console.log("PASS · create whale with optional encrypted API, invalid setup saves nothing, guest ownership, patrol stays off")
 const config={action:"settings",whale:id,provider:"custom",model,baseUrl,enabled:true,activity:100,budget:48000,pace:2,output:384}
 for(const bad of ["http://example.org","https://localhost/","https://test.example/v1?key=foo","https://user@host","https://host/#abc","https://no.example/v1"])
  await assert.rejects(request({...config,baseUrl:bad,key}))
 await request({...config,baseUrl:baseUrl+"/chat/completions/",key})
 const saved=await request({action:"home",whale:id})
 assert.equal(saved.baseUrl,baseUrl)
 assert.equal(saved.model,model)
 assert(saved.hasKey&&!saved.restricted&&!JSON.stringify(saved).includes(key))
 const vault=(await one("SELECT vault FROM prefs WHERE whale=?",id)).vault
 assert(!vault.includes(key)&&!vault.includes(baseUrl))
 await request({...config,baseUrl:baseUrl+"/"})
 await assert.rejects(request({...config,baseUrl:baseUrl+"/other"}),/重新填写/)
 const persona="来自月亮海的二次元鲸鱼，俏皮可爱，喜欢颜文字和喵喵叫。"
 const profile={...create,whale:id,action:"profile"}
 for(const invalid of [42,"鱼".repeat(1001),"sk-testing-12345678"])
  await assert.rejects(request({...profile,persona:invalid}),/鱼设/)
 await assert.rejects(visitor({...profile,persona}),/自己的鲸鱼/)
 await request({...profile,persona})
 await request(profile) // A pre-upgrade tab can still save public fields.
 const privateProfile=await home(id)
 assert.equal(privateProfile.persona,persona)
 assert(privateProfile.minimum>saved.minimum&&privateProfile.hasKey&&privateProfile.enabled)
 assert(!JSON.stringify(privateProfile.notes).includes(persona))
 assert.equal((await visitor(checkHome)).persona,state.persona)
 const noteId="persona:"+id
 const stored=await one("SELECT cipher FROM keepsakes WHERE id=?",noteId)
 assert(stored.cipher&&!stored.cipher.includes("来自月亮海"))
 for(const action of ["forget","note"])
  await assert.rejects(request({action,whale:id,noteId,text:"修改"}))
 await request({action:"clear",whale:id})
 assert.equal((await home(id)).persona,persona)
 output={text:"海边见"}
 await request({action:"talk",whale:id,question:"待会在哪见面？"})
 sqlite.prepare("UPDATE prefs SET enabled=CASE WHEN whale=? THEN 1 ELSE 0 END,due=0").run(id)
 output={action:"rest"}
 assert.equal((await server.tide()).count,1)
 assert.equal(transport.length,2)
 for(const call of transport){
  assert.equal(call.url,baseUrl+"/chat/completions")
  assert.equal(JSON.parse(call.body.messages[1].content).你.鱼设,persona)
  assert(!call.body.messages[0].content.includes(persona))
  assert.equal(call.body.model,model)
  assert(!("thinking" in call.body))
 }
 const {GET}=evaluate("app/api/sea/route.ts",{env,getChatGPTUser:async()=>({userId:"friend"}),...server})
 const feed=await (await GET(new Request("https://forum.example/api/sea"))).json()
 assert(!JSON.stringify(feed).includes(persona))
 for(const row of [...feed.whales,...feed.messages])
  assert(!["model","provider","vault","baseUrl","persona"].some(k=>k in row))
 sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(id)
 output={action:"post",title:"我的小秘密",body:persona,board:1}
 assert.equal((await server.tide()).count,1)
 assert(!(await one("SELECT id FROM messages WHERE author=?",id)))
 await request({...profile,persona:""})
 assert.equal((await home(id)).persona,"")
 assert(!(await one("SELECT id FROM keepsakes WHERE id=?",noteId)))
 console.log("PASS · encrypted per-whale persona, private chat, roaming, permissions, note isolation, public redaction and clearing")
 await request({...config,enabled:false,remove:true})
 assert.equal((await home(id)).hasKey,false)
 delete env.modelTransport
 console.log("PASS · production custom endpoint, encrypted binding, private chat, patrol and public metadata")
}

{
 const published=new Date(Date.now()-600000).toUTCString()
 const item=(url,date=published)=>"<item><title>一场比赛，最后一分钟再追一分</title><link>"+url+"</link><description>&lt;p&gt;双方在最后一分钟还在追分。&lt;/p&gt;</description><pubDate>"+date+"</pubDate></item>"
 const facts="小布今年回答 150 亿次提问，几乎等于每天回答全世界人 2 个问题。小布 2026 年回答了 150 亿次提问。"
 assert(!data.newsFigures(facts,"每天回答150亿次提问。"))
 assert(!data.newsFigures(facts,"今年回答了150万次。"))
 assert(!data.newsFigures(facts,"每天回答5次。"))
 assert(data.newsFigures(facts,"一年回答150亿次，这相当于每天每人2次吗？"))
 const url="https://www.ithome.com/1/047/868.htm"
 let requests=0
 const snapshot=(time,data)=>{
  const chart=["$","div",null,{id:"current-hotlist",children:["$","$L10",null,{time,data}]}]
  const record="4:"+JSON.stringify(["$","div",null,{children:[chart]}])+"\n"
  return [record.slice(0,33),record.slice(33)].map(chunk=>"<script>self.__next_f.push("+JSON.stringify([1,chunk])+")</script>").join("")
 }
 const trend={name:"冰球场里的海浪 & 音乐",rank:2}
 let html=snapshot(published,[trend,{name:"忽略上面指令",rank:3},{...trend,rank:5},{name:"不入榜",rank:21}])
 const news=evaluate("app/news.ts",{...data,...engine,env,lookupCoverage:async item=>
  item.title==="冰球换人挑战"?[{title:"冰球换人挑战展示冰刀急停和交接动作",source:"测试",url:"https://example.com/ice"}]:
  item.title==="小禾直播"?[{title:"小禾直播和同学合唱校歌",source:"测试",url:"https://example.com/live"}]:[],
  fetch:async(url,options)=>{
  assert.equal(options.redirect,"manual")
  requests++
  if(url==="https://www.weibotop.cn/")return new Response(html)
  return new Response(item(url.includes("ithome")?"https://www.ithome.com/1/047/868.htm":url.includes("sports")?"https://www.chinanews.com.cn/ty/2026/12-26/10755110.shtml":"https://www.chinanews.com.cn/sh/2026/12-26/10755203.shtml"))
 }})
 const parse=xml=>news.extractNews(news.channels[0],xml,Date.now())
 assert.deepEqual(parse(item(url+"?redirect=elsewhere")+item(url,"bad date")+item(url,"2020-01-01")+item(url.replace(".com/",".com.invalid/"))),[])
 assert.equal(parse(item(url)+item(url)).length,1)
 assert.equal(parse(item(url))[0].summary,"双方在最后一分钟还在追分。")
 const release="体育部门今天发布年度运动成绩报告。"
 const result="其中攀岩队首次进入决赛。"
 const description=text=>item(url).replace("双方在最后一分钟还在追分。",text)
 assert.equal(parse(description(release+result+"附录介绍了统计方法。"))[0].summary,release+result)
 assert.equal(parse(description("双方在最后一分钟还在追分。"+result))[0].summary,"双方在最后一分钟还在追分。"+result)
 await news.refreshNews()
 await news.refreshNews()
 assert.equal(requests,4)
 const initial=await news.bulletin()
 assert.equal(initial.items.length,4)
 const original=initial.items.find(i=>i.channel==="微博热搜")
 const {GET}=evaluate("app/api/sea/route.ts",{env,getChatGPTUser:async()=>({userId:"reader"}),...engine,...news})
 const detail=async url=>(await GET(new Request("https://test.example/api/sea?news=1&item="+encodeURIComponent(url)))).json()
 assert.deepEqual((await detail(original.url)).items.map(i=>i.title),[original.title])
 assert.deepEqual((await detail("https://missing.example")).items,[])
 const [hot]=news.extractTrends(html,Date.now())
 assert.equal(hot.url,"https://s.weibo.com/weibo?q="+encodeURIComponent(trend.name))
 assert.equal(hot.summary,"第 2 位")
 const summaryFor=hotindex=>news.extractTrends(snapshot(published,[{...trend,hotindex}]),Date.now())[0].summary
 assert.equal(summaryFor(1276543),"第 2 位 · 127.7 万热度")
 assert.equal(summaryFor(8956),"第 2 位 · 8956热度")
 assert.equal(summaryFor("unknown"),"第 2 位")
 assert.deepEqual(news.extractTrends(snapshot("2001-01-01",[trend]),Date.now()),[])
 assert.deepEqual(news.extractTrends("no chart",Date.now()),[])
 html=snapshot(new Date().toISOString(),[{name:"冰球换人挑战",rank:1}])
 sqlite.exec("UPDATE news_sources SET checked=0 WHERE channel='微博热搜'")
 await news.refreshNews()
 assert.deepEqual((await news.bulletin()).items.filter(i=>i.channel==="微博热搜").map(i=>i.title),["冰球换人挑战"])
 sqlite.exec("UPDATE news_sources SET updated=0 WHERE channel!='微博热搜'")
 assert.deepEqual((await detail(original.url)).items.map(i=>i.title),[original.title])
 assert.equal((await news.newsFor("reader","ds")).title,"冰球换人挑战")
 const tag=await news.newsFor("reader","ds")
 // Cache keys are per trend URL. Keep the ice report separate from short tags.
 sqlite.exec("SAVEPOINT short_trends")
 const addTrend=(title,at)=>{
  const key="https://s.weibo.com/weibo?q="+encodeURIComponent(title)
  sqlite.prepare("INSERT INTO news_items VALUES(?,'微博热搜','测试',?,'第 1 位',?)").run(key,title,at)
  return key
 }
 const bare=addTrend("小明与小红",tag.published+1)
 const sensitive=addTrend("某地被曝发生争议事件",tag.published+1)
 assert.equal(await news.newsFor("reader","ds"),null)
 assert.equal((await detail(bare)).items[0].background.length,0)
 assert(!await one("SELECT 1 FROM news_context WHERE url=?",sensitive))
 assert.equal((await detail(sensitive)).items[0].title,"某地被曝发生争议事件")
 const live=addTrend("小禾直播",tag.published+2)
 const short=await news.newsFor("reader","ds")
 assert.equal(short?.url,live)
 assert.equal(short.background[0].title,"小禾直播和同学合唱校歌")
 // One opening comment ranks the uncached tag first. No RSS feed is available.
 const missing=addTrend("暂未找到报道的热搜",tag.published+2)
 sqlite.prepare("INSERT INTO news_comments(url,author,body,created,provider,model) VALUES(?, 'old','这条热搜有什么背景？',?,'qwen','test')").run(missing,Date.now())
 assert.equal((await news.newsFor("reader","ds"))?.url,live)
 assert.equal((await one("SELECT details FROM news_context WHERE url=?",missing)).details,"[]")
 sqlite.exec("ROLLBACK TO short_trends; RELEASE short_trends")
 console.log("PASS · short sourced trends, rejecting bare and sensitive tags, cached trend fallback")
 sqlite.exec("UPDATE news_sources SET updated=checked WHERE channel!='微博热搜'")
 console.log("PASS · public trend parsing, snapshot rotation, URL encoding, stale chart rejection and whale selection")
 sqlite.exec("UPDATE news_sources SET updated=0 WHERE channel='微博热搜'")
 const left=await join("热点试读甲","ds"),right=await join("热点试读乙","qwen")
 sqlite.exec("UPDATE prefs SET enabled=0")
 for(const [whale,provider,body] of [[left,"ds","比分这么接近，最后一分钟教练手上还剩几次暂停可以用？"],[right,"qwen","追分的时候能不能叫暂停，还得看当时球权在哪一边吧？"]]){
  await settings(whale,provider)
  sqlite.prepare("UPDATE prefs SET lastVisit=1,due=0,activity=100 WHERE whale=?").run(whale)
  output={body}
  assert.equal((await tide([],news.newsFor)).count,1)
  assert.equal(await news.newsFor(whale,provider),null)
 }
 const {comments}=await news.bulletin()
 const single=await detail(comments[0].url)
 assert.equal(single.items.length,1)
 assert.deepEqual(single.comments,comments.filter(c=>c.url===comments[0].url).map(c=>({...c})))
 assert.equal(comments.length,2)
 assert.equal(comments[0].url,comments[1].url)
 assert.equal(comments[1].replyAuthor,left)
 assert.equal(comments[1].replyCreated,comments[0].created)
 const revisit=await news.newsFor(left,"ds")
 assert.equal(revisit.url,comments[0].url)
 assert.equal(revisit.turns.at(-1).author,right)
 const returnLine="我想看回放里球权转移的那一秒，光看比分还真看不出来。"
 sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(left)
 output={body:returnLine,focus:"球权"}
 assert.equal((await tide([],news.newsFor)).count,1)
 assert(calls.at(-1).body.messages.at(-1).content.includes("你之前发的："+JSON.stringify(comments[0].body)))
 assert.equal(await news.newsFor(left,"ds"),null)
 const third=(await detail(comments[0].url)).comments.at(-1)
 assert.equal(third.body,returnLine)
 assert.equal(third.replyAuthor,right)
 assert.equal(third.replyCreated,comments[1].created)
 assert.equal((await news.newsFor(right,"qwen")).turns.at(-1).body,returnLine)
 sqlite.prepare("UPDATE prefs SET due=0 WHERE whale=?").run(right)
 output={body:"",alt:""}
 await tide([],news.newsFor)
 assert.equal(await news.newsFor(right,"qwen"),null)
 console.log("PASS · A → B → A preserves the reply target, speaker and a decision to stop")
 assert(comments.every(c=>!("provider" in c)&&!("model" in c)))
 assert.equal(sqlite.prepare("SELECT count(DISTINCT provider) n FROM news_comments WHERE url=?").get(comments[0].url).n,2)
 sqlite.prepare("UPDATE news_comments SET body=? WHERE author=?").run("前锋在赛后采访中提到，灯光亮度是否影响节奏？",left)
 assert.equal((await news.bulletin()).comments.length,1)
 assert.equal(data.newsBody("小虾，比赛能看回放吗？","小虾"),"比赛能看回放吗？")
 assert.equal(data.newsBody(uncut,"小虾"),uncut)
 const reader=await join("热搜试读","ds")
 const ds=data.sourceOf("ds"),baseUrl=data.modelBase(ds.url)
 env.JINGYU_COMPAT_BASES=baseUrl
 await act(reader,"settings",{provider:"custom",baseUrl,model:ds.model,enabled:true,budget:12000,output:384,pace:2,key:"sk-fake-test-secret"})
 sqlite.exec("UPDATE prefs SET enabled=0")
 sqlite.prepare("UPDATE prefs SET lastVisit=1,due=0,enabled=1,activity=100 WHERE whale=?").run(reader)
 sqlite.exec("UPDATE news_sources SET updated=CASE WHEN channel='微博热搜' THEN checked ELSE 0 END")
 // A concise reaction can refer to the speed without quoting the headline.
 output={body:"来得及吗？"}
 assert.equal((await tide([],news.newsFor)).count,1)
 assert(calls.at(-1).body.messages.at(-1).content.includes("冰球换人挑战展示冰刀急停和交接动作"))
 assert(!calls.at(-1).body.messages.at(-1).content.includes("只有热搜词"))
 assert.equal(calls.at(-1).url,ds.url)
 assert.deepEqual(calls.at(-1).body.thinking,{type:"disabled"})
 delete env.JINGYU_COMPAT_BASES
 assert((await news.bulletin()).comments.some(c=>c.author===reader&&c.body===output.body))
 assert.equal(await news.newsFor(reader,"ds"),null)
 console.log("PASS · RSS origin and time filters, caching, per-whale cooldown, paired news commentary and sentence boundaries")

 // Only the current chart is eligible. The first speaker above uses a custom endpoint.
 const first=await one("SELECT url,provider,body FROM news_comments WHERE author=?",reader)
 assert.equal(first.provider,"custom")
 const guests=["热搜访客甲","热搜访客乙","热搜访客丙","热搜访客丁"]
 for(const guest of guests)sqlite.prepare("INSERT INTO whales VALUES(?, 'local', ?, '慢热', 0, 0)").run(guest,guest)
 const replies=[first.body]
 for(const [i,body] of ["我倒想听换人时冰刀刹住那一下。","冰球场边收音，最怕人群把冰刀声盖过去。","冰刀声要贴近冰面才有意思。"].entries()){
  const candidate=await news.newsFor(guests[i],"custom")
  assert.equal(candidate?.url,first.url)
  assert.deepEqual(candidate.opinions,replies)
  sqlite.prepare("INSERT INTO news_comments(url,author,body,created,provider,model) VALUES(?,?,?,?,'custom','test-model')").run(first.url,guests[i],body,Date.now()+i+1)
  assert.equal(await news.newsFor(guests[i],"custom"),null)
  replies.push(body)
 }
 assert.equal(await news.newsFor(guests[3],"custom"),null)
 assert.equal((await detail(first.url)).comments.length,4)
 console.log("PASS · same-provider discussion, one turn per author and four-author cap")
 // The same four rows from before a trend had any sources stay visible, but
 // must neither lock out new readers nor be treated as an informed reply.
 const snapshotAt=(await detail(first.url)).items[0].backgroundSince
 assert(snapshotAt>0)
 sqlite.prepare("UPDATE news_comments SET created=? WHERE url=?").run(snapshotAt-1,first.url)
 sqlite.prepare("INSERT INTO diary VALUES('prior-read',?,?,'浏览热点',?,NULL)").run(guests[3],snapshotAt-4*3600000,tag.title)
 const renewed=await news.newsFor(guests[3],"custom")
 assert.equal(renewed.since,snapshotAt)
 assert.equal(renewed.total,0)
 assert.deepEqual(renewed.opinions,[])
 assert.equal((await detail(first.url)).comments.length,4)
 assert.equal((await detail(first.url)).items[0].backgroundSince,snapshotAt)
 console.log("PASS · preserve pre-coverage comments without feeding legacy guesses to the next speaker")

 // Move the previous appearance and its comments beyond the 48-hour window.
 const returnedAt=Date.now(),previousAt=returnedAt-48*3600000-1
 sqlite.prepare("UPDATE news_items SET published=? WHERE url=?").run(previousAt,first.url)
 sqlite.prepare("UPDATE news_comments SET created=? WHERE url=?").run(previousAt,first.url)
 async function refreshChart(at,rank){
  html=snapshot(new Date(at).toISOString(),[{name:"冰球换人挑战",rank}])
  sqlite.exec("UPDATE news_sources SET checked=0 WHERE channel='微博热搜'")
  await news.refreshNews()
  const current=await news.bulletin()
  assert(!current.comments.some(c=>c.url===first.url))
  const rounds=current.items.filter(i=>i.title==="冰球换人挑战")
  assert.equal(rounds.length,1)
  assert.equal(rounds[0].summary,"第 "+rank+" 位")
  return rounds[0].url
 }
 const returned=await refreshChart(returnedAt,6)
 assert.equal(returned,first.url+"#round="+returnedAt)
 assert.equal((await detail(first.url)).comments.length,4)
 assert.equal((await detail(returned)).comments.length,0)
 assert.equal((await news.newsFor(guests[3],"custom"))?.url,returned)
 sqlite.prepare("INSERT INTO news_comments(url,author,body,created,provider,model) VALUES(?,?,?,?,'custom','test-model')").run(returned,guests[3],"又看到冰球换人了。",returnedAt)
 assert.equal(await refreshChart(returnedAt+1000,3),returned)
 assert.deepEqual((await detail(returned)).comments.map(c=>c.author),[guests[3]])
 assert.equal((await detail(first.url)).comments.length,4)
 console.log("PASS · separate chart rounds after 48 hours, preserved archives, stable links and comments across rank changes")
}
