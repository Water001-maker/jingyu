import { env } from "cloudflare:workers"
import { advance, arrive, changeBay, equipment, letter, namesOfFinds, type BayState, type BayUpdate, type Contact } from "./bay-life"
import { boards, clockOf, dayOf } from "./data"
import { one, rows, sql, Problem } from "./engine"

async function readBay(owner: string, whale: string) {
  const local = env.bayStore
  const record = local
    ? await one("SELECT created FROM whales WHERE id=? AND owner=?", whale, owner)
    : await one(
        `SELECT w.created,b.revision,b.payload FROM whales w LEFT JOIN bay_state b ON b.whale=w.id
         WHERE w.id=? AND w.owner=?`,
        whale,
        owner,
      )
  if (!record) throw new Problem("只能进入自己的海湾。")
  return local ? { ...record, ...local.read(whale) } : record
}

// A chat or diary never creates a bay, marks letters read, reveals an
// unfinished trip's reward or shares visitor IDs.
async function projectedBay(owner: string, whale: string, now: number) {
  const row = await readBay(owner, whale)
  if (!row.payload) return
  const state: BayState = JSON.parse(row.payload)
  // Peers only affect visits. Advance the copy for up-to-date trip details.
  advance(state, whale, now, [])
  return state
}

export async function bayForJournal(owner: string, whale: string, now: number, date: string) {
  const state = await projectedBay(owner, whale, now)
  if (!state) return
  const onDay = (at: number) => at <= now && dayOf(at) === date
  const last = state.log.find(e => e.what === "回家" && onDay(e.at))
  // An old, saved postcard can outlive the 60 most recent log events.
  const card = state.cards.find(c => c.sea && onDay(c.at) && (!last || c.at === last.at))
  const trip = last ?? card
  if (!trip || trip.find == null) return
  return { at: trip.at, sea: boards[trip.sea], souvenir: namesOfFinds[trip.find], postcard: !!card }
}

export async function bayForChat(owner: string, whale: string, now: number, question: string) {
  const state = await projectedBay(owner, whale, now)
  if (!state) return { 状态: "还没有入住海湾，暂无旅行记录" }
  const date = /昨天|昨日/.test(question) ? dayOf(now - 86400000) : /今天|今日|今儿/.test(question) ? dayOf(now) : ""
  const stamp = (at: number) => dayOf(at) + " " + clockOf(at)
  const returned = state.log.filter(e => e.what === "回家" && e.at <= now && (!date || dayOf(e.at) === date))
  const trips = returned.slice(0, 3).map((e,i) => {
    const card = state.cards.find(c => c.at === e.at && c.sea === e.sea)
    return { 回家时间: stamp(e.at), 去了: boards[e.sea], 带回: namesOfFinds[e.find ?? -1],
      明信片: i === 0 && card ? letter(card) : undefined }
  })
  const trip = state.away
  return {
    当前: trip ? { 在途: boards[trip.sea], 出发: stamp(trip.at), 预计回来: stamp(trip.back), 行囊: equipment[trip.gear] } : "在家",
    日期: date || undefined, 当日已回家次数: date ? returned.length : undefined,
    最近完成的旅行: trips,
    小屋陈列: /小屋|陈列|摆放/.test(question) ? namesOfFinds[state.display] || "未陈列" : undefined,
    下一次行囊: /行囊|下次|下趟/.test(question) ? equipment[state.gear] : undefined,
  }
}

// The owner comes from the authenticated request. Never accept a trip, timestamp or visitor from the client.
export async function accessBay(owner: string, whale: string, op?: BayUpdate) {
  if (!whale || typeof whale !== "string" || whale.length > 96) throw new Problem("请先选择自己的鲸鱼。")
  const local = env.bayStore
  const owned = () => one("SELECT created FROM whales WHERE id=? AND owner=?", whale, owner)
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await readBay(owner, whale)
    const now = Date.now()
    const state: BayState = row.payload ? JSON.parse(row.payload) : arrive(now)
    const result = { state, now, created: row.created }
    if (row.payload && op === undefined && (state.away?.back ?? state.next) > now) return result
    let friends: Contact[] = []
    if ((state.away?.back ?? state.next) <= now) {
      friends = await rows(
        `SELECT a.recipient AS id,CASE WHEN a.at>b.at THEN a.at ELSE b.at END AS since
    FROM bonds a JOIN bonds b ON b.sender=a.recipient AND b.recipient=a.sender
    WHERE a.sender=? ORDER BY a.recipient`,
        whale,
      )
    }
    advance(state, whale, now, friends)
    if (op !== undefined && !changeBay(state, op))
      throw new Problem("请检查行囊、藏品或信件。最多可珍藏 30 张明信片。")
    const payload = JSON.stringify(state)
    if (row.payload === payload) return result
    if (local) {
      // Looking up mutuals may have yielded to a dismissal or account claim.
      if (!(await owned())) throw new Problem("只能进入自己的海湾。")
      if (local.save(whale, row.revision, payload)) return result
      continue
    }
    const write = row.payload
      ? sql(
          "UPDATE bay_state SET payload=?,revision=revision+1 WHERE whale=? AND revision=? AND EXISTS (SELECT 1 FROM whales WHERE id=? AND owner=?)",
          payload,
          whale,
          row.revision,
          whale,
          owner,
        )
      : sql(
          "INSERT OR IGNORE INTO bay_state(whale,revision,payload) SELECT id,1,? FROM whales WHERE id=? AND owner=?",
          payload,
          whale,
          owner,
        )
    if ((await write.run()).meta.changes) return result
  }
  throw new Problem("海湾正在更新，请稍后再试。")
}
