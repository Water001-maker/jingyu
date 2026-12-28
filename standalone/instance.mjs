import { createHmac } from "node:crypto"
import { migrate } from "./mysql.mjs"

// Separate from the 14 application tables. A fresh setup must never adopt
// somebody else's database or continue with a replacement encryption key.
export async function checkInstance(db, vault, bootstrapConfig) {
  const marker = createHmac("sha256", Buffer.from(vault,"base64")).update("DeepOcean/owner/v1").digest("hex")
  if (bootstrapConfig) {
    const tables = await db.prepare(
      "SELECT table_name AS name FROM information_schema.tables WHERE table_schema=DATABASE()"
    ).all()
    if (!tables.results.length) {
      await db.prepare("CREATE TABLE IF NOT EXISTS deepocean_instance (id INT PRIMARY KEY, marker CHAR(64) NOT NULL) ENGINE=InnoDB").run()
    } else if (!tables.results.some(t=>t.name==="deepocean_instance")) {
      throw Object.assign(new Error("数据库非空，拒绝接管"), {code:"NONEMPTY_DATABASE"})
    }
    if (tables.results.every(t=>t.name==="deepocean_instance")) {
      await db.prepare("INSERT OR IGNORE INTO deepocean_instance (id,marker) VALUES (1,?)").bind(marker).run()
    }
  }
  const row = await db.prepare("SELECT marker FROM deepocean_instance WHERE id=1").first()
  if (row?.marker !== marker) throw Object.assign(new Error("密钥与站点不符"), {code:"VAULT_MISMATCH"})
  if (bootstrapConfig) await migrate(bootstrapConfig)
}
