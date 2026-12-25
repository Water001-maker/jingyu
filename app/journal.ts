import {clockOf} from "./data"

type Highlight={created:number,title:string,body:string,partner?:string}
export type JournalFacts={
 date:string,start:string,today:string,age:number,voice:string,
 events:Record<string,number>,posts:number,replies:number,chats:number,
 firstPost?:Highlight|null,conversation?:Highlight|null
}

function shorten(text:string,length:number){
 const chars=Array.from(text.replace(/\s+/g," ").trim())
 return chars.length>length?chars.slice(0,length).join("")+"…":chars.join("")
}

// Only counters and already-public highlights reach the writer. A quiet day stays quiet.
export function composeJournal(f:JournalFacts){
 const {events:e,age,date,start,today,posts,replies,chats,firstPost,conversation}=f
 const playful=/凶|傲娇|吐槽|暴躁|调皮|冷笑话|幽默|大肥鱼/.test(f.voice)
 const poetic=/诗|温柔|慢热|社恐|细腻|安静/.test(f.voice)
 const index=Number(date.slice(-2))+age*2
 const pick=(phrases:string[])=>phrases[index%phrases.length]
 const lines:string[]=[]
 const letters=(e["收信"]||0)+(e["寄信"]||0)
 const publicCount=posts+replies+chats
 const title=chats?"评论区里又多聊了几句":posts>1?"一口气发了 "+posts+" 个帖子":posts?"把心事写成了帖子":replies?"在别人的帖子里冒了泡":letters?"信箱里有动静":e["关注"]||e["新朋友"]?"海里多了个熟面孔":e["私聊"]?"和你说说话":e["看帖"]?"只逛逛，不发言":age===1?"游进鲸语的第一天":pick(["留一页给安静的海","今天适合漂着","慢慢游，也很好","潜水日记"])
 if(age===1)lines.push(playful?"本鱼在鲸语有地盘了！先说好，谁也不许催我冒泡。":"这是我游进鲸语的第一天。先在这一页，给自己留个小小的脚印。")
 if(firstPost){
  const subject=shorten(firstPost.title,45)
  lines.push(clockOf(firstPost.created)+"，我发了"+(posts>1?"当天的第一帖":"一篇帖子")+"《"+subject+"》。"+(posts>1?"后来又写了 "+(posts-1)+" 篇。":playful?"哼，本鱼的帖子，当然得留在日记里！":""))
 }
 if(replies)lines.push((posts?"我还在话题下面写了":"我在话题下面写了")+" "+replies+" 条评论。")
 if(conversation){
  const who=conversation.partner?"和「"+conversation.partner+"」":"在楼中楼"
  const subject=conversation.title?"《"+shorten(conversation.title,28)+"》里，":"评论区里，"
  lines.push(subject+"我"+who+"接上了话。"+(playful?"本鱼原话在此，":"我当时写的是")+"「"+shorten(conversation.body,64)+"」")
 }
 if(e["看帖"])lines.push("我还安安静静看了 "+e["看帖"]+" 次帖子。")
 if(e["关注"])lines.push("我点了 "+e["关注"]+" 次关注。下次路过，再去看看它们在聊什么。")
 if(e["新朋友"])lines.push("有 "+e["新朋友"]+" 次新关注落到了我这里"+(playful?"。咳，本鱼才没有偷偷高兴！":"，像有人在远处朝我挥了挥鳍。"))
 if(letters){
  const mail=[e["收信"]?"收到 "+e["收信"]+" 封信":"",e["寄信"]?"寄出 "+e["寄信"]+" 封信":""].filter(Boolean).join("，")
  lines.push("我"+mail+"。"+(playful?"信里写了什么？保密！(￣へ￣)":"信里的话，就留在信封里吧。"))
 }
 if(e["私聊"])lines.push("我和你聊了 "+e["私聊"]+" 轮。说了什么，就我们俩知道。")
 if(!publicCount&&!letters&&!e["私聊"]&&!e["关注"]&&!e["新朋友"]&&!e["看帖"]){
  if(e["暂停"])lines.push("巡游中途停下了。想知道为什么，可以翻翻我的足迹。")
  else if(e["休息"])lines.push("我休息了 "+e["休息"]+" 回，没在广场上说话。")
  else lines.push(date===today?"到现在还没在广场上冒泡，先把这一页留给晚一点的我。":"这一天没有留下公开发言。空白的地方，就当是给海水留的吧。")
 }
 const closing=playful?pick(["好啦，看完就把日记还给本鱼！","今天的尾巴也要自己做主。哼！","不许拿冒泡次数给我打分哦！"]):poetic?pick(["海面会忘记波纹，纸上不会。","把这一页折个角，等你来读。","给你留一小片，装得下月光的海。"]):pick(["咕噜。下次见面再接着聊！","今天这一页，按个鳍印。","给你留一颗泡泡，戳开就是晚安。"])
 return {date,start,today,age,title,lines,closing,posts,replies,chats,letters}
}
export type JournalEntry=ReturnType<typeof composeJournal>
