import { createServer } from "node:http"
import { resolve } from "node:path"
import { drawWhales } from "./render.mjs"

const dir = resolve(process.argv[2])
const token = process.env.JINGYU_ART_TOKEN
if (!token) throw Error("Missing JINGYU_ART_TOKEN")
delete process.env.JINGYU_ART_TOKEN
let active
const server = createServer(async (req, res) => {
  const send = (status, data = {}) => {
    if (!res.destroyed) res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(data))
  }
  if (req.method !== "POST" || req.url !== "/whales") return send(404)
  if (req.headers.authorization !== "Bearer " + token) return send(403)
  if (active) return send(429)
  let theme
  try {
    let body = ""
    for await (const chunk of req) {
      body += chunk
      if (body.length > 512) return send(413)
    }
    theme = JSON.parse(body).theme
    if (typeof theme !== "string" || !/^[a-zA-Z ,]{0,128}$/.test(theme)) return send(400)
  } catch { return send(400) }
  if (active) return send(429)
  const job = active = new AbortController()
  res.once("close", () => job.abort())
  try {
    const pictures = await drawWhales(dir, theme, job.signal)
    send(200, { pictures })
  } catch (e) {
    // Never log a prompt or the command line, even on process failure.
    console.error("Whale drawing failed", e.code ?? e.name)
    send(503)
  } finally {
    active = undefined
  }
})
server.listen(18677, "127.0.0.1")
function stop() {
  active?.abort()
  server.close()
}
process.on("disconnect", stop)
process.on("SIGTERM", stop)
process.on("SIGINT", stop)
