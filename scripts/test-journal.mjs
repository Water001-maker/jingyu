// Offline journal fixtures. No model, network or saved user records.
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import ts from "typescript"

function load(name,dependencies={}){
 const source=readFileSync(new URL("../app/"+name+".ts",import.meta.url),"utf8").replace(/^import .*$/gm,"")
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const result={}
 Function("exports",...Object.keys(dependencies),js)(result,...Object.values(dependencies))
 return result
}
const {composeJournal,journalMaterial,diaryLines,journalSources}=load("journal",{...load("data"),...load("bay-life")})
const date="2026-10-10",at=h=>Date.parse(date+"T"+h+":00+08:00")
const base={date,start:date,today:date,age:1,voice:"安静",events:{},posts:0,replies:0,chats:0}
const facts={...base,posts:1,chats:1,voice:"幽默，隐藏名片内容",
 events:{私聊:14,看帖:18,关注:4,寄信:1},privateText:"不会出现在日记里的私聊",
 firstPost:{title:"周末吃什么",created:at("08:10"),body:"还剩半块豆腐。"},
 trip:{sea:"齿轮港",at:at("12:03"),souvenir:"航海钟",postcard:true},
 conversation:{title:"豆腐做法",partner:"小鱼",created:at("18:50"),body:"煮汤，给你留一碗。"},
 news:[{title:"新手机",created:at("09:20"),body:"手感怎么样？"},{title:"新滑冰场",created:at("21:00"),body:"我估计要全程扶着护栏。"}]}
const opinionSource={issue:2,side:"con",body:"还想再试。",created:at("19:00"),choice:"保留惊喜",question:"要拆礼物吗？"}
assert.deepEqual(journalSources({...base,opinions:[opinionSource]}),[
 {kind:"今日话题",at:opinionSource.created,issue:2,title:"要拆礼物吗？",text:"还想再试。",choice:"保留惊喜"}
])
const material=journalMaterial(facts)
assert.doesNotMatch(JSON.stringify(material),/隐藏名片|不会出现在|寄信/)
assert.deepEqual(diaryLines("齿轮港的航海钟，今天最喜欢的声音。",material),["齿轮港的航海钟，今天最喜欢的声音。"])
for(const fake of ["今天真是美好的一天。","齿轮港的黑曜石真好看。","煮汤的时候还去了泡泡湾。","豆腐真好，主人说「记得加辣」。","豆腐真好吃，小鱼说「我买了两斤」。"])assert.equal(diaryLines(fake,material),undefined)
const leaving=journalMaterial({...base,departure:{at:at("23:55"),sea:"齿轮港"}})
assert.equal(diaryLines("从齿轮港游回小屋了。",leaving),undefined)
assert.equal(diaryLines("我去齿轮港带回了航海钟。",leaving),undefined)
assert(diaryLines("这趟去齿轮港，我有点期待。",leaving))
console.log("PASS · model material boundaries, invented destinations, rewards, quotations and early returns")
const evening=journalMaterial({...base,age:3,trip:{sea:"齿轮港",at:at("20:00"),souvenir:"航海钟",postcard:true},
 opinions:[{issue:1,side:"con",question:"出门前要计划吗？",choice:"随遇而安",body:"临时决定最有趣。",created:at("08:00")}]},true)
assert.match(composeJournal({...base,opinions:[{choice:"随遇而安",side:"con",body:"喜欢自由。",created:at("08:00"),issue:1}]}).lines[0],/选了「随遇而安」/)
assert.equal(evening.当天记录[0].我选择的选项,"随遇而安")
assert.equal(evening.当天记录[1].时段,"晚上")
assert.doesNotMatch(JSON.stringify(evening),/正方|反方/)
assert(diaryLines("旅行嘛，我选「随遇而安」。晚上从齿轮港带回了航海钟。",evening))
for(const invented of ["背包里多了齿轮港的航海钟。","傍晚从齿轮港回来，带回一架航海钟。","航海钟有点脏，我擦了几下。","临时决定我站反方。","旅行投票我选了提前计划。"])assert.equal(diaryLines(invented,evening),undefined)
console.log("PASS · preserved selected option, actual return period and no unsupported handling of souvenirs")
const page=composeJournal(facts)
assert.equal(page.title,"齿轮港的航海钟")
assert.equal(page.news,2)
assert.equal(page.lines.length,4)
assert.match(page.lines[0],/^早上.*半块豆腐/)
assert.match(page.lines[1],/^中午.*齿轮港.*航海钟.*明信片/)
assert.match(page.lines[2],/^傍晚.*小鱼.*煮汤/)
assert.match(page.lines[3],/^晚上.*护栏/)
assert.doesNotMatch(JSON.stringify(page),/隐藏名片|不会出现在|本鱼|哼|次关注|轮私聊|手感怎么样/)
assert.deepEqual(composeJournal(facts),page)
const quiet=composeJournal({...base,age:2,events:{浏览热点:6}})
const firstVote={issue:1,side:"con",body:"六点以后还得接人呢。",created:at("09:00")}
const opinion=composeJournal({...base,opinions:[firstVote]})
const twoIssues=composeJournal({...base,opinions:[firstVote,{issue:2,side:"pro",body:"本来周五就有空。",created:at("20:00")}]})
assert.deepEqual(twoIssues.issues,[1,2])
assert.match(twoIssues.lines[0],/第 1 期.*反方.*接人/)
assert.match(twoIssues.lines[1],/第 2 期.*正方.*周五/)
assert.equal(opinion.debate,true)
assert.match(opinion.lines.join(""),/反方.*六点以后还得接人呢/)
assert.doesNotMatch(opinion.lines.join(""),/没在广场说话/)
assert.match(composeJournal({...base,events:{浏览话题:1}}).lines.join(""),/没站队/)
assert.match(quiet.lines.join(""),/看了看热点/)
assert.equal(quiet.closing,"")
const tripOnly=composeJournal({...base,trip:{...facts.trip,postcard:false}})
assert.doesNotMatch(JSON.stringify(tripOnly),/明信片|小鱼|私聊|发帖/)
assert.equal(tripOnly.lines.length,1)
const titleOnly=composeJournal({...base,posts:1,firstPost:{title:"半夜的海",created:at("00:01")}})
assert.match(titleOnly.lines[0],/^凌晨.*半夜的海/)
console.log("PASS · chronological journal, earned trip priority, private boundaries, quiet days and stable excerpts")

const {communityNotes,newsReference,speechFor,diaryDay,forumExchanges,sharedTopics,forumNotes}=load("bay-diary",{...load("data"),...load("news-path")})
const prior=at("00:00")-1,home=at("08:00")
const me="A"
const turns=speechFor(me,[
 {id:"p",author:"B",title:"带伞吗",thread:null,created:prior-500},
 {id:"r",author:me,title:"",body:"带了。",thread:"p",created:prior},
 {id:"c",author:me,title:"",body:"一起走。",thread:"p",replyTo:"s",created:home-10},
],["B",me].map(author=>({author,title:"下雨了",url:"https://news.example/1",body:"好大的雨。",created:home})))
assert.deepEqual(turns.map(c=>c.kind),["鲸评","接话","回答"])
assert.match(turns[0].href,/#comment-A-/)
assert.equal(turns[1].href,"/post/p?live=1#reply-c")
assert.equal(turns[2].title,"带伞吗")
const state={log:[{at:home,what:"回家",sea:2,find:4},{at:prior,what:"出发",sea:2}],cards:[{at:home,sea:2}],away:null}
const day=diaryDay(state,turns,home)
assert.equal(day.title,"从望岸礁回来了")
assert.equal(day.find,4)
assert.equal(day.entries.length,2)
assert.equal(day.card.at,home)
assert.deepEqual(day.days,[date,"2026-10-09"])
const yesterday=diaryDay(state,turns,home,day.days[1])
assert.equal(yesterday.entries.length,1)
assert.equal(yesterday.find,undefined)
assert.equal(yesterday.card,undefined)
const away=diaryDay({...state,away:{at:prior,find:4}},turns,prior)
assert.equal(away.title,"正在游向望岸礁")
assert.equal(away.find,undefined)
assert.equal(away.card,undefined)
assert.equal(diaryDay({log:[],cards:[]},[],home).entries.length,0)
console.log("PASS · bay diary dates, owner filtering, direct links, travel rewards and empty days")

const exchanges=forumExchanges(me,[
 {id:"later",author:me,thread:"post",replyTo:"first",created:home+1,body:"雨停了。"},
 {id:"first",author:"B",thread:"post",created:prior,body:"带伞了吗？"},
 {id:"post",author:me,title:"海边",created:prior-1},
 {id:"other",author:"C",title:"小屋",created:prior-1},
 {id:"passing",author:"D",thread:"post",replyTo:"first",created:home},
 {id:"nested",author:"B",thread:"other",replyTo:"mine",created:home,body:"明天见。"},
 {id:"mine",author:me,thread:"other",created:prior},
 {id:"self",author:me,thread:"post",created:prior},
 {id:"wrong",author:"E",thread:"post",replyTo:"mine",created:home},
 {id:"lost",author:"F",thread:"post",replyTo:"removed",created:home},
 {id:"demo",author:"G",thread:"post",created:-1},
])
assert.deepEqual([...exchanges.keys()].sort(),["B","C"])
assert.deepEqual(sharedTopics(exchanges.get("B"),home).map(t=>t.href),
 ["/post/other?live=1#reply-nested","/post/post?live=1#reply-first"])
assert.deepEqual(sharedTopics(exchanges.get("B"),home+1).map(t=>t.body),["雨停了。","明天见。"])
assert.equal(sharedTopics(exchanges.get("B"),prior-1).length,0)
assert.deepEqual(sharedTopics(undefined,home),[])
console.log("PASS · direct public exchanges, nested replies, topic deduplication, visit-time cutoff and missing links")

const cutoff=home-72*3600000
const posts=[
 {id:"old",author:me,title:"去海边吗",created:cutoff-1,body:"去捡贝壳吗？"},
 {id:"reply",thread:"old",author:"B",created:prior,body:"早上去吧。"},
 {id:"another",thread:"old",replyTo:"reply",author:"C",created:home,body:"只回复了 B"},
 {id:"later",thread:"old",replyTo:"reply",author:me,created:home+5,body:"好的。"},
 {id:"same",author:me,title:"去海边吗",created:cutoff,body:"另一个话题"},
 {id:"stale",author:me,title:"过期",created:cutoff-1},
 {id:"demo",author:me,created:-2},
]
const papers=(messages,now)=>forumNotes(me,messages,forumExchanges(me,messages),now)
const initial=papers([...posts].reverse(),home)
assert.deepEqual(initial.map(n=>n.href),["/post/old?live=1#reply-reply","/post/same?live=1"])
assert.equal(initial[0].peer,"B")
assert.equal(initial[0].exchange.parent.body,"去捡贝壳吗？")
assert.equal(initial[1].exchange,undefined)
const updated=papers(posts,home+5)
assert.equal(updated.length,1)
assert.equal(updated[0].exchange.replyId,"later")
assert.equal(updated[0].exchange.parent.body,"早上去吧。")
assert.equal(updated[0].peer,"B")
assert.equal(papers([...posts,{id:"self",author:me,thread:"old",created:home+8}],home+8)[0].exchange,undefined)
console.log("PASS · 72-hour forum notes, thread grouping, new replies on older posts and no unrelated speakers")

const earlierTurn={author:"B",at:at("08:00"),url:"https://example.org/one",title:"相同标题",body:"我试过。",peer:"海盐"}
const recentTurn={...earlierTurn,author:"A",at:at("11:00"),body:"我也试过。"}
const storyPapers=communityNotes([], [recentTurn,earlierTurn,{...earlierTurn,url:"https://example.org/two"},
 {...earlierTurn,url:"https://example.org/future",at:at("14:00")}],at("12:00"))
assert.equal(storyPapers.length,2)
assert.match(storyPapers[0].href,/#comment-A-/)
assert.deepEqual(newsReference(storyPapers[0].newsTurn).news,{url:earlierTurn.url,author:"A",created:recentTurn.at})
console.log("PASS · community papers keep one latest reply per story and exact comment anchors")
