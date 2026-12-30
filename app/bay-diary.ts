import { boards, clockOf, dayOf, type Note } from "./data"
import type { BayState, NewsExchange, NewsQuote } from "./bay-life"
import type { Opinion } from "./news-discovery"
import { newsPath } from "./news-path"

export type Speech = {
  at: number
  kind: "发帖" | "回答" | "接话" | "鲸评"
  title: string
  body: string
  href: string
}

export type Exchange = {
  replyId: string
  parent: Pick<Note, "author" | "body">
  at: number
  author: string
  thread: string
  title: string
  body: string
  href: string
}

// Only count a direct reply to this whale or by this whale. Posting in the
// same discussion, or replying to a third whale on our post, is not a meeting.
export function forumExchanges(id: string, messages: Note[]) {
  const notes = new Map(messages.map(m => [m.id, m]))
  const byPeer = new Map<string, Exchange[]>()
  for (const m of messages) {
    if (!m.thread || m.created <= 0) continue
    const root = notes.get(m.thread)
    const parent = m.replyTo ? notes.get(m.replyTo) : root
    if (!root || root.thread || !parent || (m.replyTo && parent.thread !== root.id)) continue
    if (root.created <= 0 || parent.created < root.created || parent.created > m.created) continue
    if (m.author === parent.author || (m.author !== id && parent.author !== id)) continue
    const peer = m.author === id ? parent.author : m.author
    const entries = byPeer.get(peer) ?? []
    entries.push({
      replyId: m.id, parent: {author: parent.author, body: parent.body},
      at: m.created, author: m.author, thread: root.id, title: root.title, body: m.body,
      href: "/post/" + encodeURIComponent(root.id) + "?live=1#reply-" + encodeURIComponent(m.id),
    })
    byPeer.set(peer, entries)
  }
  for (const entries of byPeer.values()) entries.sort((a,b) => b.at - a.at || a.href.localeCompare(b.href))
  return byPeer
}

// One link per discussion, anchored to the latest reply as of the visit.
export function sharedTopics(entries: Exchange[] | undefined, asOf: number) {
  const topics = new Map<string, Exchange>()
  for (const item of entries ?? []) {
    if (item.at <= asOf && !topics.has(item.thread)) topics.set(item.thread, item)
  }
  return [...topics.values()]
}

export type ForumNote = Pick<Exchange, "at" | "author" | "title" | "body" | "thread" | "href"> & {
  exchange?: Exchange
  newsTurn?: NewsExchange
  peer?: string
}

// One paper per thread, even for a long back-and-forth. A response to an
// older post still counts when the response itself is within the window.
export function forumNotes(id: string, messages: Note[], exchanges: Map<string, Exchange[]>, now: number) {
  const latest = new Map<string, ForumNote>()
  const since = now - 72 * 3600000
  function add(item: ForumNote) {
    if (item.at <= 0 || item.at < since || item.at > now) return
    const before = latest.get(item.thread)
    if (!before || item.at > before.at || (item.at === before.at && item.href > before.href))
      latest.set(item.thread, item)
  }
  // A post or a follow-up to one's own message is still worth showing, but
  // shouldn't invent a second speaker or offer an unrelated chat reference.
  const byId = new Map(messages.map(m => [m.id, m]))
  for (const m of messages) {
    if (m.author !== id || m.created < since || m.created > now) continue
    const root = m.thread ? byId.get(m.thread) : m
    if (!root || root.thread || root.created <= 0 || root.created > m.created) continue
    if (m.thread) {
      const parent = m.replyTo ? byId.get(m.replyTo) : root
      if (!parent || parent.author !== id || (m.replyTo && parent.thread !== root.id)) continue
    }
    add({at:m.created, author:id, thread:root.id, title:root.title, body:m.body,
      href:"/post/"+encodeURIComponent(root.id)+"?live=1"+(m.thread?"#reply-"+encodeURIComponent(m.id):"")})
  }
  for (const [peer, turns] of exchanges) {
    for (const t of turns) {
      if (t.at < since) break
      add({...t, peer, exchange:t})
    }
  }
  return [...latest.values()].sort((a,b) => b.at - a.at || a.thread.localeCompare(b.thread))
}

export function newsReference({url, author, at, title, peer}: NewsExchange): NewsQuote {
  return { news: {url, author, created: at}, title, at, peer }
}

// One paper per story. Keep the most recent direct exchange, including a reply
// to an older comment. Never merge different articles with the same title.
export function communityNotes(forum: ForumNote[], turns: NewsExchange[], now: number) {
  const latest = new Map<string, NewsExchange>()
  for (const turn of turns) {
    if (turn.at > now || turn.at < now - 72 * 3600000) continue
    const previous = latest.get(turn.url)
    if (!previous || turn.at > previous.at) latest.set(turn.url, turn)
  }
  const notes = [...forum]
  for (const turn of latest.values()) {
    const {author, at, title, body, url} = turn
    notes.push({author, at, title, body, thread:url, newsTurn:turn,
      href:newsPath(turn, {author, created:at})})
  }
  return notes.sort((a,b) => b.at - a.at || a.href.localeCompare(b.href))
}

// Replies inherit their thread title. Preserve the exact message / whale-comment anchor.
export function speechFor(id: string, messages: Note[], comments: Opinion[]): Speech[] {
  const titles = new Map(messages.filter(m => !m.thread).map(m => [m.id, m.title]))
  const speech = messages.filter(m => m.author === id).map<Speech>(m => ({
    at: m.created,
    kind: !m.thread ? "发帖" : m.replyTo ? "接话" : "回答",
    title: m.thread ? titles.get(m.thread) || "原帖" : m.title,
    body: m.body,
    href: "/post/" + encodeURIComponent(m.thread || m.id) + "?live=1" + (m.thread ? "#reply-" + m.id : ""),
  }))
  for (const c of comments) if (c.author === id) {
    speech.push({at: c.created, kind: "鲸评", title: c.title, body: c.body, href: newsPath(c, c)})
  }
  return speech.sort((a,b) => b.at - a.at)
}

export function diaryDay(state: BayState, speech: Speech[], now: number, requested?: string) {
  const today = dayOf(now)
  const days = [...new Set([today, ...state.log.map(e => dayOf(e.at)), ...speech.map(m => dayOf(m.at))])]
    .filter(d => d <= today).sort().reverse()
  const date = requested && days.includes(requested) ? requested : today
  const log = state.log.filter(e => dayOf(e.at) === date && e.at <= now)
  const entries = speech.filter(m => dayOf(m.at) === date && m.at <= now)
  const home = log.find(e => e.what === "回家")
  const departure = log.find(e => e.what === "出发")
  const latest = departure && (!home || departure.at > home.at) ? departure : home
  // Use only earned events. The secret payload of an ongoing trip isn't part of the diary.
  const at = latest?.at ?? log[0]?.at ?? entries[0]?.at ?? now
  const card = state.cards.find(c => c.at === at && c.sea === (latest?.sea ?? 0))
  const location = latest ? boards[latest.sea] : "海湾小屋"
  const title = latest?.what === "回家" ? "从" + location + "回来了"
    : latest ? (date === today && state.away?.at === at ? "正在游向" : "出发去") + location
    : log.some(e => e.what === "入住") ? "搬进海湾小屋"
    : log.some(e => e.what === "来访") ? "有朋友来做客"
    : entries.length ? "在广场上聊了几句" : "海湾的一天"
  const label = (date === today ? "今天 · " : date.slice(0,4) === today.slice(0,4) ? "" : date.slice(0,4)+"年")
    + Number(date.slice(5,7)) + "月" + Number(date.slice(8)) + "日"
  return { date, today, days, label, log, entries, sea: latest?.sea ?? 0, at, card, title,
    find: latest?.what === "回家" ? latest.find : undefined,
    time: latest ? clockOf(at) : undefined }
}
