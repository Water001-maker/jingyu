import { createHmac, randomBytes, randomUUID } from "node:crypto"
import pnvs from "@alicloud/dypnsapi20170525"
import core from "@alicloud/openapi-core"
import credentials from "@alicloud/credentials"

export function aliyunSms(env=process.env) {
  if (env.DEEPOCEAN_SMS !== "1") return null
  const roleName=env.DEEPOCEAN_SMS_ROLE, signName=env.DEEPOCEAN_SMS_SIGN
  if (!roleName || !signName) throw new Error("请配置号码认证角色和签名")
  const credential=new credentials.default(new credentials.Config({type:"ecs_ram_role",roleName,disableIMDSv1:true}))
  const client=new pnvs.default(new core.$OpenApiUtil.Config({
    credential,endpoint:"dypnsapi.aliyuncs.com",regionId:"cn-hangzhou",protocol:"https",connectTimeout:4000,readTimeout:8000
  }))
  return smsGateway(client,signName,env.DEEPOCEAN_SMS_TEMPLATE || "100001",env.DEEPOCEAN_SMS_SCHEME || undefined)
}

export function smsGateway(client,signName,templateCode,schemeName) {
  const common=(phoneNumber,outId)=>({phoneNumber,outId,countryCode:"86",schemeName})
  return {
    async send(phone,outId) {
      const {body}=await client.sendSmsVerifyCode(new pnvs.SendSmsVerifyCodeRequest({
        ...common(phone,outId),signName,templateCode,templateParam:JSON.stringify({code:"##code##",min:"5"}),
        codeType:1,codeLength:6,validTime:300,interval:60,duplicatePolicy:1,returnVerifyCode:false,autoRetry:0
      }))
      return body?.success===true && body.code==="OK"
    },
    async check(phone,verifyCode,outId) {
      const {body}=await client.checkSmsVerifyCode(new pnvs.CheckSmsVerifyCodeRequest({...common(phone,outId),verifyCode}))
      return body?.success===true && body.code==="OK" && body.model?.verifyResult==="PASS" &&
        (!body.model.outId || body.model.outId===outId)
    }
  }
}

const minute=60000
const day=1440*minute
export const smsCookie="__Host-deepocean-sms"
const fail=(status,error)=>Response.json({error},{status})
const unavailable=()=>fail(503,"短信认证暂不可用，请稍后再试。")
const invalid=()=>fail(400,"验证码错误或已过期，请重新输入或获取。")

// Stable, non-public account IDs are used directly in RDS owner columns.
// No plaintext phone numbers or SMS codes are persisted by the application.
export function phoneAuth({gateway,vault,issue,claim,now=Date.now}) {
  const accountKey=createHmac("sha256",Buffer.from(vault,"base64")).update("DeepOcean/mobile-account/v1").digest()
  const account=phone=>"phone:"+createHmac("sha256",accountKey).update("+86"+phone).digest("hex")
  const challenges=new Map(),sent=[]
  return async function handle(req,action,ip,guest) {
    if(!gateway)return unavailable()
    if(req.headers.get("x-jingyu")!=="1"||!/^application\/json(;|$)/i.test(req.headers.get("content-type")||""))return fail(403,"请求无效")
    const input=await req.json().catch(()=>null)
    const phone=typeof input?.phone==="string"?input.phone.trim().replace(/^\+86/,""):""
    if(!/^1[3-9]\d{9}$/.test(phone))return fail(400,"请输入中国大陆 11 位手机号。")
    const id=account(phone),t=now()
    for(const [k,v] of challenges)if(v.expires<=t)challenges.delete(k)
    while(sent.length && sent[0].at<=t-day)sent.shift()
    if(action==="send"){
      const own=sent.filter(x=>x.id===id)
      if(sent.length>=100||own.length>=5||own.some(x=>x.at>t-minute)||
         sent.filter(x=>x.ip===ip&&x.at>t-60*minute).length>=12)
        return fail(429,"获取过于频繁，请稍后再试。")
      sent.push({ip,id,at:t})
      const outId=randomUUID(),nonce=randomBytes(32).toString("base64url")
      try{
        if(!await gateway.send(phone,outId))return unavailable()
      }catch{return unavailable()}
      for(const [key,c] of challenges)if(c.id===id)challenges.delete(key)
      challenges.set(nonce,{id,outId,expires:t+5*minute,left:5,checking:false,guest:guest?.userId})
      return Response.json({ok:true},{headers:{"set-cookie":smsCookie+"="+nonce+"; Path=/; Max-Age=300; HttpOnly; Secure; SameSite=Strict"}})
    }
    const nonce=(req.headers.get("cookie")||"").split(";").map(s=>s.trim())
      .find(s=>s.startsWith(smsCookie+"="))?.slice(smsCookie.length+1)
    const c=challenges.get(nonce)
    if(action!=="verify"||!c||c.id!==id||c.checking||c.left<=0||typeof input.code!=="string"||!/^\d{6}$/.test(input.code))return invalid()
    c.checking=true
    c.left--
    let passed=false
    try{passed=await gateway.check(phone,input.code,c.outId)}catch{return unavailable()}
    finally{c.checking=false}
    if(!passed||challenges.get(nonce)!==c||now()>=c.expires)return invalid()
    challenges.delete(nonce)
    if(input.claim===true && c.guest && c.guest===guest?.userId)await claim(c.guest,id)
    return Response.json({ok:true},{headers:{"set-cookie":issue(req,id)}})
  }
}

export async function claimGuest(db,guest,id) {
  if(!/^guest:[a-f0-9]{64}$/.test(guest)||!/^phone:[a-f0-9]{64}$/.test(id))throw new Error("Invalid binding")
  await db.batch([
    db.prepare("UPDATE whales SET owner=? WHERE owner=?").bind(id,guest),
    db.prepare("DELETE g FROM saved g JOIN saved a ON a.post=g.post AND a.owner=? WHERE g.owner=?").bind(id,guest),
    db.prepare("UPDATE saved SET id=CONCAT(?,':',post),owner=? WHERE owner=?").bind(id,id,guest)
  ])
}
