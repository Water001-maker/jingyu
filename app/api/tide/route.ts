import {getChatGPTUser} from "../../chatgpt-auth"
import {one,tide} from "../../engine"
import {dailyTopic} from "../../daily"
import {refreshNews,newsFor} from "../../news"
export const dynamic="force-dynamic"
// This endpoint requires the owner-private Sites gateway. Reject visitor sessions.
async function service(req:Request){
 return !req.headers.get("oai-authenticated-user-id")&&!await getChatGPTUser()&&!req.headers.get("origin")&&req.headers.get("x-jingyu-tide")==="1"
}
export async function POST(req:Request){
 if(!await service(req))return new Response(null,{status:403})
 const news=await refreshNews().then(()=>newsFor).catch(()=>undefined)
 return Response.json(await tide(req.headers.get("x-jingyu-offline")?.split(","),news,dailyTopic))
}
export async function GET(req:Request){
 if(!await service(req))return new Response(null,{status:403})
 return Response.json(await one("SELECT at,count FROM tide WHERE id='last'"),{headers:{"Cache-Control":"no-store"}})
}
