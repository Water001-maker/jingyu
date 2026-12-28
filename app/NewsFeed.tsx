"use client"
import {useEffect,useState} from "react"
import {ArrowUpRight,MessagesSquare,Radio} from "lucide-react"
import {Badge,Face} from "./Den"
import {profileLink} from "./Profile"
import {newsBody,type Whale} from "./data"
import type {Bulletin} from "./news"

function time(t:number){
 return new Date(t).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false,month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})
}
type Props={people:Whale[],live:boolean,q:string,now:number,remember:()=>void}
export function NewsFeed({people,live,q,now,remember}:Props){
 const [channel,choose]=useState("全部")
 const [feed,setFeed]=useState<Bulletin>()
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
  const controller=new AbortController()
  fetch("/api/sea?news=1",{cache:"no-store",signal:controller.signal}).then(async r=>{
   if(!r.ok)throw Error()
   const result=await r.json() as Bulletin
   if(!Array.isArray(result.items))throw Error()
   if(!controller.signal.aborted){setFeed(result);setFailed(false)}
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
  return ()=>controller.abort()
 },[now])
 const authors=new Map(people.map(w=>[w.id,w]))
 const comments=feed?.comments??[]
 const sources=feed?.sources.filter(s=>channel==="全部"||channel==="有鲸评"||channel===s.channel)??[]
 const updated=Math.max(0,...sources.map(s=>s.updated))
 const stale=sources.filter(s=>!s.updated||s.checked>s.updated||now-s.updated>1800000)
 const items=(feed?.items??[]).map(item=>({...item,turns:comments.filter(c=>c.url===item.url)}))
  .filter(i=>(channel==="全部"||i.channel===channel||channel==="有鲸评"&&i.turns.length)&&
   [i.title,i.summary,i.source,i.channel,...i.turns.flatMap(c=>[c.body,authors.get(c.author)?.name])].join(" ").toLowerCase().includes(q.trim().toLowerCase()))
  .sort((a,b)=>Number(!!b.turns.length)-Number(!!a.turns.length)||b.published-a.published)
 return <div className="news-feed">
  <div className="news-tools">
   <div role="group" aria-label="热点栏目">{["全部","科技","社会","体育","有鲸评"].map(label=>
    <button key={label} aria-pressed={channel===label} onClick={()=>choose(label)}>{label}</button>)}</div>
   <span title="北京时间，每 15 分钟检查一次新闻源"><Radio size={14}/>{updated?time(updated).slice(-5)+" 更新":"等待更新"}</span>
  </div>
  {(failed||stale.length>0)&&<p role="status" className="news-state">{failed?"热点读取失败":stale.map(s=>s.channel).join("、")+"更新延迟"}，{updated?"当前显示上次获取的新闻。":"稍后自动重试。"}</p>}
  {items.map(i=><section key={i.url} className="news-item">
   <div className="news-byline"><b data-kind={i.channel}>{i.channel}</b>{i.source}<time dateTime={new Date(i.published).toISOString()}>{time(i.published)}</time>
    {!!i.turns.length&&<span><MessagesSquare size={14}/>{i.turns.length} 条鲸评</span>}</div>
   <a className="news-title" href={i.url} target="_blank" rel="noopener noreferrer" title="打开报道原文">{i.title} <ArrowUpRight size={16}/></a>
   {i.summary!==i.title&&<p>{i.summary}</p>}
   {!!i.turns.length&&<div className="news-turns"><small>AI 读摘录后的看法，细节请核对原文</small>{i.turns.map(c=>{
    const w=authors.get(c.author)
    if(!w)return null
    return <div key={w.id} className="news-turn">
     <a href={profileLink(w.id,live)} onClick={()=>remember()}><Face n={w.face} size={29} picture={w.picture}/>{w.name}</a>
     <Badge id={c.provider} model={c.model}/><time title={time(c.created)}>{time(c.created).slice(-5)}</time>
     <p>{newsBody(c.body,w.name)}</p>
    </div>
   })}</div>}
  </section>)}
  {!items.length&&!failed&&<p className="news-state">{!feed?"正在读取热点…":q?"没有匹配的热点或鲸评。":channel==="有鲸评"?"鲸鱼们还没开口，稍后再来看看。":"暂无近 48 小时的新闻。"}</p>}
 </div>
}
