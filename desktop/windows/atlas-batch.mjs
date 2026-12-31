import {join} from "node:path"
import {readFile,appendFile} from "node:fs/promises"
import {setTimeout as wait} from "node:timers/promises"
import {versionOf,readSheet,saveSheet,sheetKinds} from "./atlas-library.mjs"
import {paintSheet} from "./atlas-paint.mjs"

import { atlasRoot as dir } from "./platform.cjs"
const readRoster=async()=>JSON.parse((await readFile(join(dir,"roster.json"),"utf8")).replace(/^\uFEFF/,""))
const target=process.argv[3]
const roster=(await readRoster()).filter(w=>!target||w.id===target)
if(!roster.length)throw Error("名单中没有对应的伙伴")
const planned=roster.flatMap(w=>sheetKinds.map(kind=>({...w,kind,version:versionOf(w.id,w.forms)})))
const jobs=[]
if(new Set(planned.map(j=>j.version+j.kind)).size!==planned.length)throw Error("重复任务")
let failures=0,blocked=false,incomplete=0
async function log(j,status){
  const line=[new Date().toISOString(),j.name,j.kind,status].join(" ")
  console.log(line)
  await appendFile(join(dir,"batch.log"),line+"\n")
}
async function work(){
  while(jobs.length&&!blocked){
    const j=jobs.shift()
    if(await readSheet(dir,j.version,j.kind))continue
    try{
      const current=(await readRoster()).find(w=>w.id===j.id)
      if(!current || versionOf(current.id,current.forms)!==j.version)throw Error("鱼设已变更，重新载入名单后再画")
      if(Object.values(j.forms).some(v=>/\d+字以?内/.test(v)))throw Error("造型描述不完整")
      await log(j,"start")
      const ref=j.kind==="cat"?null:await readSheet(dir,j.version,"cat")
      if(j.kind!=="cat"&&!ref)throw Error("缺少本次形态参考图")
      const data=await paintSheet(join(dir,"cache"),j.forms,j.kind,new AbortController().signal,undefined,ref)
      await saveSheet(dir,j.version,j.forms,j.kind,data)
      failures=0
      await log(j,"ready")
    }catch(err){
      incomplete++
      await log(j,"failed "+err.message.slice(0,100))
      if(/登录|没有收到单张图片|Codex 绘制失败/.test(err.message)&&++failures>=3)blocked=true
    }
    await wait(1000)
  }
}
for(const first of [true,false]){
  jobs.push(...planned.filter(j=>(j.kind==="cat")===first))
  if(!blocked)await Promise.all(Array.from({length:Math.min(4,Math.max(1,Number(process.argv[2])||3))},work))
}
console.log("remaining",jobs.length+incomplete)
if(blocked||incomplete)process.exitCode=2
