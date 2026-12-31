import { createServer } from "node:http"
import { spawn } from "node:child_process"
import { readFileSync } from "node:fs"
import { once } from "node:events"
import assert from "node:assert/strict"

const app = process.argv[2]
let seen = false,
  round = 0
const server = createServer(async (req, res) => {
  if (req.url === "/api/sea") {
    if (req.method === "GET") {
      res.setHeader("content-type", "application/json")
      res.end(JSON.stringify({whales:[{id:"example",mine:1,name:"喵！"},{id:"friend",mine:true,name:"星砂"},{id:"stranger",mine:0,name:"其他人的鲸鱼"}],messages:[],saved:[]}))
      return
    }
    let body = ""
    for await (const chunk of req) body += chunk
    const input=JSON.parse(body)
    if(input.action==="desktopStatus"){
      res.end(JSON.stringify({model:"mock-model",revision:"fixture",hasKey:true}))
      return
    }
    if(input.action==="desktopTalk"){
      assert.deepEqual(Object.keys(input).sort(),["action","history","question","revision","scene","whale"])
      assert.equal(input.revision,"fixture")
      assert.equal(input.scene,"idle")
      if(input.question)assert.equal(input.history.at(-1).text,"今天要去看海吗？")
      res.end(JSON.stringify({text:input.question?"好呀，记得带上我。":"今天要去看海吗？"}))
      return
    }
    if (input.whale === "friend") {
      assert.deepEqual(input, {action:"companion",whale:"friend"})
      res.end(JSON.stringify({pet:{id:"friend",name:"星砂",status:"在家休息",activity:"在游泳",greeting:"你好呀",again:"又见面啦",face:2,temperament:"calm"}}))
      return
    }
    round++
    if (round === 3) {
      res.writeHead(503).end()
      return
    }
    if (round === 5) {
      res.writeHead(401).end()
      return
    }
    const { action, whale, viewed } = JSON.parse(body)
    assert.equal(action, "companion")
    if (viewed !== undefined) {
      assert.equal(whale, "example")
      assert.equal(viewed, 1844422222222)
      seen = true
    }
    res.setHeader("content-type", "application/json")
    res.end(
      JSON.stringify({
        pet: {
          id: round === 4 ? "next" : "example",
          name: "喵！",
          status: round === 4 ? "在家睡觉" : "旅行归来",
          activity: "在擦刚带回的彩虹贝",
          greeting: "快看我的彩虹贝！",
          again: "要摆在门口吗？",
          ...(round === 4 ? {} : { temperament: "curious", action: "return" }),
          face: 1,
          returned: seen ? undefined : { at: 1844422222222, item: "彩虹贝", place: "泡泡湾" },
        },
      }),
    )
    return
  }
  const path = req.url.split("?")[0]
  const file = path === "/" ? "/index.html" : path
  if (!/^\/(index\.html|buddy[0-8]\.svg|favicon\.svg|assets\/[\w-]+\.(css|js))$/.test(file)) {
    res.writeHead(404).end()
    return
  }
  const types = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml" }
  res.setHeader("content-type", types[file.split(".").pop()])
  res.end(readFileSync("outputs/aliyun/site/public" + file))
})
server.listen(5199, "127.0.0.1")
await once(server, "listening")
try {
  const child = spawn(app, [], { stdio: "inherit", timeout: 90000 })
  const [code,signal] = await once(child, "exit")
  if (signal) console.error("Mac smoke test stopped",signal)
  assert.equal(code, 0)
  assert(seen)
} finally {
  server.close()
}
