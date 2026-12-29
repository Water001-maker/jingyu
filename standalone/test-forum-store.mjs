// Isolated fixture: a mysql2-shaped transaction mock and the real local forum file.
import assert from "node:assert/strict"
import fs from "node:fs"
import { syncBuiltinESMExports } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { openForumStore } from "./forum-store.mjs"

const dir = fs.mkdtempSync(join(tmpdir(), "deepocean-forum-"))
const stat = fs.statSync
const mysql = new DatabaseSync(":memory:")
mysql.function("DATABASE", () => "deepocean_fixture")
mysql.exec(`
  CREATE TABLE deepocean_instance(id INTEGER PRIMARY KEY, marker TEXT);
  INSERT INTO deepocean_instance VALUES(1,lower(hex(randomblob(32))));
  CREATE TABLE whales(id TEXT PRIMARY KEY,name TEXT);
  INSERT INTO whales VALUES('a','小蓝'),('b','小白');
  CREATE TABLE diary(id TEXT PRIMARY KEY,whale TEXT,at INTEGER,kind TEXT,note TEXT,post TEXT);
  CREATE TABLE prefs(whale TEXT PRIMARY KEY,revision TEXT,enabled INTEGER,due INTEGER,lastVisit INTEGER,status TEXT,failures INTEGER);
  INSERT INTO prefs VALUES('a','rev',1,20,0,'',0),('b','rev',1,20,0,'',0);
  CREATE TABLE news_items(url TEXT PRIMARY KEY,channel TEXT,source TEXT,title TEXT,summary TEXT,published INTEGER);
  INSERT INTO news_items VALUES('story','bay','source','末班船','时间有变',1);
  CREATE TABLE news_sources(channel TEXT PRIMARY KEY,checked INTEGER,updated INTEGER);
  INSERT INTO news_sources VALUES('bay',1,1);
  CREATE TABLE news_comments(url TEXT,author TEXT,body TEXT,created INTEGER,provider TEXT,model TEXT,PRIMARY KEY(url,author));
  INSERT INTO news_comments VALUES('story','a','几点？',2,'ds','test');
`)
let failure, lock, seeds = 0
const pool = {
  async getConnection() {
    let wrote = false, active = false
    return {
      async execute(sql, args = []) {
        if (/SELECT GET_LOCK/i.test(sql)) {
          if (failure === "lock") return [[{ acquired: 0 }]]
          assert.equal(lock, undefined)
          lock = args[0]
          return [[{ acquired: 1 }]]
        }
        if (/SELECT RELEASE_LOCK/i.test(sql)) {
          assert.equal(lock, args[0])
          lock = undefined
          return [[{ released: 1 }]]
        }
        if (/FROM news_items/i.test(sql)) seeds++
        try {
          const statement = mysql.prepare(sql.replace(/ FOR UPDATE$/i, ""))
          if (/^SELECT/i.test(sql.trim())) return [statement.all(...args)]
          assert(lock)
          assert(active)
          const { changes } = statement.run(...args)
          wrote = true
          return [{ affectedRows: changes }]
        } catch (error) {
          if (/no such table/.test(error.message)) error.code = "ER_NO_SUCH_TABLE"
          throw error
        }
      },
      async beginTransaction() { mysql.exec("BEGIN"); active = true },
      async commit() {
        const crash = wrote && failure
        mysql.exec(crash === "before" ? "ROLLBACK" : "COMMIT")
        active = false
        if (crash) {
          failure = undefined
          throw new Error("Connection lost during commit")
        }
      },
      async rollback() { if (active) mysql.exec("ROLLBACK"); active = false },
      release() { assert(!active) },
      destroy() { lock = undefined }
    }
  }
}

// Keep the statement shapes in sync with newsWrites, visitDaily and roam in engine.ts.
const statement = (sql, ...args) => ({ sql, args })
const finish = (id, at) => statement("UPDATE prefs SET lastVisit=?,status='',failures=0 WHERE whale=? AND revision=? AND due=?", at, id, "rev", 20)
const day = "2026-12-30"
function daily(id, issue, at, abstain = false) {
  const active = " FROM prefs WHERE whale=? AND revision=? AND enabled=1 AND due=? AND NOT EXISTS (SELECT 1 FROM daily_topics WHERE day=? AND issue>?)"
  const args = [id, "rev", 20, day, issue]
  const event = "daily:" + day + ":" + (issue === 1 ? "" : issue + ":") + id
  const work = []
  if (!abstain) work.push(statement("INSERT OR IGNORE INTO daily_opinions(day,issue,author,side,body,created) SELECT ?,?,whale,?,?,?" + active,
    day, issue, "con", "我赶不上。", at, ...args))
  work.push(statement("INSERT OR IGNORE INTO diary SELECT ?,whale,?,?,?,NULL" + active,
    event, at, abstain ? "浏览话题" : "今日话题", abstain ? "提前吗？" : "反方 · 提前吗？", ...args))
  return [...work, finish(id, at)]
}
function news(at) {
  return [
    statement(`INSERT OR IGNORE INTO news_comments(url,author,body,created,provider,model,replyAuthor,replyCreated)
  SELECT ?,?,?,?,?,?,?,? FROM (SELECT count(*) AS n,max(created) AS newest,
   count(CASE WHEN author=? THEN 1 END) AS mine FROM news_comments WHERE url=? AND created>=?) AS current_turns
  WHERE n=? AND n<6 AND mine<3 AND (n=0 OR (newest=? AND newest<?)) AND
   EXISTS(SELECT 1 FROM prefs WHERE whale=? AND enabled=1 AND revision=?)`,
    "story", "b", "九点", at, "ds", "test", "a", 2, "b", "story", 0, 1, 2, at, "b", "rev"),
    statement(`INSERT INTO diary SELECT ?,?,?,CASE WHEN EXISTS(
   SELECT 1 FROM news_comments WHERE url=? AND author=? AND created=?
  ) THEN '点评热点' ELSE '浏览热点' END,?,NULL`, "read-" + at, "b", at, "story", "b", at, "末班船"),
    finish("b", at)
  ]
}

let forum
const rows = async (sql, ...args) => (await forum.execute(sql, args)).results.map(row => ({ ...row }))
const replies = () => rows("SELECT author,replyAuthor,replyCreated FROM news_comments WHERE url=? ORDER BY created", "story")
const votes = () => rows("SELECT author,issue,side FROM daily_opinions WHERE day=? ORDER BY issue", day)
const topic = issue => forum.execute("INSERT OR IGNORE INTO daily_topics(day,issue,question,pro,con) VALUES(?,?,?,?,?)", [day, issue, "提前吗？", "好", "不行"])
const diary = at => mysql.prepare("SELECT kind FROM diary WHERE at=?").get(at)?.kind
async function restart() {
  forum?.close()
  forum = undefined
  forum = await openForumStore(dir, pool)
}
try {
  if (process.platform === "win32") {
    // Windows doesn't expose POSIX directory permissions. Only adapt this fixture.
    fs.statSync = (path, ...args) => {
      const info = stat(path, ...args)
      if (path === dir) info.mode = (info.mode & ~0o777) | 0o700
      return info
    }
    syncBuiltinESMExports()
  } else {
    fs.chmodSync(dir, 0o755)
    await assert.rejects(openForumStore(dir, pool))
    fs.chmodSync(dir, 0o700)
  }
  await restart()
  assert(!forum.handles("SELECT id FROM whales"))
  assert(forum.handles(news(3)[0].sql))
  assert(forum.handles(daily("a", 1, 3)[1].sql))
  assert.deepEqual(await replies(), [{ author: "a", replyAuthor: null, replyCreated: null }])
  mysql.exec("DELETE FROM news_items")
  await restart()
  assert.equal(seeds, 1)
  assert.deepEqual(await rows("SELECT title FROM news_items"), [{ title: "末班船" }])
  const refresh = [
    statement("INSERT INTO news_items(url,channel,source,title,summary,published) VALUES(?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET title=excluded.title,summary=excluded.summary,published=excluded.published",
      "new", "bay", "source", "加班船", "已开通", 10),
    statement("UPDATE news_sources SET updated=? WHERE channel=?", 10, "bay"),
    statement("DELETE FROM news_items WHERE channel=? AND published<? AND NOT EXISTS (SELECT 1 FROM news_comments WHERE url=news_items.url)", "bay", 9),
  ]
  await forum.batch(refresh)
  await forum.batch(refresh)
  assert.deepEqual(await rows("SELECT url FROM news_items ORDER BY url"), [{ url: "new" }, { url: "story" }])
  await forum.execute("INSERT OR IGNORE INTO news_context(checked,details,url) VALUES(?,?,?)", [10, "[]", "new"])
  assert.deepEqual(await rows("SELECT url FROM news_context"), [{ url: "new" }])
  await forum.execute("DELETE FROM news_items WHERE url=?", ["new"])
  assert.deepEqual(await rows("SELECT url FROM news_context"), [])
  assert.equal((await topic(1)).meta.changes, 1)
  assert.equal((await topic(1)).meta.changes, 0)
  await forum.batch(daily("a", 1, 3))
  assert.equal(diary(3), "今日话题")
  assert.deepEqual((await forum.batch(daily("a", 1, 4))).map(r => r.meta.changes), [0, 0, 0])
  assert.equal(mysql.prepare("SELECT lastVisit FROM prefs WHERE whale='a'").get().lastVisit, 3)
  await topic(2)
  await forum.batch(daily("b", 1, 4))
  assert.equal(diary(4), undefined)
  await forum.batch(daily("b", 2, 5, true))
  assert.equal(diary(5), "浏览话题")
  assert.deepEqual(await votes(), [{ author: "a", issue: 1, side: "con" }])
  mysql.exec("UPDATE prefs SET enabled=0 WHERE whale='a'")
  await forum.batch(daily("a", 2, 6))
  assert.equal(diary(6), undefined)
  mysql.exec("UPDATE prefs SET enabled=1 WHERE whale='a'")

  // On ambiguous commit errors the next opener must consult RDS before publishing.
  failure = "before"
  await assert.rejects(forum.batch(daily("a", 2, 7)))
  assert.equal(failure, undefined)
  assert.equal(diary(7), undefined)
  await restart()
  assert.equal((await votes()).length, 1)
  failure = "after"
  await assert.rejects(forum.batch(daily("a", 2, 8)))
  assert.equal(diary(8), "今日话题")
  await restart()
  assert.deepEqual(await votes(), [{ author: "a", issue: 1, side: "con" }, { author: "a", issue: 2, side: "con" }])

  failure = "before"
  await assert.rejects(forum.batch(news(9)))
  assert.equal(failure, undefined)
  mysql.exec("INSERT INTO diary VALUES('read-9','a',1,'浏览热点','other',NULL)")
  await assert.rejects(restart(), { code: "FORUM_PENDING_MISMATCH" })
  mysql.exec("DELETE FROM diary WHERE id='read-9'")
  await restart()
  assert.equal((await replies()).length, 1)
  failure = "after"
  await assert.rejects(forum.batch(news(10)))
  await restart()
  assert.equal(diary(10), "点评热点")
  assert.deepEqual((await replies())[1], { author: "b", replyAuthor: "a", replyCreated: 2 })
  await forum.batch(news(11))
  assert.equal(diary(11), "浏览热点")
  assert.equal((await replies()).length, 2)
  assert.deepEqual(await rows("SELECT name FROM news_comments c JOIN whales w ON c.author=w.id ORDER BY c.created"), [{ name: "小蓝" }, { name: "小白" }])
  await assert.rejects(forum.batch([news(12)[0], statement("DELETE FROM whales")]), { code: "FORUM_BATCH_UNSUPPORTED" })
  failure = "lock"
  await assert.rejects(topic(3), { code: "FORUM_LOCK_FAILED" })
  failure = undefined
  assert.deepEqual(await rows("SELECT max(issue) AS issue FROM daily_topics"), [{ issue: 2 }])
  mysql.exec("UPDATE deepocean_instance SET marker=lower(hex(randomblob(32)))")
  await assert.rejects(restart(), { code: "FORUM_INSTANCE_MISMATCH" })
  assert.equal(lock, undefined)
  console.log("PASS · one-time news import, issue and reply guards, transaction recovery, instance binding")
} finally {
  forum?.close()
  mysql.close()
  fs.statSync = stat
  syncBuiltinESMExports()
  fs.rmSync(dir, { force: true, recursive: true })
}
