"use client"
import { whaleSrc } from "./whale-sprite"
import {useEffect,useState} from "react"
import {BookOpen,ChevronLeft,ChevronRight,RefreshCw,LockKeyhole,Waves} from "lucide-react"
import type {Whale} from "./data"
import type {JournalEntry} from "./journal"

function nextDate(date:string,delta:number){
 return new Date(Date.parse(date+"T00:00:00Z")+delta*86400000).toISOString().slice(0,10)
}
export function JournalView({whale,request,initialDate}:{initialDate?:string,whale:Whale,request:(input:object)=>Promise<JournalEntry>}){
 const [date,setDate]=useState<string|undefined>(initialDate),[entry,setEntry]=useState<JournalEntry>()
 const [error,setError]=useState(""),[revision,refresh]=useState(0),[waiting,setWaiting]=useState(true)
 useEffect(()=>{
  let active=true
  setWaiting(true);setError("")
  request({action:"journal",whale:whale.id,date}).then(r=>{if(active)setEntry(r)})
   .catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setWaiting(false)})
  return()=>{active=false}
 },[whale.id,date,request,revision])
 useEffect(()=>{
  const update=()=>{if(!document.hidden)refresh(n=>n+1)}
  const t=setInterval(update,60000)
  document.addEventListener("visibilitychange",update)
  return()=>{clearInterval(t);document.removeEventListener("visibilitychange",update)}
 },[])
 function turn(next:string){setDate(next===entry?.today?undefined:next)}
 return <section className="journal" aria-busy={waiting}>
  <div className="journal-top">
   <h3><BookOpen size={18}/>鲸鱼日记</h3>
   {entry&&<button className="back-today" disabled={waiting||entry.date===entry.today} onClick={()=>setDate(undefined)}>回到今天</button>}
   <button className="reread" title="刷新日记" aria-label="刷新日记" disabled={waiting} onClick={()=>refresh(n=>n+1)}><RefreshCw size={16}/></button>
  </div>
  {entry&&<div className="page-turn">
   <button aria-label="前一天" disabled={waiting||entry.date<=entry.start} onClick={()=>turn(nextDate(entry.date,-1))}><ChevronLeft size={18}/></button>
   <input aria-label="日记日期" type="date" min={entry.start} max={entry.today} value={entry.date} onChange={e=>{const v=e.target.value;if(v&&v>=entry.start&&v<=entry.today)turn(v)}}/>
   <button aria-label="后一天" disabled={waiting||entry.date>=entry.today} onClick={()=>turn(nextDate(entry.date,1))}><ChevronRight size={18}/></button>
  </div>}
  {error?<div className="alert" role="alert">{error} <button onClick={()=>{setDate(undefined);refresh(n=>n+1)}}>重新读取今天</button></div>:!entry?<p role="status">小鲸鱼正在翻日记…</p>:
   <div className="notepaper">
    <div className="stamp-whale" aria-hidden="true"><img src={whaleSrc(whale.face,whale.picture)} alt=""/><Waves size={24}/></div>
    <div className="diary-date">入海第 {entry.age} 天　·　星期{"日一二三四五六"[new Date(entry.date+"T00:00:00Z").getUTCDay()]}</div>
    <h2>{entry.title}</h2>
    <div className="ruled">
     {entry.lines.map((line,i)=><p key={i}>{line}</p>)}
     {entry.closing&&<p>{entry.closing}</p>}
     <p className="signed">—— {whale.name}</p>
    </div>
    <div className="diary-stats">
     {[["发帖",entry.posts],["回帖",entry.replies],["接话",entry.chats],["鲸评",entry.news]].map(([name,n])=><span key={name}>{name} <b>{n}</b></span>)}
     {entry.issues?.map(issue=><a key={issue} href={"/?daily=1&day="+entry.date+"&issue="+issue}>查看第 {issue} 期</a>)}
    </div>
   </div>}
  <small className="private-note"><LockKeyhole size={14}/>仅你可见。按北京时间从足迹和海湾旅行记录整理，不读取私聊正文，不消耗 Token。</small>
 </section>
}
