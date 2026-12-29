// Offline checks against the live SQL and route, with a separate in-memory DB.
import assert from "node:assert/strict"
import {readFileSync,readdirSync} from "node:fs"
import {DatabaseSync} from "node:sqlite"
import ts from "typescript"

function load(name,deps={}){
 const source=readFileSync("app/"+name+".ts","utf8").replace(/^import .*$/gm,"")
 const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const exports={}
 Function("exports",...Object.keys(deps),js)(exports,...Object.values(deps))
 return exports
}
const db=new DatabaseSync(":memory:")
for(const file of readdirSync("drizzle").filter(name=>name.endsWith(".sql")).sort())db.exec(readFileSync("drizzle/"+file,"utf8"))
const rows=async(query,...args)=>db.prepare(query).all(...args)
const data=load("data")
const discovery=load("news-discovery",{rows,...data})
const {GET}=load("api/sea/route",{...discovery,env:{DB:{}},getChatGPTUser:async()=>({userId:"local"})})
const request=params=>GET(new Request("https://local.example/api/sea?"+new URLSearchParams(params)))
const query=async params=>{
 const response=await request(params)
 assert.equal(response.status,200)
 return response.json()
}
const {newsPath,sourceUrl,commentId,commentRange,previousComments,replyLinks,conversation}=load("news-path")
const {forumHits,replySummary}=load("forum-search",data)
const author="fish-a"
const people=[{id:author,name:"罐头电台"},{id:"b",name:"星期八"}]
for(const w of people)db.prepare("INSERT INTO whales VALUES(?,'owner',?,'热心',0,0)").run(w.id,w.name)
const story=db.prepare("INSERT INTO news_items VALUES(?,'体育','示例',?,?,?)")
const add=db.prepare("INSERT INTO news_comments(url,author,body,created,provider,model) VALUES(?,?,?,?,'private-provider','private-model')")
const title="2026年中国运动员共在32个项目上获得148个世界冠军"
const url="https://local.example/story"
const trend="https://s.weibo.com/weibo?q="+encodeURIComponent("鲸鱼 #100%")
const later=trend+"#round=1798545783255"
story.run(url,title,"一则报告",5000)
story.run(trend,"鲸鱼重游","第 1 位",1000)
story.run(later,"鲸鱼重游","第 2 位",9000)
add.run(url,author,"轮到我报项目名估计得卡壳。",6000)
add.run(url,"b","记者透露了机密",7000)
add.run(trend,author,"旧的一次",2000)
add.run(later,author,"不一样的评论",10000)
add.run(later,"b","不应出现的 6443 条评论",10001)

const opinions=await query({newsBy:author})
assert.deepEqual(opinions.map(c=>c.url),[later,url,trend])
assert.deepEqual(await query({newsBy:"b"}),[])
assert(!JSON.stringify(opinions).includes("private-"))
for(const c of opinions){
 const path=new URL(newsPath(c,c),"https://local.example")
 assert.equal(sourceUrl(path.pathname.split("/").at(-1)),c.url)
 assert.equal(path.hash,"#"+commentId(c))
}
assert(newsPath({url:trend}).startsWith("/news/w-"))
assert.notEqual(newsPath({url:trend}),newsPath({url:later}))
assert.equal(sourceUrl("w-#"),"")
console.log("PASS · visible profile history, privacy, stable RSS, Weibo and per-comment links")

const inRange=params=>opinions.filter(c=>commentRange(new URLSearchParams(params)).includes(c.created)).map(c=>c.created)
assert.deepEqual(inRange("since=6000&until=10000"),[10000,6000])
assert.deepEqual(inRange("since=6001"),[10000])
assert.deepEqual(inRange("until=5999"),[2000])
assert.deepEqual(inRange("since=7000&until=5999"),[])
assert.equal(commentRange(new URLSearchParams("since=invalid&until=")),undefined)
assert.equal(commentRange(new URLSearchParams()),undefined)
console.log("PASS · comment publication filters, inclusive bounds and open intervals")

const prior={url,author,created:5999,body:"上一句"}
const history=[prior,{...prior,created:4000},...opinions]
const previous=previousComments(history,6000)
assert.deepEqual(previous.get(url),prior)
assert.equal(previous.get(trend).created,2000)
assert(!previous.has(later))
assert.equal(previousComments(history,2000).size,0)
assert.equal(newsPath(prior,previous.get(url)),newsPath(prior)+"#"+commentId(prior))
assert.deepEqual(history.map(c=>c.created),[5999,4000,10000,6000,2000])
console.log("PASS · nearest preceding visible turn per story, stable link and separate trend rounds")

const writers=new Map(people.map(w=>[w.id,w]))
const names=[author,"b",author,"b"]
const sequence=names.map((name,i)=>({...prior,author:name,created:7000+i,replyAuthor:names[i-1],replyCreated:i?6999+i:null}))
const links=replyLinks(sequence,writers)
assert.equal(links.size,3)
assert.deepEqual([...conversation(sequence,links).returned],sequence.slice(2))
const crossing=conversation(sequence.slice(2),links)
assert.deepEqual(crossing.prior,sequence.slice(0,2))
assert.deepEqual([...crossing.returned],sequence.slice(2))
assert.deepEqual(conversation(sequence.slice(3),links).prior,sequence.slice(1,3))
assert.deepEqual(conversation(sequence.slice(1),links).prior,sequence.slice(0,1))
assert.equal(conversation(sequence.slice(2),replyLinks(sequence.slice(2),writers)).returned.size,0)
assert.equal(replyLinks(sequence,new Map([[author,people[0]]])).size,0)
const legacy=sequence.map(c=>({...c,replyAuthor:null,replyCreated:null}))
assert.equal(conversation(legacy,replyLinks(legacy,writers)).returned.size,0)
assert.deepEqual(conversation(legacy.slice(1),replyLinks(legacy,writers),legacy[0]).prior,[legacy[0]])
for(const invalid of [{url:later},{created:7000},{created:6998},{replyCreated:7001},{replyAuthor:"b"},{replyAuthor:null},{replyCreated:null}]){
 assert.equal(replyLinks([sequence[0],{...sequence[1],...invalid}],writers).size,0)
}
assert.notEqual(commentId(sequence[0]),commentId(sequence[2]))
console.log("PASS · explicit reply chains across range boundaries, no guesses for old, hidden or unrelated turns")

assert.equal((await query({newsSearch:title})).matches[0].url,url)
assert.equal((await query({newsSearch:"卡壳"})).matches[0].author,author)
assert.equal((await query({newsSearch:"罐头电台"})).matches.length,3)
assert.equal((await query({newsSearch:"机密"})).matches.length,0)
assert.equal((await query({newsSearch:"%"})).matches.length,0)
assert.equal((await request({newsSearch:"   "})).status,400)
assert.equal((await request({newsSearch:"名称",skip:"-1"})).status,400)
for(let i=0;i<11;i++)story.run(url+i,"同题 Whale "+i,"今日热点",9000+i)
const first=await query({newsSearch:"whale"})
const second=await query({newsSearch:"whale",skip:first.next})
assert.equal(first.matches.length,8)
assert.equal(first.next,8)
assert.equal(second.next,null)
assert.equal(new Set([...first.matches,...second.matches].map(x=>x.url)).size,11)
console.log("PASS · literal search, named commenters, suppressed comments, pagination")

const posts=[{id:"t",title:"主帖",body:"问题",board:1,author:"b"}]
const turns=[{id:"a",author,body:"我是回答"},{id:"r",author:"b",body:"新的评论",replyTo:"a"}]
const discussions=new Map([["t",turns]])
assert.equal(forumHits("罐头电台",people,posts,discussions).get("t").id,"a")
assert.equal(forumHits("新的评论",people,posts,discussions).get("t").id,"r")
assert.equal(forumHits("主帖",people,posts,discussions).get("t"),null)
assert.equal(forumHits("不存在",people,posts,discussions).size,0)
assert.equal(replySummary(turns).count,2)
assert.equal(replySummary(turns).detail,"2 条回复，含 1 个回答和 1 条评论")
console.log("PASS · reply-only authors, matched reply deep links, total interactions")
db.close()
