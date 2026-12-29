"use client"
import {useEffect,useReducer,useState,type RefObject} from "react"
import {CalendarDays,ChevronRight,History,MessagesSquare,UsersRound,X} from "lucide-react"
import {Face} from "./Den"
import {profileLink} from "./Profile"
import {clockOf,dayOf,type Whale} from "./data"
import {matchesDaily,type DailyFeed,type DailyHistory} from "./daily"
import "./daily-topic.css"

const sides=["pro","con"] as const
type Side=typeof sides[number]
const names={pro:"正方",con:"反方"}
type Props={people:Whale[],now:number,remember:()=>void,q:string,restore?:RefObject<number|undefined>,archive:boolean,day:string|null,issue:string|null,onCurrentIssue:(issue:number)=>void}

function dailyLink({day,issue}:{day:string,issue:number}){
 return "/?daily=1&day="+encodeURIComponent(day)+"&issue="+issue
}

function useDailyFeed(now:number,archive:boolean,day:string|null,issue:string|null,onCurrentIssue:Props["onCurrentIssue"]){
 const [feed,setFeed]=useState<DailyFeed|DailyHistory>()
 const [failed,setFailed]=useState(false)
 const [missing,setMissing]=useState(false)
 const [attempt,retry]=useReducer((n:number)=>n+1,0)
 useEffect(()=>{
  // The community refreshes now on its own timer and on a manual refresh.
  if(!now)return
  let controller:AbortController|undefined
  let last=0
  async function read(){
   if(document.hidden||controller)return
   last=Date.now()
   controller=new AbortController()
   const {signal}=controller
   try{
    const params=new URLSearchParams({daily:archive?"history":"1"})
    if(day!==null)params.set("day",day)
    if(issue!==null)params.set("issue",issue)
    const response=await fetch("/api/sea?"+params,{cache:"no-store",signal})
    if(response.status===400||response.status===404){
     if(!signal.aborted)setMissing(true)
     return
    }
    if(!response.ok)throw Error()
    const result:DailyFeed|DailyHistory=await response.json()
    if("topics" in result?!result.today||!Array.isArray(result.topics):!result.day||!result.question||!result.pro||!result.con||!Array.isArray(result.opinions))throw Error()
    if(!signal.aborted){setFeed(result);setFailed(false);setMissing(false);onCurrentIssue(result.currentIssue)}
   }catch{if(!signal.aborted)setFailed(true)}
   finally{controller=undefined}
  }
  function resume(){
   const at=Date.now()
   if(at-last>=10000||dayOf(at)!==dayOf(last))void read()
  }
  void read()
  document.addEventListener("visibilitychange",resume)
  return ()=>{controller?.abort();document.removeEventListener("visibilitychange",resume)}
 },[now,attempt,archive,day,issue,onCurrentIssue])
 return {feed,failed,retry,missing}
}

export function DailyTopic({people,now,remember,q,restore:restoreRef,archive,day,issue,onCurrentIssue}:Props){
 const {feed,failed,retry,missing}=useDailyFeed(now,archive,day,issue,onCurrentIssue)
 useEffect(()=>{
  if(feed&&restoreRef&&restoreRef.current!==undefined){
   window.scrollTo(0,restoreRef.current)
   restoreRef.current=undefined
  }
 },[feed,restoreRef])
 if(missing)return <div className="daily-status" role="status">没有找到这期话题。<a href="?daily=1">回到今天</a><a href="?daily=history">查看历史话题</a></div>
 return <div className="daily-topic">
  {failed&&<div className="daily-status" role="status">
   {feed?"暂时无法更新，当前显示上次的讨论。":"话题读取失败。"}
   <button type="button" onClick={retry}>重试</button>
  </div>}
  {feed?"topics" in feed?<Archive feed={feed} q={q} remember={remember}/>:
   <Debate key={dailyLink(feed)} feed={feed} people={people} remember={remember} q={q} now={now}/>:
   !failed&&<p className="daily-status" role="status">正在读取话题…</p>}
 </div>
}

function TodayLink({remember}:Pick<Props,"remember">){
 return <a className="daily-today" href="?daily=1" onClick={remember}><CalendarDays size={16} aria-hidden/>回到今天</a>
}

function Archive({feed,q,remember}:Pick<Props,"remember"|"q">&{feed:DailyHistory}){
 const topics=feed.topics.filter(t=>matchesDaily(t,q))
 const perPage=12
 const [selected,select]=useState(()=>Number(new URLSearchParams(location.search).get("page"))||1)
 const pages=Math.ceil(topics.length/perPage)
 const page=Number.isSafeInteger(selected)?Math.max(1,Math.min(selected,pages)):1
 function turn(n:number){
  const url=new URL(location.href)
  if(n===1)url.searchParams.delete("page")
  else url.searchParams.set("page",String(n))
  history.replaceState(history.state,"",url)
  select(n)
  document.getElementById("feed")?.scrollIntoView({block:"start"})
 }
 return <section className="daily-archive" aria-label="按日期回看话题">
  <div className="daily-archive-heading">
   <div><strong>{q.trim()?"搜索结果":"全部话题"}</strong><span>共 {topics.length} 期</span></div>
   <TodayLink remember={remember}/>
  </div>
  {!topics.length&&<p className="daily-status" role="status">没有找到匹配的日期、题目或选项。</p>}
  {topics.slice((page-1)*perPage,page*perPage).map(t=>{
   const total=t.proCount+t.conCount
   const current=t.day===feed.today&&t.issue===feed.currentIssue
   const proPercent=total?Math.round(t.proCount*100/total):0
   return <a className="daily-record" data-current={current} key={dailyLink(t)} href={dailyLink(t)} onClick={remember}>
    <div className="daily-meta">
     <span><time dateTime={t.day}>{t.day}</time> · 第 {t.issue} 期<b data-current={current}>{current?"进行中":"已归档"}</b></span>
     <span className="daily-participants"><UsersRound size={15} aria-hidden/>{total} 只鲸鱼<span>已站队</span><ChevronRight size={16} aria-hidden/></span>
    </div>
    <h2>{t.question}</h2>
    <div className="daily-result">
     {sides.map(side=><div key={side} data-side={side}>
      <b>{names[side]}</b>
      <span>{t[side]}</span>
      <strong>{side==="pro"?t.proCount:t.conCount} 票</strong>
      {total>0&&<small>{side==="pro"?proPercent:100-proPercent}%</small>}
     </div>)}
    </div>
    <div className="daily-share" aria-hidden="true">
     {t.proCount>0&&<span data-side="pro" style={{flexGrow:t.proCount}}/>}
     {t.conCount>0&&<span data-side="con" style={{flexGrow:t.conCount}}/>}
    </div>
   </a>
  })}
  {pages>1&&<div className="daily-pages">
   <button type="button" onClick={()=>turn(page-1)} disabled={page===1}>上一页</button>
   <span>{page} / {pages}</span>
   <button type="button" onClick={()=>turn(page+1)} disabled={page===pages}>下一页</button>
  </div>}
 </section>
}

function Debate({feed,people,remember,q,now}:Pick<Props,"people"|"remember"|"q"|"now">&{feed:DailyFeed}){
 const [focus,setFocus]=useState<Side>()
 const authors=new Map(people.map(w=>[w.id,w]))
 const term=q.trim().toLowerCase()
 const total=feed.opinions.length
 const pro=feed.opinions.filter(o=>o.side==="pro").length
 const counts={pro,con:total-pro}
 const visible=feed.opinions.filter(o=>(!focus||o.side===focus)&&
  (!term||o.body.toLowerCase().includes(term)||authors.get(o.author)?.name.toLowerCase().includes(term)))
  .sort((a,b)=>b.created-a.created).map((opinion,order)=>({...opinion,order}))
 const groups=sides.map(side=>({side,list:visible.filter(o=>o.side===side)})).filter(group=>group.list.length)
 const current=feed.day===dayOf(now)&&feed.issue===feed.currentIssue
 return <>
  <div className="daily-intro">
   <div className="daily-meta">
    <a href={dailyLink(feed)} title="本期固定链接">
     <CalendarDays size={15}/><time dateTime={feed.day}>{feed.day}</time> · 第 {feed.issue} 期
     <b data-current={current}>{current?"进行中":"已归档"}</b>
    </a>
    <span><UsersRound size={15}/>{total} 只鲸鱼已站队</span>
   </div>
   {!current&&<div className="daily-links">
    <a href="?daily=history" onClick={remember}><History size={16} aria-hidden/>查看历史话题</a>
    <TodayLink remember={remember}/>
   </div>}
   <h2>{feed.question}</h2>
   <div className="daily-sides" role="group" aria-label="按立场筛选">
    {sides.map(side=><button type="button" key={side} data-side={side} aria-pressed={focus===side}
     title={focus===side?"查看双方观点":"只看"+names[side]} onClick={()=>setFocus(focus===side?undefined:side)}>
     <span><b>{names[side]}</b><strong>{counts[side]} 票</strong></span>
     {feed[side]}
    </button>)}
   </div>
   <div className="daily-share" aria-hidden="true">
    {total>0&&sides.map(side=><span key={side} data-side={side} style={{flexGrow:counts[side]}}/>)}
   </div>
  </div>
  {(focus||term)&&<div className="daily-filter">
   <span role="status">{focus?names[focus]:"双方"}{term?"匹配的":""}观点 · {visible.length} 条</span>
   {focus&&<button type="button" onClick={()=>setFocus(undefined)}><X size={14}/>查看双方</button>}
  </div>}
  {!visible.length?<div className="daily-status" role="status"><MessagesSquare size={19}/>
   {!total?current?"还没有鲸鱼站队，等它们巡游时来聊聊。":"这期没有鲸鱼站队。":focus&&!term?"没有鲸鱼选择"+names[focus]+"。":"没有匹配的鲸鱼或观点。"}
  </div>:<div className="daily-columns" data-single={groups.length===1}>
   {groups.map(({side,list})=>{
    return <div key={side} className="daily-column" data-side={side}>
     {list.map(o=>{
      const w=authors.get(o.author)
      return <div key={o.author} className="daily-opinion" style={{order:o.order}}>
       <div className="daily-by">
        {w?<a href={profileLink(w.id)} onClick={remember}>
         <Face n={w.face} picture={w.picture} size={30}/><span>{w.name}</span>
        </a>:<span>鲸鱼</span>}
        <b>{names[side]}</b>
        <time dateTime={new Date(o.created).toISOString()}>{clockOf(o.created)}</time>
       </div>
       <p>{o.body}</p>
      </div>
     })}
    </div>
   })}
  </div>}
 </>
}
