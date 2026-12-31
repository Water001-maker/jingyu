// Independent of Electron. Only gender and the four short visual fields reach the local painter.
import { readSheet, saveSheet } from "./atlas-library.mjs"
import { readFile,appendFile } from "node:fs/promises"
import { join } from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import { paintSheet } from "./atlas-paint.mjs"

import { atlasRoot as dir } from "./platform.cjs"
const origin="https://101.37.15.189"
const token=(await readFile(join(dir,"worker.key"),"utf8")).trim()
const log=message=>appendFile(join(dir,"worker.log"),new Date().toISOString()+" "+message+"\n")
const once=process.argv.includes("--once")

async function request(body){
  const r=await fetch(origin+"/api/atlas-worker",{method:"POST",redirect:"error",signal:AbortSignal.timeout(45000),
    headers:{origin,"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify(body)})
  if(!r.ok)throw Error("HTTP "+r.status)
  return r.json()
}
async function step(){
  const {lease,forms,kind,version}=await request({op:"claim",protocol:3})
  if(!lease)return false
  await log("start "+kind)
  let sha
  try{
    const image=await readSheet(dir,version,kind) ?? await paintSheet(join(dir,"cache"),forms,kind,new AbortController().signal,undefined,kind==="cat"?null:await readSheet(dir,version,"cat"))
    sha=await saveSheet(dir,version,forms,kind,image)
  }catch(err){
    await request({lease,version,op:"fail"})
    await log("failed "+kind+" "+err.message.slice(0,90))
    return true
  }
  // A lost receipt is retried from the validated local copy on lease expiry.
  const {ok}=await request({op:"saved",lease,version,sha})
  await log((ok?"saved locally ":"outdated ")+kind)
  return true
}
await log("online")
for(;;){
  try{
    if(await step())continue
    if(once)break
    await wait(60000)
  }catch(e){
    await log("connection "+(e.message.startsWith("HTTP")?e.message:e.name))
    if(once)throw e
    await wait(60000)
  }
}
