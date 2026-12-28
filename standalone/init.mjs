import { randomBytes, scryptSync } from "node:crypto"
import { writeFileSync, existsSync } from "node:fs"
import { resolve } from "node:path"

// Generate all secrets on the target host, outside the release directory.
const directory = process.argv[2]
if (!directory) throw new Error("请指定用于存放配置的私有目录")
const file = resolve(directory, "site.env")
const passwordFile = resolve(directory, "owner.password")
if (existsSync(file) || existsSync(passwordFile)) throw new Error("配置已存在，已取消初始化")
const password = randomBytes(24).toString("base64url")
const salt = randomBytes(16).toString("hex")
const hash = scryptSync(password, salt, 32).toString("hex")
const settings = [
  "SITE_ORIGIN=https://CHANGE_ME",
  "PORT=18740",
  "MYSQL_HOST=CHANGE_ME",
  "MYSQL_PORT=3306",
  "MYSQL_DATABASE=deepocean",
  "MYSQL_USER=CHANGE_ME",
  "MYSQL_PASSWORD=CHANGE_ME",
  "MYSQL_SSL_CA=/etc/deepocean/ca.pem",
  "JINGYU_VAULT=" + randomBytes(32).toString("base64"),
  "OWNER_PASSWORD_HASH=" + salt + "." + hash,
  "JINGYU_MCP_CLIENTS='[]'",
  ""
]
writeFileSync(passwordFile, password + "\n", {flag:"wx", mode:0o600})
writeFileSync(file, settings.join("\n"), {flag:"wx", mode:0o600})
console.info("已生成 site.env 和 owner.password，备份密钥后填写站点和数据库参数。")
