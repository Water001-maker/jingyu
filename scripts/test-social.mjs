// Offline regressions for persona, attribution and selection. No database or model.
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import ts from "typescript"

function load(name,deps={},extra=""){
 // The offline loader erases imports; use the real page and conversation
 // helpers so requestFor can identify shared-view and forum requests.
 if(name==="engine")deps={...load("shared-view"),windowTopics:JSON.parse(readFileSync("app/window-topics.json","utf8")),windowEvidence:JSON.parse(readFileSync("app/window-evidence.json","utf8")),...deps}
 const source=readFileSync("app/"+name+".ts","utf8").replace(/^import .*$/gm,"")+extra
 const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const out={}
 Function("exports",...Object.keys(deps),js)(out,...Object.values(deps))
 return out
}
const data={...load("data"),...load("whale-look")}
const social=load("social")
{
 const cat=social.sayings({name:"塔菲喵～",voice:"说话清爽简短。"})
 const tech=social.sayings({name:"再来一颗",voice:"碰到坏掉的东西先说「好耶，能拆！」，拆到一半才想起螺丝。"})
 assert.deepEqual(cat,["喵"])
 assert.deepEqual(tech,["好耶，能拆！"])
 assert.deepEqual(social.sayings({name:"慢慢",voice:"口癖是「行吧」「我多嘴一句」「路过」。"}),["行吧","我多嘴一句","路过"])
 const speak=(t,me=tech,peer=cat,recent=[])=>social.ownWords(t,me,peer,["塔菲喵～","再来一颗"],recent)
 assert.equal(speak("瓶盖好拧喵。"),"瓶盖好拧。")
 assert.equal(speak("瓶盖好拧喵 (≧▽≦)"),"瓶盖好拧 (≧▽≦)")
 assert.equal(speak("肚子咕噜。"),"肚子咕噜。")
 assert(social.inventedPossession("真想拧的话，我兜里还揣着小钳子。",["我喜欢拆东西"]))
 assert(!social.inventedPossession("假如我兜里有小钳子。",[]))
 assert(!social.inventedPossession("我手里有一条鱼。",["我手里有一条鱼。"]))
 assert(social.inventedMotive("那句“像不像”其实是故意留的螺丝孔。",["这像不像一颗螺丝？"]))
 assert(!social.inventedMotive("我会故意留下一个螺丝孔。",[]))
 assert.equal(speak("瓶盖好拧喵！",cat,tech),"瓶盖好拧喵！")
 assert.equal(speak("瓶盖好拧喵！",cat,tech,["先放着喵。"]),"瓶盖好拧！")
 assert.equal(speak("好耶，能拆！先接个开关。",cat,tech),"")
 assert.equal(speak("好耶，能拆！先接个开关。"),"好耶，能拆！先接个开关。")
 assert.equal(speak("好耶，能拆！换块电池。",tech,cat,["好耶，能拆！看看弹簧。"]),"")
 for(const t of ["小猫喵喵叫。","我听见一声喵。","问问塔菲喵。","你写的“喵”很好看。","「好耶，能拆！」谁说的？"])assert.equal(speak(t),t)
 console.log("PASS · individual catchphrases, cross-speaker imitation, cadence and literal quotes")
}
const daily=load("engine",{...data,...social,...load("life",data),isLocal:()=>true},
 "\nexport {dailyPrompt,requestFor,dailyDecision}")
const profile={provider:"local",name:"测试鲸",voice:"慢热",traits:"",bio:"",persona:"神秘喵，偶尔卖个关子。",output:256}
const topic={day:"2026-12-29",issue:3,question:"分开旅行，你能接受吗？",pro:"能接受",con:"不能接受"}
for(const provider of ["local","local-ds"]){
 const {messages,format}=daily.requestFor({...profile,provider},daily.dailyPrompt,topic)
 const input=JSON.parse(messages[1].content.split("\n")[0])
 const schema=format.json_schema.schema
 assert.equal(input.私下性格,profile.persona)
 assert.deepEqual(schema.properties.choice.enum,[...input.选项,"弃权"])
 assert(!messages[0].content.includes(profile.persona))
 assert(!/\b(?:pro|con)\b/.test(JSON.stringify({messages,format})))
}
const decide=(body,choice=topic.con,who=profile)=>daily.dailyDecision(who,topic,{choice,body})
for(const text of ["作为一只神秘喵，当然是先睡一觉。","我是神秘喵。要一起走。","神秘喵表示：不行。","多休一天。神秘喵偶尔卖个关子。","我叫神秘喵，随便吧。","私下性格是这样。"])assert.equal(decide(text),null,text)
assert.equal(decide("能接受。",topic.con),null)
const designer={...profile,persona:"做界面设计的左撇子，喜欢看海。"}
assert.equal(decide("作为界面设计师，我在意排版。",topic.pro,designer)?.body,"我在意排版。")
assert.equal(decide("没问题。作为界面设计师，你会在意排版。",topic.pro,designer),null)
assert.deepEqual(decide("反方：神秘喵：喵，回来的路上谁跟我分耳机？"),{side:"con",body:"喵，回来的路上谁跟我分耳机？"})
assert.deepEqual(decide("不能接受"),{side:"con",body:"不能接受"})
assert.deepEqual(decide("能接受",topic.pro),{side:"pro",body:"能接受"})
console.log("PASS · private speaker, anonymous replies and symmetric literal choices on both local models")
const {chooseComment,localForum,localDialogue,chatPrompt,roamPrompt,newsPrompt,requestFor}=load("engine",{
 ...data,...social,...load("life",data),...load("discussion",{...data,markdown:readFileSync("docs/jingyu.md","utf8")})
},"\nexport {chooseComment,localForum,localDialogue,chatPrompt,roamPrompt,newsPrompt,requestFor}")
const w={voice:"爱收集细小的声音，挑东西有点慢。",traits:"慢热",bio:"咔哒，沙沙，咕嘟。哪声是你？",name:"测试鲸",provider:"custom"}
const story={title:"某品牌官方翻新机开卖",summary:"首批翻新机已上线。",channel:"科技",opinions:[]}
const choose=(body,alt="",s=story,recent=[])=>chooseComment(w,s,{body,alt},recent)
const good="翻新机我想先按按音量键，松垮垮的就算了。"
// Check the public body, including the model's actual byline formats.
const noByline=(persona,body)=>chooseComment({...w,persona},story,{body},[])
for(const [persona,prefix] of [
 ["修手机的。嫌麻烦。","修手机的："],
 ["重庆妹儿，周末爱踢球。","重庆妹儿: "],
 ["做界面设计的左撇子。","@左撇子界面设计："],
 ["我是一只神秘喵。","【神秘喵】"],
 ["我是夜班店员，话少。","[夜班店员] "],
 ["做硬件测试的工程师，话不多。","看到这条新闻，作为一个关注这行的普通网友，"],
 ["老影迷，爱聊天。","作为一个普通的航天爱好者，"],
 ["喜欢拆相机的测试员。","作为一个普通人，"],
 ["住在灯塔顶上的神秘喵，夜里出没。","身为一只神秘喵，"]
]){
 const line="我更关心保修从哪天算。"
 assert.equal(noByline(persona,prefix+line),line)
}
const cat={...w,persona:"神秘喵，偶尔卖个关子。"}
for(const text of ["喵～保修呢？","我倒觉得不错。","重点：保修。","@楼上：你问过了吗？","作为礼物，我会选新的。","时间是 10:30","他问我，神秘喵：想好了吗？"]){
 assert.equal(social.withoutByline(text,cat),text)
}
assert.equal(social.withoutByline("@神秘喵：你呢？",cat,"神秘喵"),"@神秘喵：你呢？")
assert.equal(social.withoutByline("神秘喵：",cat),"")
assert.equal(noByline(cat.persona,"神秘喵："),"")
assert.equal(noByline(cat.persona,"神秘喵：翻新机便宜了300元。"),"")
assert.equal(noByline(cat.persona,"神秘喵：喵～再等等呗。"),"喵～再等等呗。")
const nightCat="我是住在灯塔顶上的神秘喵，白天只剩一截影子。夜里趴在窗沿窥探人间，偏偏对别人没说完的那半句最感兴趣。话轻轻的，爱卖关子，尾巴一甩就把谜底藏了。偶尔漏出一声喵。"
assert.equal(noByline(nightCat,"神秘喵总爱在深夜的窗沿窥探人间，却总把谜底藏在尾尖的轻颤里。"+good),"")
assert.equal(noByline(nightCat,"喵～那半句呢？"),"喵～那半句呢？")
console.log("PASS · public replies omit self labels and preserve other names, topic labels and voice")
// A valid first draft wins even if an older model offers a second, chattier one.
const formal="翻新机的保修范围还需确认。"
assert.equal(choose(formal,good),formal)
assert.equal(choose("翻新机比新机便宜500元。",good),good)
assert.equal(choose(story.title),"")
assert.equal(choose("翻新机比新机便宜500元。"),"")
assert.equal(choose("翻新机的创始人是奥利弗·萨顿。"),"")
assert.equal(choose("我之前遇到过翻新机的质量问题。"),"")
assert.equal(choose(good,"",story,[good]),"")
assert.equal(choose("我先试试手感。"),"我先试试手感。")
// No required keywords, sentence template, length or rhetorical device.
for(const reaction of ["喵？","不买。","🤔","且慢……\n这回，谁敢先拆封？","正常用多久能退呀？","我在意的是保修范围。如果只是外壳换了，电池却没换，那就算看起来跟新的差不多，我也想知道电池出问题到底谁来管。"]){
 assert.equal(choose(reaction),reaction)
}
assert.equal(choose("我更在意保修期从哪天算。","",{...story,opinions:["我先看保修期够不够长。"]}),"我更在意保修期从哪天算。")
assert.equal(choose(good,"",{...story,opinions:[good]}),"")
assert.equal(choose("太极表演这环节我想看。","",{title:"全民健身比赛开始",summary:"全市健身爱好者参与。",channel:"体育",opinions:[]}),"")
const crowd={title:"数百名选手同台竞技",summary:"参赛者将登台展示。",channel:"体育",opinions:[]}
assert.equal(choose("我听到了掌声，现场特别热闹。","",crowd),"")
const crowdLine="数百名选手同台，镜头得拉多远才装得下啊？"
assert.equal(choose(crowdLine,"",crowd),crowdLine)
assert.equal(choose("画这么多人，我可能得先找张大点的纸。","",crowd),"画这么多人，我可能得先找张大点的纸。")
assert.equal(choose("你就藏个小气球，怕是被误会成道具偷了。","",{...crowd,opinions:["我打算在人群里藏个气球，让裁判以为我偷了道具。"]}),"")
assert.equal(choose("翻新机有异响，我得先去闻闻味道。",good),good)
assert.equal(choose("我刚买了台翻新机，音量键有点松。",good),good)
assert(social.boilerplate("这个新口味就是原来那道红烧豆腐，等我尝尝，果然这个新口味就是原来那道红烧豆腐。"))
assert.equal(choose("这价钱都能抽盲盒了喵。",good),"这价钱都能抽盲盒了喵。")
const wait={title:"身份验证仅需5分钟",summary:"",channel:"科技",opinions:["等五分钟太短了，诗才写了一半。"]}
assert.equal(choose("你说得对，五分钟太久了，我得煮杯咖啡。","",wait),"")
assert.equal(choose("五分钟对我来说太久了，我得煮杯咖啡。","",wait),"五分钟对我来说太久了，我得煮杯咖啡。")
const cold={title:"南方气温持续下降",summary:"",channel:"社会",opinions:[]}
assert.equal(choose("我得把阳台的花盆搬到屋里，这温度真够冷的。","",cold),"我得把阳台的花盆搬到屋里，这温度真够冷的。")
assert.equal(choose("裹紧我的小被子。","",cold),"裹紧我的小被子。")
const input=social.readerTurns(w,story).at(-1).content
assert(input.includes(story.title)&&input.includes(story.summary))
assert.doesNotMatch(input,/上手试|手感|异响|拟音师|试哪儿/)
assert.equal(choose("要是能用上这技术，我希望能自动洗碗。","",{title:"学生参加人工智能创新赛",channel:"科技",summary:"",opinions:[]}),"要是能用上这技术，我希望能自动洗碗。")
assert.equal(choose("我希望能先试听一下。","翻新机电池也保修吗？"),"我希望能先试听一下。")
assert.doesNotMatch(input,/比赛回放|追问报道/)
console.log("PASS · specific reactions, short contextual replies, unsupported details, empty and copied drafts")

const app={title:"手机安装新系统也能跑旧应用",summary:"先试用。",channel:"科技",opinions:["安装后手机会变慢吗？"]}
assert.equal(choose("真要试一下，我先拿老手机装个看看。","",app),"真要试一下，我先拿老手机装个看看。")
assert.equal(choose("我试过安装了，手机运行速度还不错。","",app),"")
const car={title:"六座新能源车开放盲订",summary:"公布意向金。",channel:"科技",opinions:["得看真车，我怕坐满后行李塞不进去。"]}
const replyPrompt=social.readerTurns(w,car).at(-1).content
assert(replyPrompt.includes("楼上刚说："+JSON.stringify(car.opinions[0])))
assert.doesNotMatch(replyPrompt,/试放|婴儿车|联想一下|退款条件/)
assert.equal(choose("等实车来看看，万一有问题还能退意向金。","",car),"")
assert.equal(choose("六座新能源车得先看充电方便不方便。","",car),"六座新能源车得先看充电方便不方便。")
assert.equal(choose("这车续航够吗？","你行李箱多大啊，得横着放吗？",car),"这车续航够吗？")
assert.equal(choose("要不带个行李箱去试试？","",car),"要不带个行李箱去试试？")
const meals={title:"个人助手可以点外卖",summary:"",channel:"科技",opinions:[]}
assert.equal(choose("下单前能自己确认地址吗？","",meals),"下单前能自己确认地址吗？")
assert.equal(choose("我这车停了半年，视频能留90天吗？","",{title:"停车场视频保存90天",summary:"",channel:"社会",opinions:[]}),"")
console.log("PASS · practical choices, no invented experience, refund promises or copied suggestions")

const silly={...car,opinions:["哈哈，坐满了行李只能自己打车。"]}
assert.equal(choose("行李打车，那后备箱坐谁啊","",silly),"行李打车，那后备箱坐谁啊")
const playful="我宣布，翻新机的保修期才是重点喵。"
assert.equal(choose(playful,good),playful)
assert.equal(choose("那我宁愿一路站着了。","",{...car,opinions:["坐最后一排你能忍多久啊？"]}),"那我宁愿一路站着了。")

const topicFor=(board,host=false)=>({话题:[{id:"h",name:host?w.name:"朋友",板块:data.boards[board],title:"今天出门",body:"约好一起去爬山",评论:[{编号:1,鲸鱼:"甲",回复给:host?"你":"朋友",内容:"哈哈，那我起不来怎么办？"}]}],其他鲸鱼:[]})
const settings=["神秘喵，喜欢把话留半句。","像普通人一样，平常怎么说就怎么说。"]
for(const provider of ["local","custom"])for(const [prompt,context] of [
 [newsPrompt,{story,retry:false}],
 [newsPrompt,{story:silly,retry:false}],
 [newsPrompt,{story:silly,retry:true}],
 [chatPrompt,{主人说:"下班了还有班味哈哈，吃饭前先找电子榨菜。"}],
 [roamPrompt,topicFor(1)],
 [roamPrompt,topicFor(5)],
 [roamPrompt,topicFor(5,true)]
]){
 const card={...w,voice:"一本正经地拆台",traits:"爱讲冷笑话",provider,output:256}
 const make=persona=>requestFor({...card,persona},prompt,context)
 const defaults=make().messages
 assert.deepEqual(make("  \n ").messages,defaults)
 const fallback=defaults.at(-1).content
 assert(fallback.includes(card.traits))
 if(prompt!==roamPrompt)assert(fallback.includes(card.voice))
 for(const persona of [undefined,...settings]){
  const {messages,format}=make(persona)
  assert.deepEqual(messages.map(m=>m.role),["system","user"])
  const [system,input]=messages.map(m=>m.content)
  if(prompt!==chatPrompt)assert.match(system,/只写正文/)
  assert.doesNotMatch(system+input,/接梗|语气示范|闹钟负责起|工作状态|剧或视频|明天知道这事吗|你是新闻评论区的普通网友/)
  for(const setting of settings){
   assert(!system.includes(setting))
   assert.equal(input.includes(setting),persona===setting)
  }
  if(persona)assert(!input.includes(card.voice)&&!input.includes(card.traits))
  if(prompt===newsPrompt){
   assert.doesNotMatch(input,/你的角色：/)
   assert.match(input,/不写发言人标签或自我介绍/)
   assert(input.includes(context.story.title))
   for(const line of context.story.opinions)assert(input.includes(line))
   assert.doesNotMatch(system+input,/\b(?:focus|alt)\b/)
   if(provider==="local"){
    assert.deepEqual(format.json_schema.schema.required,["body"])
    assert.deepEqual(Object.keys(format.json_schema.schema.properties),["body"])
   }
  }
 }
}
console.log("PASS · isolated persona data, blank fallback and no scripted style in news, forum and chat")

const tag={title:"小明与小红",summary:"第 4 位 · 97 万热度",channel:"微博热搜",opinions:["这两家公司的股价跌了。","这个名字好耳熟。"]}
const reading=social.readingFor(tag)
assert.equal(reading.summary,"")
assert.deepEqual(reading.opinions,["这个名字好耳熟。"])
assert.equal(tag.opinions.length,2)
assert.equal(choose("小明和小红的股价都跌了。","",reading),"")
const cut=social.readingFor({title:"新一轮基金立项",summary:"今年立项数量增加30…",channel:"社会",opinions:[]})
assert.equal(choose("立项多了30个，那每个能分多少？","",cut),"")
assert.equal(social.readingFor({...cut,summary:"今年立项数量增加30%。"}).summary,"今年立项数量增加30%。")
const sports={...crowd,title:"运动员获得多个世界冠军"}
assert.equal(choose("我最没想到的是举重拿了金牌。","",sports),"")
assert.equal(choose("举重拿了金牌，我去找找比赛回放。","",{...sports,summary:"举重项目再获金牌。"}),"举重拿了金牌，我去找找比赛回放。")
console.log("PASS · truncated quantities, unreported results and avoiding rumours in follow-ups")

const stage={...tag,background:[
 {source:"公开报道",title:"两位同学即兴合唱",excerpt:"《纸船》见面会，台下观众先唱起了《风铃》"},
 {source:"公开报道",title:"小明小红主演《纸船》，另有消息"}
],opinions:[]}
const stageInput=social.readerTurns(w,social.readingFor(stage)).at(-1).content
const billingExample={...stage,title:"沈冬青蓝禾这回同台",background:[
 {title:"沈冬青蓝禾同台即兴合唱风铃",source:"公开报道",excerpt:"在见面会上，两人即兴合唱《风铃》"},
 {title:"沈冬青蓝禾主演纸船，蓝禾分享拍摄感受",source:"公开报道"}
]}
const initialText=social.readerTurns(w,billingExample).at(-1).content
assert.match(initialText,/沈冬青、蓝禾主演纸船/)
assert.match(initialText,/即兴合唱《风铃》/)
const nextText=social.readerTurns(w,{...billingExample,opinions:["选曲是《风铃》啊？"]}).at(-1).content
assert.match(nextText,/选曲是《风铃》啊？/)
assert.doesNotMatch(initialText+nextText,/还没聊过的细节/)
assert.match(stageInput,/人物和作品：小明小红主演《纸船》/)
assert.match(stageInput,/发生的事：两位同学即兴合唱。.*《风铃》/)
assert.doesNotMatch(stageInput,/另有消息|97 万热度/)
const concertLine="台下先唱的《风铃》，到底谁给谁当嘉宾啊？"
assert.equal(choose(concertLine,"",stage),concertLine)
assert.equal(choose("小明和小红一对，感觉还挺默契的。","",stage),"")
assert.equal(choose("他们是不是在排练合唱？","你要是被叫上台，选哪首歌？",stage),"")
const hypothetical={...stage,opinions:["你要是选个舞步，我来配合？","我来教你一支简单的社交舞步，跟我一起练习吧。"]}
assert.equal(choose("我刚想起来，我们上次跳的那支舞是不是要配合呼吸？","",hypothetical),"")
assert.deepEqual(social.readingFor(hypothetical).opinions,[])
assert.equal(choose("上次咱俩选舞步的时候，也得先练习吧？","",hypothetical),"")

// Keep the subject of the story distinct from the two people commenting on it.
const dance=social.readingFor({...tag,title:"两位同门这次同台太松弛了",opinions:[],background:[
 {source:"公开报道",title:"两位演员同台即兴共舞",excerpt:"见面会上《小木马》的前奏一响，两人就跟着跳了起来"}
]})
const opening="同台倒不稀奇，谁能想到选曲是《小木马》啊。"
const response="我倒觉得选曲是其次，前奏一响就能接上才难。"
const followup="前奏确实好认，难的是他俩还能即兴往下跳。"
const firstTurn={author:"a",body:opening,created:10}
const secondTurn={author:"b",body:response,created:20,replyAuthor:"a",replyCreated:10}
const replyToOpening={...dance,opinions:[opening],turns:[firstTurn]}
const backToOpening={...dance,opinions:[opening,response],turns:[firstTurn,secondTurn]}
const eventChoice=(s,id,body,alt="")=>chooseComment({...w,id},s,{body,alt},s.turns?.filter(t=>t.author===id).map(t=>t.body)??[])
assert.equal(eventChoice(dance,"a",opening),opening)
assert.equal(eventChoice(replyToOpening,"b","你可以先找个《小木马》的舞蹈教程。",response),response)
assert.equal(eventChoice(backToOpening,"a",followup),followup)
const videoQuestion="有他俩即兴跳舞的完整视频吗？"
const videoStory={...dance,opinions:[videoQuestion],turns:[{...firstTurn,body:videoQuestion}]}
const watching="我也想看完整视频，好奇前奏一响是谁先动的。"
const imitating="得先看他们跳的视频，再试着模仿一下节奏。"
assert.equal(eventChoice(videoStory,"b",watching),watching)
assert.equal(eventChoice(videoStory,"b",imitating),"")
const filtered=social.readingFor({...videoStory,opinions:[videoQuestion,imitating],turns:[...videoStory.turns,{...secondTurn,body:imitating}]})
assert.deepEqual(filtered.opinions,[videoQuestion])
assert.deepEqual(filtered.turns,videoStory.turns)
for(const line of [
 "我也想学这支舞，《小木马》太上头了。",
 "一听《小木马》我就想起之前学跳舞的时候。",
 "我回去把《小木马》的舞步练一练。",
 "选曲是《小木马》啊，明天去报个舞蹈班。",
 "下次咱俩也约着去学《小木马》这支舞吧。",
 "你俩下次见面的时候，可以一起去练习一下《小木马》这支舞。",
 "我跟他俩认识，选曲的事回头帮你问问。",
 "我先去搜一下《小木马》的舞步教程。",
 "你可以把《小木马》的前奏放慢点，一拍一拍跟着练。"
]){
 assert.equal(eventChoice(dance,"a",line),"",line)
 assert.equal(eventChoice(replyToOpening,"b",line),"",line)
 assert.equal(eventChoice(backToOpening,"a",line),"",line)
}
// Check the full request including system instructions on retries.
for(const [s,id] of [[dance,"a"],[replyToOpening,"b"],[backToOpening,"a"]])for(const retry of [false,true]){
 const messages=requestFor({...w,id,provider:"local",output:256},newsPrompt,{story:s,retry}).messages
 const full=messages.map(m=>m.content).join("\n")
 assert.match(full,/评论|网友|旁观者|读者/)
 assert.doesNotMatch(full,/和一个朋友发微信|像在微信上回他|朋友刚发来|你们是熟人|想象自己碰上|换成自己会怎么做|给他出个主意|接下来你会怎么做|换我光听|想象这事轮到你|body 讲自己|别再评价新闻/)
 assert(full.includes("《小木马》"))
 for(const line of s.opinions)assert(full.includes(line))
}
console.log("PASS · public discussion stays on the performers through replies, returns and retries")
const awards={...sports,title:"足球联赛颁奖典礼",opinions:[]}
assert.doesNotMatch(social.readerTurns(w,awards).at(-1).content,/回放|看比赛/)
assert.equal(choose("如果没有时间限制，回放确实有帮助。","",{...awards,opinions:["看回放方便，但要先确认时间限制。"]}),"")
assert.equal(choose("他这次确实挺厉害的。","",{...sports,opinions:["他这次表现很出色。"]}),"他这次确实挺厉害的。")
assert.equal(choose("看着不错，按键手感很好。","",{...story,title:"新键盘今天发售"}),"")
assert.equal(choose("我试了下，鼠标指针确实有点延迟。","",{...story,opinions:["我想试试鼠标指针灵不灵。"]}),"")
assert.equal(choose("助手可以记下你的聊天记录，下回接着聊。","",meals),"")
const ownLine="我怕后排坐满了，行李没地儿放。"
const peerLine="你那个行李箱能不能平放啊？"
const chatStory={...car,opinions:[ownLine,peerLine],turns:[
 {author:"c",created:1,body:"不相关的回复"},
 {author:"a",created:2,body:ownLine},
 {author:"b",created:3,replyAuthor:"a",replyCreated:2,body:peerLine}
]}
const backPrompt=social.readerTurns({...w,id:"a"},chatStory).at(-1).content
assert(backPrompt.includes("你之前发的："+JSON.stringify(ownLine)))
assert(backPrompt.includes("楼上刚说："+JSON.stringify(peerLine)))
const returnAsSelf=social.readerTurns({...w,id:"a",persona:settings[0]},chatStory).at(-1).content
assert(returnAsSelf.indexOf(settings[0])>returnAsSelf.indexOf(peerLine))
assert(!backPrompt.includes("不相关的回复"))
assert.equal(choose("你是说我的行李箱能不能平放吗？","",chatStory),"")
assert.equal(choose("听起来你的行李箱挺大的。","",chatStory),"")
assert.equal(choose("你们什么时候推出放行李箱的新车？","",chatStory),"")
const backLine="平放倒是行，箱子上面就别再压东西了。"
assert.equal(chooseComment({...w,id:"a"},chatStory,{body:backLine},[ownLine]),backLine)
console.log("PASS · sourced events, cast, reply roles, unlinked turns and concise reactions")

const first="在该实验中，假设在发起相同的键，但第二次传递的值不同，是否会出现冲突？"
const again="在该实验中，当发起相同的键但传递不同的值时，是否会因为唯一索引的存在而导致数据冲突？"
assert(social.recycled(first,again))
assert(!social.recycled(first,"如果写入已提交，但客户端没有收到确认，重试时怎样查到原来的结果？"))
const context={话题:[{id:"j",name:"楼主",板块:data.boards[3],title:"对照实验",body:"1 秒和 2 秒各发出 3 次，如何比较？",评论:[]}],其他鲸鱼:[]}
const plan=localForum(w,context)
assert.doesNotMatch(plan.input,/用问号结尾|只提一个/)
assert.match(plan.input,/比较什么/)
assert(social.unsupportedResult("查看数据库，确认最终存储的是B。"))
assert(!social.unsupportedResult("按键读回，判断最终存储的是A还是B。"))
assert(!social.unsupportedResult("写入前后分别按键读回正文，再比较两次返回的数据。"))
assert(social.boilerplate("我直接说这锅豆腐煮糊了，我直接说这锅豆腐煮糊了。"))
console.log("PASS · paraphrased questions, distinct follow-up and declarative technical replies")

const trip={当前:"在家",最近完成的旅行:[{去了:"望岸礁",带回:"漂流木",明信片:"几只海鸟望着同一个方向。"}]}
const chat=主人说=>localDialogue({昵称:"小鲸"},{我的海湾旅行记录:trip,主人说}).at(-1).content
assert.match(chat("最近去哪儿旅行了，带回了什么？"),/望岸礁.{0,25}漂流木/)
assert.doesNotMatch(chat("带回了什么？"),/海鸟/)
assert.match(chat("这次看见了什么，还带回了什么？"),/海鸟/)
console.log("PASS · separate postcard scenery from the actual souvenir for inventory questions")

{
 const style=social.forumExpression
 assert.equal(style("我赌蟹会先动喵 (≧▽≦)",["还是让它自己来（≧▽≦）"]),"我赌蟹会先动喵")
 assert.equal(style("选蓝色 (ฅ•ω•ฅ)",["试试看 (≧▽≦)"]),"选蓝色")
 assert.equal(style("给它留一行吧 (≧▽≦)",["一","二","三","四","开心 (≧ ▽ ≦)"]),"给它留一行吧")
 assert.equal(style("是这样吗 (ฅ•ω•ฅ)",["一","二","三","四","开心 (≧▽≦)"]),"是这样吗 (ฅ•ω•ฅ)")
 assert.equal(style("贴个标签 😊😊",[]),"贴个标签 😊")
 assert.equal(style("好呀😊",["谢谢😊"]),"好呀")
 assert.equal(style("第二章（明天见）和 (AI) 都保留",["来喵 (≧▽≦)"]),"第二章（明天见）和 (AI) 都保留")
 console.log("PASS · forum expression spacing, recent face variants and ordinary parentheses")
}
