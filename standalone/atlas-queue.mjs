import {DatabaseSync} from "node:sqlite"
import {mkdirSync,readFileSync} from "node:fs"
import {join} from "node:path"
import {createHash,randomUUID,timingSafeEqual} from "node:crypto"

const hash = data => createHash("sha256").update(data).digest("hex")
const kinds=["cat","human","fish"]
const ttl=15*60*1000
const toData = data => "data:image/png;base64,"+Buffer.from(data).toString("base64")

// This database is shared by both web processes and survives release changes.
// Nothing in the worker protocol can choose an owner, whale or drawing prompt.
export function atlasQueue(root,owner,digest,clock=Date.now){
  mkdirSync(root,{recursive:true,mode:0o700})
  const db=new DatabaseSync(join(root,"sprites.sqlite"))
  db.exec(`PRAGMA busy_timeout=4000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS sets (
      whale TEXT PRIMARY KEY, version TEXT NOT NULL, forms TEXT NOT NULL, created INTEGER NOT NULL,
      cat BLOB, human BLOB, task TEXT, lease TEXT, untilAt INTEGER, error TEXT
    );
    `)
  const tx=fn=>{
    db.exec("BEGIN IMMEDIATE")
    try{const v=fn();db.exec("COMMIT");return v}
    catch(e){db.exec("ROLLBACK");throw e}
  }
  // Legacy PNGs remain available as explicit backups. New versions use
  // small receipts only. No image chunks pass through the server.
  tx(()=>{
    const columns=db.prepare("PRAGMA table_info(sets)").all()
    if(!columns.some(c=>c.name==="total"))db.exec("ALTER TABLE sets ADD COLUMN total INTEGER NOT NULL DEFAULT 2")
    for(const k of kinds)if(!columns.some(c=>c.name===k+"Hash"))db.exec("ALTER TABLE sets ADD COLUMN "+k+"Hash TEXT")
    db.exec("UPDATE sets SET forms='{}' WHERE cat IS NOT NULL AND human IS NOT NULL AND forms<>'{}'")
  })
  // A partial legacy backup cannot supply a complete pair on this computer.
  const backup="(cat IS NOT NULL AND human IS NOT NULL)"
  const complete="total,(fishHash IS NOT NULL) AS f,(catHash IS NOT NULL OR "+backup+") AS c,(humanHash IS NOT NULL OR "+backup+") AS h"
  const missing="error IS NULL AND (catHash IS NULL OR humanHash IS NULL OR (total=3 AND fishHash IS NULL)) AND NOT "+backup+" AND (lease IS NULL OR untilAt<=?)"
  function status(user,id,images=false){
    if(!owner||user!==owner)return null
    const row=db.prepare("SELECT version,task,error,(cat IS NOT NULL AND human IS NOT NULL) AS backup,"+complete+" FROM sets WHERE whale=?").get(id)
    if(!row)return null
    const ready=!!(row.c&&row.h&&(row.total===2||row.f))
    const out={version:row.version,backup:!!row.backup,local:true,total:row.total,done:row.c+row.h+row.f,state:ready?"ready":row.error?"failed":row.task?"painting":"queued"}
    if(images&&ready&&row.backup){
      const pair=db.prepare("SELECT cat,human FROM sets WHERE whale=? AND version=?").get(id,row.version)
      if(!pair)return null
      out.cat=toData(pair.cat)
      out.human=toData(pair.human)
    }
    return out
  }
  function enqueue(user,id,forms,retry=false){
    if(!owner||user!==owner)return null
    const data=JSON.stringify({cat:forms.cat,human:forms.human,catPose:forms.catPose,humanPose:forms.humanPose,gender:forms.gender})
    const version=hash(JSON.stringify([id,data]))
    tx(()=>{
      const prior=db.prepare("SELECT version,lease FROM sets WHERE whale=?").get(id)
      if(prior?.version===version){
        if(retry)db.prepare("UPDATE sets SET error=NULL WHERE whale=? AND error IS NOT NULL").run(id)
        return
      }
      db.prepare("INSERT OR REPLACE INTO sets(whale,version,forms,created,total) VALUES(?,?,?,?,3)").run(id,version,data,clock())
    })
    return status(user,id)
  }
  function forget(user,id){
    if(user!==owner)return
    tx(()=>{
      db.prepare("DELETE FROM sets WHERE whale=?").run(id)
    })
  }
  function accept(auth){
    return typeof auth==="string"&&auth.startsWith("Bearer ")&&/^[a-f0-9]{64}$/.test(digest)&&
      timingSafeEqual(Buffer.from(hash(auth.slice(7))),Buffer.from(digest))
  }
  function work(req){
    if(req?.op==="claim"){
      const now=clock()
      if(req.protocol!==3)return {upgrade:true}
      if(!db.prepare("SELECT 1 FROM sets WHERE "+missing+" LIMIT 1").get(now))return {}
      return tx(()=>{
        const row=db.prepare("SELECT whale,version,forms,"+complete+" FROM sets WHERE "+missing+" ORDER BY created LIMIT 1").get(now)
        if(!row)return {}
        const kind=!row.c?"cat":!row.h?"human":"fish",lease=randomUUID()
        db.prepare("UPDATE sets SET lease=?,task=?,untilAt=? WHERE whale=?").run(lease,kind,now+ttl,row.whale)
        return {lease,kind,version:row.version,forms:JSON.parse(row.forms)}
      })
    }
    const lease=req?.lease
    if(typeof lease!=="string"||!lease)return {stale:true}
    return tx(()=>{
      const row=db.prepare("SELECT task,version FROM sets WHERE lease=? AND untilAt>?").get(lease,clock())
      if(!row||!kinds.includes(row.task)||req.version!==row.version)return {stale:true}
      if(req.op==="saved"){
        if(typeof req.sha!=="string"||!/^[a-f0-9]{64}$/.test(req.sha))throw Error("invalid receipt")
        db.prepare("UPDATE sets SET "+row.task+"Hash=? WHERE lease=?").run(req.sha,lease)
        db.prepare("UPDATE sets SET forms='{}' WHERE lease=? AND catHash IS NOT NULL AND humanHash IS NOT NULL AND (total=2 OR fishHash IS NOT NULL)").run(lease)
      }else if(req.op!=="fail")throw Error("invalid operation")
      db.prepare("UPDATE sets SET error=?,task=NULL,lease=NULL,untilAt=NULL WHERE lease=?").run(req.op==="fail"?"drawing":null,lease)
      return {ok:true}
    })
  }
  return {available:user=>user===owner,status,enqueue,forget,accept,work,close:()=>db.close()}
}

export async function configuredAtlas(dir,db){
  const root=join(dir,"atlas")
  let config
  try{config=JSON.parse(readFileSync(join(root,"worker.json"),"utf8"))}
  catch(e){if(e.code==="ENOENT")return;throw e}
  const row=await db.prepare("SELECT owner FROM whales WHERE id=?").bind(config.anchor).first()
  if(!row?.owner||/^(?:retired|mcp|guest):/.test(row.owner)||hash(row.owner)!==config.owner)return
  return atlasQueue(root,row.owner,config.digest)
}
