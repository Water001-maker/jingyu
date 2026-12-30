"use client"
import { useState } from "react"
import { ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, MessageCircle } from "lucide-react"
import { BayIcon } from "./BayIcon"
import type { Exchange, ForumNote } from "./bay-diary"
import { clockOf, dayOf } from "./data"

type Props = {
  notes: ForumNote[]
  viewed: number
  busy: boolean
  nameOf: (id: string) => string
  ask: (turn: Exchange, peer: string) => void
  markRead: (at: number) => void
}

export function BayNotes({ notes, viewed, busy, nameOf, ask, markRead }: Props) {
  const [selected, select] = useState<string>()
  const [expanded, expand] = useState(false)
  const newest = notes[0]
  if (!newest) return null
  const unread = notes.filter(n => n.at > viewed).length
  const index = Math.max(0, notes.findIndex(n => n.href === selected))
  const note = notes[index]
  const turn = note.exchange
  const peer = note.peer && nameOf(note.peer)
  function collapse() {
    select(undefined)
    expand(false)
    if (unread) markRead(newest.at)
  }
  return <section className="bay-social" aria-label="论坛纸条">
    <div className="paper-head">
      <BayIcon i={4} size={28}/>
      <b>论坛纸条</b>
      {!!unread && <span className="paper-count">{unread} 条新动态</span>}
      <button disabled={busy} onClick={() => unread || expanded ? collapse() : expand(true)}>
        {unread ? <><Check size={15}/>全部看过了</> : expanded ? "收起" : <>翻看最近 {notes.length} 条<ChevronDown size={15}/></>}
      </button>
    </div>
    {(unread > 0 || expanded) && <div className="paper-content">
      <div aria-live="polite" aria-atomic="true">
        <a className="paper-title" href={note.href}>
          {note.title}<ArrowUpRight size={15}/>
        </a>
        {turn && <p><b>{nameOf(turn.parent.author)}</b>{turn.parent.body}</p>}
        <p><b>{nameOf(note.author)}</b>{note.body}</p>
      </div>
      <div className="paper-actions">
        <time dateTime={new Date(note.at).toISOString()}>{dayOf(note.at).slice(5).replace("-", "/")} {clockOf(note.at)}</time>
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
