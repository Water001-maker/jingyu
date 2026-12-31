// All inputs are registered 2x cells, including decoded wardrobe PNGs.
// A continuous inverse map keeps outlines watertight without cutting the art up.
const W = 288,
  H = 272,
  step = 8,
  cols = W / step + 1
const count = cols * (H / step + 1)
const cache = new WeakMap()
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
function smooth(v) {
  const t = clamp(v, 0, 1)
  return t * t * (3 - 2 * t)
}

// Reject incomplete, clipped, sparse and non-upright silhouettes. Measure the
// upper centre independently of the hem, weapons and foot spacing.
export function measurePose(rgba) {
  if (rgba.length !== W * H * 4) return null
  const rows = new Uint16Array(H),
    sums = new Uint32Array(H)
  let top = H,
    bottom = -1,
    left = W,
    right = -1,
    area = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (rgba[(y * W + x) * 4 + 3] < 128) continue
      rows[y]++
      sums[y] += x
      area++
      left = Math.min(left, x)
      right = Math.max(right, x)
    }
    if (rows[y] >= 4) {
      top = Math.min(top, y)
      bottom = y
    }
  }
  const height = bottom - top + 1,
    width = right - left + 1
  if (
    height < H * 0.54 ||
    width < height * 0.26 ||
    width > height * 1.23 ||
    area < height * width * 0.25 ||
    area > height * width * 0.93 ||
    left < 2 ||
    right >= W - 2 ||
    top < 2 ||
    bottom >= H - 2
  )
    return null
  let xs = 0,
    n = 0,
    widest = 0,
    sole = 0,
    flare = 0
  for (let y = top; y <= bottom; y++) {
    const f = (y - top) / height
    if (f > 0.15 && f < 0.9 && rows[y] < 4) return null
    if (f > 0.17 && f < 0.44) {
      xs += sums[y]
      n += rows[y]
      widest = Math.max(widest, rows[y])
    }
    if (f > 0.9) sole = Math.max(sole, rows[y])
    if (f > 0.66 && f < 0.84) flare = Math.max(flare, rows[y])
  }
  const cx = xs / n
  if (!n || !sole || Math.abs(cx - W / 2) > width * 0.28 || widest < width * 0.41) return null
  // Approximate the neck from the narrowest smoothed band below the head.
  let neck = 0.49,
    best = Infinity
  for (let y = top + Math.floor(height * 0.39); y < top + height * 0.59; y++) {
    const f = (y - top) / height
    let cost = Math.abs(f - 0.49) * widest * 5
    for (let j = -3; j <= 3; j++) cost += rows[y + j] / 7
    if (cost < best) {
      best = cost
      neck = f
    }
  }
  return { top, bottom, cx, height, width, neck, widest, hem: smooth((flare / sole - 1.05) / 0.9) }
}

function prepare(source) {
  const shape = measurePose(source.data)
  if (!shape) return null
  const { top, height, cx, neck, widest, hem } = shape
  const weights = new Float32Array(count * 7)
  for (let i = 0; i < count; i++) {
    const x = (i % cols) * step,
      y = Math.floor(i / cols) * step
    const f = (y - top) / height,
      side = (x - cx) / height
    const upper = smooth((0.9 - f) / 0.53)
    const head = smooth((neck + 0.17 - f) / 0.25)
    const edge = smooth((Math.abs(x - cx) / widest - 0.23) / 0.26)
    const loose = edge * smooth((f - 0.25) / 0.32) * smooth((0.86 - f) / 0.2)
    const skirt = hem * smooth((f - 0.58) / 0.2) * smooth((0.89 - f) / 0.11)
    // Keep movement inside the source cell even with a tall hat or wide prop.
    const limit = smooth(Math.min(x, W - x) / 30) * smooth(y / 17) * height
    const j = i * 7
    weights[j] = limit * upper
    weights[j + 1] = limit * head
    weights[j + 2] = limit * head * (neck - f)
    weights[j + 3] = limit * head * side
    weights[j + 4] = limit * loose
    weights[j + 5] = limit * skirt * smooth(Math.abs(side) / 0.22)
    weights[j + 6] = limit * side * smooth((f - 0.36) / 0.16) * smooth((0.82 - f) / 0.19)
  }
  // Premultiply once, so colour never leaks out of transparent pixels.
  const pixels = source.data
  for (let i = 0; i < pixels.length; i += 4) {
    const a = pixels[i + 3] / 255
    pixels[i] *= a
    pixels[i + 1] *= a
    pixels[i + 2] *= a
  }
  return { shape, pixels, weights, offsets: new Float32Array(count * 2) }
}

function deform({ weights, offsets }, pose) {
  const { t, dx, dy, wave, design } = pose
  const phase = (2.3 * t) / clamp(design?.pace || 1, 0.8, 1.3)
  const breath = Math.sin(phase),
    sway = Math.sin(phase * 0.5)
  const lean = 0.016 * sway + 0.027 * dx
  const roll = 0.046 * Math.sin(phase * 0.5 - 0.56) + 0.092 * dx + 0.056 * wave
  const nod = 0.021 * dy + 0.005 * Math.sin(phase + 0.7)
  const drift = 0.024 * Math.sin(phase - 1.05) - 0.013 * dx
  const flutter = 0.013 * Math.sin(phase - 1.8) - 0.008 * dx
  const lift = 0.007 * Math.cos(phase)
  for (let j = 0, k = 0; j < weights.length; j += 7, k += 2) {
    offsets[k] =
      weights[j] * lean +
      weights[j + 2] * roll +
      weights[j + 4] * drift +
      weights[j + 5] * flutter +
      weights[j + 6] * breath * 0.022
    offsets[k + 1] =
      weights[j] * (-0.011 * breath) + weights[j + 1] * nod + weights[j + 3] * roll + weights[j + 4] * lift
  }
}

// Bilinear interpolation on the coarse lattice, then on the source texels.
// Reuse the same ImageData and CPU canvas. No readback in the frame loop.
function render({ offsets, pixels }, dst) {
  for (let y = 1; y < H - 1; y++) {
    const f = (y % step) / step
    let j = Math.floor(y / step) * cols * 2
    let ax = 0,
      ay = 0
    for (let x = 0; x < W; x += step) {
      j += 2
      const b = j + cols * 2
      const bx = offsets[j] * (1 - f) + offsets[b] * f
      const by = offsets[j + 1] * (1 - f) + offsets[b + 1] * f
      const du = 1 - (bx - ax) / step,
        dv = (ay - by) / step
      let u = x - ax,
        v = y - ay
      for (let i = 0; i < step; i++, u += du, v += dv) {
        const out = (y * W + x + i) * 4
        const ix = u | 0,
          iy = v | 0
        if (ix < 0 || iy < 0 || ix >= W - 1 || iy >= H - 1) {
          dst[out + 3] = 0
          continue
        }
        const p = (iy * W + ix) * 4,
          q = p + W * 4
        if (!(pixels[p + 3] | pixels[q + 3] | pixels[p + 7] | pixels[q + 7])) {
          dst[out + 3] = 0
          continue
        }
        const a = u - ix,
          d = v - iy
        const tl = (1 - a) * (1 - d),
          tr = a * (1 - d),
          bl = (1 - a) * d,
          br = a * d
        const alpha = pixels[p + 3] * tl + pixels[p + 7] * tr + pixels[q + 3] * bl + pixels[q + 7] * br
        dst[out + 3] = alpha
        if (alpha < 0.5) continue
        const scale = 255 / alpha
        for (let z = 0; z < 3; z++)
          dst[out + z] =
            scale *
            (pixels[p + z] * tl + pixels[p + z + 4] * tr + pixels[q + z] * bl + pixels[q + z + 4] * br)
      }
      ax = bx
      ay = by
    }
  }
}

function bind(atlas, index) {
  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(atlas, (index % 4) * W, Math.floor(index / 4) * H, W, H, 0, 0, W, H)
  let source
  try {
    source = ctx.getImageData(0, 0, W, H)
  } catch (e) {
    if (e.name === "SecurityError") return null
    throw e
  }
  const mesh = prepare(source)
  return mesh && { ...mesh, ctx, image: ctx.createImageData(W, H) }
}

export function drawStanding(atlas, index, pose) {
  if (
    !pose.t ||
    pose.staticPose ||
    ![0, 1, 2, 3, 10, 11, 15].includes(index) ||
    atlas.width !== 4 * W ||
    atlas.height !== 4 * H
  )
    return null
  if (!cache.has(atlas)) cache.set(atlas, new Map())
  const cells = cache.get(atlas)
  if (!cells.has(index)) cells.set(index, bind(atlas, index))
  const mesh = cells.get(index)
  if (!mesh) return null
  deform(mesh, pose)
  render(mesh, mesh.image.data)
  mesh.ctx.putImageData(mesh.image, 0, 0)
  return mesh.ctx.canvas
}
