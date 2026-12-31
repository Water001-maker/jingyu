import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs"
import { randomUUID } from "node:crypto"
import sharp from "sharp"
import { character, prompt } from "../generation.cjs"
import { readOutput, args, referenceImage } from "../painter.cjs"
import { regions } from "../atlas.mjs"

test("generation uses full character fields only, with no appearance template or past chat", () => {
  const info = {
    name: "雾灯",
    voice: "慢慢说",
    traits: ["安静", "怕生"],
    bio: "深海图书馆",
    pairs: ["do not include"],
    vault: "do not include",
  }
  const one = character(info, "雨夜守灯人", "calm")
  const text = prompt(one, "sample")
  for (const s of ["雾灯", "慢慢说", "安静、怕生", "深海图书馆", "雨夜守灯人", "calm", "16 full-body"])
    assert.ok(text.includes(s))
  assert.doesNotMatch(text, /do not include|小信使|观星师|探险家/)
  assert.notEqual(text, prompt({ ...one, persona: "太鼓乐手" }, "sample"))
  assert.ok(args.includes("read-only") && args.includes("--ephemeral") && args.at(-1) === "-")
})
test("only a fresh image inside the requested job can be returned", () => {
  const root = mkdtempSync(join(tmpdir(), "jingyu-atlas-test-"))
  const dir = join(root, "generated_images")
  const thread_id = randomUUID()
  const event = [{ type: "thread.started", thread_id }]
  const started = Date.now()
  try {
    mkdirSync(join(dir, thread_id), { recursive: true })
    writeFileSync(join(dir, thread_id, "output.png"), readFileSync("art/mist.png"))
    assert.match(readOutput(root, event, started), /^data:image\/png;base64,iVBOR/)
    assert.throws(() => readOutput(root, event, started + 60000))
    assert.throws(() => readOutput(root, [{ type: "thread.started", thread_id: "../.." }], started))
    assert.throws(() => readOutput(root, [{ type: "thread.started", thread_id: randomUUID() }], started))
    writeFileSync(join(dir, thread_id, "another.png"), readFileSync("art/drum.png"))
    assert.throws(() => readOutput(root, event, started))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
test("two original sheets have 16 distinct silhouettes and incomplete sheets fail closed", async () => {
  const sets = []
  for (const name of ["mist", "drum"]) {
    const {
      data,
      info: { width: w, height: h },
    } = await sharp("art/" + name + ".png")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const { frames } = regions(data, w, h)
    assert.equal(frames.length, 16)
    sets.push(frames.map((f) => [f.width, f.height]))
    data.fill(0, 0, Math.floor(h / 4) * w * 4)
    assert.throws(() => regions(data, w, h))
  }
  assert.notDeepEqual(sets[0], sets[1])
})

test("outfit requests use an exact local sheet and keep the existing identity in the prompt", async () => {
  assert.throws(() => referenceImage("file:///tmp/no.png"))
  assert.throws(() => referenceImage("data:image/png;base64,QQ=="))
  const png = await sharp({ create: { width: 1152, height: 1088, channels: 4, background: "#123456" } })
    .png()
    .toBuffer()
  assert.deepEqual(referenceImage("data:image/png;base64," + png.toString("base64")), png)
  const text = prompt({ name: "薄荷" }, "outfit-test", "水手服")
  assert.match(text, /Preserve the same adult character/)
  assert.match(text, /水手服/)
  assert.doesNotMatch(text, /Invent from scratch/)
})
