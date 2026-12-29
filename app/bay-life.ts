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
  at: number
  sea: number
  verse: number
  gear: number
  find: number
  weather: number
  seen: boolean
  star: boolean
}
export type Visit = { id: string; at: number; until: number }
export type BayState = {
  start: number
  next: number
  away: Trip | null
  gear: number
  display: number
  trips: number
  cards: Card[]
  visits: Visit[]
  finds: { at: number; n: number }[]
  log: { at: number; what: "出发" | "回家" | "入住" | "来访"; sea: number; find?: number; guest?: string }[]
}
export type BayResponse = { state: BayState; now: number; created: number }
export type BayUpdate = { kind: "pack" | "display" | "read" | "star"; value: number; on?: boolean }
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
      s.cards.unshift({ at: back, sea, find, gear, verse, weather, star: false, seen: false })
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
export function changeBay(s: BayState, op: BayUpdate) {
  if (!Number.isSafeInteger(op?.value)) return false
  const n = op.value
  if (op.kind === "pack" && n >= 0 && n < equipment.length) s.gear = n
  else if (op.kind === "display" && (n === -1 || s.finds[n]?.n)) s.display = n
  else {
    const card = s.cards.find((c) => c.at === n)
    if (!card) return false
    if (op.kind === "read") card.seen = true
    else if (op.kind === "star" && typeof op.on === "boolean") {
      if (op.on && !card.star && s.cards.filter((c) => c.star).length >= 30) return false
      card.star = op.on
    } else return false
  }
  return true
}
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
      "在给海鸟念故事",
      "在给朋友挑回礼",
    ]
    const activity =
      elapsed < 10 * minute && gear
        ? preparing[gear]
        : atSea[sea - 1][(verse + Math.floor(elapsed / (25 * minute))) % 3]
    return ["正在旅行", activity]
  }
  if (guest) return ["朋友来访", "和朋友一起看海"]
  const h = bayHour(now)
  if (h < 6 || h >= 22) return ["在家睡觉", "在梦里数星星"]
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
  return (
    lines[c.sea - 1][c.verse] +
    (c.gear === 4 ? endings[c.sea - 1] : c.gear === 1 ? "用你给的相机留住了这一刻。" : "") +
    "还带回了" +
    namesOfFinds[c.find] +
    "，放在小屋里等你。"
  )
}
