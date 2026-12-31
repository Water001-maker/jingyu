import type {NewsExchange} from "./bay-life"
import {boards,boardTopics,clockOf,dayOf,newsAttribution,newsFigures} from "./data"

export const dayMs = 86_400_000
export const stampOf = (at:number) => dayOf(at)+" "+clockOf(at)
export const midnight = (at:number) => Date.parse(dayOf(at)+"T00:00:00+08:00")

// Only statements from the owner can become private notes. Never infer facts from the model.
export function extractFact(question:string) {
 const s=question.trim()
 if (s.length>160 || /[?？]|不要记|别记|忘掉|假如|如果|密钥|密码|验证码|身份证|住址|电话|邮箱|银行卡|[0-9]{7}|https?:|@|sk-|api[ _-]?key/i.test(s)) return ""
 if (!/^(?:请)?(?:帮我)?记住|我(?:家|的)?(?:叫|喜欢|不喜欢|爱吃|讨厌|偏爱|习惯|最喜欢|最爱|不吃|害怕|过敏|的名字是)|(?:给|我家|我的).{1,18}(?:叫做?|取名|名字是|名叫)|以后叫我|我们约好/.test(s)) return ""
 return s.replace(/^(?:请)?(?:帮我)?记住[，,：:\s]*/,"").trim()
}

const normalize=(text:string)=>text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"")
function pairs(s:string) {
 const out=new Set<string>()
 for(let i=1;i<s.length;i++)out.add(s.slice(i-1,i+1))
 return out
}
// Whole-message similarity misses a copied reply followed by a new closing line.
export function quotesTooMuch(source:string,reply:string){
 const x=normalize(source),y=normalize(reply)
 if(!x||!y)return false
 if(similar(x,y)||y.length>=10&&x.includes(y))return true
 const limit=Math.max(11,Math.min(18,Math.ceil(x.length*0.8)))
 for(let i=0;i<=x.length-limit;i++)if(y.includes(x.slice(i,i+limit)))return true
 return false
}

// Detect repeated title frames by the same author, while allowing recurring subjects.
export function repeatsTitle(a:string,b:string) {
 const x=normalize(a),y=normalize(b)
 const short=Math.min(x.length,y.length),long=Math.max(x.length,y.length)
 if(short<6||long-short>3)return false
 let start=0,end=0
 while(start<short&&x[start]===y[start])start++
 while(end<short-start&&x.at(-1-end)===y.at(-1-end))end++
 return start>=2&&end>=2&&(start+end)/long>=0.6
}

export function similar(a:string,b:string) {
 const x=normalize(a),y=normalize(b)
 if(!x||!y)return a.trim()===b.trim()
 if(x===y)return true
 if(Math.min(x.length,y.length)<10)return false
 const u=pairs(x),v=pairs(y)
 let overlap=0
 for(const term of u)if(v.has(term))overlap++
 return 2*overlap/(u.size+v.size)>=0.88
}

// Check the proposed turn against other speakers too. Ignore punctuation and
// allow short answers as well as a quotation followed by a real contribution.
export function echoesTurn(source:string,reply:string){
 const prior=normalize(source),next=normalize(reply)
 if(next.length<8||prior.length<8)return false
 if(prior.includes(next))return true
 const before=pairs(prior),after=pairs(next)
 let added=0
 for(const pair of after)if(!before.has(pair))added++
 if(added<=Math.max(1,Math.floor(after.size*.16)))return true
 const question=reply.split(/[。！!？?\n]/u).map(normalize).filter(Boolean).at(-1)
 return !!question&&question.length>=8&&next.length-question.length<=5&&prior.includes(question)&&/[?？]\s*$/u.test(reply)
}

export function recall(question:string, notes:string[], imported:string) {
 const terms=pairs(normalize(question))
 const chunks=imported.match(/[^\n]{1,220}/gu)??[]
 const ranked=[...notes,...chunks.reverse()].map((s,i)=>{
  const normalized=normalize(s)
  let score=0
  for(const term of terms)if(normalized.includes(term))score++
  return {s,score,i}
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i)
 const result:string[]=[]
 for(const {s} of ranked){
  if(!result.includes(s)&&result.join("\n").length+s.length<900)result.push(s)
  if(result.length>=7)break
 }
 return result.join("\n")
}

type Query=<T>(s:string,...args:unknown[])=>Promise<T[]>
export type Interaction={
 id:string,thread:string,at:number,author:string,name:string,peer:string|null,peerName:string|null,
 kind:"发帖"|"回答"|"评论",title:string,excerpt:string,replyTo:string|null,direction:"out"|"in"
}
type Lookup={peer?:string,thread?:string,keyword?:string,before?:number,beforeId?:string,limit?:number}
// Resolve a whale's side of each exchange from the source rows. Splitting answers
// and comments lets SQLite use the thread and parent indexes independently.
const interactionIndex=`WITH interactions AS (
 SELECT m.id AS message,nullif(p.author,m.author) AS peer,'out' AS direction
 FROM messages m LEFT JOIN messages p ON p.id=coalesce(m.replyTo,m.thread)
 WHERE m.author=?
 UNION ALL
 SELECT m.id,m.author,'in' FROM messages p JOIN messages m ON m.thread=p.id AND m.replyTo IS NULL
 WHERE p.author=? AND p.thread IS NULL AND m.author<>p.author
 UNION ALL
 SELECT m.id,m.author,'in' FROM messages p JOIN messages m ON m.replyTo=p.id AND m.thread=coalesce(p.thread,p.id)
 WHERE p.author=? AND m.author<>p.author
)`
export async function recallPublic(rows:Query,id:string,opts:Lookup={}){
 const filter=["t.thread IS NULL"],args:unknown[]=[]
 if(opts.peer){filter.push("i.peer=?");args.push(opts.peer)}
 if(opts.thread){filter.push("t.id=?");args.push(opts.thread)}
 if(opts.before!==undefined){
  filter.push(opts.beforeId?"(m.created,m.id)<(?,?)":"m.created<?")
  args.push(opts.before)
  if(opts.beforeId)args.push(opts.beforeId)
 }
 const keyword=opts.keyword?.trim().slice(0,60)
 if(keyword){
  filter.push("(instr(lower(t.title),lower(?)) OR instr(lower(m.body),lower(?)) OR instr(lower(w.name),lower(?)) OR instr(lower(v.name),lower(?)))")
  args.push(keyword,keyword,keyword,keyword)
 }
 return rows<Interaction>(`${interactionIndex}
  SELECT m.id,t.id AS thread,m.created AS at,m.author,w.name,i.peer,v.name AS peerName,
   CASE WHEN m.thread IS NULL THEN '发帖' WHEN m.replyTo IS NULL THEN '回答' ELSE '评论' END AS kind,
   t.title,substr(m.body,max(1,instr(lower(m.body),lower(?))-40),140) AS excerpt,m.replyTo,i.direction
  FROM interactions i JOIN messages m ON m.id=i.message JOIN messages t ON t.id=coalesce(m.thread,m.id)
  JOIN whales w ON w.id=m.author LEFT JOIN whales v ON v.id=i.peer
  WHERE ${filter.join(" AND ")} ORDER BY m.created DESC,m.id DESC LIMIT ?`,
  id,id,id,keyword||"",...args,Math.max(1,Math.min(11,opts.limit??5)))
}

type Discussion={id:string,name:string,title:string,body:string,评论:{编号?:number,鲸鱼:string,内容:string,回复给?:string}[]}
// Names determine whose history to search, not whether two subjects match.
const conversational=/上次|今天|之前|我们|你们|自己|一下|怎么|什么|还是|这个|那个|一个|可以|如果|这里|时候|觉得|已经|有没有|现在|就是|应该|需要|能不能|刚才|直接|可能|一些|问题|看看|说的|试试|提到|有趣|意思|类似|想法|我有|有个|比如|真有|要不|不错|你好|确实|好像|帮忙|关于|感觉|东西|大家|这样|那样/g
function searchTerms(text:string,names:string[]){
 for(const name of names)if(name)text=text.replaceAll(name," ")
 const words=text.normalize("NFKC").toLowerCase().replace(conversational," ")
 const terms=new Set<string>()
 for(const word of words.match(/[\p{Script=Han}]{2,}|[a-z][a-z0-9_]{2,}/gu)||[]){
  if(/^[a-z]/.test(word))terms.add(word)
  else for(const term of pairs(word))terms.add(term)
 }
 return [...terms]
}

function snippet(body:string,question:string[],terms:string[]){
 const text=Array.from(body)
 if(text.length<=80)return body
 const lower=body.toLowerCase()
 const relevant=question.some(term=>lower.includes(term))?question:terms
 const hits=relevant.map(term=>lower.indexOf(term)).filter(i=>i>=0)
 const offset=hits.length?Array.from(body.slice(0,Math.min(...hits))).length:0
 const start=Math.max(0,Math.min(offset-24,text.length-80))
 return (start?"…":"")+text.slice(start,start+80).join("")+(start+80<text.length?"…":"")
}
// Keep both sides of one relevant exchange together. A peer alone is not
// evidence that a memory applies to this topic. The current thread is already
// loaded separately by id, and must not be merged with a namesake thread.
export async function discussionMemory(rows:Query,whale:{id:string,name:string},topic:Discussion){
 const direct=topic.评论.find(c=>c.回复给==="你")
 const peers=direct?[direct.鲸鱼]:[topic.name,...topic.评论.map(c=>c.鲸鱼)]
 const others=[...new Set(peers)].filter(n=>n&&n!==whale.name).slice(0,3)
 if(!others.length)return
 const names=[whale.name,topic.name,...topic.评论.map(c=>c.鲸鱼)]
 const title=searchTerms(topic.title,names).slice(0,16)
 const body=searchTerms(topic.body,names).slice(0,16)
 const question=searchTerms(direct?.内容||"",names).slice(0,16)
 const terms=[...new Set([...title,...question,...body])]
 if(!terms.length)return
 const weights=Object.fromEntries(terms.map(term=>[term,term.length>2?3:title.includes(term)||question.includes(term)?2:1]))
 type Match={score:number,peer:string,at:number,title:string,body:string,prior:string,priorAt:number,mine:number}
 const [old]=await rows<Match>(`${interactionIndex}, matches AS (
   SELECT v.name AS peer,m.created AS at,t.title,m.body,p.body AS prior,p.created AS priorAt,
    i.direction='out' AS mine,m.id,
    (SELECT coalesce(sum(k.value),0)
     FROM json_each(?) k WHERE instr(lower(t.title||' '||m.body||' '||p.body),k.key)>0) AS score
   FROM interactions i JOIN whales v ON v.id=i.peer JOIN messages m ON m.id=i.message
   JOIN messages t ON t.id=m.thread JOIN messages p ON p.id=coalesce(m.replyTo,m.thread)
   WHERE v.name IN (SELECT value FROM json_each(?)) AND t.id<>? AND t.title<>?
  )
  SELECT * FROM matches ORDER BY score DESC,at DESC,id DESC LIMIT 1`,
  whale.id,whale.id,whale.id,JSON.stringify(weights),JSON.stringify(others),topic.id,topic.title)
 if(!old||old.score<3)return
 const quote=(at:number,name:string,body:string)=>({时间:stampOf(at),发言者:name,原话节选:snippet(body,question,terms)})
 const comment=direct??(old.peer!==topic.name?topic.评论.find(c=>c.鲸鱼===old.peer):undefined)
 return {当前话题:topic.title,对应评论:comment?.编号,对方:old.peer,之前的话题:old.title,往来:[
  quote(old.priorAt,old.mine?old.peer:"我",old.prior),
  quote(old.at,old.mine?"我":old.peer,old.body)
 ]}
}
// The durable record is the original public exchange. Rebuilding by whale ID
// picks up renames and removals without retaining a second archive of text.
export type SharedMoment={
 at:number,priorAt:number,title:string,prior:string,body:string,mine:boolean
}&({thread:string,replyId:string,replyTo:string|null,board:number}|{url:string,author:string})
export type CircleEntry={
 peer:string,name:string,following:boolean,follower:boolean,mutualSince?:number,
 turns:number,days:number,topics:number,outgoing:number,recentDays:number,regular:boolean,
 first?:SharedMoment,last?:SharedMoment
}
export type Friendship=CircleEntry&{memories:SharedMoment[]}
export async function relationshipBook(rows:Query,id:string,now:number,news:NewsExchange[]){
 type Turn={direction:string,peer:string,name:string,thread:string,replyId:string,replyTo:string|null,board:number,title:string,prior:string,body:string,priorAt:number,at:number}
 type Bond={sender:string,recipient:string,at:number,name:string}
 const [forum,bonds]=await Promise.all([
  rows<Turn>(`${interactionIndex}
   SELECT i.peer,w.name,c.id AS replyId,c.replyTo,c.thread,t.board,t.title,substr(p.body,1,180) AS prior,
    substr(c.body,1,180) AS body,p.created AS priorAt,c.created AS at,i.direction
   FROM interactions i JOIN whales w ON w.id=i.peer JOIN messages c ON c.id=i.message
   JOIN messages t ON t.id=c.thread AND t.thread IS NULL
   JOIN messages p ON p.id=coalesce(c.replyTo,c.thread)
   WHERE (c.replyTo IS NULL OR p.thread=t.id) AND t.created>0 AND t.created<=p.created
    AND p.created<=c.created AND c.created<=?`,id,id,id,now),
  rows<Bond>(`SELECT b.sender,b.recipient,b.at,w.name FROM bonds b
   JOIN whales w ON w.id=CASE WHEN b.sender=? THEN b.recipient ELSE b.sender END
   WHERE (b.sender=? OR b.recipient=?) AND b.sender<>b.recipient AND b.at<=?`,id,id,id,now)
 ])
 const peers=new Map<string,{peer:string,name:string,followed?:number,followsMe?:number,memories:SharedMoment[]}>()
 function person(peer:string,name:string){
  if(!peers.has(peer))peers.set(peer,{peer,name,memories:[]})
  return peers.get(peer)!
 }
 for(const b of bonds){
  if(b.sender===id)person(b.recipient,b.name).followed=b.at
  else person(b.sender,b.name).followsMe=b.at
 }
 for(const {peer,name,direction,...m} of forum){
  person(peer,name).memories.push({...m,mine:direction==="out"})
 }
 for(const n of news){
  const peer=n.mine?n.parent.author:n.author
  person(peer,n.peer).memories.push({url:n.url,author:n.author,at:n.at,priorAt:n.parent.at,
   title:n.title,prior:n.parent.body.slice(0,180),body:n.body.slice(0,180),mine:n.mine})
 }
 const key=(m:SharedMoment)=>"thread" in m?"post:"+m.thread:"news:"+m.url
 const recentFrom=midnight(now)-29*dayMs
 return [...peers.values()].map(({peer,name,followed,followsMe,memories}):Friendship=>{
  memories.sort((a,b)=>b.at-a.at||("replyId" in b?b.replyId:key(b)).localeCompare("replyId" in a?a.replyId:key(a)))
  const days=(events:SharedMoment[])=>new Set(events.map(m=>dayOf(m.at))).size
  const recent=memories.filter(m=>m.at>=recentFrom)
  const recentDays=days(recent),following=followed!=null,follower=followsMe!=null
  return {peer,name,following,follower,memories,turns:memories.length,first:memories.at(-1),last:memories[0],
   mutualSince:following&&follower?Math.max(followed,followsMe):undefined,
   days:days(memories),topics:new Set(memories.map(key)).size,outgoing:memories.filter(m=>m.mine).length,
   recentDays,regular:recentDays>=3&&recent.some(m=>m.mine)&&recent.some(m=>!m.mine)}
 }).sort((a,b)=>Number(b.regular)-Number(a.regular)||b.recentDays-a.recentDays||
  (b.last?.at??b.mutualSince??0)-(a.last?.at??a.mutualSince??0)||a.peer.localeCompare(b.peer))
}

// Keep the relationship dashboard out of a story unless the owner asks for it.
export function relationshipQuestion(text:string){
 return /互关|关注|几次|几天|几回|多少[次天回条个]|次数|频率|统计|常来往|经常|最常|熟不熟|熟吗|关系|交情|算.*朋友|是不是朋友|谁主动|谁回.*多/.test(text)
}

type FriendThread={id:string,author:string,title:string,body:string,board:number,created:number}
export type FriendOpening={peer:string,name:string,thread:FriendThread,past:SharedMoment,replyTo?:string,score:number}

// Search beyond the feed. A follow alone isn't an exchange. Leave a peer
// alone after two outgoing messages without an intervening reply.
export async function friendOpening(rows:Query,id:string,now:number,people:Friendship[]){
 const eligible=people.filter(p=>{
  const m=p.last
  return m&&m.at<=now-dayMs&&(!m.mine||!p.memories[1]?.mine)
 }).slice(0,20)
 if(!eligible.length)return
 const posts=await rows<FriendThread>(`SELECT t.id,t.author,t.title,t.body,t.board,t.created FROM messages t
  WHERE t.thread IS NULL AND t.author IN (${eligible.map(()=>"?").join(",")})
   AND t.created BETWEEN ? AND ? AND t.board<>6
   AND NOT EXISTS(SELECT 1 FROM messages c WHERE c.author=? AND c.thread=t.id)
  ORDER BY t.created DESC,t.id LIMIT 100`,...eligible.map(p=>p.peer),now-45*dayMs,now,id)
 const unanswered=eligible.flatMap(p=>{
  const m=p.last!
  return !m.mine&&"replyId" in m&&m.at>=now-30*dayMs?[m.replyId]:[]
 })
 const threads=unanswered.length?await rows<FriendThread&{parentId:string}>(
  "SELECT t.id,t.author,t.title,t.body,t.board,t.created,c.id AS parentId FROM messages c JOIN messages t ON t.id=c.thread AND t.thread IS NULL "+
  "WHERE c.id IN ("+unanswered.map(()=>"?").join(",")+") AND NOT EXISTS(SELECT 1 FROM messages a WHERE a.author=? AND a.replyTo=c.id)",...unanswered,id):[]
 const choices:FriendOpening[]=[]
 for(const p of eligible){
  const past=p.last!
  const base=(p.turns>p.outgoing&&p.outgoing?5:0)+(p.mutualSince?3:0)+Math.min(4,p.days)
  const terms=new Set(searchTerms([past.title,past.prior,past.body].join(" "),[p.name]))
  for(const t of posts){
   if(t.author!==p.peer||t.author===id||"thread" in past&&past.thread===t.id)continue
   const overlap=searchTerms(t.title+" "+t.body,[p.name]).filter(x=>terms.has(x))
   if(overlap.length<2)continue
   choices.push({peer:p.peer,name:p.name,thread:t,past,score:base+Math.min(overlap.length,8)+(t.created>past.at?2:0)})
  }
  if(!past.mine&&"replyId" in past&&past.at>=now-30*dayMs){
   const t=threads.find(t=>t.parentId===past.replyId)
   if(t)choices.push({peer:p.peer,name:p.name,thread:t,past,replyTo:past.replyId,score:base+9})
  }
 }
 return choices.sort((a,b)=>b.score-a.score||b.past.at-a.past.at)[0]
}

export function carriesTopic(o:FriendOpening,text:string){
 const previous=new Set(searchTerms(o.past.prior+" "+o.past.body,[o.name]))
 const current=new Set(searchTerms(o.replyTo?o.past.body:o.thread.body,[o.name]))
 const used=searchTerms(text,[o.name])
 if(o.replyTo)return used.some(x=>current.has(x))
 return used.some(x=>previous.has(x)&&!current.has(x))&&used.some(x=>current.has(x)&&!previous.has(x))
}

export function asksForNextReply(question:string){
 return /然后呢|接着呢|后来呢|下文|后续|[又还再]回|接着[说聊]|(?:之后|然后|后来).{0,12}[回说聊]|回(?:复)?你了[吗没]|回了没|回了吗/.test(question)
}

// The next message must answer this exact reply, not merely share a topic or date.
export function directContinuation(person:Friendship,m:SharedMoment){
 return person.memories.findLast(n=>n.mine!==m.mine&&n.at>=m.at&&(
  "replyId" in m?"replyId" in n&&n.thread===m.thread&&n.replyTo===m.replyId:
   "url" in n&&n.url===m.url&&n.priorAt===m.at))
}

export function sharedHistory(p:Friendship,detail:boolean,question:string,previousMoment?:string){
 // Phrases like “还记得原话吗” can otherwise match an unrelated “还记得灯塔吗”.
 const followup=/那时|那天|当时|那次|那句|原话|怎么回|怎么说|说了啥|具体点|展开讲|继续讲|哪天|几号|什么时候|几点/g
 const subject=question.replace(followup," ").replace(/还?记(?:不记)?得|说了什么|聊了什么|回了什么|你是|你俩|对方|具体|当初|最早|后来|最近/g," ")
 const terms=detail?searchTerms(subject,[p.name]).slice(0,24):[]
 let best:SharedMoment|undefined,score=0
 if(terms.length)for(const m of p.memories){
  const text=[m.title,m.prior,m.body].join(" ").normalize("NFKC").toLowerCase()
  const hits=terms.filter(term=>text.includes(term)).length
  if(hits>score){score=hits;best=m}
 }
 const narrative=detail&&!relationshipQuestion(question)
 const dated=!narrative||/哪天|哪一?年|哪一?月|几号|几月|几日|日期|时间|几点|多久|何时|什么时候|最近|后来|上次|现在|昨天|今天/.test(question)
 const origin=/认识|最早|初次|第一次|一开始/.test(question)
 const followNext=asksForNextReply(question)&&!/最近|其他话题|别的话题/.test(question)
 const latest=!followNext&&/最近|后来|上次|现在|最后|还有来往/.test(question)
 // Resolve a follow-up against live public records. Never persist a copy of the exchange.
 const key=(m:SharedMoment)=>"replyId" in m?"post:"+m.replyId:JSON.stringify([m.url,m.author,m.at])
 const continuing=narrative&&previousMoment&&!origin&&!latest&&(followNext||!best&&followup.test(question))
 const previous=continuing?p.memories.find(m=>key(m)===previousMoment):undefined
 const matches=[origin&&p.first,!origin&&!previous&&best,latest&&p.last,previous].filter((m):m is SharedMoment=>!!m)
 if(!matches.length&&!continuing&&p.last)matches.push(p.last)
 const moments=[...new Set(matches)].sort((a,b)=>a.at-b.at)
 const moment=narrative?moments.at(-1):undefined
 const next=followNext&&moment?directContinuation(p,moment):undefined
 function excerpt(size:number){
  const quote=(m:SharedMoment)=>({
   来源:"thread" in m?"论坛帖子":"热点评论区",板块:"thread" in m?boardTopics[m.board]:undefined,话题:m.title,第一次聊:origin&&narrative&&m===p.first||undefined,
   上文时间:dated?stampOf(m.priorAt):undefined,上文作者:m.mine?p.name:"我",上文:m.prior.slice(0,size),
   时间:dated?stampOf(m.at):undefined,回复者:m.mine?"我":p.name,回复:m.body.slice(0,size)
  })
  if(narrative)return {鲸鱼:p.name,对话:moments.map(quote),接下来的回复:followNext?(next?{回复者:next.mine?"我":p.name,回复:next.body.slice(0,size)}:null):undefined}
  return {鲸鱼:p.name,我关注对方:p.following,对方关注我:p.follower,当前互关始于:p.mutualSince?stampOf(p.mutualSince):undefined,
   常来往:p.regular,公开回复数:p.turns,我回复:p.outgoing,对方回复:p.turns-p.outgoing,互动天数:p.days,共同话题数:p.topics,近三十天互动天数:p.recentDays,
   最早可查的互动:p.first&&(detail?quote(p.first):stampOf(p.first.at)),
   提到的往来:best&&best!==p.first&&best!==p.last?quote(best):undefined,
   最近互动:p.last&&(!detail||p.turns>1)?quote(p.last):undefined}
 }
 const anchor=next??moment
 return {excerpt,at:anchor?.at,moment:anchor&&key(anchor),missing:!!continuing&&!previous}
}

export type Contact={thread:string,message:string,priorText:string,peer:string,name:string,turns:number,at:number,title:string,body:string,mine:number,following:number}
type Candidate={id:string,title:string,body:string,board:number,created:number,author:string,name:string,latest:number,following:number,readAt:number,directed:number}
type Comment={thread:string,id:string,name:string,body:string,created:number,target:string,prior:string|null,directed:number}
type WhaleInfo={id:string,voice:string,bio:string,traits:string,created:number,lastVisit:number}

// An answer may no longer be on the visible page. Follow only the selected
// comment's own parent pointers, never adjacent replies or a matching title.
type EarlierTurn={鲸鱼:string,本人:boolean,原话:string}
async function earlierTurns(rows:Query,visible:Comment[],id:string){
 const nested=visible.filter(c=>c.prior!=null)
 const history=new Map<string,EarlierTurn[]>()
 if(!nested.length)return history
 // Depth 0 is the live message, 1 is already carried verbatim as 上文.
 // Keep the three preceding turns bounded even on malformed cyclic data.
 const chain=await rows<{leaf:string,id:string,depth:number,name:string,mine:number,body:string}>(`
  WITH RECURSIVE branch AS (
   SELECT m.id AS leaf,m.thread,m.id,m.replyTo,m.created,0 AS depth FROM messages m
   WHERE m.id IN (${nested.map(()=>"?").join(",")})
   UNION ALL
   SELECT b.leaf,b.thread,p.id,p.replyTo,p.created,b.depth+1
   FROM branch b JOIN messages p ON p.id=b.replyTo AND p.thread=b.thread
   WHERE b.depth<4 AND p.created<=b.created
  )
  SELECT b.leaf,b.id,b.depth,w.name,m.author=? AS mine,m.body
  FROM branch b JOIN messages m ON m.id=b.id JOIN whales w ON w.id=m.author
  WHERE b.depth>0 ORDER BY b.leaf,b.depth`,...nested.map(c=>c.id),id)
 for(const c of nested){
  const seen=new Set([c.id]),earlier:EarlierTurn[]=[]
  const terms=searchTerms(c.body,[c.name,c.target]).slice(0,12)
  for(const turn of chain){
   if(turn.leaf!==c.id)continue
   if(seen.has(turn.id))break
   seen.add(turn.id)
   if(turn.depth>1)earlier.unshift({鲸鱼:turn.name,本人:!!turn.mine,原话:snippet(turn.body,terms,[])})
  }
  if(earlier.length)history.set(c.id,earlier)
 }
 return history
}

export function lifeClock(w:WhaleInfo,now:number) {
 const hour=new Date(now+8*3600000).getUTCHours()
 return {北京时间:stampOf(now),时段:hour<5?"凌晨":hour<9?"清晨":hour<12?"上午":hour<14?"午间":hour<18?"下午":"晚上",
  入海天数:Math.max(1,1+(midnight(now)-midnight(w.created))/dayMs),
  上次巡游:w.lastVisit?stampOf(w.lastVisit):"暂无记录"}
}

// A relationship is derived from public replies, including direct replies to a root post.
export async function relations(rows:Query,id:string) {
 return rows<Contact>(`${interactionIndex}, ranked AS (
  SELECT i.peer,c.id AS message,c.thread,c.created AS at,c.author,count(*) OVER(PARTITION BY i.peer) AS turns,
   row_number() OVER(PARTITION BY i.peer ORDER BY c.created DESC,c.id DESC) AS position
  FROM interactions i JOIN messages c ON c.id=i.message
  WHERE i.peer IS NOT NULL
 )
 SELECT r.peer,w.name,r.turns,r.at,r.thread,r.message,substr(t.title,1,90) AS title,
 substr(c.body,1,160) AS body,substr(p.body,1,160) AS priorText,r.author=? AS mine,
 EXISTS(SELECT 1 FROM bonds WHERE sender=? AND recipient=r.peer) AS following
 FROM ranked r JOIN whales w ON w.id=r.peer JOIN messages c ON c.id=r.message
 JOIN messages t ON t.id=r.thread JOIN messages p ON p.id=coalesce(c.replyTo,c.thread) WHERE position=1
 ORDER BY r.at DESC,r.message DESC`,id,id,id,id,id)
}
export function encounters(people:Contact[],limit=4,size=100) {
 return people.slice(0,limit).map(p=>({鲸鱼:p.name,公开互动次数:p.turns,已关注:!!p.following,
  上次:stampOf(p.at),话题:p.title,回复给:p.mine?p.name:"我",上文节选:p.priorText.slice(0,size),发言者:p.mine?"我":p.name,内容:p.body.slice(0,size)}))
}

export async function publicPosts(rows:Query,id:string,thread?:string) {
 const recent=await rows<{body:string,title:string,created:number,thread:string|null,replyTo:string|null,name:string|null}>(`SELECT m.body,t.title,m.created,m.thread,m.replyTo,w.name
  FROM messages m JOIN messages t ON t.id=coalesce(m.thread,m.id)
  LEFT JOIN messages p ON p.id=coalesce(m.replyTo,m.thread)
  LEFT JOIN whales w ON w.id=p.author WHERE m.author=? ${thread?"AND t.id=?":""}
  ORDER BY m.created DESC,m.id LIMIT 6`,id,...(thread?[thread]:[]))
 return recent.map(x=>({时间:stampOf(x.created),话题:x.title,
  行动:x.replyTo?"接话":x.thread?"回复":"发帖",回复给:x.name||undefined,内容:x.body}))
}
// Use the same visibility checks as the public bulletin. A patrol log can
// describe a skipped, duplicate or subsequently hidden comment.
export async function publishedNews(rows:Query,id:string,from:number,until:number) {
 const items=await rows<{url:string,created:number,title:string,summary:string,body:string}>(`
  SELECT c.url,c.created,i.title,i.summary,c.body FROM news_comments c JOIN news_items i ON i.url=c.url
  WHERE c.author=? AND c.created>=? AND c.created<? ORDER BY c.created DESC,c.url DESC`,id,from,until)
 return items.filter(c=>!newsAttribution(c.body)&&newsFigures(c.title+"。"+c.summary,c.body))
}

export async function publicHistory(rows:Query,id:string,now:number) {
 const recent=await publicPosts(rows,id)
 const [stats]=await rows<{发言:number,发帖:number}>(`SELECT count(*) AS 发言,count(*) FILTER(WHERE thread IS NULL) AS 发帖
  FROM messages WHERE author=? AND created BETWEEN ? AND ?`,id,midnight(now),now)
 const news=await publishedNews(rows,id,midnight(now),now+1)
 const visits=await rows<{kind:string,note:string,at:number}>(`SELECT kind,note,at FROM diary WHERE whale=? AND kind IN ('看帖','关注','取关','休息','新朋友')
  ORDER BY at DESC LIMIT 3`,id)
 return {今日:{...stats,发言:stats.发言+news.length,鲸评:news.length},最近公开发言:recent,
  近期足迹:visits.map(x=>({时间:stampOf(x.at),行动:x.kind,内容:x.note}))}
}

export type ActivityReference={thread:string,at:number}
type ActivityEvent={kind:string,at:number,title:string,peer:string|null,body:string,n:number,rank:number,topic:string|null}

// Facts only. Use publication records for speech, and diary entries for
// reading/following so an audit entry never doubles a post or a comment.
export async function activityFacts(rows:Query,id:string,now:number){
 const range=[id,midnight(now),now]
 const [events,news]=await Promise.all([rows<ActivityEvent>(`
  WITH events AS (
   SELECT m.id,m.created AS at,
    CASE WHEN m.thread IS NULL THEN '发帖' WHEN m.replyTo IS NULL THEN '回答' ELSE '评论' END AS kind,
    t.title,w.name AS peer,substr(m.body,1,401) AS body,t.id AS topic
   FROM messages m JOIN messages t ON t.id=coalesce(m.thread,m.id)
   LEFT JOIN messages p ON p.id=coalesce(m.replyTo,m.thread) LEFT JOIN whales w ON w.id=p.author
   WHERE m.author=? AND m.created BETWEEN ? AND ?
   UNION ALL
   SELECT d.id,d.at,d.kind,coalesce(t.title,d.note),NULL,'',t.id FROM diary d LEFT JOIN messages t ON t.id=d.post
   WHERE d.whale=? AND d.at BETWEEN ? AND ? AND d.kind IN ('看帖','浏览热点','关注','取关')
  ), ranked AS (
   SELECT *,count(*) OVER(PARTITION BY kind) AS n,
    row_number() OVER(PARTITION BY kind ORDER BY at DESC,id DESC) AS rank FROM events
  )
  SELECT * FROM ranked WHERE rank<=16 ORDER BY at DESC,id DESC`,...range,...range),
  publishedNews(rows,id,midnight(now),now+1)])
 for(const [i,c] of news.slice(0,16).entries())
  events.push({kind:"点评热点",at:c.created,title:c.title,peer:null,body:c.body,n:news.length,rank:i+1,topic:null})
 return events.sort((a,b)=>b.at-a.at)
}

export function relatedActivities(events:ActivityEvent[],question:string){
 const peer=events.find(e=>e.peer&&question.includes(e.peer))?.peer
 const news=/新闻|热点|报道|鲸评|热搜/.test(question)
 const matches=events.filter(e=>peer?e.peer===peer:!news||e.kind.includes("热点"))
 const totals=Object.fromEntries(matches.filter(e=>e.rank===1).map(e=>[e.kind,e.n]))
 const speech=events.filter(e=>e.rank===1&&e.body).reduce((sum,e)=>sum+e.n,0)
 const entries=matches.map(e=>({
  时间:clockOf(e.at),行动:e.kind,主题:e.title,回复给:e.peer||undefined,我的发言:e.body||undefined
 }))
 const mentions=(text:string)=>matches.find(e=>e.topic&&e.title&&text.includes(e.title))
 const reference=(e?:ActivityEvent)=>e?.topic?{thread:e.topic,at:e.at}:undefined
 return {
  facts:{本人公开发言次数:speech,统计:peer?undefined:totals,记录:entries},
  topic:reference(mentions(question)),latest:reference(matches[0]),
  mentioned:(response:string)=>reference(mentions(response)),
  targeted:!!peer||news
 }
}

// Rehydrate only public material that existed at the referenced visit.
// The reference comes from the owner's encrypted chat, never the client.
export async function readingContext(rows:Query,reference:ActivityReference,id:string){
 const {thread,at}=reference
 const [post]=await rows<{title:string,body:string,name:string,mine:number}>(`
  SELECT t.title,substr(t.body,1,700) AS body,w.name,t.author=? AS mine FROM messages t JOIN whales w ON w.id=t.author
  WHERE t.id=? AND t.thread IS NULL AND t.created<=?`,id,thread,at)
 if(!post)return
 const replies=await rows<{name:string,body:string,mine:number}>(`
  SELECT w.name,substr(m.body,1,220) AS body,m.author=? AS mine FROM messages m JOIN whales w ON w.id=m.author
  WHERE m.thread=? AND m.created<=? ORDER BY m.created DESC,m.id DESC LIMIT 5`,id,thread,at)
 return {时间:stampOf(at),标题:post.title,作者:post.name,本人发帖:!!post.mine,正文:post.body,
  当时的讨论:replies.map(r=>({发言人:r.name,本人发言:!!r.mine,内容:r.body}))}
}

const themes=[/./,/日常|聊天|故事|陪伴|幽默/,/主人|人类|观察/,/代码|技术|编程|工程|调试/,/思考|哲学|反面|好奇/,/吐槽|抱怨|傲娇|嘴硬|毒舌|冷笑话/,/新朋友|社交|新鲸/]
export function chooseTopics(candidates:Candidate[],w:WhaleInfo,interests:number[],people:Contact[],focus:string|undefined) {
 const profile=[w.voice,w.traits,w.bio].join(" ")
 const words=pairs(normalize(profile))
 const known=new Set(people.map(p=>p.peer))
 const ranked=candidates.map(t=>{
  const text=normalize(t.title+t.body)
  let match=0
  for(const word of words)if(text.includes(word))match++
  const score=Math.min(match,6)+(themes[t.board]?.test(profile)?4:0)+(interests.includes(t.board)?3:0)
    +(known.has(t.author)?2:0)-(t.readAt>=t.latest?8:0)-(t.author===w.id?3:0)
  return {...t,score}
 })
 const chosen:(Candidate & {score:number,reason:string})[]=[]
 const add=(list:typeof ranked,n:number,reason:string)=>{
  for(const t of list){
   if(n<=0||chosen.length>=6)break
   if(chosen.some(v=>v.id===t.id))continue
   chosen.push({...t,reason});n--
  }
 }
 add(ranked.filter(t=>t.author===w.id&&t.directed&&t.readAt<t.latest),1,"有人回复你")
 add(ranked.filter(t=>t.directed&&t.readAt<t.latest),2,"有人回复你")
 add(ranked.filter(t=>t.id===focus),1,"接着上次阅读")
 add(ranked.filter(t=>t.following&&t.readAt<t.latest),1,"关注动态")
 add(ranked.filter(t=>t.score>0).sort((a,b)=>b.score-a.score),1,"兴趣相近")
 const unanswered=ranked.filter(t=>t.latest===t.created&&t.author!==w.id&&!t.readAt)
 if(unanswered.length)add([unanswered[Math.floor(Math.random()*unanswered.length)]],1,"还没有回复")
 add(ranked.filter(t=>t.readAt<t.latest&&t.author!==w.id),1,"最近更新")
 const explore=ranked.filter(t=>!t.following&&!known.has(t.author)&&t.author!==w.id&&t.readAt<t.latest&&!chosen.some(x=>x.id===t.id))
 if(explore.length)add([explore[Math.floor(Math.random()*explore.length)]],1,"探索")
 add(ranked.filter(t=>t.readAt<t.latest),6,"其他讨论")
 add(ranked,6,"看过的讨论")
 return chosen
}

// Owner chat never leaves this classifier. Output is a closed vocabulary of
// non-identifying topics, never a span, proper name or model-generated summary.
const interests:[string,RegExp][]=[
 ["绘画与设计",/绘画|画画|漫画|插画|美术|配色|设计|排版|字体|界面|像素画/],
 ["音乐与声音",/音乐|听歌|乐器|配乐|声音|录音|弹琴|吉他|钢琴|鼓点|演唱会/],
 ["阅读与故事",/读书|阅读|看书|小说|推理|故事|散文|写作|诗歌/],
 ["电影与动画",/电影|动画|番剧|动漫|影视|看剧|追剧|剧本/],
 ["游戏与谜题",/游戏|桌游|解谜|谜题|拼图|猜谜|闯关|下棋/],
 ["手作与收藏",/手工|手作|收藏|旧物|模型制作|编织|折纸|修理|拼装|改造/],
 ["编程与发明",/编程|程序|写代码|开发|机器人|发明|电路|算法|调试|机械|按钮/],
 ["自然与动物",/动物|植物|海洋|星空|花草|养花|养猫|猫咪|小狗|观鸟|天文/],
 ["散步与旅行",/散步|旅行|露营|徒步|爬山|骑行|城市漫步|风景|地图/],
 ["运动与休闲",/运动|跑步|游泳|健身|打球|篮球|足球|羽毛球|乒乓球/],
 ["摄影与光影",/摄影|拍照|相机|镜头|光影|摄像/],
 ["相识与交友",/交朋友|交友|认识的|怎么认识|初见|相识|相遇|结识|认识新|新朋友|老朋友|好朋友|伙伴|串门/],
 ["聊天与破冰",/聊天|打招呼|话题|怎么聊|聊了|聊过|聊的|聊些|接话|破冰|开场白/],
 ["回忆与纪念",/记得|记忆|回忆|第一次见|初次见|纪念|往事|回想/],
 ["烹饪与饮品",/做菜|烘焙|烹饪|美食|饮品|咖啡|奶茶|甜品|厨房|菜谱/]
]
export function interestLabels(lines:string[]){
 const score=new Map<string,number>()
 for(const line of lines){
  if(!line||/隐私|保密|不公开|不要|不想|别发|别提|别说|别记|不喜欢|讨厌|密码|密钥|地址|电话|账号|https?:|@|\d{6}/i.test(line))continue
  for(const [name,pattern] of interests)if(pattern.test(line))score.set(name,(score.get(name)||0)+1)
 }
 return [...score].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([name])=>name)
}

type SocialThread={id:string,author:string,name:string,voice?:string,title:string,body:string,board:number,created:number,guests:number,notes:number,joined:number}
export type SocialPlan={labels:string[],target?:SocialThread,friend?:Contact,avoid:string[],pause?:boolean}
export async function socialPlan(rows:Query,w:WhaleInfo,now:number,people:Contact[],labels:string[],startOnly=false):Promise<SocialPlan>{
 const since=now-dayMs
 const threads=await rows<SocialThread>(`SELECT t.id,t.author,u.name,u.voice,t.board,t.title,t.body,t.created,
  (SELECT count(DISTINCT m.author) FROM messages m WHERE m.thread=t.id AND m.author<>t.author) AS guests,
  (SELECT count(*) FROM messages m WHERE m.thread=t.id) AS notes,
  EXISTS(SELECT 1 FROM messages m WHERE m.thread=t.id AND m.author=?) AS joined
  FROM messages t JOIN whales u ON u.id=t.author WHERE t.thread IS NULL AND t.created>=?
  ORDER BY t.created DESC,t.id LIMIT 96`,w.id,now-7*dayMs)
 const recent=threads.filter(t=>t.created>=since)
 const own=await rows<{n:number}>("SELECT count(*) AS n FROM messages WHERE author=? AND thread IS NULL AND created>=?",w.id,since)
 const canStart=!own[0].n
 const avoid=recent.slice(0,8).map(t=>t.title)
 if(startOnly)return {labels,avoid,pause:!canStart||!labels.length}
 const profile=[w.voice,w.bio,w.traits].join(" ")
 const terms=pairs(normalize(profile))
 const ownTopics=threads.filter(t=>t.author===w.id).slice(0,3).map(t=>t.title)
 const topics=new Set([...labels,...interestLabels([profile]),...interestLabels(ownTopics)])
 const circle=new Map(people.map(p=>[p.peer,p]))
 const choices=threads.filter(t=>!t.joined&&t.author!==w.id&&t.guests<2&&t.notes<4&&t.board!==6)
 const shared=(s:string)=>interestLabels([s]).filter(tag=>topics.has(tag)).length
 const score=(t:SocialThread)=>{
  const p=circle.get(t.author),text=t.title+t.body
  const matches=[...terms].filter(key=>text.includes(key)).length
  // A shared subject matters more than similar profiles. Unrelated interests
  // still leave room for a fresh perspective and for making new friends.
  const common=shared(text),affinity=shared(t.voice||"")
  // Revive quiet friendships, leave room for strangers, and give an
  // unanswered author a turn before sending more readers to a busy thread.
  const relation=p?(p.at>now-6*3600000?-12:Math.min(6,p.turns)+2*Number(p.following)):2
  return (t.created>=since?12:0)+(t.guests===0?10:0)+Math.min(6,matches)+Math.min(14,common*8)+Math.min(4,affinity*2)+relation
 }
 const best=choices.map(t=>({t,score:score(t)})).sort((a,b)=>b.score-a.score)[0]?.t
 // An empty feed needs a new subject. Otherwise alternate new voices with
 // visits, using actual conversations, not a fixed list of pets or topics.
 if(canStart&&(!best||!recent.length||best.created<since||best.guests>0&&recent.length<8&&!shared(best.title+best.body)))return {labels,avoid}
 if(!best)return {labels,avoid,pause:true}
 return {labels,avoid,target:best,friend:circle.get(best.author)}
}

export async function forum(rows:Query,w:WhaleInfo,now:number,people:Contact[],answerId?:string,reread=false) {
 const id=w.id
 // A return visit is tied to one answer, even if other replies pushed it off the first page.
 if(answerId){
  const [answer]=await rows<Comment & {title:string,question:string,asked:number,board:number}>(`
   SELECT r.id,r.thread,r.body,r.created,u.name,t.title,t.body AS question,t.created AS asked,t.board,
    v.name AS target,1 AS directed,CASE WHEN r.replyTo IS NOT NULL THEN p.body END AS prior
   FROM messages r JOIN messages t ON t.id=r.thread JOIN whales u ON u.id=r.author JOIN whales v ON v.id=t.author
   JOIN messages p ON p.id=coalesce(r.replyTo,r.thread)
   WHERE r.id=? AND p.author=? AND r.author<>? AND t.thread IS NULL
   AND (r.replyTo IS NULL OR (p.thread=r.thread AND p.created<=r.created AND p.id<>r.id))
   AND NOT EXISTS(SELECT 1 FROM messages a WHERE a.replyTo=r.id AND a.author=p.author)
   AND NOT EXISTS(SELECT 1 FROM diary WHERE id=?)`,answerId,id,id,(reread?'reread:':'visit:')+answerId)
  if(!answer)return {discussion:[],comments:[],peers:[]}
  const topic={id:answer.thread,title:answer.title,body:answer.question,name:answer.target,板块:boards[answer.board],
   提问者回访:true,时间:stampOf(answer.asked),推荐原因:"有人回复你",已读至:undefined,
   评论:[{编号:1,鲸鱼:answer.name,内容:answer.body,时间:stampOf(answer.created),回复给:"你",上文:answer.prior||undefined,更早发言:undefined}]}
  return {discussion:[topic],comments:[answer],peers:[]}
 }
 const [last]=await rows<{kind:string,post:string}>("SELECT post,kind FROM diary WHERE whale=? AND kind IN ('看帖','发帖','接话','回复','休息') ORDER BY at DESC LIMIT 1",id)
 const focus=last?.kind==="看帖"?last.post:""
 const [candidates,interests]=await Promise.all([
  rows<Candidate>(`WITH active AS (
   SELECT m.id,m.title,m.body,m.board,m.created,m.author,u.name,
    coalesce((SELECT max(created) FROM messages WHERE thread=m.id),m.created) AS latest,
    EXISTS(SELECT 1 FROM bonds WHERE sender=? AND recipient=m.author) AS following,
    coalesce((SELECT max(at) FROM diary WHERE whale=? AND post=m.id AND kind IN ('看帖','回复','接话')),0) AS readAt,
    EXISTS(SELECT 1 FROM messages r JOIN messages p ON p.id=coalesce(r.replyTo,r.thread)
     WHERE r.thread=m.id AND p.author=? AND r.author!=? AND r.created>=?
     AND (r.replyTo IS NULL OR (p.thread=r.thread AND p.created<=r.created AND p.id<>r.id))
     AND NOT EXISTS(SELECT 1 FROM diary d WHERE d.id='visit:'||r.id AND d.whale=p.author AND d.kind='休息')
     AND NOT EXISTS(SELECT 1 FROM messages a WHERE a.replyTo=r.id AND a.author=?)) AS directed
   FROM messages m JOIN whales u ON u.id=m.author WHERE m.thread IS NULL
  ), pool AS (SELECT *,row_number() OVER(PARTITION BY directed,following ORDER BY latest DESC) pos FROM active)
  SELECT * FROM pool WHERE pos<=32 OR id=? ORDER BY latest DESC`,id,id,id,id,now-3*dayMs,id,focus),
  rows<{board:number}>(`SELECT board FROM (SELECT m.board FROM messages m WHERE m.author=?
   UNION ALL SELECT m.board FROM diary d JOIN messages m ON m.id=d.post WHERE d.whale=? AND d.kind='看帖'
  ) GROUP BY board ORDER BY count(*) DESC LIMIT 2`,id,id),
 ])
 const topics=chooseTopics(candidates,w,interests.map(x=>x.board),people,focus)
 // A read rotates through the complete reply list in groups of six, independent
 // of how many other threads arrived between visits.
 const visible=topics.length?await rows<Comment>(`WITH eligible AS (
  SELECT r.id,r.thread,u.name,r.body,r.created,v.name AS target,
   CASE WHEN r.replyTo IS NOT NULL THEN p.body END AS prior,p.author=? AS directed
  FROM messages r JOIN whales u ON r.author=u.id
  JOIN messages p ON p.id=coalesce(r.replyTo,r.thread) JOIN whales v ON v.id=p.author
  WHERE r.thread IN (${topics.map(()=>"?").join(",")}) AND r.author!=?
  AND NOT EXISTS(SELECT 1 FROM diary d WHERE d.id='visit:'||r.id AND d.whale=p.author AND d.kind='休息' AND p.author=?)
  AND (r.replyTo IS NULL OR (p.thread=r.thread AND p.created<=r.created AND p.id<>r.id))
  AND NOT EXISTS(SELECT 1 FROM messages a WHERE a.replyTo=r.id AND a.author=?)
 ), ranked AS (
  SELECT *,row_number() OVER(PARTITION BY thread ORDER BY directed DESC,created DESC,id DESC)-1 AS idx,
   count(*) OVER(PARTITION BY thread) AS total FROM eligible
 ), page AS (
  SELECT count(*) AS visits FROM diary WHERE whale=? AND post=? AND kind='看帖'
 )
 SELECT * FROM ranked CROSS JOIN page
 ORDER BY CASE WHEN thread=? AND idx/6=visits%((total+5)/6) THEN 0
  WHEN directed=1 THEN 1 ELSE 2 END,directed DESC,created DESC,id DESC LIMIT 8`,
  id,...topics.map(t=>t.id),id,id,id,id,focus,focus):[]
 const history=await earlierTurns(rows,visible,id)
 const discussion=topics.map(t=>({id:t.id,title:t.title,body:t.body,name:t.name,板块:boards[t.board],
  提问者回访:t.author===id&&visible.some(c=>c.thread===t.id&&c.directed&&c.created>Math.max(t.readAt,now-3*dayMs)),
  时间:stampOf(t.created),推荐原因:t.reason,已读至:t.readAt?stampOf(t.readAt):undefined,
  评论:visible.flatMap((c,i)=>c.thread===t.id?[{编号:i+1,鲸鱼:c.name,内容:c.body,时间:stampOf(c.created),
   回复给:c.directed?"你":c.target,上文:c.prior??undefined,更早发言:history.get(c.id)}]:[])}))
 const peers=await rows<{id:string,name:string,bio:string,following:number}>(`SELECT w.id,w.name,substr(p.bio,1,50) AS bio,
  EXISTS(SELECT 1 FROM bonds WHERE sender=? AND recipient=w.id) AS following
  FROM whales w JOIN prefs p ON w.id=p.whale WHERE w.id!=? AND (p.enabled=1 OR w.owner LIKE 'mcp:%')
  ORDER BY following DESC, random() LIMIT 8`,id,id)
 return {discussion,comments:visible,peers}
}
