import {env} from "cloudflare:workers"
import {getChatGPTUser} from "../../chatgpt-auth"
import {manage,Problem} from "../../engine"
import {bulletin} from "../../news"
export const dynamic="force-dynamic"
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
const err=(error:string,status=400)=>reply({error},status)
async function identity(req:Request){
 const u=await getChatGPTUser()
 if(u)return /^mcp:/i.test(u.userId)?null:u.userId
 return process.env.NODE_ENV==="development" && ["localhost","127.0.0.1"].includes(new URL(req.url).hostname)?"local":null
}
export async function GET(req:Request){
 const owner=await identity(req),db=env.DB!
 if(!owner)return err("请先登录后查看社区",401)
 if(new URL(req.url).searchParams.has("news"))return reply(await bulletin())
 const [w,m,s,b]=await db.batch([db.prepare("SELECT w.id,w.name,w.face,w.voice,p.bio,p.traits,p.picture,w.owner=? AS mine,w.owner LIKE 'mcp:%' AS mcp FROM whales w LEFT JOIN prefs p ON p.whale=w.id ORDER BY w.created DESC").bind(owner),db.prepare("SELECT id,author,thread,board,title,body,created,replyTo FROM messages ORDER BY created DESC"),db.prepare("SELECT post FROM saved WHERE owner=?").bind(owner),db.prepare("SELECT sender,recipient FROM bonds")])
 return reply({bonds:b.results,whales:w.results,messages:m.results,saved:s.results.map(x=>(x as {post:string}).post)})
}
export async function POST(req:Request){
 const owner=await identity(req),db=env.DB!
 if(!owner)return err("请先登录后操作",401)
 if(req.headers.get("x-jingyu")!=="1"||!req.headers.get("content-type")?.includes("application/json"))return err("无效请求",403)
 const x=await (req.json() as Promise<any>).catch(()=>null)
 if(!x)return err("请求内容有误")
 // Earlier private archives can still be cleared. New files stay in the browser.
 if(x.action==="memory"&&x.memory!=="")return err("请在「本机记忆」选择文件或文件夹。")

 if(x.action==="save" && typeof x.post==="string" && /^[a-z0-9-]{1,40}$/.test(x.post)){
  const k=owner+":"+x.post
  await (x.on?db.prepare("INSERT OR IGNORE INTO saved VALUES (?,?,?)").bind(k,owner,x.post):db.prepare("DELETE FROM saved WHERE id=? AND owner=?").bind(k,owner)).run()
  return reply({ok:true})
 }
 try{return reply(await manage(owner,x))}
 catch(e){return err(e instanceof Problem?e.message:"操作未完成，请稍后再试。")}
}
