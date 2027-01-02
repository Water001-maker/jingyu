import test from "node:test"
import assert from "node:assert/strict"
import { character, prompt, catConcept, catPrompt, dailyPrompt } from "../generation.cjs"
import { nextDrawing, localDay } from "../atelier.mjs"
import { canPair, pairMotion, encounter, catBounds, catSpeechTop } from "../school-play.mjs"
import { catFrame } from "../kitten.mjs"
import { regions } from "../atlas.mjs"
import sharp from "sharp"

test("cat traits drive breed while independent markings are sampled once per sheet", () => {
  const lazy = { persona: "慵懒的咖啡师" }
  assert.equal(catConcept(lazy).breed, "布偶猫")
  assert.equal(catConcept({ traits: "搞笑又调皮" }).breed, "奶牛猫")
  assert.equal(catConcept({ traits: "调皮", persona: "一只缅因猫" }).breed, "缅因猫")
  const a = catConcept(lazy, () => 0),
    b = catConcept(lazy, () => 0.99)
  assert.notEqual(a.marking, b.marking)
  assert(catPrompt(lazy, a).includes(a.marking))
  assert(catPrompt(lazy, a).includes(lazy.persona))
})
test("each shipped pixel kitten has sixteen independent cells including a level walk", async () => {
  for (const k of ["rag", "cow", "rex"]) {
    const { data, info } = await sharp("art/cat-" + k + ".png")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const { frames } = regions(data, info.width, info.height)
    assert.equal(frames.length, 16)
    const feet = frames.slice(4, 8).map((f) => f.b + f.height)
    assert(Math.max(...feet) - Math.min(...feet) < 12)
  }
})
test("studio preserves outfits and generates once per local calendar day", () => {
  const first = localDay(new Date(2026, 11, 31, 23, 59)),
    second = localDay(new Date(2027, 0, 1, 0, 1))
  assert.equal(first, "2026-12-31")
  assert.equal(second, "2027-01-01")
  const a = { days: [] }
  assert.equal(nextDrawing(a, first), "cat")
  a.cat = {}
  assert.equal(nextDrawing(a, first), "auto")
  a.own = {}
  assert.equal(nextDrawing(a, first), "fish")
  a.fish = {}
  assert.equal(nextDrawing(a, first), "daily")
  a.days.push(first)
  assert.equal(nextDrawing(a, first), undefined)
  assert.equal(nextDrawing(a, second), "daily")
  assert.notEqual(dailyPrompt({}, first).replace(first, ""), dailyPrompt({}, second).replace(second, ""))
})
test("the same ball reaches alternating paws, the cuddle releases and fish can meet", () => {
  const left = { style: { form: "cat" }, x: 100, y: 150 },
    right = { style: { form: "cat" }, x: 264, y: 150 }
  assert(canPair(left, right))
  const pair = { left, right, start: 500, form: "cat" }
  assert.equal(pairMotion(pair, 499), undefined)
  for (const age of [0, 900, 1800]) {
    const m = pairMotion(pair, 500 + age)
    assert(Math.abs(m.x - (age === 900 ? right : left).x) < 50)
    const hitting = [0, 1].map((i) => catFrame({ act: "pass", progress: ((m.phase + i) % 2) / 2 }))
    assert.deepEqual(hitting, age === 900 ? [15, 3] : [3, 15])
  }
  assert.equal(pairMotion({ ...pair, form: "sailor" }, 3200).cuddle, 1)
  assert.equal(pairMotion(pair, 9500), undefined)
  left.style.form = right.style.form = "whale"
  assert(canPair(left, right))
  right.style.form="cat"
  assert(!canPair(left,right))
})

test("three kittens return passes on both sides and lob over the middle kitten", () => {
  const left = { x: 120, y: 140 },
    middle = { x: 294, y: 140 },
    right = { x: 468, y: 140 }
  const trio = { left, middle, right, form: "cat", start: 0 }
  const sent = new Map()
  for (let i = 0; i < 18; i++) {
    const a = pairMotion(trio, i * 1200)
    const b = pairMotion(trio, i * 1200 + 1199)
    assert(Math.abs(a.sender.x - a.x) < 50)
    assert(Math.abs(b.receiver.x - b.x) < 50)
    assert.equal(a.sender, b.sender)
    sent.set(a.sender, (sent.get(a.sender) || 0) + 1)
    if (a.sender !== middle && a.receiver !== middle) {
      const peak = pairMotion(trio, i * 1200 + 600)
      assert.equal(peak.x, middle.x)
      assert(peak.y < middle.y - 60)
    }
  }
  assert.deepEqual([...sent.values()], [6, 6, 6])
  assert.equal(pairMotion(trio, 21600), undefined)
})

test("only the saved visual and gesture directions enter the matching atlas prompts", () => {
  const forms = { cat: "缅因猫，后腿白斑", human: "高马尾红裙", catPose: "竖耳", humanPose: "抬手", hidden: "private-note" }
  const brief = character({ name: "泡泡", forms }, "", "calm")
  const cat = catConcept(brief)
  assert.equal(cat.breed, "缅因猫")
  assert.ok(catPrompt(brief, cat).includes("竖耳"))
  assert.ok(prompt(brief, "sample").includes("高马尾红裙"))
  assert.ok(!JSON.stringify(brief).includes("private-note"))
})

test("paw contact drives the ball independently of frame cadence", () => {
  for (const n of [2,3]) {
    const players=Array.from({length:n},(_,i)=>({x:280+i*174,y:350}))
    const pair={form:"cat",left:players[0],middle:n===3?players[1]:null,right:players.at(-1),start:0}
    const step=n===3?1200:900
    for(let t=step;t<6700;t+=step){
      const sample=ms=>encounter(pair,ms,{width:1280,height:720})
      const incoming=sample(t-15)
      assert(pair.poses.get(incoming.receiver).reach>.88)
      assert.equal(pair.poses.get(incoming.sender).reach,0)
      const outgoing=sample(t)
      assert.equal(outgoing.sender,incoming.receiver)
      assert.equal(pair.poses.get(outgoing.sender).reach,1)
      assert(Math.hypot(outgoing.x-incoming.x,outgoing.y-incoming.y)<8)
      const short=sample(t+35)
      sample(t+120)
      assert.equal(sample(t+35).x,short.x)
    }
  }
})

test("chat clears the highest lob and stays in the viewport, including at the top edge",()=>{
  const area={width:1280,height:720}
  for(const y of [60,96,195,276,350,650]){
    const origin=[0,1,2].map(i=>({x:860+i*174,y}))
    const pair={form:"cat",left:origin[0],middle:origin[1],right:origin[2],origin,start:0}
    const bounds=catBounds(pair,area)
    const peak=pairMotion(pair,3000)
    assert(peak.y>=16)
    for(const h of [57,78,120,162]){
      const top=catSpeechTop(pair,h,area.height)
      assert(top>=bounds.y && top+h<=bounds.y+bounds.height)
      assert(top+h<=peak.y-16 || top>=y+65)
    }
  }
})

test("only cats hiss before parting, both small and large groups disperse",()=>{
  for(const form of ["cat","sailor","whale"])for(const count of [2,3]){
    const group=Array.from({length:count},(_,i)=>({x:420+i*158,y:175}))
    const pair={form,left:group[0],right:group.at(-1),middle:count===3?group[1]:null,start:10}
    const hiss=new Set(),stages=new Set()
    for(let t=10;t<17500;t+=35){
      encounter(pair,t,{width:1280,height:720})
      stages.add(pair.stage)
      for(const [who,pose] of pair.poses){
        if(pose.act==="hiss")hiss.add(who)
        assert(who.x>=70&&who.x<=1210)
      }
      if(pair.stage==="done")break
    }
    assert.equal(hiss.size,form==="cat"?count:0)
    assert.equal(stages.has("nuzzle"),form==="cat")
    assert(stages.has("split")&&stages.has("done"))
    assert(pair.right.x-pair.left.x>460)
  }
})

test("each cat grooms a friend, fish touch and sailors circle before leaving",()=>{
  for(const form of ["cat","whale","sailor"])for(const n of [2,3]){
    const members=Array.from({length:n},(_,i)=>({x:400+i*170,y:300}))
    const pair={form,left:members[0],right:members.at(-1),middle:n===3?members[1]:null,start:0}
    const groomers=new Set(), area={width:1280,height:720}
    let touch=false, orbit=false
    for(let t=0;t<=10250;t+=50){
      const toy=encounter(pair,t,area)
      for(const [p,pose] of pair.poses)if(pose.act==="lick")groomers.add(p)
      if(toy?.heart && pair.right.x-pair.left.x<=68*(n-1))touch=true
      if(pair.left.x>pair.right.x && Math.abs(pair.left.y-300)>14)orbit=true
    }
    assert.equal(groomers.size,form==="cat"?n:0)
    assert.equal(touch,form==="whale")
    assert.equal(orbit,form==="sailor")
  }
})

test("the cat trio stays inside a single viewport with planted feet and no repeated pivots",()=>{
  for(const x of [74,468,855]){
    const area={width:1280,height:720}
    const group=[0,1,2].map(i=>({x:x+i*174,y:490}))
    const pair={form:"cat",left:group[0],middle:group[1],right:group[2],origin:group.map(p=>({...p})),start:0}
    const bounds=catBounds(pair,area)
    const jumps=new Set()
    for(let time=0;time<17010;time+=16){
      const before=group.map(p=>({...p}))
      encounter(pair,time,area)
      for(const [i,p] of group.entries()){
        const pose=pair.poses.get(p)
        assert(Math.hypot(before[i].x-p.x,before[i].y-p.y)<7)
        assert(p.x-58>=bounds.x && p.x+58<=bounds.x+bounds.width)
        assert(p.y-100>=bounds.y && p.y+58<=bounds.y+bounds.height)
        if(time>=10800 && time<14400) assert.equal(p.right,before[i].right)
        if(i===1 && time<14400) assert(!pose.running)
        if(pose.hop>.9) jumps.add(p)
      }
    }
    assert.equal(jumps.size,3)
    assert.equal(pair.stage,"done")
  }
})
