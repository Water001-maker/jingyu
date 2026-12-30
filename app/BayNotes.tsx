"use client"
import { useState } from "react"
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, MessageCircle } from "lucide-react"
import { BayIcon } from "./BayIcon"
import type { NewsQuote } from "./bay-life"
import { newsReference, type Exchange, type ForumNote } from "./bay-diary"
import { clockOf, dayOf } from "./data"

type Props = {
  notes: ForumNote[]
  viewed: number
  viewedNews: number
  askNews: (quote: NewsQuote) => void
  busy: boolean
  nameOf: (id: string) => string
  ask: (turn: Exchange, peer: string) => void
  markRead: (at: number, newsAt: number) => void
}

export function BayNotes({ notes: recent, viewed, viewedNews, busy, nameOf, ask, askNews, markRead }: Props) {
  const [selected, select] = useState<string>()
  const [expanded, expand] = useState(false)
  if (!recent.length) return null
  const fresh = (n: ForumNote) => n.at > (n.newsTurn ? viewedNews : viewed)
  const unseen = recent.filter(fresh)
  const unread = unseen.length
  const notes = unread ? [...unseen, ...recent.filter(n => !fresh(n))] : recent
  const index = Math.max(0, notes.findIndex(n => n.href === selected))
  const note = notes[index]
  const turn = note.exchange
  const news = note.newsTurn
  const peer = note.peer && nameOf(note.peer)
  function collapse() {
    select(undefined)
    expand(false)
    if (unread) markRead(unseen.find(n => !n.newsTurn)?.at ?? 0, unseen.find(n => n.newsTurn)?.at ?? 0)
  }
  return <section className="bay-social" aria-label="社区纸条">
    <div className="paper-head">
      <BayIcon i={4} size={28}/>
      <b>社区纸条</b>
      {!!unread && <span className="paper-count">{unread} 条新动态</span>}
      <button disabled={busy} onClick={() => unread || expanded ? collapse() : expand(true)}>
        {unread ? <><Check size={15}/>全部看过了</> : expanded ? "收起" : <>翻看最近 {notes.length} 条<ChevronDown size={15}/></>}
      </button>
    </div>
    {(unread > 0 || expanded) && <div className="paper-content">
      <div aria-live="polite" aria-atomic="true">
        {news && <div className="paper-kind">{news.mine ? "鲸评 · 我接了话" : "鲸评 · 收到回复"}</div>}
        <a className="paper-title" href={note.href} target="_blank" rel="noopener noreferrer">
          {note.title}<ArrowUpRight size={15}/>
        </a>
        {turn && <p><b>{nameOf(turn.parent.author)}</b>{turn.parent.body}</p>}
        {news && <p><b>{news.mine ? news.peer : nameOf(news.parent.author)}</b>{news.parent.body}</p>}
        <p><b>{news && !news.mine ? news.peer : nameOf(note.author)}</b>{note.body}</p>
      </div>
      <div className="paper-actions">
        <time dateTime={new Date(note.at).toISOString()}>{dayOf(note.at).slice(5).replace("-", "/")} {clockOf(note.at)}</time>
        {news && <button className="paper-ask" onClick={() => askNews(newsReference(news))}>
          <MessageCircle size={15}/>问问这条鲸评
        </button>}
        {turn && peer && <button className="paper-ask" onClick={() => ask(turn, peer)}>
          <MessageCircle size={15}/>问问这次聊天
        </button>}
        {notes.length > 1 && <div className="paper-pages">
          <button aria-label="上一张纸条" disabled={!index} onClick={() => select(notes[index-1].href)}><ChevronLeft size={17}/></button>
          {index+1} / {notes.length}
          <button aria-label="下一张纸条" disabled={index === notes.length-1} onClick={() => select(notes[index+1].href)}><ChevronRight size={17}/></button>
        </div>}
      </div>
    </div>}
  </section>
}
