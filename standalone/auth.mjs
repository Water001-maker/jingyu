import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import {emailLifetime} from "./sessions.mjs"
import { promisify } from "node:util"

const derive = promisify(scrypt)
const lifetime = 12 * 3600
const loginPage = (siteName, icpNumber) => `<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${siteName}</title><link rel="icon" href="/favicon.svg">
<style>
*{box-sizing:border-box}body{margin:0;display:flex;flex-direction:column;align-items:center;min-height:100svh;background:#0c1829;color:#e7f0ff;font:16px/1.6 system-ui,sans-serif}
main{margin-block:auto;width:min(calc(100% - 32px),380px);background:#18283e;border:1px solid #324b68;box-shadow:0 18px 58px #060d1b80;border-radius:20px;overflow:hidden}
footer{max-width:100%;padding:12px 16px calc(12px + env(safe-area-inset-bottom));text-align:center;overflow-wrap:anywhere}footer a{display:inline-block;padding-block:8px;font-size:14px;color:#b6c8e1;text-underline-offset:3px}footer a:hover{color:#fff}
header{background:#15274a url('/night.svg') right center/cover;min-height:112px;display:flex;align-items:center;padding:24px}
h1{font-size:1.48rem;letter-spacing:-.03em;text-shadow:0 2px 6px #0c1829}form{padding:24px}label{font-weight:600}
input,button{font:inherit;width:100%;border-radius:10px;border:1px solid #395172;padding:11px}
input{color:inherit;background:#102034;margin:10px 0 18px}button{color:white;background:#2465e3;cursor:pointer;font-weight:600}button:hover{background:#2c75ff}
:focus-visible{outline:3px solid #80bfff;outline-offset:2px}p{font-size:.88rem;color:#b6c8e1;margin:13px 0 0}p[role=alert]{color:#ffcdad}
</style></head><body><main><header><h1>${siteName}</h1></header>
<form method="post" action="/auth/login">
<label for="password">站主密码</label>
<input type="password" name="password" id="password" autocomplete="current-password" required maxlength="128" autofocus>
<button>登录</button><p>私人站点，仅限站主访问。</p></form></main>
${icpNumber ? `<footer><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">${icpNumber}</a></footer>` : ""}
</body></html>`

const redirect = (location, cookie) => new Response(null, {status:303,headers:{
  location, ...(cookie ? {"set-cookie":cookie} : {})
}})

export function createAuth({ origin, hash, siteName = "DeepOcean", icpNumber, publicAccess = false, emailStore }) {
  const login = publicAccess ? null : loginPage(siteName, icpNumber)
  const [salt, expected] = hash.split(".")
  const secure = origin.startsWith("https:")
  const name = secure ? "__Host-deepocean" : "deepocean_local"
  const cookie = (value, age) => name+"="+value+"; Path=/; HttpOnly; SameSite=Lax; Max-Age="+age+(secure?"; Secure":"")
  const sessions = new Map()
  const attempts = new Set()
  const current = (req,key=name) => (req.headers.get("cookie") || "").split(";").map(s=>s.trim())
    .find(s=>s.startsWith(key+"="))?.slice(key.length+1)
  function page(status = 200, message = "") {
    if (!login) return new Response(null,{status:404})
    const html = message ? login.replace("</form>", '<p role="alert">'+message+"</p></form>") : login
    return new Response(html, { status, headers:{"Content-Type":"text/html; charset=utf-8"} })
  }
  function issue(req,userId) {
    if(publicAccess&&emailStore)return cookie(emailStore.issue(userId,current(req)),emailLifetime)
    const now=Date.now(),age=userId.startsWith("email:")?emailLifetime:lifetime
    sessions.delete(current(req))
    for (const [key,session] of sessions) if (session.expires <= now) sessions.delete(key)
    const own = [...sessions].filter(([,session])=>session.userId===userId)
    if (own.length >= 16) sessions.delete(own[0][0])
    const id = randomBytes(32).toString("base64url")
    sessions.set(id, {expires:now + age * 1000, userId})
    return cookie(id,age)
  }
  function resolve(req,renew=false){
    const id=current(req)
    if(publicAccess&&emailStore){
      const session=emailStore.lookup(id,renew)
      return {userId:session?.userId??null,setCookie:session?.refreshed?cookie(id,emailLifetime):null}
    }
    const session=sessions.get(id)
    return {userId:session?.expires>Date.now()?session.userId:null,setCookie:null}
  }
  return {
    issue, resolve,
    userId(req) {return resolve(req).userId},
    // The random cookie is a bearer credential. Only its digest is stored in
    // RDS. Its namespace cannot resolve to a site owner or MCP identity.
    visitor(req, renew=false) {
      if (!publicAccess) return null
      const guestName = "__Host-deepocean-guest"
      const value = current(req,guestName)
      const known = /^[A-Za-z0-9_-]{43}$/.test(value || "")
      if (!known && req.method === "POST") return null
      const token = known ? value : randomBytes(32).toString("base64url")
      const userId = "guest:"+createHash("sha256").update(token).digest("hex")
      const setCookie = req.method === "GET" && (!known || renew)
        ? guestName+"="+token+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000" : null
      return {userId,setCookie}
    },
    page,
    redirectLogin() { return redirect("/login") },
    async signIn(req) {
      if (publicAccess) return new Response(null,{status:404})
      const now = Date.now()
      for (const t of attempts) if (now - t.at >= 60000) attempts.delete(t)
      if (attempts.size >= 8) return page(429, "尝试次数过多，请稍后再试。")
      if (!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers.get("content-type") || "")) return page(415)
      const attempt = {at:now}
      attempts.add(attempt)
      const password = new URLSearchParams(await req.text()).get("password")
      const userId = "standalone:owner"
      if (!password || password.length > 128 ||
        !timingSafeEqual(await derive(password,salt,32), Buffer.from(expected,"hex"))) {
        return page(401, "密码不正确，请重试。")
      }
      attempts.delete(attempt)
      return redirect("/", issue(req,userId))
    },
    signOut(req) {
      if(publicAccess&&emailStore)emailStore.revoke(current(req))
      sessions.delete(current(req))
      return redirect(publicAccess ? "/" : "/login", cookie("",0))
    }
  }
}
