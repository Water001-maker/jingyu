import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { drawSet } from "../atlas-zhient.mjs"

const forms = { cat: "奶牛猫", human: "水手", catPose: "好动", humanPose: "跑", private: "hidden-example" }
const signal = new AbortController().signal

test("no request without explicit local credentials, valid visuals and a live job", async () => {
  let calls = 0
  const request = () => calls++
  await assert.rejects(drawSet(forms, signal, "", {}, request), /本机/)
  await assert.rejects(drawSet({}, signal, "test", {}, request), /设定/)
  await assert.rejects(drawSet(forms, AbortSignal.abort(), "test", {}, request), /abort/i)
  assert.equal(calls, 0)
})

test("reject unexpected download hosts and never retry a failed submission", async () => {
  for (const url of ["http://zhient.com/p", "https://zhient.com.example.org/a", "https://user@zhient.com/b"]) {
    let calls = 0
    await assert.rejects(drawSet(forms, signal, "test", {}, async () => {
      calls++
      return Response.json({ data: [{ url }] })
    }), /来源/)
    assert.equal(calls, 1)
  }
  let attempts = 0
  await assert.rejects(drawSet(forms, signal, "test", {}, async () => {
    attempts++
    return new Response("server details", { status: 503 })
  }), /未返回图片/)
  assert.equal(attempts, 1)
})

test("three visual requests only, download receives no credentials and no redirects", async () => {
  const img = await readFile(new URL("../assets/blue.png", import.meta.url))
  const calls = []
  const result = await drawSet(forms, signal, "test", {}, async (url, opts) => {
    calls.push(String(url))
    assert.equal(opts.redirect, "error")
    if (url instanceof URL) {
      assert.equal(opts.headers, undefined)
      return new Response(img)
    }
    const cat = calls.length === 1
    const params = opts.body instanceof FormData ? Object.fromEntries(opts.body.entries()) : JSON.parse(opts.body)
    assert.equal(opts.headers.authorization, "Bearer test")
    assert.equal(Number(params.n), 1)
    assert.doesNotMatch(params.prompt, /hidden-example/)
    if (cat) assert.equal(params.image.type, "image/png")
    return Response.json({ data: [cat ? { url: "https://nicolessss.com/a" } : { b64_json: img.toString("base64") }] })
  })
  assert.deepEqual(calls, ["https://zhient.com/v1/images/edits", "https://nicolessss.com/a", "https://zhient.com/v1/images/edits", "https://zhient.com/v1/images/edits"])
  assert.equal(result.cat, result.human)
  assert.equal(result.cat, result.fish)
})

for (const first of ["cat","fish","human"]) test("derive the other two from generated " + first, async () => {
  const png = await readFile(new URL("../assets/blue.png", import.meta.url))
  const reference = Buffer.from("uploaded reference")
  const calls = []
  await drawSet(forms, signal, "test", { first, reference, gender: "女", appearance: "琥珀眼、海蓝缎带", personality: "傲娇" }, async (url, opts) => {
    const index = calls.length
    const desc = opts.body.get("prompt")
    calls.push(desc)
    assert.equal(url, "https://zhient.com/v1/images/edits")
    assert.match(desc, /傲娇/)
    assert.match(desc, /"appearance":"琥珀眼、海蓝缎带"/)
    assert.match(desc, /"gender":"女"/)
    assert.deepEqual(Buffer.from(await opts.body.get("image").arrayBuffer()), index ? png : reference)
    if (index) assert(desc.includes("SAME character as a " + first))
    return Response.json({data:[{b64_json:png.toString("base64")}]})
  })
  assert.equal(calls.length, 3)
  assert.match(calls[0], {fish:/forked whale tail/,cat:/same original kitten/,human:/chibi anime/}[first])
})
