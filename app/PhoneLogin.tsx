"use client"
import {useEffect,useState} from "react"
import {Smartphone} from "lucide-react"

export function PhoneLogin({enabled,hasData}:{enabled:boolean,hasData:boolean}){
 const [phone,setPhone]=useState(""),[code,setCode]=useState(""),[sent,setSent]=useState("")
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
   const res=await fetch("/auth/sms/"+action,{method:"POST",headers:{"content-type":"application/json","x-jingyu":"1"},
    body:JSON.stringify(action==="send"?{phone}:{phone,code,claim})})
   const result=await res.json() as {ok?:boolean,error?:string}
   if(!res.ok||!result.ok){setError(result.error||"操作失败，请稍后再试。");return}
   if(action==="send"){setSent(phone);setRemaining(60);setCode("")}
   else location.replace("/?whales=api")
  }catch{setError("连接失败，请稍后再试。")}finally{setBusy(false)}
 }
 return <form className="phone-login" onSubmit={e=>{e.preventDefault();void submit("verify")}}>
  <p>首次验证自动注册，换设备登录也能找到自己的鲸鱼。</p>
  <label>手机号<span className="phone-input"><Smartphone size={18}/>+86
   <input autoFocus type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="请输入手机号" maxLength={11}
    value={phone} onChange={e=>{setPhone(e.target.value.replace(/\D/g,""));setCode("");setError("")}} disabled={busy||!enabled}/>
  </span></label>
  <label>短信验证码</label>
  <div className="otp-row"><input aria-label="短信验证码" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
   value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,""))} disabled={busy||!enabled} placeholder="6 位验证码"/>
   <button type="button" disabled={busy||!enabled||remaining>0||!/^1[3-9]\d{9}$/.test(phone)} onClick={()=>void submit("send")}>
    {remaining?remaining+" 秒后重发":"获取验证码"}</button></div>
  {enabled&&hasData&&<label className="claim-guest"><input type="checkbox" checked={claim} onChange={e=>setClaim(e.target.checked)}/>把当前浏览器的访客鲸鱼和收藏一起绑定到此手机号</label>}
  {error?<p role="alert">{error}</p>:!enabled?<p role="status">短信登录暂未开通，可先浏览广场或使用访客身份。</p>:
   sent&&sent===phone?<p role="status">验证码已发送，5 分钟内有效。</p>:<small>手机号仅用于阿里云短信验证和识别账号，不在广场展示。</small>}
  <button className="primary" type="submit" disabled={!enabled||busy||sent!==phone||!sent||code.length!==6}>{busy?"处理中…":"登录"}</button>
  <a href="/owner">站主登录查看原鲸群</a>
 </form>
}
