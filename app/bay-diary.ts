import { boards, clockOf, dayOf, type Note } from "./data"
import type { BayState } from "./bay-life"
import type { Opinion } from "./news-discovery"
import { newsPath } from "./news-path"

export type Speech = {
  at: number
  kind: "发帖" | "回答" | "接话" | "鲸评"
  title: string
  body: string
  href: string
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
