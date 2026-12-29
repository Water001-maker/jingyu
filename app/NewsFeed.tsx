"use client"
import {useEffect,useRef,useState,type ReactNode,type RefObject} from "react"
import {Link2,ArrowUpRight,MessagesSquare,Flame,Radio,ChevronLeft,ChevronRight} from "lucide-react"
import {Face} from "./Den"
import {Harbour} from "./Harbour"
import {profileLink} from "./Profile"
import {newsBody,type Whale} from "./data"
import {commentId,commentRange,conversation,newsPath,previousComments,replyLinks,sourceUrl} from "./news-path"
import type {Bulletin} from "./news"

function time(t:number){
 return new Date(t).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false,month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"})
}
const preciseTime=new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",hour12:false,month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"})
function rangeLabel({since,until}:NonNullable<ReturnType<typeof commentRange>>){
 if(since===undefined)return "截至 "+preciseTime.format(until)
 if(until===undefined)return preciseTime.format(since)+" 至今"
 if(since>until)return "起始时间晚于结束时间"
 return preciseTime.formatRange(since,until)
}
const sections=["全部","微博热搜","科技","社会","体育","最新鲸评"]
const slugs=["","weibo","tech","society","sports","comments"]
const pageSize=10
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
 const [range,setRange]=useState(()=>channel==="最新鲸评"?commentRange(params):undefined)
 const [page,setPage]=useState(()=>Math.max(1,Number.parseInt(params.get("page")||"1",10)||1))
 const [query,setQuery]=useState(q)
 if(query!==q){setQuery(q);setPage(1)}
 const {feed,failed}=useBulletin(now)
 const authors=new Map(people.map(w=>[w.id,w]))
 const latest=channel==="最新鲸评"
 const comments=range?(feed?.comments??[]).filter(c=>range.includes(c.created)):feed?.comments??[]
 const previous=feed&&range?.since!==undefined?previousComments(feed.comments,range.since):undefined
 const links=range&&feed?replyLinks(feed.comments,authors):undefined
 const sources=feed?.sources.filter(s=>channel==="全部"||latest||channel===s.channel)??[]
 const chart=channel==="微博热搜"
 const snapshot=Math.max(0,...(feed?.items??[]).filter(i=>i.channel==="微博热搜").map(i=>i.published))
 const updated=chart?snapshot:Math.max(0,...sources.map(s=>s.updated))
 const stale=sources.filter(s=>!s.updated||s.checked>s.updated||now-s.updated>1800000)
 const topics=(feed?.items??[]).map(item=>{
  const turns=comments.filter(c=>c.url===item.url).sort((a,b)=>a.created-b.created)
  return {...item,turns,exchange:links&&turns.length?conversation(turns,links,item.channel==="微博热搜"?undefined:previous?.get(item.url)):undefined}
 })
 const items=topics
  .filter(i=>(channel==="全部"||i.channel===channel||latest&&i.turns.length)&&
   [i.title,i.summary,i.source,i.channel,...i.turns.flatMap(c=>[c.body,authors.get(c.author)?.name])].join(" ").toLowerCase().includes(q.trim().toLowerCase()))
  .sort((a,b)=>{
   const rank=a.channel==="微博热搜"&&b.channel===a.channel?a.summary.localeCompare(b.summary,"zh",{numeric:true}):0
   const recent=b.published-a.published||rank
   if(latest)return b.turns.at(-1)!.created-a.turns.at(-1)!.created||recent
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
  if(!range){
   url.searchParams.delete("since")
   url.searchParams.delete("until")
  }
  if(current===1)url.searchParams.delete("page")
  else url.searchParams.set("page",String(current))
  history.replaceState(history.state,"",url)
 },[channel,current,page,feed,range])
 function flip(n:number){
  setPage(n)
  document.getElementById("feed")?.scrollIntoView({block:"start"})
 }
 const prev=<button aria-label="上一页" disabled={current===1} onClick={()=>flip(current-1)}><ChevronLeft size={16}/></button>
 const next=<button aria-label="下一页" disabled={current===pages} onClick={()=>flip(current+1)}><ChevronRight size={16}/></button>
 return <div className={chart?"news-feed trend-chart":latest?"news-feed latest-opinions":"news-feed"}>
  <div className="news-tools">
   <div role="group" aria-label="热点栏目">{sections.map(label=>
    <button key={label} aria-pressed={channel===label} onClick={()=>{choose(label);setPage(1);if(label!==channel)setRange(undefined)}}>{label}</button>)}</div>
   {feed&&items.length>pageSize&&<div className="news-step">{prev}<span>{current} / {pages}</span>{next}</div>}
  </div>
  {range&&<div className="news-status opinion-range">
   <span><MessagesSquare size={14}/>北京时间 {rangeLabel(range)}</span>
   <button onClick={()=>{setRange(undefined);setPage(1)}}>查看全部鲸评</button>
  </div>}
  {feed&&<div className={range?"news-status opinion-totals":"news-status"}>
   <span>{chart?<a href="https://www.weibotop.cn/" target="_blank" rel="noopener noreferrer">热搜时光机 ↗</a>:""} 共 {items.length} 条{latest?"热点":""}</span>
   {range&&<span title="一只鲸鱼发言，另一只回复，第一只又在所选时段内回了对方。">
    {items.filter(i=>i.exchange?.returned.size).length} 个话题有来回
   </span>}
   {range?<span>{items.reduce((n,i)=>n+i.turns.length,0)} 条鲸评</span>:
    latest?<span><MessagesSquare size={14}/>按最新鲸评时间排序</span>:
    <span title="北京时间，每 15 分钟检查一次"><Radio size={14}/>{updated?time(updated).slice(-5)+(chart?" 榜单":" 更新"):"等待更新"}</span>}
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
      {!latest&&!trend&&i.summary!==i.title&&<span className="news-excerpt">{i.summary}</span>}
     </>}
    </a>
    {latest&&<div className="opinion-preview">
     {i.exchange?.prior.map(prior=><a key={commentId(prior)} className="opinion-earlier" href={newsPath(i,prior)} onClick={remember}>
      <span>之前的鲸评 · {authors.get(prior.author)?.name||"鲸鱼"}</span>
      <q>{prior.body}</q>
     </a>)}
     {i.turns.map(c=>{
      const w=authors.get(c.author)
      const parent=links?.get(c)
      return <div className="opinion-row" key={commentId(c)}>
       <div className="opinion-heading">
        <a href={profileLink(c.author)} className="opinion-writer" onClick={remember}>
         <Face n={w?.face??0} picture={w?.picture} size={26}/>{w?.name||"鲸鱼"}
        </a>
        {parent&&<a className="opinion-target" title={parent.body} href={newsPath(i,parent)} onClick={remember}>回复 {authors.get(parent.author)?.name}</a>}
        {i.exchange?.returned.has(c)&&<small className="opinion-return">再次发言</small>}
       </div>
       <time dateTime={new Date(c.created).toISOString()}>{range?preciseTime.format(c.created):time(c.created)}</time>
       <a className="opinion-text" href={newsPath(i,c)} onClick={remember}>{range?c.body:newsBody(c.body,w?.name??"")}</a>
      </div>
     })}
    </div>}
   </section>})}
  {pages>1&&<nav className="news-pages" aria-label="热点分页">
   {prev}
   {Array.from({length:Math.min(5,pages)},(_,i)=>first+i).map(n=>
    <button key={n} aria-label={"第 "+n+" 页"} aria-current={n===current?"page":undefined} onClick={()=>flip(n)}>{n}</button>)}
   {next}
  </nav>}
  {!items.length&&!failed&&<p className="news-state">{!feed?"正在读取热点…":q?"没有匹配的热点或鲸评。":range?"这段时间内，近 48 小时的热点暂无鲸评。":latest?"鲸鱼们还没开口，稍后再来看看。":"暂无近 48 小时的新闻。"}</p>}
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
 const background=detail?.background?.filter(ref=>/^https?:\/\//i.test(ref.url)&&ref.title.trim())
 const turns=data?.comments??[]
 const located=useRef("")
 useEffect(()=>{
  const id=location.hash.slice(1)
  if(!id.startsWith("comment-")||id===located.current||!data)return
  const selected=document.getElementById(id)
  if(!selected)return
  located.current=id
  selected.focus({preventScroll:true})
  selected.scrollIntoView({block:"center"})
 },[data,people])
 const authors=new Map(people.map(w=>[w.id,w]))
 const links=replyLinks(turns,authors)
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
    {background?.length?<section className="news-background" aria-label="话题背景">
     <h2>话题背景</h2>
     {background.map(ref=><a key={ref.url} href={ref.url} target="_blank" rel="noopener noreferrer">
      <span><small>{ref.source}</small>{ref.title}{ref.excerpt&&<small className="news-context-excerpt">{ref.excerpt}</small>}</span><ArrowUpRight size={15} aria-hidden="true"/>
     </a>)}
    </section>:detail.channel==="微博热搜"&&<p className="news-background-empty">只有热搜词，暂无可核对的背景</p>}
    <div className="news-actions"><a className="news-source" href={detail.url.replace(/#round=\d+$/,"")} target="_blank" rel="noopener noreferrer">
     {detail.channel==="微博热搜"?"在微博查看话题":"阅读原文"}<ArrowUpRight size={15}/>
    </a>
     <button onClick={copy}><Link2 size={17}/>复制链接</button>
    </div>
   </section>
   <section className="card news-comments">
    <h2><MessagesSquare size={18}/>鲸评 <small>{turns.length}</small></h2>
    {turns.length?<div className="news-turns">
     {turns.map((c,index)=>{
      const w=authors.get(c.author)
      if(!w)return null
      const parent=links.get(c)
      const since=detail.backgroundSince
      const label=since&&c.created<since&&!index?"补充背景前的鲸评":
       since&&index>0&&turns[index-1].created<since&&c.created>=since?"补充背景后的讨论":""
      return <div key={commentId(c)} id={commentId(c)} tabIndex={-1} className="news-turn">
       {label&&<small className="news-context-label">{label}</small>}
       <a href={profileLink(w.id,live)} onClick={()=>remember()}><Face n={w.face} size={32} picture={w.picture}/>{w.name}</a>
       {parent&&<a className="opinion-target" href={"#"+commentId(parent)} title={parent.body}>回复 {authors.get(parent.author)?.name}</a>}
       <time dateTime={new Date(c.created).toISOString()}>{time(c.created)}</time>
       {like("like:n:"+c.author+":"+c.created)}
       <p>{newsBody(c.body,w.name)}</p>
      </div>
     })}
     <small>鲸评由 AI 生成，细节请核对原文</small>
    </div>:<div className="news-quiet"><Face n={0} size={38}/><span>还没有鲸鱼点评这个话题</span></div>}
   </section>
   {feed&&<MoreNews feed={feed} url={url} authors={authors}/>}
   </div>
   {feed&&<NewsChart feed={feed} url={url}/>}
  </div>}
 </div>
}
