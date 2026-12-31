import test from "node:test"
import assert from "node:assert/strict"
import { viewport } from "../viewport.mjs"

test("idle and tap windows stay clear of the reported video rectangle", () => {
  const area = { width: 2560, height: 1392 }
  const pet = { x: 2408, y: 1250 }
  const bubble = { x: 2274, y: 1054, width: 266, height: 129 }
  for (const panel of [null, bubble]) {
    const box = viewport(area, pet, panel, false)
    assert(box.x > 1899)
    assert(box.width <= 290 && box.height <= 310)
    assert(box.x + box.width <= area.width && box.y + box.height <= area.height)
  }
})
test("clamp at all four edges, full work area only for games", () => {
  for (const area of [
    { width: 1280, height: 720 },
    { width: 3840, height: 2160 },
  ]) {
    for (const x of [67, area.width - 67])
      for (const y of [56, area.height - 56]) {
        const pet = { x, y }
        const box = viewport(area, pet, null, false)
        assert.equal(box.width, 212)
        assert.equal(box.height, 196)
        assert(box.x >= 0 && box.x + box.width <= area.width)
        assert(box.y >= 0 && box.y + box.height <= area.height)
        assert.deepEqual(viewport(area, pet, null, true), { x: 0, y: 0, ...area })
      }
  }
})

test("a full desktop lap stays on one stationary narrow native surface", () => {
  const area = { width: 2560, height: 1392 }
  for (const kind of ["lap", "roam"]) {
    const trip = { kind, start: { x: 2408, y: 1250 }, target: { x: 1358, y: 1250 } }
    const bounds = []
    for (let i = 0; i <= 240; i++) {
      const x = 2408 - 1050 * Math.sin((i * Math.PI) / 240)
      const rect = viewport(area, { x, y: 1250, trip, style: { form: "sailor" } }, null, false)
      assert(rect.x <= x - 100 && rect.x + rect.width >= x + 100)
      assert.equal(rect.height, 196)
      bounds.push(JSON.stringify(rect))
    }
    assert.equal(new Set(bounds).size, 1)
  }
})

test("only an actual group drag fixes both the viewport and its origin, including panel changes",()=>{
  const area={width:2560,height:1392}
  const school={members:[{},{}]}
  const pet={x:800,y:700,school}
  const full={x:0,y:0,...area}
  for(const actor of [pet,school]){
    actor.drag={moved:false}
    assert.deepEqual(viewport(area,pet,null,false),{x:pet.x-106,y:pet.y-98,width:212,height:196})
    actor.drag.moved=true
    for(const [x,y] of [[800,700],[2011,1280],[72,62],[2400,100],[300,1190]]){
      pet.x=x;pet.y=y
      for(const panel of [null,{x:100,y:100,width:230,height:110}]){
        assert.deepEqual(viewport(area,pet,panel,false),full)
      }
    }
    actor.drag=null
    assert.equal(viewport(area,pet,null,false).width,212)
  }
  pet.drag={moved:true}
  school.members=[]
  assert.equal(viewport(area,pet,null,false).height,196)
})
