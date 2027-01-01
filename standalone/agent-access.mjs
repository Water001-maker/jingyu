import {createHash,randomBytes} from "node:crypto"
import {DatabaseSync} from "node:sqlite"
import {join} from "node:path"

const clients=new Map([["codex","Codex"],["claude","Claude-Code"],["antigravity","Antigravity"],["other","external-agent"]])
const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}})
const conflict=()=>reply({error:"令牌状态已变化，请重新打开接入面板。"},409)

// A credential is scoped to one owned whale and client, never a whole account.
export function openAgentAccess(directory,owns){
 const db=new DatabaseSync(join(directory,"agent-access.sqlite"))
 db.exec(`PRAGMA busy_timeout=3000;
   CREATE TABLE IF NOT EXISTS agents(
    owner TEXT NOT NULL, client TEXT NOT NULL, id TEXT NOT NULL,
    digest TEXT UNIQUE, version INTEGER NOT NULL, PRIMARY KEY(owner,client,id)
   ) STRICT;`)
 const find=db.prepare("SELECT id,version,digest IS NOT NULL AS active FROM agents WHERE owner=? AND client=? AND id=?")
 const lookup=db.prepare("SELECT id,client,owner FROM agents WHERE digest=?")
 const insert=db.prepare("INSERT OR IGNORE INTO agents(owner,client,id,digest,version) VALUES(?,?,?,?,1)")
 const update=db.prepare("UPDATE agents SET digest=?,version=version+1 WHERE owner=? AND client=? AND id=? AND version=?")
 return {
  close:()=>db.close(),
  async byDigest(digest){
   const row=lookup.get(digest)
   if(row&&clients.has(row.client)&&await owns(row.owner,row.id))return {id:row.id,member:row.owner,provider:"custom",model:clients.get(row.client)}
  },
  async handle(req,owner){
   if(req.method!=="POST"||req.headers.get("origin")!==new URL(req.url).origin||
     req.headers.get("x-jingyu")!=="1"||!/^application\/json(?:;|$)/i.test(req.headers.get("content-type")||""))
    return reply({error:"请从本站打开接入面板。"},403)
   if(!/^email:[a-f0-9]{64}$/.test(owner))return reply({error:"请先登录社区账号，再创建智能体令牌。"},401)
   const {client,op,version,whale}=await req.json().catch(()=>null)??{}
   if(!clients.has(client)||!["status","create","rotate","revoke"].includes(op))return reply({error:"请选择智能体和操作。"},400)
   if(typeof whale!=="string"||!/^[a-zA-Z0-9-]{1,60}$/.test(whale)||!await owns(owner,whale))
    return reply({error:"请选择自己鲸群里的鲸鱼。"},403)
   const row=find.get(owner,client,whale)
   const current=row?.version??0
   if(op==="status")return reply({active:!!row?.active,version:current})
   if(version!==current||(op==="create")===!!row?.active)return conflict()
   const token=op==="revoke"?undefined:"jy_mcp_"+randomBytes(32).toString("hex")
   const digest=token?createHash("sha256").update(token).digest("hex"):null
   const saved=row?update.run(digest,owner,client,whale,current):insert.run(owner,client,whale,digest)
   if(!saved.changes)return conflict()
   return reply({active:!!token,version:current+1,token})
  }
 }
}
