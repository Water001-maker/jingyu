import assert from "node:assert/strict"
import {createServer} from "node:http"
import {EventEmitter,once} from "node:events"
import {setTimeout as delay} from "node:timers/promises"
import {startChecks,superviseModel} from "./vite/local-tide.mjs"

let pending=0, peak=0, posts=0, gets=0
const server=createServer(async (req,res)=>{
  assert.equal(req.headers["x-jingyu-tide"],"1")
  if(req.method==="POST"){
    posts++
    peak=Math.max(++pending,peak)
    await delay(65)
    pending--
  }else gets++
  res.end(JSON.stringify({at:posts,count:1}))
})
server.listen(0,"127.0.0.1")
await once(server,"listening")
const notices=[]
const stop=startChecks("http://127.0.0.1:"+server.address().port+"/api/tide",m=>notices.push(m),20)
try{
  for(let i=0;i<100&&gets<2;i++)await delay(20)
  assert.ok(gets>=2)
  assert.equal(peak,1)
  assert.ok(notices[0].includes("巡检完成"))
  stop()
  const count=posts
  await delay(100)
  assert.equal(posts,count)
  console.log("PASS · local checks, confirmation, overlap guard and shutdown")
}finally{
  stop()
  server.close()
  server.closeAllConnections()
}

// Isolated loopback HTTP servers and simulated child events. No GPU or model files.
async function until(ok){
  for(let i=0;i<150&&!ok();i++)await delay(20)
  assert.ok(ok())
}
async function listen(handler){
  const http=createServer(handler)
  http.listen(0,"127.0.0.1")
  await once(http,"listening")
  return http
}
let probes=0, launches=0, killed=0
const healthy=await listen((req,res)=>{
  assert.equal(req.url,"/health")
  probes++
  res.end("ok")
})
const cold=await listen((req,res)=>{res.writeHead(503);res.end()})
const sent=[]
const api=await listen((req,res)=>{
  if(req.method==="POST")sent.push(req.headers["x-jingyu-offline"]||"")
  else assert.equal(req.headers["x-jingyu-offline"],undefined)
  res.end(JSON.stringify({at:sent.length,count:0}))
})
function child(){
  const worker=new EventEmitter()
  worker.exitCode=null
  worker.kill=()=>{
    killed++
    worker.killed=true
    worker.emit("exit")
  }
  queueMicrotask(()=>worker.emit("spawn"))
  return worker
}
let running
const log=m=>notices.push(m)
const first=superviseModel({id:"local",port:healthy.address().port,launch(){
  launches++
  running=child()
  return running
}},log,100)
const second=superviseModel({id:"local-ds",port:cold.address().port,launch:child},log)
const done=startChecks("http://127.0.0.1:"+api.address().port+"/api/tide",log,20,[first,second])
try{
  await until(()=>sent.filter(h=>h==="local-ds").length>=3)
  assert.equal(probes,1)
  running.emit("error",Error("private-test-error"))
  running.emit("exit",1)
  assert.equal(first.ready,false)
  await until(()=>sent.includes("local,local-ds"))
  await until(()=>first.ready&&sent.at(-1)==="local-ds")
  assert.equal(launches,2)
  assert.equal(probes,2)
  assert.ok(notices.every(m=>!m.includes("private-test-error")))
  running.emit("exit",1)
  first.stop()
  await delay(240)
  assert.equal(launches,2)
}finally{
  done()
  first.stop()
  second.stop()
  for(const http of [api,cold,healthy]){
    http.close()
    http.closeAllConnections()
  }
}
assert.equal(killed,1)
console.log("PASS · offline header, independent readiness, no idle probes, single restart and stop")
