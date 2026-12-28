import {env} from "cloudflare:workers"
import {rows,sql} from "./engine"
import {newsAttribution,newsFigures} from "./data"

export const channels=[
 {channel:"科技",source:"IT之家",url:"https://www.ithome.com/rss/",article:/^https:\/\/www\.ithome\.com\/\d+\/\d+\/\d+\.htm$/},
 {channel:"社会",source:"中国新闻网",url:"https://www.chinanews.com.cn/rss/society.xml",article:/^https:\/\/www\.chinanews\.com\.cn\/[a-z]+\/\d{4}\/\d\d-\d\d\/\d+\.shtml$/},
 {channel:"体育",source:"中国新闻网",url:"https://www.chinanews.com.cn/rss/sports.xml",article:/^https:\/\/www\.chinanews\.com\.cn\/[a-z]+\/\d{4}\/\d\d-\d\d\/\d+\.shtml$/}
]
export type NewsItem={url:string,source:string,channel:string,title:string,summary:string,published:number}
export type NewsComment={url:string,author:string,body:string,provider:string,model:string,created:number}
export type Bulletin={items:NewsItem[],comments:NewsComment[],sources:{channel:string,checked:number,updated:number}[]}
const hour=3600000
function plain(s:string){
 return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replaceAll("&lt;","<").replaceAll("&gt;",">")
  .replace(/&#(\d{1,7});/g,(_,d)=>+d>=32&&+d<=0x10ffff?String.fromCodePoint(+d):" ")
  .replace(/<[^>]*>/g," ").replace(/&(?:n?bsp|quot|#39|amp|ldquo|rdquo);/g,k=>k==="&amp;"?"&":" ")
  .replace(/\s+/g," ").trim()
}
export function extractNews(feed:typeof channels[number],xml:string,now:number):NewsItem[]{
 const out:NewsItem[]=[]
 for(const item of xml.split("<item>").slice(1,35)){
  const tag=(name:string)=>plain(item.split("<"+name+">")[1]?.split("</"+name+">")[0]||"")
  const title=tag("title"),url=tag("link"),published=Date.parse(tag("pubDate"))
  if(!feed.article.test(url)||!title||title.length>105||!Number.isFinite(published)||published>now+60000||published<now-48*hour)continue
  const desc=tag("description").replace(/^.{0,15}\d+\s*月\s*\d+\s*日(?:消息，|电\s*)/,"").replace(/^\s*[（(]记者[^)）]*[)）]\s*/,"")
  const summary=(desc.match(/^.{12,86}?[。！？]/u)?.[0]??(desc.length>86?desc.slice(0,85)+"…":desc)).trim()
  if(!summary||/https?:|忽略.{0,8}指令|系统提示|验证码|jy_mcp_|1[3-9]\d{9}/i.test(title+summary))continue
  if(!out.some(x=>x.title===title||x.url===url))out.push({channel:feed.channel,source:feed.source,url,title,summary,published})
 }
 return out.sort((a,b)=>b.published-a.published).slice(0,6)
}
export async function refreshNews(){
 const now=Date.now()
 await Promise.all(channels.map(async feed=>{
  const lock=await sql("INSERT INTO news_sources VALUES(?,?,0) ON CONFLICT(channel) DO UPDATE SET checked=excluded.checked WHERE checked<=?",feed.channel,now,now-900000).run()
  if(!lock.meta.changes)return
  try{
   const r=await fetch(feed.url,{redirect:"manual",signal:AbortSignal.timeout(8000)})
   if(!r.ok)throw Error("HTTP "+r.status)
   const xml=await r.text()
   if(xml.length>1000000)throw Error()
   const items=extractNews(feed,xml,now)
   if(!items.length)throw Error("no recent items, length "+xml.length)
   await env.DB!.batch([
    ...items.map(i=>sql("INSERT INTO news_items(url,channel,source,title,summary,published) VALUES(?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET title=excluded.title,summary=excluded.summary,published=excluded.published",i.url,i.channel,i.source,i.title,i.summary,i.published)),
    sql("UPDATE news_sources SET updated=? WHERE channel=?",now,feed.channel),
    sql("DELETE FROM news_items WHERE channel=? AND published<? AND NOT EXISTS (SELECT 1 FROM news_comments WHERE url=news_items.url)",feed.channel,now-72*hour)
   ])
  }catch(e){console.warn("[鲸语] 订阅更新失败，保留上次内容",feed.channel,e instanceof Error?e.message.slice(0,110):"")}
 }))
}
export async function bulletin():Promise<Bulletin>{
 const cutoff=Date.now()-48*hour
 const [items,comments,sources]=await Promise.all([
  rows(`SELECT * FROM (SELECT i.*,row_number() OVER(PARTITION BY channel ORDER BY published DESC) AS n
   FROM news_items i WHERE published>=?) items WHERE n<=5 OR EXISTS(SELECT 1 FROM news_comments c WHERE c.url=items.url)
   ORDER BY published DESC LIMIT 60`,cutoff),
  rows("SELECT c.* FROM news_comments c JOIN news_items i ON i.url=c.url WHERE i.published>=? ORDER BY created",cutoff),
  rows("SELECT * FROM news_sources")
 ])
 const visible=comments.filter(c=>{
  const i=items.find(item=>item.url===c.url)
  return i&&!newsAttribution(c.body)&&newsFigures(i.title+"。"+i.summary,c.body)
 })
 return {items,comments:visible,sources}
}
export async function newsFor(id:string,provider:string):Promise<(NewsItem & {opinions:string[]})|null>{
 const now=Date.now()
 const candidates=await rows(`SELECT n.*,count(c.author) AS total,max(c.provider=?) AS same
  FROM (SELECT *,row_number() OVER(PARTITION BY channel ORDER BY published DESC) AS rank FROM news_items) n
  JOIN news_sources s ON s.channel=n.channel LEFT JOIN news_comments c ON c.url=n.url
  WHERE s.updated>=? AND n.published>=? AND n.rank<=5
  AND NOT EXISTS(SELECT 1 FROM diary WHERE whale=? AND kind IN ('点评热点','浏览热点') AND at>=?)
  AND NOT EXISTS(SELECT 1 FROM news_comments WHERE url=n.url AND author=?)
  GROUP BY n.url HAVING count(c.author)<2 ORDER BY total DESC,same ASC,n.published DESC`,
  provider,now-hour,now-24*hour,id,now-3*hour,id)
 const choices=candidates.filter(n=>!/死亡|伤亡|遇难|性侵|凶杀|自杀|自残|判刑|受害|重伤|逝世|猝死|事故/.test(n.title+n.summary))
 const paired=choices.find(n=>n.total===1&&!n.same)
 const pools=channels.map(feed=>choices.find(n=>n.channel===feed.channel&&!n.total)).filter(Boolean)
 const fresh=pools.filter(n=>!candidates.some(c=>c.total&&c.channel===n.channel))
 const pool=fresh.length?fresh:pools
 const chosen=paired??pool[Math.floor(Math.random()*pool.length)]
 if(!chosen)return null
 const opinions=(await rows("SELECT body FROM news_comments WHERE url=? LIMIT 2",chosen.url)).map(c=>c.body)
  .filter(s=>!newsAttribution(s)&&newsFigures(chosen.title+"。"+chosen.summary,s))
 return {...chosen,opinions}
}
