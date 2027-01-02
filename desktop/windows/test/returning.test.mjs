import test from "node:test"
import assert from "node:assert/strict"
import {mkdtempSync,readFileSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {returning} from "../returning.cjs"
import {completed,monitor} from "../league.cjs"
import {Modes} from "../mode.cjs"
import {School,recallTeam} from "../school.mjs"

function session(t){
 t.mock.timers.enable({apis:["setTimeout","Date"],now:1000000})
 const rows=[],events=returning(x=>rows.push(x))
 return {rows,...events,tick:ms=>t.mock.timers.tick(ms)}
}
test("focus bounce never comments over a game or declares a result",t=>{
 const s=session(t)
 s.pause("delta");s.tick(45000);s.resume();s.tick(1300);s.pause("delta");s.tick(6000)
 assert.deepEqual(s.rows,[])
 s.resume();s.tick(4500)
 assert.deepEqual(s.rows,[{reunion:"delta"}])
 s.pause("delta");s.tick(36000);s.resume();s.tick(6000)
 assert.equal(s.rows.length,1)
})
test("short hides are silent, unknown returns greet, activity resumes with the last known category",t=>{
 const s=session(t)
 s.pause();s.tick(2500);s.resume();s.tick(4600);assert.equal(s.rows.length,0)
 s.pause();s.tick(31000);s.resume();s.tick(4600)
 s.pause("sheet");s.tick(200000);s.pause("code");s.tick(35000);s.resume();s.tick(4600)
 assert.deepEqual(s.rows,[{reunion:"unknown"},{reunion:"code"}])
 s.pause("game");s.tick(180000);s.resume();s.reset();s.tick(5000);assert.equal(s.rows.length,2)
})
test("only confirmed game end replaces a greeting, including after a delayed end",t=>{
 const s=session(t)
 s.pause("lol");s.tick(61000);s.resume();s.tick(2000);s.result({k:2});s.tick(5000)
 assert.deepEqual(s.rows,[{match:{k:2}}])
 s.pause("lol");s.tick(33000);s.result({k:4});s.tick(9000);assert.equal(s.rows.length,1)
 s.resume();s.tick(5000);assert.deepEqual(s.rows.at(-1),{match:{k:4}})
})
const game={activePlayer:{riotId:"private#9"},allPlayers:[
 {riotId:"private#9",riotIdGameName:"private",team:"A",championName:"潮汐海灵",scores:{kills:3,deaths:2,assists:1}},
 {team:"A",scores:{kills:2}},{team:"B",scores:{kills:9}}
],events:{Events:[{EventName:"Multikill",KillStreak:2,KillerName:"private"},{EventName:"GameEnd",Result:"Win",EventTime:990.9}]}}
test("stats exclude names and distinguish team kills from the actual outcome",()=>{
 assert.equal(completed({...game,events:{Events:[]}}),undefined)
 assert.deepEqual(completed(game),{champ:"潮汐海灵",sec:990,k:3,d:2,a:1,allies:5,opponents:9,best:2,result:"Win"})
})
test("no calls before consent, no duplicate across restart and no result after changing team",async t=>{
 const dir=mkdtempSync(join(tmpdir(),"jingyu-match-"))
 const file=join(dir,"review.json"),rows=[]
 let reads=0
 const opts={file,read:async()=>{reads++;return game},deliver:x=>rows.push(x)}
 const proc=monitor(opts),next=monitor({...opts,read:()=>Promise.reject(Error())})
 t.after(()=>{proc.stop();next.stop();rmSync(dir,{recursive:true,force:true})})
 proc.roster(["p","q"]);await proc.tick();assert.equal(reads,0)
 proc.toggle(true);await proc.tick();await proc.tick();proc.stop()
 assert.equal(rows.length,1)
 assert.ok(!readFileSync(file,"utf8").includes("private"))
 const restarted=monitor(opts);restarted.roster(["p","q"]);await restarted.tick();restarted.stop()
 next.roster(["p","q"]);await next.tick()
 next.roster(["p","r"]);assert.equal(next.enabled(),false)
 assert.equal(rows.length,1)
})
test("native activity tags stay internal to desktop and preserve auto hide",()=>{
 const m=new Modes("",()=>{})
 m.sample("game|delta");assert.equal(m.tag,"delta");assert.equal(m.blocked,true)
 assert(!JSON.stringify(m.status()).includes("delta"))
 m.stop()
})
test("return belongs to exact team with automatic chat, independent of screen access",()=>{
 const ctx={automatic:true,owner:"a",ui:{chat:{model:{revision:"v1"}},pet:{id:"a"}},visibleMembers:[{pet:{id:"b"}},{pet:{id:"c"}}],turn:1,free:true}
 const payload={ids:["a","b","c"],reunion:"delta"}
 const rounds=[]
 ctx.begin=(...args)=>rounds.push(args)
 const run=()=>{School.prototype.welcome.call(ctx,payload);School.prototype.greet.call(ctx,Date.now())}
 run()
 assert.equal(rounds[0][0][0].pet.id,"b")
 assert.equal(rounds[0][3].reunion,"delta")
 ctx.automatic=false;run();ctx.automatic=true;ctx.ui.quiet=true;run();ctx.ui.quiet=false;ctx.visibleMembers.pop();run()
 assert.equal(rounds.length,1)
 const map=new Map(),store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}
 const history=recallTeam("a",payload.ids,store)
 history.heard("b","回来啦？",undefined,{key:"page.reunion",label:"又见面啦"})
 const saved=recallTeam("a",payload.ids,store)
 assert.equal(saved.archive.length,1);assert.deepEqual(saved.past,[])
})
