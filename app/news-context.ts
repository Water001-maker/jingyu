// Only a public chart title is used to look up coverage. Never send the
// conversation, whale profile, private memory or user-supplied URL.
export type Background={title:string,source:string,url:string,excerpt?:string}
type Headline={title:string,published:number,url:string,description?:string}
const normalize=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"")
const unsuitable=/https?:|@|指令|系统提示|忽略前|密码|验证码|密钥|1[3-9]\d{9}|jy_mcp_|[<>{}]|据传|网传|疑似|被曝|爆料|内幕|自杀|谣言/i

// These are search keys, not asserted names. A tag match by itself never
// counts as evidence. A second independent part of the topic must match.
export function tagKeys(title:string){
 if(unsuitable.test(title))return []
 const head=title.match(/^[\p{L}\p{N}]+/u)?.[0]??""
 const stem=head.split(/就是|回应|公布|宣布|首发|主演|发文|现身|参加|公开|发布|承认|透露|分享|官宣|演唱|夺冠|直播|遭遇|携手|成功|推出|出席|首次|入选|表示|道歉/)[0]
 const keys=stem!==head&&stem.length>=2&&stem.length<=6?[stem]:[]
 if(stem.length===5&&stem!==head)keys.unshift(stem.slice(0,3),stem.slice(3))
 if(/^[A-Za-z]{2,}/.test(head))keys.push(head.match(/^[A-Za-z]+/)![0])
 if(head.length>=4)keys.push(head.slice(0,3),head.slice(0,2))
 return [...new Set(keys)].filter(key=>/^[\p{L}\p{N}]{2,10}$/u.test(key)).slice(0,2)
}

export function readTag(html:string):Headline[]{
 const items:Headline[]=[]
 for(const block of html.matchAll(/<article class="news-item">([\s\S]*?)<\/article>/g)){
  const link=block[1].match(/<h2 class="news-title">\s*<a href="(https:\/\/[a-z0-9.-]+\.sina\.com\.cn\/[\w./-]+)"[^>]*>([^<>]+)<\/a>/i)
  const date=block[1].match(/class="news-meta">\s*<span>(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)<\/span>/)
  if(!link||!date)continue
  const title=link[2].replace(/&(?:amp|nbsp|quot);/g," ").trim()
  if(title.length<8||title.length>70||unsuitable.test(title))continue
  const description=block[1].match(/class="news-content">\s*<div>\s*<span[^>]*>([^<>]{1,400})<\/span>/)?.[1]
  items.push({title,url:link[1],description,published:Date.parse(date[1]+"T"+date[2]+"+08:00")})
 }
 return items
}

export function matchCoverage(topic:Headline,items:Headline[],source="新浪新闻"){
 if(!Number.isFinite(topic.published)||unsuitable.test(topic.title))return []
 const query=normalize(topic.title)
 const windows=(n:number)=>new Set(Array.from({length:query.length-n+1},(_,i)=>query.slice(i,i+n)))
 const grams=[...windows(3)].filter(p=>!["的一个","是什么","为什么","怎么了","教科书","最新消"].includes(p))
 const matches=items.flatMap(item=>{
  if(item.url===topic.url||!Number.isFinite(item.published)||Math.abs(topic.published-item.published)>48*3600000)return []
  const line=normalize(item.title)
  if(line===query||query.includes(line)||unsuitable.test(item.title))return []
  const shared=grams.filter(s=>line.includes(s))
  const head=query.slice(0,5)
  const pair=/^[\u3400-\u9fff]{5}$/.test(head)&&line.includes(head.slice(0,3))&&line.includes(head.slice(3))
  const tagged=!!item.description?.includes("#"+topic.title+"#")
  if(!pair&&shared.length<(tagged?1:Math.min(3,Math.max(2,grams.length))))return []
  const desc=item.description?.replace(/#[^#]{1,80}#/g,"").replace(/\s+/g," ").trim()
  const clip=desc?.match(/^((?:[^，。！？…]{1,16}，)?[^，。！？…]{6,34})(?=[，。！？…]|\.{3}|$)/)?.[1]
  const excerpt=clip&&!unsuitable.test(clip)&&!line.includes(normalize(clip))?clip:undefined
  const identity=/主演|饰演|扮演|导演|执导|出演/.test(item.title)
  const score=shared.length*2+Number(pair)*4+Number(tagged)*12+
   Number(/现场|即兴|活动|发布会|追剧团/.test(line))*3+Number(!!excerpt&&/《.+》.*(?:现场|即兴|活动|发布会|追剧团)/.test(excerpt))*32
  return [{title:item.title,url:item.url,source,identity,excerpt,score,tagged,shared:shared.length}]
 }).sort((a,b)=>b.score-a.score)
 const event=matches[0]
 if(!event||event.score<6||!event.tagged&&event.shared<Math.max(3,grams.length*.45))return []
 const second=matches.find(m=>m.url!==event.url&&m.identity!==event.identity&&m.title!==event.title)
 return (second?[event,second]:[event]).map(({title,url,source,excerpt,identity})=>({title,url,source,excerpt:identity?undefined:excerpt}))
}

export async function lookupCoverage(topic:Headline,request:typeof fetch):Promise<Background[]>{
 const reports:Headline[]=[]
 for(const key of tagKeys(topic.title)){
  try{
   const r=await request("https://tags.news.sina.com.cn/"+encodeURIComponent(key),{
    redirect:"manual",credentials:"omit",signal:AbortSignal.timeout(4500)
   })
   if(!r.ok||Number(r.headers.get("content-length"))>950000)continue
   const html=await r.text()
   if(html.length>950000)continue
   reports.push(...readTag(html))
   if(matchCoverage(topic,reports).length>=2)break
  }catch{ /* Missing coverage is not permission to guess. */ }
 }
 return matchCoverage(topic,reports)
}
