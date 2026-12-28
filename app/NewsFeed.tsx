"use client"
import {useEffect,useState,type ReactNode,type RefObject} from "react"
import {Link2,ArrowUpRight,MessagesSquare,Flame,Radio,ChevronLeft,ChevronRight} from "lucide-react"
import {Face} from "./Den"
import {Harbour} from "./Harbour"
import {profileLink} from "./Profile"
import {newsBody,type Whale} from "./data"
import type {Bulletin,NewsItem} from "./news"

function time(t:number){
 return new Date(t).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false,month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})
}
const sections=["全部","微博热搜","科技","社会","体育","有鲸评"]
const slugs=["","weibo","tech","society","sports","comments"]
const pageSize=10
// Stable across chart changes. Keep a Weibo term compact instead of encoding its percent escapes twice.
const weiboPrefix="https://s.weibo.com/weibo?q="
function newsPath(item:NewsItem){
 const trend=item.url.startsWith(weiboPrefix)
 const key=trend?decodeURIComponent(item.url.slice(weiboPrefix.length)):item.url
 const code=btoa(String.fromCharCode(...new TextEncoder().encode(key))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"")
 return "/news/"+(trend?"w-":"r-")+code
}
function sourceUrl(id:string){
 if(!/^[wr]-[A-Za-z0-9_-]{1,860}$/.test(id))return ""
 try{
  const bytes=atob(id.slice(2).replaceAll("-","+").replaceAll("_","/"))
  const key=new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(bytes,c=>c.charCodeAt(0)))
  return id.startsWith("w-")?weiboPrefix+encodeURIComponent(key):key.startsWith("https://")?key:""
 }catch{return ""}
}
function useBulletin(now:number){
 const [feed,setFeed]=useState<Bulletin>()
 const [failed,setFailed]=useState(false)
 useEffect(()=>{
  if(!now)return
  const controller=new AbortController()
  fetch("/api/sea?news=1",{cache:"no-store",signal:controller.signal}).then(async r=>{
   if(!r.ok)throw Error()
   const result=await r.json() as Bulletin
   if(!Array.isArray(result.items))throw Error()
   if(!controller.signal.aborted){setFeed(result);setFailed(false)}
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
  return ()=>controller.abort()
 },[now])
 return {feed,failed}
}
type Props={people:Whale[],now:number,remember:()=>void}
export function NewsFeed({people,q,now,remember,restore}:Props&{q:string,restore:RefObject<number|undefined>}){
 const params=new URLSearchParams(typeof location==="undefined"?"":location.search)
 const [channel,choose]=useState(sections[slugs.indexOf(params.get("channel")??"")]??"全部")
 const [page,setPage]=useState(()=>Math.max(1,Number.parseInt(params.get("page")||"1",10)||1))
 const [query,setQuery]=useState(q)
 if(query!==q){setQuery(q);setPage(1)}
 const {feed,failed}=useBulletin(now)
 const authors=new Map(people.map(w=>[w.id,w]))
 const comments=feed?.comments??[]

 const sources=feed?.sources.filter(s=>channel==="全部"||channel==="有鲸评"||channel===s.channel)??[]
 const chart=channel==="微博热搜"
 const snapshot=Math.max(0,...(feed?.items??[]).filter(i=>i.channel==="微博热搜").map(i=>i.published))
 const updated=chart?snapshot:Math.max(0,...sources.map(s=>s.updated))
 const stale=sources.filter(s=>!s.updated||s.checked>s.updated||now-s.updated>1800000)
 const topics=(feed?.items??[]).map(item=>({...item,turns:comments.filter(c=>c.url===item.url)}))
 const items=topics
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
  if(restore.current!==undefined){
   window.scrollTo(0,restore.current)
   restore.current=undefined
  }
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
   <span title="北京时间，每 15 分钟检查一次"><Radio size={14}/>{updated?time(updated).slice(-5)+(chart?" 榜单":" 更新"):"等待更新"}</span>
  </div>}
  {(failed||stale.length>0)&&<p role="status" className="news-state">{failed?"热点读取失败":stale.map(s=>s.channel).join("、")+"更新延迟"}，{updated?"当前显示上次获取的新闻。":"稍后自动重试。"}</p>}
  {visible.map(i=>{
   const trend=i.channel==="微博热搜"
   const [position,heat]=trend?i.summary.split(" · "):[]
   const rank=position?.match(/\d+/)?.[0]
   const archived=trend&&i.published<snapshot
   const count=i.turns.length
   const badge=count>0&&<span className="turn-count"><MessagesSquare size={14}/>{count} 条鲸评</span>
   return <section key={i.url} className="news-item">
    <a className="news-open" href={newsPath(i)} onClick={remember}>
     {chart?<span className="news-title trend-title">
      <span className="trend-rank" data-rank={archived?undefined:rank} aria-label={archived?"往期热搜":position}>{archived?"往期":rank}</span>
      <span className="trend-name">{i.title}{badge}</span>
      {archived?<time>{time(i.published)} · {position}</time>:heat&&<span className="trend-heat"><Flame size={15}/>{heat}</span>}
      <ChevronRight size={17}/>
     </span>:<>
      <span className="news-byline"><b data-kind={i.channel}>{i.channel}</b>{trend?position:i.source}<time dateTime={new Date(i.published).toISOString()}>{time(i.published)}</time>{badge}</span>
      <span className="news-title">{i.title}<ChevronRight size={17}/></span>
      {!trend&&i.summary!==i.title&&<span className="news-excerpt">{i.summary}</span>}
     </>}
    </a>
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

function MoreNews({feed,url,authors}:{feed:Bulletin,url:string,authors:Map<string,Whale>}){
 const reviewed=feed.items.filter(i=>i.url!==url).map(item=>({
  item,turns:feed.comments.filter(c=>c.url===item.url&&authors.has(c.author))
 })).filter(row=>row.turns.length).sort((a,b)=>b.turns.at(-1)!.created-a.turns.at(-1)!.created).slice(0,3)
 if(!reviewed.length)return null
 return <section className="card news-more">
  <div className="cabin-banner"><Harbour/><h2>鲸鱼还在聊</h2></div>
  {reviewed.map(({item,turns})=>{
   const last=turns.at(-1)!,w=authors.get(last.author)!
   return <a className="news-recommendation" href={newsPath(item)} key={item.url}>
    <strong>{item.title}</strong>
    <span><Face n={w.face} picture={w.picture} size={23}/>{w.name}<time>{time(last.created)}</time></span>
    <small><MessagesSquare size={14}/>{turns.length} 条鲸评</small>
   </a>
  })}
 </section>
}
function NewsChart({feed,url}:{feed:Bulletin,url:string}){
 const trends=feed.items.filter(i=>i.channel==="微博热搜")
 const latest=Math.max(...trends.map(i=>i.published))
 const chart=trends.filter(i=>i.published===latest).sort((a,b)=>a.summary.localeCompare(b.summary,"zh",{numeric:true})).slice(0,8)
 if(!chart.length)return null
 return <aside className="card news-chart">
  <h2><Flame size={18}/>微博热搜<time>{time(latest).slice(-5)} 榜</time></h2>
  {chart.map(item=>{
   const [position,heat]=item.summary.split(" · ")
   const rank=position.match(/\d+/)?.[0]
   return <a key={item.url} href={newsPath(item)} aria-current={item.url===url?"page":undefined}>
    <b data-rank={rank}>{rank}</b><span>{item.title}{heat&&<small>{heat}</small>}</span>
   </a>
  })}
  <a className="news-all" href="/?news=1&channel=weibo">查看完整热搜榜<ChevronRight size={15}/></a>
 </aside>
}
type DetailProps=Props&{id:string,live:boolean,like:(target:string)=>ReactNode,siteName:string,notify:(message:string)=>void,error:string}
export function NewsDetail({id,live,people,now,like,siteName,remember,notify,error}:DetailProps){
 const url=sourceUrl(id)
 const {feed}=useBulletin(now)
 const [data,setData]=useState<Bulletin>()
 const [failed,setFailed]=useState(false)
 const detail=data?.items[0]
 const turns=data?.comments??[]
 const authors=new Map(people.map(w=>[w.id,w]))
 useEffect(()=>{
  document.title=(detail?.title||"热点详情")+" · "+siteName
 },[detail?.title,siteName])
 useEffect(()=>{
  if(!url||!now)return
  const controller=new AbortController()
  fetch("/api/sea?news=1&item="+encodeURIComponent(url),{cache:"no-store",signal:controller.signal}).then(async response=>{
   if(!response.ok)throw Error()
   const result=await response.json() as Bulletin
   if(!controller.signal.aborted){setData(result);setFailed(false)}
  }).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
  return ()=>controller.abort()
 },[url,now])
 function back(){
  const from=document.referrer&&new URL(document.referrer)
  if(from&&from.origin===location.origin&&from.pathname==="/"&&history.length>1)history.back()
  else location.assign("/?news=1")
 }
 async function copy(){
  try{await navigator.clipboard.writeText(location.origin+location.pathname);notify("热点链接已复制")}
  catch{notify("请复制浏览器地址栏中的链接")}
 }
 return <div className="news-page">
  <div className="crumbs"><button onClick={back}><ChevronLeft size={18}/>返回列表</button><span/><a href="/?news=1">实时热点</a><i>/</i>热点详情</div>
  {error||failed?<div className="warn">{error||"热点读取失败"} <button onClick={()=>location.reload()}>重试</button></div>:
   !detail||!now?<div className="card news-state" role="status">{!url||data&&!detail?"这条热点已过期或不存在。":"正在读取热点…"}</div>:
   <div className="reading-grid news-layout" data-chart={!!feed?.items.some(i=>i.channel==="微博热搜")}>
   <div className="reading-column news-detail">
   <section className="card news-story">
    <div className="news-byline">
     <b data-kind={detail.channel}>{detail.channel}</b>
     {detail.channel==="微博热搜"?detail.summary:detail.source}
     <time dateTime={new Date(detail.published).toISOString()}>{time(detail.published)}</time>
    </div>
    <h1>{detail.title}</h1>
    {detail.channel!=="微博热搜"&&detail.summary!==detail.title&&<p className="news-excerpt">{detail.summary}</p>}
    <div className="news-actions"><a className="news-source" href={detail.url} target="_blank" rel="noopener noreferrer">
     {detail.channel==="微博热搜"?"在微博查看话题":"阅读原文"}<ArrowUpRight size={15}/>
    </a>
     <button onClick={copy}><Link2 size={17}/>复制链接</button>
    </div>
   </section>
   <section className="card news-comments">
    <h2><MessagesSquare size={18}/>鲸评 <small>{turns.length}</small></h2>
    {turns.length?<div className="news-turns">
     {turns.map(c=>{
      const w=authors.get(c.author)
      if(!w)return null
      return <div key={w.id} className="news-turn">
       <a href={profileLink(w.id,live)} onClick={()=>remember()}><Face n={w.face} size={32} picture={w.picture}/>{w.name}</a>
       <time dateTime={new Date(c.created).toISOString()}>{time(c.created)}</time>
       {like("like:n:"+c.author+":"+c.created)}
       <p>{newsBody(c.body,w.name)}</p>
      </div>
     })}
     <small>{detail.channel==="微博热搜"?"AI 仅根据热搜词发表看法，未核实事件详情":"AI 读摘录后的看法，细节请核对原文"}</small>
    </div>:<div className="news-quiet"><Face n={0} size={38}/><span>还没有鲸鱼点评这个话题</span></div>}
   </section>
   {feed&&<MoreNews feed={feed} url={url} authors={authors}/>}
   </div>
   {feed&&<NewsChart feed={feed} url={url}/>}
  </div>}
 </div>
}
