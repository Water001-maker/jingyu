import {parseExport,redact} from "./memories"

export type SourceHandle=(FileSystemFileHandle | (FileSystemDirectoryHandle & {
 values():AsyncIterable<FileSystemDirectoryHandle|FileSystemFileHandle>
})) & {
 queryPermission():Promise<PermissionState>
 requestPermission():Promise<PermissionState>
}
export type Source={handle:SourceHandle,target:string,token:string}
export type Reading={excerpt:string,sample:string,read:number,skipped:number,updated:number}

// Keep only the handle and the destination the user approved. Never cache file contents.
export async function bindingFor(id:string,write?:Source|null):Promise<Source|undefined>{
 if(!id)throw Error("请先选择鲸鱼。")
 if(typeof indexedDB==="undefined"&&write===undefined)return
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open("jingyu-private-files",1)
  open.onupgradeneeded=()=>open.result.createObjectStore("sources")
  open.onerror=()=>reject(Error("本机无法保存授权，请检查浏览器的站点存储设置。"))
  open.onsuccess=()=>{
   const db=open.result
   try{
    const tx=db.transaction("sources",write===undefined?"readonly":"readwrite")
    const table=tx.objectStore("sources")
    const req=write===undefined?table.get(id):write===null?table.delete(id):table.put(write,id)
    tx.oncomplete=()=>resolve(write===undefined?req.result:write??undefined)
    tx.onabort=()=>reject(Error("浏览器未能保存本机授权。"))
   }catch{reject(Error("浏览器不支持保存文件授权。"))}
   finally{db.close()}
  }
 })
}

function conversation(text:string,name:string){
 const raw=text.replace(/^\uFEFF/,"").trim()
 if(!raw||raw.includes("\0"))return ""
 if(!/\.jsonl?$/i.test(name))return raw
 // Parse strictly. Never feed raw JSON metadata or malformed logs to a model.
 const records=/\.jsonl$/i.test(name)?raw.split(/\r?\n/).flatMap(line=>{
  // The application may still be appending the final JSONL record.
  try{return [JSON.parse(line)]}catch{return []}
 }):JSON.parse(raw)
 const messages:object[]=[]
 function visit(item:unknown,depth=0){
  if(!item||typeof item!=="object"||depth>16)return
  if(Array.isArray(item)){for(const row of item)visit(row,depth+1);return}
  const v=item as Record<string,unknown>
  const role=String(v.role||(v.author as {role?:string})?.role||v.sender||v.type||"").toLowerCase()
  if(/tool|system|developer|thinking|reasoning|search/.test(role))return
  if(/^(user|human|request|assistant|bot|model|response|ai)$/.test(role)&&(v.content||v.text)){
   const content=Array.isArray(v.content)?v.content.filter(part=>typeof part==="string"||["text","input_text","output_text"].includes(part?.type)):v.content
   messages.push({role:role==="ai"?"assistant":role,content,text:v.text})
   return
  }
  if(v.mapping&&typeof v.mapping==="object"){visit(Object.values(v.mapping),depth+1);return}
  for(const key of ["messages","message","conversations","chats","fragments","data","payload"]){
   if(v[key]&&typeof v[key]==="object"){visit(v[key],depth+1);return}
  }
 }
 visit(records)
 return messages.length?parseExport(JSON.stringify(messages)):""
}

const supported=(name:string)=>!name.startsWith(".")&&/\.(txt|md|markdown|json|jsonl)$/i.test(name)
const normalize=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"")
function terms(text:string){
 const words=normalize(text)
 const result=new Set<string>()
 for(let i=1;i<words.length;i++)result.add(words.slice(i-1,i+1))
 return result
}
function clean(text:string){
 // Omit the whole line on likely credentials. Bound line length before redaction.
 if(text.length>12000||/sk-[\w-]{6,}|jy_mcp_|(?:密码|口令|验证码|私钥|密钥|access[_ -]?key|api[_ -]?key|password|authorization|bearer\s|cookie\s*[:=]|[_-]token|private key)|[a-z\d+/_=-]{42,}/i.test(text))return ""
 return redact(text.trim()).replace(/https?:\/\/\S+/gi,"[链接]")
}

export async function inspectSource(handle:SourceHandle,question=""):Promise<Reading>{
 if(await handle.queryPermission()!=="granted")throw Error("请在「记忆」中重新授权本机记录，或断开连接。")
 const files:File[]=[]
 let skipped=0,bytes=0,updated=0,read=0
 if(handle.kind==="file"){
  if(!supported(handle.name))throw Error("请选择 TXT、Markdown、JSON 或 JSONL 文件。")
  files.push(await handle.getFile())
 }else{
  let scanned=0
  for await(const entry of handle.values()){
   if(++scanned>500)throw Error("目录太大，请选择专门保存聊天记录的小文件夹。")
   if(entry.kind!=="file"||!supported(entry.name))continue
   if(files.length===40)throw Error("请选择最多包含 40 份记录的文件夹。")
   files.push(await entry.getFile())
  }
 }
 for(const file of files)bytes+=file.size
 if(bytes>10_000_000)throw Error("所选记录合计超过 10 MB，请缩小范围。")
 const query=terms(question.replace(/你还记得|还记得|之前|我们|什么|怎么|最近|上次|聊天|说过|记得|了吗|的吗/g," "))
 const recent=/最近.{0,8}(聊|说|谈|对话|消息|记录)|上次.{0,8}(聊|说|谈)|刚刚.{0,8}(说|聊)|接着上次|接着聊|继续上次|最新.{0,5}(消息|对话|记录)/.test(question)
 const best:{score:number,line:string}[]=[]
 let sample=""
 for(const file of files.sort((a,b)=>a.lastModified-b.lastModified)){
  const raw=await file.text()
  let text=""
  try{text=conversation(raw,file.name)}catch{skipped++;continue}
  let usable=false,previous=""
  for(const row of text.split(/\r?\n/)){
   const line=clean(row)
   if(!line){previous="";continue}
   usable=true
   sample=(sample+"\n"+line).slice(-360)
   if(!question)continue
   // Keep an adjacent question and its answer together, within the same file.
   const paired=/^(主人|用户|user)[:：]/i.test(previous)&&/^(鲸鱼|助手|assistant|ai)[:：]/i.test(line)
   const joined=paired?previous.slice(0,160)+"\n"+line:line
   const questionLine=previous
   previous=line
   for(let offset=0;offset<joined.length;offset+=340){
    const part=joined.slice(offset,offset+360)
    let score=0
    for(const word of terms(part))if(query.has(word))score++
    if(!score&&!recent)continue
    if(paired&&offset===0){
     const duplicate=best.findIndex(entry=>entry.line===questionLine)
     if(duplicate>=0)best.splice(duplicate,1)
    }
    const at=best.findIndex(b=>b.score<=score)
    if(at<0&&best.length>=4)continue
    best.splice(at<0?best.length:at,0,{score,line:part})
    if(best.length>4)best.pop()
   }
  }
  if(usable){read++;updated=file.lastModified}else skipped++
 }
 if(!read)throw Error("没有读到可用对话。请检查文件格式、内容和授权范围。")
 const unique:string[]=[]
 for(const {line} of best)if(!unique.some(s=>s.includes(line)))unique.push(line)
 return {read,skipped,updated,sample:sample.trim(),excerpt:unique.join("\n").slice(0,800)}
}

export function readableError(error:unknown){
 if(error instanceof DOMException)return "文件已移动、被占用或授权失效。请到「记忆」重新选择或断开。"
 return error instanceof Error?error.message:"本机记录读取失败。"
}
export async function chatEvidence(id:string,question:string,target:string,revision:string){
 // File context is optional. Never read a file for a different model or make
 // unavailable browser storage, revoked permission or a stale binding block chat.
 const skip=(reason:string)=>({excerpt:"",revision,skipped:0,notice:"本次未附上本机片段。"+reason})
 try{
  const source=await bindingFor(id)
  if(!source)return
  if(!target)return skip("当前模型不接收文件片段，原有绑定已保留。")
  if(!revision||target!==source.target)return skip("如需使用，请到「记忆」确认接收模型。")
  const reading=await inspectSource(source.handle,question)
  const current=await bindingFor(id)
  if(!current||current.token!==source.token||current.target!==target)return skip("本机授权已变更，请到「记忆」检查。")
  return {excerpt:reading.excerpt,revision,skipped:reading.skipped,notice:""}
 }catch{return skip("文件或授权暂不可用，请到「记忆」检查。")}
}
