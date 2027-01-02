// Read only Riot's loopback Live Client API. Never send player IDs, player
// lists or event payloads over IPC. Losing focus or connectivity is not GameEnd.
// Riot public trust root from https://static.developer.riotgames.com/docs/lol/riotgames.pem
const https=require("node:https")
const fs=require("node:fs")
const path=require("node:path")
const {createHash}=require("node:crypto")
function readGame(){
 return new Promise((resolve,reject)=>{
  const req=https.get("https://127.0.0.1:2999/liveclientdata/allgamedata",
    {ca:fs.readFileSync(path.join(__dirname,"riotgames-ca.crt")),timeout:2800},res=>{
     if(res.statusCode!==200){res.resume();return reject(Error("offline"))}
     let text=""
     res.setEncoding("utf8")
     res.on("error",reject).on("data",part=>{
      text+=part
      if(text.length>2500000)req.destroy(Error("size"))
     }).on("end",()=>{try{resolve(JSON.parse(text))}catch(e){reject(e)}})
    })
  req.on("timeout",()=>req.destroy(Error("timeout"))).on("error",reject)
 })
}
function completed(game){
 const active=game?.activePlayer,players=game?.allPlayers,events=game?.events?.Events
 if(!active?.riotId||!Array.isArray(players)||!Array.isArray(events))return
 const p=players.find(v=>v.riotId===active.riotId)
 const end=events.find(e=>e.EventName==="GameEnd")
 if(!p?.scores||!end||!p.team||!p.championName)return
 const sum=side=>players.reduce((n,q)=>n+((q.team===p.team)===side?q.scores.kills:0),0)
 const ids=[p.riotId,p.riotIdGameName,p.summonerName].filter(Boolean)
 const best=events.reduce((n,e)=>e.EventName==="Multikill"&&ids.includes(e.KillerName)?Math.max(e.KillStreak,n):n,0)
 return {champ:p.championName,sec:Math.floor(end.EventTime??game.gameData.gameTime),
   k:p.scores.kills,d:p.scores.deaths,a:p.scores.assists,allies:sum(true),opponents:sum(false),
   best:Math.min(5,best),result:end.Result==="Win"?"Win":["Lose","Loss"].includes(end.Result)?"Lose":"Unknown"}
}
const keyOf=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex")
function monitor({file,deliver,read=readGame,ready=()=>true}){
 let state={},timer,team="",epoch=0,busy=false
 try{state=JSON.parse(fs.readFileSync(file,"utf8"))||{}}catch{}
 const save=()=>fs.writeFileSync(file,JSON.stringify(state))
 const enabled=()=>!!team&&state.team===team
 function stop(){clearTimeout(timer);epoch++}
 function schedule(delay){
  clearTimeout(timer)
  if(enabled())timer=setTimeout(tick,delay)
 }
 async function tick(){
  if(!enabled()||busy)return
  const run=epoch
  busy=true
  let delay=7000
  try{
   if(!ready())return
   const game=await read()
   delay=1000
   if(epoch!==run||!enabled()||!ready())return
   const result=completed(game)
   if(!result)return
   const key=keyOf(result)
   if(key===state.last)return
   state.last=key
   save()
   deliver(result)
  }catch{/* No running game, no valid stats or no permission. */}
  finally{busy=false;schedule(epoch===run?delay:100)}
 }
 return {stop:()=>{team="";stop()},enabled,tick,
  roster(ids){
   const next=ids.length>=2?keyOf([ids[0],...ids.slice(1).sort()]):""
   if(next===team)return
   stop();team=next;schedule(100)
  },
  toggle(on){stop();state.team=on?team:"";save();schedule(100)}
 }
}
module.exports={completed,monitor,readGame}
