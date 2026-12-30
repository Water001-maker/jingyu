"use client"
import {whaleSrc} from "./whale-sprite"
import {useEffect,useState,useRef} from "react"
import {BookOpen,ChevronLeft,ChevronRight,RefreshCw,LockKeyhole,Waves,Feather} from "lucide-react"
import {clockOf,type Whale} from "./data"
import type {JournalEntry} from "./journal"

function nextDate(date:string,delta:number){
 return new Date(Date.parse(date+"T00:00:00Z")+delta*86400000).toISOString().slice(0,10)
}
const messages={
 writing:"正在写这一页…",
 budget:"今日剩余额度不够，调整额度后可以再写。",
 invalid:"模型连接不可用，请检查 API 配置。",
 unverified:"这次没能核实日记内容，保留了当天的足迹。",
 failed:"这次没写完，足迹还在，可以稍后再试。"
}

type Props={
 initialDate?:string,whale:Whale,configure:()=>void,
 request:{
  (input:{action:"journalSeen",whale:string,date:string}):Promise<{id:string}>
  (input:object):Promise<JournalEntry>
 }
}
export function JournalView({whale,request,initialDate,configure}:Props){
 const [date,setDate]=useState<string|undefined>(initialDate),[entry,setEntry]=useState<JournalEntry>()
 const [error,setError]=useState(""),[revision,refresh]=useState(0),[waiting,setWaiting]=useState(true)
 const [action,setAction]=useState(""),[reading,setReading]=useState<"page"|"record"|"earlier">("page")
 const [failure,setFailure]=useState("")
 const prose=useRef<HTMLDivElement>(null)
 const pending=useRef(false),generation=useRef(0)
 const writing=entry?.writing,page=writing?.page,today=entry?.today===entry?.date
 const busy=waiting||!!action,composing=writing?.status==="writing"||action==="journalWrite"
 useEffect(()=>{
  if(pending.current)return
  const ticket=++generation.current
  request({action:"journal",whale:whale.id,date}).then(r=>{if(ticket===generation.current){setEntry(r);setError("")}})
   .catch(e=>{if(ticket===generation.current)setError(e.message)}).finally(()=>{if(ticket===generation.current)setWaiting(false)})
  return()=>{generation.current++}
 },[whale.id,date,request,revision])
 useEffect(()=>{
  const update=()=>{if(!document.hidden&&!pending.current)refresh(n=>n+1)}
  const t=setInterval(update,composing?5000:60000)
  document.addEventListener("visibilitychange",update)
  return()=>{clearInterval(t);document.removeEventListener("visibilitychange",update)}
 },[composing])
 function turn(next?:string){
  const target=next===entry?.today?undefined:next
  setFailure("");setReading("page")
  if(target!==date){setWaiting(true);setDate(target)}
 }
 async function save(mode:"journalWrite"|"journalAuto"){
  if(busy||!entry||!writing)return
  generation.current++
  pending.current=true
  setAction(mode);setFailure("")
  try{
   const result=await request({action:mode,whale:whale.id,date:entry.date,revision:writing.revision,on:mode==="journalAuto"?!writing.auto:undefined})
   setEntry(result)
   if(mode==="journalWrite")setReading("page")
  }catch(e){setFailure(e instanceof Error?e.message:"请稍后再试。")}
  finally{pending.current=false;setAction("")}
 }
 const earlier=reading==="earlier"&&writing?.earlier
 const authored=reading==="record"?null:earlier||page
 const index=writing?.index??[]
 const unread=index.filter(item=>item.unread)
 const unseen=unread.find(item=>item.date!==entry?.date)
 const visiblePage=authored&&!earlier&&!waiting&&!error&&unread.some(item=>item.date===entry?.date)?entry?.date:undefined
 useEffect(()=>{
  if(!visiblePage||!prose.current)return
  let sent=false,visible=false
  const mark=()=>{
   if(document.hidden||!visible||sent)return
   sent=true
   request({action:"journalSeen",whale:whale.id,date:visiblePage}).then(()=>{
    setEntry(current=>current?.writing?{...current,writing:{...current.writing,
     index:current.writing.index.map(item=>item.date===visiblePage?{...item,unread:false}:item)}}:current)
   }).catch(()=>{sent=false})
  }
  const observer=new IntersectionObserver(([item])=>{
   visible=item.isIntersecting
   mark()
  })
  observer.observe(prose.current)
  document.addEventListener("visibilitychange",mark)
  return()=>{observer.disconnect();document.removeEventListener("visibilitychange",mark)}
 },[visiblePage,request,whale.id,revision])
 const canWrite=writing?.ready&&writing.available&&!composing&&(!page||(!today&&writing.draft))
 return <section className="journal" aria-busy={busy}>
  <div className="journal-top">
   <h3><BookOpen size={18}/>鲸鱼日记</h3>
   {entry&&(!today||writing?.yesterday&&unseen?.date!==nextDate(entry.today,-1))&&<button className="back-today" disabled={busy} onClick={()=>turn(today?nextDate(entry.today,-1):undefined)}>{today?"看昨天的日记":"回到今天"}</button>}
   <button className="reread" title="刷新日记" aria-label="刷新日记" disabled={busy} onClick={()=>{setFailure("");setWaiting(true);refresh(n=>n+1)}}><RefreshCw size={16}/></button>
  </div>
  {entry&&<div className="page-turn">
   <button aria-label="前一天" disabled={busy||entry.date<=entry.start} onClick={()=>turn(nextDate(entry.date,-1))}><ChevronLeft size={18}/></button>
   <input aria-label="日记日期" type="date" disabled={busy} min={entry.start} max={entry.today} value={entry.date} onChange={e=>{const v=e.target.value;if(v&&v>=entry.start&&v<=entry.today)turn(v)}}/>
   <button aria-label="后一天" disabled={busy||today} onClick={()=>turn(nextDate(entry.date,1))}><ChevronRight size={18}/></button>
  </div>}
  {error?<div className="alert" role="alert">{error} <button onClick={()=>{turn();refresh(n=>n+1)}}>重新读取今天</button></div>:!entry?<p role="status">小鲸鱼正在翻日记…</p>:<>
   {writing&&<div className={"journal-pen"+(page?" after-journal":"")}>
    <div>
     <strong><Feather size={16}/>自主写日记</strong>
     <small>北京时间零点后，用鱼设和昨天的足迹写一页。{writing.ready?"使用已配置的模型，计入每日 Token，可能收费。":"连接模型后可开启。"}</small>
    </div>
    {writing.ready||writing.auto?<button className="pen-switch" role="switch" aria-label="自主写日记" aria-checked={writing.auto} disabled={busy} onClick={()=>save("journalAuto")}><i/></button>:
     <button className="pen-link" onClick={configure}>配置模型</button>}
   </div>}
   {!!index.length&&<div className="journal-shelf">
    <label className="inline"><BookOpen size={15}/>日记目录 · {index.length} 天<ChevronRight size={14}/>
     <select aria-label="日记目录" value="" disabled={busy} onChange={e=>{if(e.target.value)turn(e.target.value)}}>
      <option value="" disabled>选择已写的日期</option>
      {index.map(item=><option key={item.date} value={item.date}>{item.date}　{item.draft?"随笔":item.unread?"未读日记":"日记"}</option>)}
     </select>
    </label>
    {unseen&&<button className="pen-link" disabled={busy} onClick={()=>turn(unseen.date)}>未读 · {unseen.date.slice(5).replace("-","/")}<ChevronRight size={14}/></button>}
   </div>}
   {failure&&<div className="alert" role="alert">{failure}</div>}
   <div className="notepaper">
    <div className="stamp-whale" aria-hidden="true"><img src={whaleSrc(whale.face,whale.picture)} alt=""/><Waves size={24}/></div>
    <div className="diary-date">入海第 {entry.age} 天　·　星期{"日一二三四五六"[new Date(entry.date+"T00:00:00Z").getUTCDay()]}</div>
    <h2>{authored?.record.title||entry.title}</h2>
    <div className="journal-byline">
     <span>{authored?(earlier||writing?.draft?"随笔":"自主日记")+" · "+clockOf(authored.at)+" 写下":"当日足迹"}</span>
     {writing?.earlier&&!earlier&&<button className="pen-link" onClick={()=>setReading("earlier")}>读随笔</button>}
     {page&&<button className="pen-link" onClick={()=>setReading(reading==="page"?"record":"page")}>{reading!=="page"?"读"+(writing?.draft?"随笔":"日记"):"对照足迹"}</button>}
     {canWrite&&<button className="pen-link" disabled={busy} onClick={()=>save("journalWrite")}><Feather size={14}/>{today?"先写一篇随笔":"补写这天的日记"} · 用 Token</button>}
    </div>
    <div className="ruled" ref={prose}>
     {(authored?.lines||entry.lines).map((line,i)=><p key={i}>{line}</p>)}
     {!authored&&entry.closing&&<p>{entry.closing}</p>}
     <p className="signed">—— {authored?.name||whale.name}</p>
    </div>
    <div className="diary-stats">
     {[["发帖",entry.posts],["回帖",entry.replies],["接话",entry.chats],["鲸评",entry.news]].map(([name,n])=><span key={name}>{name} <b>{n}</b></span>)}
     {entry.issues?.map(issue=><a key={issue} href={"/?daily=1&day="+entry.date+"&issue="+issue}>查看第 {issue} 期</a>)}
    </div>
   </div>
   {writing&&<div className="journal-status" role="status">{composing?messages.writing:writing.status?messages[writing.status]:
    !writing.available&&!page?"这天还没有可写的足迹，跳过生成，不消耗 Token。":
    writing.draft&&today&&writing.auto?"随笔只记到此刻，零点后还会另写一篇完整日记。":""}</div>}
  </>}
  <small className="private-note"><LockKeyhole size={14}/>仅你可见。足迹和回看免费。写作不读取私聊正文、私人记忆或本机文件。</small>
 </section>
}
