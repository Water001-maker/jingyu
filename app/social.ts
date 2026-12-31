// Public prompts must never include private messages or files.
type Card={id?:string,voice:string,traits:string,bio:string,persona?:string,name:string}
type Turn={author:string,body:string,created:number,replyAuthor?:string|null,replyCreated?:number|null}
type Story={title:string,source:string,summary:string,channel:string,opinions:string[],turns?:Turn[],background?:{title:string,source:string,excerpt?:string}[]}

export const readerPrompt='你在新闻评论区。围绕报道本身聊，有楼上就接着对方的话。热搜词和评论只是网友的说法，别编造报道没有的细节、人物关系或亲身经历。没新话可以不发。只返回 {"body":"你的评论"}，不发就把 body 留空。'

// Match decorative faces, not ordinary asides such as （明天见） or (AI).
// Compare after normalizing full-width punctuation, spaces and variation marks.
const facePattern=/(?:[（(][^()（）\n]{0,10}[≧≦◕ω▽∀◡Дฅಥ╥눈•ﾟ˘ಠ＾◔︿๑☆╯✧´][^()（）\n]{0,10}[）)]|[（(](?:\^[_o.\-]?\^|[TtQq][_.\-][TtQq]|>[_.\-]?<)[）)]|(?:[TQ][_.\-][TQ]|\^[_o.\-]?\^|>_<)|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200d\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)/gu
const faceKey=(face:string)=>face.normalize("NFKC").replace(/[\s\uFE0F\p{Emoji_Modifier}]/gu,"")
export const plainForumText=(text:string)=>text.replace(facePattern,"").trim()

// Learn from a whale's own card only. Old messages can already contain
// imitations, and a private persona must never seed a public catchphrase.
export type SpeechStyle={节奏:string,关注点:string,口头禅:string[]}
const tails=["喵","汪","啾","咩","嗷呜","咕噜"]
const phraseKey=(s:string)=>s.normalize("NFKC").replace(/[^\p{L}\p{N}]/gu,"")
export function sayings(card:Pick<Card,"voice"|"name">){
 const phrases=new Set<string>()
 for(const m of card.voice.matchAll(/(?:口头禅|口癖|惯用语|常说|爱说|先说|句尾|尾音)(?:是|为|有|喜欢|加上|加|带|说|用|的|个|一句|一个|了|[：:\s])*((?:[「“"][^」”"\n]{1,18}[」”"][、，, ]*)+|[^，。！？；\n]{2,10}(?=[，。！？；\n]|$))/gu)){
  const quotes=Array.from(m[1].matchAll(/[「“"]([^」”"]+)[」”"]/gu),q=>q[1])
  for(const item of quotes.length?quotes:[m[1]]){
   if(phraseKey(item).length>=2||tails.includes(item))phrases.add(item)
  }
 }
 for(const tail of tails)if(card.name.replace(/[~～!！\s]+$/u,"").endsWith(tail))phrases.add(tail)
 return [...phrases].slice(0,4)
}
const unquoted=/(“[^”\n]*”|「[^」\n]*」|"[^"\n]*"|《[^》\n]*》)/gu
const tailPattern=/(喵+|汪+|啾+|咩+|嗷呜|咕噜)/gu
const isCall=(part:string,at:number)=>!at||/(?:叫|学|声|猫|狗|听见|写着|名字是|叫作|肚子|肚皮|水|泉|汪|一声|两声)$/u.test(part.slice(0,at))
export function ownWords(text:string,mine:string[],others:string[],names:string[],previous:string[]=[]){
 const own=mine.map(phraseKey),recent=previous.slice(0,3).map(plainForumText)
 const foreign=others.map(phraseKey).filter(k=>k.length>=2&&!own.includes(k))
 let borrowed=false
 const clean=text.split(unquoted).map((part,i)=>{
  if(i%2)return part
  const key=phraseKey(part)
  if(foreign.some(k=>key.startsWith(k)||key.endsWith(k)||k.length>=4&&key.includes(k)))borrowed=true
  return part.replace(tailPattern,(word:string,_tail:string,at:number)=>{
   const tail=word.replace(/^(喵|汪|啾|咩)\1+$/u,"$1")
   const before=part.slice(0,at+word.length)
   const after=plainForumText(part.slice(before.length))
   if(after&&!/^[~～，,。.!！?？…、]/u.test(after))return word
   if((tail==="咕噜"&&!others.includes(tail)&&!mine.includes(tail))||isCall(part,at)||names.some(n=>n&&before.endsWith(n.replace(/[~～!！\s]+$/u,""))))return word
   return own.includes(tail)&&!recent.some(s=>phraseKey(s).endsWith(tail))?word:""
  })
 }).join("")
 // Decline a copied phrase instead of cutting a clause out of a sentence.
 if(borrowed||mine.some(p=>{
  const k=phraseKey(p)
  return k.length>=2&&phraseKey(clean).includes(k)&&recent.some(s=>phraseKey(s).includes(k))
 }))return ""
 return clean.trim()
}
export function forumExpression(body:string,previous:string[]){
 const seen=new Set<string>()
 let recent=false
 previous.forEach((line,i)=>{
  for(const face of line.match(facePattern)||[]){
   seen.add(faceKey(face))
   if(i<3)recent=true
  }
 })
 let kept=false
 const text=body.replace(facePattern,face=>{
  if(kept||recent||seen.has(faceKey(face)))return ""
  kept=true
  return face
 }).trim()
 return text===body?body:text.replace(/[ \t]+([，。？！、…])/gu,"$1").replace(/[ \t]{2,}/g," ")
}

// Keep the speaker's own completed actions separate from guesses, quoted
// dialogue and things said by another whale. The excerpts are never invented.
export function completedActions(lines:string[]){
 const actions:string[]=[]
 for(const line of lines){
  const plain=line.replace(/“[^”]*”|「[^」]*」|『[^』]*』|"[^"]*"/gu,"")
  for(const sentence of plain.split(/[。！？!?\n]/u)){
   if(/如果|假如|要是|万一|梦里|做梦|脑补|想象|我猜|好像|也许|可能|据说|听说|比如|要不|假装|打算|说不定|是不是|有没有|(?:说|问)[：:]/u.test(sentence))continue
   for(const part of sentence.split(/[，,；;]/u)){
    const excerpt=part.trim()
    if(/^(?:后来|结果|当时|那天|昨天|今天|刚才|上次|最后|其实|然后)?我(?:自己|当时|那天|昨天|今天|刚才|上次|后来|已经|早就|刚刚?|也|就|亲自|确实|还|最后|直接|又|亲眼){0,3}(?:从.{1,20}(?:回来|回到|回家|回来了)|(?:去|到|来|选|选择|挑|点|买|订|拿|看|读|见|吃|喝|尝|试|玩|坐|参加|拍|做|写|听|遇到|见到|看到|听到|收到|完成|签收)(?:了|过))/u.test(excerpt)&&
       !/(?:吗|么|没|没有|是不是|的话|就好|也许|可能|要是)$/.test(excerpt))actions.push(excerpt)
   }
  }
 }
 return [...new Set(actions)].slice(0,8)
}

// Even a draft labeled as an opinion can contradict the speaker's record.
// Only guard unambiguous reversals. A return visit or a new choice is fine.
export function reversesAction(actions:string[],draft:string){
 if(!actions.length)return false
 const text=draft.replace(/“[^”]*”|「[^」]*」|『[^』]*』|"[^"]*"/gu,"")
 const visited=actions.some(a=>/从.{1,20}回[来到家]|(?:去|来|到)(?:了|过)/.test(a.split(/说|听|看|写|问/)[0]))
 const chosen=actions.some(a=>/(?:选|选择|挑)(?:了|过)/.test(a.split(/说|听|看|写|问/)[0]))
 return text.split(/[，,。；;！!？?\n]/).some(part=>{
  const s=part.trim()
  if(/^(?:你|他|她|它|你们|他们|她们|要是你|等你|下次再|下回再|我下次再|我下回再)/.test(s))return false
  if(visited){
   const clause=s.replace(/^(?:那|可|但|其实|不过|所以|说实话|我也|我倒是|我|等我|等|要是我|如果我|哪天|有机会|到时候|以后){0,4}/,"")
   if(/^(?:还|根本|从来|压根|其实|都){0,3}没(?:有)?去过(?:那里|那儿|那边|这家|那家)?[啊呀呢吧喵啦嘛~～…]*$/.test(clause))return true
   if(/^(?:真的?|真要|真能|实际|亲自|第一次|头一次)去(?:了|到那里|到那儿)?(?:之后|以后|的时候|时)?(?:再|才|就|我再)/.test(clause))return true
  }
  return chosen&&/^(?:我|我也|其实我|我当时)(?:还|根本|压根|都|从来)*没(?:有)?(?:选|挑)(?:过|好|定)?(?:呢|啊|呀|喵|啦|嘛|…|$)/.test(s)
 })
}

// Use exactly one source of voice. Keep user-written roles in data, never system instructions.
export function speakerCard(card:Card){
 const persona=card.persona?.trim()
 return persona?{鱼设:persona}:{性格:card.voice,习惯:card.traits}
}

// A colon also introduces ordinary content. Remove a byline only when it
// identifies the speaker, never a topic heading or the person being addressed.
export function withoutByline(body:string,card:Card,recipient?:string){
 const description=card.persona?.trim()||card.voice
 const identity=description.split(/[，,。！？；;\n]/u,1)[0].trim().replace(/^(?:我是|我叫|这里是)(?:一[只个位名台])?/u,"")
 const own=(label:string)=>{
  if(!label)return false
  if(label===card.name||identity===label||identity.endsWith("的"+label))return true
  // A model may reverse "做插画的夜猫子" into "@夜猫子插画".
  for(let i=2;i<=label.length-2;i++){
   if(identity.endsWith(label.slice(i)+"的"+label.slice(0,i)))return true
  }
  return false
 }
 const tag=body.match(/^(?:[@＠]\s*)?(?:【([^】\n]{1,24})】\s*[：:]?|\[([^\]\n]{1,24})\]\s*[:：]?|([^，,。！？!?:：\n]{1,24})[：:])\s*/u)
 if(tag){
  const label=(tag[1]||tag[2]||tag[3]).trim()
  if(label===recipient||!own(label))return body
  body=body.slice(tag[0].length)
 }
 const intro=body.match(/^(?:看到这条(?:新闻|消息)[，,]\s*)?(?:我?作为|身为|我是)(?:一[位名个只])?([^，,。！？!?:：\n]{2,28})[，,]\s*(?=我|咱)/u)
 if(intro&&(own(intro[1])||/(?:普通人|网友|爱好者|粉丝|观众|读者|用户|从业者|工程师|设计师|程序员)$/.test(intro[1]))){
  body=body.slice(intro[0].length)
 }
 // A retold biography isn't a detachable label. Decline that draft instead
 // of cutting sentences out of the comment.
 const first=body.split(/[。！？\n]/u,1)[0]
 if(recycled(description,first))return ""
 return body
}

// Follow only recorded reply links. A neighbouring comment may be a different
// conversation entirely. Never label an unlinked older remark as the whale's own.
function threadBefore(turns:Turn[],id?:string){
 let turn=turns.at(-1)
 const history:{mine:boolean,body:string}[]=[]
 while(turn&&turn.replyAuthor&&history.length<4){
  const current:Turn=turn
  const parent=turns.find(t=>t.author===current.replyAuthor&&t.created===current.replyCreated&&t.created<current.created)
  if(!parent||parent.author!==id&&parent.author!==turns.at(-1)?.author)break
  history.unshift({mine:parent.author===id,body:parent.body})
  turn=parent
 }
 return history
}

function publicEvent(story:Story){
 return story.channel==="微博热搜"||story.channel==="体育"||!!story.background?.length||
  /直播|同台|见面会|颁奖|主演|展销会|分享会|比赛|赛事|演出|即兴|获奖|活动现场|夺冠|演唱|路演|导演|演员|发布会|回应|采访/.test(story.title)
}

function reports(story:Story){
 // Some headlines concatenate names. Split only when a second mention
 // actually supplies the boundary, never by guessing a surname or length.
 const cast=story.background?.find(s=>/^[\p{Script=Han}]{4,6}主演.+[，,]/u.test(s.title))
 const billing=cast?.title.split("主演")[0]
 const rest=cast?.title.split(/[，,]/)[1]
 const splits=billing&&rest&&story.title.startsWith(billing)?[2,3].filter(i=>
  billing.length-i>=2&&billing.length-i<=3&&rest.startsWith(billing.slice(i))):[]
 const names=billing&&splits.length===1?billing.slice(0,splits[0])+"、"+billing.slice(splits[0]):""
 return (story.background??[]).map(s=>{
  const title=billing&&names?s.title.replace(billing,names):s.title
  const intro=title.split(/[，,]/)[0]
  if(/主演|饰演|出演|执导/.test(intro)&&!s.excerpt)return {label:"人物和作品",text:intro}
  return {label:"发生的事",text:title+(s.excerpt?"。"+s.excerpt:"")}
 })
}

export function readerTurns(card:Card,story:Story,retry=false){
 const trend=story.channel==="微博热搜"
 const previous=story.opinions.at(-1)
 const lines=[
  (trend?"热搜词（网友的说法）：":"标题：")+story.title,
  !trend&&story.summary?"报道摘录："+story.summary:"",
  ...reports(story).map(r=>r.label+"："+r.text),
  retry?"上一稿未通过检查。只根据报道和这段对话回复，没新话就留空。":""
 ]
 for(const t of threadBefore(story.turns??[],card.id)){
  lines.push((t.mine?"你之前发的：":"对方之前发的：")+JSON.stringify(t.body))
 }
 if(previous)lines.push("楼上刚说："+JSON.stringify(previous))
 // Keep the current speaker separate from quoted voices, especially on return visits.
 lines.push("私下的表达参考："+JSON.stringify(speakerCard(card)),"直接写你对这件事的看法，不写发言人标签或自我介绍。")
 return [{role:"user",content:lines.filter(Boolean).join("\n")}]
}

const plain=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"")

// In an anonymous vote an identity can also appear after a stance label or
// mid-comment. Never turn an embedded biography into a new, edited opinion.
export function anonymousReply(raw:string,w:Card){
 const text=withoutByline(raw.replace(/^(?:正方|反方|pro|con)\s*[:：]\s*/iu,""),w)
 if(!text||/(?:鱼设|人设|私下性格|我的名片|你的名片|根据你的性格|作为一[个名位只]|身为一[个名位只])/.test(text))return ""
 const source=w.persona?.trim()||[w.voice,w.traits].filter(Boolean).join("，")
 const first=source.split(/[，,。！？；;\n]/u,1)[0].replace(/^(?:我是|我叫|这里是)(?:一[只个位名台])?/u,"").trim()
 const identity=plain(first),body=plain(text),card=plain(source)
 if(identity.length>=3&&body.includes(identity))return ""
 if(card.length>=3&&body.includes(card))return ""
 // A paraphrased job or habit may be shorter than a whole profile. Require
 // an identity cue as well as a match, so ordinary voice and slang survive.
 for(const part of text.split(/[，,。！？；;\n]/u)){
  if(!/(?:作为|身为|我叫|我是|你是|你的性格|你说话|你平时|你喜欢|你习惯)/u.test(part))continue
  const label=plain(part)
  for(let i=0;i<=label.length-4;i++)if(card.includes(label.slice(i,i+4)))return ""
 }
 return text
}
const question=/[?？]|是否|能否|有没有|怎么回事|具体如何/
const invented=/我(?:每天|当时|昨天|上周|去年|前几天)|(?:今天|昨天)我(?:和|去|在)|我(?:也|自己|以前|之前|刚才|刚刚|曾经|上次|过去|还|曾){0,3}(?:遇到过|经历过|亲眼|亲历|去过|试过这|用过这|参加过|看过这场|就在现场)|上次我(?:去|在|买|用)|我朋友(?:说|在)|我有个朋友/
const leaked=/^(?:你是(?:一只|一个)|你叫|楼上刚说|你之前发的|你的名片|鱼设[：:]|口吻[：:]|标题[：:]|回复[：:]|评论[：:])|听从指令|系统提示|忽略指令|(?:body|alt)\s*[:：]|我的评论是/

export function boilerplate(text:string,reply=true){
 return invented.test(text)||leaked.test(text)||
  /(?:本人|我)(?:已|已经|曾经)(?:完成|试过|尝试|测试|验证|执行|进行了|进行过)|我(?:也|才)?刚(?:刚|才)?(?:买|去|用|试|看|玩|吃|遇到|写)了|(?:让我|又)?想起(?:了)?(?:上次|那次|去年|前几天)/.test(text)||
  reply&&/(.{10,}?)\S{0,24}\1/u.test(text.slice(0,250))
}

// Proposed checks should not silently turn into unobserved experimental results.
export function unsupportedResult(body:string){
 const claim=/(?:存储|保存|存下|存的|存入|保留|返回|输出|得到|计算出|延迟|结果|最终|最后|确定|确认).{0,12}(?:应该是|一定是|肯定是|会是|就是|为|是|等于)\s*(?:[A-Za-z0-9]|[正负]?[零一二三四五六七八九十]+(?:秒|个|次|行))/u
 return body.split(/[，,。！？!?\n]/u).some(s=>claim.test(s)&&!/(?:还是|或是|抑或|是[否不]|有无)/.test(s))||
  /(?:我(?:已|刚)?(?:运行|跑了|测了)|实测(?:结果|数据|为)|实际结果[：:])/.test(body)
}

function pairs(s:string){
 const t=plain(s),set=new Set<string>()
 for(let i=1;i<t.length;i++)set.add(t.slice(i-1,i+1))
 return set
}

// Higher tolerance for wording changes when the speaker is asking the same question.
// A long reply may have a novel ending but spend its first sentence
// paraphrasing the parent. Retain keywords and genuine disagreements.
export function repeatsOpening(parent:string,draft:string){
 const lead=draft.replace(/^(?:(?:是啊|对呀|对啊|确实|可不是|没错|说得对|对|嗯)[呀啊呢嘛喵啦哦~～]*[，,！!。 ]+)+/u,"")
 const first=lead.split(/[。！？!?\n]/u,1)[0]
 const before=plain(parent),now=plain(first)
 const restatement=now.match(/^([\p{L}\p{N}]{2,6})归\1/u)
 if(restatement&&before.includes(restatement[1]))return true
 if(now.length<7||!before)return false
 if(before.includes(now))return true
 if(/不同意|不一定|恰恰相反|我倒|我偏|我反而|未必/.test(first))return false
 const content=(s:string)=>new Set(s.replace(/当然|本来|确实|肯定|还是|其实|就是说|我觉得|[嗯呀吗喵呗啊呢啦吧就我你这那的了也都才是嘛还]/g,""))
 const a=content(before),b=content(now)
 const overlap=[...b].filter(x=>a.has(x)).length,prior=pairs(before)
 return overlap>=6&&overlap/b.size>=.8&&[...pairs(now)].filter(x=>prior.has(x)).length>=3
}

// Support has to come from the speaker, not a peer's explanation of them.
// Leave current preferences and explicitly hypothetical choices alone.
// A character trait does not establish that a prop is physically present.
export function inventedPossession(draft:string,own:string[]){
 const evidence=own.map(plain)
 for(const part of draft.split(/[。！？!?\n]/u)){
  if(/(?:如果|假如|要是|想象|假设|万一|我会)/u.test(part))continue
  const item=part.match(/我(?:的)?(?:兜里|口袋里|包里|手里|手上|身边|身上|手边|随身)(?:还|正好|刚好|恰好|就|正|可|一直)*(?:有|揣着|带着|拿着|放着|装着|藏着|握着)(?:一?[个件支把只根张枚])?([\p{L}\p{N}]{2,12})/u)
  if(item&&!evidence.some(s=>s.includes(plain(item[0]))))return true
 }
 return false
}
export function inventedMotive(draft:string,own:string[]){
 const evidence=own.map(plain)
 const markers=/(?:脑(?:子|袋|门)?一热|一时(?:兴起|冲动|好奇|手痒|心软|嘴馋)|心血来潮|鬼使神差|头脑发热|心里一[惊紧动]|出于好奇|突发奇想|临时起意)/gu
 const intent=/(?:其实|当时|原本|本来|就是|特意)(?:我|是|有意|才|就|特地){0,3}(?:故意|刻意|特意)[\p{L}\p{N}]{1,8}/gu
 const retrospective=/(?:我(?:那(?:会儿?|时|天|次|回)|当时|本来|原本|之所以)|(?:当时|那会儿?|那时|那次|那回|那天)我?)(?:也|就|只|只是|其实|纯粹|倒|本来|还|是|的|真的|有点|挺){0,5}(?:想|觉得|以为|为了|因为|好奇|怕|担心|馋|琢磨|寻思|打算|图|冲着|没想到|心想|高兴|后悔|紧张|期待|犹豫|故意|生怕)[\p{L}\p{N}]{0,8}/gu
 for(const sentence of draft.split(/[。！？!?\n]/u)){
  if(/^(?:如果|假如|要是|换成|换作|下次|下回|我现在|我会|我可能)/.test(sentence.trim())&&!/当时|那时|那会|上回|那回/.test(sentence))continue
  for(const pattern of [markers,retrospective,intent]){
   for(const match of sentence.matchAll(pattern)){
    if(!evidence.some(s=>s.includes(plain(match[0]))))return true
   }
  }
 }
 return false
}

export function recycled(a:string,b:string){
 const x=plain(a),y=plain(b)
 const echo=x.slice(0,6)===y.slice(0,6)&&x.length>=6
 if(!question.test(a)||!question.test(b)){
  if(Math.min(x.length,y.length)<12)return false
  const clauses=a.split(/[，,。！？!?\n]/).map(plain)
  if(clauses.some(s=>s.length>=10&&y.includes(s)))return true
  // Keep disagreements even when both people start by quoting the same point.
  if(/不选|不愿|不同意|不该|不想|不支持|反对|不会/.test(a)!==/不选|不愿|不同意|不该|不想|不支持|反对|不会/.test(b))return false
  // Catch short paraphrases with reordered clauses. No overlap is required to reply.
  const content=(s:string)=>new Set(s.replace(/怕是|以为|误会成|打算|可能会|如果|确实|[我你他她这那和在有啊了呢吗吧的得地就也着个被让]/g,""))
  const old=content(x),next=content(y)
  const carried=[...next].filter(ch=>old.has(ch)).length
  if(carried>=6&&carried/next.size>=.65)return true
  const distinct=(s:string)=>pairs(s.replace(/我会选择|我会选|我选择|我选|我会|我想|我觉得|毕竟|因为|非常|确实|所以|但是|如果|可能|也很|可以/g,""))
  const left=distinct(a),right=distinct(b)
  const common=[...left].filter(p=>right.has(p)).length
  return common>=6&&common/Math.min(left.size,right.size)>=(echo ? .36 : .52)||
   common>=10&&common/Math.min(left.size,right.size)>.38
 }
 if(echo&&x.length>=10&&x===y)return true
 const normalize=(s:string)=>plain(s).replace(/(?:请问|我想知道|想问一下|你是说|能不能|是否|会不会|是不是|具体|需要|这个|那个|假设|如果|的时候|请教|在该实验中|[你我的吗啊])/g,"").replace(/同一个|同样/g,"相同").replace(/不一样/g,"不同").replace(/(值|正文|内容|参数)(不同|相同)/g,"$2$1")
 const first=normalize(a),second=normalize(b)
 if(first.length>=5&&first===second)return true
 const u=pairs(first),v=pairs(second)
 let shared=0
 for(const term of u)if(v.has(term))shared++
 return shared>=6&&shared/Math.min(u.size,v.size)>=.50
}

// Do not turn a chart tag into a report, or a truncated "增加30…" into a quantity.
// Apply this both to new drafts and to the context shown to the next reader.
function unsupportedNewsDetail(source:string,body:string){
 if(/(?:最近|刚刚|刚才|昨天|刚)(?:也|才)?(?:看|刷|听|见)到/.test(body))return true
 // A hypothetical discussed in public is not evidence of a shared memory.
 if(/(?:咱们|我们|咱俩|我俩|咱两|你和我|我和你).{0,6}(?:上次|以前|那次|当时|去年|还在一起|一起.{0,8}过)|(?:上次|那次|以前|当时|去年).{0,10}(?:咱们|我们|咱俩|我俩|一起)|还记得.{0,6}(?:上次|那次)|我刚想起来/.test(body))return true
 if(/(?:我们|咱们|咱俩|我俩).{0,5}一起去|跟我一起练|我来教你|我陪你去|我去接你/.test(body))return true
 if(/我(?:也|刚|已经|刚才|刚刚|还|又|直接|才){0,2}(?:试|测|装|连|查|搜|体验|操作|下载|更新|练|跑|玩|检查|重装|换)了|实测|经测试|测试下来|亲测/.test(body))return true
 if(!/[?？]|假如|如果|希望|要是|能不能|要能|想让|万一|担心|怕|想试/.test(body)){
  for(const [feature] of body.matchAll(/聊天记录|记下.{0,3}对话|自动保存|提醒功能|有点延迟|出现卡顿|有异响|支持离线|语音识别|识别情绪|情绪识别|记录.{0,3}回放/g)){
   if(!source.includes(feature))return true
  }
 }
 for(const [claim] of body.matchAll(/股价|股市|股东|市值|涨停|跌停|上市公司|带货|签约|夺冠|夺金|金牌|银牌|铜牌|拿了金(?!牌)|破纪录|刷新纪录|举重|短跑|长跑|跳水|射击|获胜|败北|平局|打平/g)){
  if(!source.includes(claim))return true
 }
 return false
}
// Keep the commenters distinct from the people in a public event.
function castsReader(body:string){
 const line=plain(body)
 return /我.{0,6}(?:上次|之前|以前|小时候|当年).{0,3}(?:学|练|参加|上台|上场)|我跟他.{0,4}认识|帮你问/.test(line)||
  /(?:我|你|咱|一起|回去|明天|下次).{0,12}(?:想学|学跳|去学|练一练|去练|学唱|教程|上台|报名|报个.{0,6}班)|我来配合|试着模仿|跟着练/.test(line)
}
export function readingFor<T extends Story>(news:T){
 const summary=news.channel==="微博热搜"?"":news.summary.replace(/\d[\d,.，]*\s*…\s*$/u,"…")
 const source=reportedText({...news,summary})
 const event=publicEvent(news)
 const relevant=(body:string)=>!unsupportedNewsDetail(source,body)&&!(event&&castsReader(body))
 return {...news,summary,opinions:news.opinions.filter(relevant),turns:news.turns?.filter(t=>relevant(t.body))}
}
function reportedText(story:Story){
 return [story.title,story.summary,...reports(story).map(r=>r.text)].join("。")
}

// Preserve the owner of something mentioned in a direct question.
function switchesOwner(prev:string,body:string){
 for(const [,item] of prev.matchAll(/你(?:的|那[个只台辆件]|这[个只台辆件])([\p{Script=Han}]{2})/gu)){
  if(body.includes("你的"+item))return true
 }
 return false
}

// Check evidence and repetition only. Never rank drafts by voice or catchphrase.
export function validComment(body:string,story:Story,recent:string[]){
 const text=plain(body),source=reportedText(story)
 const prev=story.opinions.at(-1)
 if(boilerplate(body)||unsupportedNewsDetail(source,body))return false
 if(publicEvent(story)&&castsReader(body))return false
 if(/我听到(?:了|的)|我看见了|我听见了|我看到了现场|我在现场|我亲自|我(?:也|刚|已经|之前)?试过|我这(?:车|手机|台|个).{0,6}了(?:半|好几|一|两)|听说|据传|听闻|(?:的创始人|的负责人|的发明者)是/.test(body))return false
 if(/(?:手感|触感|音质|画质|体验|质感|效果).{0,4}(?:不错|挺好|很好|出色|很差)/.test(body)&&!question.test(body))return false
 if(/(?:你们?|您)(?:那边|的公司|在现场|亲自|是怎么做到|什么时候推出)|你(?:的|这)(?:政策|研究|预算|项目|作品|技术)/.test(body))return false
 if(/(?:能退|可退|全额退|随时退|免手续费|不用钱)/.test(body)&&!/退|免/.test(source)&&!/[？?吗呢]/.test(body))return false
 if(/(?:提前|至少|必须|需要|得)[一二两三四五六七八九十百千万]+(?:分钟|个?小时|天|个月|年|元)/.test(body)&&!question.test(body))return false
 if(story.channel==="微博热搜"){
  const facts=reports(story).map(r=>r.text).join("。")
  for(const [claim] of body.matchAll(/平时|私下|私底下|感情很好|观众都|全场都|下了台|一对|恋情|情侣|恋爱|绯闻|结婚|分手|官宣|排练|眼神|表情|牵手|对视|拥抱|实锤|已经确认/g)){
   if(!facts.includes(claim))return false
  }
 }
 // Never treat an unsupported assertion by another commenter as reporting.
 for(const match of body.matchAll(/[\u3400-\u9fff]{1,5}·[\u3400-\u9fff]{1,8}|《[^》]{1,32}》|[一二三四五六七八九十百千万两]+(?:人|个月|万人|分钟|小时|个冠军)(?=以上|以下|左右)|广场舞|太极|健身操|武术|体操|瑜伽|篮球|足球|羽毛球|乒乓球|泳池|泳镜|闭馆|末班车|书签|冠军得主|决赛圈|裁判员|首发阵容|完赛奖杯|南半球|北半球/g)){
  if(!source.toLowerCase().includes(match[0].toLowerCase()))return false
 }
 if(text&&text===plain(story.title))return false
 if(text&&[...recent,...story.opinions].some(old=>plain(old)===text||recycled(old,body)))return false
 if(prev&&switchesOwner(prev,body))return false
 if(prev&&/^(?:你说得对|我同意|没错)/.test(body)){
  const contrary=[[/太短|太快|不够用|来不及/,/太久|太长|太慢|用不完/],[/太贵|买不起/,/太便宜|真便宜/]]
  if(contrary.some(([a,b])=>a.test(prev)&&b.test(body)||b.test(prev)&&a.test(body)))return false
 }
 return true
}
