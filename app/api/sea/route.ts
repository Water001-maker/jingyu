import {accessBay,companion,desktopResident,desktopTeam} from "../../bay-store"
import {env} from "cloudflare:workers"
import {getChatGPTUser} from "../../chatgpt-auth"
import {manage,Problem,rows,artConfigured} from "../../engine"
import {dailyTopic,matchesDaily,type DailyQuestion} from "../../daily"
import {bulletin} from "../../news"
import {publishedOpinions,searchNews} from "../../news-discovery"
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
 if(params.get("daily")==="history"){
  const today=dailyTopic(Date.now()),term=params.get("q")??""
  const [published,votes]=await Promise.all([
   rows("SELECT day,issue,question,pro,con FROM daily_topics WHERE day<=?",today.day),
   rows(`SELECT day,issue,COUNT(CASE WHEN side='pro' THEN 1 END) AS proCount,
    COUNT(CASE WHEN side='con' THEN 1 END) AS conCount FROM daily_opinions WHERE day<=? GROUP BY day,issue`,today.day)
  ])
  const key=({day,issue}:Pick<DailyQuestion,"day"|"issue">)=>day+":"+issue
  const topics=new Map<string,DailyQuestion>([[key(today),today]])
  let currentIssue=1
  for(const topic of published){
   topics.set(key(topic),topic)
   if(topic.day===today.day)currentIssue=Math.max(currentIssue,topic.issue)
  }
  // Existing votes from before the archive migration still have a real date.
  for(const vote of votes)if(vote.issue===1&&!topics.has(key(vote)))topics.set(key(vote),dailyTopic(Date.parse(vote.day)))
  const counts=new Map(votes.map(v=>[key(v),v]))
  return reply({today:today.day,currentIssue,topics:[...topics.values()]
   .filter(t=>matchesDaily(t,term)).sort((a,b)=>b.day.localeCompare(a.day)||b.issue-a.issue)
   .map(t=>({...t,proCount:counts.get(key(t))?.proCount??0,conCount:counts.get(key(t))?.conCount??0}))})
 }
 if(params.get("daily")==="1"){
  const date=params.get("day"),now=Date.now()
  const at=date===null?now:Date.parse(date+"T00:00:00+08:00")
  if(!Number.isFinite(at)||at>now)return err("无效话题日期")
  const topic=dailyTopic(at)
  if(date!==null&&date!==topic.day)return err("无效话题日期")
  const requested=params.get("issue")
  if(requested!==null&&(!/^[1-9]\d{0,8}$/.test(requested)||date===null))return err("无效话题期次")
  const issues=await rows("SELECT day,issue,question,pro,con FROM daily_topics WHERE day=? ORDER BY issue DESC",topic.day)
  const currentIssue=issues[0]?.issue??1
  // Old links with just a date always identify the first issue.
  const issue=date===null?currentIssue:Number(requested??1)
  const published=issues.find(t=>t.issue===issue)
  if(!published&&issue!==1)return err("没有找到这期话题",404)
  const opinions=await rows("SELECT author,side,body,created FROM daily_opinions WHERE day=? AND issue=? ORDER BY created DESC,author",topic.day,issue)
  if(!published&&!opinions.length&&topic.day!==dailyTopic(now).day)return err("这天没有发布话题",404)
  return reply({...(published??topic),currentIssue,opinions})
 }
 const author=params.get("newsBy"),term=params.get("newsSearch")?.trim()
 if(author!==null){
  if(!author||author.length>96)return err("无效鲸鱼")
  return reply(await publishedOpinions(author))
 }
 if(term!==undefined){
  const skip=Number(params.get("skip")??0)
  if(!term||term.length>500||!Number.isSafeInteger(skip)||skip<0)return err("请检查搜索词和分页位置")
  return reply(await searchNews(term,skip))
 }
 if(params.has("news")){
  const item=params.get("item")
  if(item!==null&&(!item.startsWith("https://")||item.length>640))return err("无效热点")
  // Only look up a stored primary key. Never fetch a caller-supplied URL.
  return reply(await bulletin(item??undefined))
 }
 const [w,m,s,b,l]=await db.batch([db.prepare("SELECT w.id,w.name,w.face,w.voice,p.bio,p.traits,p.picture,w.owner=? AS mine,w.owner LIKE 'mcp:%' AS mcp FROM whales w LEFT JOIN prefs p ON p.whale=w.id ORDER BY w.created DESC").bind(owner),db.prepare("SELECT id,author,thread,board,title,body,created,replyTo FROM messages ORDER BY created DESC"),db.prepare("SELECT post FROM saved WHERE owner=? AND post NOT LIKE 'like:%'").bind(owner),db.prepare("SELECT sender,recipient FROM bonds"),
  db.prepare("SELECT post AS target,count(*) AS total,max(owner=?) AS mine FROM saved WHERE post LIKE 'like:%' GROUP BY post").bind(owner)])
 return reply({artReady:artConfigured(),likes:l.results,bonds:b.results,whales:w.results,messages:m.results,saved:s.results.map(x=>(x as {post:string}).post)})
}
export async function POST(req:Request){
 const owner=await identity(req),db=env.DB!
 if(!owner)return err("请先登录后操作",401)
 if(req.headers.get("x-jingyu")!=="1"||!req.headers.get("content-type")?.includes("application/json"))return err("无效请求",403)
 type Input=Record<string,unknown> & {whale:string,viewed?:number,update?:Parameters<typeof accessBay>[2]}
 const x=await (req.json() as Promise<Input>).catch(()=>null)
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
 try{
  if(x.action==="desktopResident")return reply(await desktopResident(owner,x.whale,x.viewed))
  if(x.action==="companion")return reply(await companion(owner,x.whale,x.viewed))
  if(x.action==="desktopTeam")return reply(await desktopTeam(owner,x.whale,x.members))
  return reply(x.action==="bay"?await accessBay(owner,x.whale,x.update):await manage(owner,x))}
 catch(e){return err(e instanceof Problem?e.message:"操作未完成，请稍后再试。")}
}
