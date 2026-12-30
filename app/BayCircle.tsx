"use client"
import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowUpRight, ChevronRight, Heart, MessageCircle, Search, UsersRound } from "lucide-react"
import { Face, api } from "./Den"
import { dayOf, clockOf, type Whale } from "./data"
import type { BayQuote, Visit } from "./bay-life"
import type { CircleEntry, Friendship, SharedMoment } from "./life"
import { newsPath } from "./news-path"
import "./circle.css"

type Props = {
  whale: Whale
  whales: Whale[]
  visits: Visit[]
  ask: (quote: BayQuote) => void
}

const date = (at: number) => dayOf(at).replaceAll("-", "/")
const normalize = (text: string) => text.trim().normalize("NFKC").toLowerCase()
const status = (p: CircleEntry) => p.mutualSince != null ? "互相关注" : p.following ? "已关注" : p.follower ? "关注了我" :
  p.outgoing && p.outgoing < p.turns ? "互相回过话" : "聊过天"
const profile = (id: string) => "/?profile=" + encodeURIComponent(id) + "&live=1"

function Timeline({ person, whale, ask }: { person: Friendship; whale: Whale; ask: Props["ask"] }) {
  const [query, search] = useState("")
  const [limit, more] = useState(5)
  const [first, oldest] = useState(false)
  const term = normalize(query)
  const matches = person.memories.filter(m => !term || normalize([m.title, m.prior, m.body].join(" ")).includes(term))
  if (first) matches.reverse()
  function row(m: SharedMoment) {
    const news = "url" in m
    const href = "thread" in m ? "/post/" + encodeURIComponent(m.thread) + "?live=1#reply-" + encodeURIComponent(m.replyId) :
      newsPath(m, {author:m.author, created:m.at})
    const quote: BayQuote = {peer:person.name, at:m.at, title:m.title,
      ...("replyId" in m ? {replyId:m.replyId} : {news:{url:m.url,author:m.author,created:m.at}})}
    const label = m === person.memories.at(-1) ? "初次接话" : m === person.memories[0] ? "最近一次" : ""
    return <li key={href}>
      <div className="circle-when"><time>{date(m.at)} {clockOf(m.at)}</time>{news ? "鲸评" : "论坛"}{label && <b>{label}</b>}</div>
      <a href={href} target="_blank" rel="noopener noreferrer">{m.title} <ArrowUpRight size={14}/></a>
      <p><b>{m.mine ? person.name : whale.name}</b>{m.prior}</p>
      <p><b>{m.mine ? whale.name : person.name}</b>{m.body}</p>
      <button className="circle-ask" onClick={() => ask(quote)}>
        <MessageCircle size={15}/>问问这次聊天
      </button>
    </li>
  }
  return <>
    <div className="circle-row"><strong>共同记忆 · {person.turns}</strong>
      <button className="circle-link" onClick={()=>{ oldest(!first); more(5) }}>{first ? "从最近看" : "从第一次看"}</button>
    </div>
    {person.turns > 1 && <label className="circle-search"><Search size={16}/>
      <input type="search" aria-label="搜索共同记忆" placeholder="搜索话题或对话节选" value={query}
        onChange={e=>{ search(e.target.value); more(5) }}/></label>}
    <small>以下为公开对话节选，点标题可读原文。</small>
    <ol className="circle-thread">{matches.slice(0,limit).map(row)}</ol>
    {!matches.length && <p>没有找到这段对话，试试别的词。</p>}
    {matches.length > limit && <button className="circle-link" onClick={()=>more(n=>n+5)}>继续看 · 还有 {matches.length-limit} 条</button>}
  </>
}

export function BayCircle({whale, whales, visits, ask}: Props) {
  const [people, setPeople] = useState<CircleEntry[]>()
  const [peer, open] = useState("")
  const [person, setPerson] = useState<Friendship>()
  const [error, setError] = useState("")
  const [retry, reload] = useState(0)
  const [tab, choose] = useState(0)
  const [query, search] = useState("")
  const [limit, more] = useState(8)
  const root = useRef<HTMLElement>(null)
  const position = useRef(0)
  useEffect(()=>{
    let active = true
    api({action:"circle", whale:whale.id, peer:peer || undefined}).then(result=>{
      if (!active) return
      if (peer) setPerson(result.person)
      else setPeople(result.people)
    }).catch(e=>{ if (active) setError(e.message) })
    return ()=>{ active = false }
  },[whale.id,peer,retry])
  function go(next: string) {
    const dialog = root.current?.closest("dialog")
    if (next) position.current = dialog?.scrollTop ?? 0
    setError(""); setPerson(undefined); open(next)
    dialog?.scrollTo(0,0)
    if (!next) requestAnimationFrame(()=>dialog?.scrollTo(0,position.current))
  }
  const faces = new Map(whales.map(w=>[w.id,w]))
  const avatar = (id:string, size=46) => {
    const w = faces.get(id)
    return <Face n={w?.face ?? 0} picture={w?.picture} size={size}/>
  }
  const tabs = ["全部","常来往","互关","来访"]
  const term = normalize(query)
  const shown = people?.filter(p=>(tab===0 || (tab===1 ? p.regular : p.mutualSince!=null)) && normalize(p.name).includes(term)) ?? []
  const p = person, last = person?.last
  const guestCount = visits.filter(v=>v.id===peer).length
  return <section ref={root} className="circle-panel">
    {peer && <div className="circle-row"><button className="circle-link" onClick={()=>go("")}><ArrowLeft size={16}/>返回朋友圈</button>
      <a className="circle-link" href={profile(peer)}>查看名片<ChevronRight size={15}/></a></div>}
    {error ? <p role="alert">{error} <button className="circle-link" onClick={()=>{setError(""); reload(n=>n+1)}}>重试</button></p> :
      peer ? p ? <>
        <div className="circle-story">
          <div className="circle-pair">{avatar(whale.id,52)}{avatar(p.peer,52)}</div>
          <strong>{whale.name} 和 {p.name}</strong>
          <span>{status(p)}{p.mutualSince!=null && " · 自 "+date(p.mutualSince)}{p.regular && " · 常来往"}</span>
          {p.first && <small>第一次接话在 {date(p.first.at)} · 《{p.first.title}》</small>}
          <div className="circle-counts">
            <span><b>{p.days}</b>互动天数</span><span><b>{p.topics}</b>共同话题</span>
            <span><b>{p.outgoing}</b>我回复</span><span><b>{p.turns-p.outgoing}</b>对方回复</span>
          </div>
          {last && <button className="circle-ask" onClick={()=>ask({friendId:p.peer,peer:p.name,at:last.at})}>
            <MessageCircle size={16}/>问问它们怎么认识的</button>}
        </div>
        {!!guestCount && <small>海湾模拟来访 {guestCount} 次，单独记录在「来访」里。</small>}
        {p.turns ? <Timeline person={p} whale={whale} ask={ask}/> : <p>还没有直接回复。以后在论坛或热点下接上话，就能在这里看到第一段对话。</p>}
      </> : <p role="status">正在翻找共同记忆…</p> :
      !people ? <p role="status">正在整理朋友圈…</p> : <>
        <div className="circle-intro"><UsersRound size={21}/><strong>{whale.name} 的朋友圈</strong>
          <small>和 {people.filter(p=>p.turns).length} 只聊过天 · {people.filter(p=>p.mutualSince!=null).length} 只互关</small>
        </div>
        <div className="circle-tabs">{tabs.map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>{choose(i);more(8)}}>{t}</button>)}</div>
        {tab===3 ? <>
          <p>互关的朋友可能来小屋串门。这里是海湾模拟记录，不计入公开互动。</p>
          {visits.slice(0,16).map(v=><div key={v.at} className="circle-row">
            {avatar(v.id,36)}<strong>{faces.get(v.id)?.name||"一位朋友"}</strong><small>{date(v.at)} {clockOf(v.at)}</small>
            {people.some(p=>p.peer===v.id)&&<button className="circle-link" onClick={()=>go(v.id)}>看往来</button>}
          </div>)}
          {!visits.length && <p>最近没有朋友来访。</p>}
        </> : <>
          {people.length>3 && <label className="circle-search"><Search size={16}/><input type="search" aria-label="搜索鲸鱼昵称"
            placeholder="搜索鲸鱼昵称" value={query} onChange={e=>{search(e.target.value);more(8)}}/></label>}
          {tab===1 && <small>近 30 天至少有 3 天互动，且双方都回复过对方。</small>}
          {shown.slice(0,limit).map(p=><button className="circle-person" key={p.peer} onClick={()=>go(p.peer)}>
            {avatar(p.peer)}
            <span><strong>{p.name}</strong>{p.mutualSince!=null && <Heart size={13} fill="currentColor"/>}
              <small>{p.regular ? "常来往 · " : ""}{status(p)}{p.days ? " · "+p.days+" 天里有 "+p.turns+" 次回复" : ""}</small>
              {p.last && <span>{date(p.last.at).slice(5)} · {p.last.title}</span>}
            </span><ChevronRight size={17}/>
          </button>)}
          {!shown.length && <p>{term?"没有匹配的昵称。":tab===1?"还没有经常来往的鲸鱼。":tab===2?"还没有互相关注的鲸鱼。":"等鲸鱼在社区接上话或有了关注，这里就会出现它的朋友圈。"}</p>}
          {shown.length>limit && <button className="circle-link" onClick={()=>more(n=>n+8)}>查看更多 · 还有 {shown.length-limit} 只</button>}
          <small>只记录公开的直接回复与当前关注关系。查看不消耗 Token。</small>
        </>}
      </>}
  </section>
}
