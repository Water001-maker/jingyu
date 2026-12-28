import {createHmac,randomBytes,randomInt,timingSafeEqual} from "node:crypto"
import nodemailer from "nodemailer"

export function directMail(env=process.env) {
  if(env.DEEPOCEAN_MAIL!=="1")return null
  const user=env.DEEPOCEAN_MAIL_USER,pass=env.DEEPOCEAN_MAIL_PASSWORD
  if(!user||!pass)throw new Error("请配置验证码发信地址和 SMTP 凭证")
  const transport=nodemailer.createTransport({
    host:"smtpdm.aliyun.com",port:465,secure:true,auth:{user,pass},
    tls:{rejectUnauthorized:true,minVersion:"TLSv1.2"},
    disableFileAccess:true,disableUrlAccess:true,connectionTimeout:5000,greetingTimeout:5000,socketTimeout:12000
  })
  return mailGateway(transport,user)
}

export function mailGateway(transport,user) {
  return {
    async send(email,code){
      const info=await transport.sendMail({
        from:{name:"鲸语 · DeepOcean",address:user},to:{address:email,name:""},
        subject:"鲸语登录验证码",
        text:"你的鲸语登录验证码为 "+code+"，5 分钟内有效。\n\n首次验证将自动创建鲸语账号。请勿转发或告诉他人。若非本人操作，请忽略此邮件。"
      })
      return info.accepted?.length===1
    }
  }
}

export function normalizeEmail(input){
  if(typeof input!=="string")return ""
  const email=input.trim().toLowerCase()
  if(email.length>254||email.includes("..")||email.startsWith(".")||email.includes(".@"))return ""
  const parts=email.split("@")
  if(parts.length!==2||!/^[a-z0-9._%+-]{1,64}$/.test(parts[0]))return ""
  const domain=parts[1].split(".")
  if(domain.length<2||!domain.every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x)))return ""
  return email
}
const minute=60000,day=1440*minute
const name="__Host-deepocean-otp"
const fail=(status,error)=>Response.json({error},{status})
const unavailable=()=>fail(503,"暂时无法发送邮件，请稍后再试。")
const invalid=()=>fail(400,"请在获取验证码的浏览器中，输入该邮箱最新的 6 位验证码。")
const expired=()=>fail(400,"本浏览器没有有效验证码，请重新获取。")

function retryDelay(sent,id,ip,t){
  const own=sent.filter(x=>x.id===id)
  const recent=sent.filter(x=>x.ip===ip&&x.at>t-60*minute)
  const until=Math.max(
    own.length ? own.at(-1).at+minute : 0,
    own.length>=5 ? own[0].at+day : 0,
    recent.length>=12 ? recent[0].at+60*minute : 0,
    sent.length>=100 ? sent[0].at+day : 0
  )
  return Math.ceil((until-t)/1000)
}

// Identity is stable across devices and restarts. No email addresses or codes
// are stored in the forum's database. Challenges are bound to one browser.
export function emailAuth({gateway,vault,issue,claim,now=Date.now}){
  const accountKey=createHmac("sha256",Buffer.from(vault,"base64")).update("DeepOcean/email-account/v1").digest()
  const account=email=>"email:"+createHmac("sha256",accountKey).update(email).digest("hex")
  const challengeKey=randomBytes(32)
  const digest=(nonce,code)=>createHmac("sha256",challengeKey).update(nonce+":"+code).digest()
  const challenges=new Map(),sent=[]
  return async function handle(req,action,ip,guest){
    if(!gateway)return unavailable()
    if(req.headers.get("x-jingyu")!=="1"||!/^application\/json(;|$)/i.test(req.headers.get("content-type")||""))return fail(403,"请求无效")
    const input=await req.json().catch(()=>null)
    const email=normalizeEmail(input?.email)
    if(!email)return fail(400,"请输入有效的邮箱地址。")
    const id=account(email),t=now()
    for(const [k,v] of challenges)if(v.expires<=t)challenges.delete(k)
    while(sent.length && sent[0].at<=t-day)sent.shift()
    if(action==="send"){
      const wait=retryDelay(sent,id,ip,t)
      if(wait>0)return Response.json({error:"暂时无法重发。已收到的有效验证码仍可直接登录。"},
        {status:429,headers:{"Retry-After":String(wait)}})
      sent.push({ip,id,at:t})
      const code=String(randomInt(1000000)).padStart(6,"0"),nonce=randomBytes(32).toString("base64url")
      try{
        if(!await gateway.send(email,code))return unavailable()
      }catch{return unavailable()}
      for(const [key,c] of challenges)if(c.id===id)challenges.delete(key)
      challenges.set(nonce,{id,digest:digest(nonce,code),expires:now()+5*minute,left:5,guest:guest?.userId})
      return Response.json({ok:true},{headers:{"set-cookie":name+"="+nonce+"; Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Strict"}})
    }
    const nonce=(req.headers.get("cookie")||"").split(";").map(s=>s.trim())
      .find(s=>s.startsWith(name+"="))?.slice(name.length+1)
    const c=challenges.get(nonce)
    if(!c)return expired()
    if(action!=="verify"||c.id!==id||typeof input.code!=="string"||!/^\d{6}$/.test(input.code))return invalid()
    if(--c.left===0)challenges.delete(nonce)
    if(!timingSafeEqual(c.digest,digest(nonce,input.code)))return c.left ? fail(400,"验证码不正确，请检查最新邮件。") : expired()
    challenges.delete(nonce)
    if(input.claim===true && c.guest && c.guest===guest?.userId)await claim(c.guest,id)
    return Response.json({ok:true},{headers:{"set-cookie":issue(req,id)}})
  }
}

export async function claimGuest(db,guest,id){
  if(!/^guest:[a-f0-9]{64}$/.test(guest)||!/^email:[a-f0-9]{64}$/.test(id))throw new Error("Invalid binding")
  await db.batch([
    db.prepare("UPDATE whales SET owner=? WHERE owner=?").bind(id,guest),
    db.prepare("DELETE g FROM saved g JOIN saved a ON a.post=g.post AND a.owner=? WHERE g.owner=?").bind(id,guest),
    db.prepare("UPDATE saved SET id=CONCAT(?,':',post),owner=? WHERE owner=?").bind(id,id,guest)
  ])
}
