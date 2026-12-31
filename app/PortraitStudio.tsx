"use client"
import { useEffect, useState } from "react"
import { prepareSet } from "../desktop/windows/atlas.mjs"

const names = {cat:"小猫",human:"人形",fish:"小鱼"}
type Form = keyof typeof names
const kinds = Object.keys(names) as Form[]
type Draft = {first:Form,gender:string,appearance:string,reference:string,reading?:boolean}
export const newPortrait = (): Draft => ({first:"cat",gender:"未指定",appearance:"",reference:""})
type SetData = {whale:string, at:number, sheets:Record<Form,string>, preview:Record<Form,string>}
async function library(id:string,item?:SetData):Promise<number[]>{
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{
  const r=indexedDB.open("jingyu-portraits",1)
  r.onupgradeneeded=()=>r.result.createObjectStore("sets")
  r.onsuccess=()=>resolve(r.result)
  r.onerror=()=>reject(r.error)
 })
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction("sets",item?"readwrite":"readonly"),store=tx.objectStore("sets")
   if(item)store.put(item,[id,item.at])
   const q=store.getAllKeys(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]))
   tx.oncomplete=()=>resolve(q.result.map(k=>Number((k as IDBValidKey[])[1])).reverse())
   tx.onabort=()=>reject(tx.error)
  })
 }finally{db.close()}
}
async function openSet(whale:string,at:number):Promise<SetData>{
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open("jingyu-portraits",1)
  r.onerror=()=>reject(r.error)
  r.onsuccess=()=>{
   const q=r.result.transaction("sets").objectStore("sets").get([whale,at])
   q.onsuccess=()=>q.result?resolve(q.result):reject()
   q.onerror=()=>reject(q.error)
   r.result.close()
  }
 })
}
async function readPhoto(file:File){
 if(!["image/jpeg","image/png"].includes(file.type)||file.size>16777216)throw Error()
 const img=await createImageBitmap(file)
 try{
  const canvas=document.createElement("canvas"), c=canvas.getContext("2d")!
  for(const side of [1024,768,512,384]){
   const scale=Math.min(1,side/Math.max(img.width,img.height))
   canvas.width=Math.max(1,Math.round(img.width*scale))
   canvas.height=Math.max(1,Math.round(img.height*scale))
   c.fillStyle="white";c.fillRect(0,0,canvas.width,canvas.height)
   c.drawImage(img,0,0,canvas.width,canvas.height)
   const jpg=canvas.toDataURL("image/jpeg",0.84)
   if(jpg.length<235000)return jpg
  }
  throw Error()
 }finally{img.close()}
}
export async function generatePortrait(whale:string,draft:Draft,signal?:AbortSignal){
 const response=await fetch("/api/portraits",{method:"POST",redirect:"error",headers:{"x-jingyu":"1","content-type":"application/json"},
  body:JSON.stringify({whale,...draft}),signal})
 const result=await response.json().catch(()=>null) as {sheets?:Record<Form,string>,error?:string}|null
 if(!response.ok||!result?.sheets)throw Error(result?.error||"画室连接中断，请稍后再试。")
 const sheets=result.sheets,preview={} as Record<Form,string>
 for(const kind of kinds){
  const sheet=await prepareSet(sheets[kind],kind==="cat",true,kind==="fish")
  const tile=document.createElement("canvas")
  tile.width=288;tile.height=272
  tile.getContext("2d")!.drawImage(sheet,0,0)
  preview[kind]=tile.toDataURL()
 }
 signal?.throwIfAborted()
 const item={whale,at:Date.now(),sheets,preview}
 const saved=await library(whale,item).then(()=>true,()=>false)
 return {item,saved}
}
export function downloadPortrait(item:SetData){
 const blob=new Blob([JSON.stringify({format:"jingyu-1",green:true,...item.sheets})],{type:"application/octet-stream"})
 const a=document.createElement("a")
 a.href=URL.createObjectURL(blob)
 a.download="鲸语三形态-"+item.at+".jingyu"
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function PortraitFields({draft,change,busy}:{draft:Draft,change:(value:Draft)=>void,busy:boolean}){
 const [error,warn]=useState("")
 return <fieldset disabled={busy||draft.reading} style={{border:0,padding:0,margin:0,minWidth:0,display:"grid",gap:10}}>
  <div className="pills ideas" aria-label="先画哪种形态" role="group"><span>先画</span>{kinds.map(k=>
   <button type="button" key={k} className={draft.first===k?"picked":""} aria-pressed={draft.first===k} onClick={()=>change({...draft,first:k})}>{names[k]}</button>)}</div>
  <div className="pills ideas" role="group" aria-label="本次生成的性别"><span>性别</span>{["未指定","女","男","中性"].map(g=>
   <button type="button" key={g} className={draft.gender===g?"picked":""} aria-pressed={draft.gender===g} onClick={()=>change({...draft,gender:g})}>{g==="未指定"?"不限":g}</button>)}</div>
  <label><span>外貌提示词 · 可选<small>{draft.appearance.length} / 400</small></span>
   <textarea rows={2} maxLength={400} value={draft.appearance} placeholder="例如，蓝眼睛、奶白色短毛，右耳别一枚红色蝴蝶结。" onChange={e=>change({...draft,appearance:e.target.value})}/></label>
  <label style={{display:"flex",flexDirection:"row",alignItems:"center",justifyContent:"space-between",cursor:"pointer",background:"var(--sky)",borderRadius:12,padding:"10px 14px"}}>
   <span>{names[draft.first]}参考图 · 可选</span><span style={{color:"var(--blue)"}}>{draft.reading?"读取中…":draft.reference?"更换图片":"选择 PNG / JPG"}</span>
   <input type="file" accept="image/png,image/jpeg" onChange={async e=>{
   const file=e.target.files?.[0];e.target.value=""
   if(!file)return
   change({...draft,reading:true});warn("")
   try{change({...draft,reading:false,reference:await readPhoto(file)})}
   catch{change({...draft,reading:false,reference:""});warn("请选择不超过 16 MB 的 PNG 或 JPEG 图片。")}
  }}/></label>
  {error&&<small role="alert">{error}</small>}
  {draft.reference&&<div className="pills ideas"><img src={draft.reference} alt="参考图预览" style={{objectFit:"contain",width:76,height:76,borderRadius:10}}/>
   <button type="button" onClick={()=>change({...draft,reference:""})}>移除</button></div>}
  <small>先绘制{names[draft.first]}，再根据新图画另两种形态。测试期免费。性别、外貌提示词、造型描述和所选图片将交给 Zhient 绘制。套装仅保存在此浏览器，请勿上传隐私内容。</small>
 </fieldset>
}
export function PortraitStudio({id}:{id:string}){
 const [draft,setDraft]=useState(newPortrait),[opened,show]=useState(false)
 const [current,set]=useState<SetData>(),[times,list]=useState<number[]>([])
 const [task,start]=useState<AbortController>(),[note,say]=useState("")
 useEffect(()=>{
  let disposed=false
  library(id).then(async keys=>{
   const times=keys
   const last=times.length?await openSet(id,times[0]):undefined
   if(!disposed){list(times);set(last)}
  }).catch(()=>say("本机画册不可用，完成后请下载套装。"))
  return ()=>{disposed=true}
 },[id])
 async function draw(){
  const job=new AbortController()
  start(job);say("正在绘制三套动作，请保持此页面打开…")
  try{
   const {item,saved}=await generatePortrait(id,draft,job.signal)
   set(item);if(saved)list(old=>[item.at,...old])
   say(saved?"已存入此浏览器。下载后可在桌宠的三形态造型里导入。":"本地空间不足，请立即下载套装。")
   setDraft(newPortrait());show(false)
  }catch(e){say(job.signal.aborted?"已取消绘制。":(e as Error).message)}
  finally{start(undefined)}
 }
 return <section className="editor profile-fields">
  <strong>三形态画室</strong>
  {current&&<>
   <div style={{display:"flex",background:"#eef8ff",borderRadius:14}}>{kinds.map(k=><img key={k} alt={names[k]} src={current.preview[k]} style={{width:"33.33%"}}/>)}</div>
   {times.length>1&&<select aria-label="本机套装" disabled={!!task} value={current.at} onChange={e=>openSet(id,Number(e.target.value)).then(set).catch(()=>say("套装读取失败。"))}>
    {times.map(t=><option key={t} value={t}>{new Date(t).toLocaleString()}</option>)}</select>}
   <button type="button" onClick={()=>downloadPortrait(current)}>下载桌宠套装 · 48 格动作</button>
  </>}
  {note&&<small role="status">{note}</small>}
  {opened&&<PortraitFields draft={draft} change={setDraft} busy={!!task}/>}
  <div style={{display:"flex",gap:10,justifyContent:"flex-end"}}>
   {opened&&!task&&<button type="button" disabled={draft.reading} onClick={()=>{show(false);setDraft(newPortrait())}}>取消</button>}
   <button type="button" className="primary" disabled={draft.reading} onClick={()=>task?task.abort():opened?draw():show(true)}>{task?"停止绘制":opened?"开始绘制 · 免费":current?"再生成一套":"生成小猫、人形和小鱼"}</button>
  </div>
 </section>
}
