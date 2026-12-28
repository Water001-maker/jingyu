// Offline drift check. Reads only the committed migrations, snapshot and DDL.
import assert from "node:assert/strict"
import {readFileSync,readdirSync} from "node:fs"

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
const order=new Map()
for(const file of files){
 const migration=read(file).replaceAll("`","")
 for(const [,name,body] of migration.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?(\w+)\s*\(([^;]+)\);/gi)){
  order.set(name,[...body.matchAll(/(?:^|,)\s*(\w+)\s+(?:text|integer)\b/gi)].map(m=>m[1]))
 }
 for(const [,name,column] of migration.matchAll(/ALTER TABLE (\w+) ADD (?:COLUMN )?(\w+)/gi))order.get(name).push(column)
}
order.get("private_chat").push("rowid")
for(const [name,body] of mysql){
 const t=tables[name],fields=Object.values(t.columns)
 const cols=new Map([...body.matchAll(/^\s*(\w+) ((?:VARCHAR\(\d+\)|MEDIUMTEXT|TEXT|INT|BIGINT) [^,\n]+)/gm)].map(m=>[m[1],m[2]]))
 assert.deepEqual([...cols.keys()],order.get(name),name+" column order")
 for(const field of fields){
  const key=name+"."+field.name,def=cols.get(field.name)
  assert.match(def,field.type==="integer"?/^(?:BIG)?INT /:/^(?:VARCHAR\(\d+\)|(?:MEDIUM)?TEXT) /,key)
  if(["at","created","checked","updated","published","due","lastVisit"].includes(field.name))assert.match(def,/^BIGINT /,key)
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
console.log("PASS · MySQL schema matches "+mysql.size+" tables through D1 migration "+version)
