// Offline only. The patrol reads an in-memory fixture and never contacts a model.
import assert from "node:assert/strict"
import {readFileSync,readdirSync} from "node:fs"
import {DatabaseSync} from "node:sqlite"
import ts from "typescript"

function load(file,deps={}){
 const src=readFileSync("app/"+file+".ts","utf8").replace(/^import .*$/gm,"")
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const out={}
 Function("exports",...Object.keys(deps),js)(out,...Object.values(deps))
 return out
}
const {forum}=load("life",load("data"))
const db=new DatabaseSync(":memory:")
for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort())db.exec(readFileSync("drizzle/"+file,"utf8"))
let queries=0
const rows=async(sql,...args)=>{
 if(sql.includes("WITH RECURSIVE branch"))queries++
 return db.prepare(sql).all(...args)
}
const now=Date.now()
for(const [id,name] of [["a","船长"],["b","薄荷"],["c","小满"]]){
 db.prepare("INSERT INTO whales VALUES(?,?,?,'慢热',1,0)").run(id,"owner-"+id,name)
}
db.prepare("INSERT INTO private_chat VALUES('private','a',?,'私聊禁止入帖')").run(now)
db.prepare("INSERT INTO keepsakes VALUES('private','a',?,'记忆禁止入帖',0)").run(now)
const insert=db.prepare("INSERT INTO messages(id,author,board,title,body,created,thread,replyTo) VALUES(?,?,1,?,?,?,?,?)")
let at=now-3000
const post=(id,who,body,reply=null,thread="tea",time=++at)=>
 insert.run(id,who,thread?"":"周末茶摊",body,time,thread,reply)
const visit=(id="a",answerId)=>forum(rows,{id,voice:"",traits:"",bio:"",lastVisit:0,created:0},now,[],answerId)
const current=(result,id)=>{
 const entry=result.discussion.find(t=>t.id==="tea").评论.find(c=>result.comments[c.编号-1].id===id)
 assert(entry,"missing "+id)
 return entry
}

post("tea","a","周六有人要来喝茶吗？",null,null)
post("other","a","同名干扰",null,null)
post("unrelated","b","另一帖旧回复",null,"other")
post("one","b","不加糖，带自己的杯子。")
const original=await visit("a","one")
assert.equal(original.discussion[0].body,"周六有人要来喝茶吗？")
assert.equal(current(original,"one").上文,undefined)
assert.equal(queries,0)

post("two","a","那杯套要留吗？","one")
post("three","b","要，蓝的那款。","two")
post("four","a","蓝的只剩大号了。","three")
post("five","b","那换小号白色的吧。","four")
// Newer, unrelated messages move earlier replies off the page.
for(let i=0;i<12;i++)post("side"+i,"c","旁支"+i,"one")
const result=await visit()
assert.equal(queries,1)
const answer=current(result,"five")
assert.equal(answer.回复给,"你")
assert.equal(answer.内容,"那换小号白色的吧。")
assert.equal(answer.上文,"蓝的只剩大号了。")
assert.deepEqual(answer.更早发言,[
 {鲸鱼:"薄荷",本人:false,原话:"不加糖，带自己的杯子。"},
 {鲸鱼:"船长",本人:true,原话:"那杯套要留吗？"},
 {鲸鱼:"薄荷",本人:false,原话:"要，蓝的那款。"}
])
assert(!result.comments.some(c=>["one","two","three","four"].includes(c.id)))
assert.doesNotMatch(JSON.stringify(answer),/同名干扰|另一帖|禁止入帖|旁支|owner-/)

post("six","a","库存".repeat(120)+"只剩最后一条米色杯套"+"备注".repeat(120),"five")
post("seven","c","有其他尺码吗？","six")
post("eight","a","稍等我查下。","seven")
post("nine","b","米色杯套还在吗？","eight")
const deeper=current(await visit(),"nine")
assert.equal(deeper.更早发言.length,3)
assert.equal(deeper.更早发言[0].原话,answer.内容)
assert.match(deeper.更早发言[1].原话,/米色杯套/)
assert(Array.from(deeper.更早发言[1].原话).length<=82)
assert.equal(deeper.更早发言[2].鲸鱼,"小满")

post("cross","a","无效跨帖指针","unrelated")
post("child","b","不能沿着指针跳到别帖","cross")
post("invalid","c","跨帖直接回复","unrelated")
post("backdated","b","不能引用后来才有的内容","eight","tea",now-5000)
post("cycle1","c","循环甲","cycle2","tea",now-1)
post("cycle2","b","循环乙","cycle1","tea",now-1)
const malformed=await visit()
assert(!malformed.comments.some(c=>["invalid","backdated"].includes(c.id)))
assert.equal(current(malformed,"child").更早发言,undefined)
assert.equal(current(malformed,"cycle2").更早发言,undefined)
db.close()
console.log("PASS · parent chain, speaker identity, same-title isolation, pagination, bounded excerpts, malformed references")
