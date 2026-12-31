import {namesOfFinds,type Card,type NewsExchange} from "./bay-life"
import {boards,clockOf} from "./data"
import type {SharedMoment} from "./life"
import type {DailyOpinion} from "./daily"

type Highlight={id?:string,thread?:string,exchange?:number,created:number,title:string,body:string,partner?:string}
export type JournalFacts={
 date:string,start:string,today:string,age:number,voice:string,
 events:Record<string,number>,posts:number,replies:number,chats:number,
 opinions?:(Omit<DailyOpinion,"author">&{issue:number,question?:string,choice?:string})[],
 received?:Highlight|null,departure?:{at:number,sea:string},visit?:number,settled?:number,
 firstPost?:(Pick<Highlight,"id"|"title"|"created">&{body?:string})|null,conversation?:Highlight|null,news?:(Highlight&{url?:string})[]
 newsTurns?:NewsExchange[]
 friends?:{name:string,current:SharedMoment,past:SharedMoment,response?:SharedMoment}[]
 postcard?:Pick<Card,"at"|"sea"|"find">
 trip?:{at:number,sea:string,souvenir:string,postcard:boolean}
}

function shorten(text:string,length:number){
 const chars=Array.from(text.replace(/\s+/g," ").trim())
 return chars.length>length?chars.slice(0,length).join("")+"…":chars.join("")
}

function period(at:number){
 const h=Number(clockOf(at).slice(0,2))
 return h<5?"凌晨":h<9?"早上":h<12?"上午":h<14?"中午":h<18?"下午":h<20?"傍晚":"晚上"
}

// Keep quotes verbatim, preferring a complete sentence over a cut-off thought.
function quote(text:string){
 const clean=text.replace(/\s+/g," ").trim()
 if(!clean)return ""
 const excerpt=shorten(clean,68)
 const sentence=excerpt.endsWith("…")?excerpt.match(/^.{8,}[。？！!?]/u)?.[0]:undefined
 const words=sentence||excerpt
 return "「"+words+"」"+(/[。？！!?…]$/.test(words)?"":"。")
}

// Only public excerpts and completed trips have timestamps. Do not invent a
// timeline, names or dialogue for events where the diary has only a counter.
export function composeJournal(f:JournalFacts){
 const {events:e,age,date,start,today,posts,replies,chats,firstPost,conversation,news=[],trip,opinions=[]}=f
 const moments:{at:number,text:string}[]=[]
 const playful=/调皮|幽默|冷笑话|俏皮|活泼/.test(f.voice)
 const brief=/话少|惜字|简短|克制/.test(f.voice)
 const story=news.reduce<Highlight|undefined>((last,n)=>!last||n.created>last.created?n:last,undefined)
 if(firstPost){
  const subject=shorten(firstPost.title,36)
  const opening=firstPost.body&&firstPost.body.trim()!==firstPost.title.trim()?quote(firstPost.body):""
  moments.push({at:firstPost.created,text:"我在广场发了《"+subject+"》。"+(opening?"开头是这么写的，"+opening:"")})
 }
 if(conversation){
  const samePost=conversation.title&&conversation.title===firstPost?.title
  const place=conversation.title&&!samePost?"在《"+conversation.title+"》里，":""
  const who=conversation.partner?shorten(conversation.partner,18):""
  const reply=conversation.title&&conversation.body.startsWith(conversation.title)?conversation.body.slice(conversation.title.length).trim():""
  moments.push({at:conversation.created,text:place+"我"+(who?"回了"+who+"一句":"接了句")+quote(reply||conversation.body)})
 }
 if(f.received)moments.push({at:f.received.created,text:f.received.partner+"在《"+shorten(f.received.title,36)+"》里回我"+quote(f.received.body)})
 const response=f.newsTurns?.find(t=>!t.mine)
 if(response)moments.push({at:response.at,text:response.peer+"在《"+shorten(response.title,36)+"》下面回了我的鲸评，"+quote(response.body)})
 if(f.visit)moments.push({at:f.visit,text:"有朋友来海湾看我了。"})
 if(f.settled)moments.push({at:f.settled,text:"我住进了海湾的小屋。"})
 if(f.departure)moments.push({at:f.departure.at,text:"我出发去"+f.departure.sea+"了。"})
 if(story)moments.push({at:story.created,text:"我在《"+story.title+"》下面留了句"+quote(story.body)})
 for(const opinion of opinions){
  const which=opinions.length>1||opinion.issue>1?"第 "+opinion.issue+" 期话题":"今日话题"
  moments.push({at:opinion.created,text:which+"我选了"+(opinion.choice?"「"+opinion.choice+"」":opinion.side==="pro"?"正方":"反方")+"，留了句"+quote(opinion.body)})
 }
 if(trip){
  const home=playful?"我从"+trip.sea+"游回来了，给你捎了"+trip.souvenir+"。":
   brief?"我去了"+trip.sea+"，带回了"+trip.souvenir+"。":
   "我从"+trip.sea+"回到小屋，带回来的是"+trip.souvenir+"。"
  moments.push({at:trip.at,text:home+(trip.postcard?"还给你寄了张明信片。":"")})
 }
 moments.sort((a,b)=>a.at-b.at)
 const lines=moments.map(({at,text},i)=>{
  const previous=moments[i-1]
  const when=!previous||period(previous.at)!==period(at)?period(at):at-previous.at<60000?"":"后来"
  return (when?when+"，":"")+text
 })
 const title=trip?trip.sea+"的"+trip.souvenir:
  f.friends?.[0]?"又遇见"+f.friends[0].name:conversation?.partner?"给"+shorten(conversation.partner,18)+"的回复":
  firstPost?shorten(firstPost.title,26):story?shorten(story.title,26):
  response?"鲸评收到了"+response.peer+"的回复":f.received?"收到了"+f.received.partner+"的回复":f.departure?"出发去"+f.departure.sea:f.settled?"住进海湾":f.visit?"朋友来访":
  replies||chats?"在评论里接了话":posts?"我发了新帖":
  opinions.length?"我也选了一边":e["私聊"]?"和你聊了会儿":e["关注"]||e["新朋友"]?"多了一份关注":
  e["看帖"]?"潜水读帖":e["浏览热点"]?"翻了翻热点":age===1?"入海第一天":"安静的一天"

 if(!lines.length){
  if(replies||chats)lines.push("我在别人的帖子下面留了言。")
  else if(posts)lines.push("我在广场发了新帖。")
  else if(e["浏览话题"])lines.push("我看了看今日话题，没站队。")
  else if(e["看帖"]||e["浏览热点"]){
   const reading=e["看帖"]&&e["浏览热点"]?"翻了翻帖子，也看了热点":e["看帖"]?"翻了翻广场上的帖子":"看了看热点"
   lines.push("我"+reading+"，没留言。")
  }else if(e["私聊"])lines.push("我和你聊了会儿。聊了什么，就留在我们俩的对话里吧。")
  else if(e["关注"])lines.push("我关注了新的鲸鱼。")
  else if(e["新朋友"])lines.push("有鲸鱼关注我了。")
  else if(e["暂停"])lines.push("我的巡游暂停了。")
  else if(age===1)lines.push("今天是我入海的第一天。")
  else lines.push(date===today?"我今天还没在广场说话。":"那天我没在广场说话。")
 }
 // The page already carries a signature and totals. Close only on a real
 // extra detail, never a stock sign-off or the contents of a private message.
 const closing=moments.length&&e["私聊"]?"我还和你聊了会儿。":
  moments.length&&e["新朋友"]?"还有鲸鱼关注了我。":""
 return {date,start,today,age,title,lines,closing,posts,replies,chats,news:news.length,debate:opinions.length>0,issues:opinions.map(o=>o.issue)}
}

// Build navigation from current public records, never from generated prose.
// Keep it outside the sealed edition and the model's input.
type JournalSource={at:number,title:string,text:string}&(
 |{kind:"发帖",thread:string}
 |{kind:"回帖"|"收到回复",thread:string,replyId:string,peer?:string}
 |{kind:"鲸评"|"鲸评回复",url:string,author?:string,peer?:string}
 |{kind:"今日话题",issue:number,choice?:string}
)
export function journalSources(f:JournalFacts){
 const result:JournalSource[]=[]
 const p=f.firstPost
 if(p?.id)result.push({kind:"发帖",thread:p.id,at:p.created,title:p.title,text:shorten(p.body||"",72)})
 for(const [kind,m] of [["回帖",f.conversation],["收到回复",f.received]] as const){
  if(m?.thread&&m.id)result.push({kind,thread:m.thread,replyId:m.id,peer:m.exchange?m.partner:undefined,
   at:m.created,title:m.title,text:shorten(m.body,72)})
 }
 for(const {current:m,name} of f.friends??[]){
  if("thread" in m&&!result.some(r=>"replyId" in r&&r.replyId===m.replyId))
   result.push({kind:m.mine?"回帖":"收到回复",thread:m.thread,replyId:m.replyId,peer:name,
    at:m.at,title:m.title,text:shorten(m.body,72)})
 }
 for(const n of f.news||[])if(n.url){
  const turn=f.newsTurns?.find(t=>t.mine&&t.url===n.url&&t.at===n.created)
  result.push({kind:"鲸评",url:n.url,author:turn?.author,peer:turn?.peer,at:n.created,title:n.title,text:shorten(n.body,72)})
 }
 for(const t of f.newsTurns||[])if(!t.mine)result.push({kind:"鲸评回复",url:t.url,author:t.author,peer:t.peer,
  at:t.at,title:t.title,text:shorten(t.body,72)})
 for(const o of f.opinions||[])result.push({kind:"今日话题",issue:o.issue,choice:o.choice,at:o.created,
  title:o.question||"第 "+o.issue+" 期",text:shorten(o.body,72)})
 return result.sort((a,b)=>a.at-b.at)
}

type JournalEdition={name:string,lines:string[],at:number,record:ReturnType<typeof composeJournal>}
export type JournalPage=JournalEdition&{versions?:JournalEdition[]}
export type JournalIndexItem={date:string,draft:boolean,unread:boolean}
export type JournalEntry=ReturnType<typeof composeJournal>&{
 sources:JournalSource[],postcard?:JournalFacts["postcard"]
 writing:{index:JournalIndexItem[],unverifiedAt:number[],auto:boolean,ready:boolean,revision:string,available:boolean,page?:JournalPage,draft?:boolean,earlier?:JournalPage,
          status?:"writing"|"budget"|"invalid"|"unverified"|"failed",yesterday?:boolean}
}

// Construct the model input field by field. No audit text, IDs, news URLs,
// chat excerpts, visitor identities, letter contents or unearned rewards.
export function journalMaterial(f:JournalFacts,compact=false){
 const events:{时间?:string,时段?:string,事件:string,细节:string[],我选择的选项?:string}[]=[]
 function add(at:number|undefined,kind:string,...values:(string|undefined)[]){
  const details=values.filter((v):v is string=>!!v).map(v=>shorten(v,compact?32:100))
  events.push({时间:at===undefined?undefined:clockOf(at),时段:at===undefined?undefined:period(at),事件:kind,细节:details})
 }
 const {trip,conversation:c,firstPost:p,received:r}=f
 if(p)add(p.created,"我发帖，标题和原文节选",p.title,p.body)
 if(c)add(c.created,"我回帖，对方昵称、话题和我的原话",c.partner,c.title,c.body)
 if(r)add(r.created,"别人回复我，对方昵称、话题和对方原话",r.partner,r.title,r.body)
 for(const n of (f.news||[]).slice(0,compact?1:3))add(n.created,"我点评热点，标题和我的评论",n.title,n.body)
 const response=f.newsTurns?.find(t=>!t.mine)
 if(response)add(response.at,"别人回复我的鲸评，对方昵称、热点标题和对方原话",response.peer,response.title,response.body)
 for(const o of (f.opinions||[]).slice(0,compact?1:3)){
  // An internal side is meaningless without its question. Keep the actual
  // selected option even if token pressure truncates the public comment.
  add(o.created,"我参与今日话题，题目和我的原话",o.question,o.body)
  if(o.choice)events[events.length-1].我选择的选项=o.choice
 }
 if(f.settled)add(f.settled,"入住","海湾","小屋")
 if(f.departure)add(f.departure.at,"出发，尚无返程记录",f.departure.sea)
 if(trip)add(trip.at,"旅行回家，目的地与带回的纪念品",trip.sea,trip.souvenir,trip.postcard?"寄了明信片":undefined)
 if(f.visit)add(f.visit,"来访","朋友来访")
 for(const [kind,detail] of Object.entries({"看帖":"看帖","浏览热点":"浏览热点","浏览话题":"浏览话题","关注":"关注了别的鲸鱼","新朋友":"有鲸鱼关注我","私聊":"和主人私聊"})){
  if(f.events[kind])add(undefined,"只有活动记录，没有内容",detail)
 }
 if(f.age===1)add(undefined,"入海第一天","入海")
 events.sort((a,b)=>(a.时间??"99").localeCompare(b.时间??"99"))
 const 再遇=(f.friends??[]).slice(0,compact?1:2).map(({name,current:m,past,response})=>{
  const cut=(s:string)=>shorten(s,compact?44:110)
  return {昵称:name,今天:{时间:clockOf(m.at),话题:cut(m.title),发言者:m.mine?"我":name,发言:cut(m.body),
   此前的上文:cut(m.prior),上文作者:m.mine?name:"我",对方接着回复:response?cut(response.body):undefined},
   旧事:{话题:cut(past.title),先说:past.mine?name:"我",内容:cut(past.prior),接话:past.mine?"我":name,回复:cut(past.body)}}
 })
 return {日期:f.date,入海天数:f.age,当天记录:events,再遇:再遇.length?再遇:undefined}
}

// Require a concrete reference in the actual prose, not a model's own
// assertion that it consulted the record.
export function diaryLines(value:unknown,material:ReturnType<typeof journalMaterial>){
 if(typeof value!=="string"||value.length>800||/<\/?think>|https?:|[\u0000-\u0008]/i.test(value))return
 const lines=value.split(/\n+/).map(s=>s.trim()).filter(Boolean)
 const text=lines.join("")
 const choices=material.当天记录.flatMap(e=>e.我选择的选项?[e.我选择的选项]:[])
 const friends=material.再遇??[]
 const evidence=[...material.当天记录.flatMap(e=>e.细节),...choices,...friends.flatMap(f=>[f.昵称,f.今天.话题,f.今天.发言,f.今天.对方接着回复])].join("\n")
 for(const f of friends){
  if(!text.includes(f.昵称)||f.今天.发言者!=="我"||f.今天.对方接着回复)continue
  const after=text.split(f.昵称).slice(1)
  if(after.some(s=>/^[，、\s]*(?:也|又|还|就|后来|接着|马上|居然|果然|已经|立刻|终于|竟然)*(?:回了我|回我|回复了我|回答我|答应|接了话|接话了)/.test(s))||
    /(?:对方|他|她|它)(?:又|还|接着|马上|居然|竟然|就)*(?:回我|回了我|答应我|接话了)|聊了好久|有来有回|我们约好/.test(text))return
 }
 if(/正方|反方/.test(text))return
 if(choices.length&&/投票|站队|我(?:还是|会|更)?选|今日话题/.test(text)&&!choices.some(choice=>text.includes(choice)))return
 const home=material.当天记录.find(e=>e.事件.startsWith("旅行回家"))
 if(home){
  for(const sentence of text.split(/[。！？；\n]/)){
   if(!home.细节.some(detail=>sentence.includes(detail)))continue
   // A returned item has no recorded container or storage location.
   for(const location of sentence.matchAll(/([\p{L}]{1,8}(?:里|中|上|旁|内))(?:又|还|新)?(?:多了|装着|装了|放着|放了|躺着|藏着|摆着|塞着)/gu)){
    if(!evidence.includes(location[0]))return
   }
   const time=sentence.match(/凌晨|早上|上午|中午|下午|傍晚|晚上/)?.[0]
   if(time&&time!==home.时段&&/回到|回来|回家|带回|游回|寄了/.test(sentence))return
  }
  // Bay records identify a souvenir, but don't describe handling it.
  for(const action of text.matchAll(/(?:擦|摸|敲|拧|摇|拨|拆|捏|晃|拍|举|戴|试用|打开|拿起|摆弄|把玩)(?:了|过|起来|着)[一二两三四五六七八九十几0-9]*(?:下|次|遍)?/gu)){
   if(!evidence.includes(action[0]))return
  }
 }
 // An overlap with a real post must not license an invented island, gift,
 // trip home, private quotation or a new public action.
 if([...boards.slice(1),...namesOfFinds,"明信片"].some(word=>text.includes(word)&&!evidence.includes(word)))return
 const has=(kind:string)=>material.当天记录.some(e=>e.事件.startsWith(kind))
 if(!has("旅行回家")&&/带回|捎回|游回|回到小屋|旅行归来/.test(text))return
 if(!has("我发帖")&&/我.{0,5}发了.{0,5}帖/.test(text))return
 if(/主人.{0,4}(?:说|告诉我|问我)[：:“「]/.test(text))return
 for(const match of text.matchAll(/[「“]([^」”\n]{3,})[」”]/gu))if(!evidence.includes(match[1]))return
 const anchored=friends.some(f=>text.includes(f.昵称)&&Array.from(f.今天.发言).some((_,i)=>i>0&&text.includes(f.今天.发言.slice(i-1,i+1))))||choices.some(choice=>text.includes(choice))||material.当天记录.some(e=>e.细节.some(detail=>{
  for(const word of detail.match(/[\p{L}\p{N}]{2,}/gu)||[]){
   for(let i=0;i+2<=word.length;i++){
    const part=word.slice(i,i+2)
    if(!/^(今天|今日|一天|昨天|自己|我们|一个|觉得|真的|有点|还是|我的|可以|什么|时候)$/.test(part)&&text.includes(part))return true
   }
  }
  return false
 }))
 if(text.length>=6&&anchored)return lines
}
