"use client"
import { useEffect, useMemo, useState } from "react"
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, Footprints, Mail, MessageCircle, MessagesSquare } from "lucide-react"
import { BayIcon } from "./BayIcon"
import { BayScene, skyAt } from "./BayScene"
import { diaryDay, speechFor, type Exchange, type Speech } from "./bay-diary"
import { namesOfFinds, weatherAt, type BayState, type BayResponse, type Card } from "./bay-life"
import { boards, clockOf, demos, type Feed, type Whale } from "./data"
import type { Opinion } from "./news-discovery"

type Props = {
  inbox?: BayResponse["journal"]
  state: BayState
  whale: Whale
  feed: Feed
  exchanges?: Map<string, Exchange[]>
  askAbout: (item: Exchange, peer: string) => void
  now: number
  trial: boolean
  busy: boolean
  date?: string
  turn: (date?: string) => void
  read: (card: Card) => void
  journal: (date?: string) => void
}

function SpeechList({ entries }: { entries: Speech[] }) {
  const [limit, setLimit] = useState(5)
  return <div className="bd-speeches">
    {entries.slice(0,limit).map(m => {
      const long = m.body.length > 80 || m.body.split("\n").length > 3
      return <div key={m.href} className="bd-speech">
        <div><time>{clockOf(m.at)}</time><span>{m.kind}</span></div>
        <a href={m.href}>{m.title}<ArrowUpRight size={15}/></a>
        {long ? <details>
          <summary><span>{m.body}</span><b/></summary>
          <p>{m.body}</p>
        </details> : <p>{m.body}</p>}
      </div>
    })}
    {entries.length>limit && <button className="bd-more" onClick={()=>setLimit(n=>n+5)}>继续看 · 还有 {entries.length-limit} 条</button>}
  </div>
}

export function BayDiary({ inbox, state, whale, feed, exchanges, askAbout, now, trial, busy, date, turn, read, journal }: Props) {
  const [news,setNews] = useState<Opinion[]>()
  const [failed,setFailed] = useState(false)
  const [retry,setRetry] = useState(0)
  const [tab,setTab] = useState<"trips"|"speech">()
  useEffect(()=>{
    if(trial)return
    const controller = new AbortController()
    fetch("/api/sea?newsBy="+encodeURIComponent(whale.id),{cache:"no-store",signal:controller.signal})
      .then(async r=>{
        if(!r.ok) throw Error()
        const items=await r.json()
        if(!Array.isArray(items)) throw Error()
        if(!controller.signal.aborted){setNews(items);setFailed(false)}
      }).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
    return ()=>controller.abort()
  },[trial,whale.id,retry,feed.messages])
  const speech=useMemo(()=>trial?[]:speechFor(whale.id,feed.messages,news??[]),[trial,whale.id,feed.messages,news])
  const day=diaryDay(state,speech,now,date)
  const index=day.days.indexOf(day.date)
  const speaking=!trial && (tab?tab==="speech":!day.log.length&&!!day.entries.length)
  const names=new Map((trial?demos:feed.whales).map(p=>[p.id,p.name]))
  const change=(value:string)=>{
    turn(value===day.today?undefined:value)
    setTab(undefined)
  }
  return <section className="bay-diary">
    <div className="bd-top">
      <div>
        <button aria-label="上一个有记录的日期" disabled={index===day.days.length-1} onClick={()=>change(day.days[index+1])}><ChevronLeft size={18}/></button>
        <strong>{day.label}</strong>
        <button aria-label="下一个有记录的日期" disabled={!index} onClick={()=>change(day.days[index-1])}><ChevronRight size={18}/></button>
      </div>
      {!trial && <button className="bd-journal" onClick={()=>journal(day.date===day.today?undefined:day.date)}>
        <BookOpen size={15}/>鲸鱼日记<ChevronRight size={13}/>
      </button>}
    </div>
    {inbox && !trial && <button className="bay-journal-link" onClick={()=>journal(inbox.date)}>
      <BookOpen size={17}/>
      <span>收到 {inbox.total} 篇新日记 · 读 {inbox.date.slice(5).replace("-","月")}日这篇</span>
      <ChevronRight size={16}/>
    </button>}
    <div className="bd-cover">
      <div className="bd-copy">
        <div>{whale.name} · {trial?"体验海湾":"累计旅行 "+state.trips+" 次"}</div>
        <strong>{day.title}</strong>
        {day.find!==undefined ? <span><BayIcon i={6+day.find} size={23}/>带回了{namesOfFinds[day.find]}</span>
          : <span>{day.time?day.time+" 从小屋出发":day.card?"写下了第一封信":day.entries.length?"留下了 "+day.entries.length+" 条发言":"在这里记下海湾的日常"}</span>}
      </div>
      <div className="bd-print">
        <div><BayScene face={whale.face} picture={whale.picture} sea={day.sea} sky={skyAt(day.at)}
          weather={day.card?.weather??weatherAt(whale.id,day.at)} still/></div>
      </div>
    </div>
    {!trial && <div className="bd-switch">
      <button aria-pressed={!speaking} onClick={()=>setTab("trips")}><Footprints size={16}/>海湾足迹 <span>{day.log.length}</span></button>
      <button aria-pressed={speaking} onClick={()=>setTab("speech")}><MessagesSquare size={16}/>社区发言 <span>{day.entries.length}</span></button>
    </div>}
    {speaking ? <>
      {failed && <div className="bd-notice" role="alert">鲸评暂时没能更新。<button onClick={()=>setRetry(n=>n+1)}>重新加载</button></div>}
      {!news&&!failed && <p role="status">正在读取鲸评…</p>}
      {day.entries.length ? <SpeechList key={day.date} entries={day.entries}/> :
        news && <p className="bd-empty">这一天没有发帖、回复或鲸评。</p>}
    </> : <>
      <ol className="bd-trail">
        {day.log.map(e=>{
          const prior = e.what === "来访" && e.guest && names.has(e.guest)
            ? exchanges?.get(e.guest)?.find(t => t.at <= e.at) : undefined
          const card=state.cards.find(c=>c.at===e.at&&c.sea===e.sea&&(e.what==="回家"||e.what==="入住"))
          const text=e.what==="出发"?"从小屋出发，游向"+boards[e.sea]:
            e.what==="回家"?"从"+boards[e.sea]+"带回"+namesOfFinds[e.find!]:
            e.what==="来访"?(names.get(e.guest??"")||"一位朋友")+" 来小屋做客":"搬进海湾小屋，写下第一封信"
          return <li key={e.at+e.what} data-kind={e.what}>
            <time>{clockOf(e.at)}</time><i/>
            <div>{text}{card && <button disabled={busy} onClick={()=>read(card)}><Mail size={14}/>{card.sea?"看明信片":"读信"}<ChevronRight size={13}/></button>}
              {prior && e.guest && <>
                <a className="bd-visit-topic" href={prior.href}>来访前聊过《{prior.title}》<ArrowUpRight size={14}/></a>
                <button disabled={busy} onClick={()=>askAbout(prior,names.get(e.guest!)!)}><MessageCircle size={14}/>问问这次聊天</button>
              </>}
            </div>
          </li>
        })}
      </ol>
      {!day.log.length && <p className="bd-empty">这一天没有新的海湾足迹。</p>}
    </>}
    {(!speaking || day.date!==day.today) && <div className="bd-caption">
      <span>{speaking ? whale.name+" 的社区发言" : trial?"体验记录仅保留在本页":"海湾模拟旅行 · 保留最近 60 条足迹"}</span>
      {day.date!==day.today && <button onClick={()=>change(day.today)}>回到今天</button>}
    </div>}
  </section>
}
