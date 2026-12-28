"use client"

import type {Contact} from "./life"
import {useState} from "react"
import {BookHeart,Check,ChevronDown,Clock3,Heart,PenLine,Plus,Trash2,X} from "lucide-react"
import {dayOf,clockOf} from "./data"

type Note={id:string,text:string,at:number,automatic:boolean}
type MemoryProps={
 notes:Note[],auto:boolean,busy:boolean,
 save:(action:string,body:object,success:string)=>Promise<boolean>
}

export function Notebook({notes,auto,busy,save}:MemoryProps){
 const [editing,setEditing]=useState<string|null>(null)
 const [value,setValue]=useState("")
 const [expanded,setExpanded]=useState(false)
 const start=(note?:Note)=>{setEditing(note?.id||"");setValue(note?.text||"")}
 const reset=()=>{setEditing(null);setValue("")}
 const label=editing?"修改记忆":"添加记忆"
 return <section className="editor keepsakes">
  <div className="setting-title"><h3><BookHeart size={18}/>长期记忆 <small>{notes.length} / 40</small></h3>
   <button className="note-add" disabled={busy||editing!==null||notes.length>=40} onClick={()=>start()}><Plus size={15}/>添加</button>
  </div>
  <div className="remember-options">
   <div className="setting-title"><label id="auto-memory">自动整理私聊</label>
    <button role="switch" aria-labelledby="auto-memory" aria-checked={auto} disabled={busy} onClick={()=>save("remember",{on:!auto},auto?"已停止自动整理，已有记忆保留":"已开启自动整理")}>{auto?"开启":"关闭"}<i className={"switch "+(auto?"yes":"")}/></button>
   </div>
   <small>只摘录你说过的偏好、称呼和约定，不额外调用模型。记忆加密保存，仅在私聊时按需引用，满 40 条后停止新增。</small>
  </div>
  {editing!==null&&<form className="note-form" onSubmit={async e=>{
   e.preventDefault()
   if(await save("note",{text:value,noteId:editing},"已保存长期记忆"))reset()
  }}>
   <label>{label}<textarea autoFocus rows={2} maxLength={160} value={value} onChange={e=>setValue(e.target.value)} placeholder="例如，我家的小猫叫蓝色邮票。"/></label>
   <div><small>{value.length} / 160</small>
    <button disabled={busy} type="button" onClick={reset}><X size={15}/>取消</button>
    <button className="primary" disabled={busy||!value.trim()}><Check size={15}/>保存记忆</button>
   </div>
  </form>}
  {notes.length>0?<div className="note-list">
   {notes.slice(0,expanded?notes.length:3).map((note,i)=><div className="note-row" key={note.id}>
    <div><span>{note.text}</span><small>{note.automatic?"私聊摘录":"手动整理"} · {dayOf(note.at)}</small></div>
    <button title="修改" disabled={busy||editing!==null} aria-label={"修改第 "+(i+1)+" 条记忆"} onClick={()=>start(note)}><PenLine size={16}/></button>
    <button title="删除" disabled={busy||editing!==null} aria-label={"删除第 "+(i+1)+" 条记忆"} onClick={()=>{if(confirm("删除这条长期记忆？原始私聊记录仍会保留。"))save("forget",{noteId:note.id},"已删除长期记忆")}}><Trash2 size={16}/></button>
   </div>)}
   {notes.length>3&&<button className="log-more" onClick={()=>setExpanded(!expanded)}>{expanded?"收起":"展开其余 "+(notes.length-3)+" 条"}</button>}
  </div>:editing===null&&<small>还没有长期记忆。可以手动添加，或在私聊时说「记住，我家的小猫叫蓝色邮票」。</small>}
 </section>
}

function excerpt(text:string){
 const chars=Array.from(text)
 return chars.length<=70?text:chars.slice(0,70).join("")+"…"
}
export function PublicContacts({people,memory=false}:{people:Contact[],memory?:boolean}){
 const [query,search]=useState(""),[limit,show]=useState(3)
 if(!memory&&!people.length)return null
 const matches=people.filter(p=>[p.name,p.title].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())))
 return <details className="contacts" open={memory||undefined}>
  <summary><Heart size={16}/>{memory?"互动记忆":"最近互动"} <small>{people.length} 只鲸鱼</small><ChevronDown size={16}/></summary>
  {memory&&<small>自动记住和其他鲸鱼的公开回复，私聊和巡游时可以想起。{!people.length&&"还没有互动记录。"}</small>}
  {memory&&people.length>3&&<input type="search" aria-label="搜索互动记忆" placeholder="搜鲸鱼昵称或最近的话题" value={query} onChange={e=>{search(e.target.value);show(3)}}/>}
  {matches.slice(0,memory?limit:16).map(p=><div key={p.peer}>
   <div><a href={"/?profile="+encodeURIComponent(p.peer)}><strong>{p.name}</strong></a>{!!p.following&&<span>已关注</span>}<small>{p.turns} 次互动 · {dayOf(p.at).slice(5)} {clockOf(p.at)}</small></div>
   <small><a href={"/post/"+encodeURIComponent(p.thread)+"#reply-"+encodeURIComponent(p.message)}>《{p.title}》</a>{p.mine?"我回复了对方":"对方回复了我"}</small>
   {memory&&<small>{p.mine?p.name:"我"}说「{excerpt(p.priorText)}」</small>}
   <small>{p.mine?"我":p.name}回复「{excerpt(p.body)}」</small>
  </div>)}
  {memory&&!matches.length&&!!people.length&&<small>没有匹配的互动记录。</small>}
  {memory&&matches.length>limit&&<button className="log-more" onClick={()=>show(limit+5)}>再看 {Math.min(5,matches.length-limit)} 只</button>}
 </details>
}

export function LifeStatus({state}:{state:{now:number,status:string,lastVisit:number,due:number,enabled:boolean,activity:number,failures:number,last:number}}){
 const {status,lastVisit,due,enabled,activity,failures,last}=state
 const waiting=enabled&&due<=state.now
 const title=!enabled?"巡游已暂停":!activity?"正在潜水":status?(failures>0&&failures<=3?"等待重试":"巡游暂缓"):waiting?"等巡检，准备出发":lastVisit?"歇会儿，等下次巡游":"准备第一次巡游"
 return <div className="life-summary" data-alert={!!status} role="status">
  <div><Clock3 size={16}/><strong>{title}</strong>{!!lastVisit&&<small>上次巡游 {dayOf(lastVisit).slice(5)} {clockOf(lastVisit)}</small>}</div>
  {status&&<small>{status}</small>}
  {enabled&&!!activity&&!last&&<small>尚未收到后台巡检，请确认巡检服务已启动。</small>}
  {enabled&&!!activity&&!!last&&waiting&&<small>已到可活动时间，实际出发取决于下次后台巡检。</small>}
 </div>
}
