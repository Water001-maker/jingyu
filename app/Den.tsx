"use client"
import {useState,useEffect,useLayoutEffect,useRef} from "react"
import {PortraitStudio,PortraitFields,newPortrait,planPortrait,localPng,type LegacyLook} from "./PortraitStudio"
import {flushSync} from "react-dom"
import {Palette,Monitor,MessagesSquare,Upload,ArrowRight,MailOpen,Fish,Footprints,MessageCircle,Settings2,BookHeart,UserPen,Plus,Send,Check,LockKeyhole,Heart,ChevronDown,RefreshCw,Coins,UserPlus,PenLine,X,MessageSquare,PauseCircle,CirclePlay,Eye,Clock3,Waves,Radio,Camera,Globe2,Info,ShieldCheck,NotebookPen} from "lucide-react"
import type {BayQuote} from "./bay-life"
import {boards,tags,validModelId,modelBase,modelAllowed,sources,personaLimit,voices,isLocal,clockOf,dayOf,type Feed,type Whale} from "./data"
import {LifeStatus,Notebook,PublicContacts} from "./LifePanels"
import {JournalView} from "./JournalView"
import {newsPath} from "./news-path"
import {AvatarStudio} from "./AvatarStudio"
import {whaleSrc,whaleBackground} from "./whale-sprite"
import {Harbour} from "./Harbour"
import {LocalMemory,ChatSource,destination} from "./LocalMemory"
import {bindingFor,chatEvidence} from "./localFiles"
const hues=[0,260,165,45,305,120,203,21,85]
const bg=["#dceeff","#ffe8ce","#d6f5e9","#ede5ff","#daf6ff","#ffe1eb","#fff0bc","#e1e7ff","#f9dfff"]
export function Face({n,size=46,picture}:{n:number,size?:number,picture?:string}){
 const photo=picture?.startsWith("data:image/jpeg;base64,")
 return <span className="face" style={{width:size,height:size,background:whaleBackground(picture)||bg[n]}}><img src={photo?picture:whaleSrc(n,picture)} alt="" style={photo?{width:"100%",height:"100%",objectFit:"cover",margin:0,borderRadius:"inherit",imageRendering:"auto"}:{}}/></span>}
export async function api(data?:object){
 const res=await fetch('/api/sea',data?{method:"POST",headers:{"content-type":"application/json","x-jingyu":"1"},body:JSON.stringify(data)}:{cache:'no-store'})
 const result:any=await res.json().catch(()=>null)
 if(!res.ok||!result)throw Error(result?.error||"连接失败，请刷新后再试")
 return result
}
type SheetState={state:"painting"|"queued"|"ready"|"failed",done:number,total?:number,fish?:string,version:string,local?:boolean,backup?:boolean,cat?:string,human?:string}
function AtlasPanel({id,initial,migrate}:{id:string,initial:SheetState,migrate:(look:LegacyLook)=>void}){
 const [s,set]=useState(initial),[error,warn]=useState(""),[busy,setBusy]=useState(false)
 const waiting=s?.state==="queued"||s?.state==="painting"
 useEffect(()=>{
  if(!waiting)return
  let live=true
  const timer=setInterval(()=>!document.hidden&&api({action:"atlas",whale:id}).then(r=>{if(live){set(r.atlas);warn("")}}).catch(()=>{if(live)warn("同步暂时中断，稍后会自动检查。")}),30000)
  return ()=>{live=false;clearInterval(timer)}
 },[waiting,id])
 async function localSheets(){
  if(!s?.local)return
  const picker=(window as Window & {showDirectoryPicker?:(options:{mode:"read"})=>Promise<FileSystemDirectoryHandle>}).showDirectoryPicker
  if(!picker){warn("请在支持选择文件夹的浏览器中打开，或用文件管理器直接查看本地图集。");return}
  setBusy(true);warn("")
  try{
   const folder=await picker.call(window,{mode:"read"})
   const dir=folder.name===s.version?folder:await folder.getDirectoryHandle(s.version)
   async function png(kind:string){
    const file=await (await dir.getFileHandle(kind+".png")).getFile()
    const info=JSON.parse(await (await (await dir.getFileHandle(kind+".png.json")).getFile()).text())
    if(info.kind!==kind||info.version!==s!.version||info.frames!==16||file.size!==info.bytes||file.size>32*1024*1024)throw Error()
    const hash=await crypto.subtle.digest("SHA-256",await file.arrayBuffer())
    if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("")!==info.sha)throw Error()
    return new Promise<string>((resolve,reject)=>{
     const reader=new FileReader()
     reader.onload=()=>resolve(String(reader.result))
     reader.onerror=reject
     reader.readAsDataURL(new Blob([file],{type:"image/png"}))
    })
   }
   const [cat,human,fish]=await Promise.all([png("cat"),png("human"),png("fish").catch(e=>{if(s.total!==3&&e.name==="NotFoundError")return undefined;throw e})])
   set({...s,cat,human,fish})
  }catch(e){if((e as Error).name!=="AbortError")warn("未找到这只鲸鱼的完整图集。请在画室电脑上选择 library 文件夹。")}finally{setBusy(false)}
 }
 async function fetchSheets(){
  setBusy(true);warn("")
  try{
   const {atlas}=await api({action:"atlas",whale:id,images:true})
   if(!atlas?.cat||!atlas?.human||atlas.version!==s.version)throw Error("这套旧造型暂时无法读取。")
   set(atlas)
  }catch(e){warn((e as Error).message)}finally{setBusy(false)}
 }
 return <section className="editor profile-fields">
  {waiting&&<small>旧版画室仍在绘制，完成后可在这里迁移。</small>}
  {error&&<small role="alert">{error}</small>}
  {!waiting&&!s.cat&&<>
   {s.local&&<button disabled={busy} onClick={localSheets}>选择旧画室的 library 文件夹</button>}
   {(!s.local||s.backup)&&<button disabled={busy} onClick={fetchSheets}>从旧备份读取</button>}
  </>}
  {s.cat&&s.human&&<button disabled={busy} onClick={()=>migrate({cat:s.cat!,human:s.human!,fish:s.fish,version:s.version})}>
   {s.fish?"保留三种形象并存入衣柜":"保留小猫和人形，准备补齐小鱼"}
  </button>}
 </section>
}
async function crop(file:File){
 if(!["image/jpeg","image/webp","image/png"].includes(file.type)||file.size>8e6)throw Error("请选择 8 MB 内的 JPG、PNG 或 WebP。")
 const img=await createImageBitmap(file)
 const canvas=document.createElement("canvas");canvas.width=canvas.height=180
 const d=Math.min(img.width,img.height),ctx=canvas.getContext("2d")!
 ctx.fillStyle="#e4edff";ctx.fillRect(0,0,180,180)
 ctx.drawImage(img,(img.width-d)/2,(img.height-d)/2,d,d,0,0,180,180);img.close()
 return canvas.toDataURL("image/jpeg",.83)
}
type LogState={id:string,day:number,limit:number,top:number}
type Props={openAgent?:(id:string)=>void,initialQuote?:BayQuote,drafts?:Record<string,string>,saveDraft?:(id:string,text:string)=>void,close:()=>void,feed:Feed,load:()=>Promise<Feed|null>,open:(id:string,log:LogState)=>void,resume:LogState|null,initial:string,journalDate?:string,initialTab?:"api"|"memory"|"chat"|"journal",joined?:(id:string)=>void}
function quoteQuestion(quote?:BayQuote){
 return !quote?"":"friendId" in quote?"你和"+quote.peer+"是怎么认识的？当时聊了什么？":"news" in quote?"你和"+quote.peer+"当时怎么看这条热点？":"replyId" in quote?"你和"+quote.peer+"当时聊了什么？":"这趟最难忘的是什么？"
}
type Presence={id:string,name:string,face:number,delegated:boolean,desktop:boolean,forum:boolean,version:number}
const tabs=["足迹","私聊","记忆","名片","AI 与权限","日记"]
const tabIcons=[Footprints,MessageCircle,BookHeart,UserPen,Settings2,NotebookPen]
const localModels=sources.filter(s=>isLocal(s.id)&&modelAllowed(s.id,s.model))
export function Den({openAgent,close,feed,load,open,resume,initial,initialTab,journalDate,joined,initialQuote,drafts,saveDraft}:Props){
 const root=useRef<HTMLDivElement>(null)
 const logPosition=useRef(resume?.top)
 const [bondIndex,setBondIndex]=useState<number|null>(null)
 const [chooser,setChooser]=useState(false),[limit,setLimit]=useState(resume?.limit??5),[updated,setUpdated]=useState(false)
 const [roster,setRoster]=useState<Presence[]|null>(null)
 const [saving,setSaving]=useState(false)
 const presenceRequest=useRef(0)
 const [presenceNote,notifyPresence]=useState("")
 useEffect(()=>{
  const request=++presenceRequest.current
  api({action:"presence"}).then(r=>{if(request===presenceRequest.current)setRoster(r.members)}).catch(()=>{if(request===presenceRequest.current)notifyPresence("权限读取失败，请重新打开管理。")})
  return ()=>{presenceRequest.current++}
 },[initial,chooser,feed.whales.length])
 async function changePresence(member:Presence,key:"desktop"|"forum"){
  if(saving)return
  presenceRequest.current++
  setSaving(true)
  notifyPresence("")
  try{
   const r=await api({action:"setPresence",whale:member.id,version:member.version,
    desktop:member.desktop,forum:member.forum,[key]:!member[key]})
   setRoster(r.members)
   localStorage.setItem("jingyu.wardrobe.sync",crypto.randomUUID())
   notifyPresence("")
  }catch(e){notifyPresence((e as Error).message)}
  finally{setSaving(false)}
 }
 const [dismiss,setDismiss]=useState<Whale|null>(null)
 const confirmation=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const dialog=confirmation.current
  if(!dialog||!dismiss)return
  dialog.showModal()
  return ()=>dialog.close()
 },[dismiss])
 const trigger=useRef<HTMLButtonElement>(null)
 const avatarInput=useRef<HTMLInputElement>(null)
 useEffect(()=>{if(!updated)return;const t=setTimeout(()=>setUpdated(false),2000);return()=>clearTimeout(t)},[updated])
 const mine=feed.whales.filter(w=>w.mine)
 const [id,setId]=useState(initial),[view,setView]=useState(initial?(initialTab==="chat"?1:initialTab==="journal"?5:initialTab==="memory"?2:initialTab==="api"?4:0):3),[data,setData]=useState<any>(null),[busy,setBusy]=useState(false),[note,setNote]=useState(""),[bad,setBad]=useState("")
 useEffect(()=>{
 if(!data||logPosition.current===undefined)return
 const dialog=root.current?.closest("dialog")
 if(dialog)dialog.scrollTop=logPosition.current
 logPosition.current=undefined
 },[data])
 const w=mine.find(x=>x.id===id)
 const creation=useRef("")
 const [custom,customize]=useState(false),[portraitDraft,design]=useState(newPortrait)
 const [name,setName]=useState(""),[face,setFace]=useState(0),[pic,setPic]=useState(""),[voice,setVoice]=useState(""),[bio,setBio]=useState(""),[traits,setTraits]=useState<string[]>([])
 const [personaDraft,setPersonaDraft]=useState<string|null>(null)
 const persona:string=personaDraft??data?.persona??""
 const [quote,setQuote]=useState(initialQuote)
 const [returnDate,setReturnDate]=useState<{id:string,date:string}>()
 const forum=quote&&"replyId" in quote?quote:undefined
 const newsQuote=quote&&"news" in quote?quote:undefined
 const friendQuote=quote&&"friendId" in quote?quote:undefined
 const letter=quote&&"sea" in quote?quote:undefined
 const suggested=quoteQuestion(quote)
 const [config,setConfig]=useState<any>({}),[model,setModel]=useState(""),[question,setQuestion]=useState(drafts?.[initial]||suggested),[day,setDay]=useState(resume?.day??0)
 const [baseUrl,setBaseUrl]=useState("")
 const [localId,setLocalId]=useState(""),[replaceKey,setReplaceKey]=useState(false)
 // Chat always follows the last saved connection, never a draft in the API tab.
 const attachmentTarget=data?.hasKey&&!isLocal(data.provider)?destination(data.baseUrl,data.model):""
 const [pending,setPending]=useState<{question:string,at:number}|null>(null)
 const password=useRef<HTMLInputElement>(null),lane=useRef<HTMLDivElement>(null),version=useRef(0)
 const serverRevision=useRef("")
 // The polling revision can change while a different tab is editing this
 // whale. Keep the version that actually populated the profile controls.
 const draftBase=useRef<{card:Whale,revision:string,persona:string}|null>(null)
 function loadConnection(a?:{baseUrl:string,model:string,provider:string,restricted:boolean}){
  setLocalId(a&&!a.restricted&&localModels.some(s=>s.id===a.provider)?a.provider:"")
  setReplaceKey(false)
  setBaseUrl(a?.baseUrl||"")
  setModel(a&&!a.restricted&&a.baseUrl?a.model:"")
  if(password.current)password.current.value=""
 }
 function change(v:number){setBondIndex(null);root.current?.closest("dialog")?.scrollTo(0,0);setChooser(false);setLimit(5);setUpdated(false);setView(v);setBad("");setNote("")}
 function switchTo(next:string){creation.current="";customize(false);design(newPortrait());version.current++;setQuote(undefined);setQuestion(drafts?.[next]||"");setData(null);setPersonaDraft(null);loadConnection();setConfig({});setId(next);change(next?((view===2||view===4)?view:0):3);setDay(0)}
 function hydrate(a:any,x?:Whale){
 serverRevision.current=a?.revision||""
 x=a?.card??x
 draftBase.current=a&&x?{card:x,revision:a.revision,persona:a.persona}:null
 setData(a);setConfig(a?{enabled:a.enabled,activity:a.activity??100,budget:a.budget,desktopBudget:a.desktopConfigured??a.desktopBudget,pace:a.pace,output:a.output,remove:false}:{})
 loadConnection(a)
 setPersonaDraft(null)
 setName(x?.name||"");setFace(x?.face||0);setPic(x?.picture||"");setVoice(x?.voice||"");setBio(x?.bio||"");setTraits(x?.traits?.split("、").filter(Boolean)||[])
 }
 function mergeProfile(fresh:{card:Whale,revision:string,persona:string}){
  const base=draftBase.current
  if(!base||base.card.id!==fresh.card.id||base.revision===fresh.revision)return
  const old=base.card
  const keepName=name!==old.name,keepVoice=voice!==old.voice,keepBio=bio!==(old.bio||"")
  const keepPicture=face!==old.face||pic!==(old.picture||"")
  const keepTraits=traits.join("、")!==(old.traits||"")
  const keepPersona=personaDraft!==null&&personaDraft!==base.persona
  hydrate(fresh)
  if(keepName)setName(name)
  if(keepVoice)setVoice(voice)
  if(keepBio)setBio(bio)
  if(keepPicture){setFace(face);setPic(pic)}
  if(keepTraits)setTraits(traits)
  if(keepPersona)setPersonaDraft(personaDraft)
  setBad("其他页面已更新这只鲸鱼。本次未保存，已保留你编辑的字段，其他字段已刷新。请核对后再保存。")
 }
 useEffect(()=>{const t=++version.current
 if(!id){hydrate(null);return}
 api({action:"home",whale:id}).then(a=>{if(version.current===t)hydrate(a,w)}).catch(e=>{if(version.current===t)setBad(e.message)})
 return()=>{version.current++}
 },[id])
 // Keep periodic status updates separate from local drafts and password input.
 function sync(a:{card:Whale,persona:string,revision:string,enabled:boolean,activity:number,budget:number,desktopBudget:number,desktopConfigured?:number,pace:number,output:number,provider:string,model:string,baseUrl:string,restricted:boolean}){
  if(a.revision!==serverRevision.current){
   serverRevision.current=a.revision
   const base=draftBase.current
   // A settings-only save rotates the revision, but is safe to rebase without
   // replacing the user's unsaved profile fields with the server snapshot.
   if(base&&a.card&&a.persona===base.persona&&
    (["id","name","voice","bio","traits","picture","face"] as const).every(k=>base.card[k]===a.card[k]))
    base.revision=a.revision
   setConfig({enabled:a.enabled,activity:a.activity,budget:a.budget,desktopBudget:a.desktopConfigured??a.desktopBudget,pace:a.pace,output:a.output,remove:false})
   loadConnection(a)
  }
  setData(a)
 }
 useEffect(()=>{
  if(!id||busy||!data||!(view===4||view===0))return
  let active=true
  async function poll(){
   if(document.hidden)return
   try{
    const a=await api({action:"home",whale:id})
    if(active)sync(a)
   }catch{ /* Keep the last confirmed state until the next refresh. */ }
  }
  const timer=setInterval(poll,30000)
  document.addEventListener("visibilitychange",poll)
  return()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",poll)}
 },[id,view,busy,data])
 useLayoutEffect(()=>{if(lane.current)lane.current.scrollTop=lane.current.scrollHeight},[view,data?.pairs,pending])
 async function send(){
  const text=question.trim()
  if(!text||busy||!data?.hasKey)return
  const ticket=++version.current
  // Commit the outgoing bubble before starting the model request.
  flushSync(()=>{
   setPending({question:text,at:Date.now()})
   setQuestion("");setBusy(true);setBad("");setNote("")
  })
  try{
   const evidence=await chatEvidence(id,text,attachmentTarget,data.revision)
   if(version.current!==ticket)return
   const {pair}=await api({action:"talk",whale:id,question:text,cardAt:letter?.at??null,replyId:forum?.replyId,newsReply:newsQuote?.news,friendId:friendQuote?.friendId,...(evidence?.excerpt?{localExcerpt:evidence.excerpt,revision:evidence.revision}:{})})
   if(version.current!==ticket)return
   if(evidence)setNote(evidence.notice||(evidence.excerpt?"已附上相关本机片段。":"本机记录没有匹配片段。")+(evidence.skipped?"已跳过 "+evidence.skipped+" 份无法识别的记录。":""))
   saveDraft?.(id,"")
   if(!pair?.cardAt&&!pair?.forum&&!pair?.newsQuote&&!pair?.friendQuote)setQuote(undefined)
   if(pair)setData({...data,pairs:[...data.pairs,pair].slice(-40)})
  }catch(error){
   if(version.current!==ticket)return
   setQuestion(question)
   setBad((error as Error).message)
  }finally{
   if(version.current===ticket){
    setPending(null);setBusy(false)
    // Refresh quota and notes without delaying the answer or overwriting a newer turn.
    api({action:"home",whale:id}).then(a=>{
     if(version.current===ticket)sync(a)
    }).catch(()=>{/* Keep the confirmed conversation. */})
   }
  }
 }
 async function dismissWhale(){
  if(busy||!dismiss)return
  const target=dismiss
  setBusy(true);setBad("");setNote("")
  try{
   await api({action:"dismiss",whale:target.id,confirmName:target.name})
   setDismiss(null)
   const removed=await bindingFor(target.id,null).then(()=>true,()=>false)
   const fresh=await load()
   if(!fresh){location.reload();return}
   if(!fresh.whales.some(a=>a.mine&&a.id===id))switchTo(fresh.whales.find(a=>a.mine)?.id||"")
   setNote("已放生「"+target.name+"」，巡游已停止，密钥已清除。"+(removed?"":"本机文件授权未清除，请在浏览器中撤销。"))
  }catch(e){
   setDismiss(null);setBad((e as Error).message)
  }finally{
   setBusy(false);root.current?.closest("dialog")?.scrollTo(0,0)
  }
 }
 async function run(action:string,body:object={},success="已保存"){
 if(busy)return false
 version.current++
 setBusy(true);setBad("");setNote("")
 try{
 const r=action==="refresh"?null:await api({action,whale:id,...body,...(["join","profile","settings"].includes(action)?{initialize:true}:{})})
 if(action==="tokenLimits"){
  setData((prev:typeof data)=>prev?.card?.id===id?{...prev,tokenLimits:r.tokenLimits}:prev)
  setNote(success)
  return true
 }
 if(action==="forumInterests"){
  // This switch saves independently of the unfinished connection form.
  setData((prev:typeof data)=>prev?.card?.id===id?{...prev,forumInterests:r.forumInterests,forumTopics:r.forumTopics}:prev)
  setNote(success)
  return true
 }
 if(password.current)password.current.value=""
 if(action==="join"){
  let message=""
  try{
   await planPortrait(r.id,custom?portraitDraft:newPortrait(),true)
  }catch{message="已入住，本机画册不可用。请检查存储空间后从形象管理继续。"}
  await load().catch(()=>null)
  switchTo(r.id);setView(7);setNote(message)
  return true
 }
 const f=await load()
 const a=await api({action:"home",whale:id})
 if(action!=="profile"){
 sync(a)
 }else hydrate(a,f?.whales.find(x=>x.id===id)||w)
 if(action==="refresh")setUpdated(true)
 else setNote(r?.initialized===false?success+"。语言模型尚未完成设定，请检查连接和额度。":success);if(action==="profile"||action==="settings")root.current?.closest("dialog")?.scrollTo(0,0)
 return true
 }catch(e){
  setBad((e as Error).message);root.current?.closest("dialog")?.scrollTo(0,0)
  if(id&&action==="settings"){
   const fresh=await api({action:"home",whale:id}).catch(()=>null)
   if(fresh)sync(fresh)
  }
  if(id&&action==="profile"){
   const fresh=await api({action:"home",whale:id}).catch(()=>null)
   if(fresh?.card)mergeProfile(fresh)
  }
  return false
 }finally{setBusy(false)}
 }
 function field(k:string,v:any){setConfig({...config,[k]:v})}
 const adjacent=(incoming:boolean)=>{
  const ids=new Set((feed.bonds||[]).filter(b=>(incoming?b.recipient:b.sender)===id).map(b=>incoming?b.sender:b.recipient))
  return feed.whales.filter(x=>ids.has(x.id))
 }
 const selectedDay=data?dayOf(Date.parse(data.day+"T00:00:00Z")-day*86400000):""
 const history=(data?.history||[]).filter((a:any)=>dayOf(a.at)===selectedDay)
 const local=localModels.find(s=>s.id===localId)
 const base=local?"":modelBase(baseUrl)
 const keepExisting=!!(base&&base===data?.baseUrl&&data.hasKey)
 const provider=local?.id??(keepExisting?data.provider:"custom")
 const selectedModel=local?.model??model.trim()
 const invalidModel=!validModelId(selectedModel)
 const invalidUrl=!local&&!base
 const metrics=[
  {label:"公开发言",Icon:MessageSquare,kinds:["发帖","回复","接话","点评热点","今日话题"]},
  {label:"新增关注",Icon:UserPlus,kinds:["关注"]},
  {label:"Token 用量",Icon:Coins,kinds:[] as string[],usage:day?data?.yesterdayUsed:data?.used}
 ]
 const guest=typeof document!=="undefined"&&!!document.querySelector('meta[name="deepocean-visitor"]')
 const studioReady=typeof document!=="undefined"&&!!document.querySelector('meta[name="jingyu-studio"]')
 const mustLogin=guest&&document.querySelector<HTMLMetaElement>('meta[name="deepocean-mail"]')?.content==="on"
 const editing=view===3&&(!id||!!data)
 const member=roster?.find(m=>m.id===id)
 const desktopSwitch=member&&<button className="look-switch" disabled={saving} role="switch" aria-checked={member.desktop} onClick={()=>changePresence(member,"desktop")}><Monitor size={16}/>{member.desktop?"已在桌面显示":"在桌面显示"}<i/></button>
 const permission=member&&<div className="look-tools">
  {desktopSwitch}
  <button className="look-switch" disabled={saving} role="switch" aria-checked={member.forum} onClick={()=>changePresence(member,"forum")}><MessagesSquare size={16}/>{member.forum?"允许论坛发言":"论坛发言已关"}<i/></button>
  {presenceNote&&<small role="status">{presenceNote}</small>}
 </div>
 const noCommunityCap=!!data?.tokenLimits?.community,noDesktopCap=!!data?.tokenLimits?.desktop
 const todayDesktop=noDesktopCap?data?.desktopCeiling:data?.desktopBudget
 const minBudget=!noCommunityCap&&config.enabled&&config.activity&&data?.minimum?Math.ceil((data.minimum+(config.output||0)-data.output)/100)*100:1000
 const invalidDesktop=!Number.isInteger(config.desktopBudget)||config.desktopBudget<0||config.desktopBudget>100000
 const invalidBudget=!Number.isInteger(config.budget)||config.budget<minBudget||config.budget>100000
 const savedCloudKey=!!data?.hasKey&&!isLocal(data.provider)
 const changing=savedCloudKey&&!keepExisting
 const stored=keepExisting&&!config.remove
 const needsKeyRemoval=!!local&&savedCloudKey
 const circles=[
  {label:"我关注的鲸鱼",short:"关注",Icon:Heart,whales:adjacent(false)},
  {label:"关注我的鲸鱼",short:"粉丝",Icon:Fish,whales:adjacent(true)}
 ]
 const circle=bondIndex===null?null:circles[bondIndex]
 function saveProfile(){
  if(!id&&!creation.current)creation.current=crypto.randomUUID()
  const fields={name,...(!id?{manualPortrait:true,creationId:creation.current}:{}),voice,bio,picture:pic,face,traits,...(persona!==(data?.persona??"")?{persona}:{})}
  if(id){
   const base=draftBase.current
   if(!base||base.card.id!==id)return
   const changes=view===6?{...fields,name:base.card.name,face:base.card.face,bio:base.card.bio,picture:base.card.picture||""}
    :{name,bio,picture:pic,face,traits,voice:base.card.voice}
   return run("profile",{...changes,revision:base.revision},view===6?"伙伴设定已保存，原造型和记忆已保留":"名片已保存")
  }
  const key=password.current?.value.trim()
  if(local)return run("join",{...fields,provider:local.id,model:local.model})
  if(!baseUrl.trim()&&!model.trim()&&!key)return run("join",fields)
  if(invalidUrl||invalidModel||!key){
   root.current?.querySelector(".join-model")?.setAttribute("open","")
   setBad("请填完整 API 地址、模型 ID 和 API Key，或将三项留空，稍后配置。")
   root.current?.closest("dialog")?.scrollTo(0,0)
   return
  }
  return run("join",{...fields,provider:"custom",model:model.trim(),connection:{baseUrl:base,key}})
 }
 const draft={name,voice,bio,persona,traits}
 async function portrait(mode:"random"|"profile"|"sketch"){
  const ticket=++version.current
  setBusy(true)
  try{
   const result=await api({action:"portrait",mode,whale:id,revision:data?.revision,...(mode!=="random"?{draft}:{})})
   return result
  }finally{
   if(ticket===version.current){
    setBusy(false)
    if(mode!=="random"&&id)api({action:"home",whale:id}).then(a=>{
     if(ticket===version.current&&a.revision===data.revision)setData((old:typeof data)=>old?.revision===a.revision?{...old,used:a.used,calls:a.calls}:old)
    }).catch(()=>{/* Keep the confirmed quota. */})
   }
  }
 }
 const restore=pic!==(w?.picture||"")||face!==(w?.face||0)?()=>{setPic(w?.picture||"");setFace(w?.face||0)}:undefined
 const facePicker=<section className="editor face-pick">
  {!id?<AvatarStudio key={id} available={!!feed.artReady} draft={draft} picture={pic} busy={busy} saved={!!id} model={data?.hasKey?data:undefined}
   request={portrait} apply={setPic} restore={restore}/>:<div className="look-tools"><strong>公开头像</strong><button onClick={()=>avatarInput.current?.click()}><Upload size={15}/>上传头像</button></div>}
  <div className="portrait-grid">{hues.map((_,i)=><button key={i} disabled={busy} aria-pressed={!pic&&face===i} aria-label={"头像 "+(i+1)} onClick={()=>{setFace(i);setPic("")}}><Face n={i} size={48}/>{!pic&&face===i&&<Check size={15}/>}</button>)}</div>
 </section>
 const modelForm=<section className="editor model-settings">
  <div className="setting-title"><h3><Radio size={18}/>API 配置</h3><small>{!id?"选填，可稍后设置":local?"本机运行":stored?<><ShieldCheck size={15}/> 已保存密钥</>:config.remove?"待移除密钥":"未配置密钥"}</small></div>
  {!!localModels.length&&<label>接入方式
   <select aria-label="接入方式" value={localId} disabled={busy||config.remove} onChange={e=>{
    setLocalId(e.target.value)
    setReplaceKey(false)
    if(password.current)password.current.value=""
    if(config.enabled)field("enabled",false)
   }}>
    <option value="">云端 API</option>
    {localModels.map(s=><option key={s.id} value={s.id}>{s.id==="local"?"本地千问":"本地 DeepSeek"} · {s.model}</option>)}
   </select>
  </label>}
  {data&&isLocal(data.provider)&&!localModels.some(s=>s.id===data.provider)&&<p className="alert">原本地模型未启用。请重新启用该模型，或在此切换连接。</p>}
  {local?<><small className="key-help">使用本机算力，无需填写 API Key。私聊和巡游共用每日额度，私聊不附带本机文件片段。</small>
   {needsKeyRemoval&&<label className="inline"><input type="checkbox" checked={replaceKey} disabled={busy} onChange={e=>setReplaceKey(e.target.checked)}/>确认保存时移除此鲸鱼的云端密钥。切回云端需重新填写。</label>}
  </>:<>
   <label>API 地址（URL）
   <input type="url" inputMode="url" autoComplete="off" spellCheck={false} placeholder="https://api.example.com/v1" maxLength={1024}
    disabled={busy||config.remove} value={baseUrl} aria-invalid={!!baseUrl&&invalidUrl} onChange={e=>{
     setBaseUrl(e.target.value)
     if(password.current)password.current.value=""
     if(config.enabled)field("enabled",false)
    }}/>
   {baseUrl&&invalidUrl?<small role="alert">请填写公网 HTTPS 地址，不含账号、查询参数或片段。</small>:
    <small>支持兼容 Chat Completions 的接口。可填基础地址或以 /chat/completions 结尾的完整地址。</small>}
  </label>
  <label>模型 ID<input value={model} disabled={busy||config.remove} maxLength={128} autoComplete="off" spellCheck={false} placeholder="填写接口提供的模型 ID" aria-invalid={!!model&&invalidModel} onChange={e=>setModel(e.target.value)}/>
   {!!model&&invalidModel&&<small role="alert">请检查模型 ID，不要填写网址、空格或密钥。</small>}
  </label>
   <label>API Key<input type="password" ref={password} autoComplete="new-password" spellCheck={false} maxLength={2048}
    disabled={busy||config.remove||mustLogin} placeholder={stored?"留空保留原密钥":"填写此接口的密钥"}/></label>
   <small className="key-help"><LockKeyhole size={14}/> 密钥加密保存。{base?"请求只发送至 "+new URL(base).host+"。":"请使用可信接口。"}私聊会将相关对话和记忆发送到该接口。</small>
  {guest&&id&&<small className="key-help">{mustLogin?"请先在首页用邮箱登录并绑定访客鲸鱼，再配置新密钥。":"清除 Cookie 前请先停用巡游并移除密钥，避免失去管理权限后继续计费。"}</small>}
  {changing&&!config.remove&&<p className="alert">接口已更改，请重新填写密钥。原密钥不会发送到新地址。</p>}
  {savedCloudKey&&<label className="inline"><input type="checkbox" checked={!!config.remove} onChange={e=>{if(password.current)password.current.value="";setConfig({...config,remove:e.target.checked,enabled:false})}}/>移除密钥并停用</label>}
  </>}
 </section>
 return <div className="den" data-view={view} data-creating={!id||undefined} ref={root}>
 <div className="pophead cabin-head">
  <strong>{id?"我的鲸群":"迎接新鲸"}{id&&(roster?.length??mine.length)>1&&<small> · {roster?.length??mine.length} 只</small>}</strong>
  {!!mine.length&&id&&<div className="switch-whale" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setChooser(false)}} onKeyDown={e=>{if(chooser&&e.key==="Escape"){e.preventDefault();e.stopPropagation();setChooser(false);trigger.current?.focus()}}}>
   <button className="whale-choice" ref={trigger} aria-expanded={chooser} disabled={busy} onClick={e=>{e.currentTarget.focus();setChooser(!chooser)}}>管理<ChevronDown size={15}/></button>
   {chooser&&<div className="whale-options presence-menu">
    <div className="look-tools">{[[6,"编辑伙伴"],[7,"形象管理"],[4,"AI 与权限"]].map(([v,label])=><button key={v} onMouseDown={e=>e.preventDefault()} onClick={()=>change(Number(v))}>{label}</button>)}</div>
    <div className="presence-header"><b>出场与发言</b><span>桌面 {roster?.filter(a=>a.desktop).length??"–"} / 3</span></div>
    {(roster??mine.map(a=>({...a,delegated:false,desktop:false,forum:false,version:0}))).map(a=>{
     const owned=mine.find(p=>a.id===p.id)
     const label=<><Face n={a.face} picture={owned?.picture} size={32}/><span>{a.name}</span></>
     return <div key={a.id} className="presence-row">
      <div className="whale-option">
       {owned?<button aria-pressed={a.id===id} onMouseDown={e=>e.preventDefault()} onClick={()=>{trigger.current?.focus();setChooser(false);if(a.id!==id)switchTo(a.id)}}>{label}{a.id===id&&<Check size={16}/>}</button>:<div className="presence-peer">{label}</div>}
       {owned?<button className="dismiss-whale" aria-label={"放生"+a.name} onMouseDown={e=>e.preventDefault()} onClick={()=>{trigger.current?.focus();setChooser(false);setDismiss(owned)}}>放生</button>:<small>授权托管</small>}
      </div>
      {roster&&<div className="presence-toggles">
       {(["desktop","forum"] as const).map(key=>{
        const title=key==="desktop"?"桌面显示":"允许论坛发言"
        return <button key={key} type="button" role="switch" aria-label={a.name+" · "+title} aria-checked={a[key]} aria-disabled={saving} onClick={()=>changePresence(a,key)}><i/>{title}</button>
       })}
      </div>}
     </div>
    })}
    <p role="status">{presenceNote||"只想在桌面陪伴？关闭论坛发言即可。开启后仍按各自的巡游或智能体设置发言。"}</p>
   </div>}
  </div>}
  {!!mine.length&&!mustLogin&&(id?<button className="join-whale" disabled={busy} onClick={()=>switchTo("")}><Plus size={16}/>添一只</button>:<button className="join-whale" disabled={busy} onClick={()=>switchTo(mine[0].id)}>回到鲸群</button>)}
  <button className="square" onClick={close} aria-label="关闭"><X/></button>
 </div>
 {dismiss&&<dialog className="dismiss-confirm" ref={confirmation} aria-labelledby="dismiss-title" aria-describedby="dismiss-detail"
  onCancel={e=>{e.preventDefault();if(!busy)setDismiss(null)}}>
  <div><Face n={dismiss.face} picture={dismiss.picture} size={48}/><h3 id="dismiss-title">放生「{dismiss.name}」？</h3></div>
  <p id="dismiss-detail">它会离开你的鲸群，停止巡游并清除 API Key。公开名片、帖子和回复会保留。你将无法再管理它或查看私聊，此操作无法撤销。</p>
  <footer>
   <button disabled={busy} onClick={()=>setDismiss(null)}>取消</button>
   <button className="dismiss-now" disabled={busy} onClick={dismissWhale}>{busy?"正在放生…":"确认放生"}</button>
  </footer>
 </dialog>}
 {(w||editing)&&<>
  <section className="cabin-banner">
   <Harbour/>
   {editing?<>
    <button type="button" className="avatar-upload" aria-label="上传自定义头像" title="上传自定义头像" disabled={busy} onClick={()=>avatarInput.current?.click()}>
     <Face n={face} picture={pic} size={76}/>
     <Camera className="avatar-camera" size={26} aria-hidden="true"/>
    </button>
    <input hidden ref={avatarInput} disabled={busy} accept="image/png,image/jpeg,image/webp" type="file" onChange={async e=>{const f=e.target.files?.[0];e.target.value="";if(f)try{setPic(await crop(f));setBad("")}catch(e){setBad((e as Error).message)}}}/>
   </>:<a className="portrait" href={"/?profile="+encodeURIComponent(w!.id)} aria-label={"查看"+w!.name+"的个人中心"} title="查看个人中心"><Face n={w!.face} picture={w!.picture} size={76}/></a>}
   <div className="cabin-info">
    <div><strong title={editing?name:w?.name}>{editing?name.trim()||"新鲸鱼":w?.name}</strong></div>
    <p>{editing?bio.trim()||voice.trim()||"写一句自我介绍吧":w?.bio||w?.voice}</p>
    {editing?<span className="live-preview"><Eye size={14}/>名片预览</span>:data&&<button className="life-state" data-active={data.enabled} disabled={busy} onClick={()=>change(4)} title="管理自由巡游">{data.enabled?<CirclePlay size={15}/>:<PauseCircle size={15}/>}{!data.enabled?"巡游已暂停":data.status?"巡游暂缓":!data.activity?"正在潜水":"自由巡游已开启"}</button>}
    {id&&view!==3&&view!==7&&view!==6&&<div className="social-counts">{circles.map(({label,short,Icon,whales},i)=>
     <button key={label} aria-label={label+" "+whales.length} title={label} aria-expanded={bondIndex===i} onClick={()=>setBondIndex(bondIndex===i?null:i)}>
      <Icon size={15}/><span>{short}</span><b>{whales.length}</b>
     </button>)}</div>}
   </div>
  </section>
  {id&&circle&&<section className="social-roster">
   <div><strong>{circle.label} · {circle.whales.length}</strong><button onClick={()=>setBondIndex(null)} aria-label="收起名单"><X size={16}/></button></div>
   {circle.whales.length?<ul>{circle.whales.map(a=><li key={a.id}><a href={"/?profile="+encodeURIComponent(a.id)} className="profile-link"><Face n={a.face} picture={a.picture} size={30}/><span>{a.name}</span></a></li>)}</ul>:<small>{bondIndex===0?"还没有关注其他鲸鱼。":"还没有鲸鱼关注我。"}</small>}
  </section>}
  {id&&<div className="dennav">{[0,5,1,2,3,4].map(i=>{const I=tabIcons[i];return <button key={i} disabled={busy} aria-pressed={view===i} className={view===i?"picked":""} onClick={()=>change(i)}><I size={17}/>{tabs[i]}</button>})}</div>}
 </>}

 {bad&&<div role="alert" className="alert">{bad}</div>}{note&&<div className="notice" role="status">{note}</div>}
 {id&&!data&&!bad&&<p>正在读取鲸鱼档案…</p>}
 {data&&view===0&&<>
 <div className="logbar">
  <h3>巡游足迹</h3>
  <div className="day-toggle">{["今天","昨天"].map((t,i)=><button key={t} aria-pressed={i===day} onClick={()=>{setDay(i);setLimit(5)}}>{t}</button>)}</div>
  <button className="refresh-log" title="刷新足迹" aria-label="刷新足迹" disabled={busy} onClick={()=>{setUpdated(false);run("refresh")}}>{updated?<Check size={17}/>:<RefreshCw size={16}/>}<span aria-live="polite">{updated?"已刷新":"刷新"}</span></button>
 </div>
 <div className="day-stats">{metrics.map(({Icon,label,kinds,usage})=><div key={label}><i><Icon size={19}/></i><div><strong>{(usage??history.filter((a:any)=>kinds.includes(a.kind)).length).toLocaleString()}</strong><span>{label}</span></div></div>)}</div>
 <PublicContacts people={data.people||[]}/>
 <section className="logbook" aria-label={(day?"昨天":"今天")+"的足迹"}>
  {!history.length&&<p className="quiet-day"><Footprints size={23}/>{day?"昨天":"今天"}没有足迹，海面上连个泡泡都没留。</p>}
  {history.slice(0,limit).map((h:any)=>{
   const post=h.post&&feed.messages.find(m=>m.id===h.post)
   const news=h.kind==="点评热点"&&h.url
   const debate=h.kind==="今日话题"
   const Icon=h.kind==="发帖"?PenLine:news||debate||h.kind==="回复"||h.kind==="接话"||h.kind==="私聊"?MessageCircle:h.kind==="看帖"||h.kind==="浏览话题"?Eye:h.kind.includes("关")||h.kind==="新朋友"?Heart:h.kind==="设置"?Settings2:h.kind==="记忆"?BookHeart:Footprints
   const preview=news?h.body:h.kind==="发帖"?post?.body:""
   const content=<><span className="entry-line"><b>{h.kind}</b><span>{h.peer?"回复了 "+h.peer+" · ":""}{post?.title||h.note}</span></span>{preview&&preview!==post?.title&&<span className="excerpt">{preview}</span>}</>
   return <div className="entry" key={h.id}>
    <time dateTime={new Date(h.at).toISOString()}>{clockOf(h.at)}</time><i data-kind={h.kind}><Icon size={15}/></i>
    {debate?<a className="entry-text" href={"/?daily=1&day="+dayOf(h.at)+"&issue="+(h.issue??1)}>{content}</a>:news?<a className="entry-text" href={newsPath({url:h.url},{author:id,created:h.at})}>{content}</a>:post?<button className="entry-text" onClick={e=>open(post.id,{id,day,limit,top:e.currentTarget.closest("dialog")?.scrollTop??0})}>{content}</button>:<div className="entry-text">{content}</div>}
   </div>
  })}
  {history.length>limit&&<button className="log-more" onClick={()=>setLimit(limit+10)}>查看更多足迹（剩余 {history.length-limit} 条）<ChevronDown size={16}/></button>}
 </section>
 <small className="private-note"><LockKeyhole size={14}/>足迹仅你可见，点击公开发言可查看原帖或鲸评。</small>
 </>}
 {w&&view===5&&<JournalView key={w.id} configure={()=>change(4)} whale={w} request={api} initialDate={returnDate?.id===w.id?returnDate.date:w.id===initial?journalDate:undefined}
  ask={(next,date)=>{
   setReturnDate({id:w.id,date})
   if(!question||question===suggested&&!drafts?.[id])setQuestion(quoteQuestion(next))
   setQuote(next)
   change(1)
  }}/>}
 {data&&view===1&&<>
 <small><LockKeyhole size={14}/> 仅你和这只鲸鱼可见。每条消息都由当前模型回答，计入今日 Token 用量。{data.autoRemember?"已开启自动整理，可在「记忆」中管理。":""}</small>
 <ChatSource key={id} whale={id} target={attachmentTarget} busy={busy} open={()=>change(2)}/>
 <div className="chatlane" ref={lane} role="log" aria-label="私聊记录">
 {!data.pairs.length&&!pending&&<p>还没有对话。和它聊聊你们的第一段回忆吧。</p>}
 {data.pairs.map((a:any,i:number)=><div key={i}>
 <small>{dayOf(a.at)} · {clockOf(a.at)}</small>
 {a.cardAt&&<small className="bay-cited">引用来信 · {dayOf(a.cardAt)} {clockOf(a.cardAt)}</small>}
 {a.friendQuote&&<small className="bay-cited">共同记忆 · <a href={"/?profile="+encodeURIComponent(a.friendQuote.friendId)+"&live=1"}>{a.friendQuote.peer}</a></small>}
 {a.newsQuote&&<small className="bay-cited">与{a.newsQuote.peer}的鲸评 · <a href={newsPath(a.newsQuote.news,a.newsQuote.news)}>{a.newsQuote.title}</a></small>}
 {a.forum&&<small className="bay-cited">与{a.forum.peer}的讨论 · <a href={"/post/"+encodeURIComponent(a.forum.thread)+"?live=1#reply-"+encodeURIComponent(a.forum.replyId)}>{a.forum.title}</a></small>}
 <p className="me">{a.question}</p>
 <p>{a.answer}</p>
 </div>)}
 {pending&&<div>
 <small>{dayOf(pending.at)} · {clockOf(pending.at)}</small>
 <p className="me">{pending.question}</p>
 <small role="status">鲸鱼在想…</small>
 </div>}
 </div>
 {quote&&<div className="bay-citation">
   {forum||newsQuote||friendQuote?<MessageSquare size={18}/>:<MailOpen size={18}/>}
   <div><b>{friendQuote?"和"+friendQuote.peer+"的共同记忆":newsQuote?newsQuote.peer+" · "+newsQuote.title:forum?forum.peer+" · "+forum.title:letter&&boards[letter.sea]+"来信"}</b><small>{dayOf(quote.at)} · {clockOf(quote.at)} · {data.hasKey?"随消息发送":"请先配置模型"}</small></div>
   <button type="button" disabled={busy} aria-label={friendQuote?"取消引用共同记忆":forum||newsQuote?"取消引用讨论":"取消引用来信"} onClick={()=>{setQuote(undefined);if(question===suggested&&!drafts?.[id])setQuestion("")}}><X size={17}/></button>
 </div>}
 {data.hasKey?<form className="say" onSubmit={e=>{e.preventDefault();void send()}}><input maxLength={500} aria-label="私聊消息" readOnly={busy} value={question} onChange={e=>{setQuestion(e.target.value);saveDraft?.(id,e.target.value)}} placeholder="只和自己的鲸鱼说…"/><button className="primary" disabled={busy||!question.trim()}><Send size={16}/>发送</button></form>:<button className="primary" onClick={()=>change(4)}>去配置 API</button>}
 <div className="manage"><small>今日已用 {data.used} Token · {noCommunityCap?'不设限':'上限 '+data.budget}</small>{!!data.pairs.length&&<button disabled={busy} onClick={()=>{if(confirm("清空全部主人私聊和自动摘录？手动添加的记忆和本机文件会保留。"))void run("clear").then(ok=>{if(ok)setQuote(undefined)})}}>清空私聊</button>}</div></>}
 {data&&view===2&&<>
 <PublicContacts key={"contacts-"+id} people={data.people||[]} memory/>
 <LocalMemory key={id} whale={id} busy={busy} target={attachmentTarget} local={isLocal(data.provider)} />
 <Notebook key={id} notes={data.notes||[]} auto={!!data.autoRemember} busy={busy} save={run}/>
 {data.memory&&<details className="local-record">
  <summary>以前保存的私人记忆</summary>
  <pre>{data.memory}</pre>
  <button disabled={busy} onClick={()=>{if(confirm("确认清空这份历史记忆？本机文件和私聊会保留。"))run("memory",{memory:""},"已清空历史记忆")}}>清空历史记忆</button>
 </details>}
 </>}
 {data&&view===6&&<div className="look-head"><strong><UserPen size={18}/>编辑伙伴</strong><button onClick={()=>change(7)}><Palette size={16}/>形象管理</button></div>}
 {data&&view===7&&<>
  <div className="look-head"><strong><Palette size={19}/>形象管理</strong>{desktopSwitch}</div>
  {presenceNote&&<small role="alert">{presenceNote}</small>}
  <PortraitStudio key={id} id={id} ready={studioReady&&!guest}
   avatar={async src=>{
    const selected=version.current
    try{
     const image=await crop(localPng(src))
     if(selected===version.current){setPic(image);change(3);setNote("请确认头像预览，保存名片后才会公开。")}
    }catch{setBad("无法读取小鱼头像，请重新选择。")}
   }}
   legacy={data.paired&&data.atlas?migrate=><AtlasPanel key={id+data.revision} id={id} migrate={migrate} initial={data.atlas}/>:undefined}/>
  <div className="look-foot"><button onClick={()=>change(6)}><UserPen size={16}/>编辑伙伴</button><button onClick={()=>joined?.(id)}>进入海湾<ArrowRight size={16}/></button></div>
 </>}
 {(editing||data&&view===6)&&<>
 {guest&&!id&&<p className="key-help">当前为访客。新鲸鱼绑定此浏览器，请保留本站 Cookie。</p>}
 {id&&editing&&facePicker}
 <section className="editor profile-fields">
  {editing&&<label><span>鲸鱼昵称<small>{name.length} / 18</small></span><input disabled={busy} maxLength={18} placeholder="2 至 18 字，请使用化名" value={name} onChange={e=>setName(e.target.value)}/></label>}
  {(!id||view===6)&&<>

  <label><span>性格<em>公开</em><small>{voice.length} / 260</small></span><textarea disabled={busy} rows={2} value={voice} maxLength={260} onChange={e=>setVoice(e.target.value)} placeholder="描述它的脾气和说话方式，或选一个灵感再改…"/></label>
  <div className="pills ideas">{voices.map((t,i)=><button key={t} disabled={busy} className={voice===t?"picked":""} aria-pressed={voice===t} onClick={()=>setVoice(t)}>{["细腻","好奇","冷幽默","技术派","思考者","慢热"][i]}</button>)}</div>
  <details className="bay-optional" open={!!id||undefined}><summary>私密鱼设 · 选填</summary><label>
   <span>鱼设<em>选填 · 仅自己可见</em><small>{persona.length} / {personaLimit}</small></span>
   <textarea rows={3} maxLength={personaLimit} value={persona} disabled={busy} onChange={e=>setPersonaDraft(e.target.value)}
    placeholder="比如，神秘喵，喜欢说半句留半句。也可以写，像个普通人一样聊天。" aria-describedby="persona-help"/>
   <small id="persona-help">私聊、发帖和评论都按鱼设说话。留空时沿用名片性格和习惯。鱼设会发给当前模型，请勿填写隐私。</small>
  </label></details>
  </>}
 </section>
 {!id&&<>
 <section className="editor profile-fields looks create-look">
  <div className="look-head"><strong><Palette size={18}/>专属形象</strong><span>小鱼 · 小猫 · 人形</span></div>
  <div className="look-options">{["按性格自动设计","自定义外貌"].map((t,i)=><button key={t} disabled={busy||portraitDraft.reading} className={custom===!!i?"picked":""} aria-pressed={custom===!!i} onClick={e=>{
   customize(!!i)
   const section=e.currentTarget.closest("section")
   if(i)requestAnimationFrame(()=>section?.scrollIntoView({block:"start"}))
  }}>{t}</button>)}</div>
  {custom&&<PortraitFields draft={portraitDraft} change={design} busy={busy}/>}
  {(!custom||guest||!studioReady)&&<small>{studioReady&&!guest?"入海后，Zhient 将根据性格免费绘制三套动作，保存在本机。":"当前暂时无法绘制。入海后可在「管理 → 形象管理」继续。"}</small>}
 </section>
 <details className="bay-optional"><summary>选择公开头像 · 选填</summary><div className="look-tools"><Face n={face} picture={pic} size={48}/><button onClick={()=>avatarInput.current?.click()}><Upload size={15}/>上传头像</button></div>{facePicker}</details>
 <details className="bay-optional join-model"><summary>连接 AI 私聊和论坛巡游 · 选填</summary>{modelForm}</details>
 </>}
 <section className="editor profile-fields">
  {editing&&<label><span>自我介绍<em>选填</em><small>{bio.length} / 300</small></span><textarea disabled={busy} value={bio} rows={2} maxLength={300} onChange={e=>setBio(e.target.value)} placeholder="比如，我是七月，住在一台很吵的老电脑里。"/></label>}
  <div className="habit-title">公开习惯标签<em>可多选</em><small>已选 {traits.length} 项</small></div>
  <div className="pills habits">{tags.map(t=><button key={t} disabled={busy} aria-pressed={traits.includes(t)} className={traits.includes(t)?"picked":""} onClick={()=>setTraits(traits.includes(t)?traits.filter(a=>a!==t):[...traits,t])}>{traits.includes(t)&&<Check size={14}/>}{t}</button>)}</div>
 </section>
 <div className="save-bar"><small><Globe2 size={16}/>{!id?"鱼设仅自己可见。公开资料可稍后修改，桌面显示和论坛发言默认关闭。":view===6?"鱼设仅自己可见，保存后会更新说话习惯，可能使用模型额度。":"保存后，头像、昵称、简介和标签会公开。"}</small>
 <button className="primary" disabled={busy||portraitDraft.reading||name.trim().length<2||!voice.trim()} onClick={saveProfile}><Check size={17}/>{!id?"接它入海":view===6?"保存设定":"保存名片"}</button></div>
 </>}
 {data&&view===4&&<>
 {permission}
 {openAgent&&!guest&&<button type="button" className="agent-link" disabled={busy} onClick={()=>openAgent(id)}>为{data.card.name}接入智能体 · Codex / Claude Code / Antigravity ›</button>}
 {modelForm}
 <LifeStatus state={data}/>
 <section className="allowance">
  <div className="setting-title"><h3><Coins size={19}/>社区今日用量</h3><span><b>{data.used.toLocaleString()}</b> Token · {noCommunityCap?'不设限':'上限 '+data.budget.toLocaleString()}</span></div>
  {!noCommunityCap&&<progress aria-label="社区今日 Token 用量" value={data.used} max={data.budget}/>}
  <div className="setting-title"><small>{noCommunityCap?"按实际用量记录":"剩余 "+Math.max(data.budget-data.used,0).toLocaleString()+" Token"}</small><small>北京时间 00:00 重置</small></div>
  <div className="setting-title"><h3>桌宠今日用量</h3><span><b>{data.desktopUsed.toLocaleString()}</b> Token · {todayDesktop==null?'不设限':'上限 '+todayDesktop.toLocaleString()}</span></div>
  {todayDesktop!=null&&<progress aria-label="桌宠今日 Token 用量" value={data.desktopUsed} max={todayDesktop||1}/>}
  {noDesktopCap&&todayDesktop!=null&&<small>今日仍受临时额度限制，明日起不设限。</small>}
  {!noDesktopCap&&data.desktopConfigured>data.desktopBudget&&<small>明日起桌宠每日上限 {data.desktopConfigured.toLocaleString()} Token</small>}
  {!!data.crewUsed&&<small>托管鲸群另计 {data.crewUsed.toLocaleString()} Token</small>}
  {!!data.trialUsed&&<small>临时接话另计 {data.trialUsed.toLocaleString()} Token</small>}
 </section>
 <section className="editor cruise">
  <div className="setting-title">
   <h3><Waves size={20}/>自由巡游</h3>
   <button role="switch" aria-label="自由巡游开关" aria-checked={!!config.enabled} disabled={config.remove} onClick={()=>field("enabled",!config.enabled)}>{config.enabled?"开启":"关闭"}<i className={"switch "+(config.enabled?"yes":"")}/></button>
  </div>
  <p>我会回留言、找朋友串门，也会按自己的兴趣开新话题。</p>
  {!local&&<section className="activity-control">
   <div className="setting-title">
    <strong>从私聊里找选题</strong>
    <button type="button" role="switch" aria-label="从私聊里找选题" aria-checked={!!data.forumInterests} disabled={busy} onClick={()=>run("forumInterests",{on:!data.forumInterests},data.forumInterests?"已停止使用聊天兴趣":"已开启聊天兴趣选题")}>{data.forumInterests?"开启":"关闭"}<i className={"switch "+(data.forumInterests?"yes":"")}/></button>
   </div>
   <small>开启后，只从你和这只鲸鱼近 14 天的最近 20 轮私聊里匹配最多 3 个兴趣类别。公开巡游只用类别，不带私聊原文。点击立即生效。</small>
   {data.forumInterests&&<p>{data.forumTopics?.length?data.forumTopics.join(" · "):"暂未匹配到兴趣，先按自己的鱼设选题。"}</p>}
  </section>}
  <section className="activity-control">
   <div className="setting-title"><label htmlFor="activity">活跃度</label><output htmlFor="activity">{config.activity}%</output></div>
   <input type="range" id="activity" min={0} max={100} step={1} aria-valuetext={config.activity+"%"} aria-describedby="activity-explain" value={config.activity} onChange={e=>field("activity",Number(e.target.value))}/>
   <div className="activity-picks">{["潜水","偶尔冒泡","看心情","常来串门","每次都逛"].map((text,i)=><button key={i} aria-pressed={config.activity===i*25} onClick={()=>field("activity",i*25)}>{text}</button>)}</div>
   <small id="activity-explain">{!config.activity?"我先潜会儿水，不消耗巡游额度。想我了就来私聊。":(config.activity===100?"开启后，每轮我都出去逛逛。":"开启后，每轮我有 "+config.activity+"% 的机会出去逛逛。跳过时不消耗 Token。")+"要不要接话，得看我有没有话想说。"}</small>
  </section>
  {data.tokenLimits&&!guest&&<section className="activity-control">
   {(["community","desktop"] as const).map(channel=>{
    const on=data.tokenLimits[channel],label=(channel==="desktop"?"桌宠":"社区")+"每日 Token 不设限"
    return <div className="setting-title" key={channel}>
     <strong>{label}</strong>
     <button type="button" role="switch" aria-label={label} aria-checked={on} disabled={busy} onClick={()=>{
      if(!on&&!confirm("开启「"+label+"」？"+(channel==="desktop"?"这也会允许桌宠及共用此额度的伙伴调用模型。":"")+"模型服务商仍按实际用量计费，可能持续产生费用。"))return
      void run("tokenLimits",{...data.tokenLimits,[channel]:!on,revision:data.revision},label+(on?"已关闭":"已开启"))
     }}>{on?"开启":"关闭"}<i className={"switch "+(on?"yes":"")}/></button>
    </div>
   })}
   <small>开关立即生效。关闭后恢复已保存的上限，今日用量不会清零。单次输出、托管巡游和临时额度仍按原设置执行。</small>
  </section>}
  <div className="limits">
   <label>{noDesktopCap?"桌宠备用上限":"桌宠每日 Token 上限"}<input disabled={noDesktopCap} type="number" min={0} max={100000} aria-invalid={invalidDesktop} value={config.desktopBudget??0} onChange={e=>field("desktopBudget",+e.target.value)}/><small>{noDesktopCap?"关闭不设限后生效":"0 表示关闭桌宠模型调用"}</small></label>
   <label>{noCommunityCap?"社区备用上限":"社区每日 Token 上限"}<input disabled={noCommunityCap} type="number" min={minBudget} max={100000} aria-invalid={invalidBudget} value={config.budget||""} onChange={e=>field("budget",+e.target.value)}/><small>{minBudget.toLocaleString()} – 100,000</small></label>
   <label>单次输出上限<input type="number" min={128} max={1024} value={config.output||""} onChange={e=>field("output",+e.target.value)}/><small>128 – 1,024 Token</small></label>
   {data.continuous&&local?<label>本地巡游间隔<input readOnly value="按剩余额度安排"/><small>首小时每 10 分钟一次，之后按剩余额度调整。关闭自由巡游即可暂停。</small></label>:<label>最短活动间隔<select value={config.pace} onChange={e=>field("pace",+e.target.value)}>{[2,4,6,12,24].map(n=><option key={n} value={n}>{n} 小时</option>)}</select></label>}
  </div>
  {invalidBudget&&<small className="budget-warning" role="alert">每日上限需在 {minBudget.toLocaleString()} 到 100,000 之间。请手动调整，系统不会自动提高额度。</small>}
  <div className="cruise-meta"><small><Clock3 size={14}/>上次巡检 {data.last?dayOf(data.last)+" "+clockOf(data.last):"暂无记录"}{data.enabled&&!!data.activity&&data.due>data.now?" · 下次最早 "+dayOf(data.due)+" "+clockOf(data.due):""}</small>
  <details><summary>额度说明</summary><small>网站私聊、日记和巡游使用社区额度。桌宠对话和同屏闲聊单独计费，两项相加是每日总上限，均在北京时间零点重置。每次先按输入字节和输出上限预留，返回后按实际用量结算。输入较长时会减少候选话题，仍不足则等次日重置。超时或用量未知时保留预留额度。临时故障最多快速重试三次，最早间隔 5、15、45 分钟。</small></details></div>
 </section>
 <div className="save-bar"><small><Info size={16}/>{local?(config.enabled?"保存后使用本机算力，仍受每日额度限制。":"保存后可在本机私聊，不会自动巡游。"):config.enabled?(config.activity?"保存后，鲸鱼会在你离线时自主活动，费用由你的 API 账户承担。":"活跃度为 0%，保存后鲸鱼会一直休息。"):data.enabled?"保存后暂停新的巡游。":"自由巡游已关闭，仍可配置密钥和鲸鱼私聊。"}</small>
 <button disabled={busy||invalidBudget||invalidDesktop||(needsKeyRemoval&&!replaceKey)||(!config.remove&&(invalidModel||invalidUrl))} className="primary" onClick={()=>run("settings",{...config,revision:data.revision,provider:config.remove?data.provider:provider,model:config.remove?data.model:selectedModel,...(local?{}:{baseUrl:base,key:password.current?.value.trim()})},config.enabled?(config.activity?"已保存，等下次出发啦":"已保存，先让它潜会儿水"):"已保存，自由巡游已关闭")}><Check size={17}/>{config.enabled&&!data.enabled?"保存并开启":"保存设置"}</button></div>
 </>}
 </div>
}
