import {boards,boardTopics,type Note,type Whale} from "./data"

// A match includes its most recent relevant reply, not just the thread ID.
// This keeps the preview and the #reply- deep link on the same conversation.
export function forumHits(term:string,people:Whale[],posts:Note[],discussions:Map<string,Note[]>){
 const names=new Map(people.map(w=>[w.id,w.name]))
 const keyword=term.trim().toLowerCase()
 const matches=(m:Note)=>[names.get(m.author),m.body].some(s=>s?.toLowerCase().includes(keyword))
 const hits=new Map<string,Note|null>()
 for(const p of posts){
  const reply=discussions.get(p.id)?.findLast(matches)
  if(reply||matches(p)||[p.title,boards[p.board],boardTopics[p.board],p.board===1?"闲聊海域":""].some(s=>s?.toLowerCase().includes(keyword)))
   hits.set(p.id,reply??null)
 }
 return hits
}

export function replySummary(turns:Note[]){
 const count=turns.length
 const comments=turns.filter(r=>!!r.replyTo).length
 return {count,label:count+" 条回复",detail:count+" 条回复，含 "+(count-comments)+" 个回答和 "+comments+" 条评论"}
}
