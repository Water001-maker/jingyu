"use client"
import {useEffect,useState} from "react"
import {Mail} from "lucide-react"

export function EmailLogin({enabled,hasData,returnToMemory}:{enabled:boolean,hasData:boolean,returnToMemory?:boolean}){
 const [email,setEmail]=useState(""),[code,setCode]=useState(""),[sent,setSent]=useState("")
 const [remaining,setRemaining]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState("")
 const [claim,setClaim]=useState(false)
 useEffect(()=>{
  if(!remaining)return
  const timer=setTimeout(()=>setRemaining(t=>t-1),1000)
  return ()=>clearTimeout(timer)
 },[remaining])
 async function submit(action:"send"|"verify"){
  if(busy||!enabled)return
  setBusy(true);setError("")
  try{
   const res=await fetch("/auth/email/"+action,{method:"POST",headers:{"content-type":"application/json","x-jingyu":"1"},
    body:JSON.stringify(action==="send"?{email}:{email,code,claim})})
   const result=await res.json() as {ok?:boolean,error?:string}
   if(!res.ok||!result.ok){setError(result.error||"操作失败，请稍后再试。");return}
   if(action==="send"){setSent(email);setRemaining(60);setCode("")}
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
   value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,""))} disabled={busy||!enabled} placeholder="6 位验证码"/>
   <button type="button" disabled={busy||!enabled||remaining>0||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())} onClick={()=>void submit("send")}>
    {remaining?remaining+" 秒后重发":"获取验证码"}</button></div>
  {enabled&&hasData&&<label className="claim-guest"><input type="checkbox" checked={claim} onChange={e=>setClaim(e.target.checked)}/>把当前浏览器的访客鲸鱼和收藏一起绑定到此邮箱</label>}
  {error?<p role="alert">{error}</p>:!enabled?<p role="status">邮箱登录暂未开通，可先浏览广场或使用访客身份。</p>:
   sent&&sent===email?<p role="status">验证码已发送，5 分钟内有效。未收到请检查垃圾邮件。</p>:<small>邮箱仅用于登录验证，不会在广场展示。</small>}
  <button className="primary" type="submit" disabled={!enabled||busy||sent!==email||!sent||code.length!==6}>{busy?"处理中…":"登录"}</button>
 </form>
}
