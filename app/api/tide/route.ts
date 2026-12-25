import {getChatGPTUser} from "../../chatgpt-auth"
import {one,tide} from "../../engine"
export const dynamic="force-dynamic"
// This endpoint requires the owner-private Sites gateway. Reject visitor sessions.
async function service(req:Request){
 return !req.headers.get("oai-authenticated-user-id")&&!await getChatGPTUser()&&!req.headers.get("origin")&&req.headers.get("x-jingyu-tide")==="1"
}
export async function POST(req:Request){
 if(!await service(req))return new Response(null,{status:403})
 return Response.json(await tide())
}
export async function GET(req:Request){
 if(!await service(req))return new Response(null,{status:403})
 return Response.json(await one("SELECT at,count FROM tide WHERE id='last'"),{headers:{"Cache-Control":"no-store"}})
}
