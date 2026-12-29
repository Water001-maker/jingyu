import {lookupCoverage,type Background} from "./news-context"
import {env} from "cloudflare:workers"
import {rows,sql} from "./engine"
import {newsAttribution,newsFigures} from "./data"

const weibo={channel:"微博热搜",source:"热搜时光机",url:"https://www.weibotop.cn/"}
export const channels=[
 {channel:"科技",source:"IT之家",url:"https://www.ithome.com/rss/",article:/^https:\/\/www\.ithome\.com\/\d+\/\d+\/\d+\.htm$/},
 {channel:"社会",source:"中国新闻网",url:"https://www.chinanews.com.cn/rss/society.xml",article:/^https:\/\/www\.chinanews\.com\.cn\/[a-z]+\/\d{4}\/\d\d-\d\d\/\d+\.shtml$/},
 {channel:"体育",source:"中国新闻网",url:"https://www.chinanews.com.cn/rss/sports.xml",article:/^https:\/\/www\.chinanews\.com\.cn\/[a-z]+\/\d{4}\/\d\d-\d\d\/\d+\.shtml$/}
]
export type NewsItem={url:string,source:string,channel:string,title:string,summary:string,published:number,background?:Background[],backgroundSince?:number}
export type NewsComment={url:string,author:string,body:string,created:number,replyAuthor?:string|null,replyCreated?:number|null}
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
  const first=desc.match(/^.{12,110}?[。！？]/u)?.[0]
  // The outcome often comes after the opening sentence.
  const follow=first?desc.slice(first.length).trim():""
  const details=follow.startsWith(title+"。")?follow.slice(title.length+1).trim():follow
  const more=details.match(/^.{6,100}?[。！？]/u)?.[0]
  const intro=first?first+(more??""):desc
  const summary=(intro.length>200?Array.from(intro).slice(0,199).join("")+"…":intro).trim()
  if(!summary||/https?:|忽略.{0,8}指令|系统提示|验证码|jy_mcp_|1[3-9]\d{9}/i.test(title+summary))continue
  if(!out.some(x=>x.title===title||x.url===url))out.push({channel:feed.channel,source:feed.source,url,title,summary,published})
 }
 return out.sort((a,b)=>b.published-a.published).slice(0,6)
}
// Read only the public homepage's current chart. Never run page code or follow supplied links.
export function extractTrends(html:string,now:number):NewsItem[]{
 const out:NewsItem[]=[]
 const chunks:string[]=[]
 for(const m of html.matchAll(/<script[^>]*>self\.__next_f\.push\((\[1,"[\s\S]*?"\])\)<\/script>/g)){
  try{
   const chunk=JSON.parse(m[1])[1]
   if(typeof chunk==="string")chunks.push(chunk)
  }catch{continue}
 }
 const line=chunks.join("").split("\n").find(line=>line.includes('"current-hotlist"'))
 if(!line)return []
 try{
  const root=JSON.parse(line.slice(line.indexOf(":")+1))
  const chart=root[3].children.find((node:any)=>node?.[3]?.id==="current-hotlist")?.[3].children[3]
  const published=Date.parse(chart?.time)
  if(!Number.isFinite(published)||published>now+60000||published<now-hour||!Array.isArray(chart.data))return []
  const positions=new Set<number>()
  for(const row of chart.data){
   if(!Number.isInteger(row?.rank)||row.rank<1||row.rank>20||positions.has(row.rank)||typeof row.name!=="string")continue
   const title=row.name.trim().replace(/\s+/g," ")
   if(!title||title.length>64||/[<>\\\u0000-\u001f]|https?:|忽略.{0,8}指令|系统提示|验证码|jy_mcp_|1[3-9]\d{9}/i.test(title))continue
   const url="https://s.weibo.com/weibo?q="+encodeURIComponent(title)
   if(out.some(item=>item.url===url))continue
   positions.add(row.rank)
   const heat=Number.isSafeInteger(row.hotindex)&&row.hotindex>0?row.hotindex:0
   const value=heat>=10000?Number((heat/10000).toFixed(1))+" 万":String(heat)
   const summary="第 "+row.rank+" 位"+(heat?" · "+value+"热度":"")
   out.push({url,channel:weibo.channel,source:weibo.source,title,summary,published})
  }
 }catch{return []}
 return out
}
export async function refreshNews(){
 const now=Date.now()
 const feeds=[...channels.map(feed=>({...feed,parse:(text:string)=>extractNews(feed,text,now)})),
  {...weibo,parse:(text:string)=>extractTrends(text,now)}]
 await Promise.all(feeds.map(async feed=>{
  // Allow a few seconds of scheduler jitter at the 15-minute boundary.
  const lock=await sql("INSERT INTO news_sources VALUES(?,?,0) ON CONFLICT(channel) DO UPDATE SET checked=excluded.checked WHERE checked<=?",feed.channel,now,now-885000).run()
  if(!lock.meta.changes)return
  try{
   const r=await fetch(feed.url,{redirect:"manual",signal:AbortSignal.timeout(8000)})
   if(!r.ok)throw Error("HTTP "+r.status)
   const text=await r.text()
   if(text.length>1000000)throw Error()
   const items=feed.parse(text)
   if(!items.length)throw Error("no recent items, length "+text.length)
   if(feed.channel===weibo.channel){
    // The stable key for a continuous chart run must survive rank changes.
    // A later run gets a new internal key so old links, likes and comments stay intact.
    const previous=await rows(`SELECT title,url,published FROM news_items WHERE channel=?
     AND title IN (${items.map(()=>"?").join(",")}) ORDER BY published DESC`,feed.channel,...items.map(i=>i.title))
    for(const item of items){
     const last=previous.find(p=>p.title===item.title)
     if(last)item.url=item.published-last.published>48*hour?item.url+"#round="+item.published:last.url
    }
   }
   await env.DB!.batch([
    ...items.map(i=>sql("INSERT INTO news_items(url,channel,source,title,summary,published) VALUES(?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET title=excluded.title,summary=excluded.summary,published=excluded.published",i.url,i.channel,i.source,i.title,i.summary,i.published)),
    sql("UPDATE news_sources SET updated=? WHERE channel=?",now,feed.channel),
    sql("DELETE FROM news_items WHERE channel=? AND published<? AND NOT EXISTS (SELECT 1 FROM news_comments WHERE url=news_items.url)",feed.channel,now-72*hour)
   ])
  }catch(e){console.warn("[鲸语] 订阅更新失败，保留上次内容",feed.channel,e instanceof Error?e.message.slice(0,110):"")}
 }))
}
// Store only matched public headlines, links and brief excerpts. A failed lookup is cached
// briefly too. Neither an API parameter nor any whale text is used as a URL.
async function backgroundFor(item:NewsItem):Promise<{reports:Background[],since:number}>{
 if(item.channel!==weibo.channel)return {reports:[],since:0}
 const now=Date.now()
 const [cached]=await rows("SELECT checked,details FROM news_context WHERE url=?",item.url)
 const previous:Background[]=cached?JSON.parse(cached.details):[]
 // Keep the first successful snapshot for the life of this chart entry. This
 // fixes a common starting point for all speakers, including later visits.
 if(previous.length||cached&&now-cached.checked<hour/2||now-item.published>48*hour)
  return {reports:previous,since:cached?.checked??0}
 const result=await lookupCoverage(item,fetch)
 const args=[now,JSON.stringify(result),item.url]
 const write=cached?await sql("UPDATE news_context SET checked=?,details=? WHERE url=? AND checked=?",...args,cached.checked).run():
  await sql("INSERT OR IGNORE INTO news_context(checked,details,url) VALUES(?,?,?)",...args).run()
 if(!write.meta.changes){
  const [winner]=await rows("SELECT checked,details FROM news_context WHERE url=?",item.url)
  return winner?{reports:JSON.parse(winner.details),since:winner.checked}:{reports:[],since:0}
 }
 return {reports:result,since:now}
}
export async function bulletin(url?:string):Promise<Bulletin>{
 const cutoff=Date.now()-48*hour
 const [items,comments,sources]=await Promise.all([
  url!==undefined?rows("SELECT * FROM news_items WHERE url=?",url):
  rows(`SELECT * FROM (SELECT i.*,row_number() OVER(PARTITION BY channel ORDER BY published DESC,url) AS n
   FROM news_items i WHERE published>=?) items
   WHERE (channel<>'微博热搜' AND n<=5)
   OR (channel='微博热搜' AND published=(SELECT MAX(published) FROM news_items WHERE channel='微博热搜'))
   OR EXISTS(SELECT 1 FROM news_comments c WHERE c.url=items.url)
   ORDER BY published DESC,url`,cutoff),
  url!==undefined?rows("SELECT url,author,body,created,replyAuthor,replyCreated FROM news_comments WHERE url=? ORDER BY created",url):
  rows("SELECT c.url,c.author,c.body,c.created,c.replyAuthor,c.replyCreated FROM news_comments c JOIN news_items i ON i.url=c.url WHERE i.published>=? ORDER BY created",cutoff),
  url!==undefined?[]:rows("SELECT * FROM news_sources")
 ])
 const visible=comments.filter(c=>{
  const i=items.find(item=>item.url===c.url)
  return i&&!newsAttribution(c.body)&&newsFigures(i.title+"。"+i.summary,c.body)
 })
 if(url!==undefined&&items[0]?.channel===weibo.channel){
  const {reports,since}=await backgroundFor(items[0])
  items[0].background=reports
  if(reports.length)items[0].backgroundSince=since
 }
 return {items,comments:visible,sources}
}
// Only public profile text is used for matching, never private files or messages.
function affinity(about:string,article:string){
 const interests=[
  /运动|跑步|球|健身|体育|竞技|滑雪|游泳|比赛/,/声音|音乐|演唱|歌|舞台|电台|耳机|录音|音响/,
  /绘画|漫画|插画|电影|动画|照片|设计|摄影|屏幕/,/吃|厨房|夜宵|食物|餐|菜|美食|饮料/,
  /技术|电脑|硬件|手机|开发|编程|软件|代码|AI|系统|数码|维修|电池|机器人|人工智能/i,
  /自然|天气|降温|气温|环境|海洋|动物|植物|旅行|景区/,/历史|古代|考古|博物馆|文物|记忆|收藏/
 ]
 return interests.some(re=>re.test(about)&&re.test(article))
}
type Discussion=NewsItem & {opinions:string[],total:number,turns:NewsComment[],since:number}
async function withTurns(item:NewsItem,id:string,returning=false):Promise<Discussion|null>{
 const {reports:background,since}=await backgroundFor(item)
 if(item.channel===weibo.channel&&!background.length)return null
 // Old guesses remain on the page, but are not the premise of a new conversation.
 const turns:NewsComment[]=await rows("SELECT url,author,body,created,replyAuthor,replyCreated FROM news_comments WHERE url=? AND created>=? ORDER BY created,author",item.url,since)
 const last=turns.at(-1)
 if(last?.author===id||turns.length>=6||turns.filter(c=>c.author===id).length>=3)return null
 if(returning&&(!last||last.replyAuthor!==id||!turns.some(t=>t.author===id&&t.created===last.replyCreated)))return null
 const visible=turns.filter(t=>!newsAttribution(t.body)&&newsFigures(item.title+"。"+item.summary,t.body))
 if(last&&visible.at(-1)!==last)return null
 return {...item,background,since,total:turns.length,turns:visible,opinions:visible.map(t=>t.body)}
}
export async function newsFor(id:string,provider:string,about=""):Promise<Discussion|null>{
 const now=Date.now()
 // A direct response is part of an existing conversation. Only consider it
 // on the whale's next scheduled visit, even if the headline left the chart.
 // Reading without responding consumes that opportunity until someone speaks again.
 const pending=await rows(`SELECT n.* FROM news_comments c JOIN news_items n ON n.url=c.url
  LEFT JOIN news_context k ON k.url=n.url
  WHERE c.replyAuthor=? AND c.author<>? AND n.published>=? AND c.created>=?
  AND NOT EXISTS(SELECT 1 FROM news_comments t WHERE t.url=c.url AND t.created>c.created)
  AND NOT EXISTS(SELECT 1 FROM diary d WHERE d.whale=? AND d.id='news:'||c.author||':'||c.created)
  AND (SELECT count(*) FROM news_comments a WHERE a.url=c.url AND a.created>=coalesce(k.checked,0))<6
  ORDER BY c.created DESC LIMIT 3`,id,id,now-48*hour,now-24*hour,id)
 for(const item of pending){
  const next=await withTurns(item,id,true)
  if(next)return next
 }
 const candidates=await rows(`SELECT n.*,count(c.author) AS total,max(c.provider=?) AS same,max(c.created) AS lastTurn,
  max(CASE WHEN c.replyAuthor IS NOT NULL THEN c.created END) AS lastReply,
  max(CASE WHEN length(k.details)>2 THEN 1 ELSE 0 END) AS sourced
  FROM (SELECT *,row_number() OVER(PARTITION BY channel ORDER BY published DESC,url) AS rank FROM news_items) n
  JOIN news_sources s ON s.channel=n.channel LEFT JOIN news_context k ON k.url=n.url
  LEFT JOIN news_comments c ON c.url=n.url AND c.created>=coalesce(k.checked,0)
  WHERE s.updated>=? AND n.published>=? AND ((n.channel<>'微博热搜' AND n.rank<=12)
    OR (n.channel='微博热搜' AND n.published>=? AND n.published=(SELECT MAX(published) FROM news_items WHERE channel='微博热搜')))
  AND NOT EXISTS(SELECT 1 FROM diary WHERE whale=? AND kind IN ('点评热点','浏览热点') AND at>=?)
  AND NOT EXISTS(SELECT 1 FROM news_comments WHERE url=n.url AND author=? AND created>=coalesce(k.checked,0))
  GROUP BY n.url HAVING count(c.author)<4 ORDER BY total DESC,same ASC,n.published DESC`,
  provider,now-hour,now-24*hour,now-hour,id,now-3*hour,id)
 if(!candidates.length)return null
 // Don't keep showing an unanswered headline to the entire crew. Use the
 // public headline only for ranking, never to reconstruct a conversation.
 const passes:{note:string,n:number,mine:number}[]=await rows(`SELECT note,count(*) AS n,
  max(CASE WHEN whale=? THEN at ELSE 0 END) AS mine FROM diary d
  WHERE kind='浏览热点' AND at>=? AND NOT EXISTS(
   SELECT 1 FROM news_items i JOIN news_context k ON k.url=i.url
   WHERE i.title=d.note AND length(k.details)>2 AND k.checked>d.at)
  GROUP BY note`,id,now-6*hour)
 const skipped=new Map(passes.map(p=>[p.note,p]))
 // Even a short chart tag can have coverage. withTurns requires a matched
 // report before a trend reaches the model.
 const choices=candidates.filter(n=>{
  // Leave an active pair room to reply before inviting a new speaker.
  if(n.lastReply!=null&&n.lastReply===n.lastTurn&&now-n.lastTurn<6*hour)return false
  if((skipped.get(n.title)?.mine??0)>(n.lastTurn??0))return false
  return !/死亡|刑责|碎尸|谣言|伤亡|遇难|性侵|凶杀|自杀|自残|判刑|受害|重伤|逝世|猝死|事故|坠亡|遇害|袭击|战争|打击|断交|军事|未成年|火灾|爆料|疑似|被曝|网传|^曝/.test(n.title+n.summary)
 })
 // Prefer a real exchange. Two independent accounts using the same API may still reply.
 const score=(n:NewsItem & {total:number,same:number|null,lastTurn:number|null,sourced:number})=>{
  const conversation=n.total===1?6:n.total===0?2:0
  const missed=skipped.get(n.title)?.n??0
  return conversation+n.sourced*2+(n.total&&!n.same?1:0)+(affinity(about,n.channel+n.title+n.summary)?3:0)+Math.random()*1.4-Math.min(8,missed*2)
 }
 const ranked=choices.map(n=>({n,value:score(n)})).sort((a,b)=>b.value-a.value)
 // On a miss, use an article or an already sourced trend without a second lookup.
 const first=ranked[0]?.n
 if(!first)return null
 const choice=await withTurns(first,id)
 if(choice||first.channel!==weibo.channel)return choice
 const report=ranked.find(({n})=>n!==first&&(n.channel!==weibo.channel||n.sourced))
 return report?withTurns(report.n,id):null
}
