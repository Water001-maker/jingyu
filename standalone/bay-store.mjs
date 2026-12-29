// Optional single-host persistence for installations without MySQL DDL rights.
// Both web processes share the same private local directory. Ownership is always
// checked against the live whales table by accessBay, never cached in this file.
import { DatabaseSync } from "node:sqlite"
import { isAbsolute, join } from "node:path"
import { statSync } from "node:fs"

export function openBayStore(directory) {
  const info = statSync(directory)
  if (!isAbsolute(directory) || !info.isDirectory() || info.mode & 0o077)
    throw new Error("请使用权限为 0700 的独立海湾存档目录")
  const db = new DatabaseSync(join(directory, "bay.sqlite"))
  try {
    db.exec(`PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS bay_state (
        whale TEXT PRIMARY KEY NOT NULL,
        revision INTEGER NOT NULL,
        payload TEXT NOT NULL
      )`)
    const get = db.prepare("SELECT revision,payload FROM bay_state WHERE whale=?")
    const first = db.prepare(
      "INSERT INTO bay_state(whale,revision,payload) VALUES(?,1,?) ON CONFLICT(whale) DO NOTHING",
    )
    const update = db.prepare("UPDATE bay_state SET payload=?,revision=revision+1 WHERE whale=? AND revision=?")
    return {
      read(whale) {
        return get.get(whale)
      },
      save(whale, revision, payload) {
        return Boolean((revision ? update.run(payload, whale, revision) : first.run(whale, payload)).changes)
      },
      close() {
        db.close()
      },
    }
  } catch (e) {
    db.close()
    throw e
  }
}
