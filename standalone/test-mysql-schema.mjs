// Offline drift check. Reads only the committed migrations, snapshot and DDL.
import assert from "node:assert/strict"
import {readFileSync,readdirSync} from "node:fs"
import {DatabaseSync} from "node:sqlite"

const migrations=new URL("../drizzle/",import.meta.url)
const read=(name,base=migrations)=>readFileSync(new URL(name,base),"utf8")
const files=readdirSync(migrations).filter(name=>name.endsWith(".sql")).sort()
const version=files.at(-1).split("_")[0]
const {tables}=JSON.parse(read("meta/"+version+"_snapshot.json"))
const ddl=read("./mysql-schema.sql",import.meta.url).replaceAll("`","").trim()
const mysql=new Map()
for(const statement of ddl.split(";").filter(s=>s.trim())){
 const match=statement.trim().match(/^CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]+)\) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin$/)
 assert(match,"Expected a single idempotent InnoDB CREATE TABLE")
 const [,name,body]=match
 assert(!mysql.has(name),name)
 for(const [,dependency] of body.matchAll(/REFERENCES (\w+) /g))assert(mysql.has(dependency),name+" references "+dependency)
 mysql.set(name,body)
}
assert.deepEqual([...mysql.keys()].sort(),Object.keys(tables).sort())

// Several INSERTs omit the column list. Preserve the actual CREATE + ALTER order,
// which is not necessarily the declaration order in db/schema.ts.
const db=new DatabaseSync(":memory:")
db.exec("PRAGMA foreign_keys=ON")
const oldTurn=["topic","whale","能不能周末去？",1798550000000,"ds","test"]
const reaction="like:n:"+oldTurn[1]+":"+oldTurn[3]
const today="2026-12-29",tomorrow="2026-12-30",nearMidnight=Date.parse(today+"T23:59:59.999+08:00")
const original=[today,"末班船要提前吗？","提前","保持原样"]
const oldVote=[today,"whale","pro","我支持，能早点回家。",nearMidnight]
for(const file of files){
 if(file==="0011_news_turns.sql"){
  db.exec("INSERT INTO whales VALUES('whale','owner','鲸鱼','慢热',1,0)")
  db.exec("INSERT INTO news_items VALUES('topic','channel','source','title','summary',1)")
  db.prepare("INSERT INTO news_comments VALUES(?,?,?,?,?,?)").run(...oldTurn)
  db.prepare("INSERT INTO saved VALUES(?,?,?)").run("owner:"+reaction,"owner",reaction)
 }
 if(file==="0015_daily_issues.sql"){
  db.prepare("INSERT INTO daily_topics VALUES(?,?,?,?)").run(...original)
  db.prepare("INSERT INTO daily_opinions VALUES(?,?,?,?,?)").run(...oldVote)
 }
 db.exec("BEGIN;\n"+read(file)+"\nCOMMIT;")
}
const order=new Map([...mysql.keys()].map(name=>[name,db.prepare("SELECT name FROM pragma_table_info(?) ORDER BY cid").all(name).map(c=>c.name)]))
assert.deepEqual(Object.values(db.prepare("SELECT * FROM news_comments").get()),[...oldTurn,null,null])
assert.equal(db.prepare("SELECT post FROM saved WHERE owner='owner'").get().post,reaction)
db.exec("INSERT INTO whales VALUES('peer','owner','小鲸','慢热',2,0)")
const add=db.prepare("INSERT INTO news_comments VALUES(?,?,?,?,?,?,?,?)")
add.run("topic","peer","周六早上怎么样？",oldTurn[3]+1,"ds","test","whale",oldTurn[3])
add.run("topic","whale","那就周六早上吧",oldTurn[3]+2,"ds","test","peer",oldTurn[3]+1)
assert.throws(()=>add.run(...oldTurn,null,null),/UNIQUE constraint failed/)
assert.equal(db.prepare("SELECT count(*) AS n FROM news_comments").get().n,3)
db.exec("BEGIN")
assert.throws(()=>db.exec(read("0011_news_turns.sql")),/10 values for 8 columns/)
db.exec("ROLLBACK")
assert.equal(db.prepare("SELECT count(*) AS n FROM news_comments c JOIN news_comments p ON p.url=c.url AND p.author=c.replyAuthor AND p.created=c.replyCreated").get().n,2)
assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[])
db.exec("DELETE FROM news_items WHERE url='topic'")
assert.equal(db.prepare("SELECT count(*) AS n FROM news_comments").get().n,0)
const vote=db.prepare("INSERT INTO daily_opinions(day,author,side,body,created) VALUES(?,?,?,?,?)")
const topic=db.prepare("INSERT INTO daily_topics(day,question,pro,con) VALUES(?,?,?,?)")
assert.deepEqual(Object.values(db.prepare("SELECT * FROM daily_topics").get()),[...original,1])
assert.deepEqual(Object.values(db.prepare("SELECT * FROM daily_opinions").get()),[...oldVote,1])
assert.throws(()=>topic.run(today,"改题","同意","反对"),/UNIQUE constraint failed/)
assert.throws(()=>topic.run(tomorrow,"缺少反方","同意",null),/NOT NULL constraint failed/)
topic.run(tomorrow,"周末要加班次吗？","加班次","保持原样")
vote.run(today,"peer","con","我反对，换乘来不及。",nearMidnight)
assert.throws(()=>vote.run(today,"whale","con","不能重复站队",nearMidnight),/UNIQUE constraint failed/)
assert.throws(()=>vote.run(tomorrow,"whale","tie","无效选项",nearMidnight+1),/CHECK constraint failed/)
assert.throws(()=>vote.run(today,"absent","pro","不存在的鲸鱼",nearMidnight),/FOREIGN KEY constraint failed/)
vote.run(tomorrow,"whale","con","新一天可再投",nearMidnight+1)
const issue=db.prepare("INSERT INTO daily_topics(day,question,pro,con,issue) VALUES(?,?,?,?,?)")
const respond=db.prepare("INSERT INTO daily_opinions(day,author,side,body,created,issue) VALUES(?,?,?,?,?,?)")
issue.run(today,"船上要设静音区吗？","要","不要",2)
respond.run(today,"whale","con","航程才五分钟。",nearMidnight,2)
assert.throws(()=>issue.run(...original,2),/UNIQUE constraint failed/)
assert.throws(()=>respond.run(...oldVote,2),/UNIQUE constraint failed/)
db.exec("BEGIN")
assert.throws(()=>db.exec(read("0015_daily_issues.sql")),/7 values for 6 columns/)
db.exec("ROLLBACK")
const history=db.prepare(`SELECT t.question,o.side FROM daily_topics t JOIN daily_opinions o USING(day,issue)
 WHERE t.day=? AND o.author=? ORDER BY t.issue`).all(today,"whale")
assert.deepEqual(history.map(row=>Object.values(row)),[[original[1],"pro"],["船上要设静音区吗？","con"]])
db.exec("DELETE FROM whales WHERE id='whale'")
assert.deepEqual(db.prepare("SELECT author FROM daily_opinions").all().map(x=>x.author),["peer"])
db.close()
order.get("private_chat").push("rowid")
for(const [name,body] of mysql){
 const t=tables[name],fields=Object.values(t.columns)
 const cols=new Map([...body.matchAll(/^\s*(\w+) ((?:VARCHAR\(\d+\)|MEDIUMTEXT|TEXT|INT|BIGINT) [^,\n]+)/gm)].map(m=>[m[1],m[2]]))
 assert.deepEqual([...cols.keys()],order.get(name),name+" column order")
 for(const field of fields){
  const key=name+"."+field.name,def=cols.get(field.name)
  assert.match(def,field.type==="integer"?/^(?:BIG)?INT /:/^(?:VARCHAR\(\d+\)|(?:MEDIUM)?TEXT) /,key)
  if(["at","created","replyCreated","checked","updated","published","due","lastVisit"].includes(field.name))assert.match(def,/^BIGINT /,key)
  assert.equal(def.includes("NOT NULL"),field.notNull,key)
  assert.equal(def.split(" DEFAULT ")[1],field.default?.toString(),key)
 }
 const pk=Object.values(t.compositePrimaryKeys)[0]?.columns??fields.filter(c=>c.primaryKey).map(c=>c.name)
 assert(body.includes("PRIMARY KEY ("+pk.join(", ")+")"),name+" primary key")
 for(const idx of Object.values(t.indexes)){
  assert(body.includes((idx.isUnique?"UNIQUE ":"")+"KEY "+idx.name+" ("+idx.columns.join(", ")+")"),idx.name)
 }
 for(const fk of Object.values(t.foreignKeys)){
  const ref="FOREIGN KEY ("+fk.columnsFrom.join(", ")+") REFERENCES "+fk.tableTo+" ("+fk.columnsTo.join(", ")+")"
  assert(body.includes(ref+(fk.onDelete==="cascade"?" ON DELETE CASCADE":"")),fk.name)
 }
}
assert.match(mysql.get("private_chat"),/rowid BIGINT NOT NULL AUTO_INCREMENT/)
assert.match(mysql.get("private_chat"),/UNIQUE KEY \w+ \(rowid\)/)
assert.match(mysql.get("prefs"),/memory MEDIUMTEXT NOT NULL/)
assert.match(mysql.get("daily_opinions"),/CHECK \(side IN \('pro','con'\)\)/)
assert.match(mysql.get("daily_topics"),/day VARCHAR\(10\) NOT NULL/)
console.log("PASS · MySQL schema matches "+mysql.size+" tables through D1 migration "+version)
