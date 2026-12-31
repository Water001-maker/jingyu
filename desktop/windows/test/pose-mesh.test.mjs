import { test } from "node:test"
import assert from "node:assert/strict"
import { drawStanding, measurePose } from "../pose-mesh.mjs"
import sharp from "sharp"
import { regions } from "../atlas.mjs"

const W = 288,
  H = 272
const pose = { t: 1.6, dx: 0.9, dy: -0.6, wave: 0 }

// Exercise the same lazy registration as the renderer, with no window or GPU.
function fixture(t) {
  let reads = 0
  const source = new Uint8ClampedArray(W * H * 4)
  t.after(() => {
    delete globalThis.document
  })
  globalThis.document = {
    createElement() {
      const canvas = {}
      return Object.assign(canvas, {
        getContext() {
          return {
            canvas,
            drawImage(image) {
              canvas.input = image
            },
            getImageData() {
              reads++
              return { data: canvas.input.data.slice() }
            },
            createImageData() {
              return { data: source.slice() }
            },
            putImageData(frame) {
              canvas.data = frame.data
            },
          }
        },
      })
    },
  }
  return () => reads
}

function asset(data) {
  return { width: 4 * W, height: 4 * H, data }
}

test("large poses, thumbnails and reduced motion use the original renderer", () => {
  for (const i of [4, 5, 6, 7, 8, 9, 12, 13, 14]) assert.equal(drawStanding(asset(), i, pose), null)
  assert.equal(drawStanding(asset(), 0, { ...pose, t: 0 }), null)
  assert.equal(drawStanding(asset(), 0, { ...pose, staticPose: true }), null)
  assert.equal(drawStanding({ width: 32, height: 48 }, 0, pose), null)
})

test("unsafe silhouettes fail closed and are only sampled once", (t) => {
  const reads = fixture(t)
  const data = new Uint8ClampedArray(W * H * 4)
  for (const shade of [0, 255]) {
    data.fill(shade)
    const image = asset(data)
    assert.equal(drawStanding(image, 0, pose), null)
    assert.equal(drawStanding(image, 0, pose), null)
  }
  assert.equal(reads(), 2)
})

test("two independent raw sheets share the same deformation, without moving the feet", async (t) => {
  const reads = fixture(t)
  for (const [i, name] of ["mist", "drum"].entries()) {
    const { data, info } = await sharp("art/" + name + ".png")
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const { frames } = regions(data, info.width, info.height)
    const { a: left, b: top, width, height } = frames[0]
    // Leave a clear border as the wardrobe importer does.
    const rgba = await sharp(data, { raw: info })
      .extract({ left, top, width, height })
      .resize(240, 224, { fit: "contain", background: "#0000" })
      .extend({ top: 16, bottom: 32, left: 24, right: 24, background: "#0000" })
      .raw()
      .toBuffer()
    const image = asset(new Uint8ClampedArray(rgba))
    const shape = measurePose(image.data)
    assert.ok(shape)
    const first = drawStanding(image, 0, pose).data.slice()
    const second = drawStanding(image, 0, { ...pose, dx: -0.9 }).data
    assert.notDeepEqual(first, second)
    const feet = W * 4 * (shape.bottom - 12)
    for (let k = feet + 3; k < rgba.length; k += 4) {
      assert.equal(first[k], rgba[k])
      assert.equal(second[k], rgba[k])
    }
    assert.equal(reads(), i + 1)
    assert.deepEqual(image.data, new Uint8ClampedArray(rgba))
  }
})
