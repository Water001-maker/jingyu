import test from "node:test"
import assert from "node:assert/strict"
import { fitStride } from "../gait-fit.mjs"

// Synthetic poses exercise registration without storing any resident's artwork.
function sheet({ shift = 0, scale = 1, frame = 0, fill = 170, mask = false } = {}) {
  const pixels = new Uint8ClampedArray(1152 * 272 * 4)
  function block(i, x, y, w, h) {
    const left = Math.round(144 + shift + (x - 144) * scale) + 288 * i
    const top = Math.round(240 + (y - 240) * scale)
    for (let j = top; j < top + Math.round(h * scale); j++)
      for (let k = left; k < left + Math.round(w * scale); k++)
        pixels.set([fill, 104, 86, 255], 4 * (1152 * j + k))
  }
  for (const i of [frame, frame + 1]) {
    block(i, 102, 30, 79, 93)
    block(i, 120, 119, 48, 74)
    block(i, 92, 130, 34, 21)
    block(i, 166, 132, 22, 20)
  }
  block(frame, 99, 187, 35, 40)
  block(frame, 155, 186, 31, 40)
  block(frame, 87, 221, 40, 19)
  if (mask) block(frame, 123, 188, 45, 50)
  block(frame + 1, 134, 188, 22, 47)
  block(frame + 1, 122, 225, 34, 15)
  return pixels
}
test("new silhouettes follow the pose, shoe and painted sleeve even when shifted or rescaled", () => {
  for (const scale of [0.82, 1, 1.08])
    for (const shift of [-12, 0, 16]) {
      const a = fitStride(sheet({ scale, shift }))
      assert.ok(a)
      assert.ok(Number.isFinite(a.body.top))
      assert.ok(Math.abs(a.shoe.x - 145 - shift) < 2)
      assert.ok(Math.abs(a.body.centre - 144 - shift) < 2)
      assert.ok(Math.abs(a.body.scale - scale) < 0.01)
      assert.deepEqual(a.colors.sleeve, [170, 104, 86])
      const b = fitStride(sheet({ scale, shift, frame: 2, fill: 75 }))
      assert.equal(b.body.frame, 2)
      assert.equal(b.shoe.frame, 3)
      assert.deepEqual(b.colors.sleeve, [75, 104, 86])
    }
})
test("unreadable, opaque, occluded and incomplete poses use the original drawings", () => {
  assert.equal(fitStride(new Uint8Array(80)), null)
  const pixels = sheet()
  for (let y = 0; y < 272; y++) pixels.fill(0, 4 * (1152 * y + 288), 4 * 1152 * (y + 1))
  assert.equal(fitStride(pixels), null)
  assert.equal(fitStride(sheet({ mask: true })), null)
  assert.equal(fitStride(pixels.fill(255)), null)
  assert.equal(fitStride(pixels.fill(0)), null)
})
