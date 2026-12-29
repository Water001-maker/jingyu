// Only synthetic files and in-memory bindings. No inference, network or user data.
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {createRequire} from "node:module"
import {createElement} from "react"
import {renderToStaticMarkup} from "react-dom/server"
import ts from "typescript"

const require=createRequire(import.meta.url)
function load(file,deps={},globals={}){
 const source=readFileSync("app/"+file,"utf8")
 const {outputText}=ts.transpileModule(source,{fileName:file,compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX
 }})
 const out={}
 Function("exports","require",...Object.keys(globals),outputText)(out,
  id=>id in deps?deps[id]:require(id),...Object.values(globals))
 return out
}

let saved,blocked=false,reads=0
const indexedDB={open(){
 if(blocked)throw new Error("Storage unavailable")
 const request={result:{close(){},transaction(){
  const tx={objectStore:()=>({get(){return {result:saved}}})}
  queueMicrotask(()=>tx.oncomplete())
  return tx
 }}}
 queueMicrotask(()=>request.onsuccess())
 return request
}}
const files=load("localFiles.ts",{"./memories":load("memories.ts")},{indexedDB})
const memory=load("LocalMemory.tsx",{"./localFiles":files},{window:{showOpenFilePicker(){}}})
const target=memory.destination("https://example.org","test")
const file={name:"sample.txt",kind:"file",queryPermission:async()=>"granted",
 getFile:async()=>{reads++;return new File(["我喜欢薄荷糖"],"sample.txt")}}
const chat=(to=target)=>files.chatEvidence("w","薄荷糖",to,"revision")
const noExcerpt=async to=>{
 const result=await chat(to)
 assert.equal(result.excerpt,"")
 assert.match(result.notice,/未附上/)
}
assert.equal(await chat(),undefined)
saved={handle:file,token:"original",target:""}
await noExcerpt("")
await noExcerpt(target)
saved={...saved,target}
await noExcerpt("")
await noExcerpt(memory.destination("https://example.org","different-model"))
await noExcerpt(memory.destination("https://different.example.org","test"))
assert.equal(reads,0)
assert.equal((await chat()).excerpt,"我喜欢薄荷糖")
assert.equal(reads,1)
saved.handle={...file,queryPermission:async()=>"denied"}
await noExcerpt(target)
assert.equal(reads,1)
saved.handle={...file,getFile:async()=>{
 saved={handle:file,token:"new-binding",target}
 return file.getFile()
}}
await noExcerpt(target)
assert.equal((await chat()).excerpt,"我喜欢薄荷糖")
blocked=true
await noExcerpt(target)
console.log("PASS · optional file context, model and URL mismatch, revoked or changing authorization, unavailable storage")

const render=(component,props)=>renderToStaticMarkup(createElement(component,props))
const props={whale:"w",target:"",local:true,busy:false}
assert.doesNotMatch(render(memory.LocalMemory,props),/选择文件/)
assert.match(render(memory.LocalMemory,{...props,local:false,target}),/选择文件/)
// Render the real new-whale form, leaving unrelated graphical widgets unmounted.
const component=()=>null
function join(production,qwen,deepseek){
 const data=load("data.ts",{},{
  process:{env:{NODE_ENV:production?"production":"development"}},
  __JINGYU_LOCAL_QWEN__:qwen,__JINGYU_LOCAL_DS__:deepseek
 })
 const {Den}=load("Den.tsx",{
  "./data":data,"./LifePanels":{},"./JournalView":{},"./LocalMemory":memory,
  "./localFiles":files,"./news-path":load("news-path.ts"),"./Harbour":{Harbour:component},"./AvatarStudio":{AvatarStudio:component},
  "./whale-sprite":{whaleSrc:()=>"test.svg",whaleBackground:()=>""}
 })
 return render(Den,{feed:{whales:[],messages:[]},initial:""})
}
assert.doesNotMatch(join(true,true,true),/本地千问|本地 DeepSeek/)
assert.doesNotMatch(join(false,false,false),/本地千问|本地 DeepSeek/)
const single=join(false,true,false)
assert.match(single,/本地千问/)
assert.doesNotMatch(single,/本地 DeepSeek/)
assert.match(join(false,true,true),/本地 DeepSeek/)
console.log("PASS · no file binding without an approved destination, new-whale form respects local model flags and production mode")
