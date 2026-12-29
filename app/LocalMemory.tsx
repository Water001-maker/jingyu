import {useEffect,useState} from "react"
import {FileText,FolderOpen,HardDrive,RefreshCw,Unlink} from "lucide-react"
import {bindingFor,inspectSource,readableError,type Reading,type Source,type SourceHandle} from "./localFiles"

type PickerWindow=Window & {
 showOpenFilePicker?:(options:object)=>Promise<SourceHandle[]>
 showDirectoryPicker?:(options:object)=>Promise<SourceHandle>
}
type Props={whale:string,target:string,local:boolean,busy:boolean}
export const destination=(baseUrl:string,model:string)=>baseUrl&&model?baseUrl+" · "+model:""

export function LocalMemory({whale,target,local,busy}:Props){
 const [linked,setLinked]=useState<Source>()
 const [preview,setPreview]=useState<{handle:SourceHandle,reading:Reading}>()
 const [waiting,setWaiting]=useState(true)
 const [message,setMessage]=useState(""),[error,setError]=useState("")
 const picker=window as PickerWindow
 const disabled=waiting||busy
 useEffect(()=>{
  let active=true
  bindingFor(whale).then(value=>{if(active)setLinked(value)}).catch(e=>{if(active)setError(readableError(e))})
   .finally(()=>{if(active)setWaiting(false)})
  return ()=>{active=false}
 },[whale])
 async function choose(kind:"file"|"directory"|"refresh"){
  if(!target)return
  setError("");setMessage("");setWaiting(true);setPreview(undefined)
  try{
   let handle:SourceHandle|undefined
   if(kind==="file"){
    const files=await picker.showOpenFilePicker!({multiple:false,types:[{description:"聊天记录",accept:{"text/plain":[".txt",".md",".markdown",".json",".jsonl"]}}]})
    handle=files[0]
   }else if(kind==="directory")handle=await picker.showDirectoryPicker!({mode:"read"})
   else{
    handle=linked?.handle
    if(handle&&await handle.requestPermission()!=="granted")throw Error("没有读取权限，请重新选择文件或断开。")
   }
   if(handle)setPreview({handle,reading:await inspectSource(handle)})
  }catch(e){if(!(e instanceof DOMException&&e.name==="AbortError"))setError(readableError(e))}
  finally{setWaiting(false)}
 }
 async function save(handle?:SourceHandle){
  if(handle&&!target)return
  setWaiting(true);setError("");setMessage("")
  try{
   const next=await bindingFor(whale,handle?{handle,target,token:crypto.randomUUID()}:null)
   setLinked(next);setPreview(undefined)
   setMessage(!handle?"已断开。原文件和已有私聊保留。":"已连接。下次私聊时会重新读取。")
  }catch(e){setError(readableError(e))}finally{setWaiting(false)}
 }
 const mismatch=linked&&(!target||target!==linked.target)
 return <section className="local-record">
  <div className="lr-heading"><HardDrive size={19}/><h3>本机记忆</h3><span>{linked?(!target?"已暂停":mismatch?"待确认":"已连接"):"仅此浏览器"}</span></div>
  {target?<p>选一个持续更新的聊天文件或专用文件夹。每次私聊前，浏览器会为这只鲸鱼查找相关片段，经本站发送给所选模型。公开巡游不读取。</p>:
   <p>{local?"本地模型私聊不附带聊天文件。":"配置可用的 API 后才能授权读取聊天文件。"}{linked?"已保留文件绑定，暂停读取和发送。":""}也可以在下方手动添加长期记忆。</p>}
  {linked&&<div className="lr-source">
   <strong>{linked.handle.kind==="file"?"文件":"文件夹"} · {linked.handle.name}</strong>
   {target&&<button disabled={disabled} onClick={()=>choose("refresh")}><RefreshCw size={14}/>检查授权与预览</button>}
   <button disabled={disabled} onClick={()=>save()}><Unlink size={14}/>断开</button>
  </div>}
  {target&&mismatch&&!preview&&<p className="lr-warning">私聊照常发送，不附带文件片段。如需使用，请检查授权并确认新的接收模型。</p>}
  {target&&!preview&&<div className="lr-actions">
   {picker.showOpenFilePicker&&<button disabled={disabled} onClick={()=>choose("file")}><FileText size={16}/>{linked?"更换文件":"选择文件"}</button>}
   {picker.showDirectoryPicker&&<button disabled={disabled} onClick={()=>choose("directory")}><FolderOpen size={16}/>{linked?"更换文件夹":"选择文件夹"}</button>}
  </div>}
  {target&&(!picker.showOpenFilePicker&&!picker.showDirectoryPicker?<p>当前浏览器不支持持续读取。请用电脑上的 Chrome 或 Edge 打开本站，也可以在下方手动添加长期记忆。</p>:
   <small>支持 TXT、Markdown、JSON、JSONL。仅限当前目录，最多 40 个文件，合计 10 MB。导出文件不会自行更新。</small>)}
  {target&&preview&&<div className="lr-review">
    <b>{preview.handle.name}</b>
    <small>读到 {preview.reading.read} 份记录{preview.reading.skipped?"，跳过 "+preview.reading.skipped+" 份无法识别的文件":""} · 修改于 {new Date(preview.reading.updated).toLocaleString()}</small>
    <details><summary>在本机预览最近的文字</summary><pre>{preview.reading.sample}</pre></details>
    <p>本浏览器保存读取授权，包含以后写入的内容。{preview.handle.kind==="directory"&&"此文件夹内新增的支持格式文件也会参与检索。"}请只选择有权使用的记录。自动遮盖可能遗漏隐私。</p>
    <p>私聊时会经本站将最多 800 字的匹配片段发送给 <strong>{target}</strong>。模型的回答可能引用原文并保存在私聊里。</p>
    <div className="lr-actions"><button disabled={disabled} onClick={()=>setPreview(undefined)}>取消</button>
     <button className="lr-confirm" disabled={disabled} onClick={()=>save(preview.handle)}>允许私聊时读取并发送片段</button></div>
  </div>}
  {error&&<p role="alert">{error}</p>}
  {(message||waiting)&&<small role="status">{waiting?"正在检查本机记录…":message}</small>}
 </section>
}

export function ChatSource({whale,target,open,busy}:{whale:string,target:string,open:()=>void,busy:boolean}){
 const [source,setSource]=useState<Source>()
 useEffect(()=>{
  let active=true
  bindingFor(whale).then(s=>{if(active)setSource(s)}).catch(()=>{})
  return ()=>{active=false}
 },[whale])
 return source?<button className="lr-chat" onClick={open} disabled={busy}><HardDrive size={14}/>本机记忆 · {target&&target===source.target?source.handle.name:"已暂停，私聊不附带文件片段"}　管理 →</button>:null
}
