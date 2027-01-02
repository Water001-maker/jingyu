const fs = require("node:fs")
const {createHash} = require("node:crypto")
const maxBytes = 8*1024*1024
const scopes = {
  desktop:["整个桌面","@desktop"],
  browser:["浏览器","chrome,msedge,firefox,brave,opera"],
  editor:["开发工具","code,codex,cursor,antigravity,windsurf,devenv,idea64,pycharm64"],
  office:["文档与表格","winword,excel,powerpnt,wps,et,wpp"],
}
const allowed = "*"
function changed(a,b){
  if(!a || !b || a.mark!==b.mark)return true
  let count=0, pixels=0
  for(let i=0;i<a.small.length;i+=4){
    // Ignore grey privacy masks moving with the pets.
    const grey=(buf)=>[0,1,2].every(k=>Math.abs(buf[i+k]-128)<4)
    if(grey(a.small)||grey(b.small))continue
    pixels++
    if([0,1,2].some(k=>Math.abs(a.small[i+k]-b.small[i+k])>28))count++
  }
  return count>Math.max(8,pixels*0.08)
}
// Only the context check tolerates video motion. Keep the pixel gate and
// cooldown for subsequent uploads, including on continuous playback.
function sameContext(a,b,permission){
  if(!a?.small||!b?.small||a.mark!==b.mark)return false
  return (permission==="browser" && a.mark.startsWith("player:")) || !changed(a,b)
}
const scopeKey=({whale,team,revision})=>createHash("sha256").update(JSON.stringify([whale,revision,[...team].sort()])).digest("hex")
// Large frames may take longer to upload than the user stays on a page.
// Only transcode an approved, already masked desktop image at its native size.
function desktopPayload(shot){
  const {bytes,image,type}=shot
  if(type!=="png"||bytes.length<1024*1024)return bytes
  try{
    const encoded=image.toJPEG(94)
    if(encoded?.length&&encoded.length<bytes.length)return encoded
  }catch{ /* keep the verified PNG */ }
  return bytes
}
function createVision({dialog,clipboard,nativeImage,settings,window,blocked,capture,bay,announce,report}){
  let access, last, active, generation=0
  let deskAttempt=0, pending=false
  function reload(){
    suspend()
    access=null
    try { access=JSON.parse(fs.readFileSync(settings,"utf8")) } catch {}
    last=null
    deskAttempt=0
  }
  reload()
  const scope=d=>access?.key===scopeKey(d)&&Object.hasOwn(scopes,access.mode)?access.mode:""
  const valid=()=>!blocked()
  function decode(bytes){
    if(!bytes?.length||bytes.length>maxBytes)throw Error("size")
    const head=bytes.subarray(0,12).toString("hex")
    const type=head.startsWith("89504e470d0a1a0a")?"png":head.startsWith("ffd8ff")?"jpeg":
      head.startsWith("52494646")&&head.endsWith("57454250")?"webp":""
    if(!type)throw Error("format")
    const image=nativeImage.createFromBuffer(bytes)
    const {width,height}=image.getSize()
    if(image.isEmpty() || width>8192 || height>8192 || width*height>24000000)throw Error("format")
    return {bytes,type,image}
  }
  async function frame(d,apps){
    if(!valid())return null
    const raw=await capture(d,apps)
    const i=raw.indexOf(" ")
    if(i<1 || !valid())return null
    const f=decode(Buffer.from(raw.slice(i+1),"base64"))
    return {...f,mark:raw.slice(0,i),small:f.image.resize({width:80,height:48}).toBitmap()}
  }
  async function release(photo){
    if(!active||photo!==active.photo)return
    const old=active
    active=null
    await bay().releaseImage(old)
  }
  function suspend(){
    generation++
    if(active)void release(active.photo)
  }
  async function handle(d){
    const {op,mode,whale,team,revision}=d
    if(op==="end")return release(d.photo)
    if(op==="scope")return scope(d)
    if(op==="consent"){
      if(mode && !Object.hasOwn(scopes,mode))return ""
      if(mode){
        const answer=await dialog.showMessageBox(window(),{type:"question",message:mode==="desktop"?"允许自动分享桌宠所在显示器的整个桌面？":"允许自动分享"+scopes[mode][0]+"的前台截图？",
          detail:(mode==="desktop"?"画面会包含桌面、任务栏和多个可见窗口，截图前会倒数 5 秒。":"")+"仅在小队自动闲聊开启时，画面明显变化后，截图会经鲸语临时转发给 DeepSeek。每只伙伴单独看图，根据自己的性格、公开交流和海湾经历决定是否接话，使用主伙伴的桌宠额度。过滤可能遗漏隐私，处理敏感内容时请关闭。聊天记录仅存本机。",buttons:["取消","允许自动分享"],cancelId:0,defaultId:0})
        if(answer.response!==1)return scope(d)
      }
      suspend()
      last=null
      deskAttempt=0
      const next=mode?{mode,key:scopeKey(d)}:null
      fs.writeFileSync(settings,JSON.stringify(next))
      access=next
      return mode
    }
    if(!valid())return {error:"桌宠已隐藏或屏幕已锁定。"}
    const epoch=generation
    if(op==="preview"){
      let file
      if(mode==="file"){
        const {canceled,filePaths}=await dialog.showOpenDialog(window(),{title:"选择给伙伴看的原图",properties:["openFile"],filters:[{name:"图片",extensions:["png","jpg","jpeg","webp"]}]})
        if(canceled)return {}
        if((await fs.promises.stat(filePaths[0])).size>maxBytes)throw Error("size")
        file=decode(await fs.promises.readFile(filePaths[0]))
      }else if(mode==="paste")file=decode(clipboard.readImage().toPNG())
      else if(mode==="capture")file=await frame(d,allowed)
      else if(mode==="drop")file=decode(Buffer.from(d.bytes))
      if(!file||!valid()||epoch!==generation)return {error:"当前应用不在允许范围内，或页面涉及隐私。可以手动选图。"}
      return {url:"data:image/"+file.type+";base64,"+file.bytes.toString("base64")}
    }
    const automatic=op==="auto"||op==="check"
    const permission=automatic&&scope(d)
    if(automatic&&!permission)return {}
    const ok=()=>valid()&&generation===epoch&&(!automatic||scope(d)===permission)
    let desktopMark
    if(permission==="desktop"){
      // A single visible countdown authorizes one frame. Check for focus
      // changes during the dialogue using metadata only, never more screenshots.
      if(op==="auto"&&(pending||deskAttempt>Date.now()))return {unchanged:true}
      desktopMark=await capture(d,"@desktop-check")
      if(!ok()||!/^desk:[a-f\d-]+$/i.test(desktopMark))return {}
      if(op==="check")return {same:!!active && active.photo===d.photo && active.mark===desktopMark}
      if(pending||deskAttempt>Date.now())return {unchanged:true}
      pending=true
      deskAttempt=Date.now()+90000
      try {
        const permissionNow=await announce?.()
        if(!permissionNow||!ok()){report?.("cancel","notice");return {}}
        if(Array.isArray(permissionNow.masks))d={...d,masks:permissionNow.masks}
        if(await capture(d,"@desktop-check")!==desktopMark||!ok()){report?.("cancel","context");return {}}
      } finally {pending=false}
    }
    const shot=automatic?await frame(d,scopes[permission][1]):null
    if(desktopMark&&shot){
      if(shot.mark.replace(/^player:/,"")!==desktopMark)return {}
      shot.mark=desktopMark
    }
    if(automatic&&(!shot||!ok()))return {}
    if(op==="check")return {same:!!active?.small&&active.photo===d.photo&&sameContext(active,shot,permission)}
    if(op!=="auto"&&op!=="share")return {}
    if(automatic&&last&&(!changed(last,shot)||Date.now()-last.at<90000))return {unchanged:true}
    if(automatic&&!desktopMark){
      // A moving foreground or a tab switch must not share the transient frame.
      const settled=await frame(d,scopes[permission][1])
      if(!settled||!ok()||!sameContext(shot,settled,permission))return {}
    }
    const bytes=desktopMark?desktopPayload(shot):shot?.bytes||decode(Buffer.from(d.bytes)).bytes
    if(active)await release(active.photo)
    if(!ok())return {}
    if(desktopMark)report?.("upload",bytes.length)
    const res=await bay().shareImage({whale,team,revision},bytes,ok)
    if(!res.photo)return res
    if(desktopMark)report?.("shared",true)
    if(!ok()){
      await bay().releaseImage({whale,revision,photo:res.photo})
      return {}
    }
    if(shot)last={mark:shot.mark,small:shot.small,at:Date.now()}
    active={whale,revision,photo:res.photo,mark:shot?.mark,small:shot?.small}
    return res
  }
  return {handle,suspend,reload}
}
function createPhotoRelay(api,epoch,authorized){
  let frame
  // Keep the original in the main process until the roster has been
  // validated for the first turn. The renderer only gets a session id.
  function expireFrame(photo){
    setTimeout(()=>{if(frame?.photo===photo)frame=undefined},6*60000).unref?.()
  }
  async function shareImage({whale,revision,team},bytes,valid) {
    const version=epoch()
    const ok=()=>valid()&&version===epoch()&&authorized(whale,revision)
    if(!ok())return {error:"小队状态已变化"}
    try{
      const start=await api({action:"desktopPhoto",whale,revision,mode:"start",team,relay:true})
      if(!start.id)return {error:start.error||"请检查小队模型或登录状态"}
      if(!ok()){
        await releaseImage({whale,revision,photo:start.id})
        return {}
      }
      frame={photo:start.id,whale,revision,bytes,ok}
      expireFrame(start.id)
      return {photo:start.id}
    }catch{return {error:"分享中断，请重试。"}}
  }
  async function releaseImage({whale,revision,photo}){
    if(frame?.photo===photo)frame=undefined
    if(!photo)return
    await api({action:"desktopPhoto",mode:"end",whale,revision,photo}).catch(()=>{})
  }
  async function sendTurn(turn){
    const current=frame
    if(!current||current.photo!==turn.photo||turn.cue)return api(turn)
    if(current.pending)return current.pending
    current.pending=(async()=>{
      const {photo,whale,revision,ok}=current
      try{
        if(!ok()||!turn.live||!turn.ensemble||whale!==turn.whale||revision!==turn.revision)throw Error()
        const size=144*1024
        const bytes=current.bytes
        for(let i=0;i<bytes.length;i+=size){
          if(frame!==current||!ok())throw Error()
          const final=i+size>=bytes.length
          const result=await api({action:"desktopPhoto",whale,revision,photo,mode:"append",
            index:i/size,part:bytes.subarray(i,i+size).toString("base64"),final,turn:final?turn:undefined})
          if(final){
            if(frame!==current||!ok())throw Error()
            return result
          }
          if(!result.ok)throw Error()
        }
        throw Error()
      }catch{
        await releaseImage({whale,revision,photo})
        return {error:"分享中断，请重试。"}
      }finally{
        if(frame===current)frame=undefined
      }
    })()
    return current.pending
  }
  return {shareImage,releaseImage,sendTurn,forgetFrame(){frame=undefined}}
}
module.exports={createVision,changed,scopeKey,createPhotoRelay}
