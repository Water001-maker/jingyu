// Pure, server-clock-driven simulation. Public forum actions are never generated here.
export const minute = 60_000
export const hour = 60 * minute
export const equipment = ["轻装", "相机", "望远镜", "点心", "故事书", "礼物"] as const
export const finds = [
  ["彩虹贝", "汽水瓶", "泡泡珍珠"],
  ["旧望远镜", "漂流木", "信号旗"],
  ["黄铜齿轮", "发条鱼", "航海钟"],
  ["蓝晶石", "夜光水母", "深海珍珠"],
  ["黑曜石", "熔岩石", "小火山"],
  ["小海星", "嫩珊瑚", "月光贝"],
]
export const namesOfFinds = finds.flat()
export type Trip = {
  at: number
  back: number
  sea: number
  gear: number
  find: number
  verse: number
  weather: number
}
export type Card = {
  scene?: 1
  at: number
  sea: number
  verse: number
  gear: number
  find: number
  weather: number
  seen: boolean
  star: boolean
}
export type FriendQuote = { friendId: string; peer: string; at: number; moment?: string }
export type ForumQuote = { replyId: string; at: number; peer: string; title: string }
export type NewsQuote = { news: { url: string; author: string; created: number }; at: number; peer: string; title: string }
export type NewsExchange = {
  url: string; author: string; at: number; title: string; body: string; peer: string; mine: boolean
  parent: { author: string; body: string; at: number }
}
export type BayQuote = Pick<Card, "at" | "sea" | "find"> | ForumQuote | NewsQuote | FriendQuote
export type Visit = { id: string; at: number; until: number }
export type BayState = {
  start: number
  next: number
  away: Trip | null
  gear: number
  display: number
  viewedReturn?: number
  viewedForum?: number
  viewedNews?: number
  trips: number
  cards: Card[]
  visits: Visit[]
  finds: { at: number; n: number }[]
  log: { at: number; what: "出发" | "回家" | "入住" | "来访"; sea: number; find?: number; guest?: string }[]
}
export type BayResponse = { state: BayState; now: number; created: number; newsTurns?: NewsExchange[]; journal?: { total: number; date: string } }
export type BayUpdate = { kind: "pack" | "display" | "read" | "star" | "viewed" | "forum"; value: number; newsAt?: number; on?: boolean }
export type Contact = { id: string; since: number }
const day = 24 * hour
export const bayHour = (at: number) => Math.floor((at + 8 * hour) / hour) % 24
export function roll(key: string, max: number) {
  let n = 2166136261
  for (const c of key) n = Math.imul(n ^ c.charCodeAt(0), 16777619)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) % max
}
export function arrive(at: number): BayState {
  return {
    start: at,
    next: at + 15 * minute,
    gear: 0,
    display: -1,
    away: null,
    trips: 0,
    visits: [],
    cards: [{ at, sea: 0, verse: 0, gear: 0, find: -1, weather: 0, seen: false, star: false }],
    finds: namesOfFinds.map(() => ({ at: 0, n: 0 })),
    log: [{ at, what: "入住", sea: 0 }],
  }
}
export function weatherAt(id: string, at: number) {
  const r = roll(id + Math.floor((at + 8 * hour) / (4 * hour)), 12)
  if (r === 11 && (bayHour(at) >= 19 || bayHour(at) < 6)) return 0
  return r < 6 ? 0 : r < 9 ? 1 : r < 11 ? 2 : 3
}
export const weatherNames = ["晴朗", "多云", "小雨", "彩虹"]
function restUntil(at: number, id: string) {
  const h = bayHour(at)
  if (h >= 22 || h < 6) {
    const morning = Math.floor((at + 8 * hour) / day) * day - 8 * hour + (h >= 22 ? day : 0) + 7 * hour
    return morning + roll(id + morning, 65) * minute
  }
  return at
}
// One bounded catch-up after an absence. Never replays calls to models or writes posts.
export function advance(s: BayState, id: string, now: number, peers: Contact[]) {
  if (!s.away && s.next < now - 90 * day) s.next = now - 90 * day
  while ((s.away?.back ?? s.next) <= now) {
    const t = s.away
    if (!t) {
      const at = s.next,
        gear = s.gear,
        r = (salt: string, n: number) => roll(id + ":" + at + salt, n)
      const last = s.log.find((e) => e.sea)?.sea
      let sea = 1 + r("island", 6)
      if (sea === last) sea = (sea % 6) + 1
      const missed = finds.map((_, i) => i + 1).filter((x) => !s.finds.slice((x - 1) * 3, x * 3).some((f) => f.n))
      if (gear === 2 && missed.length) sea = missed[r("new", missed.length)]
      const find = (sea - 1) * 3 + (r("rare", 100) < (gear === 2 ? 32 : 12) ? 2 : r("shell", 2))
      const back = at + (s.trips ? 65 + r("duration", 116) : 35) * minute
      s.away = { at, back, gear, sea, find, verse: r("verse", 4), weather: weatherAt(id, at) }
      s.log.unshift({ at, what: "出发", sea })
      if (s.log.length > 60) s.log.pop()
      s.gear = 0
      continue
    }
    const { sea, back, gear, find, verse, weather } = t
    s.trips++
    s.away = null
    s.log.unshift({ at: back, what: "回家", sea, find })
    const f = s.finds[find]
    if (!f.n) f.at = back
    f.n++
    if (s.display === -1 && s.trips === 1) s.display = find
    if (s.trips === 1 || gear === 1 || gear === 4 || roll(id + "mail" + back, 100) < 65) {
      s.cards.unshift({ at: back, sea, find, gear, verse, weather, star: false, seen: false, scene: 1 })
      if (s.cards.length > 90) {
        const last = s.cards.map((c) => !c.star && !!c.sea).lastIndexOf(true)
        if (last > 0) s.cards.splice(last, 1)
      }
    }
    const eligible = peers.filter((p) => p.since <= back && p.id !== id)
    if (eligible.length && (gear === 5 || roll(id + "visitor" + back, 100) < 28)) {
      const guest = eligible[roll(id + "peer" + back, eligible.length)].id
      s.visits.unshift({ id: guest, at: back, until: back + 55 * minute })
      s.log.unshift({ at: back, what: "来访", sea: 0, guest })
    }
    s.next = restUntil(back + (gear === 3 ? 60 : 115 + roll(id + "nap" + back, 100)) * minute, id)
    s.log.length = Math.min(60, s.log.length)
    s.visits.length = Math.min(30, s.visits.length)
    if (s.next < now - 90 * day) s.next = now - 90 * day
  }
  return s
}
// The progress marker identifies a completed trip, never a device clock.
// Old saves with a previously opened latest letter need no new reminder.
export function pendingReturn(s: BayState) {
  const home = s.log.find(e => e.what === "回家")
  if (!home || home.at <= (s.viewedReturn ?? 0) || s.cards.some(c => c.at === home.at && c.seen)) return
  return home
}

export function changeBay(s: BayState, op: BayUpdate, now?: number) {
  if (!Number.isSafeInteger(op?.value)) return false
  const n = op.value
  if (op.kind === "pack" && n >= 0 && n < equipment.length) s.gear = n
  else if (op.kind === "display" && (n === -1 || s.finds[n]?.n)) s.display = n
  else if (op.kind === "forum") {
    // A stale tab must neither restore old reminders nor hide newer replies.
    const news = op.newsAt ?? 0
    if (now === undefined || n < 0 || n > now || !Number.isSafeInteger(news) || news < 0 || news > now || (!n && !news)) return false
    if (n) s.viewedForum = Math.max(s.viewedForum ?? 0, n)
    if (news) s.viewedNews = Math.max(s.viewedNews ?? 0, news)
  } else if (op.kind === "viewed") {
    if (!s.log.some(e => e.what === "回家" && e.at === n)) return false
    s.viewedReturn = Math.max(s.viewedReturn ?? 0, n)
  } else {
    const card = s.cards.find((c) => c.at === n)
    if (!card) return false
    if (op.kind === "read") {
      card.seen = true
      if (card.sea) s.viewedReturn = Math.max(s.viewedReturn ?? 0, n)
    }
    else if (op.kind === "star" && typeof op.on === "boolean") {
      if (op.on && !card.star && s.cards.filter((c) => c.star).length >= 30) return false
      card.star = op.on
    } else return false
  }
  return true
}
const subjects = ["泡泡", "灯塔", "水车", "水母", "火山", "海星"]
const atSea = [
  ["在追一串汽水泡泡", "想把彩虹藏进贝壳", "跟泡泡一起浮上水面"],
  ["在和灯塔对暗号", "在数礁石上的海鸟", "在听远处的钟声"],
  ["盯着水车转了好久", "在和发条鱼赛跑", "趴在船边看人修船"],
  ["跟着小水母慢慢游", "在看海底的星星", "在找会发光的河"],
  ["正在泡温泉", "在找暖乎乎的石头", "在等火山打个喷嚏"],
  ["在陪小海星发呆", "在等一颗椰子落水", "在和椰树的影子赛跑"],
]
export function bayStatus(s: BayState, id: string, now: number) {
  const guest = s.visits.find((v) => v.until > now)
  if (s.away) {
    const { at, sea, gear, verse } = s.away
    const elapsed = Math.max(0, now - at)
    const preparing = [
      "在跟小鱼问路",
      "在给相机擦镜头",
      "用望远镜找新岛屿",
      "在偷吃你装的点心",
      "在给小鱼翻故事书",
      "在给朋友挑回礼",
    ]
    const activity =
      elapsed < 10 * minute && gear
        ? preparing[gear]
        : gear === 1 && elapsed < 35 * minute
          ? "在等" + subjects[sea - 1] + "入镜"
          : gear === 4 && elapsed < 35 * minute
            ? "在给小鱼讲故事"
            : atSea[sea - 1][(verse + Math.floor(elapsed / (25 * minute))) % 3]
    return ["正在旅行", activity]
  }
  if (guest) return ["朋友来访", "和朋友一起看海"]
  const h = bayHour(now)
  if (h < 6 || h >= 22) return ["在家睡觉", "在梦里数星星"]
  const home = s.log.find(e => e.what === "回家")
  if (home?.find != null && now - home.at < 25 * minute) {
    const name = namesOfFinds[home.find]
    return ["旅行归来", s.display === home.find ? "在门口欣赏" + name : "在擦刚带回的" + name]
  }
  if (s.gear && s.next - now <= 15 * minute) return ["准备出门", "在检查行囊里的" + equipment[s.gear]]
  if (weatherAt(id, now) === 2) return ["在家休息", "在听雨滴敲打屋顶"]
  const light =
    h >= 19 ? "在等灯塔亮起来" : h >= 17 ? "在看晚霞飘过小屋" : h === 6 ? "在等第一缕阳光" : "正在小屋前晒太阳"
  return [
    "在家休息",
    [light, "在听浪花拍打码头", "正趴在水面上发呆", "在练习吐泡泡", "在整理今天的行囊"][
      roll(id + Math.floor(now / (25 * minute)), 5)
    ],
  ]
}
const lines = [
  [
    "这里的泡泡有汽水味。",
    "一颗泡泡在鼻尖停了好久。",
    "我把影子藏进泡泡，它又跑出来了。",
    "浪花把沙滩洗得亮晶晶的。",
  ],
  [
    "灯塔亮了一下，我也朝它眨了眨眼。",
    "礁石上的海鸟，今天都朝着同一个方向。",
    "站在礁石旁，能听见很远的钟声。",
    "我学会了看旗子猜风向。",
  ],
  [
    "码头上有一只会游泳的发条鱼。",
    "风车转了三圈，我才打完一个哈欠。",
    "船坞的叮当声，和我的心跳正好合拍。",
    "我在木桥下看人修船，差点忘了回来。",
  ],
  [
    "海沟里藏着一条会发光的河。",
    "今天遇见的水母，很像一盏小夜灯。",
    "海底安静得能听见气泡上楼。",
    "关掉灯，才发现星星也在水底。",
  ],
  [
    "火山打了个喷嚏，吓跑了三朵云。",
    "我找到一处温泉，泡得尾巴都软了。",
    "火山石还留着一点太阳的温度。",
    "这里的沙子是黑色的，浪花显得特别白。",
  ],
  [
    "今天的水很浅，连海星都在晒背。",
    "我绕着椰子树游了一圈，跟落叶赛跑。",
    "椰子掉进海里，扑通一声，像我小时候。",
    "浅滩上有串小脚印，一直走到海边。",
  ],
]
const endings = [
  "后来，泡泡飘到了云里，整片天都变甜了。",
  "等灯塔再眨三次眼，我就沿着亮光往家游。",
  "发条鱼把拧紧的时间，一点点还给了大海。",
  "我没开灯，让小水母给我领了一段路。",
  "等石头凉下来，我就把最后一点暖意捎给你。",
  "退潮以后，海星悄悄给沙滩盖了一枚星星印章。",
]
export function letter(c: Card) {
  if (!c.sea) return "小屋的钥匙藏在贝壳下面了。等我出门，就把一路上的小事写下来，寄回这里给你看。"
  // Unversioned cards keep the exact wording they had when delivered.
  if (c.scene === 1 && (c.gear === 1 || c.gear === 4)) {
    const line = lines[c.sea - 1][c.verse]
    const story = c.gear === 1
      ? "我举着你装的相机等了好久，终于拍到了" + subjects[c.sea - 1] + "。" + line
      : "我给小鱼念了你装的故事书，它们非要我再编一个结尾。" + line + endings[c.sea - 1]
    return story + "回家的路上还捡到了" + namesOfFinds[c.find] + "，带给你。"
  }
  return (
    lines[c.sea - 1][c.verse] +
    (c.gear === 4 ? endings[c.sea - 1] : c.gear === 1 ? "用你给的相机留住了这一刻。" : "") +
    "还带回了" +
    namesOfFinds[c.find] +
    "，放在小屋里等你。"
  )
}

// Only this coarse preference crosses the desktop bridge. Explicit tags take
// precedence over matches in free text. Mixed preferences use the balanced set.
export function petTemperament(voice = "", traits = "") {
  for (const text of [traits, voice]) {
    const calm = /慢热|害羞|内向|安静|沉稳|温柔|高冷|腼腆/.test(text)
    const lively = /活泼|外向|调皮|淘气|乐观|冒失|俏皮|热情/.test(text)
    const curious = /好奇|追问|探索|研究|技术控|爱较真|细心/.test(text)
    const matches = Number(calm) + Number(lively) + Number(curious)
    if (matches > 1) return "balanced"
    if (calm) return "calm"
    if (lively) return "lively"
    if (curious) return "curious"
  }
  return "balanced"
}

// The same activity drives the scenery, touch response and private chat.
// No inference or writes on a tap. A trip never reveals its future souvenir.
export function bayMoment(s: BayState, id: string, now: number, voice = "") {
  const [status, activity] = bayStatus(s, id, now)
  const trip = s.away
  const quiet = /安静|慢热|内向|害羞|沉稳|腼腆/.test(voice)
  const start = trip?.at ?? s.next
  const key = [start, status, activity, s.display, s.gear].join(":")
  const scene = (action: string, greeting: string, again: string, shy?: string) =>
    ({ key, status, activity, action, greeting: quiet && shy ? shy : greeting, again })
  if (status === "在家睡觉") return scene("sleep", "呼……", "Zzz…")
  if (status === "朋友来访") return scene("visit", "来呀，一起吹海风！", "给你也留了个位置。", "要一起看海吗？")
  if (trip) {
    const sea = trip.sea - 1
    if (trip.gear === 1 && now - trip.at < 35 * minute)
      return scene("camera", "嘘，等" + subjects[sea] + "入镜！", "拍好了给你看。", "镜头借我再用一会儿。")
    if (trip.gear === 4 && now - trip.at < 35 * minute)
      return scene("book", "讲到最精彩的地方啦！", "结尾留着，回家讲给你。", "轻一点，故事还没讲完。")
    if (now - trip.at < 10 * minute && trip.gear)
      return scene("pack", "你装的" + equipment[trip.gear] + "带上啦！", "回家再讲给你听。")
    const lines = [
      ["泡泡碰到鼻尖啦！", "啵，又破了一颗。"],
      ["灯塔在跟我打招呼！", "我也朝它眨了眨眼。"],
      ["听，齿轮咔哒咔哒。", "像不像钟表走路？"],
      ["小水母亮起来啦！", "我跟着它游一小段。"],
      ["这里的水暖乎乎的！", "尾巴尖也暖了。"],
      ["沙滩上有小脚印！", "一路通到椰子树下。"],
    ][sea]
    return scene("swim", lines[0], lines[1], "我在这儿，听得见。")
  }
  if (status === "旅行归来") {
    const find = s.log.find(e => e.what === "回家")?.find ?? s.display
    return scene("return", "快看我的" + namesOfFinds[find] + "！",
      s.display === find ? "摆在门口，回家就能看见。" : "要把它摆在门口吗？", "给你留了" + namesOfFinds[find] + "。")
  }
  if (status === "准备出门") return scene("pack", equipment[s.gear] + "，带好啦！", "我再数一遍行李。")
  if (activity.includes("雨")) return scene("rain", "听，雨在敲小屋。", "嗒，嗒嗒。")
  if (s.display >= 0 && roll(key, 2)) return scene("shelf", "门口的" + namesOfFinds[s.display] + "，好看吗？", "刚刚又看了一眼。")
  return scene("rest", "嘿，要一起看海吗？", "再摸一下就要打呼噜了。", "我往旁边挪一点。")
}
