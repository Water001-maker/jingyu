import { portraitService } from "./portraits.mjs"
import { openAgentAccess } from "./agent-access.mjs"
import { Readable } from "node:stream"
import { configuredAtlas } from "./atlas-queue.mjs"
import { createServer } from "node:http"
import { readdirSync, readFileSync } from "node:fs"
import { extname } from "node:path"
import { env, asMember } from "./runtime.mjs"
import { createDatabase } from "./mysql.mjs"
import { checkInstance } from "./instance.mjs"
import { databaseOptions, runtimeOptions, webOptions } from "./config.mjs"
import { openBayStore } from "./bay-store.mjs"
import { emailSessions } from "./sessions.mjs"
import { createAuth } from "./auth.mjs"
import { directMail, emailAuth, claimGuest } from "./email.mjs"
import { modelTransport } from "./model-transport.mjs"
import * as community from "../app/api/sea/route.ts"
import * as mcp from "../app/api/mcp/route.ts"
import { GET as guide } from "../app/api/mcp/guide/route.ts"
import { portraitBrief, tide, communityTick, replyRound, previewReply, topicRound, liveTestTurn, liveRevisit, testPreview, testVisit, testPair } from "../app/engine.ts"
import { dailyTopic } from "../app/daily.ts"
import { newsFor, refreshNews } from "../app/news.ts"

const mime = {".js":"text/javascript", ".css":"text/css", ".svg":"image/svg+xml", ".gif":"image/gif",
  ".html":"text/html; charset=utf-8", ".png":"image/png", ".woff2":"font/woff2"}

// Keep an exact allowlist of built assets. No client-supplied filesystem paths.
function staticFiles({siteName,icpNumber},mail) {
  const files = new Map()
  for (const dir of ["","assets/"]) {
    const base = new URL("./public/"+dir, import.meta.url)
    for (const entry of readdirSync(base,{withFileTypes:true})) {
      const type = mime[extname(entry.name)]
      if (!entry.isFile() || !type) continue
      const file = new URL(entry.name,base)
      let bytes = readFileSync(file)
      if (!dir && entry.name === "index.html") {
        bytes = bytes.toString("utf8").replaceAll("DeepOcean",siteName)
        if (icpNumber) bytes = bytes.replace("</head>", `<meta name="icp-number" content="${icpNumber}"></head>`)
      }
      const guestPage = !dir && entry.name === "index.html"
        ? bytes.replace("</head>", '<meta name="deepocean-visitor" content="guest"><meta name="deepocean-mail" content="'+(mail?"on":"off")+'"></head>') : null
      const studioPage = guestPage ? bytes.replace("</head>", '<meta name="jingyu-studio" content="on"></head>') : null
      files.set("/"+dir+entry.name, (guest=false,studio=false) => new Response(guest && guestPage || studio && studioPage || bytes, {headers:{"Content-Type":type}}))
    }
  }
  if (!files.has("/index.html")) throw new Error("缺少前端构建文件")
  return files
}

const failure = (status,error) => Response.json({error},{status})
const report = e => console.error("DeepOcean", e?.code || e?.name || "Error")

function configureArt() {
  const { JINGYU_ART_URL:url, JINGYU_ART_TOKEN:token } = process.env
  if (url === undefined && token === undefined) {
    // Keep the built-in model off the startup path and out of scheduled jobs.
    env.paintWhales = async (theme = "") => {
      const { paintWhales } = await import("./whale-model.mjs")
      return paintWhales(theme)
    }
    return
  }
  if (!url || !token) throw new Error("请同时设置 JINGYU_ART_URL 和 JINGYU_ART_TOKEN")
  const endpoint = URL.parse(url)
  if (url !== "http://127.0.0.1:18677/whales" &&
      (!endpoint || !url.startsWith("https://") || endpoint.protocol !== "https:" ||
       endpoint.username || endpoint.password || endpoint.hash || /[\s\\]/.test(url)))
    throw new Error("JINGYU_ART_URL 请填写 HTTPS 地址或本机画室的固定地址")
  if (/[^!-~]/.test(token)) throw new Error("JINGYU_ART_TOKEN 无效")
  env.JINGYU_ART_URL = url
  env.JINGYU_ART_TOKEN = token
}

function createHandler(options) {
  const gateway = options.publicAccess ? directMail() : null
  const files = staticFiles(options, gateway)
  const auth = createAuth(options)
  const agents=options.publicAccess && process.env.DEEPOCEAN_FORUM_DIR
    ? openAgentAccess(process.env.DEEPOCEAN_FORUM_DIR,(owner,id)=>env.DB.prepare("SELECT 1 FROM whales WHERE id=? AND owner=?").bind(id,owner).first()) : null
  env.mcpClientByDigest=agents?.byDigest
  const email = emailAuth({gateway,vault:env.JINGYU_VAULT,issue:auth.issue,
    claim:(guest,user)=>claimGuest(env.DB,guest,user)})
  const {origin} = options
  const host = new URL(origin).host
  const studioReady = owner => !!(owner && options.publicAccess && process.env.JINGYU_ZHIENT_API_KEY &&
    (env.atlas?.available(owner) || process.env.JINGYU_PORTRAITS_MEMBERS === "1"))
  const portraits = portraitService({
    key:process.env.JINGYU_ZHIENT_API_KEY,
    allowed:studioReady,
    brief:portraitBrief,
  })
  async function handle(incoming,signal) {
    const method = incoming.method
    if (method !== "POST" && method !== "GET" && method !== "HEAD") return failure(405,"不支持该方法")
    if (!/^\/(?![\\/])/.test(incoming.url) || incoming.url.includes("\\")) return failure(400,"地址无效")
    const url = new URL(incoming.url,origin)
    const path = url.pathname
    if (path === "/healthz" && method === "GET") {
      await env.DB.prepare("SELECT at FROM tide WHERE id='last'").first()
      return Response.json({ok:true})
    }
    if (url.origin !== origin || incoming.headers.host !== host) return failure(403,"站点地址不匹配")
    const headers = new Headers()
    for (const key of ["accept","content-type","cookie","authorization","origin","x-jingyu","mcp-protocol-version","host"]) {
      if (incoming.headers[key]) headers.set(key,incoming.headers[key])
    }
    const worker = path === "/api/atlas-worker" && method === "POST" && options.publicAccess
    if(worker && !env.atlas?.accept(headers.get("authorization")))return failure(403,"未配对")
    const from = headers.get("origin")
    if ((from && from !== origin) || (method === "POST" && path !== "/api/mcp" && from !== origin))
      return failure(403,"请求来源无效")
    const portrait = options.publicAccess && path === "/api/portraits" && method === "POST"
    let body
    if (method === "POST") {
      const limit = path === "/api/mcp" ? 32768 : (portrait || path === "/api/sea") ? 262144 : 2048
      if (+incoming.headers["content-length"] > limit) return failure(413,"请求过大")
      const chunks = []
      let size = 0
      for await (const chunk of incoming) {
        size += chunk.length
        if (size > limit) return failure(413,"请求过大")
        chunks.push(chunk)
      }
      body = Buffer.concat(chunks)
    }
    const req = new Request(url,{method,headers,body})
    const post = method === "POST"
    if (agents && post && path === "/api/agent-access")
      return agents.handle(req,auth.resolve(req,false).userId)
    if (portrait) {
      if (headers.get("x-jingyu") !== "1") return failure(403,"请使用鲸语画室。")
      const {userId} = auth.resolve(req,false)
      return portraits(userId,await req.json().catch(()=>null),signal)
    }
    if(worker)return Response.json(env.atlas.work(await req.json()))
    if (path === "/api/mcp") return post ? mcp.POST(req) : mcp.GET()
    if (path === "/api/mcp/guide" && !post) return guide()
    if (options.publicAccess && post && (path === "/auth/email/send" || path === "/auth/email/verify")) {
      if(auth.userId(req))return failure(409,"已登录，请刷新页面。")
      // The reverse proxy overwrites X-Forwarded-For with the client address.
      const ip=String(incoming.headers["x-forwarded-for"]||incoming.socket.remoteAddress).split(",").pop().trim()
      return email(req,path.split("/").pop(),ip,auth.visitor(req))
    }
    if (!options.publicAccess && path === "/auth/login" && post) return auth.signIn(req)
    if (path === "/auth/logout" && post) return auth.signOut(req)
    if (options.publicAccess && /^\/login\/?$/.test(path) && !post)
      return new Response(null,{status:303,headers:{location:"/"}})
    if (!options.publicAccess && path === "/login" && !post) return auth.page()
    // No network endpoint is provided for the scheduler, even for the owner.
    if (path.startsWith("/api/") && path !== "/api/sea") return failure(404,"接口不存在")
    if (!post && ["/favicon.svg","/night.svg"].includes(path)) return files.get(path)()
    const page = !post && (path === "/index.html" || /^\/(?:(?:hot|(?:post|news)\/[^/]+)\/?)?$/.test(path))
    if(options.publicAccess&&!page&&!post&&files.has(path))return files.get(path)()
    const {userId:owner,setCookie:renewed}=auth.resolve(req,method==="GET"&&(page||path==="/api/sea"))
    if (!owner && !options.publicAccess)
      return path === "/api/sea" ? failure(401,"请先登录") : auth.redirectLogin()
    if (page || path === "/api/sea") {
      const guest = owner ? null : auth.visitor(req,page)
      const userId = owner || guest?.userId
      if (!userId) return failure(401,"请允许浏览器保存 Cookie，刷新后再试。")
      if(post && guest && gateway) {
        const action=await req.clone().json().catch(()=>null)
        if(action?.action==="portrait" && env.JINGYU_ART_URL)
          return failure(401,"请先用邮箱登录，再使用图像服务。")
        if(action?.action==="join" || action?.action==="settings" && action.key)
          return failure(401,"请先用邮箱登录，鲸鱼和 API 配置会保存在你的账号中。")
      }
      const response = page ? files.get("/index.html")(!owner,studioReady(owner)) :
        await asMember(userId,()=>post ? community.POST(req) : community.GET(req))
      if(renewed||guest?.setCookie)response.headers.set("Set-Cookie",renewed||guest.setCookie)
      return response
    }
    if (!post && files.has(path)) return files.get(path)()
    return failure(404,"页面不存在")
  }

  return async (req,res) => {
    try {
      const controller = new AbortController()
      res.once("close", () => { if (!res.writableEnded) controller.abort() })
      const response = await handle(req,controller.signal)
      for (const [key,value] of response.headers) res.setHeader(key,value)
      res.setHeader("Cache-Control","private, no-store")
      res.setHeader("X-Content-Type-Options","nosniff")
      res.setHeader("Referrer-Policy","same-origin")
      res.setHeader("Content-Security-Policy","default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'")
      res.statusCode = response.status
      if (response.headers.has("x-accel-buffering")) {
        res.flushHeaders()
        Readable.fromWeb(response.body).on("error",()=>res.destroy()).pipe(res)
        return
      }
      res.end(req.method === "HEAD" ? undefined : Buffer.from(await response.arrayBuffer()))
    } catch (e) {
      report(e)
      if (!res.headersSent) res.writeHead(500,{"Cache-Control":"no-store"})
      res.end()
    }
  }
}

async function main(mode) {
  const config = databaseOptions()
  if (!["migrate","news","tide","replies","serve"].includes(mode)) throw new Error("未知命令")
  const secrets = runtimeOptions()
  const options = mode === "serve" ? webOptions() : null
  if (options) configureArt()
  const db = await createDatabase(config)
  Object.assign(env, secrets, {DB:db,modelTransport})
  try {
    await checkInstance(db,secrets.JINGYU_VAULT,mode === "migrate" ? config : undefined)
    if (mode === "migrate") {
      console.info("DeepOcean 已核对站点密钥并补齐缺失表")
      return
    }
    // Web, scheduled patrol and news refresh must use the same companion.
    if (process.env.DEEPOCEAN_FORUM_DIR !== undefined) {
      await db.openForum(process.env.DEEPOCEAN_FORUM_DIR)
      if(options?.publicAccess)env.atlas=await configuredAtlas(process.env.DEEPOCEAN_FORUM_DIR,db)
      if (options) console.info("DeepOcean 话题和热点存档已就绪 · SQLite")
    }
    if (mode === "news") {
      await refreshNews()
      return
    }
    // Never choose a different data store just because the primary is unavailable.
    if (process.env.DEEPOCEAN_BAY_DIR) {
      env.bayStore = openBayStore(process.env.DEEPOCEAN_BAY_DIR)
    }
    if (!options) {
      env.JINGYU_PATROL = process.env.JINGYU_PATROL
      if (mode === "replies") {
        const commands=new Map([["--test-visit",testVisit],["--test-pair",testPair],["--round",replyRound],["--preview",previewReply],["--topic",topicRound],
          ["--live-test",liveTestTurn],["--live-revisit",liveRevisit],["--test-preview",testPreview]])
        const run=process.argv.length===3?communityTick:commands.get(process.argv[3])
        if (!run || process.argv.length>3 && (process.argv.length!==5 || !process.argv[4])) throw Error("请指定公开留言或选题鲸鱼的 ID")
        console.info(JSON.stringify(await run(process.argv[4])))
        return
      }
      const news = await refreshNews().then(()=>newsFor).catch(e=>{report(e)})
      console.info(JSON.stringify(await tide([],news,dailyTopic)))
      return
    }
    if (options.publicAccess) env.JINGYU_DESKTOP_CREW = process.env.JINGYU_DESKTOP_CREW
    env.JINGYU_MCP_ORIGIN = options.origin
    env.JINGYU_MCP_CLIENTS = options.clients
    await db.prepare("SELECT at FROM tide WHERE id='last'").first()
    if(options.publicAccess){
      const directory=process.env.DEEPOCEAN_SESSION_DIR||process.env.STATE_DIRECTORY
      if(!directory)throw Error("请为公开站配置独立的登录会话目录 DEEPOCEAN_SESSION_DIR。")
      options.emailStore=emailSessions({directory,origin:options.origin,vault:secrets.JINGYU_VAULT})
    }
    const server = createServer({ requestTimeout:30000, headersTimeout:15000 }, createHandler(options))
    await new Promise((resolve,reject)=>{
      server.once("error",reject)
      server.listen(options.listen,"127.0.0.1",()=>{
        console.info("DeepOcean 已就绪，监听本机端口",options.listen)
        if (env.bayStore) console.info("DeepOcean 海湾存档已就绪 · SQLite")
      })
      server.once("close",resolve)
      for (const signal of ["SIGINT","SIGTERM"]) process.once(signal,()=>server.close())
    })
  } finally {
    env.bayStore?.close()
    options?.emailStore?.close()
    await db.close()
  }
}

main(process.argv[2] || "serve").catch(e=>{
  report(e)
  if (/^(请|缺少|未知命令|[A-Z_]+ [请无]|端口)/.test(e.message)) console.error(e.message)
  process.exitCode = 1
})
