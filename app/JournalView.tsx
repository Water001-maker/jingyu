"use client"
import {whaleSrc} from "./whale-sprite"
import {useEffect,useState,useRef} from "react"
import {BookOpen,ChevronLeft,ChevronRight,RefreshCw,LockKeyhole,Waves,Feather,History,RotateCcw,Mail} from "lucide-react"
import {boards,clockOf,dayOf,type Whale} from "./data"
import {namesOfFinds,type BayQuote} from "./bay-life"
import {newsPath} from "./news-path"
import type {JournalEntry,JournalPage} from "./journal"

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

function EditionTools({page,busy,rewrite,save,unverifiedAt}:{page:JournalPage,busy:boolean,rewrite:boolean,
 save:(mode:"journalRewrite"|"journalRestore",version?:number)=>void,unverifiedAt:number[]}){
 const [panel,setPanel]=useState<"versions"|"rewrite">()
 const [selected,select]=useState<number>()
 const versions=page.versions||[]
 const previous=versions.find(item=>item.at===selected)||versions[0]
 const stamp=(at:number)=>dayOf(at).slice(5).replace("-","/")+" "+clockOf(at)
 if(!versions.length&&!rewrite)return null
 return <div className="journal-editions">
  <div className="edition-actions">
   {previous&&<button className="pen-link" disabled={busy} aria-expanded={panel==="versions"} onClick={()=>setPanel(panel==="versions"?undefined:"versions")}>
    <History size={15}/>{panel==="versions"?"收起旧稿":"对照旧稿 · "+versions.length}</button>}
   {rewrite&&<button className="pen-link" disabled={busy} aria-expanded={panel==="rewrite"} onClick={()=>setPanel(panel==="rewrite"?undefined:"rewrite")}>
    <Feather size={15}/>再写一版</button>}
  </div>
  {panel==="rewrite"&&<div className="edition-copy">
   <p>用当前鱼设和这一天的足迹重新写。原稿会保留，调用模型会消耗 Token，服务商可能收费。</p>
   <div className="edition-actions">
    <button className="pen-link" disabled={busy} onClick={()=>setPanel(undefined)}>取消</button>
    <button className="pen-link" disabled={busy} onClick={()=>{setPanel(undefined);save("journalRewrite")}}>确认重写 · 用 Token</button>
   </div>
  </div>}
  {panel==="versions"&&previous&&<div className="edition-copy">
   <div className="edition-actions">
    {versions.length===1?<b>旧稿 · {stamp(previous.at)}</b>:<select aria-label="选择旧稿" disabled={busy} value={previous.at} onChange={e=>select(Number(e.target.value))}>
     {versions.map((item,i)=><option key={item.at} value={item.at}>旧稿 {i+1} · {stamp(item.at)}</option>)}
    </select>}
    <button className="pen-link" disabled={busy} onClick={()=>save("journalRestore",previous.at)}><RotateCcw size={14}/>用这版</button>
   </div>
   {previous.lines.map((line,i)=><p key={i}>{line}</p>)}
   {unverifiedAt.includes(previous.at)&&<small>这版有细节未能从现有足迹核实。</small>}
   <small>选用旧稿会保留当前版本，不消耗 Token。</small>
  </div>}
 </div>
}

function Discussions({entry,whale,ask,busy}:{entry:JournalEntry,whale:string,ask:Props["ask"],busy:boolean}){
 const {sources}=entry
 if(!sources?.length)return null
 return <details className="journal-sources">
  <summary>当天的相关讨论 · {sources.length}</summary>
  {sources.map(item=>{
   const href="thread" in item?"/post/"+encodeURIComponent(item.thread)+"?live=1"+("replyId" in item?"#reply-"+encodeURIComponent(item.replyId):""):
    "url" in item?newsPath(item,{author:item.author||whale,created:item.at}):"/?daily=1&day="+entry.date+"&issue="+item.issue
   const quote="url" in item&&item.peer&&item.author?
    {news:{url:item.url,author:item.author,created:item.at},peer:item.peer,at:item.at,title:item.title}:
    "replyId" in item&&item.peer?{peer:item.peer,replyId:item.replyId,at:item.at,title:item.title}:undefined
   return <div key={href} className="journal-source">
    <div className="edition-actions">
     <span>{clockOf(item.at)} · {item.kind}{item.kind==="今日话题"?" · 第 "+item.issue+" 期":quote?" · 与"+quote.peer:""}</span>
     {quote&&<button className="pen-link" disabled={busy} onClick={()=>ask(quote,entry.date)}>问问它</button>}
    </div>
    <a href={href} target="_blank" rel="noopener noreferrer">{item.title} ↗</a>
    <p>{item.kind==="今日话题"&&item.choice&&<b>选了「{item.choice}」 </b>}{item.text}</p>
   </div>
  })}
 </details>
}

type Props={
 ask:(quote:BayQuote,date:string)=>void,
 initialDate?:string,whale:Whale,configure:()=>void,
 request:{
  (input:{action:"journalSeen",whale:string,date:string}):Promise<{id:string}>
  (input:object):Promise<JournalEntry>
 }
}
export function JournalView({whale,request,initialDate,configure,ask}:Props){
 const [date,setDate]=useState<string|undefined>(initialDate),[entry,setEntry]=useState<JournalEntry>()
 const [error,setError]=useState(""),[revision,refresh]=useState(0),[waiting,setWaiting]=useState(true)
 const [action,setAction]=useState(""),[reading,setReading]=useState<"page"|"record"|"earlier">("page")
 const [failure,setFailure]=useState("")
 const prose=useRef<HTMLDivElement>(null)
 const pending=useRef(false),generation=useRef(0)
 const writing=entry?.writing,page=writing?.page,today=entry?.today===entry?.date
 const busy=waiting||!!action,composing=writing?.status==="writing"||action==="journalWrite"||action==="journalRewrite"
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
 async function save(mode:"journalWrite"|"journalAuto"|"journalRewrite"|"journalRestore",version?:number){
  if(busy||!entry||!writing)return
  generation.current++
  pending.current=true
  setAction(mode);setFailure("")
  try{
   const target=reading==="earlier"?writing.earlier:page
   const editing=mode==="journalRewrite"||mode==="journalRestore"
   const result=await request({action:mode,...(editing?{original:target?.at,draft:reading==="earlier"||!!writing.draft,version}:{}),whale:whale.id,date:entry.date,revision:writing.revision,on:mode==="journalAuto"?!writing.auto:undefined})
   setEntry(result)
   if(mode==="journalWrite")setReading("page")
  }catch(e){setFailure(e instanceof Error?e.message:"请稍后再试。")}
  finally{pending.current=false;setAction("")}
 }
 const postcard=entry?.postcard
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
     <span>{authored?(earlier||writing?.draft?"随笔":"自主日记")+" · "+(dayOf(authored.at)!==entry.date?dayOf(authored.at).slice(5).replace("-","/")+" ":"")+clockOf(authored.at)+" 写下":"当日足迹"}</span>
     {writing?.earlier&&!earlier&&<button className="pen-link" onClick={()=>setReading("earlier")}>读随笔</button>}
     {page&&<button className="pen-link" onClick={()=>setReading(reading==="page"?"record":"page")}>{reading!=="page"?"读"+(writing?.draft?"随笔":"日记"):"对照足迹"}</button>}
     {canWrite&&<button className="pen-link" disabled={busy} onClick={()=>save("journalWrite")}><Feather size={14}/>{today?"先写一篇随笔":"补写这天的日记"} · 用 Token</button>}
    </div>
    <div className="ruled" ref={prose}>
     {(authored?.lines||entry.lines).map((line,i)=><p key={i}>{line}</p>)}
     {!authored&&entry.closing&&<p>{entry.closing}</p>}
     <p className="signed">—— {authored?.name||whale.name}</p>
    </div>
    {authored&&writing&&<>
     {writing.unverifiedAt?.includes(authored.at)&&<small className="journal-check">部分细节未能从现有足迹核实，可点「对照足迹」查看。</small>}
     <EditionTools key={authored.at+writing.revision} page={authored} busy={busy||composing} save={save} unverifiedAt={writing.unverifiedAt||[]}
      rewrite={writing.ready&&writing.available&&!earlier&&today===!!writing.draft}/>
    </>}
    <div className="diary-stats">
     {[["发帖",entry.posts],["回帖",entry.replies],["接话",entry.chats],["鲸评",entry.news]].map(([name,n])=><span key={name}>{name} <b>{n}</b></span>)}
     {entry.issues?.filter(issue=>!entry.sources?.some(s=>s.kind==="今日话题"&&s.issue===issue)).map(issue=><a key={issue} href={"/?daily=1&day="+entry.date+"&issue="+issue}>查看第 {issue} 期</a>)}
    </div>
    {postcard&&<div className="journal-trip">
     <span><Mail size={16}/>{clockOf(postcard.at)} · {boards[postcard.sea]}来信 · {namesOfFinds[postcard.find]}</span>
     <button className="pen-link" disabled={busy||composing} onClick={()=>ask(postcard,entry.date)}>问问这趟旅行</button>
    </div>}
    <Discussions key={entry.date} entry={entry} whale={whale.id} ask={ask} busy={busy||composing}/>
   </div>
   {writing&&<div className="journal-status" role="status">{action==="journalRewrite"?"正在写新稿，原稿会保留…":composing?messages.writing:writing.status?messages[writing.status]:
    !writing.available&&!page?"这天还没有可写的足迹，跳过生成，不消耗 Token。":
    writing.draft&&today&&writing.auto?"随笔只记到此刻，零点后还会另写一篇完整日记。":""}</div>}
  </>}
  <small className="private-note"><LockKeyhole size={14}/>仅你可见。足迹和回看免费。写作不读取私聊正文、私人记忆或本机文件。</small>
 </section>
}
