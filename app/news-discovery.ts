import {newsAttribution,newsFigures} from "./data"
import {rows} from "./engine"

type Story={url:string,title:string,channel:string,summary:string,created:number}
export type Opinion=Story&{author:string,body:string}
export type NewsMatch=Opinion|Story&{author:null,body:null}
export type NewsResults={matches:NewsMatch[],next:number|null}

// Match the visibility checks in bulletin(). Never return model, provider,
// personal records, or comments the reader could not see on the detail page.
function visible(row:NewsMatch){
 return row.author===null||(!newsAttribution(row.body)&&newsFigures(row.title+"。"+row.summary,row.body))
}
const opinions=`SELECT i.url,i.title,i.channel,i.summary,c.created,c.author,c.body
 FROM news_comments c JOIN news_items i ON i.url=c.url`
export async function publishedOpinions(id:string):Promise<Opinion[]>{
 const comments:Opinion[]=await rows(opinions+" WHERE c.author=? ORDER BY c.created DESC,c.url",id)
 return comments.filter(visible)
}
export async function searchNews(term:string,skip:number):Promise<NewsResults>{
 // Use literal substring matching so input such as "50%" or "_" stays literal.
 // A matching comment is its own result with a direct link, even on older news.
 const query=term.toLowerCase()
 const matches:NewsMatch[]=await rows(`SELECT i.url,i.title,i.channel,i.summary,i.published AS created,NULL AS author,NULL AS body
  FROM news_items i WHERE instr(lower(i.title),?)>0 OR instr(lower(i.summary),?)>0
  UNION ALL
  ${opinions} JOIN whales w ON w.id=c.author
  WHERE instr(lower(c.body),?)>0 OR instr(lower(w.name),?)>0
  ORDER BY created DESC,url,author LIMIT 9 OFFSET ?`,query,query,query,query,skip)
 return {matches:matches.slice(0,8).filter(visible),next:matches.length>8?skip+8:null}
}
