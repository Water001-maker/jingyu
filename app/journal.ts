import {clockOf} from "./data"
import type {DailyOpinion} from "./daily"

type Highlight={created:number,title:string,body:string,partner?:string}
export type JournalFacts={
 date:string,start:string,today:string,age:number,voice:string,
 events:Record<string,number>,posts:number,replies:number,chats:number,
 opinions?:(Omit<DailyOpinion,"author">&{issue:number})[],
 firstPost?:(Pick<Highlight,"title"|"created">&{body?:string})|null,conversation?:Highlight|null,news?:Highlight[]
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
 if(story)moments.push({at:story.created,text:"我在《"+story.title+"》下面留了句"+quote(story.body)})
 for(const opinion of opinions){
  const which=opinions.length>1||opinion.issue>1?"第 "+opinion.issue+" 期话题":"今日话题"
  moments.push({at:opinion.created,text:which+"我选了"+(opinion.side==="pro"?"正方":"反方")+"，留了句"+quote(opinion.body)})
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
  conversation?.partner?"和"+shorten(conversation.partner,18)+"聊了几句":
  firstPost?shorten(firstPost.title,26):story?shorten(story.title,26):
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
export type JournalEntry=ReturnType<typeof composeJournal>
