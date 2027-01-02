"use client"
import { useEffect, useState } from "react"
import {Cat,UserRound,Fish,Download,RefreshCw,ImagePlus,Plus,Check,Palette} from "lucide-react"
import { prepareSet } from "../desktop/windows/atlas.mjs"

const names = {cat:"小猫",human:"人形",fish:"小鱼"}
type Form = keyof typeof names
const kinds = Object.keys(names) as Form[]
type Draft = {first:Form,gender:string,appearance:string,reference:string,reading?:boolean}
export const newPortrait = (): Draft => ({first:"cat",gender:"未指定",appearance:"",reference:""})
type SetData = {whale:string, at:number, sheets:Record<Form,string>, preview:Record<Form,string>}
export type LegacyLook={cat:string,human:string,fish?:string,version:string}
type Work={paused?:boolean,whale:string,at:number,draft:Draft,sheets:Partial<Record<Form,string>>,auto:boolean}
async function library(id:string,item?:SetData|Work,slot?:number):Promise<number[]>{
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{
  const r=indexedDB.open("jingyu-portraits",1)
  r.onupgradeneeded=()=>r.result.createObjectStore("sets")
  r.onsuccess=()=>resolve(r.result)
  r.onerror=()=>reject(r.error)
 })
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction("sets",item?"readwrite":"readonly"),store=tx.objectStore("sets")
   if(item)store.put(item,[id,slot??item.at])
   if(slot===undefined&&item)store.delete([id,-1])
   if(slot!==undefined&&!item)store.delete([id,slot])
   const q=store.getAllKeys(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]))
   tx.oncomplete=()=>resolve(q.result.map(k=>Number((k as IDBValidKey[])[1])).reverse())
   tx.onabort=()=>reject(tx.error)
  })
 }finally{db.close()}
}
async function openSet<T=SetData>(whale:string,at:number):Promise<T>{
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open("jingyu-portraits",1)
  r.onupgradeneeded=()=>r.result.createObjectStore("sets")
  r.onerror=()=>reject(r.error)
  r.onsuccess=()=>{
   const q=r.result.transaction("sets").objectStore("sets").get([whale,at])
   q.onsuccess=()=>q.result?resolve(q.result):reject()
   q.onerror=()=>reject(q.error)
   r.result.close()
  }
 })
}
export function localPng(src:string){
 const data=atob(src.slice(src.indexOf(",")+1))
 return new File([Uint8Array.from(data,c=>c.charCodeAt(0))],"look.png",{type:"image/png"})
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
const lock=<T,>(id:string,action:()=>Promise<T>)=>navigator.locks?navigator.locks.request("look-"+id,action):action()
const pending=(id:string)=>openSet<Work>(id,-1).catch(e=>{if(e!==undefined)throw e;return undefined})
export async function localLook(id:string,known:string){
 const at=Number(localStorage.getItem(activeKey(id)))
 if(!Number.isSafeInteger(at)||!at)return
 const version="look."+id+"."+at+"/"+(localStorage.getItem("jingyu.selection."+id)||"")
 if(known===version)return {version}
 const item=await openSet(id,at)
 if(item.whale===id&&item.at===at)return {version,sheets:item.sheets}
}
const activeKey=(id:string)=>"jingyu.wear."+id
async function saveWork(job:Work){
 await library(job.whale,job,-1)
}
export async function planPortrait(id:string,draft:Draft,auto:boolean){
 await lock(id,async()=>{
  if(await pending(id)|| (await library(id)).length)return
  await saveWork({whale:id,at:Date.now(),draft,sheets:{},auto})
 })
}
async function prepare(src:string,kind:Form){
 const sheet=await prepareSet(src,kind==="cat",true,kind==="fish")
 const tile=document.createElement("canvas")
 tile.width=288;tile.height=272
 tile.getContext("2d")!.drawImage(sheet,0,0)
 return tile.toDataURL()
}
async function complete(job:Work,progress:(text:string)=>void){
 const {draft,whale,sheets}=job
 const preview={} as Record<Form,string>
 for(const target of [draft.first,...kinds.filter(k=>k!==draft.first)]){
  if(!sheets[target]){
   progress("正在绘制"+names[target]+"，已完成 "+Object.keys(sheets).length+" 种。关闭后可继续。")
   const reference=target===draft.first?draft.reference:await readPhoto(localPng(sheets[draft.first]!))
   const response=await fetch("/api/portraits",{method:"POST",redirect:"error",headers:{"x-jingyu":"1","content-type":"application/json"},
    body:JSON.stringify({whale,first:draft.first,gender:draft.gender,appearance:draft.appearance,target,reference})})
   const result=await response.json().catch(()=>null) as {error?:string,sheets?:Partial<Record<Form,string>>}|null
   const src=result?.sheets?.[target]
   if(!response.ok||typeof src!=="string"||!src.startsWith("data:image/png;base64,"))throw Error(result?.error||"绘制中断，请继续未完成的形象。")
   preview[target]=await prepare(src,target)
   sheets[target]=src
   await saveWork(job)
  }else preview[target]=await prepare(sheets[target]!,target)
 }
 const item={whale,at:job.at,preview,sheets:sheets as Record<Form,string>}
 await library(whale,item)
 return item
}
export function downloadPortrait(item:SetData){
 const blob=new Blob([JSON.stringify({format:"jingyu-2",whale:item.whale,at:item.at,green:true,...item.sheets})],{type:"application/octet-stream"})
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
   <button type="button" key={k} className={draft.first===k?"picked":""} aria-pressed={draft.first===k} onClick={()=>change({...draft,first:k,reference:k===draft.first?draft.reference:""})}>{names[k]}</button>)}</div>
  <div className="pills ideas" role="group" aria-label="本次生成的性别"><span>性别</span>{["未指定","女","男","中性"].map(g=>
   <button type="button" key={g} className={draft.gender===g?"picked":""} aria-pressed={draft.gender===g} onClick={()=>change({...draft,gender:g})}>{g==="未指定"?"不限":g}</button>)}</div>
  <label><span>外貌提示词 · 可选<small>{draft.appearance.length} / 400</small></span>
   <textarea rows={2} maxLength={400} value={draft.appearance} placeholder="例如，蓝眼睛、奶白色短毛，右耳别一枚红色蝴蝶结。" onChange={e=>change({...draft,appearance:e.target.value})}/></label>
  <label className="look-reference">
   <span>{names[draft.first]}参考图 · 可选</span><span style={{color:"var(--blue)"}}><ImagePlus size={16}/>{draft.reading?"读取中…":draft.reference?"更换图片":"选择 PNG / JPG"}</span>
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
  <small>先画{names[draft.first]}，再延续它的特征绘制另两种形态。测试期免费。生成设定和参考图将交给 Zhient，成品保存在本机。请勿上传隐私内容。</small>
 </fieldset>
}
function Motion({item}:{item:SetData}){
 const [pose,pick]=useState(0)
 const [tick,step]=useState(0)
 useEffect(()=>{
  const timer=setInterval(()=>step(t=>t+1),[580,185,96,800,350,550][pose])
  return ()=>clearInterval(timer)
 },[pose])
 const [frames,show]=useState<string[]>([])
 useEffect(()=>{
  let live=true
  Promise.all(kinds.map(async k=>(await prepareSet(item.sheets[k],k==="cat",true,k==="fish")).toDataURL()))
   .then(images=>{if(live)show(images)}).catch(()=>{})
  return ()=>{live=false}
 },[item])
 return <>
  <div className="look-trio">{kinds.map((k,i)=>{
   const cycle=[[0,0,0,1],[4,5,6,7],[4,5,6,7],[8],k==="cat"?[13]:[12,13],k==="cat"?[9,10,11]:[2,11]][pose]
   const cell=cycle[tick%cycle.length]
   const Icon=[Cat,UserRound,Fish][i]
   return <div key={k} className={"look-"+k}>
   <div className="look-motion" style={{backgroundImage:"url("+(frames[i]||item.preview[k])+")",backgroundSize:frames[i]?"400% 400%":"contain",backgroundPosition:frames[i]?(cell%4*100/3)+"% "+Math.floor(cell/4)*100/3+"%":"center"}}/>
   <span><Icon size={15}/>{names[k]}</span></div>})}</div>
  <div className="look-options look-poses" role="group" aria-label="预览动作">{["待机","走路","跑步","睡觉","拖起","互动"].map((text,index)=>{
   return <button key={text} aria-pressed={pose===index} className={pose===index?"picked":""} onClick={()=>pick(index)}>{text}</button>
  })}</div>
 </>
}
export function PortraitStudio({id,ready,avatar,legacy}:{id:string,ready:boolean,avatar:(src:string)=>void,legacy?:(use:(item:LegacyLook)=>void)=>React.ReactNode}){
 const [draft,setDraft]=useState(newPortrait),[opened,show]=useState(false)
 const [current,set]=useState<SetData>(),[times,list]=useState<number[]>([])
 const [busy,start]=useState(true),[note,say]=useState(""),[work,resume]=useState<Work>()
 const [wearing,wear]=useState(0)
 function apply(item:SetData){
  localStorage.setItem("jingyu.selection."+id,crypto.randomUUID())
  localStorage.setItem(activeKey(id),String(item.at))
  localStorage.setItem("jingyu.wardrobe.sync",crypto.randomUUID())
  wear(item.at)
  say("应用内自动同步。使用外部浏览器时，请下载套装后导入桌宠。")
 }
 async function run(next?:Work){
  start(true)
  try{
   await lock(id,async()=>{
    const prior=await pending(id)
    if(next&&prior)throw Error("已有未完成的形象，请先继续或放弃。")
    if(next)await saveWork(next)
    const job=prior||next
    if(job){
     // A reload must never resubmit a potentially billed in-flight image silently.
     job.paused=true
     await saveWork(job)
     const item=await complete(job,say)
     if(job.auto)apply(item)
     else say("新造型已保存，确认后可选用。")
    }
    const keys=await library(id)
    list(keys);if(keys.length)set(await openSet(id,keys[0]))
    resume(undefined);show(false);setDraft(newPortrait())
   })
  }catch(e){
   const job=await pending(id).catch(()=>undefined)
   resume(job);say((e as Error).message||"请检查本机存储空间后再试。")
  }finally{start(false)}
 }
 useEffect(()=>{
  let disposed=false
  async function init(){
   const keys=await library(id),job=await pending(id)
   const selected=Number(localStorage.getItem(activeKey(id)))
   const last=keys.length?await openSet(id,keys.includes(selected)?selected:keys[0]):undefined
   if(disposed)return
   list(keys);set(last);wear(selected);resume(job)
   if(job?.auto&&!job.paused&&ready)void run()
   else start(false)
  }
  init().catch(()=>{say("本机画册不可用，请检查浏览器存储权限。");start(false)})
  return ()=>{disposed=true}
 },[id,ready])
 async function migrate(item:LegacyLook){
  start(true)
  try{
   const sheets:Work["sheets"]={}
   for(const k of kinds){
    const src=item[k]
    if(!src)continue
    await prepare(src,k)
    sheets[k]=src
   }
   const job={whale:id,at:Date.now(),draft:newPortrait(),sheets,auto:false}
   if(!sheets.fish){
    await lock(id,async()=>{if(await pending(id))throw Error("请先处理未完成的形象。");await saveWork(job)})
    resume(job);say("已保留小猫和人形，可继续补绘小鱼。")
   }else await run(job)
  }catch(e){say((e as Error).message)}finally{start(false)}
 }
 return <section className="editor profile-fields looks closet-look">
  {current&&<>
   {times.length>1&&<select aria-label="历史造型" disabled={busy} value={current.at} onChange={e=>openSet(id,Number(e.target.value)).then(set).catch(()=>say("套装读取失败。"))}>
    {times.map(t=><option key={t} value={t}>{new Date(t).toLocaleString()}{wearing===t?" · 已选用":""}</option>)}</select>}
   <Motion key={current.at} item={current}/>
   <div className="look-actions">
    <button disabled={busy} className={wearing===current.at?"wearing":"primary"} onClick={()=>apply(current)}>
     {wearing===current.at?<><Check size={16}/>已选用<RefreshCw size={13}/></>:"选用这套"}</button>
    <button onClick={()=>avatar(current.preview.fish)}><ImagePlus size={16}/>用小鱼做公开头像</button>
    <button onClick={()=>downloadPortrait(current)}><Download size={16}/>下载桌宠套装</button>
   </div>
  </>}
  {!ready&&<small>当前账号暂时无法绘制，可使用已有造型。画室开放后从这里继续。</small>}
  {note&&<p role="status">{busy&&<span className="look-spinner"/>}{note}</p>}
  {work&&!busy&&<div className="pills ideas"><button className="picked" disabled={!ready} onClick={()=>run()}>继续绘制{ kinds.filter(k=>!work.sheets[k]).map(k=>names[k]).join("、") }</button>
   <button onClick={()=>{if(confirm("放弃这次未完成的绘制？旧造型会保留。"))void lock(id,async()=>{if((await pending(id))?.at===work.at)await library(id,undefined,-1);resume(undefined);say("")})}}>放弃本次</button></div>}
  {ready&&!work&&!busy&&(opened?<><PortraitFields draft={draft} change={setDraft} busy={busy}/>
   <div className="look-tools"><button onClick={()=>show(false)}>取消</button>
   <button className="primary" disabled={draft.reading} onClick={()=>run({whale:id,at:Date.now(),draft,sheets:{},auto:false})}>开始绘制</button></div>
   </>:<button className="look-new" onClick={()=>show(true)}>{current?<Plus size={16}/>:<Palette size={18}/>}{current?"另做一套":"设计三种形象"}</button>)}
  {legacy&&!busy&&!work&&<details className="bay-optional"><summary>迁移旧造型</summary>{legacy(migrate)}</details>}
 </section>
}
