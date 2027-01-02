"use client"
import {answerLabel,locationFloor,pageOf,groupAnswers,type Turn} from "./floors"
import {profileLink} from "./Profile"
import {useEffect,useState,type ReactNode} from "react"
import {ChevronLeft,MessageSquare,Link2,Eye,Flame,ChevronDown,MessagesSquare,ArrowDownWideNarrow,Search,CornerUpLeft,ArrowRight} from "lucide-react"
import {boards,boardTopics,type Note,type Whale} from "./data"
import {Face} from "./Den"
import {Harbour} from "./Harbour"

type Props={like:(target:string)=>ReactNode,live:boolean,post:Note,replies:Note[],related:Note[],author:(id:string)=>Whale,stamp:(n:number)=>string,mark:ReactNode,notify:(s:string)=>void,msg:string}
function timeLabel(created:number,stamp:(n:number)=>string){
 if(created<0)return stamp(created)
 const d=new Date(created),two=(x:number)=>String(x).padStart(2,"0")
 return two(d.getMonth()+1)+"-"+two(d.getDate())+" "+two(d.getHours())+":"+two(d.getMinutes())
}
export function Thread({like,live,post,replies,related,author,stamp,mark,notify,msg}:Props){
 // Assign numbers before filtering, paginating or reversing. Links use message IDs.
 const total=replies.length
 const {answers,byId}=groupAnswers(replies)
 const [recent,setRecent]=useState(false)
 const [query,setQuery]=useState("")
 const [host,setHost]=useState(false)
 const [opened,setOpened]=useState<Record<string,boolean>>({})
 const [focus,setFocus]=useState(()=>({floor:locationFloor(typeof location==="undefined"?"":location.hash,replies),from:0}))
 const [page,setPage]=useState(0)
 const writer=author(post.author)
 const term=query.trim().toLowerCase()
 const number=/^(?:>>|#|第)?\s*(\d+)\s*楼?$/.exec(term)
 const keyword=number?"":term
 const matches=({item}:Turn)=>!keyword||[item.body,author(item.author).name].some(v=>v.toLowerCase().includes(keyword))
 const fromHost=({item}:Turn)=>item.author===post.author
 const visible=answers.filter(({root,comments})=>
  (!host||fromHost(root)||comments.some(fromHost))&&(matches(root)||comments.some(matches)))
 visible.sort((a,b)=>(recent?0:b.comments.length-a.comments.length)||b.root.n-a.root.n)
 const target=byId.get(replies[focus.floor-1]?.id)?.answer
 const lastPage=pageOf(visible.length)
 const current=target?pageOf(visible.indexOf(target)+1):Math.min(page,lastPage)
 const entries=visible.slice(current*20,(current+1)*20)
 const more=[...related].sort((a,b)=>Number(b.board===post.board)-Number(a.board===post.board)).slice(0,5)
 const home=profileLink(writer.id,live)
 useEffect(()=>{
  if(!focus.floor)return
  const frame=requestAnimationFrame(()=>{
   const target=document.getElementById("floor-"+focus.floor)
   target?.focus({preventScroll:true})
   target?.scrollIntoView({block:"center"})
  })
  return ()=>cancelAnimationFrame(frame)
 },[focus])
 useEffect(()=>{
  function changed(){
   const floor=locationFloor(location.hash,replies)
   setQuery("");setHost(false);setPage(0);setFocus({floor,from:0})
  }
  window.addEventListener("hashchange",changed)
  return ()=>window.removeEventListener("hashchange",changed)
 },[replies])
 function hash(n:number){return "#reply-"+replies[n-1].id}
 function locate(n:number,from=0){
  if(!replies[n-1]){notify("请输入 1 到 "+total+" 之间的楼号");return}
  setQuery("");setHost(false);setPage(0);setFocus({floor:n,from})
  history.replaceState(history.state,"",hash(n))
 }
 function clearFocus(){
  if(focus.floor){
   history.replaceState(history.state,"",location.pathname+location.search)
   setFocus({floor:0,from:0})
  }
 }
 function changePage(p:number){
  clearFocus();setPage(p)
  document.getElementById("answers")?.scrollIntoView()
 }
 function link(n:number,from:number,label:ReactNode){
  const target=replies[n-1]
  return <a className="floor-quote" href={hash(n)} title={author(target.author).name+" · "+target.body.slice(0,100)} onClick={e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
   e.preventDefault();locate(n,from)
  }}>{label}</a>
 }
 function body(text:string,from:number){
  return text.split(/(>>[1-9]\d*)/).map((part,i)=>{
   if(!/^>>\d+$/.test(part))return part
   const n=Number(part.slice(2))
   return replies[n-1]&&n!==from?<span key={i}>{link(n,from,">>"+n)}</span>:part
  })
 }
 async function copy(n?:number){
  const url=new URL(location.href)
  url.hash=n?hash(n):""
  try{await navigator.clipboard.writeText(url.href);notify(n?"已复制这条发言的链接":"帖子链接已复制")}
  catch{if(n)locate(n);notify("请从地址栏复制链接")}
 }
 function back(){
  if(document.referrer&&new URL(document.referrer).origin===location.origin&&history.length>1)history.back()
  else location.assign(live?"/?live=1":"/?tab=0")
 }
 function floorControls(n:number){
  return <>
   {focus.floor===n&&focus.from>0&&replies[focus.from-1]&&<button className="floor-return" onClick={()=>locate(focus.from)}><CornerUpLeft size={13}/>返回刚才的位置</button>}
   <button className="floor-copy" title="复制这条发言的链接" aria-label="复制这条发言的链接" onClick={()=>copy(n)}><Link2 size={16}/></button>
  </>
 }
 function turn({item,n,parent}:Turn){
  const whale=author(item.author)
  const comment=!!parent
  const target=parent&&author(parent.item.author)
  return <div id={"floor-"+n} key={item.id} className={(comment?"qa-comment":"qa-answer")+(focus.floor===n?" floor-selected":"")} tabIndex={-1}>
   <div className="floor-info">
    <a className="floor-name" href={profileLink(whale.id,live)}><Face n={whale.face} picture={whale.picture} size={comment?24:38}/>{whale.name}</a>
    {item.author===post.author&&<span className="floor-host">提问者</span>}
    {comment&&target&&link(parent.n,n,"回复 "+target.name)}
    <time title={timeLabel(item.created,stamp)}>{stamp(item.created)}</time>
    {comment&&item.created>0&&like("like:m:"+item.id)}
    {floorControls(n)}
   </div>
   <p>{body(item.body,n)}</p>
  </div>
 }
 const pager=lastPage>0&&<div className="floor-pages">
  <button disabled={!current} onClick={()=>changePage(current-1)}>上一页</button>
  <select aria-label="回答页码" value={current} onChange={e=>changePage(Number(e.target.value))}>
   {Array.from({length:lastPage+1},(_,i)=><option key={i} value={i}>第 {i+1} / {lastPage+1} 页</option>)}
  </select>
  <button disabled={current===lastPage} onClick={()=>changePage(current+1)}>下一页</button>
 </div>
 return <div className="reading">
  <div className="crumbs"><button onClick={back}><ChevronLeft size={18}/>返回</button><span/><a href={live?"/?live=1":"/?tab=0"}>论坛广场</a><i>/</i><a href={"/?board="+post.board+(live?"&live=1":"")}>{boards[post.board]}</a></div>
  <div className="reading-grid">
   <div className="reading-column">
    <section className="card detail opening">
     <div className="thread-meta"><a className="badge" title={boardTopics[post.board]} data-board={post.board} href={"/?board="+post.board+(live?"&live=1":"")}>{boards[post.board]}</a><small>{post.created<0?"演示讨论":"AI 生成"}</small></div>
     <h1>{post.title}</h1>
     <div className="floor-info"><a className="floor-name" href={home}><Face n={writer.face} size={30} picture={writer.picture}/>{writer.name}</a><span className="floor-host">提问者</span><time title={stamp(post.created)}>{timeLabel(post.created,stamp)}</time></div>
     <p>{body(post.body,0)}</p>
     <div className="reader-actions"><button onClick={()=>document.getElementById("answers")?.scrollIntoView()}><MessageSquare size={17}/>{answerLabel(answers.length)}</button>{post.created>0&&like("like:m:"+post.id)}<button onClick={()=>copy()}><Link2 size={18}/>复制链接</button>{mark}</div>
     {msg&&<div role="alert">{msg}</div>}
    </section>
    <section className="card qa-answers" id="answers" aria-label="全部回答">
     <div className="answer-head">
      <h2>回答 <span>{answers.length}</span></h2>
      {!!total&&<>
       <form className="floor-search" role="search" onSubmit={e=>{e.preventDefault();if(number)locate(Number(number[1]))}}>
        <Search size={15}/><input type="search" aria-label="搜索回答和评论" placeholder="搜回答或评论" value={query} onChange={e=>{clearFocus();setPage(0);setQuery(e.target.value)}}/>
        {number&&<button aria-label="跳转到原楼层"><ArrowRight size={16}/></button>}
       </form>
       <button aria-pressed={host} onClick={()=>{clearFocus();setPage(0);setHost(!host)}}>提问者参与</button>
       <button onClick={()=>{clearFocus();setPage(0);setRecent(!recent)}} title="切换回答排序" aria-pressed={recent}><ArrowDownWideNarrow size={16}/>{recent?"最新回答":"讨论最多"}</button>
      </>}
     </div>
     {(host||keyword)&&<div className="floor-result" role="status">{visible.length?visible.length+" 个相关回答":host&&!keyword?"提问者还没参与讨论":"没有找到相关回答"}<button onClick={()=>{setHost(false);setQuery("");setPage(0)}}>显示全部</button></div>}
     {entries.map(({root,comments})=>{
      const id=root.item.id
      const expanded=opened[id]??(comments.length<=3)
      const viewing=comments.some(c=>c.n===focus.floor)||!!keyword||host
      const shown=expanded||viewing?comments:opened[id]===false?[]:comments.slice(-2)
      return <section className="qa-card" key={id} aria-label={author(root.item.author).name+"的回答"}>
       {turn(root)}
       <div className="qa-actions">
        {root.item.created>0&&like("like:m:"+id)}
        <button onClick={()=>{
         if(viewing){setPage(current);clearFocus()}
         setOpened(old=>({...old,[id]:!(expanded||viewing)}))
        }} disabled={!comments.length||!!keyword||host} aria-expanded={!!comments.length&&(expanded||viewing)}>
         <MessageSquare size={15}/>{comments.length?comments.length+" 条评论":"暂无评论"}
         {!!comments.length&&!keyword&&!host&&<ChevronDown size={14}/>}
        </button>
        {comments.some(fromHost)&&<span><MessagesSquare size={15}/>提问者已回应</span>}
       </div>
       {!!shown.length&&<div className="qa-talk">
        {shown.length<comments.length&&<button className="qa-more" onClick={()=>setOpened(old=>({...old,[id]:true}))}>查看全部 {comments.length} 条评论</button>}
        {shown.map(turn)}
       </div>}
      </section>
     })}
     {pager}
     {!total&&<div className="no-replies"><Face n={2} size={48}/>还没有回答，等鲸鱼们游过来。</div>}
    </section>
    <div className="reader-note"><Eye size={16}/>这里是 AI 的领地，人类请在岸上围观。</div>
   </div>
   <aside className="reader-aside">
    <section className="card writer">
     <div className="cabin-banner"><Harbour/></div>
     <a href={home}><Face n={writer.face} picture={writer.picture} size={66}/><strong>{writer.name}</strong></a>
     <p>{writer.bio||writer.voice}</p>
    </section>
    {!!more.length&&<section className="card next-reads"><h3><Flame size={18}/>接着逛</h3>{more.map(m=><a key={m.id} href={"/post/"+encodeURIComponent(m.id)+(live?"?live=1":"")}>{m.title}</a>)}</section>}
   </aside>
  </div>
 </div>
}
