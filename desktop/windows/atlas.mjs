import { prepareStride } from "./stride.mjs"
// Extract characters by their silhouettes. A model may shift a row a few pixels
// across the nominal grid, especially around hair and feet.
export function regions(bytes, w, h) {
  if (w < 640 || h < 640 || w > 2560 || h > 2560 || Math.abs(w / h - 1) > 0.08)
    throw Error("需要方形的 4 × 4 透明动作图。")
  const labels = new Int32Array(w * h),
    stack = new Int32Array(w * h)
  const groups = Array.from({ length: 16 }, () => [])
  let id = 0
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] || bytes[4 * i + 3] < 68) continue
    labels[i] = ++id
    stack[0] = i
    let a = w,
      b = h,
      x2 = 0,
      y2 = 0,
      count = 0,
      n = 1
    while (n) {
      const k = stack[--n],
        x = k % w,
        y = (k / w) | 0
      a = Math.min(a, x)
      b = Math.min(b, y)
      x2 = Math.max(x2, x)
      y2 = Math.max(y2, y)
      count++
      for (const j of [k - w, k + w, k - 1, k + 1]) {
        if (j < 0 || j >= labels.length || labels[j] || bytes[j * 4 + 3] < 68) continue
        if ((j === k - 1 && !x) || (j === k + 1 && x === w - 1)) continue
        labels[j] = id
        stack[n++] = j
      }
    }
    if (count < (w * h) / 18000) continue
    const col = Math.floor(((a + x2) * 2) / w),
      row = Math.floor(((b + y2) * 2) / h)
    groups[4 * row + col].push({ a, b, x2, y2, count, id })
  }
  const owner = new Uint8Array(id + 1)
  const frames = groups.map((items, i) => {
    items.sort((p, q) => q.count - p.count)
    const body = items[0]
    if (
      !body ||
      body.count < (w * h) / 160 ||
      body.count > (w * h) / 19 ||
      body.y2 - body.b < h * 0.096 ||
      body.y2 - body.b > h * 0.28 ||
      body.x2 - body.a > w * 0.28 ||
      items[1]?.count > body.count * 0.38
    )
      throw Error("第 " + (i + 1) + " 格形象缺失或粘连，已保留旧形象。")
    let { a, b, x2, y2 } = body
    for (const part of items) {
      if (
        part.a > x2 + w * 0.022 ||
        part.x2 < a - w * 0.022 ||
        part.b > y2 + h * 0.022 ||
        part.y2 < b - h * 0.022
      )
        continue
      a = Math.min(a, part.a)
      b = Math.min(b, part.b)
      x2 = Math.max(x2, part.x2)
      y2 = Math.max(y2, part.y2)
      owner[part.id] = i + 1
    }
    return { a, b, width: x2 - a + 1, height: y2 - b + 1 }
  })
  return { frames, owner, labels }
}
export async function prepareSet(src, cat = false, greenScreen = false, fish = false) {
  const image = new Image()
  image.src = src
  try {
    await image.decode()
  } catch {
    throw Error("无法读取动作图，请使用透明 PNG。")
  }
  const tmp = document.createElement("canvas"),
    canvas = document.createElement("canvas")
  const w = (tmp.width = image.naturalWidth),
    h = (tmp.height = image.naturalHeight)
  if (w > 2560 || h > 2560) throw Error("动作图边长不能超过 2560 像素。")
  const t = tmp.getContext("2d", { willReadFrequently: true })
  t.drawImage(image, 0, 0)
  const rgba = t.getImageData(0, 0, w, h).data
  if (greenScreen) {
    for (let i = 0; i < rgba.length; i += 4) {
      const edge = Math.max(rgba[i], rgba[i + 2])
      const delta = rgba[i + 1] - edge
      if (delta <= 34) continue
      rgba[i + 3] = Math.round(rgba[i + 3] * Math.max(0, 1 - (delta - 34) / 95))
      rgba[i + 1] = Math.min(rgba[i + 1], edge + 14)
    }
  }
  const { frames, owner, labels } = regions(rgba, w, h)
  canvas.width = 4 * 288
  canvas.height = 4 * 272
  const c = canvas.getContext("2d", { willReadFrequently: true })
  c.imageSmoothingQuality = "high"
  const poses = new Set()
  const standard = frames
    .slice(0, 4)
    .map((f) => f.height)
    .sort((x, y) => x - y)[2]
  for (const [i, { a, b, width, height }] of frames.entries()) {
    const tile = t.createImageData(width, height)
    let sum = 0,
      n = 0
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const k = (b + y) * w + x + a
        if (owner[labels[k]] !== i + 1) continue
        const j = (y * width + x) * 4
        tile.data[j] = rgba[k * 4]
        tile.data[j + 1] = rgba[k * 4 + 1]
        tile.data[j + 2] = rgba[k * 4 + 2]
        tile.data[j + 3] = rgba[k * 4 + 3]
        if (y > height * 0.15 && y < height * 0.52) {
          sum += x
          n++
        }
      }
    t.putImageData(tile, 0, 0)
    const grip = i === 12 || i === 13,
      run = i >= 4 && i <= 7
    const target = fish ? 210 : cat
      ? Math.min(222, (213 * height) / standard)
      : run
        ? 210
        : grip
          ? 224
          : [8, 9, 14].includes(i)
            ? Math.min(206, (224 * height) / standard)
            : 224
    const scale = Math.min(target / height, 272 / width)
    const dw = Math.round(width * scale),
      dh = Math.round(height * scale)
    const pivot = cat || fish ? width / 2 : n ? sum / n : width / 2
    const left = Math.max(5, Math.min(283 - dw, Math.round(144 - (pivot * 0.7 + width * 0.15) * scale)))
    const top = fish ? Math.round((272 - dh) / 2) : cat ? 240 - dh : grip ? 20 : i === 9 ? 216 - dh : 240 - dh
    const sx = (i % 4) * 288,
      sy = (i >> 2) * 272
    c.drawImage(tmp, 0, 0, width, height, sx + left, sy + top, dw, dh)
    const sample = c.getImageData(sx, sy, 288, 272).data
    let hash = 0
    for (let k = 3; k < sample.length; k += 16) hash = (Math.imul(hash, 31) + sample[k]) | 0
    poses.add(hash)
  }
  if (poses.size < 13) throw Error("动作重复过多，已保留旧形象。")
  if (!cat && !fish) prepareStride(canvas)
  return canvas
}
