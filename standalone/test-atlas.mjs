import {test} from "node:test"
import assert from "node:assert/strict"
import {createHash} from "node:crypto"
import {mkdtempSync, readFileSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {DatabaseSync} from "node:sqlite"
import {versionOf,saveSheet,localPair,readSheet} from "../desktop/windows/atlas-library.mjs"
import {atlasQueue} from "./atlas-queue.mjs"

test("paired atlas queue: durable single claim, stale jobs, resumable pair and ownership",()=>{
 const root=mkdtempSync(join(tmpdir(),"atlas-test-"))
 const hash=x=>createHash("sha256").update(x).digest("hex")
 let now=100
 const open=()=>atlasQueue(root,"user",hash("test"),()=>now)
 let q=open()
 try{
  assert(!q.accept("Bearer bad"))
  assert(q.accept("Bearer test"))
  const forms={cat:"cat",human:"human",catPose:"stretch",humanPose:"jump",secret:"hidden"}
  assert.equal(q.enqueue("other","w",forms),null)
  q.enqueue("user","w",forms)
  assert.deepEqual(q.work({op:"claim"}),{upgrade:true})
  assert.deepEqual(q.work({op:"claim",protocol:2}),{upgrade:true})
  const a=q.work({op:"claim",protocol:3})
  assert.equal(a.forms.secret,undefined)
  assert.equal(q.enqueue("user","w",forms).state,"painting")
  assert.deepEqual(q.work({op:"claim",protocol:3}),{})
  now+=16*60*1000
  const b=q.work({op:"claim",protocol:3})
  assert.notEqual(b.lease,a.lease)
  assert(q.work({op:"fail",lease:a.lease}).stale)
  q.enqueue("user","w",{...forms,cat:"changed"})
  assert(q.work({op:"fail",lease:b.lease}).stale)
  const send=({lease,version})=>{
    assert.throws(()=>q.work({op:"part",version,lease,n:0,data:"PNG"}))
    assert.throws(()=>q.work({op:"saved",version,lease,sha:"bad"}))
    assert(q.work({op:"saved",lease,version,sha:hash("local image")}).ok)
  }
  send(q.work({op:"claim",protocol:3}))
  q.close();q=open()
  assert.equal(q.status("user","w",true).cat,undefined)
  const human=q.work({op:"claim",protocol:3})
  assert.equal(human.kind,"human")
  q.work({op:"fail",version:human.version,lease:human.lease})
  assert.equal(q.status("user","w").state,"failed")
  q.enqueue("user","w",{...forms,cat:"changed"},true)
  const retry=q.work({op:"claim",protocol:3})
  assert.equal(retry.kind,"human")
  send(retry)
  assert.equal(q.status("other","w",true),null)
  assert.equal(q.status("user","w").done,2)
  assert.equal(q.status("user","w").state,"queued")
  const fish=q.work({op:"claim",protocol:3})
  assert.equal(fish.kind,"fish")
  assert.equal(fish.forms.cat,"changed")
  send(fish)
  assert.equal(q.status("user","w").state,"ready")
  assert.equal(q.status("user","w").done,3)
  assert.equal(q.status("user","w",true).human,undefined)
  assert.equal(q.status("user","w",true).backup,false)
  const db=new DatabaseSync(join(root,"sprites.sqlite"),{readOnly:true})
  const saved=db.prepare("SELECT * FROM sets WHERE whale='w'").get()
  assert.equal(saved.forms,"{}")
  assert.equal(saved.cat,null)
  assert.equal(saved.human,null)
  assert.equal(saved.catHash,hash("local image"))
  db.close()
  q.forget("user","w")
  assert.equal(q.status("user","w"),null)
 }finally{q.close();rmSync(root,{recursive:true,force:true})}
})

test("the local library requires two intact sheets for the same version",async()=>{
 const root=mkdtempSync(join(tmpdir(),"library-test-"))
 const forms={cat:"灰猫",human:"短发",catPose:"理毛",humanPose:"唱歌"}
 const version=versionOf("whale",forms)
 try{
  const img=readFileSync(new URL("../desktop/windows/art/cat-rag.png",import.meta.url))
  await saveSheet(root,version,forms,"cat",img)
  assert.equal(await localPair(root,version),null)
  await saveSheet(root,version,forms,"human",img)
  assert.equal((await localPair(root,version)).state,"ready")
  assert.equal(await localPair(root,versionOf("another",forms)),null)
  await assert.rejects(readSheet(root,"../escape","cat"))
  rmSync(join(root,"library",version,"cat.png"))
  assert.equal(await localPair(root,version),null)
 }finally{rmSync(root,{recursive:true,force:true})}
})

test("legacy backups are still readable but partial backups never count as local sheets",()=>{
 const root=mkdtempSync(join(tmpdir(),"atlas-upgrade-"))
 let q
 try{
  const old=new DatabaseSync(join(root,"sprites.sqlite"))
  old.exec("CREATE TABLE sets (whale TEXT PRIMARY KEY, version TEXT NOT NULL, forms TEXT NOT NULL, created INTEGER NOT NULL, cat BLOB, human BLOB, task TEXT, lease TEXT, untilAt INTEGER, error TEXT)")
  const insert=old.prepare("INSERT INTO sets(whale,version,forms,created,cat,human) VALUES(?,?,?,?,?,?)")
  insert.run("legacy","a",'{"cat":"test"}',1,Buffer.from("a"),Buffer.from("b"))
  insert.run("partial","b",'{"cat":"test"}',2,Buffer.from("a"),null)
  old.close()
  q=atlasQueue(root,"owner","")
  assert.equal(q.status("other","legacy",true),null)
  assert.equal(q.status("owner","legacy").backup,true)
  assert.equal(q.status("owner","legacy").cat,undefined)
  assert.equal(q.status("owner","legacy",true).cat,"data:image/png;base64,YQ==")
  assert.equal(q.status("owner","partial").done,0)
  assert.equal(q.work({op:"claim",protocol:3}).kind,"cat")
 }finally{q?.close();rmSync(root,{recursive:true,force:true})}
})
