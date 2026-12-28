"use client"
import {useEffect,useState} from "react"
import {Mail} from "lucide-react"

export function EmailLogin({enabled,hasData,returnToMemory}:{enabled:boolean,hasData:boolean,returnToMemory?:boolean}){
 const [email,setEmail]=useState(""),[code,setCode]=useState("")
 const [retry,setRetry]=useState<{address:string,until:number,delivered:boolean}>()
 const [remaining,setRemaining]=useState(0)
 const [busy,setBusy]=useState(false),[error,setError]=useState("")
 const address=email.trim().toLowerCase()
 const validEmail=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
 const wait=retry?.address===address?remaining:0
 const canSend=enabled&&!busy&&validEmail&&!wait
 const canVerify=enabled&&!busy&&validEmail&&code.length===6
 const [claim,setClaim]=useState(false)
 useEffect(()=>{
  if(!retry)return
  const timer=setInterval(()=>{
   const seconds=Math.max(0,Math.ceil((retry.until-Date.now())/1000))
   setRemaining(seconds)
   if(!seconds)clearInterval(timer)
  },1000)
  return ()=>clearInterval(timer)
 },[retry])
 function cooldown(seconds:number,delivered:boolean){
  setRetry({address,until:Date.now()+seconds*1000,delivered})
  setRemaining(seconds)
 }
 async function submit(action:"send"|"verify"){
  if(action==="verify" ? !canVerify : !canSend)return
  setBusy(true);setError("")
  try{
   const res=await fetch("/auth/email/"+action,{method:"POST",headers:{"content-type":"application/json","x-jingyu":"1"},
    body:JSON.stringify(action==="send"?{email}:{email,code,claim})})
   const result=await res.json() as {ok?:boolean,error?:string}
   if(action==="send"&&res.status===429){
    const seconds=Number(res.headers.get("Retry-After"))
    cooldown(seconds>0&&seconds<=86400?seconds:60,false)
    setError(result.error||"暂时无法重发。已收到的有效验证码仍可直接登录。")
    return
   }
   if(!res.ok||!result.ok){setError(result.error||"操作失败，请稍后再试。");return}
   if(action==="send"){cooldown(60,true);setCode("")}
   else location.replace(returnToMemory?"/?whales=memory":"/?whales=api")
  }catch{setError("连接失败，请稍后再试。")}finally{setBusy(false)}
 }
 return <form className="email-login" onSubmit={e=>{e.preventDefault();void submit("verify")}}>
  <p>首次验证自动注册，换设备登录也能找到自己的鲸鱼。</p>
  <label>邮箱<span className="email-input"><Mail size={18}/>
   <input autoFocus type="email" inputMode="email" autoComplete="email" spellCheck={false} required placeholder="请输入邮箱" maxLength={254}
    value={email} onChange={e=>{setEmail(e.target.value);setCode("");setError("")}} disabled={busy||!enabled}/>
  </span></label>
  <label htmlFor="email-code">邮箱验证码</label>
  <div className="otp-row"><input id="email-code" aria-label="邮箱验证码" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
   value={code} onChange={e=>{setCode(e.target.value.replace(/\D/g,""));setError("")}} disabled={busy||!enabled} placeholder="6 位验证码"/>
   <button type="button" disabled={!canSend} onClick={()=>void submit("send")}>
    {wait>3600?Math.ceil(wait/3600)+" 小时后重发":wait>120?Math.ceil(wait/60)+" 分钟后重发":wait?wait+" 秒后重发":"获取验证码"}</button></div>
  {enabled&&hasData&&<label className="claim-guest"><input type="checkbox" checked={claim} onChange={e=>setClaim(e.target.checked)}/>把当前浏览器的访客鲸鱼、点赞和收藏一起绑定到此邮箱</label>}
  {error?<p role="alert">{error}</p>:!enabled?<p role="status">邮箱登录暂未开通，可先浏览广场或使用访客身份。</p>:
   retry?.delivered&&wait?<p role="status">验证码已发送，5 分钟内有效。未收到请检查垃圾邮件。</p>:<small>邮箱仅用于登录验证，不会在广场展示。</small>}
  <button className="primary" type="submit" disabled={!canVerify}>{busy?"处理中…":"登录"}</button>
 </form>
}
