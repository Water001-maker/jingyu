import { strict as assert } from "node:assert"
import { test } from "node:test"
import { createAuth } from "./auth.mjs"
import { webOptions } from "./config.mjs"

// Isolated fixtures only. No listener, database, or real password is required.
const site = "https://deepocean.fun"
function options(origin, number) {
  const saved = process.env
  try {
    process.env = {SITE_ORIGIN:origin, OWNER_PASSWORD_HASH:"0".repeat(32)+"."+"0".repeat(64)}
    if (number !== undefined) process.env.ICP_NUMBER = number
    return webOptions()
  } finally {
    process.env = saved
  }
}

test("Hangzhou login and login errors display the entire website number once", async () => {
  for (const number of ["浙ICP备12345678号-2","浙ICP备1234567890号-12"]) {
    const config = options(site,number)
    assert.equal(config.icpNumber,number)
    const auth = createAuth(config)
    for (const page of [auth.page(), auth.page(401,"密码不正确")]) {
      const html = await page.text()
      assert.ok(html.includes("<title>深井冰</title>"))
      assert.ok(html.includes(`<footer><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">${number}</a></footer>`))
      assert.equal(html.split(number).length,2)
    }
  }
})

test("no placeholder before issuance or on other origins", async () => {
  for (const number of [undefined,"","  "]) {
    const html = await createAuth(options(site,number)).page().text()
    assert.ok(html.includes("<h1>深井冰</h1>"))
    assert.doesNotMatch(html,/beian\.miit|<footer>/)
  }
  for (const origin of ["http://127.0.0.1:18740","https://deepocean.fun.example","https://deepocean.fun:8443"]) {
    const config = options(origin,"浙ICP备12345678号-2")
    assert.equal(config.icpNumber,"")
    const html = await createAuth(config).page().text()
    assert.ok(html.includes("<h1>DeepOcean</h1>"))
    assert.doesNotMatch(html,/beian\.miit|<footer>|浙ICP备/)
  }
})

test("reject subject-only, wrong region, invalid suffix and HTML input", () => {
  for (const bad of ["浙ICP备12345678号","粤ICP备12345678号-1","浙ICP备123号-2",
    "浙ICP备12345678号-0","浙ICP备12345678号-01","浙ICP备12345678号-2A",
    '浙ICP备12345678号-2"><script>',"浙ICP备12345678号-2\n恶意内容"]) {
    assert.throws(()=>options(site,bad),/ICP_NUMBER/)
  }
})
