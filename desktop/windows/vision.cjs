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
          detail:(mode==="desktop"?"画面会包含桌面、任务栏和多个可见窗口，截图前会倒数 5 秒。":"")+"仅在小队自动闲聊开启时，画面明显变化后，截图会经鲸语临时转发给 DeepSeek。主伙伴结合各自的性格标签生成小队对话，使用主伙伴的桌宠额度。过滤可能遗漏隐私，处理敏感内容时请关闭。聊天记录仅存本机。",buttons:["取消","允许自动分享"],cancelId:0,defaultId:0})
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
        if(!permissionNow||!ok())return {}
        if(Array.isArray(permissionNow.masks))d={...d,masks:permissionNow.masks}
        if(await capture(d,"@desktop-check")!==desktopMark||!ok())return {}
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
    const bytes=shot?.bytes||decode(Buffer.from(d.bytes)).bytes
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
module.exports={createVision,changed,scopeKey}
