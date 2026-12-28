import { readFileSync } from "node:fs"
import { isIP } from "node:net"

function required(name) {
  const value = process.env[name]
  if (!value || value.includes("CHANGE_ME")) throw new Error("请设置 " + name)
  return value
}

function port(value) {
  if (!/^\d+$/.test(value) || +value < 1 || +value > 65535) throw new Error("端口无效")
  return +value
}

export function databaseOptions() {
  const host = required("MYSQL_HOST")
  const database = required("MYSQL_DATABASE")
  if (!/^deepocean(?:_[a-z0-9_]+)?$/.test(database)) throw new Error("请使用独立的 deepocean 库")
  const config = {
    host, database, user: required("MYSQL_USER"), password: required("MYSQL_PASSWORD"),
    port: port(process.env.MYSQL_PORT || "3306"), connectTimeout: 8000,
    connectionLimit: 5, queueLimit: 64, idleTimeout: 60000, maxIdle: 2
  }
  if (host === "127.0.0.1" && process.env.MYSQL_SERVER_PUBLIC_KEY) {
    // Only for the disposable local MySQL fixture with a pinned server key.
    config.serverPublicKey = readFileSync(process.env.MYSQL_SERVER_PUBLIC_KEY, "utf8")
  } else {
    if (isIP(host)) throw new Error("请填写证书中的 RDS 内网域名")
    config.ssl = { ca: readFileSync(required("MYSQL_SSL_CA"),"utf8"), rejectUnauthorized: true, verifyIdentity: true }
  }
  return config
}

export function runtimeOptions() {
  const vault = required("JINGYU_VAULT")
  const key = Buffer.from(vault, "base64")
  if (key.length !== 32 || key.toString("base64") !== vault) throw new Error("JINGYU_VAULT 无效")
  return { JINGYU_VAULT: vault }
}

export function webOptions() {
  const origin = required("SITE_ORIGIN")
  const url = new URL(origin)
  const listen = port(process.env.PORT || "18740")
  if (url.origin !== origin || (url.protocol !== "https:" && origin !== "http://127.0.0.1:" + listen))
    throw new Error("SITE_ORIGIN 请填写无尾斜杠的 HTTPS 地址")
  const hash = required("OWNER_PASSWORD_HASH")
  if (!/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(hash)) throw new Error("OWNER_PASSWORD_HASH 无效")
  // Only the configured Hangzhou origin can display this site's filing number.
  const hangzhou = origin === "https://deepocean.fun"
  const siteName = hangzhou ? "深井冰" : "DeepOcean"
  const icpNumber = hangzhou ? (process.env.ICP_NUMBER || "").trim() : ""
  // Both HTML templates embed this value. Require the full website suffix.
  if (icpNumber && !/^浙ICP备(?:\d{8}|\d{10})号-[1-9]\d*$/.test(icpNumber))
    throw new Error("ICP_NUMBER 无效，请填写含网站序号的完整浙江备案号")
  const members = new Map()
  if (process.env.DEEPOCEAN_MEMBERS) {
    if (url.protocol !== "https:") throw new Error("DEEPOCEAN_MEMBERS requires HTTPS")
    const entries = JSON.parse(process.env.DEEPOCEAN_MEMBERS)
    if (!Array.isArray(entries) || !entries.length || entries.length > 100) throw new Error("Invalid member list")
    const ids = new Set()
    for (const {id,digest} of entries) {
      if (typeof id !== "string" || !/^[a-z0-9-]{2,36}$/.test(id) || ids.has(id) ||
          typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest) || members.has(digest))
        throw new Error("Invalid member entry")
      ids.add(id)
      members.set(digest,"standalone:"+id)
    }
  }
  return { origin, siteName, icpNumber, listen, hash, members, clients: process.env.JINGYU_MCP_CLIENTS || "[]" }
}
