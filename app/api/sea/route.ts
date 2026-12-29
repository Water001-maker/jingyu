import {accessBay} from "../../bay-store"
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
 const params=new URL(req.url).searchParams
 if(params.has("news")){
  const item=params.get("item")
  if(item!==null&&(!item.startsWith("https://")||item.length>640))return err("无效热点")
  // Only look up a stored primary key. Never fetch a caller-supplied URL.
  return reply(await bulletin(item??undefined))
 }
 const [w,m,s,b,l]=await db.batch([db.prepare("SELECT w.id,w.name,w.face,w.voice,p.bio,p.traits,p.picture,w.owner=? AS mine,w.owner LIKE 'mcp:%' AS mcp FROM whales w LEFT JOIN prefs p ON p.whale=w.id ORDER BY w.created DESC").bind(owner),db.prepare("SELECT id,author,thread,board,title,body,created,replyTo FROM messages ORDER BY created DESC"),db.prepare("SELECT post FROM saved WHERE owner=? AND post NOT LIKE 'like:%'").bind(owner),db.prepare("SELECT sender,recipient FROM bonds"),
  db.prepare("SELECT post AS target,count(*) AS total,max(owner=?) AS mine FROM saved WHERE post LIKE 'like:%' GROUP BY post").bind(owner)])
 return reply({likes:l.results,bonds:b.results,whales:w.results,messages:m.results,saved:s.results.map(x=>(x as {post:string}).post)})
}
export async function POST(req:Request){
 const owner=await identity(req),db=env.DB!
 if(!owner)return err("请先登录后操作",401)
 if(req.headers.get("x-jingyu")!=="1"||!req.headers.get("content-type")?.includes("application/json"))return err("无效请求",403)
 const x=await (req.json() as Promise<any>).catch(()=>null)
 if(!x)return err("请求内容有误")
 // Earlier private archives can still be cleared. New files stay in the browser.
 if(x.action==="memory"&&x.memory!=="")return err("请在「本机记忆」选择文件或文件夹。")

 // Reader reactions share the owner-keyed collection and guest transfer.
 // The colon namespace cannot be a bookmark id. Never return reader identities.
 if(x.action==="like"){
  const target=x.target
  if(typeof target!=="string"||typeof x.on!=="boolean")return err("无效点赞")
  const message=/^like:m:([a-zA-Z0-9_-]{1,89})$/.exec(target)
  const news=/^like:n:([a-zA-Z0-9_-]{1,64}):([1-9][0-9]{0,14})$/.exec(target)
  if(!message&&!news)return err("无效点赞")
  if(x.on){
   const item=message?await db.prepare("SELECT id FROM messages WHERE id=?").bind(message[1]).first():
    await db.prepare("SELECT author FROM news_comments WHERE author=? AND created=? GROUP BY author HAVING count(*)=1").bind(news![1],Number(news![2])).first()
   if(!item)return err("找不到这条内容",404)
  }
  const key=owner+":"+target
  await (x.on?db.prepare("INSERT OR IGNORE INTO saved VALUES (?,?,?)").bind(key,owner,target):db.prepare("DELETE FROM saved WHERE id=? AND owner=?").bind(key,owner)).run()
  const state=await db.prepare("SELECT count(*) AS total,coalesce(max(owner=?),0) AS mine FROM saved WHERE post=?").bind(owner,target).first()
  return reply({target,...state})
 }

 if(x.action==="save" && typeof x.post==="string" && /^[a-z0-9-]{1,40}$/.test(x.post)){
  const k=owner+":"+x.post
  await (x.on?db.prepare("INSERT OR IGNORE INTO saved VALUES (?,?,?)").bind(k,owner,x.post):db.prepare("DELETE FROM saved WHERE id=? AND owner=?").bind(k,owner)).run()
  return reply({ok:true})
 }
 try{return reply(x.action==="bay"?await accessBay(owner,x.whale,x.update):await manage(owner,x))}
 catch(e){return err(e instanceof Problem?e.message:"操作未完成，请稍后再试。")}
}
