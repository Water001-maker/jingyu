import {spawn} from "node:child_process"
import {readFileSync,existsSync} from "node:fs"
import {join} from "node:path"
import {setTimeout as delay} from "node:timers/promises"
import {parseEnv} from "node:util"

export function readLocalTide(root) {
  const file=join(root,".sites-runtime","local-tide.json")
  if (!existsSync(file)) return null
  const config=JSON.parse(readFileSync(file,"utf8"))
  return config.enabled===true ? config : null
}

// Probe only during startup. A healthy, idle llama-server must be allowed to sleep.
async function waitUntilReady(port,signal){
  let pause=500
  while(!signal.aborted){
    try{
      const r=await fetch("http://127.0.0.1:"+port+"/health",{
        redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(1500)])
      })
      await r.body?.cancel()
      if(r.ok)return
    }catch{ /* The server may still be binding its port. */ }
    await delay(pause,undefined,{signal})
    pause=Math.min(15_000,pause*1.5)
  }
}

// Every attempt owns its readiness probe. A late response from an old process
// cannot mark the replacement healthy or start a second retry timer.
export function superviseModel({id,port,launch},report,baseDelay=5_000){
  let current, retry, stopped=false, failures=0, readyAt=0
  function start(){
    if(stopped)return
    const controller=new AbortController()
    const attempt={controller,child:null}
    current=attempt
    function restart(){
      if(stopped||current!==attempt)return
      current=undefined
      controller.abort()
      if(readyAt&&Date.now()-readyAt>=120_000)failures=0
      readyAt=0
      const pause=Math.min(300_000,baseDelay*2**Math.min(failures++,8))
      report(id+" 模型未启动或已退出 · "+Math.ceil(pause/1000)+" 秒后重试")
      retry=setTimeout(start,pause)
    }
    try{
      const child=attempt.child=launch()
      child.once("exit",restart)
      child.on("error",()=>{if(!child.pid)restart()})
      child.once("spawn",async()=>{
        try{
          await waitUntilReady(port,controller.signal)
          if(stopped||current!==attempt)return
          readyAt=Date.now()
          report(id+" 模型就绪")
        }catch{
          // The readiness delay rejects on shutdown or process exit.
          if(!controller.signal.aborted)report(id+" 模型就绪检查失败")
        }
      })
    }catch{restart()}
  }
  start()
  return {
    id,
    get ready(){return !!readyAt},
    stop(){
      stopped=true
      readyAt=0
      clearTimeout(retry)
      current?.controller.abort()
      const child=current?.child
      if(child&&child.exitCode===null&&!child.killed)child.kill()
    }
  }
}

export function startChecks(url,report,interval=60_000,models=[]) {
  let active=false,stopped=false
  const controller=new AbortController()
  async function run(){
    if(active||stopped)return
    active=true
    try {
      const offline=models.filter(model=>!model.ready).map(model=>model.id)
      const request=async(method)=>{
        const headers={"x-jingyu-tide":"1"}
        if(method==="POST"&&offline.length)headers["x-jingyu-offline"]=offline.join(",")
        const r=await fetch(url,{method,headers,redirect:"error",
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(130000)])})
        if(!r.ok)throw Error(method+" "+r.status)
        return r.json()
      }
      const result=await request("POST")
      const last=await request("GET")
      if(!Number.isFinite(result?.at)||!Number.isFinite(last?.at)||last.at<result.at)throw Error("巡检结果未写入")
      report("巡检完成 · 到期 "+result.count+" 只")
    } catch(error) {
      if(!stopped)report("本轮巡检未确认，等待下轮 · "+error.message)
    } finally {active=false}
  }
  const initial=setTimeout(run,Math.min(5000,interval))
  const timer=setInterval(run,interval)
  return ()=>{stopped=true;clearTimeout(initial);clearInterval(timer);controller.abort()}
}

export function localTide(config) {
  return {
    name:"jingyu:local-tide",
    apply:"serve",
    configureServer(server){
      const http=server.httpServer
      if(!http||server.config.server.https)return
      const log=message=>server.config.logger.info("[鲸语] "+message)
      http.once("listening",()=>{
        const addr=http.address()
        if(!addr||!["127.0.0.1","::1"].includes(addr.address)){
          log("仅在回环地址开启本地巡检")
          return
        }
        const models=[]
        let artist
        if(config.artDir){
          const vars=join(server.config.root,".dev.vars")
          const token=existsSync(vars)&&parseEnv(readFileSync(vars,"utf8")).JINGYU_LOCAL_TOKEN
          if(token){
            artist=spawn(process.execPath,[join(server.config.root,"scripts","whale-art","server.mjs"),config.artDir],
              {windowsHide:true,stdio:["ignore","ignore","inherit","ipc"],env:{...process.env,JINGYU_ART_TOKEN:token}})
            artist.on("error",()=>log("本机鲸鱼画室启动失败"))
            artist.once("exit",code=>{if(code)log("本机鲸鱼画室已退出，请检查图像模型配置")})
          }
        }
        if(config.modelDir){
          const vars=join(server.config.root,".dev.vars")
          const token=existsSync(vars)&&parseEnv(readFileSync(vars,"utf8")).JINGYU_LOCAL_TOKEN
          if(!token)log("本地模型暂停 · 缺少 JINGYU_LOCAL_TOKEN，配置后重启开发服务")
          const binary=join(config.modelDir,"runtime",process.platform==="win32"?"llama-server.exe":"llama-server")
          const definitions=[["local","Qwen3-4B",18675]]
          if(config.deepseek)definitions.push(["local-ds","DeepSeek-R1-Distill-Llama-8B",18676])
          for(const [id,model,port] of definitions){
            if(!token){models.push({id,ready:false});continue}
            const weights=join(config.modelDir,model+"-Q4_K_M.gguf")
            const launch=()=>{
              if(!existsSync(binary)||!existsSync(weights))throw Error("请检查本地模型路径")
              return spawn(binary,["-m",weights,"--alias",model,"--host","127.0.0.1","--port",String(port),
                "-ngl","99","--parallel","1","-c","8192","--reasoning","off","--no-webui","--no-slots",
                "--sleep-idle-seconds","180","--no-warmup","--log-disable"],
                {windowsHide:true,stdio:"ignore",env:{...process.env,LLAMA_API_KEY:token}})
            }
            models.push(superviseModel({id,port,launch},log))
          }
        }
        const host=addr.address==="::1"?"[::1]":addr.address
        const stop=startChecks("http://"+host+":"+addr.port+"/api/tide",log,60_000,models)
        log("本地巡检已开启 · 每分钟检查一次")
        function close(){
          stop()
          if(artist?.connected)artist.disconnect()
          for(const model of models)model.stop()
          process.off("exit",close)
        }
        http.once("close",close)
        process.once("exit",close)
      })
    }
  }
}

