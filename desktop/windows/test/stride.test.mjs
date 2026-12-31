import test from "node:test"
import assert from "node:assert/strict"
import { gameStride, advanceStride, footfall, drawStride, armPose, legPose } from "../stride.mjs"

const tau = 2 * Math.PI
const ankle = (g) => footfall(g.phase, g.strength, g.gather, g.length)

test("the supporting boot stays planted at different travel speeds and refresh rates", () => {
  for (const speed of [54, 92, 175, 230])
    for (const fps of [48, 60, 75, 144]) {
      let g = advanceStride(undefined, speed / fps, 1 / fps)
      g.phase = tau * 0.1
      const start = ankle(g).offset / 2
      for (let i = 1; (i * speed) / fps < g.length * 0.3; i++) {
        g = advanceStride(g, speed / fps, 1 / fps)
        const { offset, lift, angle } = ankle(g)
        assert(Math.abs(offset / 2 - start - (i * speed) / fps) < 1e-8)
        assert.equal(lift, 0)
        assert(angle === 0)
      }
    }
})

test("both feet settle at zero speed without resetting the step phase", () => {
  for (let i = 0; i < 40; i++) {
    const phase = (tau * i) / 40
    const g = advanceStride({ phase }, 0, 1 / 60)
    assert.equal(g.phase, phase)
    for (const a of [phase, phase + Math.PI]) {
      const foot = ankle({ ...g, phase: a })
      assert(foot.offset === 0 && foot.lift === 0 && foot.angle === 0)
    }
  }
})

test("ankles follow a continuous periodic path without going below the floor", () => {
  let last = footfall(0)
  for (let n = 1; n <= 1000; n++) {
    const next = footfall((n * tau) / 1000)
    assert(next.lift >= 0)
    assert(Math.abs(last.offset - next.offset) < 0.25)
    assert(Math.abs(last.lift - next.lift) < 0.28)
    assert(Math.abs(last.angle - next.angle) < 0.01)
    last = next
  }
  assert.deepEqual(last, footfall(0))
  assert.equal(drawStride(null, null, 0), false)
  assert.equal(drawStride(null, { width: 1, height: 1 }, 0), false)
})

test("walking keeps a planted boot, running includes a flight phase", () => {
  for (const speed of [40, 62, 75, 150, 175, 230]) {
    const g = advanceStride(null, speed / 60, 1 / 60)
    let flight = 0,
      doubleSupport = 0
    for (let i = 0; i < 360; i++) {
      const phase = (i * tau) / 360
      const near = legPose(phase, false, g),
        far = legPose(phase + Math.PI, true, g)
      if (near.y < 217 && far.y < 217) flight++
      if (near.y === 217 && far.y === 217) doubleSupport++
    }
    if (speed <= 75) {
      assert.equal(flight, 0)
      assert(doubleSupport > 0)
    } else {
      assert(flight > 0)
      assert.equal(doubleSupport, 0)
    }
  }
})
test("arm lengths stay fixed and legs stay within reach while changing pace", () => {
  for (let speed = 0; speed <= 240; speed += 4) {
    const g = advanceStride(null, speed / 60, 1 / 60)
    for (let i = 0; i < 120; i++)
      for (const far of [true, false]) {
        const p = (i * tau) / 120
        const arm = armPose(p, far, g),
          leg = legPose(p, far, g)
        assert(Math.abs(Math.hypot(arm.x - arm.shoulder, arm.y - 140) - 23) < 1e-8)
        assert(Math.abs(Math.hypot(arm.x - arm.handX, arm.y - arm.handY) - 20) < 1e-8)
        assert(Math.abs(Math.hypot(leg.kneeX - leg.x, leg.kneeY - leg.y) - 24.3) < 0.25)
        assert(Math.abs(Math.hypot(leg.kneeX - leg.hipX, leg.kneeY - leg.hipY) - 24.3) < 0.25)
        if (i === 0 && speed > 46) assert(leg.x < leg.hipX && arm.handX > arm.shoulder)
      }
  }
})

test("a runner starts at a walk, builds a stride and holds phase through jumps", () => {
  let gait = gameStride(null,232,1/60,true)
  assert.equal(gait.strength,0)
  const start = gait.phase
  gait = gameStride(gait,460,1/60,false)
  assert.equal(gait.phase,start)
  let middle = 0
  for (let i=0;i<50;i++) {
    const next = gameStride(gait,460,1/60,true)
    assert(next.strength>=gait.strength)
    if(next.strength>0 && next.strength<1) middle++
    gait=next
  }
  assert(middle>3)
  assert.equal(gait.strength,1)
})
