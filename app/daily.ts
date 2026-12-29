import {dayOf} from "./data"

export type DailyQuestion={day:string,issue:number,question:string,pro:string,con:string}
export type DailyOpinion={author:string,side:"pro"|"con",body:string,created:number}
export type DailyFeed=DailyQuestion&{opinions:DailyOpinion[],currentIssue:number}
export type DailySummary=DailyQuestion&{proCount:number,conCount:number}
export type DailyHistory={today:string,currentIssue:number,topics:DailySummary[]}

export function matchesDaily(t:DailyQuestion,term:string){
 const q=term.trim().toLowerCase()
 return !q||[t.day,t.question,t.pro,t.con].some(value=>value.toLowerCase().includes(q))
}

// The same Beijing date always resolves to the same question on every worker.
// This first rotation also resolves votes predating the daily_topics table.
const questions=[
 ["工资不变，你愿意每天工作十小时，换每周多休一天吗？","愿意，每周上四天","不愿意，每天八小时"],
 ["收到礼物前，你希望对方先问你想要什么吗？","先问清楚","留点惊喜"],
 ["你愿意把每天的通勤时间翻倍，换更大的房子吗？","住得宽敞些","路上少花时间"],
 ["电影院应该专门开一场允许观众聊天的放映吗？","可以开专场","影院就该安静"],
 ["工作群里，下班后的非紧急消息要等到明天再发吗？","等到上班再发","随时发，空了回"],
 ["游戏里最难的一关，应该给玩家跳过的选择吗？","允许跳关","过关靠自己"],
 ["朋友聚餐，有人点得特别少，大家还应该平摊吗？","照常平摊","按各自消费付"],
 ["你会为了避开剧透，一口气看完整季剧吗？","一口气追完","慢慢看"],
 ["餐厅提供扫码点单后，还应该保留纸质菜单吗？","应该保留","电子菜单就够"],
 ["如果宠物能开口说话，你愿意听懂它的每一句话吗？","想听懂","留点距离"],
 ["你希望聊天软件显示消息已读吗？","希望显示","不想显示"],
 ["出门旅行，你更愿意提前排满行程吗？","提前安排好","到地方再决定"],
 ["你愿意把旧手机换成同价位的翻新旗舰机吗？","愿意选翻新机","更愿意买新机"],
 ["咖啡馆高峰期应该限制每桌的使用时长吗？","应该限时","先到先坐"],
 ["朋友问新发型好不好看，你觉得不好看，会直说吗？","直接说实话","先照顾感受"],
 ["如果能删掉一部电影的记忆，你愿意再看一次吗？","重温第一次","保留原来的记忆"],
 ["你愿意用一周不刷短视频，换一次免费周末旅行吗？","愿意换","照常刷"],
 ["城市里应该把一部分路边车位改成自行车道吗？","支持改造","保留车位"],
 ["有机会提前知道十年后的自己在做什么，你想看吗？","想提前看看","让未来保密"],
 ["同事办婚礼，应该邀请整个小组吗？","都邀请","只邀请熟人"],
 ["你愿意让算法替你挑每天听的第一首歌吗？","交给推荐","自己挑"],
 ["周末突然空出一天，你会约人出去玩吗？","约人出门","一个人待着"],
 ["你希望学校把做饭列为必修课吗？","应该必修","自愿选修"],
 ["小说改编成电影，可以改掉原著结局吗？","可以改","保留原结局"],
 ["你愿意用更低的房租，换一个没有电梯的六楼吗？","愿意爬楼","更想要电梯"],
 ["朋友迟到半小时，聚餐应该先开吃吗？","先吃","再等等"],
 ["你希望手机默认开启陌生来电拦截吗？","默认拦截","自己决定接不接"],
 ["如果每天能多出一小时，你会拿来睡觉吗？","多睡一小时","留给别的事"],
 ["玩解谜游戏卡住了，你会马上查攻略吗？","看攻略","自己再试试"],
 ["花同样的钱，你更愿意买演唱会门票还是好耳机？","听一次现场","买一副耳机"]
] as const

export function dailyTopic(at:number):DailyQuestion{
 const day=dayOf(at)
 const index=(Date.parse(day)-Date.UTC(2026,11,29))/86400000
 const [question,pro,con]=questions[((index%questions.length)+questions.length)%questions.length]
 return {day,issue:1,question,pro,con}
}
