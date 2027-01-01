import {createHash,randomUUID} from "node:crypto"
import {readFile,writeFile,rename,mkdir} from "node:fs/promises"
import {join} from "node:path"

export const sha = data => createHash("sha256").update(data).digest("hex")
export const visual = forms => ({cat:forms.cat,human:forms.human,catPose:forms.catPose,humanPose:forms.humanPose,...(forms.gender?{gender:forms.gender}:{})})
export const versionOf = (id,forms) => sha(JSON.stringify([id,JSON.stringify(visual(forms))]))
export const sheetKinds = ["cat","human","fish"]
export function sheetPath(root,version,kind) {
  if(!/^[a-f0-9]{64}$/.test(version)||!sheetKinds.includes(kind))throw Error("无效的动作图编号")
  return join(root,"library",version,kind+".png")
}
export async function atomic(file,data){
  const temp=file+"."+randomUUID()+".tmp"
  await writeFile(temp,data,{flag:"wx"})
  await rename(temp,file)
}
export async function saveSheet(root,version,forms,kind,buffer) {
  const file=sheetPath(root,version,kind)
  const dir=join(root,"library",version)
  await mkdir(dir,{recursive:true})
  const digest=sha(buffer)
  await atomic(file,buffer)
  await atomic(file+".json",JSON.stringify({version,kind,sha:digest,bytes:buffer.length,frames:16,forms:visual(forms)}))
  return digest
}
export async function readSheet(root,version,kind) {
  const file=sheetPath(root,version,kind)
  try{
    const info=JSON.parse(await readFile(file+".json","utf8"))
    const buffer=await readFile(file)
    if(info.kind===kind && info.version===version && info.frames===16 && info.sha===sha(buffer))return buffer
  }catch(e){if(e.code!=="ENOENT" && !(e instanceof SyntaxError))throw e}
}
export async function localPair(root,version,total=2){
  const [cat,human,fish]=await Promise.all(sheetKinds.map(kind=>readSheet(root,version,kind)))
  if(!cat||!human||(total===3&&!fish))return null
  const asUrl=b=>"data:image/png;base64,"+b.toString("base64")
  return {state:"ready",done:fish?3:2,...(fish?{fish:asUrl(fish)}:{}),version,cat:asUrl(cat),human:asUrl(human)}
}

// Only the main process supplies IDs from the authenticated roster.
export async function localCats(root,ids,kind="cat") {
  if(!ids.length||ids.length>3||new Set(ids).size!==ids.length)throw Error("请选择一至三位不同的伙伴")
  const roster=JSON.parse((await readFile(join(root,"roster.json"),"utf8")).replace(/^\uFEFF/,""))
  return Promise.all(ids.map(async id=>{
    const entry=roster.find(w=>w.id===id)
    if(!entry && kind==="whale")return {id}
    if(!entry)throw Error("未找到本地伙伴")
    const version=versionOf(id,entry.forms)
    const [cat,human,fish]=await Promise.all(sheetKinds.map(k=>readSheet(root,version,k)))
    if(kind!=="whale" && !(kind==="cat"?cat:human))throw Error("本地动作图缺失")
    const url=buffer=>buffer && "data:image/png;base64,"+buffer.toString("base64")
    return {id,name:entry.name,face:entry.face,fishSheet:url(fish),cat:url(cat),human:url(human)}
  }))
}
