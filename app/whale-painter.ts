import weights from "./classic-weights.json"
import { matchProfile } from "./whale-inspiration"
import { artAlphabet, paintOptions, silhouette, type WhaleDraft, type Sketch } from "./whale-look"
import { tones, accents, blend, eyes } from "./whale-sprite"

// The browser only runs inference. The two decoders are trained by train-classic.py.
function decoder({ hidden, scale, output }: typeof weights.body) {
  const bytes = Int8Array.from(atob(output), (c) => c.charCodeAt(0))
  return (latent: number[]) => {
    const h = hidden[latent.length].map((bias, i) =>
      Math.tanh(latent.reduce((sum, x, j) => sum + x * hidden[j][i], bias)),
    )
    h.push(1)
    return (pixel: number) => {
      let sum = 0
      for (let i = 0; i < h.length; i++) sum += h[i] * bytes[pixel * h.length + i]
      return sum * scale[pixel]
    }
  }
}
const body = decoder(weights.body),
  symbol = decoder(weights.symbols)
const noise = () => Math.random() * 2 - 1
const latent = (count: number) => Array.from({ length: count }, noise)
function mask(rows: string[]) {
  const occupied = rows.map((row) => row.replace(/[^.]/g, "1").replaceAll(".", "0"))
  const left = Math.min(...occupied.map((r) => r.indexOf("1")).filter((n) => n >= 0))
  const right = Math.max(...occupied.map((r) => r.lastIndexOf("1")))
  return silhouette(occupied.map((row) => row.slice(left, right + 1)))
}
function drawSymbol(family: number, hat: boolean) {
  const field = symbol(latent(5))
  const width = hat ? 13 : 9,
    height = hat ? 8 : 7,
    size = width * height
  const offset = (hat ? 0 : 16 * 13 * 8 * 2) + family * size * 2
  const rows = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const at = offset + y * width + x,
        c = field(at + size)
      return field(at) < 0.47 ? "." : c > 0.4 ? "W" : c < -0.4 ? "S" : "A"
    }).join(""),
  )
  while (rows.length && !/[^.]/.test(rows[0])) rows.shift()
  return rows
}
function custom(rows: string[], ink: string) {
  return rows.map((row) => row.replace(/[0-3]/g, (v) => ink[Number(v)]))
}
export type Print = { body: string; hat: string; mark: string; family?: number }
type Painting = { picture: string; labels: string[]; print: Print }
function difference(a: string, b: string) {
  let diff = Math.abs(a.length - b.length)
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) diff++
  return diff
}

export function paintBatch(draft: WhaleDraft, history: Print[], sketches?: Sketch[]): Painting[] {
  const ranks = matchProfile(draft)
  const choices = ranks.map((axis) => axis.filter((v) => v.score >= 0.7).map((v) => v.index))
  const batch: Painting[] = []
  const recent = history.slice(-18)
  const primary = choices[0][0] ?? Math.floor(Math.random() * tones.length)
  const used = ranks.map(() => new Set<number>())
  // Keep the strongest signature. Explore less dominant cues on subsequent sheets.
  function theme(axis: number, i: number) {
    const candidates = choices[axis].filter((v) => !used[axis].has(v))
    const remaining = ranks[axis].map((v) => v.index).filter((v) => !used[axis].has(v))
    const fresh =
      axis === 1 && i > 0 ? candidates.filter((n) => !history.slice(-3).some((p) => p.family === n)) : []
    const pool = fresh.length ? fresh : candidates.length ? candidates : remaining
    const choice =
      (!i || !history.length) && candidates.length ? candidates[0] : pool[Math.floor(Math.random() * pool.length)]
    used[axis].add(choice)
    return choice
  }
  for (let i = 0; i < 3; i++) {
    const sketch = sketches?.[i]
    const color = i === 1 ? (choices[0][1] ?? [11, 5, 9, 6, 10, 9, 3, 11, 0, 2, 4, 1][primary]) : primary
    const head = theme(1, i),
      back = theme(2, i),
      eye = theme(3, i),
      tail = theme(4, i)
    const names = paintOptions
    const accent = sketch?.accent ?? accents[!history.length ? [0, 4, 4][i] : Math.floor(Math.random() * 8)]
    const coat = sketch?.coat ?? blend(tones[color][0], accent, 0.05 + 0.15 * Math.random())
    const shade = sketch ? blend(coat, "#143164", 0.42) : blend(tones[color][1], coat, 0.13)
    const labels = sketch
      ? ["原创", "第" + (i + 1) + "款", names[3][eye]]
      : [names[0][color], names[1][head], names[2][back], names[3][eye]]
    if (sketch && recent.some((print) => print.hat === silhouette(sketch.hat)))
      throw Error("模型重复了之前的头饰，已保留上一组。")
    for (let attempt = 0; attempt < 180; attempt++) {
      const z = latent(8)
      z[0] = 0.65 * z[0] + (i === 0 ? 0.35 : i === 1 ? -0.35 : 0)
      z[4] = 0.6 * z[4] + [0, -0.15, 0.4, 0.1][tail]
      z[5] = 0.65 * z[5] + [0, 0.25, -0.35, 0.35][tail]
      z[6] = 0.6 * z[6] + [-0.1, 0.4, -0.35, 0.3][tail]
      const field = body(z)
      const shape = Array.from({ length: 32 * 26 }, (_, p) => {
        const x = p % 32,
          y = Math.floor(p / 32)
        return x >= 2 && x <= 29 && y >= 3 && y <= 23 && field(p) > 0
      })
      // Keep the flukes distinct from the back. Reject a low, flat tail
      // or a fused outline instead of painting over it.
      const heightAt = (x: number) => shape.findIndex((on, p) => on && p % 32 === x) >> 5
      const left = Math.min(heightAt(21), heightAt(22))
      const right = Math.min(heightAt(27), heightAt(28))
      const cleft = Math.max(heightAt(24), heightAt(25), heightAt(26))
      if (cleft - Math.min(left, right) < 2 || left > 10 || right > 10) continue
      const gap = Math.max(heightAt(18), heightAt(19), heightAt(20))
      if (gap - left < 3) continue
      // At the narrowest point of the tail, fill enclosed air pockets.
      for (let x = 17; x <= 25; x++) {
        const top = heightAt(x)
        if (top < 0) continue
        let bottom = 23
        while (!shape[bottom * 32 + x]) bottom--
        for (let y = top + 1; y < bottom; y++) if (shape[y * 32 + x - 1]) shape[y * 32 + x] = true
      }
      const hat = sketch ? custom(sketch.hat, ".AWP") : drawSymbol(head, true)
      const mark = sketch ? custom(sketch.mark, ".XWI") : drawSymbol(back, false)
      if (hat.join("").replaceAll(".", "").length < 9 || mark.join("").replaceAll(".", "").length < 4) continue
      const print = {
        body: shape.map((v) => (v ? "1" : "0")).join(""),
        hat: mask(hat),
        mark: mask(mark),
        family: sketch ? undefined : head,
      }
      if (
        recent.some(
          (p) =>
            difference(p.body, print.body) < (attempt < 30 ? 23 : 10) ||
            p.hat === print.hat ||
            (!sketch && p.mark === print.mark && attempt < 20),
        )
      )
        continue
      const picture = render(shape, coat, shade, accent, eye, hat, mark, z, sketch ? undefined : head)
      if (!picture) continue
      batch.push({ picture, labels, print })
      recent.push(print)
      break
    }
    if (batch.length !== i + 1) throw Error("这次的造型太相似，已保留原来的预览。")
  }
  return batch
}

function render(
  shape: boolean[],
  coat: string,
  shade: string,
  accent: string,
  eye: number,
  hat: string[],
  mark: string[],
  z: number[],
  head?: number,
) {
  const ink = "#16345f",
    white = "#ffffff"
  const palette: Record<string, string> = {
    D: ink,
    B: coat,
    S: shade,
    A: accent,
    W: white,
    I: blend(coat, white, 0.55),
    U: blend("#dfedff", coat, 0.16),
    X: blend(accent, white, 0.38),
    P: "#ff91ab",
    L: "#ffc9c9",
    H: "#ffca45",
    G: "#7edc78",
    V: "#9973e2",
    C: "#9fe8ff",
  }
  const tokens = Object.keys(palette)
  const pixels = Array<string>(64 * 52).fill(".")
  function put(x: number, y: number, v: string) {
    if (x >= 0 && x < 64 && y >= 0 && y < 52) pixels[y * 64 + x] = v
  }
  function stamp(x: number, y: number, rows: string[], scale = 1, border = 0) {
    for (const r of border ? [border, 0] : [0])
      rows.forEach((line, j) => {
        for (let i = 0; i < line.length; i++) {
          if (line[i] === ".") continue
          for (let dy = -r; dy < scale + r; dy++)
            for (let dx = -r; dx < scale + r; dx++) put(x + i * scale + dx, y + j * scale + dy, r ? "D" : line[i])
        }
      })
  }
  const inside = (x: number, y: number) => shape[y * 32 + x]
  const top = Array.from({ length: 32 }, (_, x) => shape.findIndex((v, p) => v && p % 32 === x) >> 5)
  const base = Array.from({ length: 32 }, (_, x) => {
    let y = 23
    while (y > 0 && !inside(x, y)) y--
    return y
  })
  const mouth = Math.round((top[7] + base[7]) * 0.5) + 1
  const plane = shape.map((on, p) => {
    if (!on) return "."
    const x = p % 32,
      y = p >> 5,
      depth = y - top[x]
    if (x < 20 && y >= mouth + Math.max(0, Math.floor((x - 8) * 0.43))) return y >= base[x] - 1 ? "U" : "W"
    if (depth === 0 && (x < 10 || x > 20)) return "I"
    if (x > 20 && y < 15 && depth === 1 && Math.abs(x - 25) > 1) return "X"
    if (y >= base[x] - 1 || (x >= 17 && !inside(x + 2, y + 2))) return "S"
    // Extend a colour from the headpiece into a continuous dorsal pattern.
    if (x >= 12 && x <= 20 && depth < 4 && y < mouth - 3) {
      const wave = Math.sin((x - 12) * (1.3 + z[2]) + z[3] * 3 + depth * z[7])
      if (wave + z[1] > 0.75 + depth * 0.25) return depth === 0 ? "X" : "I"
    }
    return "B"
  })
  stamp(
    0,
    0,
    Array.from({ length: 26 }, (_, y) => plane.slice(y * 32, y * 32 + 32).join("")),
    2,
    2,
  )
  stamp(10, top[5] * 2 + 1, ["WWWW", "WWWW"])
  stamp(13, Math.max(top[6] * 2, top[5] * 2 - 1), ["WWW", "WWW"])
  const cy = mouth * 2
  stamp(4, cy - 1, ["DD....DD", "DDDDDDDD", "..DDDD.."])
  stamp(12, cy - 7, eyes[eye])
  stamp(17, cy - 2, ["PLPLP", "PPPPP"])
  const fin = 26 + Math.round(z[1] * 2)
  stamp(
    fin,
    cy + 1,
    ["IIBB.....", "IBBBBB...", "SSBBBBBB.", "SSSSBBBBB", ".SSSSSSS.", "...SSSS.."].map(
      (row, j) => ".".repeat(Math.round(j * (0.5 + 0.5 * z[4]))) + row,
    ),
    1,
    1,
  )
  const yMark = cy - 6 - Math.floor(mark.length / 2)
  stamp(
    27 + Math.round(z[2] * 2),
    yMark,
    mark.map((r) => r.replaceAll("A", "X").replaceAll("S", "I")),
  )
  for (let i = 0; i < 4; i++) {
    const x = 9 + 2 * i,
      y = top[x] + 1 + Math.floor(Math.random() * 2)
    if (y * 2 < yMark - 1) stamp(x * 2, y * 2, [i % 2 ? "I" : "II"])
  }
  const hatInk =
    head === undefined
      ? hat
      : hat.map((row, j) => {
          if (head === 9) {
            return [...row]
              .map((cell, x) =>
                cell === "." ? "." : j === hat.length - 2 ? "A" : j === hat.length - 1 || x > 6 ? "C" : "W",
              )
              .join("")
          }
          if (head === 0) return row.replaceAll("W", j < hat.length / 2 ? "W" : "P").replaceAll("A", "B")
          if (head === 8 && Math.abs(j - (hat.length - 1) / 2) < 1.1) return row.slice(0, 5) + "WW" + row.slice(7)
          const fill = ["B", "W", "G", "V", "H", "W", "A", "A", "A", "W", "H", "H", "C", "A", "A", "H"][head]
          const highlight = ["P", "H", "I", "A", "P", "H", "W", "W", "W", "C", "W", "W", "W", "W", "W", "W"][head]
          return row.replace(/[AW]/g, (c) => (c === "A" ? fill : highlight))
        })
  const left = 22 - hat[0].length
  const anchor = 2 * top[11] + 2
  stamp(left, Math.max(2, anchor - 2 * hat.length), hatInk, 2, 2)
  // The two-pixel outline can close the gap under a projecting fluke
  // even when the raw mask has no holes. Check the finished tail, beyond
  // the widest headpiece, and resample if a column splits into two runs.
  for (let x = 38; x < 62; x++) {
    let runs = 0
    for (let p = x; p < pixels.length; p += 64) {
      if (pixels[p] !== "." && (p < 64 || pixels[p - 64] === ".") && ++runs > 1) return
    }
  }
  const colors =
    "000000" +
    Object.values(palette)
      .map((hex) => hex.slice(1))
      .join("")
  return "whale:art1:64:52:" + colors + ":" + pixels.map((v) => artAlphabet[tokens.indexOf(v) + 1]).join("")
}
