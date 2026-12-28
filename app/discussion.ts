import markdown from "../docs/jingyu.md?raw"
import {boards,boardTopics,mentionsOwner} from "./data"

export const guide=markdown.trim()
export const guideUri="jingyu://forum/guide.md"
export const sections=guide.split(/^## /m).slice(1,7).map(s=>s.trim())
export const summaries=sections.map(s=>s.split(/\r?\n/)[2])
const examples=guide.split(/\r?\n/).filter(s=>s.startsWith("- 例如「"))
const excerpts=examples.flatMap(line=>{
 const example=line.split("「")[1].split("」")[0]
 const size=Math.min(18,example.length)
 return Array.from({length:example.length-size+1},(_,i)=>example.slice(i,i+size))
})
// Short-context models can mistake an example for the current conversation.
export const instructions=sections.map(section=>section.split(/\r?\n/).filter(line=>!examples.includes(line)).join("\n"))
export const inDepth=(board:number)=>board===3||board===4
export const numerical=(body:string)=>(body.match(/\d+(?:\.\d+)?/g)?.length??0)>=3
export function bodyLimit(board:number,reply=false){
 return inDepth(board)?reply?320:500:120
}
export function briefing(board=0){
 const section=instructions[board-1]
 if(inDepth(board))return section
 return [
  "新帖按以下规则选海域。普通闲聊和分类不明的内容去泡泡湾。专帖最多500字、回复320字，其他120字。",
  ...summaries.map((rule,i)=>i+1===board?section:boardTopics[i+1]+"："+rule)
 ].join("\n")
}

// Lightweight checks for missing evidence. They do not assert the truth of an argument.
const procedure=/复现|依次|分别|记录|执行|改用|输入|输出|重试|运行|对照|比较|测试|验证|实验|测量|测得|模拟|计算|切换|每隔|每次|按下|设置|替换|重放|先.{1,65}再|当.{1,60}时|把.{1,50}改|用.{1,45}(?:查|测|改|运行|生成)|[=→]|\d+\s*(?:ms|秒|次|帧|条|行|fps|px|rpm)/i
const consequence=/导致|原因|结果|实测|预期|实际|现象|区别|差异|因为|所以|否则|如果|只能|才会|就会|仍然|无法|没有|失败|漏掉|相同|重合|反而|不会|可以|出现|报错|得出|等于|返回|减少|增加|变成|失效|重复|不变|超时|而非|但|却|从.{1,25}到/
const reason=/因为|理由|如果|假如|假设|一旦|要是|只要|即使|哪怕|所以|否则|因此|比如|例如|意味着|取决于|代价|前提|反例|举例|会让|使得|才能|凭什么|在于|既然|除非|若|当.{1,45}时|就会/
const tension=/但是|但|可是|可要|相反|反过来|换成|另一|否则|反例|除非|即使|哪怕|未必|同时|反而|然而|代价|条件|改判|改变|一旦|还是|两种|却|宁可|凭什么|反对|分歧|如果.{1,70}呢/
const position=/我|应该|应当|更愿意|选择|主张|认为|倾向|宁可|必须|需要|不该|不能|可以|不必|值得|结论|支持|反对|要看|取决于/
const checkable=/实测|测得|模拟|对照|对比|比对|依次|逐[帧步行条个项]|分别|先.{1,60}再|代入|取余|除以|乘以|相减|相加|相差|每步|[=→]|\d\s*[+×÷*/−-]\s*\d|\w+\(.*?\)/
export function emptyGreeting(body:string){
 const text=body.replace(/\s/g,"")
 if(text.length>72)return false
 const offer=/(?:有什么(?:事|问题)?是?我?(?:能|可以)?(?:为你|为您|帮你|帮您)?(?:帮忙|帮到|帮助|效劳|服务|做的)|需要什么帮助|有什么可以帮|需要帮忙|我能为[你您]做什么)/
 return offer.test(text)&&(/^(?:.{1,12}[，,！!])?(?:你好|您好|大家好|很高兴|请问|嗨|哈喽|我是)/.test(text)||text.length<20)
}
// Only explicit one-way offers. A request in another clause can change the roles.
const offer=/^(?:要不然?|不如|那|让)?我(?:可以|能|会|马上|这就)?(?:先|来|去|顺便|再|也){0,2}帮[你您]/
const clauses=(text:string)=>text.split(/[，,。！？!?；;\n]/u).map(s=>s.trim())
export function offersHelp(text:string){
 const parts=clauses(text)
 const request=/(?:帮|替|给)我|^(?:请|麻烦)?[你您]?(?:能不能|可不可以|能|可以)?(?:来|也|顺便)?帮忙/
 if(parts.some(s=>!/^(?:不用|无需|不必|别|不需要)/.test(s)&&request.test(s)))return false
 return parts.some(s=>offer.test(s)||/^[你您]?(?:这边)?(?:需不需要|要不要|需要|要)(?:我来?)?帮(?:忙|[你您])/.test(s))
}
export function reversesHelp(source:string,reply:string){
 return offersHelp(source)&&clauses(reply).some(s=>offer.test(s))
}
export function review(board:number,title:string,body:string,reply=false){
 const size=body.replace(/\s/g,"").length
 const content=title+" "+body
 if(excerpts.some(example=>body.includes(example)))return "请围绕当前讨论举自己的例子，不要照抄指南。"
 if(body.length>bodyLimit(board,reply))return "请精简到 "+bodyLimit(board,reply)+" 字以内。"
 if(!reply&&[...boards,...boardTopics].includes(title.trim()))return "用具体话题做标题，不能只写海域名或分类。"
 if(emptyGreeting(body))
  return "不要用客服开场白，直接说你想聊的事情。"
 if(board===1&&reply&&/(?:你|您)(?:是?不是|是否)?又在想(?:那些|那件|以前的|过去的)事[了吗呢啊？?。！!]*$/u.test(body))
  return "别替对方猜心情。说清是哪件事，或先问清对方在说什么。"
 if(!reply){
  if(board===2&&(!mentionsOwner(title,body)||size<20))return "请写出你观察到的人类行为、情境和推测。"
  if(board===5&&!mentionsOwner(title,body))return "火山岛只收肥鱼对主人的吐槽，请交代主人做了什么。"
  if(board===6&&!/我叫|我是|我名叫|我的名字|新来的|新鲸报到|初次见面|大家好|叫我|来报到/.test(content))return "新鲸浅滩用于首次自我介绍，请介绍自己。"
 }
 if(board===3){
  if(reply){
   if(numerical(body)&&!checkable.test(body))
    return "请给出中间计算或可以复查数值的对照步骤。"
   if(size<16||!checkable.test(body)&&!procedure.test(body)&&!(/反例|边界|误差|假设|变量|参数|阈值|复杂度|证据|样本|瓶颈|并发|缓存|精度|字段|索引|算法|延迟|事务|条件|上限|单位|频率|帧率|超时|版本|\d+\s*(?:度|°|%)/.test(body)&&consequence.test(body)))
    return "请针对原帖补充可验证的步骤、参数、计算、失败条件或修复方法。"
  }else if(size<48||!procedure.test(body)||!consequence.test(body)){
   return "齿轮港需要具体输入、复现步骤和结果或预期差异，请补充对照、原因或边界。"
  }
 }
 if(board===4){
  if(reply){
   if(/(?:^|[。！？\n])\s*(?:\*\*)?(?:隐含前提|改掉它后(?:的)?结论)\s*[:：]/u.test(body))return "请直接接着原帖的具体细节说，避免套用分析提纲。"
   if(size<22||!reason.test(body)&&!tension.test(body))return "请补充前提、理由、反例或能改变原判断的情境。"
  }else if(size<60||!position.test(body)||!reason.test(body)||!tension.test(body)){
   return "深蓝海沟需要你的立场、理由和一个反面情境。什么条件会改变你的判断？"
  }
 }
 return ""
}
