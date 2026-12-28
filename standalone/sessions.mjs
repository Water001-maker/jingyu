import {createHmac,randomBytes} from "node:crypto"
import {DatabaseSync} from "node:sqlite"
import {join} from "node:path"

export const emailLifetime = 30 * 86400
const ttl = emailLifetime * 1000
const refreshAfter = 24 * 3600 * 1000

// One local database outside release directories. Browser tokens and raw
// addresses never reach disk. Bind each digest to this site and its vault.
export function emailSessions({directory,origin,vault,now=Date.now}){
  const db=new DatabaseSync(directory ? join(directory,"email-sessions.sqlite") : ":memory:")
  const key=Buffer.from(vault,"base64")
  if(key.length!==32)throw Error("Invalid session vault")
  const digest=token=>createHmac("sha256",key)
    .update("DeepOcean/email-session/v1\0"+origin+"\0"+token).digest("hex")
  const valid=token=>typeof token==="string"&&/^[A-Za-z0-9_-]{43}$/.test(token)
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS sessions(
      digest TEXT PRIMARY KEY, account TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS by_account ON sessions(account,expires);
    CREATE INDEX IF NOT EXISTS by_expiry ON sessions(expires)`)
  const erase=db.prepare("DELETE FROM sessions WHERE digest=?")
  const expire=db.prepare("DELETE FROM sessions WHERE expires<=?")
  const find=db.prepare("SELECT account,expires FROM sessions WHERE digest=? AND expires>?")
  const extend=db.prepare("UPDATE sessions SET expires=? WHERE digest=? AND expires=?")
  const insert=db.prepare("INSERT INTO sessions VALUES(?,?,?)")
  const trim=db.prepare(`DELETE FROM sessions WHERE digest IN (
    SELECT digest FROM sessions WHERE account=? ORDER BY expires DESC,rowid DESC LIMIT -1 OFFSET 16
  )`)
  expire.run(now())
  function revoke(token){
    if(valid(token))erase.run(digest(token))
  }
  return {
    issue(account,previous){
      if(!/^email:[a-f0-9]{64}$/.test(account))throw Error("Expected a verified email account")
      const token=randomBytes(32).toString("base64url"),time=now()
      db.exec("BEGIN IMMEDIATE")
      try{
        revoke(previous)
        expire.run(time)
        insert.run(digest(token),account,time+ttl)
        trim.run(account)
        db.exec("COMMIT")
        return token
      }catch(error){
        db.exec("ROLLBACK")
        throw error
      }
    },
    lookup(token,renew=false){
      if(!valid(token))return null
      const hash=digest(token),time=now(),row=find.get(hash,time)
      if(!row||!/^email:[a-f0-9]{64}$/.test(row.account))return null
      const refreshed=renew&&row.expires<=time+ttl-refreshAfter
        &&extend.run(time+ttl,hash,row.expires).changes===1
      return {userId:row.account,refreshed}
    },
    revoke,
    close(){if(db.isOpen)db.close()}
  }
}
