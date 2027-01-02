// Build standalone first. Run from the repo root, with Node 24 and desktop dependencies installed.
import { createRequire } from "node:module"
import { createServer } from "node:http"
import { DatabaseSync } from "node:sqlite"
import { tmpdir } from "node:os"
import { join, resolve, extname } from "node:path"
import { readdirSync, readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs"
import { spawn } from "node:child_process"
import { once } from "node:events"
import assert from "node:assert/strict"
import { portraitService } from "../standalone/portraits.mjs"
const require=createRequire(new URL("../desktop/windows/package.json",import.meta.url))
const {build}=createRequire(new URL("../standalone/package.json",import.meta.url))("esbuild")
const temp=mkdtempSync(join(tmpdir(),"jingyu-look-"))
const db=new DatabaseSync(":memory:")
for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort()) db.exec(readFileSync("drizzle/"+file,"utf8"))
const {outputFiles}=await build({stdin:{contents:`
 export {env,asMember} from "./standalone/runtime.mjs"
 export {GET,POST} from "./app/api/sea/route"
 export {portraitBrief} from "./app/engine"
`,resolveDir:process.cwd()},write:false,bundle:true,platform:"node",format:"esm",
 define:{__JINGYU_LOCAL_QWEN__:"false",__JINGYU_LOCAL_DS__:"false"},
 plugins:[{name:"runtime",setup(api){
  api.onResolve({filter:/^(cloudflare:workers|.*chatgpt-auth)$/},()=>({path:resolve("standalone/runtime.mjs")}))
  api.onResolve({filter:/\.md\?raw$/},args=>({path:resolve(args.resolveDir,args.path.slice(0,-4)),namespace:"md"}))
  api.onLoad({filter:/.*/,namespace:"md"},args=>({contents:readFileSync(args.path,"utf8"),loader:"text"}))
 }}]})
const {env,asMember,GET,POST,portraitBrief}=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"))
env.JINGYU_VAULT=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64")
env.DB={
 prepare(sql){
  const stmt=db.prepare(sql)
  let args=[]
  return {bind(...values){args=values;return this},first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)}),
    all:()=>({results:stmt.all(...args),meta:db.prepare("SELECT changes() AS changes").get()})}
 },
 batch(statements){
  db.exec("BEGIN")
  try{const results=statements.map(s=>s.all());db.exec("COMMIT");return results}
  catch(error){db.exec("ROLLBACK");throw error}
 }
}
const fixture=process.argv[2]
const owner="test-owner"
const sheets={}
for(const kind of ["cat","human","fish"]){
 if(fixture)sheets[kind]="data:image/png;base64,"+readFileSync(join(fixture,kind+".original")).toString("base64")
 else{
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">'+Array.from({length:16},(_,i)=>'<ellipse cx="'+(128+i%4*256)+'" cy="'+(128+Math.floor(i/4)*256)+'" rx="'+(50+3*i)+'" ry="80" fill="#bb3388"/>').join("")+'</svg>'
  sheets[kind]="data:image/png;base64,"+(await require("sharp")(Buffer.from(svg)).png().toBuffer()).toString("base64")
 }
}
const calls=[]
let legacyQueues=0
env.atlas={
 available:()=>true,
 enqueue:()=>{legacyQueues++},
 status:(_owner,id,images)=>({version:"old-"+id,state:"ready",done:2,total:2,...(images?{cat:sheets.cat,human:sheets.human}:{})})
}
const portraits=portraitService({key:"test",allowed:()=>true,brief:portraitBrief,draw:async(forms,sig,key,{first,target,reference})=>{
 if(target!==first)assert(reference)
 calls.push(target)
 console.log("draw",target,first,!!reference)
 if(calls.length===5)throw Error("offline")
 return {[target]:sheets[target]}
}})
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://127.0.0.1:"+server.address().port)
  if(url.pathname.startsWith("/api/")){
   const r=new Request(url,{method:req.method,headers:req.headers,body:req.method==="POST"?req:undefined,duplex:"half"})
   const input=req.method==="POST"?await r.clone().json():null
   const response=url.pathname==="/api/portraits"?await portraits(owner,input,r.signal):await asMember(owner,()=>req.method==="POST"?POST(r):GET(r))
   const text=await response.text()
   if(input?.action==="join"&&response.ok){const replay=await asMember(owner,()=>POST(new Request(url,{method:"POST",headers:req.headers,body:JSON.stringify(input)})));assert.equal((await replay.json()).id,JSON.parse(text).id)}
   if(!response.ok)console.log(input?.action,response.status,text.slice(0,100))
   res.writeHead(response.status,{"content-type":"application/json"}).end(text)
   return
  }
  const desktop=url.pathname.startsWith("/pet/")
  const root=resolve(desktop?"desktop/windows":"outputs/aliyun/site/public")
  const path=join(root,desktop?url.pathname.slice(5):url.pathname)
  if(!path.startsWith(root)||url.pathname.includes(".."))return res.writeHead(403).end()
  if(url.pathname==="/"||!existsSync(path))res.writeHead(200,{"content-type":"text/html; charset=utf-8","content-security-policy":"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'"}).end(readFileSync(join(root,"index.html"),"utf8").replace("</head>",'<meta name="jingyu-studio" content="1"></head>'))
  else res.writeHead(200,{"content-type":({".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".png":"image/png",".svg":"image/svg+xml"})[extname(path)]||"application/octet-stream"}).end(readFileSync(path))
 }catch(e){console.error(e.message);res.writeHead(500).end()}
})
try{
 server.listen(0,"127.0.0.1")
 await once(server,"listening")
 const child=spawn(require("electron"),["scripts/wardrobe-check.cjs",String(server.address().port),temp],{windowsHide:true,stdio:"inherit",timeout:120000})
 const [code]=await once(child,"exit")
 assert.equal(code,0)
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM whales WHERE owner=?").get(owner).n,3)
 assert.equal(legacyQueues,0)
 assert.deepEqual(calls,["cat","human","fish","human","cat","cat","fish","fish","cat","human","fish"])
 console.log("PASS repeated submissions use one partner, no duplicate draws or legacy queues")
}finally{server.close();db.close();rmSync(temp,{recursive:true,force:true,maxRetries:4})}
