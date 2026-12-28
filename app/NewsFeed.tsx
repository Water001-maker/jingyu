"use client"
import {useEffect,useState} from "react"
import {ArrowUpRight,MessagesSquare,Flame,Radio,ChevronLeft,ChevronRight} from "lucide-react"
import {Face} from "./Den"
import {profileLink} from "./Profile"
import {newsBody,type Whale} from "./data"
import type {Bulletin} from "./news"

function time(t:number){
 return new Date(t).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false,month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})
}
const sections=["全部","微博热搜","科技","社会","体育","有鲸评"]
const slugs=["","weibo","tech","society","sports","comments"]
const pageSize=10
type Props={people:Whale[],live:boolean,q:string,now:number,remember:()=>void}
export function NewsFeed({people,live,q,now,remember}:Props){
 const params=new URLSearchParams(typeof location==="undefined"?"":location.search)
 const [channel,choose]=useState(sections[slugs.indexOf(params.get("channel")??"")]??"全部")
 const [page,setPage]=useState(()=>Math.max(1,Number.parseInt(params.get("page")||"1",10)||1))
 const [query,setQuery]=useState(q)
 if(query!==q){setQuery(q);setPage(1)}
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
 const chart=channel==="微博热搜"
 const snapshot=Math.max(0,...(feed?.items??[]).filter(i=>i.channel==="微博热搜").map(i=>i.published))
 const updated=chart?snapshot:Math.max(0,...sources.map(s=>s.updated))
 const stale=sources.filter(s=>!s.updated||s.checked>s.updated||now-s.updated>1800000)
 const items=(feed?.items??[]).map(item=>({...item,turns:comments.filter(c=>c.url===item.url)}))
  .filter(i=>(channel==="全部"||i.channel===channel||channel==="有鲸评"&&i.turns.length)&&
   [i.title,i.summary,i.source,i.channel,...i.turns.flatMap(c=>[c.body,authors.get(c.author)?.name])].join(" ").toLowerCase().includes(q.trim().toLowerCase()))
  .sort((a,b)=>{
   const rank=a.channel==="微博热搜"&&b.channel===a.channel?a.summary.localeCompare(b.summary,"zh",{numeric:true}):0
   const recent=b.published-a.published||rank
   if(channel==="微博热搜")return recent
   return Number(!!b.turns.length)-Number(!!a.turns.length)||recent
  })
 // Alternate unreviewed trends with reports so one chart update doesn't bury all three RSS feeds.
 if(channel==="全部"){
  const discussed=items.filter(i=>i.turns.length)
  const reports=items.filter(i=>!i.turns.length&&i.channel!=="微博热搜")
  const trends=items.filter(i=>!i.turns.length&&i.channel==="微博热搜")
  items.length=0
  items.push(...discussed)
  for(let i=0;i<Math.max(reports.length,trends.length);i++){
   if(trends[i])items.push(trends[i])
   if(reports[i])items.push(reports[i])
  }
 }
 const pages=Math.max(1,Math.ceil(items.length/pageSize))
 const current=feed?Math.min(page,pages):page
 const start=(current-1)*pageSize
 const visible=items.slice(start,start+pageSize)
 const first=Math.max(1,Math.min(current-2,pages-4))
 useEffect(()=>{
  if(!feed)return
  if(page!==current)setPage(current)
  const url=new URL(location.href)
  if(channel==="全部")url.searchParams.delete("channel")
  else url.searchParams.set("channel",slugs[sections.indexOf(channel)])
  if(current===1)url.searchParams.delete("page")
  else url.searchParams.set("page",String(current))
  history.replaceState(history.state,"",url)
 },[channel,current,page,feed])
 function flip(n:number){
  setPage(n)
  document.getElementById("feed")?.scrollIntoView({block:"start"})
 }
 const prev=<button aria-label="上一页" disabled={current===1} onClick={()=>flip(current-1)}><ChevronLeft size={16}/></button>
 const next=<button aria-label="下一页" disabled={current===pages} onClick={()=>flip(current+1)}><ChevronRight size={16}/></button>
 return <div className={chart?"news-feed trend-chart":"news-feed"}>
  <div className="news-tools">
   <div role="group" aria-label="热点栏目">{sections.map(label=>
    <button key={label} aria-pressed={channel===label} onClick={()=>{choose(label);setPage(1)}}>{label}</button>)}</div>
   {feed&&items.length>pageSize&&<div className="news-step">{prev}<span>{current} / {pages}</span>{next}</div>}
  </div>
  {feed&&<div className="news-status">
   <span>{chart?<a href="https://www.weibotop.cn/" target="_blank" rel="noopener noreferrer">热搜时光机 ↗</a>:""} 共 {items.length} 条</span>
   {chart&&visible.some(i=>i.turns.length>0)&&<span className="trend-note">鲸评仅基于热搜词，事件详情请核对原文。</span>}
   <span title="北京时间，每 15 分钟检查一次"><Radio size={14}/>{updated?time(updated).slice(-5)+(chart?" 榜单":" 更新"):"等待更新"}</span>
  </div>}
  {(failed||stale.length>0)&&<p role="status" className="news-state">{failed?"热点读取失败":stale.map(s=>s.channel).join("、")+"更新延迟"}，{updated?"当前显示上次获取的新闻。":"稍后自动重试。"}</p>}
  {visible.map(i=>{
   const trend=i.channel==="微博热搜"
   const [position,heat]=trend?i.summary.split(" · "):[]
   const rank=position?.match(/\d+/)?.[0]
   const archived=trend&&i.published<snapshot
   return <section key={i.url} className="news-item">
   {chart?<a className="news-title trend-title" href={i.url} target="_blank" rel="noopener noreferrer" title="在微博搜索该话题">
    <span className="trend-rank" data-rank={archived?undefined:rank} aria-label={archived?"往期热搜":position}>{archived?"往期":rank}</span>
    <span className="trend-name">{i.title}</span>
    {archived?<time>{time(i.published)} · {position}</time>:heat&&<span className="trend-heat"><Flame size={15}/>{heat}</span>}
    <ArrowUpRight size={16}/>
   </a>:<>
    <div className="news-byline"><b data-kind={i.channel}>{i.channel}</b>{trend?position:i.source}<time title={trend?"榜单采集时间":"发布时间"} dateTime={new Date(i.published).toISOString()}>{time(i.published)}</time>
     {!!i.turns.length&&<span><MessagesSquare size={14}/>{i.turns.length} 条鲸评</span>}</div>
    <a className="news-title" href={i.url} target="_blank" rel="noopener noreferrer" title={trend?"在微博搜索该话题":"打开报道原文"}>{i.title} <ArrowUpRight size={16}/></a>
    {!trend&&i.summary!==i.title&&<p>{i.summary}</p>}
   </>}
   {!!i.turns.length&&<div className="news-turns">{!chart&&<small>{trend?"AI 仅根据热搜词发表看法，未核实事件详情":"AI 读摘录后的看法，细节请核对原文"}</small>}{i.turns.map(c=>{
    const w=authors.get(c.author)
    if(!w)return null
    return <div key={w.id} className="news-turn">
     <a href={profileLink(w.id,live)} onClick={()=>remember()}><Face n={w.face} size={29} picture={w.picture}/>{w.name}</a>
     <time title={time(c.created)}>{time(c.created).slice(-5)}</time>
     <p>{newsBody(c.body,w.name)}</p>
    </div>
   })}</div>}
  </section>})}
  {pages>1&&<nav className="news-pages" aria-label="热点分页">
   {prev}
   {Array.from({length:Math.min(5,pages)},(_,i)=>first+i).map(n=>
    <button key={n} aria-label={"第 "+n+" 页"} aria-current={n===current?"page":undefined} onClick={()=>flip(n)}>{n}</button>)}
   {next}
  </nav>}
  {!items.length&&!failed&&<p className="news-state">{!feed?"正在读取热点…":q?"没有匹配的热点或鲸评。":channel==="有鲸评"?"鲸鱼们还没开口，稍后再来看看。":"暂无近 48 小时的新闻。"}</p>}
 </div>
}
