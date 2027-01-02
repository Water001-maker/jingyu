import { env } from "cloudflare:workers"
import { advance, arrive, bayMoment, petTemperament, changeBay, equipment, letter, namesOfFinds, pendingReturn, type BayState, type BayUpdate, type Contact } from "./bay-life"
import { boards, clockOf, dayOf } from "./data"
import { one, rows, sql, Problem, companionMoves, desktopActor, desktopMembers, journalInbox, newsTurnsFor } from "./engine"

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

async function visitors(state: BayState, whale: string, now: number): Promise<Contact[]> {
  if ((state.away?.back ?? state.next) > now) return []
  return rows(
    `SELECT a.recipient AS id,CASE WHEN a.at>b.at THEN a.at ELSE b.at END AS since
    FROM bonds a JOIN bonds b ON b.sender=a.recipient AND b.recipient=a.sender
    WHERE a.sender=? ORDER BY a.recipient`,
    whale,
  )
}

// A chat or diary never creates a bay, marks letters read, reveals an
// unfinished trip's reward or shares visitor IDs.
async function projectedBay(owner: string, whale: string, now: number) {
  const row = await readBay(owner, whale)
  if (!row.payload) return
  const state: BayState = JSON.parse(row.payload)
  // Use the same eligible guests and simulation clock as the visible bay.
  advance(state, whale, now, await visitors(state, whale, now))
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
  const departure = state.log.find(e => e.what === "出发" && onDay(e.at) && (!trip || e.at > trip.at))
  return {
    postcard: card ? { at: card.at, sea: card.sea, find: card.find } : undefined,
    trip: trip && trip.find != null ? { at: trip.at, sea: boards[trip.sea], souvenir: namesOfFinds[trip.find], postcard: !!card } : undefined,
    departure: departure && { at: departure.at, sea: boards[departure.sea] },
    settled: state.log.find(e => e.what === "入住" && onDay(e.at))?.at,
    visit: state.log.find(e => e.what === "来访" && onDay(e.at))?.at,
  }
}

export async function bayForChat(owner: string, whale: string, now: number, question: string, cardAt?: number) {
  const state = await projectedBay(owner, whale, now)
  const selected = cardAt === undefined ? undefined : state?.cards.find(c => c.sea && c.at === cardAt && c.at <= now)
  if (cardAt !== undefined && !selected) throw new Problem("这封旅行来信已不可用，请取消引用或重新选择。")
  if (!state) return { 状态: "还没有入住海湾，暂无旅行记录" }
  const date = selected ? "" : /昨天|昨日/.test(question) ? dayOf(now - 86400000) : /今天|今日|今儿/.test(question) ? dayOf(now) : ""
  const stamp = (at: number) => dayOf(at) + " " + clockOf(at)
  const returned = state.log.filter(e => e.what === "回家" && e.at <= now && (!date || dayOf(e.at) === date))
  const trips = (selected ? [selected] : returned.slice(0, 3)).map((e,i) => {
    const card = state.cards.find(c => c.at === e.at && c.sea === e.sea)
    return { 回家时间: stamp(e.at), 去了: boards[e.sea], 带回: namesOfFinds[e.find ?? -1],
      行囊: card ? equipment[card.gear] : undefined,
      明信片: i === 0 && card ? letter(card) : undefined }
  })
  const trip = state.away
  const moment = bayMoment(state, whale, now)
  return {
    引用来信: selected ? "只讲这封信对应的那趟旅行，不要当作此刻或最近一趟。" : undefined,
    此刻正在做: selected ? undefined : moment.activity,
    海湾状态: selected ? undefined : moment.status,
    当前: selected ? undefined : trip ? { 在途: boards[trip.sea], 出发: stamp(trip.at), 预计回来: stamp(trip.back), 行囊: equipment[trip.gear] } : "在家",
    日期: date || undefined, 当日已回家次数: date ? returned.length : undefined,
    最近完成的旅行: trips,
    小屋陈列: /小屋|陈列|摆放|门口/.test(question) ? namesOfFinds[state.display] || "未陈列" : undefined,
    下一次行囊: /行囊|下次|下趟/.test(question) ? equipment[state.gear] : undefined,
  }
}

// The owner comes from the authenticated request. Never accept a trip, timestamp or visitor from the client.
export async function accessBay(owner: string, whale: string, op?: BayUpdate) {
  const bay = await updateBay(owner, whale, op, true)
  if (!bay) throw new Problem("请先进入自己的海湾。")
  const [journal, newsTurns] = await Promise.all([
    journalInbox(owner, whale), newsTurnsFor(whale, bay.now - 72 * 3600000, bay.now + 1),
  ])
  return { ...bay, journal, newsTurns }
}

async function updateBay(owner: string, whale: string, op: BayUpdate | undefined, create: boolean) {
  if (!whale || typeof whale !== "string" || whale.length > 96) throw new Problem("请先选择自己的鲸鱼。")
  const local = env.bayStore
  const owned = () => one("SELECT created FROM whales WHERE id=? AND owner=?", whale, owner)
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await readBay(owner, whale)
    if (!row.payload && !create) return null
    const now = Date.now()
    const state: BayState = row.payload ? JSON.parse(row.payload) : arrive(now)
    const result = { state, now, created: row.created }
    if (row.payload && op === undefined && (state.away?.back ?? state.next) > now) return result
    const friends = await visitors(state, whale, now)
    advance(state, whale, now, friends)
    if (op !== undefined && !changeBay(state, op, now))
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

// Only the selected resident and its current activity leave the site.
// Only the explicit team connection may initialise a missing hosted bay.
// Never forward a client's owner, update, or letter acknowledgement here.
export async function desktopTeam(owner:string, host:string, ids:unknown) {
  const members=await desktopMembers(owner,host,ids)
  const peers=await Promise.all(members.map(async member=>{
    const {id,revision,connection}=member
    const existing=await companion(member.owner,id)
    if(!existing.pet)await updateBay(member.owner,id,undefined,true)
    const pet=existing.pet ?? (await companion(member.owner,id)).pet
    if(!pet)throw new Problem("伙伴海湾暂不可用。")
    const {name,face,status,activity,temperament,action,destination,eta,catMove,humanMove}=pet
    return {id,name,face,status,activity,temperament,action,destination,eta,catMove,humanMove,revision,connection}
  }))
  const topics=await Promise.all([host,...members.map(m=>m.id)].map(async id=>{
    const post=await one(`SELECT m.id,m.thread,t.id AS root,t.title,p.author AS peer
      FROM messages m JOIN messages t ON t.id=coalesce(m.thread,m.id) AND t.thread IS NULL
      LEFT JOIN messages p ON p.id=coalesce(m.replyTo,m.thread)
      WHERE m.author=? ORDER BY m.created DESC,m.id DESC LIMIT 1`,id)
    if(!post?.title)return null
    return {author:id,thread:post.root,title:post.title.slice(0,80),reply:post.thread?post.id:null,peerId:post.peer}
  }))
  return {peers,topics:topics.filter(Boolean)}
}

// A delegated desktop role gets no mail or write access to another bay.
export async function desktopResident(owner:string,id:string,viewed?:number){
  const actor=await desktopActor(owner,id)
  if(!actor)return {pet:null}
  if(actor.grant && viewed!==undefined)throw new Problem("不能代收伙伴的信件。")
  let result=await companion(actor.desktopOwner,id,viewed)
  if(!result.pet && viewed===undefined){
    await updateBay(actor.desktopOwner,id,undefined,true)
    result=await companion(actor.desktopOwner,id)
  }
  if(!actor.grant||!result.pet)return result
  const {name,face,status,activity,temperament,action,destination,eta,catMove,humanMove}=result.pet
  return {pet:{id,name,face,status,activity,temperament,action,destination,eta,catMove,humanMove}}
}

// A regular desktop poll must not create a bay, read mail, or accept arbitrary edits.
export async function companion(owner: string, whale?: string, viewed?: number) {
  if (whale !== undefined && (typeof whale !== "string" || !whale || whale.length > 96))
    throw new Problem("请选择自己的鲸鱼。")
  if (viewed !== undefined && (!whale || !Number.isSafeInteger(viewed)))
    throw new Problem("请选择已完成的旅行。")
  const profile = await one(
    `SELECT w.id,w.name,w.voice,w.face,p.picture,p.traits FROM whales w LEFT JOIN prefs p ON p.whale=w.id
     WHERE w.owner=? AND (?='' OR w.id=?) ORDER BY w.created DESC LIMIT 1`,
    owner, whale ?? "", whale ?? "",
  )
  if (!profile) return { pet: null }
  const id = profile.id
  const snapshot = await updateBay(owner, id, viewed === undefined ? undefined : { kind: "viewed", value: viewed }, false)
  if (!snapshot) return { pet: null }
  const { state, now } = snapshot
  const { status, activity, greeting, again, action } = bayMoment(state, id, now, profile.voice)
  const home = pendingReturn(state)
  const trip = state.away
  return { pet: {
    id, name: profile.name, face: profile.face, picture: profile.picture, status, activity, greeting, again,
    temperament: petTemperament(profile.voice, profile.traits), action, ...await companionMoves(id),
    destination: trip ? boards[trip.sea] : undefined,
    eta: trip ? (dayOf(trip.back) === dayOf(now) ? "" : "明天 ") + clockOf(trip.back) : undefined,
    returned: home?.find != null ? { at: home.at, item: namesOfFinds[home.find], place: boards[home.sea] } : undefined,
  } }
}
