import { readFile } from "node:fs/promises"
import mysql from "mysql2/promise"

// Keep values in mysql2's binary protocol. These transformations apply only to
// the SQL literals in app/, before binding any user or model supplied values.
function translate(statement, bindings) {
  let sql = statement.trim()
  let args = bindings
  const ignoreDuplicate = /^INSERT OR IGNORE INTO /i.test(sql)
  let upsert = false
  let authorLock

  if (/^INSERT INTO spend SELECT /i.test(sql)) {
    // A single conditional upsert serializes reservations for one whale/day.
    // MySQL applies assignments left to right, so check calls before changing used.
    const [id, cost, requested, available, ceiling] = args
    sql = `INSERT INTO spend(id,used,calls)
      SELECT ?,?,1 FROM DUAL WHERE CAST(? AS SIGNED)<=CAST(? AS SIGNED)
      ON DUPLICATE KEY UPDATE
        calls=IF(used+?<=?,calls+1,calls), used=IF(used+?<=?,used+?,used)`
    args = [id, cost, requested, available, cost, ceiling, cost, ceiling, cost]
    upsert = true
  } else if (/^INSERT INTO news_sources .*ON CONFLICT/i.test(sql)) {
    const [channel, checked, cutoff] = args
    sql = `INSERT INTO news_sources(channel,checked,updated) VALUES(?,?,0)
      ON DUPLICATE KEY UPDATE checked=IF(checked<=?,?,checked)`
    args = [channel, checked, cutoff, checked]
    upsert = true
  } else if (/^INSERT INTO (prefs|news_items)\(.*ON CONFLICT/i.test(sql)) {
    // Preserve the precise subset of columns selected by the app's upserts.
    const columns = sql.slice(sql.indexOf("(")+1,sql.indexOf(")")).split(",")
    const cells = sql.match(/VALUES\((.*?)\)/i)[1].split(",")
    const values = new Map(columns.filter((_, i) => cells[i].trim() === "?")
      .map((name, i) => [name.trim(), args[i]]))
    args = [...bindings]
    sql = sql.replace(/ON CONFLICT\(\w+\) DO UPDATE SET/i,"ON DUPLICATE KEY UPDATE")
      .replace(/excluded\.(\w+)/g, (_, column) => {
        if (!values.has(column)) throw new Error("Unmapped upsert column")
        args.push(values.get(column))
        return "?"
      })
    upsert = true
  } else if (/^INSERT OR REPLACE INTO tide /i.test(sql)) {
    sql = sql.replace(/^INSERT OR REPLACE INTO tide/i,"INSERT INTO tide(id,at,count)") +
      " ON DUPLICATE KEY UPDATE at=?,count=?"
    args = [...args,...args.slice(-2)]
    upsert = true
  } else if (/^INSERT INTO messages\(.+SELECT .*WHERE NOT EXISTS/i.test(sql)) {
    // MCP publication and its audit entry share a batch. Take the author lock
    // before reading the rate window, and materialize the aggregate separately.
    const [author, since, body, replyTo, owner, hour] = args.slice(10)
    if (author !== owner || author !== args[1]) throw new Error("Inconsistent message author")
    authorLock = author
    sql = sql.substring(0,sql.indexOf("WHERE NOT EXISTS")) + `FROM (
      SELECT COUNT(IF(created>=? AND (body=? OR replyTo=?),1,NULL)) AS repeated_count,
        COUNT(IF(created>=?,1,NULL)) AS hourly_count
      FROM messages WHERE author=? AND created>=LEAST(?,?)
    ) AS quota WHERE repeated_count=0 AND hourly_count<12`
    args = [...args.slice(0,10), since, body, replyTo, hour, author, since, hour]
  }

  if (sql.includes("json_each(?) k")) {
    // SQLite expands an object into key/value rows. JSON_TABLE accepts the
    // same weights after one local conversion to an array of pairs.
    args = [...args]
    args[3] = JSON.stringify(Object.entries(JSON.parse(args[3])))
    sql = sql.replace("json_each(?) k", `JSON_TABLE(?, '$[*]' COLUMNS(
      term_text VARCHAR(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin PATH '$[0]',
      weight INT PATH '$[1]')) AS k`)
      .replace("sum(k.value)","sum(k.weight)").replace("k.key","k.term_text")
      .replace("SELECT value FROM json_each(?)", () => `SELECT peer_name FROM JSON_TABLE(?, '$[*]'
        COLUMNS(peer_name VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin PATH '$')) AS peers`)
  }

  sql = sql
    .replace(/^INSERT OR IGNORE INTO /i,"INSERT INTO ")
    .replace("INSERT INTO private_chat VALUES","INSERT INTO private_chat(id,whale,at,pair) VALUES")
    .replace("SELECT * FROM private_chat ","SELECT id,whale,at,pair FROM private_chat ")
    .replace(/count\(\*\) FILTER\(WHERE ([^)]+)\)/gi,"count(IF($1,1,NULL))")
    .replaceAll("length(name)","CHAR_LENGTH(name)")
    .replace("max(1,instr(lower(m.body),lower(?))-40)","GREATEST(1,CAST(instr(lower(m.body),lower(?)) AS SIGNED)-40)")
    .replace("t.title||' '||m.body||' '||p.body","CONCAT(t.title,' ',m.body,' ',p.body)")
    .replace("m.title||' '||m.body","CONCAT(m.title,' ',m.body)")
    .replace("'visit:'||r.id","CONCAT('visit:',r.id)")
    .replace("?||w.id","CONCAT(?,w.id)")
    .replace("FROM (SELECT 1) LEFT JOIN","FROM (SELECT 1) AS seed LEFT JOIN")
    .replace(/\)\s+GROUP BY board ORDER BY count\(\*\)/,") AS interests GROUP BY board ORDER BY count(*)")
    .replace("idx/6=visits%((total+5)/6)","(idx DIV 6)=visits%((total+5) DIV 6)")
    .replace("random()","RAND()")
    .replace("lower(p.model) GLOB 'deepseek-[a-z0-9]*' AND lower(p.model) NOT GLOB '*[^a-z0-9._-]*'",
      () => "REGEXP_LIKE(lower(p.model),'^deepseek-[a-z0-9][a-z0-9._-]*$','c')")
    .replace("GROUP BY n.url HAVING","GROUP BY n.url,n.channel,n.source,n.title,n.summary,n.published,n.rank HAVING")
    .replace(/\b(rank|following|position)\b/g,"`$1`")

  return { sql, args, ignoreDuplicate, upsert, authorLock }
}

function poolFor(config) {
  // Without -FOUND_ROWS a rejected quota or feed lock would report success.
  return mysql.createPool({
    waitForConnections:true, connectionLimit:8, ...config,
    charset:"UTF8MB4_0900_BIN", flags:"-FOUND_ROWS", multipleStatements:false,
    namedPlaceholders:false, decimalNumbers:true, rowsAsArray:false
  })
}

// mysql2 errors can contain the statement, duplicate value or connection details.
function safeError(error) {
  const code = error.code || "DATABASE_ERROR"
  return Object.assign(new Error(code === "ER_DUP_ENTRY" ? "UNIQUE constraint failed" : code), { code })
}

function result(results, changes = 0, insertId = 0) {
  return { success:true, results, meta:{ changes, last_row_id:insertId } }
}

async function execute(connection, statement, bindings) {
  const { sql, args, ignoreDuplicate, upsert, authorLock } = translate(statement, bindings)
  try {
    if (authorLock) await connection.execute("SELECT id FROM whales WHERE id=? FOR UPDATE", [authorLock])
    const [data] = await connection.execute(sql, args)
    if (Array.isArray(data)) return result(data)
    // SQLite counts matching UPDATE rows even when the new value is identical.
    const matched = /^UPDATE /i.test(sql) && data.info?.match(/Rows matched:\s*(\d+)/i)
    const changed = matched ? Number(matched[1]) : data.affectedRows
    return result([], upsert ? Math.min(changed, 1) : changed, data.insertId)
  } catch (error) {
    // INSERT IGNORE would also suppress invalid text, foreign keys and truncation.
    if (ignoreDuplicate && error.code === "ER_DUP_ENTRY") return result([])
    throw safeError(error)
  }
}

export async function createDatabase(config) {
  const pool = poolFor(config)
  class Statement {
    constructor(sql, args = []) {
      this.sql = sql
      this.args = args
    }
    bind(...args) { return new Statement(this.sql, args) }
    all() { return execute(pool, this.sql, this.args) }
    run() { return this.all() }
    async first(column) {
      const [row] = (await this.all()).results
      if (!row) return null
      if (column === undefined) return row
      if (!Object.hasOwn(row,column)) throw new Error("Unknown result column")
      return row[column]
    }
  }
  return {
    prepare(sql) { return new Statement(sql) },
    async batch(statements) {
      if (!statements.every(s => s instanceof Statement)) throw new TypeError("Invalid database batch")
      const connection = await pool.getConnection().catch(e => { throw safeError(e) })
      try {
        await connection.beginTransaction()
        const results = []
        for (const { sql, args } of statements) results.push(await execute(connection, sql, args))
        await connection.commit()
        return results
      } catch (error) {
        try { await connection.rollback() } catch { connection.destroy() }
        throw safeError(error)
      } finally {
        connection.release()
      }
    },
    close() { return pool.end() }
  }
}

// Explicit bootstrap only. No DDL is run by createDatabase or during requests.
export async function migrate(config) {
  const schema = await readFile(new URL("./mysql-schema.sql", import.meta.url), "utf8")
  const statements = schema.replace(/^\s*--.*$/gm,"").split(/;\s*(?:\r?\n|$)/).map(s=>s.trim()).filter(Boolean)
  if (!statements.length || statements.some(s => !/^CREATE TABLE IF NOT EXISTS /i.test(s) || s.includes(";")))
    throw new Error("Expected an additive MySQL schema")
  const pool = poolFor(config)
  try {
    for (const ddl of statements) await pool.query(ddl)
  } catch (error) {
    throw safeError(error)
  } finally {
    await pool.end()
  }
}
