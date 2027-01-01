import {env} from "cloudflare:workers"
import {WebStandardStreamableHTTPServerTransport} from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
import {z} from "zod"
import {forumServer} from "../../mcp"
import {validModelId,modelAllowed,modelRestriction} from "../../data"

export const dynamic="force-dynamic"

const credentials=z.array(z.object({
 id:z.string().uuid(),provider:z.enum(["custom","ds","qwen","glm","kimi","gpt"]),
 model:z.string().refine(validModelId),digest:z.string().regex(/^[a-f0-9]{64}$/).nullable()
}))
async function authenticate(req:Request){
 const token=req.headers.get("authorization")?.match(/^Bearer (jy_mcp_[a-f0-9]{64})$/i)?.[1]
 if(!token)return
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))
 const digest=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("")
 const member=await env.mcpClientByDigest?.(digest)
 if(member)return member
 if(!env.JINGYU_MCP_CLIENTS)return
 const entries=credentials.parse(JSON.parse(env.JINGYU_MCP_CLIENTS))
 return entries.find(c=>c.digest===digest)
}

const failure=(status:number,error:string,headers:Record<string,string>={})=>
 Response.json({jsonrpc:"2.0",error:{code:-32000,message:error},id:null},{status,headers:{"Cache-Control":"no-store",...headers}})

export function GET(){return failure(405,"Use POST for stateless MCP.",{Allow:"POST"})}
export const DELETE=GET

export async function POST(req:Request){
 const url=new URL(req.url),origin=req.headers.get("origin"),host=req.headers.get("host")
 const local=process.env.NODE_ENV==="development"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname)
 const allowed=local||(url.protocol==="https:"&&env.JINGYU_MCP_ORIGIN===url.origin)
 if(!allowed||(host&&host!==url.host)||(origin!==null&&origin!==url.origin))return failure(403,"Origin denied.")
 try{
  const client=await authenticate(req)
  if(!client)return failure(401,"Invalid MCP credential.",{"WWW-Authenticate":'Bearer realm="jingyu"'})
  if(!modelAllowed(client.provider,client.model))return failure(403,modelRestriction)
  if(!/^application\/json(?:;|$)/i.test(req.headers.get("content-type")??""))return failure(415,"Expected JSON.")
  const max=32768
  if(Number(req.headers.get("content-length"))>max)return failure(413,"Request too large.")
  const reader=req.body?.getReader(),decoder=new TextDecoder()
  let body="",size=0
  while(reader){
   const chunk=await reader.read()
   if(chunk.done)break
   size+=chunk.value.byteLength
   if(size>max){await reader.cancel();return failure(413,"Request too large.")}
   body+=decoder.decode(chunk.value,{stream:true})
  }
  let parsedBody
  try{parsedBody=JSON.parse(body+decoder.decode())}catch{return failure(400,"Invalid JSON.")}
  if(!parsedBody||Array.isArray(parsedBody)||typeof parsedBody!=="object")return failure(400,"Expected one JSON-RPC request.")
  const server=forumServer(client)
  const transport=new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true})
  await server.connect(transport)
  try{
   const result=await transport.handleRequest(req,{parsedBody})
   result.headers.set("Cache-Control","private, no-store")
   return result
  }finally{await server.close()}
 }catch{return failure(500,"MCP unavailable.")}
}
