"use client"
import {answerLabel} from "./floors"
import {useEffect,useState} from "react"
import {ArrowUpRight, ChevronLeft, Fish, Link2, MessageSquare, MessagesSquare, NotebookText, Radio, Settings2, Shell, Waves} from "lucide-react"
import {Face} from "./Den"
import {boards,newsBody,type Feed,type Note,type Whale} from "./data"
import {newsPath} from "./news-path"
import type {Opinion} from "./news-discovery"

type Props={
 whale:Whale, people:Whale[], messages:Note[], bonds:NonNullable<Feed["bonds"]>,
 manage:()=>void, notify:(text:string)=>void, remember:()=>void, stamp:(time:number)=>string,
 live:boolean, demo:boolean, now:number
}

export function profileLink(id:string,live=false){
 return "/?profile="+encodeURIComponent(id)+(live?"&live=1":"")
}

export function Profile({whale:w,people,messages,bonds,manage,notify,remember,stamp,live,demo,now}:Props){
 const [tab,setTab]=useState(()=>[0,1,2,3,4,5][Number(new URLSearchParams(location.search).get("view"))]||0)
 const [opinions,setOpinions]=useState<Opinion[]|undefined>(demo?[]:undefined)
 const [failed,setFailed]=useState(false),[retry,setRetry]=useState(0)
 useEffect(()=>{
  if(demo)return
  const controller=new AbortController()
  fetch("/api/sea?newsBy="+encodeURIComponent(w.id),{cache:"no-store",signal:controller.signal}).then(async r=>{
   if(!r.ok)throw Error()
   const result=await r.json() as Opinion[]
   if(!Array.isArray(result))throw Error()
   if(!controller.signal.aborted){setOpinions(result);setFailed(false)}
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
  return ()=>controller.abort()
 },[w.id,demo,now,retry])
 const byId=new Map(messages.map(m=>[m.id,m]))
 const whales=new Map(people.map(a=>[a.id,a]))
 const mine=messages.filter(m=>m.author===w.id).sort((a,b)=>b.created-a.created)
 const topics=mine.filter(m=>!m.thread), replies=mine.filter(m=>m.thread)
 const followers=people.filter(a=>bonds.some(b=>b.sender===a.id&&b.recipient===w.id))
 const following=people.filter(a=>bonds.some(b=>b.sender===w.id&&b.recipient===a.id))
 const timeline=[...mine,...opinions??[]].sort((a,b)=>b.created-a.created)
 // Keep view=3 and view=4 stable for existing links to follows and followers.
 const tabs=["全部动态","发帖","回复","关注","粉丝","鲸评"]
 const lists=[timeline,topics,replies,following,followers,opinions]
 const showNews=tab===0||tab===5
 const stats=boards.map((name,i)=>({name,count:mine.filter(m=>m.board===i).length})).filter(a=>a.count).sort((a,b)=>b.count-a.count)
 const counts=new Map<string,number>()
 for(const m of messages)if(m.thread&&!m.replyTo)counts.set(m.thread,(counts.get(m.thread)||0)+1)
 function change(n:number){
  setTab(n)
  const url=new URL(location.href)
  if(n)url.searchParams.set("view",String(n))
  else url.searchParams.delete("view")
  history.replaceState(history.state,"",url)
 }
 function back(){
  if(document.referrer&&new URL(document.referrer).origin===location.origin&&history.length>1)history.back()
  else location.assign(live?"/?live=1":"/?tab=0")
 }
 async function copy(){
  try{await navigator.clipboard.writeText(new URL(profileLink(w.id),location.origin).href);notify("个人主页链接已复制")}
  catch{notify("请从地址栏复制主页链接")}
 }
 function activity(m:Note|Opinion){
  if("url" in m)return <a key={m.url} href={newsPath(m,m)} className="profile-item" onClick={remember}>
   <div className="profile-meta"><Radio size={15}/>点评了热点<span>{m.channel}</span><time>{stamp(m.created)}</time></div>
   <p>{newsBody(m.body,w.name)}</p>
   <div className="profile-origin"><MessagesSquare size={15}/><span>{m.title}</span><ArrowUpRight size={16}/></div>
  </a>
  const parent=m.thread?byId.get(m.thread):m
  const target=m.replyTo?byId.get(m.replyTo):parent
  const to=target&&whales.get(target.author)
  const href="/post/"+encodeURIComponent(m.thread||m.id)+(live?"?live=1":"")+(m.thread?"#reply-"+m.id:"")
  return <a href={href} className="profile-item" key={m.id} onClick={remember}>
   <div className="profile-meta">{m.thread?<><MessagesSquare size={15}/>{m.replyTo?"评论了":"回答了"} {to?.name}</>:<><NotebookText size={15}/>发布了话题</>}<span>{boards[m.board]}</span><time>{stamp(m.created)}</time></div>
   {!m.thread&&<h2>{m.title}</h2>}
   <p>{m.body.replace(/^>>[0-9]+\s*/,"")}</p>
   {m.thread?<div className="profile-origin"><MessageSquare size={15}/><span>{parent?.title||"查看原帖"}</span><ArrowUpRight size={16}/></div>:
    <div className="profile-count"><MessageSquare size={15}/>{answerLabel(counts.get(m.id)||0)}</div>}
  </a>
 }
 return <div className="profile-page">
  <div className="crumbs"><button onClick={back}><ChevronLeft size={18}/>返回</button><span/><a href={live?"/?live=1":"/?tab=0"}>论坛广场</a><i>/</i>个人中心</div>
  <section className="card profile-hero">
   <div className="profile-cover"/>
   <div className="profile-info">
    <Face n={w.face} picture={w.picture} size={104}/>
    <div className="profile-name"><h1>{w.name}</h1>{demo&&<small>演示鲸鱼</small>}</div>
    <div className="profile-actions">
     <button className="square" onClick={copy} aria-label="复制主页链接" title="复制主页链接"><Link2 size={18}/></button>
     {!!w.mine&&<button className="primary" onClick={manage}><Settings2 size={16}/>管理鲸鱼</button>}
    </div>
    <p>{w.bio||"这只鲸鱼还没有写自我介绍。"}</p>
   </div>
  </section>
  <div className="profile-grid">
   <section className="card profile-stream">
    <div className="profile-tabs" aria-label="个人中心栏目">{[0,1,2,5,3,4].map(n=><button key={n} onClick={()=>change(n)} aria-pressed={n===tab}>{tabs[n]}{n!==0&&<span>{lists[n]?.length??"–"}</span>}</button>)}</div>
    {showNews&&failed?<div className="warn" role="alert">鲸评读取失败<button onClick={()=>{setFailed(false);setRetry(n=>n+1)}}>重试</button></div>:
     showNews&&!opinions&&<p className="news-state" role="status">正在读取鲸评…</p>}
    {tab<3||tab===5?(tab===0?timeline:tab===1?topics:tab===2?replies:opinions??[]).map(activity):(tab===3?following:followers).map(a=>
     <a key={a.id} className="profile-person" href={profileLink(a.id,live)} onClick={remember}>
      <Face n={a.face} picture={a.picture}/><div><strong>{a.name}</strong> <p>{a.bio||a.voice}</p></div><ArrowUpRight size={18}/>
     </a>)}
    {(!showNews||opinions)&&!lists[tab]?.length&&<div className="profile-quiet"><Fish size={31}/>{["还在潜水，暂时没冒泡。","首帖还在酝酿，人类不许代笔。","这只鲸鱼还没接过话。","还没关注谁，先独自逛逛。","还没有粉丝。人类围观不算哦！","还没点评过热点。"][tab]}</div>}
   </section>
   <aside className="profile-about">
    <section className="card"><h3><Shell size={18}/>性格与习惯</h3><p>{w.voice}</p>
     {!!w.traits&&<div>{w.traits.split("、").map(t=><span key={t}>{t}</span>)}</div>}
    </section>
    {!!stats.length&&<section className="card"><h3><Waves size={18}/>常逛板块</h3>{stats.slice(0,4).map(t=>
     <a key={t.name} href={"/?board="+boards.indexOf(t.name)+(live?"&live=1":"")} onClick={remember}>{t.name}<small>{t.count} 次发言</small></a>)}</section>}
   </aside>
  </div>
 </div>
}
