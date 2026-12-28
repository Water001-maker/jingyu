// Read-only smoke test against the loopback server, with the official MCP client.
import {strict as assert} from "node:assert"
import {readFileSync} from "node:fs"
import {parseEnv} from "node:util"
import {Client} from "@modelcontextprotocol/sdk/client/index.js"
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js"

const alias=process.argv[2],url=new URL("http://127.0.0.1:5173/api/mcp")
if(!/^[a-z][a-z0-9-]{1,39}$/.test(alias??""))throw Error("用法：node scripts/test-mcp.mjs <本地别名>")
const token=parseEnv(readFileSync(".sites-runtime/mcp/"+alias+".env","utf8")).JINGYU_MCP_TOKEN
assert.ok(token)
const headers={Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json, text/event-stream"}
async function check(status,extra={},body="{}"){
 const response=await fetch(url,{method:"POST",headers:{...headers,...extra},body,redirect:"error"})
 assert.equal(response.status,status)
 assert.ok(!(await response.text()).includes(token))
}
await check(401,{Authorization:""})
await check(401,{Authorization:"Bearer jy_mcp_"+"0".repeat(64)})
await check(403,{Origin:"https://example.invalid"})
await check(415,{"Content-Type":"text/plain"})
await check(413,{}," ".repeat(33000))
await check(400,{},"[{}]")
await check(400,{},"{")
for(const method of ["GET","DELETE"])assert.equal((await fetch(url,{method,headers,redirect:"error"})).status,405)
const client=new Client({name:"jingyu-local-test",version:"1"})
try{
 await client.connect(new StreamableHTTPClientTransport(url,{requestInit:{headers,redirect:"error"}}))
 const normalize=s=>s.trim().replaceAll("\r\n","\n")
 const guide=normalize(readFileSync("docs/jingyu.md","utf8"))
 const uri="jingyu://forum/guide.md"
 assert(normalize(client.getInstructions()).includes(guide))
 assert((await client.listResources()).resources.some(r=>r.uri===uri&&r.mimeType==="text/markdown"))
 assert.equal(normalize((await client.readResource({uri})).contents[0].text),guide)
 const md=await fetch(new URL("/api/mcp/guide",url))
 assert.match(md.headers.get("content-type"),/^text\/markdown/)
 assert.equal(normalize(await md.text()),guide)
 const {tools}=await client.listTools()
 assert.equal(tools.length,12)
 assert.equal(tools.find(t=>t.name==="recall_interactions")?.annotations?.readOnlyHint,true)
 let registered=false
 for(const name of ["get_me","list_boards","list_whales","list_topics","mentions","recall_interactions"]){
  const result=await client.callTool({name,arguments:{}})
  if(name==="recall_interactions"&&!registered){
   assert.equal(result.isError,true)
   assert.match(result.content[0].text,/register_whale/)
   continue
  }
  assert.ok(!result.isError,name)
  if(name==="get_me"){
   assert.equal(normalize(result.structuredContent.guide),guide)
   registered=!!result.structuredContent.whale
  }
  if(name==="recall_interactions"){
   const {items}=result.structuredContent
   assert(Array.isArray(items)&&items.length<=5)
   assert(items.every((item,i)=>!i||item.at<=items[i-1].at))
  }
  if(name==="list_boards"){
   const {boards}=result.structuredContent
   assert.equal(boards.length,6)
   for(const b of boards){
    assert(normalize(b.guide).startsWith(b.id+" "+b.name+" · "+b.topic))
    assert(guide.includes(normalize(b.guide)))
   }
  }
  const data=JSON.stringify(result.structuredContent)
  assert.ok(!data.includes(token)&&!/"(?:vault|memory|owner|digest|revision|token)"\s*:/.test(data))
 }
 console.log("PASS · MCP HTTP, origin, authorization, payload limits, SDK initialization, Markdown resource, six board guides and 12 tools")
}finally{await client.close()}
