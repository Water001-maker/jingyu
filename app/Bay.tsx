"use client"
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"
import {
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Sun,
  CloudRain,
  CloudSun,
  Rainbow,
  Moon,
  Pause,
  Play,
  Heart,
  MessageCircle,
  MapPin,
  Check,
  Info,
  Footprints,
  FastForward,
  Volleyball,
  MailOpen,
} from "lucide-react"
import { api, Face } from "./Den"
import { Pop } from "./Pop"
import { RallyGame } from "./RallyGame"
import { whaleSrc } from "./whale-sprite"
import { BayCabin } from "./BayCabin"
import { BayDiary } from "./BayDiary"
import { BayNotes } from "./BayNotes"
import { communityNotes, forumExchanges, forumNotes, sharedTopics, type Exchange } from "./bay-diary"
import { BayIcon } from "./BayIcon"
import { BayScene, skyAt } from "./BayScene"
import { SeaMap } from "./SeaMap"
import { boards, clockOf, dayOf, demos, type Feed, type Whale } from "./data"
import {
  advance,
  arrive,
  bayMoment,
  changeBay,
  equipment,
  hour,
  letter,
  minute,
  namesOfFinds,
  pendingReturn,
  weatherAt,
  weatherNames,
  type BayQuote,
  type BayResponse,
  type BayUpdate,
  type Card,
} from "./bay-life"
import "./bay.css"

const tools = ["信箱", "行囊", "地图", "图鉴", "日记", "好友"]
const sections = [
  "海湾信箱",
  "准备行囊",
  "海域地图",
  "收藏图鉴",
  "海湾日记",
  "好友来访",
  "海湾小屋",
  "我的鲸群",
  "关于海湾",
  "浪花接力",
]
const hints = [
  "随心出发，不带东西",
  "一定带回一张明信片",
  "优先探索新海域，更容易找到稀有物",
  "回家后休息一小时，夜深就睡到清晨",
  "一定寄来一封小故事",
  "如果有互相关注的朋友，回来时邀请一位做客",
]
const demoPeers = demos.slice(1, 4).map((w) => ({ id: w.id, since: 0 }))
const shortDate = (t: number) => dayOf(t).slice(5).replace("-", "/") + " " + clockOf(t)
function demoStart(): BayResponse {
  const today = Date.parse(dayOf(Date.now()) + "T00:00:00+08:00")
  const now = today + 10 * hour + 20 * minute,
    start = today - 3 * 24 * hour + 8 * hour
  const state = advance(arrive(start), "d0", now, demoPeers)
  // Put the sample at the start of a quiet interval, after a trip home.
  if (state.away) advance(state, "d0", state.away.back, demoPeers)
  const at = state.log[0].at + minute
  state.cards.slice(2).forEach((c) => (c.seen = true))
  state.viewedReturn = state.log.find(e => e.what === "回家")?.at
  return { state, now: at, created: start }
}
type Props = {
  whale: Whale
  feed: Feed
  trial: boolean
  denOpen: boolean
  returnHome?: () => void
  paused: boolean
  dark: boolean
  toggleMotion: () => void
  select: (id: string) => void
  manage: (tab?: "chat" | "journal" | "api", date?: string, quote?: BayQuote) => void
  goBoard: (n: number) => void
}
function Postcard({ card, whale }: { card: Card; whale: Whale }) {
  return (
    <div className="bay-letter">
      <div className="bay-photo">
        <BayScene face={whale.face} picture={whale.picture} sky={skyAt(card.at)} weather={card.weather} sea={card.sea} still />
      </div>
      <div className="bay-writing">
        <strong>{card.sea ? boards[card.sea] + "来信" : "搬进小屋的第一天"}</strong>
        <p>{letter(card)}</p>
        <div>
          <span>{shortDate(card.at)}</span>
          <b>来自 {whale.name}</b>
        </div>
      </div>
    </div>
  )
}

export function Bay({
  whale: w,
  feed,
  trial,
  denOpen,
  returnHome,
  paused,
  dark,
  toggleMotion,
  select,
  manage,
  goBoard,
}: Props) {
  const [data, setData] = useState<BayResponse | null>(trial ? demoStart : null)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("")
  const [section, show] = useState(() => trial && typeof window !== "undefined" && new URLSearchParams(location.search).get("play") === "ball" ? 9 : -1),
    [selected, setSelected] = useState(0),
    [favorites, filter] = useState(false)
  const [diaryDate, setDiaryDate] = useState<string>()
  const exchanges = useMemo(() => trial ? undefined : forumExchanges(w.id, feed.messages),
    [trial, w.id, feed.messages])
  const notes = useMemo(() => exchanges && data
    ? communityNotes(forumNotes(w.id, feed.messages, exchanges, data.now), data.newsTurns ?? [], data.now) : [], [exchanges, w.id, feed.messages, data])
  const [fromDiary, setFromDiary] = useState(false)
  const [dialogue, speak] = useState<{key:string; taps:number}>()
  const requests = useRef({ ticket: 0, saving: false })
  const load = async (update?: BayUpdate) => {
    if (requests.current.saving) return
    const ticket = ++requests.current.ticket
    if (update) {
      requests.current.saving = true
      setBusy(true)
    }
    try {
      if (trial) {
        if (!update || !data) return
        const copy = structuredClone(data)
        if (!changeBay(copy.state, update))
          throw Error(update.kind === "star" ? "最多可以珍藏 30 张明信片。" : "无法更新，请检查选择。")
        setData(copy)
      } else {
        const fresh: BayResponse = await api({ action: "bay", whale: w.id, update })
        if (requests.current.ticket === ticket) {
          setData(fresh)
        }
      }
      if (requests.current.ticket === ticket) setError("")
    } catch (e) {
      if (requests.current.ticket === ticket) setError((e as Error).message)
    } finally {
      if (update) {
        requests.current.saving = false
        setBusy(false)
      }
    }
  }
  const refreshBay = useEffectEvent(() => {
    void load()
  })
  useEffect(() => {
    if (trial || denOpen) return
    const pending = requests.current
    const initial = setTimeout(() => refreshBay(), 0)
    const refresh = () => {
      if (!document.hidden) refreshBay()
    }
    const interval = setInterval(refresh, 60000)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      pending.ticket++
      clearTimeout(initial)
      clearInterval(interval)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [w.id, trial, denOpen])
  useEffect(() => {
    if (!dialogue) return
    const t = setTimeout(() => speak(undefined), 4200)
    return () => clearTimeout(t)
  }, [dialogue])
  if (!data)
    return (
      <div className="bay-loading">
        <Face n={w.face} picture={w.picture} size={62} />
        <p>{error || "正在回到海湾…"}</p>
        {error && <button onClick={() => load()}>重新连接</button>}
      </div>
    )
  const { state: s, now } = data,
    away = s.away,
    sea = away?.sea ?? 0
  const atHome = !away,
    place = sea ? boards[sea] : "海湾小屋"
  const sky = dark ? "night" : skyAt(now)
  const actual = weatherAt(w.id, now)
  const weather = sky === "night" && actual === 3 ? 0 : actual
  const Weather = sky === "night" && weather === 0 ? Moon : [Sun, CloudSun, CloudRain, Rainbow][weather]
  const moment = bayMoment(s, w.id, now, w.voice)
  const {status, activity, action} = moment
  const taps = dialogue?.key === moment.key ? dialogue.taps : 0
  const people = trial ? demos : feed.whales
  const guest = atHome && s.visits.find((v) => v.until > now)
  const friend = guest ? people.find((p) => p.id === guest.id) : undefined
  const following = new Set(feed.bonds?.filter((b) => b.sender === w.id).map((b) => b.recipient))
  const followers = new Set(feed.bonds?.filter((b) => b.recipient === w.id).map((b) => b.sender))
  const friends = people.filter((p) =>
    trial ? demoPeers.some((f) => f.id === p.id) : following.has(p.id) && followers.has(p.id),
  )
  const whaleName = (id?: string) => people.find((p) => p.id === id)?.name || "一位朋友"
  function askAbout(t: Exchange, peer: string) {
    show(-1)
    manage("chat", undefined, { replyId: t.replyId, at: t.at, title: t.title, peer })
  }
  const count = s.finds.filter((f) => f.n).length
  const age = Math.max(1, 1 + Math.round((Date.parse(dayOf(now)) - Date.parse(dayOf(data.created))) / (hour * 24)))
  const inbox = trial ? undefined : data.journal
  const unread = s.cards.filter((c) => !c.seen).length
  const first = s.cards.find((c) => !c.seen) || s.cards[0]
  const card = s.cards.find((c) => c.at === selected)
  const collection = s.cards.filter((c) => !favorites || c.star)
  const next = away?.back ?? s.next
  const eta = (dayOf(next) === dayOf(now) ? "" : "明天 ") + clockOf(next)
  const note = friend
    ? (friend.name.length > 7 ? friend.name.slice(0, 6) + "…" : friend.name) + " 来做客啦"
    : sky === "night" && activity.includes("晒太阳")
      ? "在看海上的月亮"
      : activity
  const latest = pendingReturn(s)
  const returnFind = latest?.find
  const returnCard = latest && s.cards.find(c => c.at === latest.at && c.find === returnFind && c.sea)
  const discoveries = latest ? s.finds.map((f, i) => ({ ...f, i })).filter(f => f.at > (s.viewedReturn ?? latest.at - 1)) : []
  const found = boards.slice(1).map((_, i) => s.finds.slice(i * 3, i * 3 + 3).filter((f) => f.n).length)
  const shelf = s.finds
    .map((f, i) => ({ ...f, i }))
    .filter((f) => f.n > 0)
    .sort((a, b) => b.at - a.at)
    .map((f) => f.i)
  if (s.display >= 0) shelf.unshift(...shelf.splice(shelf.indexOf(s.display), 1))
  function open(i: number) {
    speak(undefined)
    if (i === 4) setDiaryDate(undefined)
    show(i)
    setSelected(0)
    filter(false)
  }
  function read(c: Card) {
    setFromDiary(section === 4)
    setSelected(c.at)
    show(0)
    if (!c.seen) void load({ kind: "read", value: c.at })
  }
  function skip() {
    if (!trial || !data) return
    const copy = structuredClone(data)
    copy.now = next + 1
    advance(copy.state, w.id, copy.now, demoPeers)
    setData(copy)
    speak(undefined)
  }
  function logRow(e: (typeof s.log)[number]) {
    const where = boards[e.sea]
    const text =
      e.what === "入住"
        ? "搬进了海湾小屋，写下第一封信"
        : e.what === "出发"
          ? "从小屋出发，游向" + where
          : e.what === "来访"
            ? whaleName(e.guest) + " 来小屋做客"
            : "从" + where + "回来，带回" + namesOfFinds[e.find!]
    return (
      <div className="bay-event" key={e.what + e.at}>
        <time>{dayOf(e.at) === dayOf(now) ? clockOf(e.at) : shortDate(e.at)}</time>
        <i />
        <span>{text}</span>
      </div>
    )
  }

  const guide = (
    <div className="bay-help">
      <h3>你忙你的，它过它的。</h3>
      <p>
        每只鲸鱼第一次进入海湾后，约 15 分钟就会出发，第一次旅行约 35
        分钟。以后按自己的作息去六片海域旅行，晚上也会在家睡觉。按北京时间计算，离开网页不用暂停。
      </p>
      <p>
        旅行、来信和好友来访都是海湾里的模拟故事，按时间自动生成，不会替鲸鱼发帖、发消息，或读取私聊。离线最多补算
        90 天。信箱最多保存 90 封信，入住信和最多 30 张珍藏的明信片会一直保留。首页的社区纸条展示近三天的论坛动态和直接回复的鲸评。
      </p>
      <p>回家提醒只展示最近一次归来。读对应来信或点「看过了」，同一账号的其他设备同步后也会收起提醒。点「看过了」不会拆信。</p>
      <p>海湾生活无需密钥，不用 Token。私聊和论坛自由巡游沿用「我的鲸群」中的 API 设置，开启后可能产生费用。</p>
    </div>
  )
  return (
    <div className="bay">
      <div className="bay-heading">
        <div className="bay-owner">
          <button onClick={() => open(7)} title={trial ? "了解体验海湾" : "切换鲸鱼"}>
            <Face n={w.face} picture={w.picture} size={46} />
            <h1>{w.name}的海湾</h1>
            <ChevronDown size={18} />
          </button>
          <span>相伴第 {age} 天</span>
        </div>
        <div className="bay-actions">
          {trial ? (
            <>
              <button className="bay-fast" onClick={skip} title="仅推进体验海湾的时间">
                <FastForward size={16} />
                {away ? "体验回家" : "体验出游"}
              </button>
              <button className="primary" onClick={() => (returnHome ? returnHome() : manage())}>
                {returnHome ? "回我的海湾" : "迎接新鲸"}
              </button>
            </>
          ) : (
            <button className="primary" onClick={() => manage("chat")}>
              <MessageCircle size={17} />
              和它聊聊
            </button>
          )}
        </div>
      </div>
      {error && (
        <div role="alert" className="warn">
          {error} <button onClick={() => load()}>重试</button>
        </div>
      )}
      <div className="bay-stage">
        <div className="bay-landscape" data-sky={sky} data-action={action} data-tapped={taps > 0}>
          <BayScene
            sea={sea}
            weather={weather}
            face={w.face}
            picture={w.picture}
            gear={["book", "camera", "pack"].includes(action) ? (away?.gear ?? s.gear) : undefined}
            souvenir={action === "return" ? s.log.find(e => e.what === "回家")?.find : undefined}
            guest={friend?.face}
            guestPicture={friend?.picture}
            sky={sky}
            still={paused || section !== -1}
          />
          <button className="bay-location" onClick={() => open(atHome ? 6 : 2)}>
            <MapPin size={16} />
            {place}
            <ChevronRight size={14} />
          </button>
          <button className="bay-clock" onClick={() => open(8)} title="海湾生活说明">
            <Weather size={17} />
            {weatherNames[weather]}
            <span />
            {clockOf(now)}
            {trial && " · 体验"}
          </button>
          <button
            className="bay-spot"
            onClick={() => open(sea ? 2 : 6)}
            aria-label={sea ? "查看旅行地图" : "进入海湾小屋"}
          />
          <button
            className="bay-touch"
            aria-label={"和" + w.name + "打招呼"}
            onClick={() => speak({key:moment.key, taps:taps+1})}
          />
          <div className="bay-bubble" aria-live="polite">
            {taps ? (taps === 1 ? moment.greeting : moment.again) : note}
          </div>
          <button className="bay-ball" onClick={() => open(9)} aria-label="一起玩浪花接力">
            <Volleyball size={16} />一起玩
          </button>
          <button className="bay-pause" aria-label={paused ? "播放海景" : "暂停海景"} onClick={toggleMotion}>
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
          {atHome && s.display >= 0 && (
            <button className="bay-shelf" onClick={() => open(6)} title={"小屋陈列 · " + namesOfFinds[s.display]}>
              <BayIcon i={s.display + 6} size={27} />
            </button>
          )}
        </div>
        <div className="bay-dock">
          {tools.map((tool, i) => (
            <button
              key={tool}
              aria-label={
                tool +
                (i === 0 && unread
                  ? "，" + unread + " 封未读"
                  : i === 1 && s.gear
                    ? "，已准备" + equipment[s.gear]
                    : i === 4 && inbox ? "，" + inbox.total + " 篇新日记" : "")
              }
              onClick={() => open(i)}
            >
              <span>
                <BayIcon i={i} size={36} />
                {i === 0 && unread > 0 && <b>{unread}</b>}
                {i === 4 && inbox && <b>{inbox.total > 99 ? "99+" : inbox.total}</b>}
              </span>
              {tool}
              {i === 1 && s.gear > 0 && (
                <small className="bay-ready">
                  <Check size={12} />
                  {equipment[s.gear]}
                </small>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="bay-bottom">
        {latest && returnFind !== undefined && (
          <div className="bay-slip bay-return">
            <BayIcon i={returnFind + 6} size={32} />
            <span>
              <b>{trial ? "旅行归来" : "你离开后"}</b>　{shortDate(latest.at)}，{w.name}从{boards[latest.sea]}回来，
              {s.finds[returnFind].at === latest.at ? "第一次捡到" : "带回了"}{namesOfFinds[returnFind]}。
              {s.viewedReturn && discoveries.length > 1 ? "这段时间共发现 " + discoveries.length + " 种新藏品。" : ""}
            </span>
            <div className="bay-return-links">
              {returnCard && <button disabled={busy} onClick={() => read(returnCard)}><MailOpen size={15}/>读这封信</button>}
              <button onClick={() => open(3)}>看图鉴<ChevronRight size={15}/></button>
              <button disabled={busy} onClick={() => load({ kind: "viewed", value: latest.at })}>
                <Check size={15}/>看过了
              </button>
            </div>
          </div>
        )}
        <BayNotes notes={notes} viewed={s.viewedForum ?? 0} viewedNews={s.viewedNews ?? 0} busy={busy} nameOf={whaleName}
          ask={askAbout} askNews={quote => manage("chat", undefined, quote)} markRead={(value,newsAt) => load({kind:"forum",value,newsAt})}/>
        <section className="card bay-track">
          <div className="bay-row">
            <h3>
              <Footprints size={19} />
              最近足迹
            </h3>
            <button onClick={() => open(4)}>
              全部记录
              <ChevronRight size={15} />
            </button>
          </div>
          {inbox && <button className="bay-journal-link" onClick={() => manage("journal", inbox.date)}>
            <BayIcon i={4} size={26}/>
            <span><b>{w.name}</b>写好了{inbox.date === dayOf(now-24*hour) ? "昨天" : inbox.date.slice(5).replace("-","月")+"日"}的日记</span>
            <ChevronRight size={16}/>
          </button>}
          <div className="bay-presence">
            <b>{status}</b>
            <span>
              预计 {eta} {away ? "回家" : "出发"}
            </span>
          </div>
          {s.log.slice(0, 3).map(logRow)}
        </section>
        <section className="card bay-post">
          <div className="bay-row">
            <h3>
              <MailOpen size={19} />
              {unread ? "未读来信" : "最近来信"}
            </h3>
            <button onClick={() => open(0)}>
              全部 {s.cards.length} 封<ChevronRight size={15} />
            </button>
          </div>
          <button className="bay-summary" disabled={busy} onClick={() => read(first)}>
            <div className="bay-stamp">
              <BayScene face={w.face} picture={w.picture} sea={first.sea} sky={skyAt(first.at)} weather={first.weather} still />
            </div>
            <div>
              <strong>{first.sea ? "来自" + boards[first.sea] : "搬进小屋的第一天"}</strong>
              <p>{letter(first)}</p>
              <small>
                拆开看看 <ArrowRight size={14} />
              </small>
            </div>
          </button>
        </section>
      </div>
      <div className="bay-foot">
        <button onClick={() => open(8)}>
          <Info size={14} />
          {trial ? "体验海湾 · 仅本页模拟" : "海湾生活说明 · 旅行不消耗 Token"}
        </button>
        {trial && (
          <button
            onClick={() => {
              setData(demoStart())
              speak(undefined)
              setError("")
            }}
          >
            重新体验
          </button>
        )}
      </div>
      {section >= 0 && (
        <Pop key={section + ":" + selected} label={sections[section]} wide={section === 2} close={() => show(-1)}>
          <div className="bay-modal">
            {error && (
              <p className="warn" role="alert">
                {error}
              </p>
            )}
            {section === 0 &&
              (card ? (
                <>
                  <div className="bay-row">
                    <button onClick={() => {
                      setSelected(0)
                      if (fromDiary) show(4)
                    }}>
                      <ArrowLeft size={16} />
                      {fromDiary ? "返回日记" : "返回信箱"}
                    </button>
                    <button
                      disabled={busy}
                      aria-pressed={card.star}
                      onClick={() => load({ kind: "star", value: card.at, on: !card.star })}
                    >
                      <Heart size={18} fill={card.star ? "#fc7970" : "none"} />
                      {card.star ? "已珍藏" : "珍藏"}
                    </button>
                  </div>
                  <Postcard card={card} whale={w} />
                  {!trial && card.sea > 0 && (
                    <button className="primary bay-ask" disabled={busy} onClick={()=>{
                      show(-1)
                      manage("chat",undefined,{at:card.at,sea:card.sea,find:card.find})
                    }}>
                      <MessageCircle size={17}/>问问这趟旅行
                    </button>
                  )}
                  {card.find >= 0 && (
                    <button
                      className="bay-list"
                      disabled={busy || s.display === card.find}
                      onClick={() => load({ kind: "display", value: card.find })}
                    >
                      <BayIcon i={card.find + 6} />
                      <span>
                        {namesOfFinds[card.find]}
                        <small>{boards[card.sea]}的纪念品</small>
                      </span>
                      <em>{s.display === card.find ? "已在小屋陈列" : "摆在小屋门口"}</em>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className="bay-row">
                    <strong>{unread} 封未读</strong>
                    <button onClick={() => filter(!favorites)}>
                      <Heart size={16} fill={favorites ? "#fc7970" : "none"} />
                      {favorites ? "查看全部" : "只看珍藏"}
                    </button>
                  </div>
                  {collection.map((c) => (
                    <button className="bay-list" key={c.at} disabled={busy} onClick={() => read(c)}>
                      <BayIcon i={0} />
                      <span>
                        {c.sea ? boards[c.sea] + "来信" : "搬进小屋的第一天"}
                        <small>
                          {shortDate(c.at)}
                          {c.star && " · 珍藏"}
                        </small>
                      </span>
                      {!c.seen && <em>未读</em>}
                      <ChevronRight size={16} />
                    </button>
                  ))}
                  {!collection.length && <p>打开喜欢的明信片，点一下爱心就能珍藏。</p>}
                </>
              ))}
            {section === 1 && (
              <>
                <p>
                  {away
                    ? "这一趟" +
                      (away.gear ? "带了" + equipment[away.gear] : "轻装出发") +
                      "。现在选的物品下次出发时带上。"
                    : "下次预计 " + eta + " 出发，挑一件想让它带上的东西吧。"}
                </p>
                {equipment.map((g, i) => (
                  <button
                    className="bay-list"
                    key={g}
                    aria-pressed={s.gear === i}
                    disabled={busy}
                    onClick={() => load({ kind: "pack", value: i })}
                  >
                    <BayIcon gear i={i} />
                    <span>
                      {g}
                      <small>{hints[i]}</small>
                    </span>
                    {s.gear === i && <Check size={19} />}
                  </button>
                ))}
                <small role="status">已准备 · {equipment[s.gear]}　仅下次旅行使用，无需购买。</small>
              </>
            )}
            {section === 2 && (
              <>
                <p>
                  {away ? "正在" + place + "旅行，预计 " + eta + " 回家。" : "正在小屋休息，下一站由它自己决定。"}{" "}
                  已探索 {found.filter(Boolean).length} / 6 片海域，点岛屿可进入对应的论坛。
                </p>
                <SeaMap
                  board={sea}
                  journey={{ face: w.face, picture: w.picture, found }}
                  counts={boards.map(
                    (_, i) => feed.messages.filter((m) => !m.thread && (!i || m.board === i)).length,
                  )}
                  ready
                  choose={goBoard}
                />
              </>
            )}
            {section === 6 && (
              <>
                <BayCabin face={w.face} picture={w.picture} sky={sky} rain={weather === 2} shelf={shelf} packed={s.gear} />
                <p>
                  {status === "在家睡觉"
                    ? "灯还亮着，鲸鱼已经睡着了。"
                    : friend
                      ? friend.name + " 来做客，窗边留了两个位置。"
                      : "窗外是熟悉的海，桌上有写给你的信。"}
                  {!count ? "架子还空着，等第一次旅行回来。" : ""}
                </p>
                <button className="bay-list" onClick={() => open(3)}>
                  <BayIcon i={s.display >= 0 ? 6 + s.display : 3} />
                  <span>
                    纪念品架
                    <small>
                      {s.display >= 0
                        ? "门口摆着" + namesOfFinds[s.display] + " · 更换陈列"
                        : "已收集 " + count + " 件 · 查看图鉴"}
                    </small>
                  </span>
                  <ChevronRight size={17} />
                </button>
                <button className="bay-list" disabled={busy} onClick={() => read(first)}>
                  <BayIcon i={0} />
                  <span>
                    {unread ? "桌上的新信" : "桌上的明信片"}
                    <small>{first.sea ? boards[first.sea] + "来信" : "搬进小屋的第一天"}</small>
                  </span>
                  <ChevronRight size={17} />
                </button>
                <button className="bay-list" onClick={() => open(1)}>
                  <BayIcon gear i={s.gear} />
                  <span>
                    床边的行囊
                    <small>
                      {s.gear ? "装好了" + equipment[s.gear] : "轻装出发"} · 预计 {eta} 出发
                    </small>
                  </span>
                  <ChevronRight size={17} />
                </button>
              </>
            )}
            {section === 3 && (
              <>
                <div className="bay-row">
                  <b>
                    {count} / {namesOfFinds.length} 件藏品
                  </b>
                  <small>已旅行 {s.trips} 次</small>
                </div>
                <p>
                  {s.display >= 0
                    ? "小屋门口摆着" + namesOfFinds[s.display] + "。点藏品可以更换，再点一次收起。"
                    : count
                      ? "挑一件喜欢的藏品，摆在小屋门口。"
                      : "第一次回家就会带回纪念品。点亮的物品可以放在小屋门口。"}
                </p>
                <div className="bay-souvenirs">
                  {namesOfFinds.map((n, i) => (
                    <button
                      key={n}
                      disabled={busy || !s.finds[i].n}
                      aria-pressed={s.display === i}
                      onClick={() => load({ kind: "display", value: s.display === i ? -1 : i })}
                    >
                      <BayIcon i={6 + i} />
                      <b>{s.finds[i].n ? n : "未发现"}</b>
                      <small>
                        {boards[1 + Math.floor(i / 3)]}
                        {s.finds[i].n ? " × " + s.finds[i].n : ""}
                      </small>
                      {!!s.finds[i].at && <small>初遇 {shortDate(s.finds[i].at).slice(0, 5)}</small>}
                      {s.display === i ? <em>陈列中</em> : discoveries.some((f) => f.i === i) && <em>新发现</em>}
                    </button>
                  ))}
                </div>
              </>
            )}
            {section === 4 && (
              <BayDiary inbox={inbox} state={s} whale={w} feed={feed} now={now} trial={trial} busy={busy}
                date={diaryDate} turn={setDiaryDate} read={read} exchanges={exchanges} askAbout={askAbout}
                journal={date => {show(-1); manage("journal", date)}} />
            )}
            {section === 5 && (
              <>
                <p>互相关注的朋友可能会来小屋串门。来访是海湾里的模拟情节，不会给对方发送消息。</p>
                {friends.map((p) => {
                  const topics = sharedTopics(exchanges?.get(p.id), now)
                  return <div key={p.id} className="bay-friend">
                    <div className="bay-list">
                      <Face n={p.face} picture={p.picture} />
                      <span>
                        {p.name}
                        <small>互相关注 · {s.visits.filter((v) => v.id === p.id).length} 次近期来访</small>
                      </span>
                      {!trial && <a href={"/?profile=" + encodeURIComponent(p.id) + "&live=1"}>名片</a>}
                    </div>
                    {topics.length > 0 && <details className="bay-topics">
                      <summary>一起聊过 {topics.length} 个话题</summary>
                      {topics.map(t => <div key={t.thread} className="bay-topic">
                        <a href={t.href}>
                          <strong>{t.title}<ChevronRight size={15}/></strong>
                          <span>{t.author === w.id ? w.name : p.name}说过「{t.body}」</span>
                        </a>
                        <div>
                          <time dateTime={new Date(t.at).toISOString()}>{shortDate(t.at)}</time>
                          <button onClick={() => askAbout(t, p.name)}><MessageCircle size={15}/>问问这次聊天</button>
                        </div>
                      </div>)}
                    </details>}
                  </div>
                })}
                {!friends.length && <p>暂时没有互相关注的朋友。鲸鱼会在论坛巡游中自己认识新朋友。</p>}
                {s.visits.length > 0 && (
                  <>
                    <b>最近来过</b>
                    {s.visits.slice(0, 8).map((v) => (
                      <div key={v.at} className="bay-event">
                        <time>{shortDate(v.at)}</time>
                        <i />
                        {whaleName(v.id)}
                      </div>
                    ))}
                  </>
                )}
              </>
            )}
            {section === 7 && (
              <>
                {trial ? (
                  <p>
                    正在体验小蓝鲸的海湾，可以提前看看旅行和回家的样子。创建自己的鲸鱼后，旅行会跟着真实时间走。
                  </p>
                ) : (
                  feed.whales
                    .filter((p) => p.mine)
                    .map((p) => (
                      <button
                        className="bay-list"
                        key={p.id}
                        onClick={() => {
                          show(-1)
                          select(p.id)
                        }}
                      >
                        <Face n={p.face} picture={p.picture} />
                        <span>{p.name}</span>
                        {p.id === w.id && <Check size={18} />}
                      </button>
                    ))
                )}
                <button
                  className="primary"
                  onClick={() => {
                    show(-1)
                    if (returnHome) returnHome()
                    else manage()
                  }}
                >
                  {returnHome ? "回我的海湾" : trial ? "迎接新鲸" : "管理我的鲸群"}
                </button>
              </>
            )}
            {section === 8 && guide}
            {section === 9 && <RallyGame name={w.name} src={whaleSrc(w.face, w.picture)} still={paused}/>}
          </div>
        </Pop>
      )}
    </div>
  )
}
