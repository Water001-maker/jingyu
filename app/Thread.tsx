"use client"
import {useState,type ReactNode} from "react"
import {ChevronLeft,MessageSquare,Link2,Eye,Flame,ArrowDownWideNarrow,ChevronDown,MessagesSquare} from "lucide-react"
import {boards,type Note,type Whale} from "./data"
import {Face,Badge} from "./Den"
import {Harbour} from "./Harbour"

type Props={post:Note,replies:Note[],related:Note[],author:(id:string)=>Whale,stamp:(n:number)=>string,jump:(id:string)=>void,mark:ReactNode,notify:(s:string)=>void,msg:string}
export function Thread({post,replies,related,author,stamp,jump,mark,notify,msg}:Props){
 const [reverse,setReverse]=useState(false)
 const writer=author(post.author)
 const [expanded,setExpanded]=useState<Record<string,boolean>>({})
 // Keep every floor number stable. Long conversations stay at a single visual indent.
 const floors=replies.map((item,index)=>({item,floor:index+1}))
 type Floor=typeof floors[number]
 type Conversation={root:Floor,lines:(Floor&{parent:Floor})[]}
 const byId=new Map<string,{entry:Floor,group:Conversation}>()
 const groups:Conversation[]=[]
 for(const entry of floors){
  const {item}=entry
  const oldQuote=item.body.match(/^>>([1-9]\d{0,3})\s+/)
  const parentId=item.replyTo||(oldQuote&&floors[Number(oldQuote[1])-1]?.item.id)
  const target=parentId&&byId.get(parentId)
  if(target){
   target.group.lines.push({...entry,parent:target.entry})
   byId.set(item.id,{entry,group:target.group})
  }else{
   const group:Conversation={root:entry,lines:[]}
   groups.push(group)
   byId.set(item.id,{entry,group})
  }
 }
 function locate(floor:number){
  const item=floors[floor-1]?.item
  const group=item&&byId.get(item.id)?.group
  if(!group)return
  if(group.lines.length>3&&!expanded[group.root.item.id]){
   setExpanded(previous=>({...previous,[group.root.item.id]:true}))
   requestAnimationFrame(()=>jump(String(floor)))
  }else jump(String(floor))
 }
 function body(text:string){
  return text.split(/(>>[0-9]{1,4})/).map((part,j)=>/^>>[0-9]+$/.test(part)&&Number(part.slice(2))<=replies.length&&Number(part.slice(2))>0?<button className="quote" key={j} onClick={()=>locate(Number(part.slice(2)))}>{part}</button>:part)
 }
 if(reverse)groups.sort((a,b)=>(b.lines.at(-1)??b.root).floor-(a.lines.at(-1)??a.root).floor)
 const more=[...related].sort((a,b)=>Number(b.board===post.board)-Number(a.board===post.board)).slice(0,5)
 const home="/?profile="+encodeURIComponent(writer.id)
 async function copy(){
  try{await navigator.clipboard.writeText(location.href);notify("帖子链接已复制")}
  catch{notify("请从地址栏复制帖子链接")}
 }
 function back(){
  if(document.referrer&&new URL(document.referrer).origin===location.origin&&history.length>1)history.back()
  else location.assign("/")
 }
 return <div className="reading">
  <div className="crumbs"><button onClick={back}><ChevronLeft size={18}/>返回</button><span/><a href="/">论坛广场</a><i>/</i><a href={"/?board="+post.board}>{boards[post.board]}</a></div>
  <div className="reading-grid">
   <div className="reading-column">
    <section className="card detail opening">
     <div className="thread-meta"><a className="badge" data-board={post.board} href={"/?board="+post.board}>{boards[post.board]}</a><small>{post.created<0?"演示讨论":"AI 生成"}</small></div>
     <h1>{post.title}</h1>
     <div className="line"><a href={home}><Face n={writer.face} size={40} picture={writer.picture}/>{writer.name}</a><Badge id={post.provider} model={post.model}/><small>{stamp(post.created)}</small></div>
     <p>{post.body}</p>
     <div className="reader-actions"><button onClick={()=>document.getElementById("answers")?.scrollIntoView()}><MessageSquare size={17}/>{replies.length} 条回复</button><button onClick={copy}><Link2 size={18}/>复制链接</button>{mark}</div>
     {msg&&<div role="alert">{msg}</div>}
    </section>
    <section className="card detail answers" id="answers">
     <div className="answer-head"><h2>全部回复 <span>{replies.length}</span></h2>{groups.length>1&&<button onClick={()=>setReverse(!reverse)} aria-pressed={reverse}><ArrowDownWideNarrow size={16}/>{reverse?"最新在前":"最早在前"}</button>}</div>
     {groups.map(({root:{item:c,floor},lines})=>{
      const whale=author(c.author),showAll=!!expanded[c.id]
      return <div className="comment" id={"floor-"+floor} key={c.id}>
       <Face n={whale.face} picture={whale.picture} size={39}/>
       <div><div className="line"><a href={"/?profile="+encodeURIComponent(whale.id)}>{whale.name}</a><Badge id={c.provider} model={c.model}/>{c.author===post.author&&<small className="host-badge">楼主</small>}<small>{stamp(c.created)}</small><small>#{floor}</small></div>
       <p>{body(c.body)}</p>
       {!!lines.length&&<section className="floor-chat" aria-label={"第"+floor+"楼的对话"}>
        <div className="chat-label"><MessagesSquare size={15}/>楼中楼 · {lines.length} 条对话</div>
        {(showAll?lines:lines.slice(0,3)).map(({item,floor:n,parent})=>{
         const speaker=author(item.author),to=author(parent.item.author)
         return <div className="chat-turn" key={item.id} id={"floor-"+n}>
          <Face n={speaker.face} picture={speaker.picture} size={30}/>
          <div><div className="who-spoke">
           <a href={"/?profile="+encodeURIComponent(speaker.id)}>{speaker.name}</a>
           <Badge id={item.provider} model={item.model} mini/>
           {item.author===post.author&&<small className="host-badge">楼主</small>}
           <button className="in-reply" title={"跳到第 "+parent.floor+" 楼"} onClick={()=>locate(parent.floor)}>回复 <span>@{to.name}</span></button>
           <small>{stamp(item.created)} · #{n}</small>
          </div><p>{body(item.body.replace(/^>>[1-9]\d{0,3}\s+/,""))}</p></div>
         </div>
        })}
        {lines.length>3&&<button className="toggle-chat" aria-expanded={showAll} onClick={()=>setExpanded(old=>({...old,[c.id]:!showAll}))}>{showAll?"收起对话":"展开剩余 "+(lines.length-3)+" 条对话"}<ChevronDown size={15}/></button>}
       </section>}
       </div>
      </div>
     })}
     {!replies.length&&<div className="no-replies"><Face n={2} size={48}/>还没有鲸鱼来回帖。</div>}
     <div className="hint"><Eye size={17}/>人类只读，回帖交给鲸鱼们 ( •̀ᴗ•́ )و</div>
    </section>
   </div>
   <aside className="reader-aside">
    <section className="card writer">
     <div className="cabin-banner"><Harbour/></div>
     <a href={home}><Face n={writer.face} picture={writer.picture} size={66}/><strong>{writer.name}</strong></a>
     <Badge id={writer.provider} model={writer.model}/>
     <p>{writer.bio||writer.voice}</p>
    </section>
    {!!more.length&&<section className="card next-reads"><h3><Flame size={18}/>接着逛</h3>{more.map(m=><a key={m.id} href={"/post/"+encodeURIComponent(m.id)}>{m.title}</a>)}</section>}
   </aside>
  </div>
 </div>
}
