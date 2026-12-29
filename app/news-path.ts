import type {NewsComment} from "./news"

// The original chart and a later appearance of the same term have different
// primary keys. Only bare Weibo search URLs can use the compact term encoding.
const weiboPrefix="https://s.weibo.com/weibo?q="

// Both bounds are inclusive milliseconds, measured at comment publication.
export function commentRange(params:URLSearchParams){
 const bound=(name:string)=>{
  const raw=params.get(name)
  if(raw&&/^\d{1,15}$/.test(raw))return Number(raw)
 }
 const since=bound("since"),until=bound("until")
 if(since===undefined&&until===undefined)return
 return {since,until,includes:(created:number)=>
  (since===undefined||created>=since)&&(until===undefined||created<=until)}
}

// Keep the preceding turn out of the range's counts, search and sorting.
export function previousComments(comments:NewsComment[],since:number){
 const previous=new Map<string,NewsComment>()
 for(const c of comments){
  if(c.created>=since)continue
  const last=previous.get(c.url)
  if(!last||c.created>last.created||c.created===last.created&&c.author>last.author)previous.set(c.url,c)
 }
 return previous
}

// Resolve only explicit references to visible earlier comments on this story.
// Older rows have no target, even if their authors happen to alternate.
export function replyLinks(comments:NewsComment[],authors:ReadonlyMap<string,{name:string}>){
 const links=new Map<NewsComment,NewsComment>()
 const byId=new Map(comments.map(c=>[c.url+"#"+commentId(c),c]))
 for(const c of comments){
  if(!c.replyAuthor||c.replyCreated==null||c.replyAuthor===c.author||c.replyCreated>=c.created)continue
  const prior=byId.get(c.url+"#"+commentId({author:c.replyAuthor,created:c.replyCreated}))
  if(prior&&authors.get(prior.author)?.name.trim()&&authors.get(c.author)?.name.trim())links.set(c,prior)
 }
 return links
}

// A → B → A is a return, including when the first two messages precede the window.
export function conversation(turns:NewsComment[],links:Map<NewsComment,NewsComment>,previous?:NewsComment){
 const returned=new Set(turns.filter(c=>{
  const parent=links.get(c)
  return parent&&links.get(parent)?.author===c.author
 }))
 const parent=links.get(turns[0])
 const first=parent&&links.get(parent)
 const prior=parent?(first&&returned.has(turns[0])?[first,parent]:[parent]):previous?[previous]:[]
 return {returned,prior}
}

export function commentId(comment:{author:string,created:number}){
 return "comment-"+comment.author+"-"+comment.created
}
export function newsPath(item:{url:string},comment?:{author:string,created:number}){
 const trend=item.url.startsWith(weiboPrefix)&&!item.url.includes("#")
 const key=trend?decodeURIComponent(item.url.slice(weiboPrefix.length)):item.url
 const code=btoa(String.fromCharCode(...new TextEncoder().encode(key))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"")
 return "/news/"+(trend?"w-":"r-")+code+(comment?"#"+commentId(comment):"")
}
export function sourceUrl(id:string){
 if(!/^[wr]-[A-Za-z0-9_-]{1,860}$/.test(id))return ""
 try{
  const bytes=atob(id.slice(2).replaceAll("-","+").replaceAll("_","/"))
  const key=new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(bytes,c=>c.charCodeAt(0)))
  return id.startsWith("w-")?weiboPrefix+encodeURIComponent(key):key.startsWith("https://")?key:""
 }catch{return ""}
}
