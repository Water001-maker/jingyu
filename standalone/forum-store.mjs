// Optional single-host companion for sites whose RDS credentials cannot run
// DDL. News (including its expiry policy) and daily topics each have one home.
// Existing RDS news remains untouched. Accounts, diaries, likes and patrol
// schedules continue to be authoritative in MySQL.
import { createHash } from "node:crypto"
import { lstatSync, statSync } from "node:fs"
import { isAbsolute, join } from "node:path"
import { DatabaseSync } from "node:sqlite"

const schema = `
  CREATE TABLE forum_info (id INTEGER PRIMARY KEY CHECK(id=1), version INTEGER NOT NULL, site TEXT NOT NULL);
  CREATE TABLE pending (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL);
  CREATE TABLE news_sources (channel TEXT NOT NULL PRIMARY KEY, checked INTEGER NOT NULL, updated INTEGER NOT NULL);
  CREATE TABLE news_items (
    url TEXT NOT NULL PRIMARY KEY, channel TEXT NOT NULL, source TEXT NOT NULL,
    title TEXT NOT NULL, summary TEXT NOT NULL, published INTEGER NOT NULL
  );
  CREATE INDEX news_by_time ON news_items(published);
  CREATE INDEX news_by_channel ON news_items(channel,published);
  CREATE TABLE news_comments (
    url TEXT NOT NULL REFERENCES news_items(url) ON DELETE CASCADE,
    author TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL,
    provider TEXT NOT NULL, model TEXT NOT NULL, replyAuthor TEXT, replyCreated INTEGER,
    PRIMARY KEY(url,author,created)
  );
  CREATE INDEX news_by_author ON news_comments(author,created);
  CREATE TABLE news_context (
    url TEXT NOT NULL PRIMARY KEY REFERENCES news_items(url) ON DELETE CASCADE,
    checked INTEGER NOT NULL, details TEXT NOT NULL
  );
  CREATE TABLE daily_topics (
    day TEXT NOT NULL, question TEXT NOT NULL, pro TEXT NOT NULL, con TEXT NOT NULL,
    issue INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(day,issue)
  );
  CREATE TABLE daily_opinions (
    day TEXT NOT NULL, author TEXT NOT NULL, side TEXT NOT NULL CHECK(side IN ('pro','con')),
    body TEXT NOT NULL, created INTEGER NOT NULL, issue INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY(day,issue,author)
  );`

// Per-connection, in-memory projections only. No credentials, private chat or
// profile settings ever enter the companion file.
const temporary = `
  CREATE TEMP TABLE whales (id TEXT PRIMARY KEY, name TEXT NOT NULL);
  CREATE TEMP TABLE prefs (whale TEXT PRIMARY KEY, revision TEXT, enabled INTEGER, due INTEGER);
  CREATE TEMP TABLE diary (id TEXT PRIMARY KEY, whale TEXT, at INTEGER, kind TEXT, note TEXT, post TEXT);
  CREATE INDEX temp.recent_visits ON diary(whale,at);`
const columns = {
  news_sources:"channel,checked,updated",
  news_items:"url,channel,source,title,summary,published",
  news_comments:"url,author,body,created,provider,model,replyAuthor,replyCreated",
  news_context:"url,checked,details",
  daily_topics:"day,question,pro,con,issue",
  daily_opinions:"day,author,side,body,created,issue",
  whales:"id,name",
  prefs:"whale,revision,enabled,due",
  diary:"id,whale,at,kind,note,post",
}
const initial = ["news_sources","news_items","news_comments","news_context","daily_topics","daily_opinions"]
const handles = sql => /\b(?:news_(?:sources|items|comments|context)|daily_(?:topics|opinions))\b/i.test(sql)
const digest = text => createHash("sha256").update(text).digest("hex")
const failure = code => Object.assign(new Error(code),{code})
const result = (results=[],changes=0,last_row_id=0) => ({success:true,results,meta:{changes,last_row_id}})

// Only synchronous callbacks. Never hold a SQLite transaction across an await.
function atomic(db,work,readOnly=false) {
  db.exec(readOnly?"BEGIN":"BEGIN IMMEDIATE")
  try {
    const value = work()
    db.exec("COMMIT")
    return value
  } catch (e) {
    db.exec("ROLLBACK")
    throw e
  }
}

function insertRows(db,table,rows) {
  if (!rows.length) return
  const fields = columns[table].split(",")
  const insert = db.prepare(`INSERT INTO ${table}(${columns[table]}) VALUES(${fields.map(()=>"?")})`)
  for (const row of rows) insert.run(...fields.map(k=>row[k] ?? (k==="issue"?1:null)))
}

async function bootstrap(db,connection,site) {
  const names = db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r=>r.name)
  if (names.length) {
    if (!names.includes("forum_info")) throw failure("FORUM_INSTANCE_MISMATCH")
    const info = db.prepare("SELECT version,site FROM forum_info WHERE id=1").get()
    if (info?.site!==site) throw failure("FORUM_INSTANCE_MISMATCH")
    if (info.version!==1 || !initial.every(name=>names.includes(name))) throw failure("FORUM_SCHEMA_MISMATCH")
    return
  }
  const snapshot = []
  for (const table of initial) {
    try {
      const [rows] = await connection.execute("SELECT * FROM "+table)
      snapshot.push([table,rows])
    } catch (e) {
      // Only these tables are absent in the pre-discussion schema.
      if (e.code!=="ER_NO_SUCH_TABLE" || !["news_context","daily_topics","daily_opinions"].includes(table)) throw e
    }
  }
  atomic(db,()=>{
    db.exec(schema)
    for (const [table,rows] of snapshot) insertRows(db,table,rows)
    db.prepare("INSERT INTO forum_info VALUES(1,1,?)").run(site)
  })
}

async function project(db,connection,statements) {
  if (statements.some(s=>/\bwhales\b/i.test(s.sql))) {
    const [rows] = await connection.execute("SELECT id,name FROM whales")
    db.exec("DELETE FROM temp.whales")
    insertRows(db,"whales",rows)
  }
  const lookups = statements.filter(s=>/\bdiary\b/i.test(s.sql))
  if (lookups.length) {
    // Use the query's own cutoff, including delayed/offline patrols.
    const times = lookups.flatMap(s=>s.args).filter(Number.isSafeInteger)
    const from = times.length ? Math.min(...times) : 0
    const [rows] = await connection.execute(
      "SELECT id,whale,at,kind,note FROM diary WHERE kind IN ('浏览热点','点评热点') AND at>=?",[from])
    db.exec("DELETE FROM temp.diary")
    insertRows(db,"diary",rows)
  }
}

function local(db,{sql,args=[]}) {
  const statement = db.prepare(sql)
  if (/^\s*(?:SELECT|WITH)\b/i.test(sql)) return result(statement.all(...args).map(row=>({...row})))
  const {changes,lastInsertRowid} = statement.run(...args)
  return result([],changes,lastInsertRowid)
}

const eventQuery = "SELECT id,whale,at,kind,note,post FROM diary WHERE id=?"
// A prepared publication is invisible until the matching MySQL diary record
// has committed. Publishing it and consuming the marker are one local commit.
function resolvePending(db,payload,committed) {
  atomic(db,()=>{
    if (!db.prepare("DELETE FROM pending WHERE id=1 AND payload=?").run(payload).changes)
      throw failure("FORUM_PENDING_MISMATCH")
    if (!committed) return
    const {table,row} = JSON.parse(payload)
    if (table!=="daily_opinions" && table!=="news_comments") throw failure("FORUM_PENDING_MISMATCH")
    insertRows(db,table,[row])
  })
}

async function recover(db,connection) {
  const pending = db.prepare("SELECT payload FROM pending WHERE id=1").get()
  if (!pending) return
  const {event} = JSON.parse(pending.payload)
  const [[actual]] = await connection.execute(eventQuery,[event.id])
  if (actual && !columns.diary.split(",").every(field=>actual[field]===event[field]))
    throw failure("FORUM_PENDING_MISMATCH")
  resolvePending(db,pending.payload,!!actual)
}

// Evaluate the original guarded statements from newsWrites/visitDaily against
// a locked, minimal prefs row. A savepoint lets SQLite enforce thread limits,
// the exact tail, issue closure and uniqueness before any publication is visible.
function prepareVisit(db,pref,save,audit,table) {
  return atomic(db,()=>{
    db.exec("DELETE FROM temp.prefs; DELETE FROM temp.diary")
    insertRows(db,"prefs",[pref])
    db.exec("SAVEPOINT proposal")
    const row = save && db.prepare(save.sql+" RETURNING *").get(...save.args)
    const event = db.prepare(audit.sql+" RETURNING *").get(...audit.args)
    db.exec("ROLLBACK TO proposal; RELEASE proposal; DELETE FROM temp.prefs")
    if (event && (event.whale!==pref.whale || event.id!==audit.args[0])) throw failure("FORUM_EVENT_MISMATCH")
    let payload
    if (row) {
      if (!event || row.author!==pref.whale || row.created!==event.at ||
          event.kind!==(table==="daily_opinions"?"今日话题":"点评热点")) throw failure("FORUM_EVENT_MISMATCH")
      payload = JSON.stringify({event,table,row})
      db.prepare("INSERT INTO pending VALUES(1,?)").run(payload)
    }
    return {event,payload}
  })
}

async function visit(db,connection,statements) {
  const finish = statements.at(-1), audit = statements.at(-2), save = statements.at(-3)
  const daily = audit && /^INSERT OR IGNORE INTO diary\b/.test(audit.sql) && /\bdaily_topics\b/.test(audit.sql)
  const news = audit && /^INSERT INTO diary\b/.test(audit.sql) && /\bnews_comments\b/.test(audit.sql)
  const table = daily ? "daily_opinions" : "news_comments"
  if (statements.length>3 || (!daily && !news) ||
      save && !save.sql.startsWith("INSERT OR IGNORE INTO "+table+"(") ||
      finish.sql!=="UPDATE prefs SET lastVisit=?,status='',failures=0 WHERE whale=? AND revision=? AND due=?")
    throw failure("FORUM_BATCH_UNSUPPORTED")
  const [,id,revision,due] = finish.args
  await connection.beginTransaction()
  const [[pref]] = await connection.execute("SELECT whale,revision,enabled,due FROM prefs WHERE whale=? FOR UPDATE",[id])
  if (!pref || !pref.enabled || pref.revision!==revision || pref.due!==due ||
      (await connection.execute(eventQuery,[audit.args[0]]))[0].length) {
    await connection.rollback()
    return statements.map(()=>result())
  }
  const {event,payload} = prepareVisit(db,pref,save,audit,table)
  if (event) await connection.execute("INSERT INTO diary(id,whale,at,kind,note,post) VALUES(?,?,?,?,?,?)",
    columns.diary.split(",").map(field=>event[field]))
  const [updated] = await connection.execute(finish.sql,finish.args)
  await connection.commit()
  if (payload) resolvePending(db,payload,true)
  return [...(save?[result([],Number(!!payload))]:[]),result([],Number(!!event)),result([],updated.affectedRows)]
}

export async function openForumStore(directory,pool) {
  const info = isAbsolute(directory) && statSync(directory)
  if (!info || !info.isDirectory() || (info.mode & 0o077) || lstatSync(directory).isSymbolicLink())
    throw failure("FORUM_DIRECTORY_UNSAFE")
  const filename = join(directory,"forum.sqlite")
  const existing = lstatSync(filename,{throwIfNoEntry:false})
  if (existing && !existing.isFile()) throw failure("FORUM_DIRECTORY_UNSAFE")
  let db,lock
  // All processes using this RDS database acquire the same connection-scoped
  // lock, including the readers that might be first to notice a crashed writer.
  async function locked(work) {
    const connection = await pool.getConnection()
    let acquired=false, discard=false
    try {
      let site
      if (!lock) {
        const [[instance]] = await connection.execute("SELECT DATABASE() AS dbName,marker FROM deepocean_instance WHERE id=1")
        if (!instance?.dbName || !instance.marker) throw failure("FORUM_INSTANCE_MISMATCH")
        site=digest(instance.dbName+":"+instance.marker)
        lock="deepocean:forum:"+digest(instance.dbName).slice(0,40)
      }
      const [[held]] = await connection.execute("SELECT GET_LOCK(?,15) AS acquired",[lock])
      if (held?.acquired!==1) throw failure("FORUM_LOCK_FAILED")
      acquired=true
      if (!db) {
        db=new DatabaseSync(filename)
        db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA temp_store=MEMORY")
        await bootstrap(db,connection,site)
        db.exec(temporary)
      }
      await recover(db,connection)
      return await work(connection)
    } catch (error) {
      if (acquired) {
        try { await connection.rollback() } catch { discard=true }
      }
      // Never return SQL text, query values, or local paths to the caller.
      throw failure(error.code || "FORUM_STORE_ERROR")
    } finally {
      if (acquired && !discard) {
        try {
          const [[released]] = await connection.execute("SELECT RELEASE_LOCK(?) AS released",[lock])
          discard=released?.released!==1
        } catch { discard=true }
      }
      if (!acquired || discard) connection.destroy()
      else connection.release()
    }
  }
  try { await locked(()=>{}) }
  catch (error) { db?.close(); throw error }
  async function batch(statements) {
    const run = ()=>statements.map(statement=>local(db,statement))
    // Read the marker and data from one WAL snapshot. Pure public reads need
    // no RDS round trip unless a cross-store commit might need recovery.
    if (statements.every(s=>handles(s.sql) && /^\s*SELECT\b/i.test(s.sql) && !/\b(?:whales|diary|prefs)\b/i.test(s.sql))) {
      const read = atomic(db,()=>db.prepare("SELECT 1 FROM pending WHERE id=1").get() ? null : run(),true)
      if (read) return read
    }
    return locked(async connection=>{
      if (!statements.every(s=>handles(s.sql))) return visit(db,connection,statements)
      if (statements.some(s=>/\bprefs\b|\bINTO diary\b/i.test(s.sql))) throw failure("FORUM_BATCH_UNSUPPORTED")
      await project(db,connection,statements)
      return statements.length===1 ? run() : atomic(db,run)
    })
  }
  return {
    handles, batch,
    async execute(sql,args=[]) { return (await batch([{sql,args}]))[0] },
    close() { db.close() },
  }
}
