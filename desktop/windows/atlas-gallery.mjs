// Build an offline gallery from verified, local sheets. No login, tokens or
// account identifiers enter the export. Only explicitly listed files are copied.
import {readFile,rename} from "node:fs/promises"
import {createWriteStream} from "node:fs"
import {join,resolve} from "node:path"
import {pipeline} from "node:stream/promises"
import {ZipFile} from "yazl"
import {sha,versionOf,sheetKinds,readSheet,atomic} from "./atlas-library.mjs"
import {checkAtlas} from "./atlas-paint.mjs"

import { atlasRoot as root } from "./platform.cjs"
const dir=join(root,"library")
const roster=JSON.parse((await readFile(join(root,"roster.json"),"utf8")).replace(/^\uFEFF/,""))
const files=["index.html"],cards=[],seen=new Set(),missing=[]
let bytes=0
for(const {name,id,forms} of roster){
  const version=versionOf(id,forms)
  const record={name,version,cat:forms.cat,human:forms.human}
  for(const kind of sheetKinds){
    const buffer=await readSheet(root,version,kind)
    if(!buffer){if(kind!=="fish")missing.push(name+" "+kind);continue}
    const digest=sha(buffer)
    if(seen.has(digest))throw Error("重复动作图 "+name+" "+kind)
    const frames=await checkAtlas(buffer)
    if(frames.length!==16)throw Error("缺帧 "+name)
    record[kind+"Frames"]=frames.map(({a,b,width,height})=>[a,b,width,height])
    seen.add(digest)
    bytes+=buffer.length
  }
  if(record.catFrames&&record.humanFrames){
    cards.push(record)
    for(const kind of sheetKinds){
      if(!record[kind+"Frames"])continue
      const path=version+"/"+kind+".png"
      files.push(path,path+".json")
    }
  }
}
console.log(JSON.stringify({pairs:cards.length,sheets:seen.size,frames:seen.size*16,bytes,missing}))
if(process.argv[2]&&missing.length)throw Error("图集尚未齐全，取消导出")
const template=await readFile(new URL("./atlas-gallery.html",import.meta.url),"utf8")
await atomic(join(dir,"index.html"),template.replace("/*ROSTER*/",()=>JSON.stringify(cards).replaceAll("<","\\u003c")))
if(process.argv[2]){
  const out=resolve(process.argv[2]),archive=new ZipFile()
  const done=pipeline(archive.outputStream,createWriteStream(out+".tmp"))
  archive.on("error",e=>archive.outputStream.destroy(e))
  for(const path of files)archive.addFile(join(dir,path),"library/"+path,{compress:false})
  archive.end()
  await done
  await rename(out+".tmp",out)
}
