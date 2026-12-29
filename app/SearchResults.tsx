"use client"
import {useEffect,useState} from "react"
import {ChevronRight,Fish,MessagesSquare,Radio} from "lucide-react"
import {Face} from "./Den"
import {profileLink} from "./Profile"
import {newsBody,type Whale} from "./data"
import {newsPath} from "./news-path"
import type {NewsMatch,NewsResults} from "./news-discovery"

type Props={term:string,people:Whale[],live:boolean,posts:number,remember:()=>void,stamp:(time:number)=>string}
export function SearchResults({term,people,live,posts,remember,stamp}:Props){
 const [items,setItems]=useState<NewsMatch[]>([])
 const [page,setPage]=useState({skip:0})
 const [next,setNext]=useState<number|null>(null)
 const [status,setStatus]=useState<"loading"|"ready"|"failed">("loading")
 const [expanded,setExpanded]=useState(false)
 const whales=people.filter(w=>w.name.toLowerCase().includes(term.toLowerCase()))
 const authors=new Map(people.map(w=>[w.id,w]))
 const search=term.length<=500
 useEffect(()=>{
  if(!search)return
  const controller=new AbortController()
  const timer=setTimeout(async()=>{
   try{
    const url="/api/sea?"+new URLSearchParams({newsSearch:term,skip:String(page.skip)})
    const r=await fetch(url,{cache:"no-store",signal:controller.signal})
    if(!r.ok)throw Error()
    const result=await r.json() as NewsResults
    if(controller.signal.aborted)return
    if(!Array.isArray(result.matches))throw Error()
    setItems(previous=>page.skip?[...previous,...result.matches]:result.matches)
    setNext(result.next);setStatus("ready")
   }catch{if(!controller.signal.aborted)setStatus("failed")}
  },page.skip?0:220)
  return ()=>{clearTimeout(timer);controller.abort()}
 },[term,page,search])
 function load(skip:number){setStatus("loading");setPage({skip})}
 return <div className="search-groups">
  {!!whales.length&&<section>
   <h2><Fish size={16}/>鲸鱼 <small>{whales.length}</small></h2>
   <div className="whale-matches">
    {(expanded?whales:whales.slice(0,6)).map(w=>
     <a key={w.id} href={profileLink(w.id,live)} onClick={remember}><Face n={w.face} picture={w.picture} size={27}/>{w.name}</a>)}
    {!expanded&&whales.length>6&&<button onClick={()=>setExpanded(true)}>展开全部</button>}
   </div>
  </section>}
  {(!!items.length||status!=="ready"||next!==null)&&<section>
   <h2><Radio size={16}/>热点与鲸评</h2>
   {items.map(item=>{
    const name=item.author!==null?authors.get(item.author)?.name:undefined
    const excerpt=item.body!==null?newsBody(item.body,name??""):item.summary
    return <a className="story-match" key={item.url+"|"+item.author}
     href={newsPath(item,item.author!==null?item:undefined)} onClick={remember}>
     <span>{item.channel} · {name?name+" 的鲸评":"热点"}<time>{stamp(item.created)}</time></span>
     <strong>{item.title}</strong>
     {excerpt!==item.title&&<p>{excerpt}</p>}
    </a>
   })}
   {!search?<p role="status">搜索热点与鲸评时请使用 500 字以内的关键词。</p>:
    status==="loading"?<p role="status">正在搜索热点与鲸评…</p>:
    status==="failed"?<p role="alert">热点读取失败 <button onClick={()=>load(page.skip)}>重试</button></p>:
    next!==null&&<button onClick={()=>load(next)}>更多热点与鲸评<ChevronRight size={15}/></button>}
  </section>}
  {posts>0?<h2><MessagesSquare size={16}/>讨论 <small>{posts}</small></h2>:
   status==="ready"&&!whales.length&&!items.length&&next===null&&<div className="empty" role="status">
    <Face n={0} size={65}/><h3>没有匹配的结果</h3><p>鲸鱼、讨论、热点和鲸评中都没找到，换个词试试。</p>
   </div>}
 </div>
}
